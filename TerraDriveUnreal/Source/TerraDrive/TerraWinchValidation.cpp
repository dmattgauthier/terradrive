#include "TerraWinchValidation.h"
#include "TerraVehicle.h"
#include "TerraRecoveryLine.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/BoxComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/World.h"
#include "GameFramework/HUD.h"
#include "GameFramework/PlayerController.h"

namespace TerraWinchValidation {
namespace {
struct FTowTrial {
  TWeakObjectPtr<ATerraVehicle> Vehicle;
  TWeakObjectPtr<ACameraActor> Camera;
  int Car=0,Case=0,Step=0,Tree=INDEX_NONE;
  float Time=0,Length=0,Peak=0,OldDamage=0;
  double Gap=0,Clearance=DBL_MAX;
  bool Rear=false;
  void Next(int NewStep){Time=0;Step=NewStep;}
};
FTowTrial Run;

// Read the deployed instances back from the game, not the generating array.
// The engine cylinder is 100 cm tall with its pivot in the middle.
void Measure(const ATerraVehicle& V){
  if(!V.WinchLine||!V.WinchLine->IsVisible()||V.WinchLine->GetInstanceCount()!=50){
    Run.Gap=DBL_MAX;return;
  }
  FVector Last=V.WinchExit();
  for(int I=0;I<48;I++){
    FTransform T;
    if(!V.WinchLine->GetInstanceTransform(I,T,true)){Run.Gap=DBL_MAX;return;}
    const FVector A=T.TransformPosition(FVector(0,0,-50));
    const FVector B=T.TransformPosition(FVector(0,0,50));
    if(A.ContainsNaN()||B.ContainsNaN()||FMath::Abs(T.GetScale3D().X-.0095)>.00002){
      Run.Gap=DBL_MAX;return;
    }
    Run.Gap=FMath::Max(Run.Gap,FVector::Distance(A,Last));
    Last=B;
    if(I<47)Run.Clearance=FMath::Min(Run.Clearance,B.Z-V.Terrain->Height(B.X,B.Y));
  }
  Run.Gap=FMath::Max(Run.Gap,FVector::Distance(Last,V.WinchTarget()));
}
}

bool Tick(ATerraVehicle* V,float Dt,TFunctionRef<void(const FString&,bool,float)> Check,
          TFunctionRef<void(const TCHAR*)> Capture){
  if(Run.Vehicle.Get()!=V){Run=FTowTrial();Run.Vehicle=V;}
  auto* PC=Cast<APlayerController>(V->GetController());
  const bool Kit=Run.Case==2;
  const auto& Registry=V->Terrain->Data->GetArrayField(TEXT("vehicles"));
  const auto& Ports=Registry[Run.Car]->AsObject()->GetArrayField(TEXT("recoveryPorts"));
  const int Socket=Kit&&Ports.Num()==3?2:Run.Case==0?0:1;
  const auto& XYZ=Ports[Socket]->AsArray();
  const FVector Local(XYZ[0]->AsNumber(),XYZ[1]->AsNumber(),XYZ[2]->AsNumber());
  const FString Label=FString::Printf(TEXT("Recovery line %d/%d "),Run.Car,Run.Case);
  Run.Time+=Dt;
  if(Run.Step==0){
    V->SetGarage(false);
    V->SelectVehicle(Run.Car);V->ResetUpgrades(false);
    if(Kit){
      if(V->HasElectrical())V->SetUpgrade(TerraSim::Electrical,1,false);
      V->SetUpgrade(TerraSim::Body,1,false);
    }
    V->TeleportZone(1);
    V->TestDriverInput=false;V->TestThrottle=V->TestSteer=0;V->TestBrake=1;
    V->Terrain->SetRain(false);
    if(PC->GetHUD())PC->GetHUD()->bShowHUD=false;
    Run.Tree=V->Terrain->FindAnchorTree(V->GetActorLocation());
    if(!V->Terrain->Trees.IsValidIndex(Run.Tree)){
      Check(Label+TEXT("missing tree at tarmac"),false,Run.Tree);return true;
    }
    Run.Rear=Local.X<0;
    const FVector Dir=V->Terrain->Trees[Run.Tree].Base-V->GetActorLocation();
    V->SetActorRotation(FRotator(0,Dir.Rotation().Yaw+(Run.Rear?180.:0.)+4.,0),ETeleportType::TeleportPhysics);
    Run.Peak=0;Run.Gap=0;Run.Clearance=DBL_MAX;
    Run.Next(1);return false;
  }
  if(Run.Step==1&&Run.Time>=1.45f){
    const bool Connected=V->ConnectWinch(Run.Tree);
    Run.Length=V->PaidOut();
    const auto& Tree=V->Terrain->Trees[Run.Tree];
    const double TrunkGap=FMath::Abs(FVector::Dist2D(V->WinchTarget(),Tree.Base)-Tree.Radius);
    Check(Label+TEXT("paid out to the surface of a standing trunk with no preload"),
      Connected&&V->WinchTension==0&&TrunkGap<.01&&
      Run.Length+.0001>=FVector::Distance(V->WinchExit(),V->WinchTarget())*.01,TrunkGap);
    const double Offset=FVector::Distance(V->GetActorTransform().TransformPosition(Local),V->WinchExit());
    Check(Label+TEXT("correct stock or optional attachment in actor space"),Offset<.01&&
      V->Protection->IsVisible()==Kit&&V->TrailEquipment->IsVisible()==(Kit||Run.Car==2),Offset);
    if(!Run.Camera.IsValid())Run.Camera=V->GetWorld()->SpawnActor<ACameraActor>();
    if(Run.Camera.IsValid()){
      const double S=Run.Rear?-1.:1.,D=Kit?1.:1.48;
      const FVector Eye=V->GetActorTransform().TransformPosition(
        Local+FVector(197.*D*S,-163.*D,Kit?68.:97.));
      const FVector Target=V->GetActorTransform().TransformPosition(Local+FVector(-47.*S,-.58*Local.Y,26.));
      Run.Camera->SetActorLocationAndRotation(Eye,(Target-Eye).Rotation());
      Run.Camera->GetCameraComponent()->SetFieldOfView(54);
      PC->SetViewTarget(Run.Camera.Get());
    }
    V->Reeling=true;Run.Next(2);
  }else if(Run.Step==2){
    Run.Peak=FMath::Max(Run.Peak,V->WinchTension);
    Measure(*V);
    if(Run.Time>=.85f){
      const float Delta=Run.Length-V->PaidOut();
      const float Ratio=Kit&&V->HasElectrical()?1.3f:1.f;
      Check(Label+TEXT("power curve reels under load"),Run.Peak>1.f&&
        Run.Peak<=TerraSim::RecoveryRatedPull*Ratio+1.f&&Delta>.012f&&Delta<.188f*Ratio,Run.Peak);
      Check(Label+TEXT("post physics cylinder endpoints at the hardpoint and trunk"),
        Run.Gap<.2&&PC->GetViewTarget()==Run.Camera.Get(),FMath::Min(Run.Gap,1000.));
      Check(Label+TEXT("all interior cable joints clear the ground"),Run.Clearance>.9,FMath::Min(Run.Clearance,1000.));
      UE_LOG(LogTemp,Display,TEXT("TERRA_HAUL car=%d case=%d port=%d eyeCM=%.4f aboveCM=%.3f takeupM=%.4f forceN=%.2f"),
        Run.Car,Run.Case,Socket,Run.Gap,Run.Clearance,Delta,Run.Peak);
      Capture(*FString::Printf(TEXT("recovery-line-%d-%d.png"),Run.Car,Run.Case));
      V->Reeling=false;
      Run.Next(3);
    }
  }else if(Run.Step==3&&Run.Time>.15f){
    const FVector Shift=(V->WinchTarget()-V->WinchExit()).GetSafeNormal2D()*58.;
    V->Chassis->SetPhysicsLinearVelocity(FVector::ZeroVector);
    V->Chassis->SetPhysicsAngularVelocityInRadians(FVector::ZeroVector);
    V->SetActorLocation(V->GetActorLocation()+Shift,false,nullptr,ETeleportType::TeleportPhysics);
    Run.Next(4);
  }else if(Run.Step==4&&Run.Time>.15f){
    Measure(*V);
    Check(Label+TEXT("moving closer removes tension and keeps the drape clear"),
      V->WinchAttached&&V->WinchTension==0&&Run.Gap<.2&&Run.Clearance>.9,V->WinchTension);
    auto& Tree=V->Terrain->Trees[Run.Tree];
    Run.OldDamage=Tree.Damage;
    Tree.Damage=.72f;
    Run.Next(5);
  }else if(Run.Step==5&&Run.Time>.11f){
    V->Terrain->Trees[Run.Tree].Damage=Run.OldDamage;
    Check(Label+TEXT("release on lost anchor deletes instances"),
      !V->WinchAttached&&V->WinchTension==0&&!V->WinchLine->IsVisible()&&V->WinchLine->GetInstanceCount()==0,0);
    const bool AttachedAgain=V->ConnectWinch(Run.Tree);
    V->ReleaseWinch();
    Check(Label+TEXT("reconnect and manual release clear force and paid length"),
      AttachedAgain&&!V->WinchAttached&&V->WinchTension==0&&V->PaidOut()==0,0);
    V->ResetUpgrades(false);
    PC->SetViewTarget(V);
    Run.Next(0);
    if(++Run.Case==3){Run.Case=0;return ++Run.Car==ATerraVehicle::VehicleCount;}
  }
  return false;
}
}
