#include "TerraWorld.h"
#include "TerraFord.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Engine/World.h"
#include "Materials/MaterialInstanceDynamic.h"

float ATerraWorld::StandingLevel(double X,double Y) const {
  // This is the same pair of triangles as the final clipped static mesh,
  // not the nearest 50 cm water column attached to a moving contact point.
  if(N<3||Water.Num()!=N*N)return 0;
  return 100*TerraFord::Level(.01*X,.01*Y,N,Origin,Step,[this](int K){
    return TerraFord::Node{Heights[K],Water[K]};
  });
}

struct FTerraWakeState {
  struct FSource {
    FTerraDisturbance Last;
    double Born=-100;
    FVector LastPulse=FVector::ZeroVector;
    bool Touched=false,Active=false;
  };
  TArray<TWeakObjectPtr<UMaterialInstanceDynamic>> Surface;
  FSource Sources[6];
  int Next=0;
  bool Wet=false;
  const FName Hub[6]={TEXT("Hub0"),TEXT("Hub1"),TEXT("Hub2"),TEXT("Hub3"),TEXT("Hub4"),TEXT("Hub5")};
  const FName Flow[6]={TEXT("Flow0"),TEXT("Flow1"),TEXT("Flow2"),TEXT("Flow3"),TEXT("Flow4"),TEXT("Flow5")};
  FName Stamps[12],Pulses[12];
  double Birth[12];

  FTerraWakeState(){
    for(int I=0;I<12;++I){
      Stamps[I]=*FString::Printf(TEXT("Stamp%d"),I);
      Pulses[I]=*FString::Printf(TEXT("Pulse%d"),I);
      Birth[I]=-100;
    }
  }
  void Vector(FName Name,const FLinearColor& Value){
    for(auto& Parent:Surface)if(Parent.IsValid())Parent->SetVectorParameterValue(Name,Value);
  }
  void Sprinkle(bool Enabled){
    Wet=Enabled;
    for(auto& Parent:Surface)if(Parent.IsValid())Parent->SetScalarParameterValue(TEXT("RainAmount"),Wet?1.f:0.f);
  }
};

void ATerraWorld::BindWater(UInstancedStaticMeshComponent* Surface){
  if(!Surface||!Surface->GetStaticMesh())return;
  Surface->SetCastShadow(false);
  Surface->SetCullDistances(0,0);
  Surface->SetCanEverAffectNavigation(false);
  Surface->SetCollisionEnabled(ECollisionEnabled::NoCollision);
  Surface->SetGenerateOverlapEvents(false);
  Surface->ComponentTags.AddUnique(TEXT("TerraStandingWater"));
  if(!FApp::CanEverRender()||IsRunningCommandlet())return;
  if(!WakeState)WakeState=MakeShared<FTerraWakeState>();
  if(auto* Mat=Surface->CreateDynamicMaterialInstance(0)){
    WakeState->Surface.Add(Mat);
    WakeState->Sprinkle(Rain);
  }else{
    UE_LOG(LogTemp,Error,TEXT("Missing standing water shader"));
  }
}

void ATerraWorld::EnterWater(int32 Index,const FTerraDisturbance& Hit){
  if(!WakeState||Index<0||Index>=6||Hit.Strength<=.001f)return;
  auto& Source=WakeState->Sources[Index];
  Source.Touched=true;
  Source.Last=Hit;
}

void ATerraWorld::ClearWakes(){
  if(!WakeState)return;
  for(int I=0;I<6;++I){
    WakeState->Vector(WakeState->Hub[I],FLinearColor::Black);
    WakeState->Sources[I]={};
  }
  for(int I=0;I<12;++I){
    WakeState->Birth[I]=-100;
    WakeState->Vector(WakeState->Stamps[I],FLinearColor::Black);
  }
}

int32 ATerraWorld::VisibleWakes() const {
  int Count=0;
  if(WakeState)for(const auto& Source:WakeState->Sources)if(Source.Active)++Count;
  return Count;
}
int32 ATerraWorld::ActiveRipples() const {
  int Count=0;
  if(WakeState)for(double Spawn:WakeState->Birth)if(GetWorld()->GetTimeSeconds()-Spawn<1.62)++Count;
  return Count;
}

void ATerraWorld::UpdateWakes(float Dt){
  if(!WakeState)return;
  auto& State=*WakeState;
  if(State.Wet!=Rain)State.Sprinkle(Rain);
  const double Clock=GetWorld()->GetTimeSeconds();
  for(int I=0;I<6;++I){
    auto& Source=State.Sources[I];
    if(!Source.Touched&&!Source.Active)continue;
    const bool Fresh=Source.Touched;
    Source.Touched=false;
    auto& Hit=Source.Last;
    if(!Fresh)Hit.Strength=FMath::Max(0.f,Hit.Strength-3.6f*Dt);
    Source.Active=Hit.Strength>.001f;
    const FLinearColor Mark(Hit.Position.X*.01,Hit.Position.Y*.01,Hit.Strength);
    State.Vector(State.Hub[I],Mark);
    if(!Fresh)continue;
    const double Ratio=Hit.WaveSpeed/FMath::Max(.1,Hit.Velocity.Size2D());
    State.Vector(State.Flow[I],FLinearColor(Hit.Velocity.X,Hit.Velocity.Y,FMath::Clamp(Ratio,.19,.93)));
    // Interleave the axles. A stopped tire does not emit a new ripple
    // unless it is spinning, and the old rings do not stick to a dry tire.
    const double Age=Clock-Source.Born;
    const bool Travelled=FVector::DistSquared2D(Hit.Position,Source.LastPulse)>(29.*29.);
    if(Age<.245||(!Travelled&&Age<.52))continue;
    Source.Born=Clock;
    Source.LastPulse=Hit.Position;
    const int Slot=State.Next;
    State.Next=(Slot+1)%12;
    State.Birth[Slot]=Clock;
    State.Vector(State.Stamps[Slot],Mark);
    State.Vector(State.Pulses[Slot],FLinearColor(Clock,Hit.WaveSpeed,Hit.HalfWidth));
  }
}
