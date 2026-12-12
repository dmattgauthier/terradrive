#include "TerraVehicle.h"
#include "TerraBodyFilm.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/Texture2D.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/App.h"
#include "ProceduralMeshComponent.h"
#include "RHI.h"
#include "StaticMeshResources.h"

struct FTerraBodyWeather {
  TerraBodyFilm::Grid Deposits;
  TerraBodyFilm::Body Bounds;
  TWeakObjectPtr<UStaticMesh> Installed;
  TArray<int32> Slots;
  TSet<FString> Exteriors;
  float Elapsed=0,RainFilm=0;
  bool NewDamage=false;
};

namespace {
// Bind only slots marked on the source body. The importer can reorder
// material indices. The Epic child instance retains the original ID.
bool ExteriorPanel(const UMaterialInterface* M,const TSet<FString>& IDs){
  if(!M||M->GetBlendMode()!=BLEND_Opaque)return false;
  const FString Name=M->GetName();
  const int Offset=Name.Find(TEXT("_M_"),ESearchCase::CaseSensitive,ESearchDir::FromEnd);
  return IDs.Contains(Offset==INDEX_NONE?Name:Name.Mid(Offset+1));
}
void UploadMap(UTexture2D& Texture,const TerraBodyFilm::Grid& Grid){
  using namespace TerraBodyFilm;
  // The texture uses an sRGB colour sampler. Coverage is linear after
  // sampling, alpha is the unencoded water channel. The render command
  // owns this snapshot even when another car is selected before upload.
  auto* Pixels=new FColor[Rows*Columns];
  int Index=0;
  for(const auto& Row:Grid.Cells)for(const auto& Cell:Row){
    Pixels[Index++]=FLinearColor(Cell.Mud,Cell.Dust,Cell.Snow,Cell.Water).ToFColorSRGB();
  }
  static const FUpdateTextureRegion2D Region(0,0,0,0,Columns,Rows);
  Texture.UpdateTextureRegions(0,1,&Region,Columns*sizeof(FColor),sizeof(FColor),
      reinterpret_cast<uint8*>(Pixels),[](uint8* Data,const FUpdateTextureRegion2D*){
        delete[] reinterpret_cast<FColor*>(Data);
      });
}
}

FTerraBodyWeather& ATerraVehicle::WeatherState(){
  if(!BodyWeather){
    BodyWeather=MakeShared<FTerraBodyWeather>();
    const TArray<TSharedPtr<FJsonValue>>* List=nullptr;
    if(Spec->TryGetArrayField(TEXT("weatherSlots"),List)){
      for(const auto& Slot:*List)BodyWeather->Exteriors.Add(Slot->AsString());
    }
    const auto Box=Body->GetStaticMesh()->GetBoundingBox();
    const FVector Origin=Box.GetCenter(),Extent=Box.GetExtent();
    BodyWeather->Bounds={float(Origin.X),float(Origin.Y),FMath::Max(1.f,float(Extent.X)),
        FMath::Max(1.f,float(Extent.Y)),-100.f*CG,FMath::Max(172.f,355.f*Number(TEXT("tireRadius"),.42f))};
  }
  return *BodyWeather;
}

void ATerraVehicle::CoatFromWheel(int I,const FTerraParcel& P,float Fan,float Release){
  if(!FApp::CanEverRender()||Tracks||!Body->GetStaticMesh())return;
  using namespace TerraBodyFilm;
  const auto Payload=Composition(P.Surface,P.Kind,Terrain->Rain);
  if(Grid::Maximum(Payload)==0)return;
  const auto& W=WheelState[I];
  const auto Path=TrailingArc(Radius,W.Omega*Radius,W.LongSpeed,P.Drag,Fan,Release);
  if(Path.Spread<=0)return;
  const auto& Transform=Body->GetComponentTransform();
  const FVector Normal=W.Ground.Normal.GetSafeNormal();
  const FVector Forward=FVector::VectorPlaneProject(W.ForceForward,Normal).GetSafeNormal();
  if(Forward.IsNearlyZero()||Normal.IsNearlyZero())return;
  const FVector Axis=FVector::CrossProduct(Normal,Forward);
  const FVector World=W.Center+100.*(Forward*Path.Along+Normal*Path.Above+
      Axis*(I%2?1.:-1.)*(.36+.23*Fan)*TireSectionWidth(I));
  const FVector Local=Transform.InverseTransformPosition(World);
  if(Local.ContainsNaN())return;
  auto& Film=WeatherState();
  // Keep concentrated wheel throw, wind-carried mist and true particle
  // strikes separate. A single parcel should not saturate a whole door.
  const float Gain=FMath::Clamp(.010f*P.Radius,.004f,.031f);
  Film.Deposits.Land(Film.Bounds,Local.X,Local.Y,Local.Z,Payload,Gain,Path.Spread*88,Path.Spread*64);
  const auto Mist=SideMist(Radius,W.Omega*Radius,W.LongSpeed,Fan,Release);
  if(Mist.Gain>0){
    const FVector Edge=W.Center+Axis*(I%2?1.:-1.)*TireSectionWidth(I)*42.;
    const FVector Drift=Transform.InverseTransformPosition(Edge+100.*(Forward*Mist.Along+Normal*Mist.Above));
    Film.Deposits.Land(Film.Bounds,Drift.X,Drift.Y,Drift.Z,Payload,Gain*Mist.Gain,Mist.Length*100,Mist.Height*100);
  }
}

