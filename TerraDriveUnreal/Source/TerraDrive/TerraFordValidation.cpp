#include "TerraFordValidation.h"
#include "TerraVehicle.h"
#include "TerraWorld.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/BoxComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "GameFramework/HUD.h"
#include "GameFramework/PlayerController.h"
#include "Materials/MaterialInstanceDynamic.h"

namespace TerraFordValidation {
namespace {
// Measure the 80–20 km/h interval on the park's own pavement. Each
// pair enters from exactly the same point. Seed the rolling approach
// once, with a free roll before applying the standard service brake.
struct FPavementTrial {
  int Index=0,StartDrops=0,StartTotal=0,Instances=0,MinSupported=0;
  float MinCoverage=1;
  double LastX=0,LastV=0,From=0,To=0,ContactMu=0,ReferenceMu=0,ReferenceM=0;
  bool OnRoad=true,Entry=false,Exit=false,DryHubs=true;
  int Model() const { return Index<4?2:Index<8?0:9; }
  bool Wet() const { return Index%2!=0; }
  int Dir() const { return Index%4<2?1:-1; }

  void Prepare(ATerraVehicle& V){
    V.SetGarage(false);
    V.SelectVehicle(Model(),false);
    V.ResetUpgrades(false);
    V.TeleportZone(1);
    V.Terrain->SetRain(Wet());
    V.TestDriverInput=false;
    V.TestThrottle=V.TestSteer=0;
    V.TestBrake=1;
    const double X=-10600.*Dir(), Y=10600.;
    const FVector P(X,Y,V.Terrain->Height(X,Y)+V.ExpectedRideHeight()*100+5);
    V.SetActorLocationAndRotation(P,FRotator(0,Dir()>0?0:180,0),false,nullptr,ETeleportType::TeleportPhysics);
    V.Chassis->SetPhysicsLinearVelocity(FVector::ZeroVector);
    V.Chassis->SetPhysicsAngularVelocityInRadians(FVector::ZeroVector);
    V.Terrain->ActivateSoil(P);
    OnRoad=DryHubs=true;
    Entry=Exit=false;
    Instances=0;
    MinSupported=V.WheelCount();MinCoverage=1;
    ContactMu=From=To=0;
  }

  void Roll(ATerraVehicle& V){
    constexpr float Speed=100.f/3.6f;
    StartDrops=V.SprayKindEmitted[1];
    StartTotal=V.SprayEmitted;
    V.TestBrake=0;
    V.Chassis->SetPhysicsLinearVelocity(FVector(Speed*Dir()*100,0,0));
    for(int I=0;I<V.WheelCount();++I)V.WheelState[I].Omega=Speed/(V.TireDiameter()*.0127f);
    LastV=100;
    LastX=V.GetActorLocation().X*Dir()*.01;
  }

  void Read(ATerraVehicle& V,bool Braking){
    const double Speed=V.Chassis->GetPhysicsLinearVelocity().X*Dir()*.036;
    const double X=V.GetActorLocation().X*Dir()*.01;
    auto Cross=[&](double Kph,double& At,bool& Passed){
      if(!Passed&&Braking&&LastV>=Kph&&Speed<Kph){
        At=FMath::Lerp(LastX,X,(LastV-Kph)/(LastV-Speed));
        Passed=true;
      }
    };
    Cross(80,From,Entry);
    Cross(20,To,Exit);
    LastX=X;
    LastV=Speed;
    if(!Braking)ContactMu=0;
    int Supported=0;
    for(int I=0;I<V.WheelCount();++I){
      const auto& W=V.WheelState[I];
      if(!Braking)ContactMu+=W.Grip/V.WheelCount();
      // The support ray still samples the surface below an unloaded wheel.
      // Require every footprint to be on pavement, even during axle lift.
      MinCoverage=FMath::Min(MinCoverage,W.Ground.PavementCoverage);
      OnRoad&=W.Ground.PavementCoverage>.98f&&W.Ground.Surface==1;
      if(W.ContactValid)++Supported;
      DryHubs&=W.Ground.Water==0;
    }
    MinSupported=FMath::Min(MinSupported,Supported);
    DryHubs&=V.Ford.WetWheels==0&&V.Ford.DragW==0&&V.Ford.UpliftN==0;
    if(V.SprayMeshes.IsValidIndex(1))
      Instances=FMath::Max(Instances,V.SprayMeshes[1]->GetInstanceCount());
  }

