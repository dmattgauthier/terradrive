#include "TerraHabitatValidation.h"
#include "TerraVehicle.h"
#include "TerraWorld.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Components/BoxComponent.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/PrimitiveComponent.h"
#include "Engine/DirectionalLight.h"
#include "Engine/SkyLight.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/HUD.h"
#include "GameFramework/PlayerController.h"
#include "Materials/MaterialInterface.h"
#include "ProceduralMeshComponent.h"

namespace TerraHabitatValidation {
namespace {
using FProbe=TFunctionRef<void(const FString&,bool,float)>;
using FCapture=TFunctionRef<void(const TCHAR*)>;
struct FBlade {
  FTransform Before=FTransform::Identity;
  int Kind=INDEX_NONE;
  FVector Place() const{return Before.GetLocation();}
};
struct FStudy {
  ATerraWorld& Park;
  ATerraVehicle& Car;
  ACameraActor* Camera=nullptr;
  int Phase=0,ContactFrames=0;
  float Time=0;
  FVector Start=FVector::ZeroVector;
  FBlade Witness,Remote;
  TMap<FIntPoint,FTransform> Lane;
  float SunPower=0;

  FStudy(ATerraVehicle& V):Park(*V.Terrain),Car(V){}

  static FIntPoint Key(FVector P){
    return {FMath::RoundToInt32(P.X),FMath::RoundToInt32(P.Y)};
  }
  FVector Ground(float X,float Y)const{return FVector(X,Y,Park.Height(X,Y));}
  void Look(FVector Eye,FVector Aim,float Lens=55){
    Eye.Z=FMath::Max(Eye.Z,double(Park.Height(Eye.X,Eye.Y)+18.f));
    Camera->SetActorLocationAndRotation(Eye,(Aim-Eye).Rotation());
    Camera->GetCameraComponent()->SetFieldOfView(Lens);
  }
  void Begin(){
    Car.SetGarage(false);
    Car.SelectVehicle(0,false);
    Car.ResetUpgrades(false);
    Car.TeleportZone(0);
    Car.TestThrottle=Car.TestSteer=0;Car.TestBrake=1;
    Park.SetRain(false);
    Park.ResetSoil();
    Start=Ground(-5320,-1800);
    Car.SetActorLocationAndRotation(Start+FVector(0,0,Car.ExpectedRideHeight()*100+10),
        FRotator::ZeroRotator,false,nullptr,ETeleportType::TeleportPhysics);
    UWorld* World=Car.GetWorld();
    Camera=World->SpawnActor<ACameraActor>();
    auto* PC=World->GetFirstPlayerController();
    PC->SetViewTarget(Camera);
    if(PC->GetHUD())PC->GetHUD()->bShowHUD=false;
    Look(Start+FVector(658,-645,111),Start+FVector(35,0,87),44);
  }
  void Advance(){++Phase;Time=0;}

  void Each(TFunctionRef<void(int,const FTransform&)> Read)const{
    TInlineComponentArray<UInstancedStaticMeshComponent*> Sets(&Park);
    int Group=0;
    for(auto* C:Sets)if(C->ComponentHasTag(TEXT("TerraMeadow"))){
      for(int I=0;I<C->GetInstanceCount();++I){
        FTransform T;
        if(C->GetInstanceTransform(I,T,true)&&T.GetScale3D().X>.30)Read(Group,T);
      }
      ++Group;
    }
  }
  bool ReadBack(const FBlade& B,FTransform& Pose)const{
    bool Found=false;
    Each([&](int Group,const FTransform& T){
      if(Group==B.Kind&&FVector::Dist2D(T.GetLocation(),B.Place())<.16){Pose=T;Found=true;}
    });
    return Found;
  }
  void Press(const FBlade& B,float Load){
    if(B.Kind!=INDEX_NONE)Park.Deform(B.Place(),FVector::ForwardVector,Load,31,.28f,.24f,.28f,2.f,.035f);
  }
  bool Lean(const FBlade& B)const{
    FTransform T;
    return ReadBack(B,T)&&T.GetScale3D().Z<.61*B.Before.GetScale3D().Z&&T.GetUnitAxis(EAxis::Z).X>.7;
  }

