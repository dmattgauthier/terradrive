#include "TerraWorld.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/DirectionalLight.h"
#include "Engine/ExponentialHeightFog.h"
#include "Engine/SkyLight.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"

#include "GameFramework/PlayerController.h"
#include "ProceduralMeshComponent.h"
#include "TerraVehicle.h"

// Fixed world seeds. Only the origin of the local drawing volume and
// four material parameters move. No particle collisions or physics bodies.
struct FTerraRain {
  TWeakObjectPtr<UProceduralMeshComponent> Mesh;
  TWeakObjectPtr<UMaterialInstanceDynamic> Material;
  FVector LastEye=FVector::ZeroVector;
  bool Active=false;

  void Build(ATerraWorld& Park){
    UMaterialInterface* Parent=LoadObject<UMaterialInterface>(nullptr,TEXT("/Game/Materials/M_TerraRain"));
    if(!Parent){UE_LOG(LogTemp,Error,TEXT("Missing rain streak shader"));return;}
    auto* Volume=NewObject<UProceduralMeshComponent>(&Park);
    Volume->SetupAttachment(Park.GetRootComponent());
    Volume->SetMobility(EComponentMobility::Movable);
    Volume->SetCastShadow(false);
    Volume->SetCanEverAffectNavigation(false);
    Volume->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    Volume->SetGenerateOverlapEvents(false);
    Volume->SetVisibleInRayTracing(false);
    Volume->bVisibleInReflectionCaptures=false;
    Volume->bVisibleInRealTimeSkyCaptures=false;
    Volume->SetBoundsScale(2.3f);
    Volume->ComponentTags.Add(TEXT("TerraRain"));
    Volume->RegisterComponent();
    constexpr int Drops=14336;
    TArray<FVector> Vertices;
    TArray<FVector2D> Corners,Properties;
    TArray<int32> Index;
    FRandomStream Stream(1893301);
    Vertices.Reserve(Drops*4);
    Corners.Reserve(Drops*4);
    Properties.Reserve(Drops*4);
    Index.Reserve(Drops*6);
    const int Speed[]={403,565,649,757,806}; // 1.0, 1.6, 2.0, 2.6 and 3.0 mm
    for(int D=0;D<Drops;++D){
      const float X=Stream.FRandRange(-1600,1600);
      const float Y=Stream.FRandRange(-1600,1600);
      const float Z=Stream.FRandRange(-1600,1600);
      const float Selection=Stream.FRand();
      const int Class=Selection<.38f?0:Selection<.69f?1:Selection<.88f?2:Selection<.97f?3:4;
      const FVector2D Entry(Speed[Class],FMath::Clamp(Stream.FRand()*.77f+.064f*Class,0.f,1.f));
      for(int I=0;I<4;++I){
        const int Across=(I==0||I==3)?-1:1;
        const int Along=I<2?-1:1;
        Vertices.Add(FVector(X+Across,Y,Z+Along));
        Corners.Add(FVector2D(Across,Along));
        Properties.Add(Entry);
      }
      for(int I:{0,1,2,0,2,3})Index.Add(4*D+I);
    }
    Material=Volume->CreateDynamicMaterialInstance(0,Parent);
    Volume->CreateMeshSection(0,Vertices,Index,{},Corners,Properties,{},{},{},{},false);
    Mesh=Volume;
  }

  void Update(ATerraWorld& Park,float Level,float Dt){
    APlayerController* Viewer=Park.GetWorld()->GetFirstPlayerController();
    if(Level<.012f||!Viewer){
      if(Active&&Mesh.IsValid())Mesh->SetVisibility(false);
      Active=false;
      return;
    }
    if(!Mesh.IsValid())Build(Park);
    if(!Mesh.IsValid()||!Material.IsValid())return;
    FVector Eye;
    FRotator Rotation;
    Viewer->GetPlayerViewPoint(Eye,Rotation);
    if(!Active||FVector::DistSquared(Mesh->GetComponentLocation(),Eye)>FMath::Square(1450.)){
      // Shift in whole periods so a drop remains at the same position.
      auto Tile=[](double Value){return FMath::RoundToDouble(Value/3200.)*3200.;};
      const FVector Origin(Tile(Eye.X),Tile(Eye.Y),Tile(Eye.Z));
      Mesh->SetWorldLocation(Origin,false,nullptr,ETeleportType::TeleportPhysics);
    }
    FVector Speed=FVector::ZeroVector;
    if(Active&&Dt>.0001f){
      Speed=(Eye-LastEye)/Dt;
      if(Speed.SizeSquared()>FMath::Square(12500.))Speed=FVector::ZeroVector;
    }
    LastEye=Eye;
    FVector Centre=Eye,Size=FVector::ZeroVector;
    if(const auto* Vehicle=Cast<ATerraVehicle>(Viewer->GetPawn());Vehicle&&Vehicle->Body){
      Centre=Vehicle->Body->Bounds.Origin;
      Size=Vehicle->Body->Bounds.BoxExtent;
    }
    Material->SetScalarParameterValue(TEXT("TerraStorm"),Level);
    Material->SetVectorParameterValue(TEXT("ViewSpeed"),FLinearColor(Speed.X,Speed.Y,Speed.Z));
    Material->SetVectorParameterValue(TEXT("CarCentre"),FLinearColor(Centre.X,Centre.Y,Centre.Z));
    Material->SetVectorParameterValue(TEXT("CarRadius"),FLinearColor(Size.X,Size.Y,Size.Z));
    if(!Active)Mesh->SetVisibility(true);
    Active=true;
  }
};