  void Report(ATerraVehicle& V,TFunctionRef<void(const FString&,bool,float)> Check){
    const double Metres=To-From;
    const int Water=V.SprayKindEmitted[1]-StartDrops,Total=V.SprayEmitted-StartTotal;
    const FString Id=FString::Printf(TEXT("Brake case %d "),Index);
    Check(Id+TEXT("80–20 km/h measured across both speed crossings"),Entry&&Exit&&Metres>10&&Metres<128,Metres);
    Check(Id+TEXT("every footprint stays on pavement through load transfer"),
          OnRoad&&MinSupported>=V.WheelCount()-2&&V.GetActorUpVector().Z>.93,MinCoverage);
    UE_LOG(LogTemp,Display,TEXT("TERRA_PAVEMENT case=%d minSupport=%d wheels=%d coverage=%.6f"),
           Index,MinSupported,V.WheelCount(),MinCoverage);
    Check(Id+TEXT("rain film creates neither ford drag nor buoyancy"),DryHubs,V.Ford.DragW);
    Check(Id+TEXT("only wet pavement throws water"),
          Wet()?Water==Total&&Water>40&&Instances>8:Total==0&&Instances==0,Water);
    if(Wet()){
      Check(Id+TEXT("grip loss at speed exceeds the static wet penalty"),
            ReferenceMu>0&&ContactMu<ReferenceMu*.747&&ContactMu>ReferenceMu*.54,ContactMu);
      Check(Id+TEXT("rain increases measured braking distance"),
            Metres>ReferenceM*1.08&&Metres<ReferenceM*2.2,Metres-ReferenceM);
    }else{
      ReferenceM=Metres;
      ReferenceMu=ContactMu;
    }
    UE_LOG(LogTemp,Display,TEXT("TERRA_WET_STOP vehicle=%d dir=%d wet=%d mu=%.4f metres=%.3f drops=%d instances=%d"),
           Model(),Dir(),Wet()?1:0,ContactMu,Metres,Water,Instances);
  }
} Brake;

struct FWaterTrial {
  TWeakObjectPtr<ATerraVehicle> Vehicle;
  TWeakObjectPtr<ACameraActor> Camera;
  TWeakObjectPtr<UMaterialInstanceDynamic> Pool;
  int Step=0,Car=0,Wheels=0,Wakes=0;
  float Time=0,Peak=0,Tire=0,Belly=0,Loss=0,Spin=0,Depth=0,Wet=0,Rut=0,Gap=0;
  bool Finite=true,Moving=false,Entered=false,Exited=false,Pattern=false;
  void Next(int Stage){Time=0;Step=Stage;}
  void Reset(){
    Peak=Tire=Belly=Loss=Spin=Depth=Wet=Rut=Gap=0;
    Wheels=Wakes=0;
    Finite=true;Moving=Entered=Exited=Pattern=false;
  }
  void Read(ATerraVehicle& V){
    const auto& F=V.Ford;
    Peak=FMath::Max(Peak,F.UpliftN);
    Tire=FMath::Max(Tire,F.WheelUpliftN);
    Belly=FMath::Max(Belly,F.BodyUpliftN);
    Depth=FMath::Max(Depth,F.ImmersionM);
    Loss=FMath::Max(Loss,F.DragW);
    Wheels=FMath::Max(Wheels,F.WetWheels);
    Wakes=FMath::Max(Wakes,V.Terrain->VisibleWakes());
    Finite&=FMath::IsFinite(F.DragW)&&F.DragW>=-.01f&&FMath::IsFinite(F.UpliftN)&&F.UpliftN>=0&&
        FMath::Abs(F.UpliftN-F.WheelUpliftN-F.BodyUpliftN)<.05f&&!V.GetActorLocation().ContainsNaN();
    for(int I=0;I<V.WheelCount();++I){
      Spin=FMath::Max(Spin,F.SpinNm[I]);
      const auto& W=V.WheelState[I];
      if(W.ContactValid&&!W.Constructed){
        const auto S=V.Terrain->Sample(W.Contact);
        if(S.Water>0){
          const float Expected=W.Contact.X<0?326.5f:318.f;
          Wet=FMath::Max(Wet,S.Water);Rut=FMath::Max(Rut,S.RutDepth);
          Gap=FMath::Max(Gap,FMath::Abs(S.Height+S.Water-Expected));
        }
      }
      if(Pool.IsValid()&&V.Terrain->VisibleWakes()>0){
        const auto Mark=Pool->K2_GetVectorParameterValue(*FString::Printf(TEXT("Hub%d"),I));
        Pattern|=Mark.B>.02&&FVector::DistSquared2D(W.Center,FVector(Mark.R*100,Mark.G*100,0))<145.*145.;
      }
    }
  }
} Run;

void Aim(ATerraVehicle& V,FVector Offset,float Lens=53){
  auto* Camera=Run.Camera.Get();
  const FVector Target=V.GetActorLocation()+FVector(0,0,-18);
  FVector Eye=Target+Offset;
  Eye.Z=FMath::Max(Eye.Z,double(V.Terrain->Height(Eye.X,Eye.Y))+82.);
  Camera->SetActorLocationAndRotation(Eye,(Target-Eye).Rotation());
  Camera->GetCameraComponent()->SetFieldOfView(Lens);
}

void Place(ATerraVehicle& V,int Index,double X,double Y,bool Track=false){
  auto& Terrain=*V.Terrain;
  Terrain.ResetSoil();
  V.SetGarage(false);
  V.SelectVehicle(Index);V.ResetUpgrades(false);
  if(Track)V.SetTracks(true);
  V.TeleportZone(X<0?3:4);
  V.TestThrottle=V.TestSteer=0;V.TestBrake=1;V.TestDriverInput=false;
  const FVector Position(X,Y,Terrain.Height(X,Y)+V.ExpectedRideHeight()*100+8);
  V.SetActorLocationAndRotation(Position,FRotator::ZeroRotator,false,nullptr,ETeleportType::TeleportPhysics);
  Terrain.ActivateSoil(Position);
  auto* PC=Cast<APlayerController>(V.GetController());
  PC->SetViewTarget(Run.Camera.Get());
  if(PC->GetHUD())PC->GetHUD()->bShowHUD=false;
  Run.Reset();
}
}

bool Tick(ATerraVehicle* V,float Dt,TFunctionRef<void(const FString&,bool,float)> Check,
          TFunctionRef<void(const TCHAR*)> Capture){
  if(Run.Vehicle.Get()!=V){Run=FWaterTrial();Brake=FPavementTrial();Run.Vehicle=V;}
  auto& T=*V->Terrain;
  Run.Time+=Dt;
  if(Run.Step==0){
    T.SetRain(false);
    Run.Camera=V->GetWorld()->SpawnActor<ACameraActor>();
    TArray<UInstancedStaticMeshComponent*> Parts;
    T.GetComponents(Parts);
    int Found=0;
    for(auto* P:Parts){
      if(!P->ComponentHasTag(TEXT("TerraStandingWater"))||!P->GetStaticMesh())continue;
      ++Found;
      FTransform Pose;
      const FString Name=P->GetStaticMesh()->GetName();
      const auto Local=P->GetStaticMesh()->GetBoundingBox();
      const bool Marsh=Name==TEXT("native_willow_ford");
      const float Stage=Marsh?318.f:326.5f;
      const bool Placed=P->GetInstanceCount()==1&&P->GetInstanceTransform(0,Pose,true)&&
        FMath::Abs(Pose.GetLocation().Z-Stage)<.01&&FMath::Abs(Local.Min.Z)<.2&&FMath::Abs(Local.Max.Z)<.2;
      auto* Material=Cast<UMaterialInstanceDynamic>(P->GetMaterial(0));
      if(Marsh)Run.Pool=Material;
      Check(Name+TEXT(" mesh and surface share one still elevation"),Placed&&P->IsVisible()&&
            (Marsh||Name==TEXT("native_deep_mud_water")),Stage);
      Check(Name+TEXT(" moving liquid contributes neither solids nor shadows"),
            Material&&Material->GetBlendMode()==BLEND_Translucent&&!P->CastShadow&&
            P->GetCollisionEnabled()==ECollisionEnabled::NoCollision,Found);
    }
    Check(TEXT("both water bodies use the cooked shader"),Found==2&&Run.Pool.IsValid(),Found);
    int Count=0;
    float Error=0;
    for(int I=0;I<198;++I)for(int J=0;J<100;++J){
      const FVector Point(8004.3+69.1*I,-2382.7+92.6*J,0);
      const auto Ground=T.Sample(Point);
      if(Ground.Water<=0)continue;
      Error=FMath::Max(Error,FMath::Abs(Ground.Height+Ground.Water-318));
      ++Count;
    }
    Check(TEXT("off-grid columns terminate at the same surface"),Count>9600&&Error<.001f,Error);
    Run.Next(1);
  }else if(Run.Step==1){
    const bool Bog=Run.Car==12,Track=Run.Car==13;
    const int Index=Run.Car<12?Run.Car:0;
    Place(*V,Index,Bog?-10700.:13000.,Bog?-5100.:2400.,Track);
    T.SetRain(Index==1||Index==7);
    Aim(*V,FVector(490,-580,161));
    Run.Next(2);
  }else if(Run.Step==2){
    const float Scale=FMath::Clamp(V->SpecValue(TEXT("length"),4.8f)/4.8f,1.f,1.7f);
    Aim(*V,FVector(466,-503,125)*Scale);
    Run.Read(*V);
    if(Run.Time<2.15f)return false;
    Capture(*FString::Printf(TEXT("ford-%02d-still.png"),Run.Car));
    V->TestBrake=0;V->TestThrottle=.75f;
    V->Chassis->SetPhysicsLinearVelocity(FVector(372,0,0));
    Run.Next(3);
  }else if(Run.Step==3){
    Aim(*V,FVector(-435,-557,174)*FMath::Max(1.f,V->SpecValue(TEXT("length"),4.8f)/4.8f));
    Run.Read(*V);
    if(Run.Time<.68f)return false;
    const FString Id=FString::Printf(TEXT("Ford case %d "),Run.Car);
    Check(Id+TEXT("every wheel displaces liquid"),Run.Wheels==V->WheelCount()&&
          Run.Tire>60&&Run.Depth>.045f&&(Run.Car!=13||V->Tracks),Run.Tire);
    Check(Id+TEXT("wet contact and soil depth are on one datum"),
          Run.Gap<.003f&&Run.Wet>6,Run.Gap);
    Check(Id+TEXT("finite passive immersion forces"),Run.Finite&&Run.Peak<V->Mass*9.81*2.5&&
          Run.Loss>190&&Run.Spin>.01,Run.Loss);
    Check(Id+TEXT("wheel wake reaches the water material"),
          Run.Wakes>1&&Run.Pattern&&T.ActiveRipples()>1,Run.Wakes);
    Check(Id+TEXT("liquid follows weather state"),Run.Pool.IsValid()&&
          Run.Pool->K2_GetScalarParameterValue(TEXT("RainAmount"))==(T.Rain?1.f:0.f),T.Rain);
    Check(Id+TEXT("floor displacement follows body style"),Run.Car==2?Run.Belly>230:
          Run.Car==10?Run.Belly==0:Run.Belly>=0&&V->GetActorUpVector().Z>.66,Run.Belly);
    UE_LOG(LogTemp,Display,TEXT("TERRA_FORD case=%d wheels=%d immersionM=%.4f tireN=%.1f bodyN=%.1f lossW=%.1f spinNm=%.3f gapCM=%.5f rutM=%.4f wakes=%d"),
        Run.Car,Run.Wheels,Run.Depth,Run.Tire,Run.Belly,Run.Loss,Run.Spin,Run.Gap,Run.Rut,Run.Wakes);
    Capture(*FString::Printf(TEXT("ford-%02d-wake.png"),Run.Car));
    Run.Next(4);
  }else if(Run.Step==4&&Run.Time>.16f){
    T.SetRain(false);
    Run.Next(++Run.Car<14?1:5);
  }else if(Run.Step==5){
    // Short tongue of water with dry banks at both ends. One launch,
    // no teleport or imposed velocity between entry and exit.
    Place(*V,1,20200,800);
    V->FourDrive=true;
    Aim(*V,FVector(1390,-1480,1080),67);
    Run.Next(6);
  }else if(Run.Step==6&&Run.Time>1.8f){
    Check(TEXT("no upright drag or support on the dry approach"),
          !V->Ford.WetWheels&&V->Ford.DragW==0&&V->Ford.UpliftN==0&&V->Ford.TorqueLoss==0,V->Ford.UpliftN);
    Capture(TEXT("ford-entry.png"));
    V->TestBrake=0;V->TestThrottle=.76f;
    V->Chassis->SetPhysicsLinearVelocity(FVector(1180,0,0));
    Run.Next(7);
  }else if(Run.Step==7){
    Run.Read(*V);
    Aim(*V,FVector(-334,-748,231),62);
    if(V->Ford.WetWheels>0)Run.Entered=true;
    if(V->Ford.WetWheels==4&&!Run.Moving){
      Run.Moving=true;
      Capture(TEXT("ford-crossing.png"));
    }
    const bool Off=Run.Moving&&!V->Ford.WetWheels&&V->GetActorLocation().X>21500;
    if(!Off&&Run.Time<6)return false;
    Run.Exited=Off;
    Check(TEXT("driven entry, four wet wheels and exit"),Run.Entered&&Run.Moving&&Run.Exited,V->GetActorLocation().X);
    Check(TEXT("ruts deepen real water without lifting the surface"),Run.Rut>.002&&Run.Gap<.002f,Run.Rut);
    Check(TEXT("positive resistance ceases on exit"),Run.Loss>1000&&V->Ford.DragW<1&&
          V->Ford.WheelUpliftN==0&&Run.Finite,V->Ford.DragW);
    Check(TEXT("free waves persist as the vehicle leaves"),T.ActiveRipples()>0,T.ActiveRipples());
    V->TestThrottle=0;V->TestBrake=1;
    Capture(TEXT("ford-exit.png"));
    Run.Next(8);
  }else if(Run.Step==8){
    if(Run.Time<2.3f)return false;
    Check(TEXT("rings and standing bows die after exit"),T.VisibleWakes()==0&&T.ActiveRipples()==0,T.VisibleWakes());
    T.ResetSoil();
    Run.Next(9);
  }else if(Run.Step==9){
    Brake.Prepare(*V);
    CastChecked<APlayerController>(V->GetController())->SetViewTarget(Run.Camera.Get());
    Run.Next(10);
  }else if(Run.Step==10&&Run.Time>=1.9f){
    Brake.Roll(*V);
    Run.Next(11);
  }else if(Run.Step==11||Run.Step==12){
    Aim(*V,FVector(-638*Brake.Dir(),-349*Brake.Dir(),109),49);
    Brake.Read(*V,Run.Step==12);
    if(Run.Step==11&&Run.Time>=.54f){
      Capture(*FString::Printf(TEXT("rain-stop-%02d.png"),Brake.Index));
      V->TestBrake=1;
      Run.Next(12);
    }else if(Run.Step==12&&(Brake.Exit||Run.Time>7.f)){
      Brake.Report(*V,Check);
      Run.Next(++Brake.Index<12?9:13);
    }
  }else if(Run.Step==13){
    T.SetRain(false);T.ResetSoil();
    auto* PC=Cast<APlayerController>(V->GetController());
    PC->SetViewTarget(V);Run.Camera->Destroy();
    return true;
  }
  return false;
}
}