  void InspectStand(FProbe Check){
    int Layers=0,Roots=0,Outside=0,Scenery=0,Highland=0,WrongSurface=0;
    bool Free=true;
    double Worst=0;
    TInlineComponentArray<UInstancedStaticMeshComponent*> Sets(&Park);
    for(auto* C:Sets){
      const bool Back=C->ComponentHasTag(TEXT("TerraHorizon"));
      const bool Patch=C->ComponentHasTag(TEXT("TerraMeadow"));
      if(!Back&&!Patch)continue;
      Free&=C->GetCollisionEnabled()==ECollisionEnabled::NoCollision;
      if(Patch)++Layers;
      else{++Scenery;Highland+=C->GetInstanceCount();}
    }
    Each([&](int Group,const FTransform& T){
      const FVector P=T.GetLocation(),D=P-Start;
      const auto S=Park.Sample(P);
      ++Roots;
      if(S.Surface!=0&&S.Surface!=3)++WrongSurface;
      if(S.Water>4.1f||S.PavementCoverage>.036f||S.SnowCoverage>.17f)++Outside;
      if(D.X<265||D.X>1200)return;
      Worst=FMath::Max(Worst,FMath::Abs(P.Z-S.Height));
      if(FMath::Abs(D.Y)<161)Lane.Add(Key(P),T);
      if(D.X<590||D.X>955||S.MaxSink<=0||T.GetScale3D().Z<.68)return;
      if(D.Y>175&&D.Y<580&&Witness.Kind==INDEX_NONE)Witness={T,Group};
      if(D.Y< -175&&D.Y> -580&&Remote.Kind==INDEX_NONE)Remote={T,Group};
    });
    Check(TEXT("all three grass meshes are installed with live roots"),Layers==3&&Roots>400,Roots);
    Check(TEXT("roots stay off paved road and deep mud"),WrongSurface==0,WrongSurface);
    Check(TEXT("no blades in standing water snow or road seams"),Outside==0,Outside);
    Check(TEXT("visible roots conform to the sampled triangle field"),Worst<.3&&Lane.Num()>5,Worst);
    Check(TEXT("pasture and distant terrain create no rigid bodies"),Free,Layers);
    Check(TEXT("both distant ridges and their forest render beyond the driveable world"),
        Scenery==5&&Highland>2500,Highland);
    Check(TEXT("separate witnesses for loaded and unstreamed grass"),Witness.Kind>=0&&Remote.Kind>=0,Lane.Num());
    Check(TEXT("contact coverage finds a plant and rejects an overhead deck"),
        Witness.Kind>=0&&Park.VegetationCoverage(Witness.Place())>.9f&&
        Park.VegetationCoverage(Witness.Place()+FVector(0,0,300))==0,Park.VegetationCoverage(Witness.Place()));
    UE_LOG(LogTemp,Display,TEXT("TERRA_GRASS roots=%d lane=%d maxGap=%.4fcm left=%s right=%s"),
        Roots,Lane.Num(),Worst,*Remote.Place().ToString(),*Witness.Place().ToString());
  }

  void InspectRide(FProbe Check)const{
    int Leaning=0,OnGround=0,Passed=0;
    float Deepest=0;
    Each([&](int,const FTransform& T){
      const auto P=T.GetLocation();
      const auto* Old=Lane.Find(Key(P));
      if(!Old||P.X>Car.GetActorLocation().X-160)return;
      ++Passed;
      if(T.GetScale3D().Z>.83*Old->GetScale3D().Z) return;
      ++Leaning;
      const auto S=Park.Sample(P);
      Deepest=FMath::Max(Deepest,S.RutDepth);
      if(FMath::Abs(S.Height-P.Z)<2)++OnGround;
    });
    const auto Metres=(Car.GetActorLocation().X-Start.X)*.01;
    Check(TEXT("driver travels the lane on actual wheel supports"),Metres>=12&&ContactFrames>18&&!Car.Overturned,Metres);
    Check(TEXT("tires bend separate live bunches along the driven path"),Leaning>=3&&Passed>Leaning,Leaning);
    Check(TEXT("run over roots settle into the tire depressions"),Deepest>.0005f&&OnGround>=Leaning*.85f,Deepest*1000);
    UE_LOG(LogTemp,Display,TEXT("TERRA_MEADOW tested=%d bent=%d fitted=%d groundedFrames=%d rutMM=%.2f"),
        Passed,Leaning,OnGround,ContactFrames,Deepest*1000);
  }

