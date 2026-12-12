#include "TerraCockpitValidation.h"
#include "TerraVehicle.h"
#include "TerraUnits.h"
#include "Camera/CameraComponent.h"
#include "Components/BoxComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "StaticMeshResources.h"
#include "GameFramework/HUD.h"
#include "GameFramework/PlayerController.h"
#include "GameFramework/SpringArmComponent.h"
#include "Materials/MaterialInstanceDynamic.h"

namespace TerraCockpitValidation {
namespace {
struct FRun {
  TWeakObjectPtr<ATerraVehicle> Vehicle;
  int Car=0,Phase=0;
  float Time=0;
  void Next(int N){Time=0;Phase=N;}
} Run;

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
    Photo(TEXT("still"));
    Run.Next(3);return false;
  }
  if(Run.Phase==3){
    if(Run.Time<.35f)return false;
    if(PC->GetHUD())PC->GetHUD()->bShowHUD=true;
    V->TestBrake=0;V->TestThrottle=.88f;
    Run.Next(4);return false;
  }
  if(Run.Phase==4){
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
    Photo(TEXT("moving"));
    Run.Next(5);return false;
  }
  if(Run.Phase==5){
    if(Run.Time<.35f)return false;
    if(PC->GetHUD())PC->GetHUD()->bShowHUD=false;
    V->TestThrottle=0;V->TestBrake=1;
    V->TestSteer=.15f;
    Run.Next(6);return false;
  }
  if(Run.Phase==6||Run.Phase==7){
    if(Run.Time<1.65f)return false;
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
    V->TestSteer=0;V->CycleCamera();
    Run.Next(9);return false;
  }
  if(Run.Time<.35f)return false;
  Check(Label+TEXT("third cycle restores chase boom and field of view"),
        !V->UsingCockpit()&&V->Camera->GetAttachParent()==V->CameraArm&&V->Camera->FieldOfView==64.f,V->Camera->FieldOfView);
  Run.Next(0);
  return ++Run.Car==ATerraVehicle::VehicleCount;
}
}