void ATerraVehicle::CoatAtImpact(const FTerraParcel& P,const FVector& Point,const FVector& Normal){
  if(!FApp::CanEverRender()||!Body->GetStaticMesh())return;
  const auto Payload=TerraBodyFilm::Composition(P.Surface,P.Kind,Terrain->Rain);
  if(TerraBodyFilm::Grid::Maximum(Payload)==0)return;
  const FVector Local=Body->GetComponentTransform().InverseTransformPosition(Point);
  if(Local.ContainsNaN())return;
  auto& Film=WeatherState();
  const FVector N=Body->GetComponentTransform().InverseTransformVectorNoScale(Normal);
  const float Exposure=TerraBodyFilm::ExteriorExposure(Film.Bounds,Local.X,Local.Y,N.X,N.Y,N.Z);
  const float Load=FMath::Min(.32f,.16f*P.Radius)*Exposure;
  Film.Deposits.Land(Film.Bounds,Local.X,Local.Y,Local.Z,Payload,Load,2.f+P.Radius*1.7f,1.5f+P.Radius);
}

FLinearColor ATerraVehicle::PanelFilm(bool Right,bool Total) const {
  using namespace TerraBodyFilm;
  FLinearColor Coverage=FLinearColor::Transparent;
  if(BodyWeather){
    const int First=Right?Columns/2:0;
    for(const auto& Row:BodyWeather->Deposits.Cells)for(int I=First;I<First+Columns/2;++I){
      const auto& P=Row[I];
      if(Total){Coverage+=FLinearColor(P.Mud,P.Dust,P.Snow,P.Water);continue;}
      Coverage.R=FMath::Max(Coverage.R,P.Mud);Coverage.G=FMath::Max(Coverage.G,P.Dust);
      Coverage.B=FMath::Max(Coverage.B,P.Snow);Coverage.A=FMath::Max(Coverage.A,P.Water);
    }
  }
  return Coverage;
}

void ATerraVehicle::UpdateWindscreen(float Dt){
  if(!FApp::CanEverRender()||!Body)return;
  if(Dt>0&&!Terrain->Rain&&Windscreen.Water<=0&&!Windscreen.Moving&&
     TailGlass.Water<=0&&!TailGlass.Moving)return;
  Windscreen.Step(Dt,Terrain->Rain,Speed);
  // Primitive-local parameters survive rim and body mesh changes. A dented
  // shell replaces the drawn mesh so both primitives need the same phase.
  const FVector4 Film(Windscreen.Stroke(),Windscreen.Phase(),Windscreen.Water,Windscreen.Runoff);
  Body->SetCustomPrimitiveDataVector4(0,Film);
  if(DamageBody)DamageBody->SetCustomPrimitiveDataVector4(0,Film);
  if(HasTailBlade||Dt==0){
    if(HasTailBlade)TailGlass.Step(Dt,Terrain->Rain,Speed,true);
    const FVector4 Rear(TailGlass.Stroke(),TailGlass.Phase(),TailGlass.Water,TailGlass.Runoff);
    Body->SetCustomPrimitiveDataVector4(4,Rear);
    if(DamageBody)DamageBody->SetCustomPrimitiveDataVector4(4,Rear);
  }
}

void ATerraVehicle::ClearCoachworkWeather(){
  if(BodyWeather&&Body){
    for(int Slot:BodyWeather->Slots)
      if(Body->GetOverlayMaterial(true,Slot)==BodyLayer.Get())Body->SetOverlayMaterial(nullptr,true,Slot);
  }
  if(DentedLayer){DentedLayer->ClearAllMeshSections();DentedLayer->SetVisibility(false);}
  BodyWeather.Reset();
}

void ATerraVehicle::RefreshWeatherPanels(){
  if(BodyWeather)BodyWeather->NewDamage=true;
  if(DentedLayer&&(!DamageBody||!DamageBody->IsVisible())){
    DentedLayer->ClearAllMeshSections();DentedLayer->SetVisibility(false);
  }
}