  void DrawPavement(FProbe Check){
    Park.ResetSoil();
    Park.SetRain(false);
    const auto O=Park.Spawns[1]+FVector(1190,0,0);
    auto Project=[&](FVector A){return Ground(A.X,A.Y);};
    for(int I=0;I<3;++I){
      const auto A=I==0?Start:O;
      for(int J=0;J<=2;++J)Park.TireMark(I,Project(A+FVector(35*J,0,0)),
          FVector::ForwardVector,.28f,-.94f,14,0,I!=1,I==2,.025f);
    }
    Check(TEXT("loose surfaces airborne wheels and constructed spans reject rubber"),Park.TireMarkCount()==0,Park.TireMarkCount());
    // Four identical paths, with one independent variable changed per pass.
    for(int I=0;I<4;++I){
      Park.SetRain(I==2);
      for(int J=0;J<=10;++J){
        const FVector A=Project(O+FVector(40*J,60*I-90,0));
        Park.TireMark(I,A,I==3?FVector::RightVector:FVector::ForwardVector,.28f,
            I==3?0:-.88f,I==3?0:16,I==3?16:0,true,false,.025f,I==1?.25f:1.f,.145f);
      }
    }
    const int Moving=Park.TireMarkCount();
    const FVector Smoke=Project(O+FVector(490,0,0));
    for(int I=0;I<90;++I)Park.TireMark(4,Smoke,FVector::ForwardVector,.28f,3.6f,0,0,
        true,false,.025f,1.f,.145f);
    Check(TEXT("ten moving segments are recorded per contact"),Moving==40,Moving);
    Check(TEXT("repeated wheelspin consolidates its stationary print"),Park.TireMarkCount()==Moving+1,Park.TireMarkCount()-Moving);
    Look(O+FVector(-183,78,239),O+FVector(148,0,0),52);
  }

  void ReadPavement(FProbe Check)const{
    const auto* Strip=Park.TireMarkMesh?Park.TireMarkMesh->GetProcMeshSection(1):nullptr;
    int Rows=0;
    bool Edges=false,Kept=false;
    float Span=0,Scrub=0,Ink=0,Light=0,Wet=0,MaxGap=999.f;
    if(Strip){
      const auto& A=Strip->ProcVertexBuffer;
      // Each step has two rows, plus the single taper at each end of a path.
      constexpr int Step=44;
      Rows=A.Num()/2;
      if(A.Num()==4*Step+6){
        auto Width=[&](int I){return float(FVector::Dist2D(A[I].Position,A[I+1].Position));};
        Span=Width(2);
        Scrub=Width(3*Step+2);
        Ink=A[2].Color.R;
        Light=A[Step+2].Color.R;
        Wet=A[2*Step+2].Color.R;
        Edges=A[0].Color.G==0&&A[2].Color.G==255&&A[Step-1].Color.G==0&&
            A[6].Color.B==0&&A[3*Step+2].Color.B>248;
        MaxGap=0;
        Kept=!Strip->bEnableCollision;
        for(int I=0;I<A.Num();I+=2){
          for(int J=0;J<2;++J){
            const FVector& P=A[I+J].Position;
            Kept&=FMath::Abs(P.Z-Park.Height(P.X,P.Y)-.32)<.06;
          }
          if(I<Step*4&&I%Step>=6&&I%Step<=38&&(I%Step-6)%4==0){
            for(int J=0;J<2;++J)MaxGap=FMath::Max(MaxGap,
                float(FVector::Dist(A[I+J].Position,A[I-2+J].Position)));
          }
        }
      }
    }
    Check(TEXT("rubber follows terrain without creating a collision plane"),Kept,Rows);
    Check(TEXT("interior steps meet exactly and outer edges taper"),Edges&&MaxGap<.01f,MaxGap);
    Check(TEXT("a rolling slide spans the width under the tread"),FMath::Abs(Span-25.48f)<.05f,Span);
    Check(TEXT("a broadside slide projects contact length across the path"),FMath::Abs(Scrub-14.5f)<.05f,Scrub);
    Check(TEXT("lower tire load reduces deposited rubber"),Light>0&&Light<Ink*.75f,Light);
    Check(TEXT("rain reduces rubber from an identical pass"),Wet>0&&Wet<Ink*.56f,Wet);
    UE_LOG(LogTemp,Display,TEXT("TERRA_RUBBER rows=%d widthsCM=%.3f,%.3f dry=%.0f light=%.0f wet=%.0f"),
        Rows,Span,Scrub,Ink,Light,Wet);
  }

