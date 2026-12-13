#include "TerraVehicle.h"
#include "Camera/CameraComponent.h"
#include "Components/BoxComponent.h"
#include "Components/SceneCaptureComponent2D.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "StaticMeshResources.h"

namespace {
const FName ImageParameter(TEXT("TerraReflection"));
const FName GainParameter(TEXT("TerraReflectionGain"));

struct FMirrorView {
  FVector Origin;
  FRotator Aim;
  float FOV=0,Aspect=1;
  int Side=0;
  double Last=-1;
  // Owned by the registered component and its body material slots.
  TWeakObjectPtr<USceneCaptureComponent2D> Capture;
  TArray<TWeakObjectPtr<UMaterialInstanceDynamic>> Glass;

  void Activate(ATerraVehicle* V){
    if(Capture.IsValid()){Capture->SetVisibility(true);return;}
    if(Glass.IsEmpty())return;
    auto* Camera=NewObject<USceneCaptureComponent2D>(V,NAME_None,RF_Transient);
    auto* Image=NewObject<UTextureRenderTarget2D>(Camera,NAME_None,RF_Transient);
    // Leave enough pixels for the nearest mirror and the two convex
    // inserts. They share one rear projection per physical housing.
    const float LongSide=!Side?448.f:Glass.Num()>1?448.f:288.f;
    const int Width=FMath::RoundToInt(LongSide*FMath::Min(1.f,Aspect));
    const int Height=FMath::RoundToInt(LongSide/FMath::Max(1.f,Aspect));
    Image->ClearColor=FLinearColor::Black;
    Image->InitCustomFormat(Width,Height,PF_FloatRGBA,true);
    Image->UpdateResourceImmediate(true);
    Camera->ComponentTags.Add(TEXT("TerraMirror"));
    Camera->SetupAttachment(V->Chassis);
    Camera->SetRelativeLocationAndRotation(Origin,Aim);
    Camera->FOVAngle=FOV;
    Camera->bCaptureEveryFrame=false;
    Camera->bCaptureOnMovement=false;
    Camera->bAlwaysPersistRenderingState=false;
    Camera->CaptureSource=SCS_SceneColorHDR;
    Camera->LODDistanceFactor=1.55f;
    Camera->TextureTarget=Image;
    // The capture starts just behind the optical surface. Keep the rear
    // pillars, body flanks, occupants' seats and spare in the reflection.
    Camera->bOverride_CustomNearClippingPlane=true;
    Camera->CustomNearClippingPlane=6.f;
    Camera->ShowFlags.SetMotionBlur(false);
    Camera->ShowFlags.SetScreenSpaceReflections(false);
    Camera->ShowFlags.SetTemporalAA(false);
    Camera->ShowFlags.SetEyeAdaptation(false);
    Camera->ShowFlags.SetDynamicShadows(false);
    Camera->RegisterComponent();
    Camera->SetComponentTickEnabled(false);
    Capture=Camera;
    for(auto& Pane:Glass)if(Pane.IsValid())Pane->SetTextureParameterValue(ImageParameter,Image);
  }

  void SetGain(float Value){
    for(auto& Pane:Glass)if(Pane.IsValid())Pane->SetScalarParameterValue(GainParameter,Value);
  }
};
}

struct FTerraMirrorSet {
  TArray<FMirrorView> Views;
  double LastCapture=-1;
  bool Active=false;
};

void ATerraVehicle::ResetMirrors(){
  if(Mirrors)for(auto& View:Mirrors->Views){
    if(View.Capture.IsValid())View.Capture->DestroyComponent();
  }
  Mirrors.Reset();
}

void ATerraVehicle::ReadMirrors(const FJsonObject& Config){
  const TArray<TSharedPtr<FJsonValue>>* Data=nullptr;
  if(!FApp::CanEverRender()||IsRunningCommandlet()||!Config.TryGetArrayField(TEXT("mirrors"),Data)||Data->IsEmpty())return;
  const auto& Geometry=Body->GetStaticMesh()->GetRenderData()->LODResources[0];
  Mirrors=MakeShared<FTerraMirrorSet>();
  for(const auto& Item:*Data){
    const auto Entry=Item->AsObject();
    const auto& Point=Entry->GetArrayField(TEXT("origin"));
    FMirrorView& View=Mirrors->Views.AddDefaulted_GetRef();
    View.Side=int(Entry->GetNumberField(TEXT("side")));
    View.Origin=FVector(Point[0]->AsNumber(),Point[1]->AsNumber(),Point[2]->AsNumber());
    View.Aim=FRotator(Entry->GetNumberField(TEXT("pitch")),Entry->GetNumberField(TEXT("yaw")),0);
    View.FOV=Entry->GetNumberField(TEXT("fov"));
    View.Aspect=FMath::Clamp(float(Entry->GetNumberField(TEXT("aspect"))),.35f,6.f);
    for(const auto& Slot:Entry->GetArrayField(TEXT("slots"))){
      UMaterialInstanceDynamic* Pane=nullptr;
      for(const auto& Section:Geometry.Sections){
        const int Id=Section.MaterialIndex;
        const UMaterialInterface* Material=Body->GetMaterial(Id);
        if(!Section.NumTriangles||!Material||Material->GetName()!=Slot->AsString())continue;
        if(Pane)Body->SetMaterial(Id,Pane);
        else Pane=Body->CreateDynamicMaterialInstance(Id);
      }
      if(Pane)View.Glass.Add(Pane);
    }
  }
}

void ATerraVehicle::UpdateMirrors(){
  if(!Mirrors)return;
  if(!UsingCockpit()){
    if(Mirrors->Active)for(auto& View:Mirrors->Views){
      if(View.Capture.IsValid())View.Capture->SetVisibility(false);
      View.SetGain(0);
      View.Last=-1;
    }
    Mirrors->Active=false;
    Mirrors->LastCapture=-1;
    return;
  }
  const double Now=GetWorld()->GetTimeSeconds();
  // One small view per update across the whole car. Issue the first
  // picture immediately, then prefer the oldest visible mirror. Do not
  // submit images on garage or chase-camera ticks.
  Mirrors->Active=true;
  int ViewWidth=0,ViewHeight=0;
  if(const auto* Player=Cast<APlayerController>(GetController()))Player->GetViewportSize(ViewWidth,ViewHeight);
  const float Aspect=ViewWidth>0&&ViewHeight>0?float(ViewWidth)/ViewHeight:16.f/9.f;
  const float TanY=FMath::Tan(FMath::DegreesToRadians(DriverFOV*.5f))*9.f/16.f;
  FMirrorView* Next=nullptr;
  for(auto& View:Mirrors->Views){
    const FVector EyeToPane=Camera->GetRelativeRotation().UnrotateVector(View.Origin-DriverEye);
    const float Margin=View.Side?13.f:16.f;
    if(EyeToPane.X<=0||FMath::Abs(EyeToPane.Y)>EyeToPane.X*TanY*Aspect+Margin||
      FMath::Abs(EyeToPane.Z)>EyeToPane.X*TanY+Margin)continue;
    if(!Next||Next->Last>View.Last)Next=&View;
  }
  if(!Next)return;
  if(Next->Last>=0&&(Now-Mirrors->LastCapture<.033||Now-Next->Last<.049))return;
  Next->Activate(this);
  if(!Next->Capture.IsValid())return;
  Next->Capture->CaptureSceneDeferred();
  if(Next->Last<0)Next->SetGain(.79f);
  Mirrors->LastCapture=Next->Last=Now;
}
