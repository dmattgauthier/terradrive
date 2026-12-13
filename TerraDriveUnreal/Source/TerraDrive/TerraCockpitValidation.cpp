#include "TerraCockpitValidation.h"
#include "TerraVehicle.h"
#include "TerraUnits.h"
#include "Camera/CameraComponent.h"
#include "Camera/CameraActor.h"
#include "Engine/World.h"
#include "Components/BoxComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Components/SceneCaptureComponent2D.h"
#include "Engine/StaticMesh.h"
#include "Engine/Texture2D.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Materials/Material.h"
#include "TextureResource.h"
#include "StaticMeshResources.h"
#include "GameFramework/HUD.h"
#include "GameFramework/PlayerController.h"
#include "GameFramework/SpringArmComponent.h"
#include "Materials/MaterialInstanceDynamic.h"

namespace TerraCockpitValidation {
namespace {
struct FRun {
  TWeakObjectPtr<ATerraVehicle> Vehicle;
  TWeakObjectPtr<ACameraActor> Column;
  int Car=0,Phase=0;
  float Time=0,PeakCharge=0,PeakChargeError=0,PeakTiltError=0,StartPSI=0;
  float PeakPower=0,PeakPowerError=0;
  void Next(int N){Time=0;Phase=N;}
} Run;

int CockpitResolution(ATerraVehicle* V){
  if(!V->Instruments)return 0;
  TArray<UTexture*> Used;
  const UMaterialInterface* Cluster=V->Instruments;
  Cluster->GetUsedTextures(Used);
  for(auto* Texture:Used){
    const auto* Atlas=Cast<UTexture2D>(Texture);
    if(Atlas&&Atlas->GetName().StartsWith(TEXT("Cabin_"))&&Atlas->GetSizeY()==1024&&
       Atlas->NeverStream&&Atlas->GetNumResidentMips()==Atlas->GetNumMips())return Atlas->GetSizeX();
  }
  return 0;
}

int ViewContrast(ATerraVehicle* V,const FJsonObject& Config,int Side){
  // Verify the actual render target and every linked material slot.
  // This GPU readback is confined to the explicit cockpit test route.
  TInlineComponentArray<USceneCaptureComponent2D*> Cameras(V);
  for(const auto& Item:Config.GetArrayField(TEXT("mirrors"))){
    const auto M=Item->AsObject();
    if(int(M->GetNumberField(TEXT("side")))!=Side)continue;
    const auto& P=M->GetArrayField(TEXT("origin"));
    const FVector Origin(P[0]->AsNumber(),P[1]->AsNumber(),P[2]->AsNumber());
    for(auto* Lens:Cameras){
      if(!Lens->ComponentHasTag(TEXT("TerraMirror"))||!Lens->GetRelativeLocation().Equals(Origin,.02))continue;
      UTextureRenderTarget2D* Image=Lens->TextureTarget;
      if(!Image||!Lens->IsVisible()||Lens->bCaptureEveryFrame||Lens->bCaptureOnMovement||
         Lens->GetRelativeRotation().Vector().X>-.85||
         Lens->GetRelativeRotation().Vector().Y*Side<-.001||
         FMath::Abs(double(Image->SizeX)/Image->SizeY-M->GetNumberField(TEXT("aspect")))>.05)return -1;
      const auto& Slots=M->GetArrayField(TEXT("slots"));
      if(Slots.Num()!=(Side&&(Run.Car==3||Run.Car==6)?2:1))return -2;
      for(const auto& Slot:Slots){
        bool Found=false;
        for(int I=0;I<V->Body->GetNumMaterials();++I){
          auto* Pane=Cast<UMaterialInstanceDynamic>(V->Body->GetMaterial(I));
          if(Pane&&Pane->GetBaseMaterial()->GetName()==Slot->AsString()&&
            Pane->K2_GetTextureParameterValue(TEXT("TerraReflection"))==Image&&
            Pane->K2_GetScalarParameterValue(TEXT("TerraReflectionGain"))>.4f)Found=true;
        }
        if(!Found)return -3;
      }
      auto* Resource=Image->GameThread_GetRenderTargetResource();
      TArray<FColor> Pixels;
      if(!Resource||!Resource->ReadPixels(Pixels)||Pixels.Num()!=Image->SizeX*Image->SizeY)return -4;
      int Bright=0,Dark=255;
      for(const auto& RGB:Pixels){
        const int L=(RGB.R+2*RGB.G+RGB.B)/4;
        Bright=FMath::Max(Bright,L);Dark=FMath::Min(Dark,L);
      }
      return Bright-Dark;
    }
  }
  return -5;
}

bool ClusterLinked(ATerraVehicle* V){
  if(!V->Instruments||!V->Body->GetStaticMesh())return false;
  const auto& Geometry=V->Body->GetStaticMesh()->GetRenderData()->LODResources[0];
  for(const auto& Section:Geometry.Sections)
    if(Section.NumTriangles&&V->Body->GetMaterial(Section.MaterialIndex)==V->Instruments)return true;
  return false;
}
}

bool Tick(ATerraVehicle* V,float Dt,TFunctionRef<void(const FString&,bool,float)> Check,TFunctionRef<void(const TCHAR*)> Capture){
  if(Run.Vehicle.Get()!=V){Run=FRun();Run.Vehicle=V;}
  Run.Time+=Dt;
  auto* PC=Cast<APlayerController>(V->GetController());
  const FString Label=FString::Printf(TEXT("Cockpit %d "),Run.Car);
  auto Photo=[&](const TCHAR* Name){Capture(*FString::Printf(TEXT("driving-%d-%s.png"),Run.Car,Name));};
  if(Run.Phase==0){
    V->SetGarage(true);V->SelectVehicle(Run.Car);V->ResetUpgrades(false);
    V->Terrain->SetRain(false);V->SetGarage(false);V->TeleportZone(1);
    V->TestDriverInput=false;V->TestThrottle=V->TestSteer=0;V->TestBrake=1;
    V->SetNearCamera(false);V->CycleCamera();
    PC->SetViewTarget(V);
    if(PC->GetHUD())PC->GetHUD()->bShowHUD=false;
    Run.Next(1);return false;
  }
  const auto Spec=V->Terrain->Data->GetArrayField(TEXT("vehicles"))[Run.Car]->AsObject();
  const auto Config=Spec->GetObjectField(TEXT("cockpit"));
  auto Point=[&](const TCHAR* Name){
    const auto& P=Config->GetArrayField(Name);
    return FVector(P[0]->AsNumber(),P[1]->AsNumber(),P[2]->AsNumber());
  };
  auto Read=[&](const TCHAR* Key){return V->Instruments?V->Instruments->K2_GetScalarParameterValue(Key):-1.f;};
  if(Run.Phase==1){
    if(Run.Time<1.8f)return false;
    Check(Label+TEXT("near view retained on first cycle"),!V->UsingCockpit()&&
          V->Camera->GetAttachParent()==V->CameraArm&&V->Camera->FieldOfView==64.f,V->CameraArm->TargetArmLength);
    const UStaticMesh* Mesh=V->Handwheel->GetStaticMesh();
    Check(Label+TEXT("correct wheel and rotating frame"),Mesh&&Mesh->GetName()==Spec->GetStringField(TEXT("asset"))+TEXT("_steering")&&
          V->Handwheel->GetRelativeLocation().Equals(Point(TEXT("wheelCM")),.01)&&
          V->Handwheel->GetCollisionEnabled()==ECollisionEnabled::NoCollision,V->Handwheel->GetNumMaterials());
    V->CycleCamera();
    Run.Next(2);return false;
  }
  if(Run.Phase==2){
    if(Run.Time<.7f)return false;
    const FVector Eye=V->Camera->GetRelativeLocation();
    Check(Label+TEXT("actual pawn camera at driver eye"),V->UsingCockpit()&&PC->GetViewTarget()==V&&
          V->Camera->GetAttachParent()==V->Chassis&&Eye.Equals(Point(TEXT("eyeCM")),.01)&&
          FMath::Abs(V->Camera->FieldOfView-Config->GetNumberField(TEXT("fovDegrees")))<.01,Eye.Y);
    Check(Label+TEXT("correct driving side"),Run.Car==10?FMath::Abs(Eye.Y)<.01:Run.Car==11?Eye.Y>30:Eye.Y<-30,Eye.Y);
    Check(Label+TEXT("live cluster resting at zero"),ClusterLinked(V)&&FMath::Abs(Read(TEXT("TerraRoadSpeed")))<1.f,Read(TEXT("TerraRoadSpeed")));
    const int Resolution=CockpitResolution(V);
    Check(Label+TEXT("dashboard and controls have their full printed texture at rest"),Resolution==2048,Resolution);
    Photo(TEXT("still"));
    Run.Next(-1);return false;
  }
  if(Run.Phase==-1){
    if(Run.Time<.25f)return false;
    if(!Run.Column.IsValid())Run.Column=V->GetWorld()->SpawnActor<ACameraActor>();
    const auto& Pose=V->Handwheel->GetComponentTransform();
    Run.Column->SetActorLocationAndRotation(Pose.TransformPosition(FVector(-34.5,0,0)),Pose.GetRotation());
    Run.Column->GetCameraComponent()->SetFieldOfView(102.f);
    PC->SetViewTarget(Run.Column.Get());
    Run.Next(-2);return false;
  }
  if(Run.Phase==-2){
    if(Run.Time<.85f)return false;
    // Only the pad tops should sample the dashboard atlas, and they
    // must use this vehicle's live instance. The cast rocker on the
    // 6x6 and the edges beneath the keys have their own materials.
    constexpr int PrintedFaces[]={16,16,15,0,14,12,0,4,18,11,0,0};
    static_assert(UE_ARRAY_COUNT(PrintedFaces)==ATerraVehicle::VehicleCount);
    int Triangles=0;
    const UStaticMesh* Mesh=V->Handwheel->GetStaticMesh();
    if(Mesh&&Mesh->GetRenderData()&&Mesh->GetRenderData()->LODResources.IsValidIndex(0))
      for(const auto& Section:Mesh->GetRenderData()->LODResources[0].Sections)
        if(V->Instruments&&V->Handwheel->GetMaterial(Section.MaterialIndex)==V->Instruments)
          Triangles+=Section.NumTriangles;
    Check(Label+TEXT("the fitted controls have their own printed key faces"),
          Triangles==20*PrintedFaces[Run.Car],Triangles);
    Check(Label+TEXT("steering wheel visible from its own shaft axis"),
          PC->GetViewTarget()==Run.Column.Get()&&V->Handwheel->WasRecentlyRendered(.4f)&&
          Run.Column->GetActorForwardVector().Equals(V->Handwheel->GetForwardVector(),.003),Run.Car);
    Photo(TEXT("controls"));
    Run.Next(-3);return false;
  }
  if(Run.Phase==-3){
    if(Run.Time<.24f)return false;
    if(Run.Car==10){
      // Look back into the bucket from inside the roll cage.
      const FTransform& Frame=V->Chassis->GetComponentTransform();
      const FVector Eye=Point(TEXT("eyeCM"));
      const FVector From=Frame.TransformPosition(Eye+FVector(27,0,14));
      const FVector To=Frame.TransformPosition(Eye+FVector(-4,0,-29));
      Run.Column->SetActorLocationAndRotation(From,(To-From).Rotation());
      Run.Column->GetCameraComponent()->SetFieldOfView(111.f);
    }else{
      PC->SetViewTarget(V);
      V->SetDriverLook(Run.Car==11?-78.f:78.f,-11.f);
    }
    Run.Next(-4);return false;
  }
  if(Run.Phase==-4){
    if(Run.Time<.74f)return false;
    if(Run.Car==10){
      const FVector Seat=V->Chassis->GetComponentTransform().TransformPosition(
          Point(TEXT("eyeCM"))+FVector(-4,0,-29));
      const float Dot=FVector::DotProduct((Seat-Run.Column->GetActorLocation()).GetSafeNormal(),
                                           Run.Column->GetActorForwardVector());
      Check(Label+TEXT("inspection camera faces the harness"),
            PC->GetViewTarget()==Run.Column.Get()&&Dot>.999f,Dot);
    }else{
      const float Yaw=V->Camera->GetRelativeRotation().Yaw;
      Check(Label+TEXT("passenger door visible at full glance"),
            PC->GetViewTarget()==V&&FMath::Abs(Yaw-(Run.Car==11?-78.f:78.f))<.1f,Yaw);
    }
    Photo(TEXT("trim"));
    Run.Next(-5);return false;
  }
  if(Run.Phase==-5){
    if(Run.Time<.24f)return false;
    PC->SetViewTarget(V);
    V->SetDriverLook(0,0);
    Run.Next(3);return false;
  }
  if(Run.Phase==3){
    if(Run.Time<.35f)return false;
    if(PC->GetHUD())PC->GetHUD()->bShowHUD=true;
    V->TestBrake=0;V->TestThrottle=.88f;
    Run.PeakTiltError=0;
    Run.Next(4);return false;
  }
  if(Run.Phase==4){
    const bool HasAngles=Run.Car==1||Run.Car==4||Run.Car==5;
    if(HasAngles){
      const FRotator Heading=V->GetActorRotation();
      const float Error=FMath::Max(FMath::Abs(Heading.Pitch-Read(TEXT("TerraGrade"))),
                                    FMath::Abs(Heading.Roll-Read(TEXT("TerraBank"))));
      Run.PeakTiltError=FMath::Max(Run.PeakTiltError,Error);
    }
    if(Run.Time<2.1f)return false;
    const float Road=Run.Car==9||Run.Car==11?FMath::Abs(V->Speed)*3.6f:TerraUnits::MPH(FMath::Abs(V->Speed));
    Check(Label+TEXT("dashboard speed and units agree with chassis"),Road>2.f&&
          FMath::Abs(Read(TEXT("TerraRoadSpeed"))-Road)<.02f,Road);
    const auto& Dials=Config->GetArrayField(TEXT("gauges"));
    bool Follows=true;
    for(int I=0;I<2;++I){
      const auto Scale=Dials[I]->AsObject();
      const FString Unit=Scale->GetStringField(TEXT("unit"));
      const float Deflection=Read(I==0?TEXT("TerraGaugeA"):TEXT("TerraGaugeB"));
      if(Unit==TEXT("POWER"))Follows&=Deflection>.001f&&Deflection<=1.f;
      else{
        const float Expected=(Unit==TEXT("RPM")?V->RPM*.001f:Road)/float(Scale->GetNumberField(TEXT("maximum")));
        Follows&=FMath::Abs(Deflection-FMath::Clamp(Expected,0.f,1.f))<.001f;
      }
    }
    Check(Label+TEXT("both gauge parameters respond to the drive"),Follows,Read(TEXT("TerraGaugeA")));
    const float ExpectedSelector=V->Direction<0?-1.f:(V->IsElectric()||Run.Car==2)?100.f:float(V->Gear+1);
    if(Run.Car==2||Run.Car==3||Run.Car==6||Run.Car==11){
      const float Meters=Read(TEXT("TerraTrip"))*(Run.Car==11?1000.f:1609.344f);
      Check(Label+TEXT("trip meter advances from rest in the printed units"),
            Meters>2.f&&Meters<FMath::Abs(V->Speed)*2.1f,Meters);
    }
    Check(Label+TEXT("instrument face and selector match this transmission"),
          Read(TEXT("TerraPanelIndex"))==Run.Car&&Read(TEXT("TerraGearState"))==ExpectedSelector,
          Read(TEXT("TerraGearState")));
    const float Energy=V->IsElectric()?V->BatterySOC:V->FuelFraction;
    Check(Label+TEXT("cluster tracks fuel or state of charge"),
          FMath::Abs(Read(TEXT("TerraEnergy"))-Energy)<.0005f,Energy);
    if(HasAngles)Check(Label+TEXT("off-road display follows both chassis angles throughout acceleration"),
                       Run.PeakTiltError<.01f,Run.PeakTiltError);
    Photo(TEXT("moving"));
    Run.Next(5);return false;
  }
  if(Run.Phase==5){
    if(Run.Time<.35f)return false;
    if(PC->GetHUD())PC->GetHUD()->bShowHUD=false;
    V->TestThrottle=0;V->TestBrake=1;
    V->TestSteer=.15f;
    Run.PeakCharge=Run.PeakChargeError=0;
    Run.Next(6);return false;
  }
  if(Run.Phase==6||Run.Phase==7){
    const bool RegenPanel=Run.Phase==6&&(Run.Car==4||Run.Car==7);
    if(RegenPanel){
      const float Level=Read(TEXT("TerraCharge"));
      const float Rated=V->ElectricConfig().RegenPowerW;
      const float Target=FMath::Clamp(V->LastRegenPowerW/FMath::Max(1.f,Rated),0.f,1.f);
      Run.PeakCharge=FMath::Max(Run.PeakCharge,Level);
      Run.PeakChargeError=FMath::Max(Run.PeakChargeError,FMath::Abs(Level-Target));
    }
    if(Run.Time<1.65f)return false;
    if(RegenPanel)Check(Label+TEXT("braking shows actual recovered power on the charge arc"),
                        Run.PeakCharge>.01f&&Run.PeakChargeError<.002f,Run.PeakCharge);
    const bool Right=Run.Phase==6;
    const float Roll=V->Handwheel->GetRelativeRotation().Roll;
    const float Expected=180.f*Config->GetNumberField(TEXT("turns"))*V->Steer/(1.f+.025f*FMath::Abs(V->Speed));
    Check(Label+(Right?TEXT("right turn follows rack"):TEXT("left turn follows rack")),
          FMath::Abs(Roll-Expected)<.12f&&(Right?Roll>12.f:Roll<-12.f)&&
          V->Handwheel->GetRelativeLocation().Equals(Point(TEXT("wheelCM")),.01),Roll);
    Photo(Right?TEXT("right"):TEXT("left"));
    Run.Next(Right?7:8);if(Right)V->TestSteer=-.15f;
    return false;
  }
  if(Run.Phase==8){
    if(Run.Time<.3f)return false;
    V->TestSteer=0;
    Run.Next(10);return false;
  }
  if(Run.Phase==-6){
    if(Run.Time<1.8f)return false;
    Run.PeakPower=0;
    Run.PeakPowerError=FMath::Abs(Read(TEXT("TerraGaugeB")));
    V->TestBrake=0;V->TestThrottle=.6f;
    Run.Next(-7);return false;
  }
  if(Run.Phase==-7){
    // Check the live material against delivered wheel work, excluding
    // torque transferred between shafts. Regeneration must stay off.
    float Watts=0;
    for(int I=0;I<V->WheelCount();++I){
      const float Torque=V->LastWheelDriveNm[I]-V->WheelShaftCouplingNm(I);
      Watts+=FMath::Max(0.f,Torque*V->WheelState[I].Omega);
    }
    const float Expected=FMath::Clamp(Watts/(V->PowerHP()*745.7f),0.f,1.f);
    const float Gauge=Read(TEXT("TerraGaugeB"));
    Run.PeakPower=FMath::Max(Run.PeakPower,Gauge);
    Run.PeakPowerError=FMath::Max3(Run.PeakPowerError,FMath::Abs(Gauge-Expected),FMath::Abs(Read(TEXT("TerraCharge"))));
    if(Run.Time<2.f)return false;
    Check(Label+TEXT("V8 conversion POWER dial follows wheel output from rest without charge"),
          V->IsICEConversion()&&V->UsingCockpit()&&ClusterLinked(V)&&V->Speed>1.f&&
          Run.PeakPower>.01f&&Run.PeakPowerError<.002f,Run.PeakPower);
    V->TestThrottle=0;V->TestBrake=1;
    V->SetGarage(true);V->ResetUpgrades(false);V->SetGarage(false);
    V->CycleCamera();Run.Next(9);return false;
  }
  if(Run.Phase==-10){
    if(Run.Time<.32f)return false;
    // Above the 6x6 mirror. Keep the lens still for the two readings.
    const FTransform& Frame=V->Chassis->GetComponentTransform();
    const FVector Eye=Point(TEXT("eyeCM"));
    const FVector From=Frame.TransformPosition(Eye+FVector(13,40,15));
    const FVector To=Frame.TransformPosition(Eye+FVector(53,40,39));
    Run.Column->SetActorLocationAndRotation(From,(To-From).Rotation());
    Run.Column->GetCameraComponent()->SetFieldOfView(55.f);
    PC->SetViewTarget(Run.Column.Get());
    Run.Next(-11);return false;
  }
  if(Run.Phase==-11||Run.Phase==-13||Run.Phase==-14){
    if(Run.Time<.72f)return false;
    const bool Low=Run.Phase==-14,Transition=Run.Phase==-13;
    const TCHAR* Channels[]={TEXT("TerraAirFront"),TEXT("TerraAirMiddle"),TEXT("TerraAirRear")};
    float Error=0;
    for(int I=0;I<3;++I){
      const float PSI=.5f*(V->WheelPressure(2*I)+V->WheelPressure(2*I+1));
      Error=FMath::Max(Error,FMath::Abs(Read(Channels[I])*14.503774f-PSI));
    }
    const float PSI=V->WheelPressure(0);
    const bool Changed=Low?Run.StartPSI-PSI>7.5f:
        Transition?Run.StartPSI-PSI>.1f&&PSI-V->PressureTarget>2.f:PSI>20.f;
    const TCHAR* State=Low?TEXT("aired down"):Transition?TEXT("before reaching target"):TEXT("at rest");
    Check(Label+TEXT("three overhead bar dials follow tire PSI ")+State,
          PC->GetViewTarget()==Run.Column.Get()&&Error<.01f&&Changed,PSI);
    UE_LOG(LogTemp,Display,TEXT("TERRA_SIX_DIALS phase=%d psi=%.4f target=%.4f front=%.5f mid=%.5f rear=%.5f maxErrorPSI=%.6f"),
           Run.Phase,PSI,V->PressureTarget,Read(Channels[0]),Read(Channels[1]),Read(Channels[2]),Error);
    if(!Transition)Photo(Low?TEXT("air-low"):TEXT("air-stock"));
    if(Transition){
      // Accelerate the compressor only. This is a functional test of
      // the displays, independent of the waiting time for service.
      for(int I=0;I<5400;++I)V->AdvanceTireAirForValidation(1.f/60.f);
    }else if(!Low)Run.StartPSI=PSI;
    Run.Next(Run.Phase-1);return false;
  }
  if(Run.Phase==-12){
    if(Run.Time<.24f)return false;
    V->RequestTirePressure(Run.StartPSI-10.f,false);
    for(int I=0;I<120;++I)V->AdvanceTireAirForValidation(1.f/60.f);
    Run.Next(-13);return false;
  }
  if(Run.Phase==-15){
    if(Run.Time<.24f)return false;
    V->RequestTirePressure(Run.StartPSI,false);
    for(int I=0;I<9000;++I)V->AdvanceTireAirForValidation(1.f/60.f);
    PC->SetViewTarget(V);
    V->CycleCamera();Run.Next(9);return false;
  }
  if(Run.Phase>=10){
    const auto& Mirrors=Config->GetArrayField(TEXT("mirrors"));
    const int Index=(Run.Phase-10)/2;
    if(!Mirrors.IsValidIndex(Index)){
      if(Run.Car==9){Run.Next(-10);return false;}
      if(Run.Car==4||Run.Car==7){
        V->SetDriverLook(0,0);
        V->SetGarage(true);V->SetUpgrade(TerraSim::EVSwap,Run.Car==4?1:2,false);
        V->SetGarage(false);V->TeleportZone(1);
        Run.Next(-6);return false;
      }
      V->CycleCamera();Run.Next(9);return false;
    }
    const auto M=Mirrors[Index]->AsObject();
    const int Side=int(M->GetNumberField(TEXT("side")));
    if(Run.Phase%2==0){
      if(Run.Time<.32f)return false;
      const auto& P=M->GetArrayField(TEXT("origin"));
      const FVector Center(P[0]->AsNumber(),P[1]->AsNumber(),P[2]->AsNumber());
      const FRotator Look=(Center-Point(TEXT("eyeCM"))).Rotation();
      V->SetDriverLook(Look.Yaw,float(Look.Pitch-Config->GetNumberField(TEXT("pitchDegrees"))));
      Run.Next(Run.Phase+1);return false;
    }
    if(Run.Time<.45f)return false;
    const int Contrast=ViewContrast(V,*Config,Side);
    const TCHAR* Name=Side<0?TEXT("left-glass"):Side>0?TEXT("right-glass"):TEXT("rear-glass");
    Check(Label+Name+TEXT(" displays a live rear view on every pane"),Contrast>12,Contrast);
    Photo(Name);
    Run.Next(Run.Phase+1);return false;
  }
  if(Run.Time<.35f)return false;
  TInlineComponentArray<USceneCaptureComponent2D*> Cameras(V);
  int Count=0;
  bool Stopped=true;
  for(const auto* Lens:Cameras)if(Lens->ComponentHasTag(TEXT("TerraMirror"))){
    ++Count;
    Stopped&=!Lens->IsVisible()&&!Lens->bCaptureEveryFrame&&!Lens->bCaptureOnMovement;
  }
  for(int I=0;I<V->Body->GetNumMaterials();++I){
    auto* Dynamic=Cast<UMaterialInstanceDynamic>(V->Body->GetMaterial(I));
    float Gain=0;
    if(Dynamic&&Dynamic->GetScalarParameterValue(FMaterialParameterInfo(TEXT("TerraReflectionGain")),Gain))
      Stopped&=Gain==0.f;
  }
  Check(Label+TEXT("chase mode retires the driver reflections"),Stopped&&Count==(Run.Car==10?0:Run.Car==6?2:3),Count);
  Check(Label+TEXT("third cycle restores chase boom and field of view"),
        !V->UsingCockpit()&&V->Camera->GetAttachParent()==V->CameraArm&&V->Camera->FieldOfView==64.f,V->Camera->FieldOfView);
  Run.Next(0);
  return ++Run.Car==ATerraVehicle::VehicleCount;
}
}