  // Approach across the level sand west of the crest, aligned with the
  // steepest ascent. The old oblique start crossed a bank on the run-up.
  FVector Crown=FVector::ZeroVector,Downhill=FRotator(0,-50,0).Vector();
  float TopCM=0,BottomCM=0,ReachCM=0,DeepestCM=0;
  float TrackErrorCM=0;
  int OnSand=0,OverRidge=0;
  bool Crested=false;

  void Dune(FProbe Check){
    Car.SelectVehicle(1,false);
    Car.ResetUpgrades(false);
    Car.TeleportZone(5);
    Park.ResetSoil();
    Crown=Ground(-1800,-20200);
    TopCM=Crown.Z;
    float PeakSlope=0;
    int Faces=0;
    for(int X=-2200;X<-1400;X+=100)for(int Y=-20700;Y<-19700;Y+=100){
      const float B=Park.Height(X+100,Y),C=Park.Height(X,Y+100);
      for(const float A:{Park.Height(X,Y),Park.Height(X+100,Y+100)}){
        const float Slope=FMath::Sqrt(FMath::Square(A-B)+FMath::Square(A-C))*.01f;
        PeakSlope=FMath::Max(PeakSlope,Slope);
        ++Faces;
      }
    }
    const float Angle=FMath::RadiansToDegrees(FMath::Atan(PeakSlope));
    Check(TEXT("the former 44 degree crest uses the settled sand field"),
        Park.Sample(Crown).Surface==5&&FMath::Abs(TopCM-830.25f)<.15f,TopCM);
    Check(TEXT("dry sand keeps a steep slip face below 34 degrees across 160 triangles"),
        Faces==160&&Angle>33.4f&&Angle<34.f,Angle);
    Start=Crown-Downhill*2050;
    Start=Ground(Start.X,Start.Y);
    Park.GetWorld()->GetFirstPlayerController()->SetViewTarget(Camera);
    Car.SetActorLocationAndRotation(Start+FVector(0,0,Car.ExpectedRideHeight()*100+12),
        Downhill.Rotation(),false,nullptr,ETeleportType::TeleportPhysics);
    Car.TestSteer=Car.TestThrottle=0;Car.TestBrake=1;
    Car.FourDrive=Car.HasFourDrive();
    Look(Crown+FVector(-942,-963,310),Start+Downhill*890+FVector(0,0,220),51);
  }

  float DuneDistance()const{
    return float(FVector::DotProduct(Car.GetActorLocation()-Crown,Downhill));
  }
  void SandTravel(){
    const FVector Centre=Car.GetActorLocation();
    const float Along=DuneDistance();
    const float Rate=FVector::DotProduct(Car.GetVelocity(),Downhill)*.01f;
    int Supported=0;
    for(int I=0;I<Car.WheelCount();I++){
      const auto& Wheel=Car.WheelState[I];
      if(Wheel.ContactValid&&Wheel.Load>0&&Wheel.Ground.Surface==5){
        ++Supported;
        DeepestCM=FMath::Max(DeepestCM,100*Wheel.Ground.RutDepth);
      }
    }
    if(Supported>=3)++OnSand;
    if(FMath::Abs(Along)<320){
      if(Supported>=2)++OverRidge;
      TrackErrorCM=FMath::Max(TrackErrorCM,float(FMath::Abs(
        FVector::DotProduct(Centre-Crown,FVector::CrossProduct(FVector::UpVector,Downhill)))));
    }
    // Aim a short distance along the transect. Elevation and body roll must
    // not become steering inputs as the axles climb and clear the crest.
    const FVector Aim=Crown+Downhill*(Along+FMath::Clamp(Rate*56.f,300.f,510.f));
    const float HeadingError=FMath::FindDeltaAngleDegrees(
        float(Car.GetActorRotation().Yaw),float((Aim-Centre).Rotation().Yaw));
    const float YawRate=Car.Chassis->GetPhysicsAngularVelocityInDegrees().Z;
    Car.TestSteer=FMath::Clamp(HeadingError/38.f-YawRate*.008f,-.35f,.35f);
    // Let the front axle clear the top before lifting, and wait for the
    // trailing axle to descend before braking. Never inject velocity.
    const float Target=Along<-260?10.6f:Along<0?8.7f:5.6f;
    Car.TestThrottle=Along<160.f?FMath::Clamp((Target-Rate)*.34f,.06f,1.f):0;
    Car.TestBrake=Along<170?0:FMath::Clamp((Rate-5.6f)*.25f,0.f,.55f);
    ReachCM=FMath::Max(Along,ReachCM);
    if(Along>170)BottomCM=FMath::Max(BottomCM,TopCM-Park.Height(Centre.X,Centre.Y));
    const FVector Offset=FMath::Lerp(FVector(367,-694,70),FVector(217,-793,156),
        FMath::Clamp((Along+340)/1000.f,0.f,1.f));
    Look(Centre+Offset,Centre+Downhill*76,45);
  }