namespace {
UDirectionalLightComponent* Daylight(UWorld& World,FRotator Facing){
  auto* Actor=World.SpawnActor<ADirectionalLight>(FVector(0,0,10000),Facing);
  auto* Source=CastChecked<UDirectionalLightComponent>(Actor->GetLightComponent());
  Source->SetMobility(EComponentMobility::Movable);
  // The directional light template contributes its own orientation at spawn.
  // Set the emitting component in world space after it is movable.
  Source->SetWorldRotation(Facing);
  return Source;
}
}

struct FTerraParkLight {
  TWeakObjectPtr<UDirectionalLightComponent> Sun,ReturnLight;
  TWeakObjectPtr<UExponentialHeightFogComponent> Air;
  TWeakObjectPtr<USkyLightComponent> Capture;
  TWeakObjectPtr<UMaterialInstanceDynamic> Sky;
  FTerraRain Volume;
  float Storm=0;
  bool WetCapture=false;
  float Cooldown=0;

  void Install(ATerraWorld& Park){
    UWorld& World=*Park.GetWorld();
    auto* Globe=World.SpawnActor<AStaticMeshActor>();
    auto* Dome=Globe->GetStaticMeshComponent();
    Dome->SetMobility(EComponentMobility::Movable);
    Dome->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    Dome->SetCanEverAffectNavigation(false);
    Dome->SetCastShadow(false);
    Dome->SetStaticMesh(LoadObject<UStaticMesh>(nullptr,TEXT("/Engine/BasicShapes/Sphere.Sphere")));
    Globe->SetActorScale3D(FVector(19000));
    Sky=Dome->CreateDynamicMaterialInstance(0,LoadObject<UMaterialInterface>(
        nullptr,TEXT("/Game/Materials/M_Sky")));
    Dome->ComponentTags.Add(TEXT("TerraCloudCover"));

    // Measured from the solar disc of the Kloofendal HDR, including
    // the azimuth rotation in the dome. Angles are in degrees.
    Sun=Daylight(World,FRotator(-47.885,-44,0));
    Sun->SetLightSourceAngle(.535f);
    Sun->ContactShadowLengthInWS=true;
    Sun->ContactShadowLength=15.f;
    Sun->ContactShadowCastingIntensity=.80f;
    Sun->SetCastShadows(true);
    Sun->MarkRenderStateDirty();
    Sun->ComponentTags.Add(TEXT("TerraSolar"));
    ReturnLight=Daylight(World,FRotator(62,140,0));
    ReturnLight->SetCastShadows(false);
    ReturnLight->SetLightColor(FLinearColor(.75f,.68f,.55f));

    Air=World.SpawnActor<AExponentialHeightFog>()->GetComponent();
    Air->SetMobility(EComponentMobility::Movable);

    // Put the probe above open ground between trail and straight.
    // Collect the landscape, including the lower hemisphere. Use the
    // current screen for close reflections and the probe off screen.
    constexpr float X=-5500.f,Y=4000.f;
    const FVector Perch(X,Y,Park.Height(X,Y)+660.f);
    Capture=World.SpawnActor<ASkyLight>(Perch,FRotator::ZeroRotator)->GetLightComponent();
    Capture->SetMobility(EComponentMobility::Movable);
    Capture->SourceType=SLS_CapturedScene;
    Capture->bRealTimeCapture=false;
    Capture->bLowerHemisphereIsBlack=false;
    Capture->CubemapResolution=256;
    Capture->SkyDistanceThreshold=450.f;
    Capture->ComponentTags.Add(TEXT("TerraParkReflection"));
    WetCapture=Park.Rain;
    Apply(Park.Rain?1.f:0.f);
    Capture->RecaptureSky();
  }

  void Apply(float Cover){
    Storm=Cover;
    if(Sky.IsValid())Sky->SetScalarParameterValue(TEXT("TerraStorm"),Storm);
    Sun->SetLightColor(FMath::Lerp(
        FLinearColor(1,.945f,.838f),FLinearColor(.85f,.90f,1),Storm));
    Sun->SetIntensity(FMath::Lerp(3.72f,.56f,Storm));
    ReturnLight->SetIntensity(FMath::Lerp(.42f,.30f,Storm));
    Capture->SetIntensity(FMath::Lerp(1.62f,2.12f,Storm));
    Air->SetFogDensity(FMath::Lerp(.0064f,.020f,Storm));
    Air->SetFogInscatteringColor(FMath::Lerp(
        FLinearColor(.46f,.58f,.69f),FLinearColor(.295f,.362f,.44f),Storm));
  }

  void Update(bool Rain,float Dt){
    if(!Sun.IsValid()||!ReturnLight.IsValid()||!Air.IsValid()||!Capture.IsValid())return;
    Cooldown=FMath::Max(0.f,Cooldown-Dt);
    const float Target=Rain?1.f:0.f;
    if(Target!=Storm){
      Apply(FMath::FInterpConstantTo(Storm,Target,Dt,.58f));
      return;
    }
    // One capture after the sky and ground have settled. Rapid toggles
    // that return to the last sky never enqueue another cubemap.
    if(Cooldown<=0&&WetCapture!=Rain){
      Capture->RecaptureSky();
      Cooldown=3;
      WetCapture=Rain;
      UE_LOG(LogTemp,Display,TEXT("TERRA_SKY_UPDATE overcast=%.2f radiusCM=%.0f"),
             Storm,Capture->SkyDistanceThreshold);
    }
  }
};

void ATerraWorld::InstallSky(){
  if(!FApp::CanEverRender()||IsRunningCommandlet())return;
  ParkLight=MakeShared<FTerraParkLight>();
  ParkLight->Install(*this);
}

void ATerraWorld::UpdateSky(float Dt){
  if(ParkLight){
    ParkLight->Update(Rain,Dt);
    ParkLight->Volume.Update(*this,ParkLight->Storm,Dt);
  }
}