void ATerraVehicle::BindWeatherPanels(){
  auto& Film=*BodyWeather;
  if(Film.Installed.Get()!=Body->GetStaticMesh()){
    for(int Slot:Film.Slots)
      if(Body->GetOverlayMaterial(true,Slot)==BodyLayer.Get())Body->SetOverlayMaterial(nullptr,true,Slot);
    Film.Slots.Reset();
    // Interchange retains historical slots when reimporting a changed
    // OBJ. A material on an orphan slot is not part of the drawn body.
    const auto* Render=Body->GetStaticMesh()->GetRenderData();
    if(!Render||Render->LODResources.IsEmpty())return;
    for(const auto& Section:Render->LODResources[0].Sections){
      const int32 Slot=Section.MaterialIndex;
      if(!Section.NumTriangles||Film.Slots.Contains(Slot)||
         !ExteriorPanel(Body->GetMaterial(Slot),Film.Exteriors))continue;
      Body->SetOverlayMaterial(BodyLayer,true,Slot);
      Film.Slots.Add(Slot);
    }
    Film.Installed=Body->GetStaticMesh();
    Film.NewDamage=true;
  }
  if(!Film.NewDamage)return;
  Film.NewDamage=false;
  if(!DamageBody||!DamageBody->IsVisible()||!DamageBody->GetNumSections())return;
  // The procedural dent proxy doesn't draw static mesh overlays. Build
  // only the affected exterior sections, without collision or shadows.
  if(!DentedLayer){
    DentedLayer=NewObject<UProceduralMeshComponent>(this,TEXT("DentedSurfaceWeather"));
    DentedLayer->SetupAttachment(Body);
    DentedLayer->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    DentedLayer->SetCanEverAffectNavigation(false);
    DentedLayer->SetCastShadow(false);DentedLayer->SetMobility(EComponentMobility::Movable);
    DentedLayer->RegisterComponent();
  }
  DentedLayer->ClearAllMeshSections();
  int Out=0;
  for(int I=0;I<DamageBody->GetNumSections();++I){
    if(!ExteriorPanel(DamageBody->GetMaterial(I),Film.Exteriors))continue;
    const auto* Data=DamageBody->GetProcMeshSection(I);
    if(!Data||Data->ProcIndexBuffer.IsEmpty())continue;
    DentedLayer->SetProcMeshSection(I,*Data);
    DentedLayer->SetMaterial(I,BodyLayer);
    ++Out;
  }
  DentedLayer->SetVisibility(Out>0);
}

void ATerraVehicle::UpdateCoachworkWeather(float Dt){
  if(!FApp::CanEverRender()||!Body->GetStaticMesh()||(!BodyWeather&&!Terrain->Rain))return;
  auto& Film=WeatherState();
  Film.Elapsed+=Dt;
  if(Film.Elapsed<.125f){
    if(BodyLayer&&Film.Installed.IsValid()&&Film.NewDamage)BindWeatherPanels();
    return;
  }
  const float Interval=Film.Elapsed;
  Film.Elapsed=0;
  Film.Deposits.Weather(Interval,Terrain->Rain,Speed);
  Film.RainFilm=FMath::FInterpConstantTo(Film.RainFilm,Terrain->Rain?1.f:0.f,Interval,Terrain->Rain?.39f:.065f);
  if(Film.Deposits.Peak<.003f&&Film.RainFilm<=0){ClearCoachworkWeather();return;}
  if(!BodyLayer){
    auto* Coating=LoadObject<UMaterialInterface>(nullptr,TEXT("/Game/Materials/M_NativeCoachworkWeather"));
    if(!Coating){ClearCoachworkWeather();return;}
    BodyDepositMap=UTexture2D::CreateTransient(TerraBodyFilm::Columns,TerraBodyFilm::Rows,PF_B8G8R8A8);
    BodyDepositMap->SRGB=true;BodyDepositMap->NeverStream=true;
    BodyDepositMap->AddressX=TA_Wrap;BodyDepositMap->AddressY=TA_Clamp;
    BodyDepositMap->Filter=TF_Bilinear;
    BodyDepositMap->UpdateResource();
    BodyLayer=UMaterialInstanceDynamic::Create(Coating,this);
    BodyLayer->SetTextureParameterValue(TEXT("BodyDepositMap"),BodyDepositMap);
  }
  const auto& B=Film.Bounds;
  UploadMap(*BodyDepositMap,Film.Deposits);
  BodyLayer->SetVectorParameterValue(TEXT("FilmBodyXY"),FLinearColor(B.CenterX,B.CenterY,1/B.HalfLength,1/B.HalfWidth));
  BodyLayer->SetVectorParameterValue(TEXT("FilmVertical"),FLinearColor(B.Ground,1/B.Height,Film.RainFilm,0));
  BindWeatherPanels();
}
