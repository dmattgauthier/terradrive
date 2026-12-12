#include "TerraPassingValidation.h"
#include "TerraVehicle.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Components/BoxComponent.h"
#include "Components/SpotLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "GameFramework/HUD.h"
#include "GameFramework/PlayerController.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "StaticMeshResources.h"

namespace TerraPassingValidation {
namespace {
struct FRun {
  TWeakObjectPtr<ATerraVehicle> Vehicle;
  TWeakObjectPtr<ACameraActor> Camera;
  int Car=0,Phase=0;
  float Age=0;
  void Next(int Step){Phase=Step;Age=0;}
} Run;

void Camera(ATerraVehicle* V,int Side){
  if(!Run.Camera.IsValid())Run.Camera=V->GetWorld()->SpawnActor<ACameraActor>();
  auto* Eye=Run.Camera.Get();
  const FBox Box=V->Body->GetStaticMesh()->GetBoundingBox();
  const auto& T=V->Body->GetComponentTransform();
  const double W=Box.GetExtent().Y,H=Box.GetExtent().Z,X=Side<0?Box.Min.X:Box.Max.X;
  const FVector Target=Side?FVector(X,0,Box.GetCenter().Z):FVector(X+1030,0,Box.Min.Z+12);
  const FVector Local=Side?Target+FVector(Side*W*2.96,-.71*W,H*.46):FVector(X+12,0,Box.Max.Z+90);
  Eye->SetActorLocationAndRotation(T.TransformPosition(Local),T.TransformVectorNoScale(Target-Local).Rotation());
  Eye->GetCameraComponent()->SetFieldOfView(Side?56.f:76.f);
  if(auto* PC=Cast<APlayerController>(V->GetController())){
    PC->SetViewTarget(Eye);
    if(auto* HUD=PC->GetHUD())HUD->bShowHUD=false;
  }
}

// Measure the exported emitters again in installed, cooked LOD 0. In
// particular, an unmirrored socket looks reasonable until one lamp breaks.
bool Installed(ATerraVehicle* V,int Side,double& Gap){
  if(!V->DippedLamps.IsValidIndex(Side)||!V->DippedBeams.IsValidIndex(Side))return false;
  const UStaticMesh* Mesh=V->Body->GetStaticMesh();
  if(!Mesh||!Mesh->bAllowCPUAccess||!Mesh->GetRenderData()||!Mesh->GetRenderData()->LODResources.IsValidIndex(0))return false;
  const auto& LOD=Mesh->GetRenderData()->LODResources[0];
  const auto& Positions=LOD.VertexBuffers.PositionVertexBuffer;
  const auto Indices=LOD.IndexBuffer.GetArrayView();
  FBox Envelope(ForceInit);
  for(const auto& S:LOD.Sections){
    if(V->Body->GetMaterial(S.MaterialIndex)!=V->DippedLamps[Side].Get())continue;
    const uint64 Last=S.FirstIndex+uint64(3)*S.NumTriangles;
    if(Last>uint64(Indices.Num()))return false;
    for(uint32 I=S.FirstIndex;I<Last;++I)Envelope+=FVector(Positions.VertexPosition(Indices[I]));
  }
  if(!Envelope.IsValid)return false;
  const FVector Mount=V->DippedBeams[Side]->GetRelativeLocation();
  Gap=Mount.X-Envelope.Max.X;
  return Gap>-.6&&Gap<19&&Mount.Y*(Side?-1:1)>28&&Mount.X>90&&
         Mount.Y>=Envelope.Min.Y-.2&&Mount.Y<=Envelope.Max.Y+.2&&
         Mount.Z>=Envelope.Min.Z-.2&&Mount.Z<=Envelope.Max.Z+.2;
}

bool Signals(ATerraVehicle* V,float Stop,float Tail){
  if(V->BrakeLamps.IsEmpty())return false;
  for(auto Lamp:V->BrakeLamps)
    if(!FMath::IsNearlyEqual(Lamp->K2_GetScalarParameterValue(TEXT("TerraTail")),Tail)||
       !FMath::IsNearlyEqual(Lamp->K2_GetScalarParameterValue(TEXT("TerraLamp")),Stop))return false;
  return true;
}

bool Beams(ATerraVehicle* V,bool On){
  if(V->DippedLamps.Num()!=V->DippedBeams.Num())return false;
  for(int I=0;I<V->DippedBeams.Num();I++){
    auto* Beam=V->DippedBeams[I].Get();
    const float Level=V->DippedLamps[I]->K2_GetScalarParameterValue(TEXT("TerraLamp"));
    if(!Beam||Beam->IsVisible()!=On||!FMath::IsNearlyEqual(Level,On?10.f:0.f))return false;
  }
  return true;
}

bool Pitch(ATerraVehicle* V){
  const FTransform Old=V->GetActorTransform();
  V->SetActorRotation(FRotator(11,32,-17),ETeleportType::TeleportPhysics);
  bool Aligned=true;
  for(auto Beam:V->DippedBeams){
    const FVector Expected=V->Chassis->GetComponentTransform().TransformPosition(Beam->GetRelativeLocation());
    Aligned&=Expected.Equals(Beam->GetComponentLocation(),.01)&&
             Beam->GetForwardVector().Equals(V->GetActorForwardVector(),.0001);
  }
  V->SetActorTransform(Old,false,nullptr,ETeleportType::TeleportPhysics);
  return Aligned;
}
}

bool Tick(ATerraVehicle* V,float Dt,TFunctionRef<void(const FString&,bool,float)> Check,
          TFunctionRef<void(const TCHAR*)> Capture){
  if(Run.Vehicle.Get()!=V){Run=FRun();Run.Vehicle=V;}
  Run.Age+=Dt;
  const bool Road=Run.Car!=10;
  const auto Test=[&](const TCHAR* Name,bool OK,float Value=0.f){
    Check(FString::Printf(TEXT("Lamps %d %s"),Run.Car,Name),OK,Value);
  };
  const auto Shot=[&](const TCHAR* Name){Capture(*FString::Printf(TEXT("passing-%d-%s.png"),Run.Car,Name));};
  if(Run.Phase==0){
    V->SetGarage(true);V->SelectVehicle(Run.Car);V->ResetUpgrades(false);
    V->Terrain->SetRain(true);V->UpdateLamps();
    Test(TEXT("workshop suppresses road lighting"),Beams(V,false)&&Signals(V,0,0));
    V->Terrain->SetRain(false);V->SetGarage(false);V->TeleportZone(1);
    FVector P=V->GetActorLocation();
    P.X=-12700.;
    P.Z+=V->Terrain->Height(P.X,P.Y)-V->Terrain->Spawns[1].Z;
    V->SetActorLocation(P,false,nullptr,ETeleportType::TeleportPhysics);
    V->TestBrake=1;V->TestSteer=V->TestThrottle=0;
    Run.Next(1);
  }else if(Run.Phase==1&&Run.Age>=2){
    TInlineComponentArray<USpotLightComponent*> Instances(V);
    const int Expected=Road?2:0;
    const bool Fit=V->DippedBeams.Num()==Expected&&V->DippedLamps.Num()==Expected&&Instances.Num()==Expected;
    Test(TEXT("vehicle change leaves only the installed pair or exhibition lamps"),Fit,Instances.Num());
    if(!Fit)return true;
    Test(TEXT("sunny road has no beams"),Beams(V,false)&&FMath::IsNearlyZero(V->TailLevel));
    V->SetActorTickEnabled(false);V->Chassis->SetSimulatePhysics(false);
    V->Brake=0;V->Terrain->SetRain(true);V->UpdateLamps();
    Test(TEXT("wet road illuminates each fitted emitter"),Beams(V,Road)&&
         FMath::IsNearlyEqual(V->DippedLevel,Road?10.f:0.f),V->DippedLevel);
    Test(TEXT("tails independent of service brake"),Signals(V,0,Road?.76f:0.f),V->TailLevel);
    if(Road){
      bool Aim=true;
      for(int Side=0;Side<2;Side++){
        double Gap=0;
        const bool Seated=Installed(V,Side,Gap);
        Test(Side?TEXT("left emitter in cooked section"):TEXT("right emitter in cooked section"),Seated,Gap);
        const auto* Beam=V->DippedBeams[Side].Get();
        const auto* Mask=Beam->GetMaterial(0);
        Aim&=Mask&&Mask->GetName()==(Run.Car==11?TEXT("Native_DippedLeft"):TEXT("Native_DippedRight"))&&
             Beam->Intensity==V->BeamIntensity&&Beam->Intensity>0&&Beam->OuterConeAngle==35.f&&
             Beam->Temperature>3000.f&&Beam->Temperature<5500.f;
        Beam->SetVisibility(false);
      }
      Test(TEXT("projection matches traffic side temperature and aperture"),Aim,V->BeamIntensity);
      Test(TEXT("emitters follow chassis translation pitch and roll"),Pitch(V));
    }
    Camera(V,0);Run.Next(2);
  }else if(Run.Phase==2&&Run.Age>=3.f){
    Shot(TEXT("blocked"));Run.Next(3);
  }else if(Run.Phase==3&&Run.Age>=.15f){
    V->UpdateLamps();Run.Next(4);
  }else if(Run.Phase==4&&Run.Age>=.9f){
    Shot(TEXT("road"));Run.Next(5);
  }else if(Run.Phase==5&&Run.Age>=.15f){
    Camera(V,1);Run.Next(6);
  }else if(Run.Phase==6&&Run.Age>=1.2f){
    Test(TEXT("front fascia rendered"),V->Body->WasRecentlyRendered(.4f));
    Shot(TEXT("front"));Run.Next(7);
  }else if(Run.Phase==7&&Run.Age>=.15f){
    Camera(V,-1);Run.Next(8);
  }else if(Run.Phase==8&&Run.Age>=1.2f){
    Shot(TEXT("tail"));Run.Next(9);
  }else if(Run.Phase==9&&Run.Age>=.15f){
    V->Brake=1.f;V->UpdateLamps();Run.Next(10);
  }else if(Run.Phase==10&&Run.Age>=.8f){
    Test(TEXT("stop command dominates tail input"),Signals(V,5.f,Road?.76f:0.f),V->BrakeLampLevel);
    Shot(TEXT("stop"));Run.Next(11);
  }else if(Run.Phase==11&&Run.Age>=.2f){
    V->Chassis->SetSimulatePhysics(true);V->SetActorTickEnabled(true);
    if(Road){
      V->SetDamageEnabled(true,false);
      FHitResult Hit;
      Hit.ImpactPoint=V->DippedBeams[0]->GetComponentLocation();
      Hit.ImpactNormal=-V->GetActorForwardVector();
      V->RegisterDamageImpact(Hit.ImpactNormal*(600.f*V->Chassis->GetMass()),Hit,false);
      V->UpdateLamps();
      const float Transmission=V->DippedBeams[0]->Intensity/V->BeamIntensity;
      const float Emitter=V->DippedLamps[0]->K2_GetScalarParameterValue(TEXT("TerraLamp"));
      Test(TEXT("impact weakens lens and beam together"),Transmission<.98f&&V->DamageEventCount==1&&
           FMath::IsNearlyEqual(Transmission*V->DippedLevel,Emitter,.001f),Transmission);
      Test(TEXT("other headlight stays at rated level"),V->DippedBeams[1]->Intensity==V->BeamIntensity);
      V->SetDamageEnabled(false,false);
      Test(TEXT("repair restores the broken beam"),Beams(V,true)&&V->DippedBeams[0]->Intensity==V->BeamIntensity);
    }
    V->Terrain->SetRain(false);V->Brake=0;V->UpdateLamps();
    Test(TEXT("clear weather releases both circuits"),Signals(V,0,0)&&Beams(V,false));
    if(++Run.Car==ATerraVehicle::VehicleCount)return true;
    Run.Next(0);
  }
  return false;
}
}
