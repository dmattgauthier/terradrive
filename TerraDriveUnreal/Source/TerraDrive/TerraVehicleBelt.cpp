#include "TerraVehicle.h"
#include "TerraImprint.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInterface.h"

void ATerraVehicle::UpdateTrackShoes(){
  if(!Tracks){
    for(const auto& Part:TrackShoes)if(Part&&Part->IsVisible())Part->SetVisibility(false);
    return;
  }
  const int N=WheelCount();
  const TerraSim::BeltPath Loop(Radius);
  const int Count=TerraSim::BeltPath::Shoes;
  if(TrackShoes.Num()<N){
    auto* Shape=LoadObject<UStaticMesh>(nullptr,TEXT("/Game/Meshes/track_shoe"));
    // The export shares its mesh slot with the Jeep's regular tire. The
    // instanced track pads use the project's cooked running gear rubber.
    auto* Pad=LoadObject<UMaterialInterface>(nullptr,TEXT("/Game/Materials/Native_RunningGearRubber"));
    if(!ensure(Shape&&Pad&&Wheels.Num()>=N))return;
    while(TrackShoes.Num()<N){
      auto* Part=NewObject<UInstancedStaticMeshComponent>(this);
      Part->SetMobility(EComponentMobility::Movable);
      Part->SetCollisionEnabled(ECollisionEnabled::NoCollision);
      Part->SetCanEverAffectNavigation(false);
      Part->SetStaticMesh(Shape);
      Part->SetMaterial(0,Pad);
      Part->SetupAttachment(Wheels[TrackShoes.Num()]);
      Part->RegisterComponent();
      TrackShoes.Add(Part);
    }
  }
  ShoePoses.SetNum(Count);
  const float Pitch=Loop.Length/Count;
  for(int I=0;I<N;++I){
    auto* Part=TrackShoes[I].Get();
    const double Travel=double(WheelState[I].Rotation)*Radius;
    const float Start=float(FMath::Fmod(Travel,double(Loop.Length)));
    for(int J=0;J<Count;++J){
      const float S=Start+Pitch*J;
      const auto Center=Loop.At(S),A=Loop.At(S-.027f),B=Loop.At(S+.027f);
      const auto Angle=FMath::RadiansToDegrees(FMath::Atan2(A.Z-B.Z,A.X-B.X));
      ShoePoses[J]=FTransform(FRotator(Angle,0,0),FVector(Center.X*100.f,0,Center.Z*100.f));
    }
    if(Part->GetInstanceCount()==0)Part->AddInstances(ShoePoses,false,false,false);
    else Part->BatchUpdateInstancesTransforms(0,ShoePoses,false,true,true);
    if(!Part->IsVisible())Part->SetVisibility(true);
  }
}