  void CheckSun(FProbe Check){
    float Error=1000;
    bool Working=false;
    UWorld* World=Park.GetWorld();
    for(TActorIterator<ADirectionalLight> It(World);It;++It){
      const auto* Source=Cast<UDirectionalLightComponent>(It->GetLightComponent());
      if(!Source||!Source->ComponentHasTag(TEXT("TerraSolar")))continue;
      const FVector Wanted=FRotator(47.885,136,0).Vector();
      const double Alignment=FVector::DotProduct(-Source->GetForwardVector(),Wanted);
      Error=FMath::RadiansToDegrees(FMath::Acos(FMath::Clamp(Alignment,-1.,1.)));
      SunPower=Source->Intensity;
      Working=Source->CastShadows&&Source->ContactShadowLengthInWS&&Source->ContactShadowLength>0;
    }
    bool Reflections=false;
    for(TActorIterator<ASkyLight> It(World);It;++It){
      auto* Sky=It->GetLightComponent();
      if(!Sky||!Sky->ComponentHasTag(TEXT("TerraParkReflection")))continue;
      Reflections=Sky->SourceType==SLS_CapturedScene&&!Sky->bRealTimeCapture&&
          !Sky->bLowerHemisphereIsBlack&&Sky->SkyDistanceThreshold<=660&&Sky->CubemapResolution>=256;
    }
    Check(TEXT("daylight points away from the photographed solar disc"),Error<.06f&&SunPower>1,Error);
    Check(TEXT("world length contact shadows are enabled"),Working,Working);
    Check(TEXT("park reflection probe includes nearby terrain and lower hemisphere"),Reflections,Reflections);
  }
  void Weather(FProbe Check,bool Wet)const{
    float Intensity=-1;
    for(TActorIterator<ADirectionalLight> It(Park.GetWorld());It;++It){
      const auto* Source=Cast<UDirectionalLightComponent>(It->GetLightComponent());
      if(Source&&Source->ComponentHasTag(TEXT("TerraSolar")))Intensity=Source->Intensity;
    }
    TInlineComponentArray<UProceduralMeshComponent*> Sets(&Park);
    bool RainValid=false;
    int Count=0;
    for(auto* C:Sets)if(C->ComponentHasTag(TEXT("TerraRain"))){
      auto* S=C->GetProcMeshSection(0);
      Count=S?S->ProcVertexBuffer.Num()/4:0;
      RainValid=S&&!S->bEnableCollision&&C->GetCollisionEnabled()==ECollisionEnabled::NoCollision&&
          C->IsVisible()==Wet&&Count>10000&&C->GetMaterial(0)&&
          C->GetMaterial(0)->GetBlendMode()==BLEND_Translucent&&(!Wet||C->WasRecentlyRendered(.5f));
    }
    if(Wet){
      Check(TEXT("cloud cover reduces direct light"),Park.Rain&&Intensity>0&&Intensity<SunPower*.24f,Intensity);
      Check(TEXT("translucent streak volume renders without collision"),RainValid,Count);
    }else{
      Check(TEXT("leaving the rain restores the daylight"),!Park.Rain&&SunPower>0&&FMath::IsNearlyEqual(Intensity,SunPower),Intensity);
      Check(TEXT("streaks stop once the front passes"),RainValid,Count);
    }
    UE_LOG(LogTemp,Display,TEXT("TERRA_WEATHER rain=%d direct=%.2f quads=%d"),Wet?1:0,Intensity,Count);
  }

