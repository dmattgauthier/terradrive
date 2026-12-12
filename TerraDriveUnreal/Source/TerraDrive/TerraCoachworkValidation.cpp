#include "TerraCoachworkValidation.h"
#include "TerraVehicle.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Components/BoxComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "GameFramework/HUD.h"
#include "GameFramework/PlayerController.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "ProceduralMeshComponent.h"
#include "StaticMeshResources.h"

namespace TerraCoachworkValidation {
namespace {
enum View { FrontHub,RearHub,Approach,Departure,Cabin,Driver,FrontSpring,AirStores,Soil,Underbody,ViewCount };
const TCHAR* Labels[]={TEXT("front-hub"),TEXT("rear-hub"),TEXT("approach"),TEXT("departure"),
                       TEXT("cabin"),TEXT("driver"),TEXT("front-spring"),TEXT("air-stores"),
                       TEXT("soil"),TEXT("underbody")};
static_assert(UE_ARRAY_COUNT(Labels)==ViewCount);
struct FState {
  TWeakObjectPtr<ATerraVehicle> Vehicle;
  TWeakObjectPtr<ACameraActor> Camera;
  int Car=0,Phase=0,Pose=0;
  float Time=0;
  FTransform Rest;
  void Next(int Step){Time=0;Phase=Step;}
} State;

constexpr int Around=48,DetailSteps=8,Elevations=4;
void PlaceCamera(ATerraVehicle* V,const FVector& Eye,const FRotator& Rotation,float Field){
  if(!State.Camera.IsValid())State.Camera=V->GetWorld()->SpawnActor<ACameraActor>();
  State.Camera->SetActorLocationAndRotation(Eye,Rotation);
  State.Camera->GetCameraComponent()->SetFieldOfView(Field);
  if(auto* PC=Cast<APlayerController>(V->GetController())){
    if(PC->GetViewTarget()!=State.Camera.Get())PC->SetViewTarget(State.Camera.Get());
    if(auto* H=PC->GetHUD())H->bShowHUD=false;
  }
}

// Keep the camera level at mid-height on the four cardinal axes. Leave
// enough room at the nearest face for both tires and the roof. These
// views expose lamp proportions and silhouette without the elevated
// walkaround's foreshortening. The parked vehicle has its brake released.
void Elevation(ATerraVehicle* V,const FBox& Box,double Floor,double Height){
  const auto& T=V->Body->GetComponentTransform();
  const int Side=State.Pose-Around-DetailSteps;
  const bool End=Side%2==0;
  const FVector Direction=End?FVector(1,0,0):FVector(0,-1,0);
  const FVector Target(Box.GetCenter().X,0,Floor+.50*Height);
  const FVector Size=Box.GetSize();
  const double Width=End?FMath::Max(Size.Y,FMath::Abs(Box.Min.Y)*2):Size.X;
  const double Face=End?Size.X*.5:Size.Y*.5;
  const double FrameWidth=FMath::Max(Width,Height*16./9.)*1.15;
  const double Distance=FrameWidth*(End?2.07:1.64);
  const FVector WorldTarget=T.TransformPosition(Target);
  const FVector Eye=T.TransformPosition(Target+Direction*((Face+Distance)*(Side<2?1.:-1.)));
  const float Field=FMath::RadiansToDegrees(2.*FMath::Atan(.5*FrameWidth/Distance));
  PlaceCamera(V,Eye,(WorldTarget-Eye).Rotation(),Field);
}

// Keep the lens, radius and pivot fixed around each parked vehicle. A
// separate slow pan shows changing highlights over the forward shoulder.
void OrbitFrame(ATerraVehicle* V){
  const auto& T=V->Body->GetComponentTransform();
  const auto Box=V->Body->GetStaticMesh()->GetBoundingBox();
  const double H=V->SpecValue(TEXT("height"),1.9f)*100;
  const double Floor=-V->SpecValue(TEXT("cgHeight"),.76f)*100;
  const double W=Box.GetSize().Y;
  const double L=Box.GetSize().X;
  const double Height=FMath::Max(H,Box.Max.Z-Floor);
  if(State.Pose>=Around+DetailSteps){
    if(State.Pose==Around+DetailSteps){
      V->Brake=0;
      V->UpdateLamps();
    }
    Elevation(V,Box,Floor,Height);
    return;
  }
  const bool Close=State.Pose>=Around;
  const double Angle=FMath::DegreesToRadians(Close?25.+6.5*(State.Pose-Around):360.*State.Pose/Around);
  const bool Tube=State.Car==10;
  // The monster's four tires extend far outside the fibreglass shell.
  const double Radius=Close?W*1.22:FMath::Max(FMath::Sqrt(L*L+W*W)*1.59,Height*(Tube?4.32:3.73));
  const auto Target=T.TransformPosition(FVector(Box.GetCenter().X+(Close?.28*L:0),Close?-.344*W:0,
    Floor+(Close?.526:Tube?.465:.51)*Height));
  const FVector Eye=Target+T.TransformVectorNoScale(FVector(FMath::Cos(Angle)*Radius,-FMath::Sin(Angle)*Radius,Height*(Close?.46:.49)));
  PlaceCamera(V,Eye,(Target-Eye).Rotation(),Close?31.f:40.f);
}

bool InFrame(ATerraVehicle* V){
  auto* PC=Cast<APlayerController>(V->GetController());
  if(!PC||!V->Body->WasRecentlyRendered(.4f))return false;
  if(State.Pose>=Around&&State.Pose<Around+DetailSteps)return true;
  int X=0,Y=0;
  PC->GetViewportSize(X,Y);
  auto Inside=[&](const FVector& Point){
    FVector2D Screen;
    return PC->ProjectWorldLocationToScreen(Point,Screen)&&Screen.X>12&&Screen.Y>12&&Screen.X<X-12&&Screen.Y<Y-12;
  };
  const double R=V->TireDiameter()*1.27;
  for(const auto& Wheel:V->Wheels){
    if(!Inside(Wheel->GetComponentLocation()-V->GetActorUpVector()*R))return false;
  }
  const FBox Box=V->Body->GetStaticMesh()->GetBoundingBox();
  if(State.Pose>=Around+DetailSteps){
    const auto& T=V->Body->GetComponentTransform();
    for(const double Xp:{Box.Min.X,Box.Max.X})for(const double Yp:{Box.Min.Y,Box.Max.Y}){
      if(!Inside(T.TransformPosition(FVector(Xp,Yp,Box.Max.Z))))return false;
    }
    if(V->BrakeLamps.IsEmpty())return false;
    for(auto Light:V->BrakeLamps){
      if(!Light||FMath::Abs(Light->K2_GetScalarParameterValue(TEXT("TerraLamp")))>.001f)return false;
    }
  }
  return Inside(V->Body->GetComponentTransform().TransformPosition(FVector(Box.GetCenter().X,0,Box.Max.Z)));
}

void Frame(ATerraVehicle* V){
  const FVector F=V->GetActorForwardVector(),S=V->GetActorRightVector(),U=V->GetActorUpVector();
  const auto& T=V->Body->GetComponentTransform();
  const FBox Box=V->Body->GetStaticMesh()->GetBoundingBox();
  const double R=V->SpecValue(TEXT("tireRadius"),.42f)*100;
  const double Height=V->SpecValue(TEXT("height"),1.9f)*100;
  const double CenterZ=Height*.50-V->SpecValue(TEXT("cgHeight"),.76f)*100;
  const double Width=Box.GetSize().Y;
  const double Size=FMath::Max(Box.GetSize().X,Height*1.778);
  float Field=40;
  FVector Target=T.TransformPosition(FVector(Box.GetCenter().X,0,CenterZ));
  FVector Eye=Target-S*Size*1.63+U*6;
  switch(State.Pose){
  case FrontHub:case RearHub:{
    const bool Front=State.Pose==FrontHub;
    const int Wheel=Front?0:V->WheelCount()-1;
    Target=V->Wheels[Wheel]->GetComponentLocation();
    Eye=Target+(Front?-S:S)*(R*6.38)+U*(R*.31)+(Front?F:-F)*(R*.53);
    break;
  }
  case Approach:
    Target=T.TransformPosition(FVector(Box.Max.X-21,0,CenterZ-Height*.12));
    if(State.Car==10){
      Target=T.TransformPosition(FVector(Box.Max.X-36,0,CenterZ+Height*.087));
      Eye=Target+(F*.958-S*.29)*(Height*2.24)-U*(Height*.114);
    }else Eye=Target+(F*.958-S*.29)*(Width*1.57)-U*(Height*.065);
    break;
  case Departure:
    Eye=Target-(S*.644+F*.765)*Size*1.58+U*(Height*.083);
    break;
  case Cabin:{
    // Anchor on the loaded wheel, including the 6x6's deck offset and
    // the position of the right-hand-drive coupe. Look across the dash.
    const FVector C=V->Handwheel->GetRelativeLocation();
    Target=T.TransformPosition(FVector(C.X+24,C.Y*.48,C.Z));
    Eye=T.TransformPosition(FVector(C.X-(State.Car==10?33:54),C.Y*.15,C.Z+26.6));
    Field=94;
    break;
  }
  case FrontSpring:case AirStores:{
    // Shoot between the tread shoulder and arch lip from the light side.
    const bool Front=State.Pose==FrontSpring;
    const double CG=V->SpecValue(TEXT("cgHeight"))*100.;
    Target=T.TransformPosition(Front?FVector(210,-56,102-CG):FVector(-169,-69,116-CG));
    Eye=T.TransformPosition(Front?FVector(234,-158,96-CG):FVector(-156,-195,65-CG));
    Field=Front?47.f:68.f;
    break;
  }
  case Underbody:
    Eye=Target-U*(Size*1.68+Height*.42);
    break;
  default: break;
  }
  const auto Rotation=State.Pose==Underbody?FRotationMatrix::MakeFromXY(Target-Eye,F).Rotator():(Target-Eye).Rotation();
  PlaceCamera(V,Eye,Rotation,Field);
}

// Use the production contact, parcel and texture upload path. No material
// parameter is set by the fixture and no particle is inserted by the test.
void Spray(ATerraVehicle* V,bool Loaded,int Surface,int Steps){
  const float Radius=V->SpecValue(TEXT("tireRadius"),.42f);
  for(int I=0;I<V->WheelCount();++I){
    auto& W=V->WheelState[I];
    W.ContactValid=I%2==0;
    W.Load=Loaded?5500:0;W.LongSpeed=6;W.LateralSpeed=0;W.Omega=14/Radius;
    W.Slip=1.33f;W.Footprint=.32f;W.Constructed=false;
    W.ForceForward=V->GetActorForwardVector();W.PointVelocity=W.ForceForward*6;
    W.Center=V->Wheels[I]->GetComponentLocation();
    W.Contact=W.Center-V->GetActorUpVector()*(Radius*100);
    W.Ground=V->Terrain->Sample(W.Contact);
    W.Ground.Surface=Surface;W.Ground.Normal=V->GetActorUpVector();W.Ground.Water=0;
  }
  for(int I=0;I<Steps;++I)V->AdvanceSprayForValidation(.05f);
  for(auto& W:V->WheelState)W.ContactValid=false;
  for(int I=0;I<44;++I)V->AdvanceSprayForValidation(.05f);
}

// Clean paint must have zero overlays. Looking for every nominated
// finish in that state would report a missing film on each clean car.
int OverlayCount(ATerraVehicle* V){
  int Count=0;
  for(int I=0;I<V->Body->GetNumMaterials();++I)
    if(V->Body->GetOverlayMaterial(true,I))++Count;
  return Count;
}

bool Attached(ATerraVehicle* V,int& Count){
  Count=0;bool Paint=false;
  TSet<FString> Bound;
  const auto& Geometry=V->Body->GetStaticMesh()->GetRenderData()->LODResources[0];
  for(int I=0;I<V->Body->GetNumMaterials();++I){
    auto* M=V->Body->GetMaterial(I);
    auto* Overlay=V->Body->GetOverlayMaterial(true,I);
    if(!M||!Overlay)continue;
    ++Count;
    const FString Name=M->GetName();
    if(Overlay!=V->BodyLayer.Get()||M->GetBlendMode()!=BLEND_Opaque||Cast<UMaterialInstanceDynamic>(M))return false;
    if(!Geometry.Sections.ContainsByPredicate([I](const FStaticMeshSection& S){
      return S.NumTriangles&&S.MaterialIndex==I;
    }))return false;
    const int Tag=Name.Find(TEXT("_M_"),ESearchCase::CaseSensitive,ESearchDir::FromEnd);
    Bound.Add(Tag<0?Name:Name.RightChop(Tag+1));
    if(Name.Contains(TEXT("_paint_")))Paint=true;
  }
  const auto& Slots=V->Terrain->Data->GetArrayField(TEXT("vehicles"))[State.Car]->AsObject()->GetArrayField(TEXT("weatherSlots"));
  for(const auto& Id:Slots)if(!Bound.Contains(Id->AsString())){
    UE_LOG(LogTemp,Warning,TEXT("TERRA_UNBOUND_PANEL car=%d slot=%s"),State.Car,*Id->AsString());
    return false;
  }
  return Count==Slots.Num()&&Bound.Num()==Count&&Paint;
}

void Impact(ATerraVehicle* V){
  const auto* Mesh=V->Body->GetStaticMesh().Get();
  const auto Box=Mesh->GetBoundingBox();
  const auto& Positions=Mesh->GetRenderData()->LODResources[0].VertexBuffers.PositionVertexBuffer;
  const FVector Side(Box.GetCenter().X,Box.Min.Y,-20);
  FVector Point=Side;double Best=DBL_MAX;
  for(uint32 I=0;I<Positions.GetNumVertices();++I){
    const FVector P(Positions.VertexPosition(I));
    const double D=FVector::DistSquared(P,Side);if(D<Best){Best=D;Point=P;}
  }
  FHitResult Hit;Hit.ImpactPoint=V->Body->GetComponentTransform().TransformPosition(Point);
  Hit.ImpactNormal=V->GetActorRightVector();
  V->SetDamageEnabled(true,false);
  V->RegisterDamageImpact(Hit.ImpactNormal*(600.f*V->Mass),Hit,false);
  V->AdvanceSprayForValidation(.15f);
}

bool DentsFollow(ATerraVehicle* V){
  auto* Layer=V->DentedLayer.Get();
  if(!Layer||!Layer->IsVisible()||Layer->GetCollisionEnabled()!=ECollisionEnabled::NoCollision||
     !V->DamageBody||!V->DamageBody->IsVisible()||V->DeformedVertexCount==0)return false;
  int Panels=0;
  for(int I=0;I<Layer->GetNumSections();++I){
    const auto* Film=Layer->GetProcMeshSection(I);const auto* Metal=V->DamageBody->GetProcMeshSection(I);
    if(!Film||Film->ProcVertexBuffer.IsEmpty())continue;
    if(!Metal||Metal->ProcVertexBuffer.Num()!=Film->ProcVertexBuffer.Num()||Film->bEnableCollision)return false;
    for(int J=0;J<Film->ProcVertexBuffer.Num();++J){
      if(!Film->ProcVertexBuffer[J].Position.Equals(Metal->ProcVertexBuffer[J].Position,.001))return false;
    }
    ++Panels;
  }
  return Panels>0;
}
}

bool Tick(ATerraVehicle* V,float Dt,TFunctionRef<void(const FString&,bool,float)> Check,TFunctionRef<void(const TCHAR*)> Capture){
  if(State.Vehicle.Get()!=V){State=FState();State.Vehicle=V;}
  State.Time+=Dt;
  const FString Label=FString::Printf(TEXT("Coachwork %d "),State.Car);
  if(State.Phase==0){
    V->SetGarage(true);V->SelectVehicle(State.Car);V->ResetUpgrades(false);
    V->Terrain->SetRain(false);V->SetGarage(false);V->TeleportZone(1);
    if(FParse::Param(FCommandLine::Get(),TEXT("TerraOrbitOnly"))){
      // The trail stake at -159.82 / 105.05 m crossed the rear wheel
      // from behind. Use the midpoint of the clear stretch of tarmac.
      FVector P=V->GetActorLocation();
      P.X=-12700.;
      P.Z+=V->Terrain->Height(P.X,P.Y)-V->Terrain->Spawns[1].Z;
      V->SetActorLocation(P,false,nullptr,ETeleportType::TeleportPhysics);
    }
    V->TestDriverInput=false;
    V->TestThrottle=V->TestSteer=0;V->TestBrake=1;
    const int Count=OverlayCount(V);
    Check(Label+TEXT("fresh selection has clear paint and no retained overlays"),
          Count==0&&V->PanelFilm(false)==FLinearColor::Transparent&&V->PanelFilm(true)==FLinearColor::Transparent,Count);
    State.Pose=0;State.Next(1);return false;
  }
  if(State.Phase==1){
    if(State.Time<2)return false;
    V->SetActorTickEnabled(false);V->Chassis->SetSimulatePhysics(false);
    State.Rest=V->GetActorTransform();
    if(FParse::Param(FCommandLine::Get(),TEXT("TerraOrbitOnly"))){
      OrbitFrame(V);State.Next(4);return false;
    }
    Spray(V,false,2,12);
    Check(Label+TEXT("unloaded wheelspin cannot dirty the body"),V->PanelFilm(false).R==0,V->PanelFilm(false).R);
    Frame(V);State.Next(2);return false;
  }
  if(State.Phase==4){
    const bool Close=State.Pose>=Around;
    // Give temporal history a chance to settle after the lens change,
    // then sample every other frame during the close pass.
    if(State.Pose>=Around+DetailSteps&&State.Time<.92f)return false;
    if(State.Time<((State.Pose==0||State.Pose==Around)?1.f:Close?0.f:.26f))return false;
    Check(Label+FString::Printf(TEXT("orbit view %d"),State.Pose),InFrame(V),State.Pose);
    Capture(*FString::Printf(TEXT("orbit-%d-%02d.png"),State.Car,State.Pose));
    State.Next(5);return false;
  }
  if(State.Phase==5){
    if(++State.Pose<Around+DetailSteps+Elevations){
      OrbitFrame(V);State.Next(4);return false;
    }
    V->Chassis->SetSimulatePhysics(true);V->SetActorTickEnabled(true);
    if(++State.Car==ATerraVehicle::VehicleCount)return true;
    State.Next(0);return false;
  }
  if(State.Phase==2){
    if(State.Time<1.45f)return false;
    const bool Interior=State.Pose==Cabin;
    const bool Active=V->Body->WasRecentlyRendered(.4f)&&
        (State.Pose!=FrontHub||V->Wheels[0]->WasRecentlyRendered(.4f))&&
        (State.Pose!=RearHub||V->Wheels[V->WheelCount()-1]->WasRecentlyRendered(.4f));
    Check(Label+FString(Labels[State.Pose])+TEXT(" shows the fitted geometry"),
          Active&&(!Interior||V->Body->Bounds.GetBox().IsInside(State.Camera->GetActorLocation())),State.Pose);
    Capture(*FString::Printf(TEXT("coachwork-%d-%s.png"),State.Car,Labels[State.Pose]));
    State.Next(3);return false;
  }
  if(State.Phase==3){
    if(State.Time<.24f)return false;
    if(++State.Pose==FrontSpring&&State.Car!=9)State.Pose=Soil;
    if(State.Pose==ViewCount){
      V->SetActorTransform(State.Rest,false,nullptr,ETeleportType::TeleportPhysics);
      V->Chassis->SetSimulatePhysics(true);V->SetActorTickEnabled(true);
      if(++State.Car==ATerraVehicle::VehicleCount)return true;
      State.Next(0);return false;
    }
    if(State.Pose==Soil){
      Spray(V,true,2,83);
      const auto L=V->PanelFilm(false),R=V->PanelFilm(true);
      const auto LS=V->PanelFilm(false,true),RS=V->PanelFilm(true,true);
      UE_LOG(LogTemp,Display,TEXT("TERRA_COAT car=%d left=%.5f right=%.5f wet=%.5f sumLeft=%.4f sumRight=%.4f"),
        State.Car,L.R,R.R,L.A,LS.R,RS.R);
      Check(Label+TEXT("loaded left wheels leave wet mud on that side"),
        L.R>.11f&&L.A>.04f&&R.R<L.R*.4f&&L.B==0&&LS.R>1&&RS.R<LS.R*.025f,L.R-R.R);
      int Count=0;
      const bool Bound=Attached(V,Count);
      Check(Label+TEXT("only nominated opaque exterior materials carry the layer"),Bound,Count);
    }
    if(State.Pose==Underbody){
      if(State.Car==0){
        Impact(V);
        Check(TEXT("Weather layer tracks the deformed panel without collision"),DentsFollow(V),V->DeformedVertexCount);
        V->SetDamageEnabled(false,false);
        Check(TEXT("Repair restores the dirty static body and retires the dent layer"),
            V->Body->IsVisible()&&(!V->DentedLayer||!V->DentedLayer->IsVisible())&&V->PanelFilm(false).R>.10f,V->PanelFilm(false).R);
        const float Before=V->PanelFilm(false).R;
        V->Terrain->SetRain(true);
        for(int Step=0;Step<12;++Step)V->AdvanceSprayForValidation(3);
        Check(TEXT("Rain rinses the mud without new contacts"),V->PanelFilm(false).R<Before*.5f,V->PanelFilm(false).R);
        V->Terrain->SetRain(false);
        V->ClearCoachworkWeather();Spray(V,true,5,40);
        const auto Sand=V->PanelFilm(false);
        Check(TEXT("Dune contact leaves dry dust"),Sand.G>.05f&&Sand.R==0&&Sand.B==0&&Sand.A==0,Sand.G);
        V->ClearCoachworkWeather();Spray(V,true,6,40);
        const auto Snow=V->PanelFilm(false);
        Check(TEXT("Snow contact leaves ice without mud"),Snow.B>.12f&&Snow.R==0&&Snow.G==0,Snow.B);
        V->ClearCoachworkWeather();
        const int Count=OverlayCount(V);
        Check(TEXT("Terrain reset cleanup removes the complete weather layer"),Count==0&&V->PanelFilm(false)==FLinearColor::Transparent,Count);
      }
      // Lift the frozen assembly only for the inspection frame. The chassis
      // is restored before simulation resumes and no terrain is displaced.
      V->SetActorLocation(State.Rest.GetLocation()+FVector(0,0,1900),false,nullptr,ETeleportType::TeleportPhysics);
    }
    Frame(V);State.Next(2);
  }
  return false;
}
}
