#include "TerraWindscreenValidation.h"
#include "TerraVehicle.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Components/BoxComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/Texture2D.h"
#include "Engine/World.h"
#include "GameFramework/HUD.h"
#include "GameFramework/PlayerController.h"
#include "Materials/MaterialInterface.h"
#include "ProceduralMeshComponent.h"
#include "StaticMeshResources.h"

namespace TerraWindscreenValidation {
namespace {
struct FReadback {
  int Glass=0,Sweeps=0,Motion=0;
  FBox Bounds=FBox(ForceInit);
  double SampleGap=DBL_MAX;
  FVector Hit=FVector::ZeroVector;
  bool Valid=true;
};

FReadback Sections(const UStaticMeshComponent& Body){
  FReadback R;
  const auto* Mesh=Body.GetStaticMesh().Get();
  if(!Mesh||!Mesh->bAllowCPUAccess||!Mesh->GetRenderData())return R;
  const auto& Lod=Mesh->GetRenderData()->LODResources[0];
  const auto Idx=Lod.IndexBuffer.GetArrayView();
  const auto& UVs=Lod.VertexBuffers.StaticMeshVertexBuffer;
  for(const auto& Section:Lod.Sections){
    const auto* Mat=Body.GetMaterial(Section.MaterialIndex);
    FLinearColor Default;
    if(!Section.NumTriangles||!Mat||
       !Mat->GetVectorParameterValue(FMaterialParameterInfo(TEXT("WindscreenFilm")),Default))continue;
    UTexture* Bound=nullptr;
    const bool Glass=Mat->GetBlendMode()==BLEND_Translucent;
    const bool Lookup=Mat->GetTextureParameterValue(
      FMaterialParameterInfo(Glass?TEXT("BladeSweep"):TEXT("BladeMotion")),Bound);
    const auto* Texture=Lookup?Cast<UTexture2D>(Bound):nullptr;
    if(Glass)++R.Glass;
    if(Texture){
      if(Glass)++R.Sweeps;else ++R.Motion;
      R.Valid&=Texture->GetSizeX()==1024&&Texture->GetSizeY()>=128&&
        Texture->GetName().StartsWith(Glass?TEXT("Sweep_"):TEXT("Blades_"));
    } else if(!Glass)R.Valid=false;
    for(uint32 I=0;I<Section.NumTriangles*3;I++){
      const uint32 Vertex=Idx[Section.FirstIndex+I];
      const FVector2f UV=UVs.GetVertexUV(Vertex,0);
      if(Glass){
        R.Bounds+=FVector(Lod.VertexBuffers.PositionVertexBuffer.VertexPosition(Vertex));
        const double Gap=(UV-FVector2f(.34f,.49f)).SizeSquared();
        if(Gap<R.SampleGap){
          R.SampleGap=Gap;
          R.Hit=FVector(Lod.VertexBuffers.PositionVertexBuffer.VertexPosition(Vertex));
        }
        R.Valid&=UV.X>=0&&UV.X<=1&&UV.Y>=0&&UV.Y<=1;
      }else{
        const float Page=.5f-UV.Y;
        R.Valid&=UV.X>0&&UV.X<1&&FMath::Frac(UV.X*1024.f)==.5f&&
          Page==FMath::FloorToFloat(Page)&&Page>=0&&Texture&&(Page+1)*128<=Texture->GetSizeY();
      }
    }
  }
  return R;
}

bool Synchronized(const ATerraVehicle& V){
  const auto& Glass=V.Windscreen;
  const auto Matches=[&](const UPrimitiveComponent* Part){
    if(!Part)return false;
    const auto& Values=Part->GetCustomPrimitiveData().Data;
    return Values.Num()>=4&&FMath::Abs(Values[0]-Glass.Stroke())<.0001f&&
      FMath::Abs(Values[1]-Glass.Phase())<.0001f&&FMath::Abs(Values[2]-Glass.Water)<.0001&&
      FMath::Abs(Values[3]-Glass.Runoff)<.0001;
  };
  return Matches(V.Body)&&(!V.DamageBody||Matches(V.DamageBody));
}

struct FTrial {
  TWeakObjectPtr<ATerraVehicle> Vehicle;
  TWeakObjectPtr<ACameraActor> Camera;
  FBox Pane=FBox(ForceInit);
  FVector GlassPoint=FVector::ZeroVector;
  int Car=0,Step=0;
  bool Synced=true;
  float Time=0;
  void Advance(int Next){Step=Next;Time=0;}
};
FTrial Run;
}

bool Tick(ATerraVehicle* V,float Dt,TFunctionRef<void(const FString&,bool,float)> Check,
          TFunctionRef<void(const TCHAR*)> Capture){
  if(Run.Vehicle.Get()!=V){Run=FTrial();Run.Vehicle=V;}
  auto* PC=Cast<APlayerController>(V->GetController());
  const FString Label=FString::Printf(TEXT("Glass %d "),Run.Car);
  const auto Photo=[&](const TCHAR* Shot){
    Capture(*FString::Printf(TEXT("glass-%d-%s.png"),Run.Car,Shot));
  };
  Run.Time+=Dt;
  if(Run.Step==0){
    V->SetDamageEnabled(false,false);
    V->Terrain->SetRain(false);
    V->SetGarage(true);V->SelectVehicle(Run.Car);V->ResetUpgrades(false);
    V->SetGarage(false);V->TeleportZone(1);
    V->TestDriverInput=false;V->TestThrottle=V->TestSteer=0;V->TestBrake=1;
    V->SetNearCamera(false);V->CycleCamera();V->CycleCamera();
    PC->SetViewTarget(V);
    if(PC->GetHUD())PC->GetHUD()->bShowHUD=false;
    Run.Synced=true;
    Run.Advance(1);
    return false;
  }
  const auto& Film=V->Windscreen;
  Run.Synced&=Synchronized(*V);
  if(Run.Step==1&&Run.Time>=1.4f){
    const FReadback Rendered=Sections(*V->Body);
    Run.Pane=Rendered.Bounds;
    Run.GlassPoint=Rendered.Hit;
    const int Expected=Run.Car==10?0:1;
    Check(Label+TEXT("pane with model sweep, intact pose coordinates and texture banks"),
      Rendered.Valid&&Rendered.Glass==1&&Rendered.Motion==Expected&&Rendered.Sweeps==Expected&&
      Run.Pane.IsValid&&Run.Pane.GetSize().Y>120&&
      V->Body->GetCustomPrimitiveDataIndexForVectorParameter(TEXT("WindscreenFilm"))==0,
      Rendered.Glass*100+Rendered.Sweeps*10+Rendered.Motion);
    Check(Label+TEXT("driver sees parked dry glass after selection"),
      V->UsingCockpit()&&Film.Water==0&&!Film.Moving&&Film.Stroke()==0,Film.Water);
    Photo(TEXT("dry"));Run.Advance(2);
  }else if(Run.Step==2&&Run.Time>=.15f){
    V->Terrain->SetRain(true);Run.Advance(3);
  }else if(Run.Step==3&&Run.Time>=.4f){
    Check(Label+TEXT("rain reaches pane before first stroke"),Film.Water>.20&&Film.Water<.5&&
      Film.Phase()<0&&!Film.Moving,Film.Water);
    Photo(TEXT("beads"));Run.Advance(4);
  }else if(Run.Step==4&&((Film.Stroke()>.40f&&Film.Moving)||Run.Time>1.4f)){
    Check(Label+TEXT("wet outward pass"),Film.Stroke()>.39f&&Film.Stroke()<.77f&&Film.Phase()<.5,
          Film.Stroke());
    Photo(TEXT("across"));Run.Advance(5);
  }else if(Run.Step==5&&(Film.Stroke()>.95f||Run.Time>1.4f)){
    Photo(TEXT("top"));Run.Advance(6);
  }else if(Run.Step==6&&Run.Time>.12f){
    if(!Run.Camera.IsValid())Run.Camera=V->GetWorld()->SpawnActor<ACameraActor>();
    if(Run.Camera.IsValid()&&Run.Pane.IsValid){
      const auto Xform=V->Body->GetComponentTransform();
      const auto Target=Xform.TransformPosition(Run.Pane.GetCenter());
      const auto Eye=Xform.TransformPosition(Run.Pane.GetCenter()+
        FVector(FMath::Max(150.,Run.Pane.GetSize().Y*1.09),-17.,98.));
      Run.Camera->SetActorLocationAndRotation(Eye,(Target-Eye).Rotation());
      Run.Camera->GetCameraComponent()->SetFieldOfView(53);
      PC->SetViewTarget(Run.Camera.Get());
    }
    Run.Advance(7);
  }else if(Run.Step==7&&((Film.Phase()>2.16f&&Film.Stroke()>.44f)||Run.Time>1.8f)){
    Check(Label+TEXT("steady sweep in rain with synchronized render and damage parameters"),
      Run.Synced&&Film.Phase()>2.f&&Film.Phase()<2.5f&&Film.Water>.99&&
      PC->GetViewTarget()==Run.Camera.Get(),Film.Phase());
    Photo(TEXT("outside"));Run.Advance(8);
  }else if(Run.Step==8&&Run.Time>.12f){
    V->Terrain->SetRain(false);Run.Advance(9);
  }else if(Run.Step==9&&((!Film.Moving&&Run.Time>.12f)||Run.Time>2.f)){
    Check(Label+TEXT("switch off completes cycle and parks while still wet"),
      Run.Synced&&!Film.Moving&&Film.Phase()==1&&Film.Stroke()==0&&Film.Water>.7,Film.Water);
    Photo(TEXT("parked"));Run.Advance(10);
  }else if(Run.Step==10&&Run.Car==0&&Run.Time>.2f){
    // Controlled panel strike at a known cooked glass vertex. Exercise
    // the actual deformation proxy, fracture slot and rain synchronization.
    V->SetDamageEnabled(true,false);
    V->Terrain->SetRain(true);
    FHitResult Hit;
    Hit.ImpactPoint=V->Body->GetComponentTransform().TransformPosition(Run.GlassPoint);
    Hit.ImpactNormal=-V->GetActorForwardVector();
    V->RegisterDamageImpact(Hit.ImpactNormal*(V->Chassis->GetMass()*900.),Hit,false);
    Run.Advance(11);
  }else if(Run.Step==11&&Run.Time>.5f){
    const auto* Scar=V->DamageScars?V->DamageScars->GetProcMeshSection(0):nullptr;
    const auto* Material=V->DamageScars?V->DamageScars->GetMaterial(0):nullptr;
    const int Count=Scar?Scar->ProcVertexBuffer.Num():0;
    double Radius=0;
    if(Scar)for(const auto& Vertex:Scar->ProcVertexBuffer){
      Radius=FMath::Max(Radius,FVector::Dist(Run.GlassPoint,Vertex.Position));
    }
    Check(Label+TEXT("localized glass fracture on the damage proxy during a sweep"),
      Run.Synced&&V->DamageBody&&V->DamageBody->IsVisible()&&V->DamageBody->GetNumSections()>0&&
      Film.Moving&&Count>200&&Radius>3.&&Radius<29.&&Material&&
      Material->GetName()==TEXT("Native_GlassFracture"),Radius);
    Photo(TEXT("fracture"));Run.Advance(12);
  }else if(Run.Step==12&&Run.Time>.2f){
    V->RepairDamage();Run.Advance(13);
  }else if(Run.Step==13&&Run.Time>.24f){
    Check(Label+TEXT("repair clears glass fracture and retains wet surface"),
      V->Body->IsVisible()&&V->DamageScars&&V->DamageScars->GetNumSections()==0&&
      !V->DamageScars->IsVisible()&&Run.Synced&&Film.Water>.8,Film.Water);
    Photo(TEXT("repaired"));Run.Advance(14);
  }else if((Run.Step==10||Run.Step==14)&&Run.Time>.2f){
    Run.Advance(0);
    return ++Run.Car==ATerraVehicle::VehicleCount;
  }
  return false;
}
}
