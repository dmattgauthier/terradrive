#include "TerraTireProbeValidation.h"
#include "TerraVehicle.h"
#include "TerraTreadContact.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
namespace TerraTireProbeValidation {
namespace {
struct FProfile {FName Asset;TArray<FVector> Points;FMeshEnvelope Envelope;};
struct FAxleProfiles { TArray<FProfile> Front,Rear; };
FAxleProfiles Profiles[ATerraVehicle::VehicleCount];
bool Ready=false;

bool ReadProfile(const TSharedPtr<FJsonValue>& Value,int Stage,FProfile& P){
  const auto Item=Value->AsObject();const TArray<TSharedPtr<FJsonValue>>* Points=nullptr;
  FString Asset,Hash;
  if(!Item.IsValid()||Item->GetIntegerField(TEXT("stage"))!=Stage||!Item->TryGetStringField(TEXT("asset"),Asset)||Asset.IsEmpty()||
      !Item->TryGetStringField(TEXT("sha256"),Hash)||Hash.Len()!=64||!Item->TryGetArrayField(TEXT("pointsCm"),Points)||Points->Num()<24||Points->Num()>96)return false;
  P.Asset=FName(*Asset);P.Points.Reset();
  P.Envelope={};
  double RadiusM=0,HalfWidthM=0;
  if(Item->TryGetNumberField(TEXT("maxRadialM"),RadiusM)&&Item->TryGetNumberField(TEXT("maxAxialHalfWidthM"),HalfWidthM)&&
    FMath::IsFinite(RadiusM)&&RadiusM>0&&FMath::IsFinite(HalfWidthM)&&HalfWidthM>0)P.Envelope={RadiusM*100,HalfWidthM*100};
  for(const auto& Entry:*Points){
    const auto& A=Entry->AsArray();if(A.Num()!=3)return false;
    const FVector Point(A[0]->AsNumber(),A[1]->AsNumber(),A[2]->AsNumber());
    if(Point.ContainsNaN())return false;
    P.Points.Add(Point);
  }
  return true;
}
FVector RenderedTirePoint(const UStaticMeshComponent& Wheel,const FVector& Local){
  // Measure actual exported tire vertices using the parameters supplied to
  // the cooked material. Terrain clearance below uses the live world mesh.
  const auto& Data=Wheel.GetCustomPrimitiveData().Data;
  const auto& Transform=Wheel.GetComponentTransform();
  if(Data.Num()<12)return Transform.TransformPosition(Local);
  using TerraSim::TreadHeightPatch;
  FVector Deformed=Local;
  const double Radial=FMath::Sqrt(Local.X*Local.X+Local.Z*Local.Z);
  if(Data[11]>.01f){
    const double Distance=FVector::DotProduct(Local,FVector(Data[0],Data[1],Data[2]))+Data[3];
    const double Wall=FMath::Clamp((Radial-Data[8])/FMath::Max(1.f,Data[9]-Data[8]),0.,1.);
    const double Inner=FMath::SmoothStep(0.,.24,Wall);
    const double Lift=FMath::Min(double(Data[10]),FMath::Max(0.,-Distance))*Inner;
    const double Sector=1-FMath::SmoothStep(0.,4.+Data[11]*2.,FMath::Max(0.,Distance));
    const double Bulge=FMath::Sign(Local.Y)*Data[7]*Sector*Inner*(1-FMath::SmoothStep(.80,1.,Wall));
    Deformed+=FVector(Data[4]*Lift,Bulge,Data[6]*Lift);
  }
  FVector Position=Transform.TransformVector(Deformed);
  if(Data.Num()>=TreadHeightPatch::DataEnd&&Data[15]>0){
    const double RadiusAfterFlex=FMath::Sqrt(Deformed.X*Deformed.X+Deformed.Z*Deformed.Z);
    const double Remaining=FMath::Min(Data[14]-FMath::Max(0.,Radial-RadiusAfterFlex),RadiusAfterFlex-Data[8]-1.);
    const FVector Pinch=Transform.TransformVector(FVector(-Deformed.X,0,-Deformed.Z)).GetSafeNormal();
    const auto Overlap=[&](const FVector& P){return P.Z<TreadHeightPatch::Height(Data.GetData(),P.X,P.Y)+.20f;};
    if(Remaining>0&&Pinch.Z>.25&&Overlap(Position)){
      double Lo=0,Hi=Remaining;
      for(int I=0;I<7;++I){
        const double Mid=(Lo+Hi)*.5;
        if(Overlap(Position+Pinch*Mid))Lo=Mid;
        else Hi=Mid;
      }
      Position+=Pinch*Hi;
    }
  }
  return Transform.GetLocation()+Position;
}

const FProfile* MatchedProfile(const ATerraVehicle* V,int Wheel){
  if(!Ready||V->VehicleIndex<0||V->VehicleIndex>=ATerraVehicle::VehicleCount||V->Tracks||V->Wheels.Num()!=V->WheelCount())return nullptr;
  if(!V->Wheels.IsValidIndex(Wheel)||!V->Wheels[Wheel]||!V->Wheels[Wheel]->GetStaticMesh())return nullptr;
  const auto& Axles=Profiles[V->VehicleIndex];
  const auto& Sizes=Wheel>=2&&!Axles.Rear.IsEmpty()?Axles.Rear:Axles.Front;
  const int Size=V->UpgradeStage(TerraSim::TireSize);
  if(Sizes.Num()!=V->UpgradeMaxStage(TerraSim::TireSize)+1||!Sizes.IsValidIndex(Size))return nullptr;
  // Compound changes leave the fitted wheel envelope and mesh unchanged.
  const FProfile* P=&Sizes[Size];
  return !P->Points.IsEmpty()&&V->Wheels[Wheel]->GetStaticMesh()->GetFName()==P->Asset?P:nullptr;
}
}
bool Load(){
  if(Ready)return true;
  FString Json;TSharedPtr<FJsonObject> Root;const TArray<TSharedPtr<FJsonValue>>* Vehicles=nullptr;
  if(!FFileHelper::LoadFileToString(Json,*(FPaths::ProjectContentDir()/TEXT("NativeData/vehicle-tire-probes.json")))||
      !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Json),Root)||!Root.IsValid()||
      !Root->TryGetArrayField(TEXT("vehicles"),Vehicles)||Vehicles->Num()!=ATerraVehicle::VehicleCount)return false;
  const int Version=Root->GetIntegerField(TEXT("version"));
  if(Version!=3)return false;
  for(int I=0;I<Vehicles->Num();++I){
    auto& Axles=Profiles[I];
    const auto Vehicle=(*Vehicles)[I]->AsObject();
    if(!Vehicle.IsValid())return false;
    auto ReadStages=[&](const TCHAR* Key,TArray<FProfile>& Sizes){
      const TArray<TSharedPtr<FJsonValue>>* Stages=nullptr;
      if(!Vehicle->TryGetArrayField(Key,Stages)||Stages->IsEmpty())return false;
      Sizes.SetNum(Stages->Num());
      for(int S=0;S<Sizes.Num();++S)if(!ReadProfile((*Stages)[S],S,Sizes[S]))return false;
      return true;
    };
    Axles.Rear.Reset();
    if(!ReadStages(TEXT("stages"),Axles.Front))return false;
    if(Vehicle->HasField(TEXT("rearStages"))&&
       (!ReadStages(TEXT("rearStages"),Axles.Rear)||Axles.Front.Num()!=Axles.Rear.Num()))return false;
  }
  Ready=true;return true;
}
bool Matches(const ATerraVehicle* V){
  for(int32 I=0;I<V->WheelCount();++I)if(!MatchedProfile(V,I))return false;
  return V->WheelCount()>0;
}
FMeshEnvelope MeshEnvelope(const ATerraVehicle* V,int Wheel){
  const auto* P=MatchedProfile(V,Wheel);
  return P?P->Envelope:FMeshEnvelope{};
}
TArray<FVector> ActorLocalPoints(const ATerraVehicle* V){
  TArray<FVector> Result;
  const auto Inverse=V->GetActorTransform().Inverse();
  for(int32 I=0;I<V->WheelCount();++I){
    const auto* P=MatchedProfile(V,I);if(!P)return {};
    for(const auto& Point:P->Points)Result.Add(Inverse.TransformPosition(RenderedTirePoint(*V->Wheels[I],Point)));
  }
  return Result;
}
FGroundWitness ClosestGroundWitness(const ATerraVehicle* V){
  if(!V->Terrain||V->WheelCount()<=0)return {-UE_BIG_NUMBER};
  FGroundWitness Closest{UE_BIG_NUMBER};
  for(int32 I=0;I<V->WheelCount();++I){
    const auto* P=MatchedProfile(V,I);if(!P)return {-UE_BIG_NUMBER};
    for(const auto& Local:P->Points){
      const FVector Point=RenderedTirePoint(*V->Wheels[I],Local);
      if(Point.ContainsNaN())return {-UE_BIG_NUMBER};
      const float Gap=Point.Z-V->Terrain->Height(Point.X,Point.Y);
      if(Gap<Closest.GapCM)Closest={Gap,I,Local,Point};
    }
  }
  return Closest;
}

float MinimumClearance(const ATerraVehicle* V){
  return ClosestGroundWitness(V).GapCM;
}
}