  void CarView(bool Road){
    const FVector Focus=Car.GetActorLocation();
    Look(Focus+(Road?FVector(550,-488,85):FVector(-654,617,127)),Focus+FVector(0,0,13),43);
  }
  bool Step(float Dt,FProbe Check,FCapture Take){
    Time+=Dt;
    switch(Phase){
    case 0:
      Begin();Advance();break;
    case 1:
      if(Time>2.0f){
        InspectStand(Check);
        CheckSun(Check);
        Take(TEXT("pasture-before.png"));
        Press(Witness,0);
        Advance();
      }
      break;
    case 2:
      if(Time>.35f){
        FTransform After;
        Check(TEXT("a zero load leaves the live root untouched"),
            ReadBack(Witness,After)&&After.Equals(Witness.Before,.01),0);
        Press(Witness,4800);
        Advance();
      }
      break;
    case 3:
      if(Time>.45f){
        Check(TEXT("a loaded footprint bends the root forward"),Lean(Witness),Park.CrushedPlantCount);
        Car.TestBrake=0;Car.TestThrottle=.64f;
        Advance();
      }
      break;
    case 4:
      if(Car.ContactCount>=3)++ContactFrames;
      Look(Car.GetActorLocation()+FVector(-523,-426,-8),Car.GetActorLocation()+FVector(-151,0,-35),41);
      if(Car.GetActorLocation().X>Start.X+1360||Time>7.f){
        Car.TestThrottle=0;Car.TestBrake=1;
        InspectRide(Check);
        Take(TEXT("pasture-contact.png"));
        Advance();
      }
      break;
    case 5:
      if(Time>.65f){
        Look(Start+FVector(372,-179,58),Start+FVector(773,0,2),52);
        Advance();
      }
      break;
    case 6:
      if(Time>.8f){
        Take(TEXT("pasture-track.png"));
        Advance();
      }
      break;
    case 7:
      if(Time>.35f){
        const auto High=Ground(21840,18750);
        Look(High+FVector(-400,-600,350),High+FVector(2010,2810,555),65);
        Advance();
      }
      break;
    case 8:
      if(Time>1.75f){
        FTransform Old;
        Check(TEXT("the far camera recycles old meadow draw slots"),!ReadBack(Witness,Old),0);
        Press(Remote,4800);
        Take(TEXT("mountain-approach.png"));
        Advance();
      }
      break;
    case 9:
      if(Time>.35f){
        Look(Start+FVector(490,140,24),Start+FVector(775,231,11),51);
        Advance();
      }
      break;
    case 10:
      if(Time>1.05f){
        Check(TEXT("a trampled plant keeps its pose after a round trip"),Lean(Witness),0);
        Check(TEXT("contact outside the active tiles is visible on return"),Lean(Remote),0);
        Take(TEXT("pasture-return.png"));
        Advance();
      }
      break;
    case 11:
      if(Time>.45f){
        Car.TeleportZone(1);
        Park.ResetSoil();
        Advance();
      }
      break;
    case 12:
      if(Time>.75f){
        FTransform A,B;
        Check(TEXT("soil reset restores both plant heights and orientations"),
            ReadBack(Witness,A)&&ReadBack(Remote,B)&&A.Equals(Witness.Before,.03)&&B.Equals(Remote.Before,.03),0);
        DrawPavement(Check);
        Advance();
      }
      break;
    case 13:
      if(Time>1.35f){
        ReadPavement(Check);
        Take(TEXT("road-transfer.png"));
        Advance();
      }
      break;
    case 14:
      if(Time>.45f){
        Park.ResetSoil();
        Car.SelectVehicle(11,false);
        Car.ResetUpgrades(false);
        Car.TeleportZone(1);
        Park.GetWorld()->GetFirstPlayerController()->SetViewTarget(Camera);
        Car.TestThrottle=0;Car.TestBrake=1;
        Advance();
      }
      break;
    case 15:
      CarView(true);
      if(Time>2.4f){
        Check(TEXT("soil reset erases the deposited strips"),Park.TireMarkCount()==0,Park.TireMarkCount());
        Take(TEXT("straight-sun.png"));
        Advance();
      }
      break;
    case 16:
      if(Time>.4f){
        Park.SetRain(true);
        Advance();
      }
      break;
    case 17:
      if(Time>3.25f){
        Weather(Check,true);
        Take(TEXT("straight-overcast.png"));
        Advance();
      }
      break;
    case 18:
      if(Time>.5f){
        const FTransform Frame=Car.GetActorTransform();
        Look(Frame.TransformPosition(FVector(-38,-33,66)),Frame.TransformPosition(FVector(870,-28,20)),76);
        Advance();
      }
      break;
    case 19:
      if(Time>1.5f){
        Take(TEXT("straight-driver.png"));
        Advance();
      }
      break;
    case 20:
      if(Time>.4f){
        Park.SetRain(false);
        const FVector Sign=Park.Spawns[0]+FVector(700,630,0);
        const FVector Face=Ground(Sign.X,Sign.Y)+FVector(0,0,193);
        Look(Face+FVector(-530,-189,-95),Face,50);
        Advance();
      }
      break;
    case 21:
      if(Time>3.45f){
        Weather(Check,false);
        Take(TEXT("pine-sign.png"));
        Advance();
      }
      break;
    case 22:
      if(Time>.4f){
        Dune(Check);
        Advance();
      }
      break;
    case 23:
      if(Time>2.3f){
        Check(TEXT("Bronco holds the sand approach on its own suspension"),
            Car.ContactCount==4&&Car.FourDrive&&DuneDistance()<-1100,Car.ContactCount);
        Take(TEXT("copper-approach.png"));
        Advance();
      }
      break;
    case 24:
      if(Time>.24f){
        Car.TestBrake=0;
        Car.TestThrottle=1;
        Advance();
      }
      break;
    case 25:
      SandTravel();
      if(!Crested&&(DuneDistance()>-123||Time>9.4f)){
        Crested=true;
        Take(TEXT("copper-crest.png"));
      }else if(ReachCM>805||Time>10.2f){
        Car.TestSteer=Car.TestThrottle=0;
        Car.TestBrake=1;
        Check(TEXT("the approach and descent carry real sand load"),OnSand>25,OnSand);
        Check(TEXT("axles support the car through the rounded ridge"),OverRidge>5,OverRidge);
        Check(TEXT("the driven path crosses the measured face"),
            ReachCM>805&&TrackErrorCM<225&&!Car.Overturned,TrackErrorCM);
        Check(TEXT("the vehicle descends more than four metres past the crest"),
            BottomCM>400,BottomCM);
        Check(TEXT("the tires cut into the settled surface"),DeepestCM>.4f,DeepestCM);
        Take(TEXT("copper-descent.png"));
        Advance();
      }
      break;
    case 26:
      if(Time>1.45f){
        int Samples=0;
        float MaxError=0;
        const bool Traced=Park.ProbeSoilCollision(Samples,MaxError);
        Check(TEXT("live sand collision covers the rendered rut vertices"),Traced&&Samples>=25,Samples);
        Check(TEXT("the deformed surface and contact triangles still agree"),Traced&&MaxError<.15f,MaxError);
        UE_LOG(LogTemp,Display,TEXT("TERRA_DUNE crown=%.3f reach=%.1f lateral=%.1f drop=%.1f sink=%.3f frames=%d onRidge=%d probes=%d gap=%.4f cm"),
            TopCM,ReachCM,TrackErrorCM,BottomCM,DeepestCM,OnSand,OverRidge,Samples,MaxError);
        Look(Crown+FVector(417,54,-35),Crown+Downhill*191-FVector(0,0,103),55);
        Advance();
      }
      break;
    case 27:
      if(Time>.9f){
        Take(TEXT("copper-ruts.png"));
        Advance();
      }
      break;
    case 28:
      if(Time>.4f){
        auto* PC=Park.GetWorld()->GetFirstPlayerController();
        PC->SetViewTarget(&Car);
        Camera->Destroy();
        Car.SelectVehicle(0,false);
        Car.TeleportZone(0);
        Park.ResetSoil();
        return true;
      }
      break;
    }
    return false;
  }
};
} // namespace

bool Tick(ATerraVehicle* Vehicle,float Dt,FProbe Check,FCapture Capture){
  static TUniquePtr<FStudy> Study;
  if(!Study)Study=MakeUnique<FStudy>(*Vehicle);
  if(!Study->Step(Dt,Check,Capture))return false;
  Study.Reset();
  return true;
}
} // namespace TerraHabitatValidation
