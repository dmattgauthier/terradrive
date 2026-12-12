#include "TerraRoadValidation.h"
#include "TerraVehicle.h"
#include "Components/BoxComponent.h"
#include "Engine/World.h"
#include "GameFramework/GameModeBase.h"

namespace TerraRoadValidation {
namespace {
// Independent horizontal plates. Only the tire casts see the jack, so it
// cannot catch a sill or bumper. The road deck supports every other tire.
constexpr double DeckZ=8500,DeckY=10600;
struct FLift {
  int Vehicle=0,Side=0,Unloaded=-1,Supports=0;
  bool Release=false,Ready=false,Supported=true,Configuration=true;
  double Seconds=0,Loss=0,HeightCM=0,FirstLoss=0,MinDt=1,MaxDt=0;
  double PriorHeight=0,BarPeak=0,RearPeak=0,TandemPeak=0,RollPeak=0,LevelCouple=0;
  FVector Start;
};
struct FJack {
  TWeakObjectPtr<ATerraVehicle> Vehicle;
  TWeakObjectPtr<UBoxComponent> Deck,Plate;
  FLift Trial;
  int Run=0;
  bool Running=false;
  double Attached[2][2]={};
} Jack;
UBoxComponent* LiftPlate(ATerraVehicle& V,FVector Extent,FVector XYZ){
  auto* Plate=NewObject<UBoxComponent>(V.Terrain.Get(),NAME_None,RF_Transient);
  Plate->SetMobility(EComponentMobility::Movable);
  Plate->InitBoxExtent(Extent);
  Plate->SetWorldLocation(XYZ);
  Plate->SetCollisionEnabled(ECollisionEnabled::QueryOnly);
  Plate->SetCollisionResponseToAllChannels(ECR_Ignore);
  Plate->SetCollisionResponseToChannel(ECC_Visibility,ECR_Block);
  Plate->RegisterComponent();
  return Plate;
}
void BeginLift(ATerraVehicle& V){
  Jack.Trial=FLift();
  auto& T=Jack.Trial;
  T.Vehicle=(Jack.Run%24)/2;
  T.Side=Jack.Run%2;
  T.Release=Jack.Run>=24;
  Prepare(V,T.Vehicle);
  V.TestDriverInput=true;V.TestForward=V.TestReverse=false;V.TestStop=true;V.TestSteer=0;
  if(T.Vehicle<2)V.FourDrive=true;
  T.Start=FVector(0,DeckY,DeckZ+V.ExpectedRideHeight()*100+5);
  V.SetActorLocationAndRotation(T.Start,FRotator::ZeroRotator,false,nullptr,ETeleportType::TeleportPhysics);
  V.Chassis->SetPhysicsLinearVelocity(FVector::ZeroVector);
  V.Chassis->SetPhysicsAngularVelocityInRadians(FVector::ZeroVector);
  Jack.Plate->SetWorldLocation(FVector(0,DeckY,DeckZ-25));
  Jack.Running=true;
}
}

bool LiftTick(ATerraVehicle* Vehicle,float Dt,TFunctionRef<void(const FString&,bool,float)> Check){
  auto& V=*Vehicle;
  if(Jack.Vehicle.Get()!=Vehicle){
    Jack=FJack();
    Jack.Vehicle=Vehicle;
    Jack.Deck=LiftPlate(V,FVector(1500,800,50),FVector(0,DeckY,DeckZ-50));
    Jack.Plate=LiftPlate(V,FVector(90,52,10),FVector(0,DeckY,DeckZ-25));
    V.AddTickPrerequisiteActor(V.GetWorld()->GetAuthGameMode());
  }
  if(!Jack.Running){BeginLift(V);return false;}
  auto& T=Jack.Trial;
  T.MinDt=FMath::Min(T.MinDt,double(Dt));T.MaxDt=FMath::Max(T.MaxDt,double(Dt));
  T.Seconds+=Dt;
  if(!T.Ready&&T.Seconds>=2.5){
    const auto& W=V.WheelState[T.Side];
    T.Supports=V.ContactCount;
    T.LevelCouple=FMath::Abs(V.LastStabilizerN[0]);
    Jack.Plate->SetWorldLocation(FVector(W.Contact.X,W.Contact.Y,DeckZ-10.05));
    T.Configuration=(T.Vehicle<2)==V.FrontBar.Available()&&!V.FrontBar.Open;
    if(T.Release)V.ToggleFrontBar();
    T.Ready=true;
  }
  if(T.Seconds<3)return false;
  T.Configuration&=V.FrontBar.Open==T.Release;
  const int Sign=T.Side?-1:1;
  T.BarPeak=FMath::Max(T.BarPeak,double(V.LastStabilizerN[0])*Sign);
  T.RearPeak=FMath::Max(T.RearPeak,-double(V.LastStabilizerN[1])*Sign);
  T.TandemPeak=FMath::Max(T.TandemPeak,-double(V.LastStabilizerN[2])*Sign);
  T.RollPeak=FMath::Max(T.RollPeak,FMath::Abs(V.GetActorRotation().Roll));
  const auto& Raised=V.WheelState[T.Side];
  T.Supported&=Raised.ContactValid&&Raised.Constructed&&Raised.Load>50&&
      FMath::Abs(Raised.Contact.Z-(DeckZ+T.HeightCM))<1.;
  int Lost=-1;
  for(int I=0;I<V.WheelCount();++I)if(I!=T.Side){
    const auto& W=V.WheelState[I];
    if(!W.ContactValid||W.Load<=50){Lost=I;break;}
    T.Supported&=W.Constructed&&FMath::Abs(W.Contact.Z-DeckZ)<1.;
  }
  if(Lost>=0){
    if(T.Loss==0){T.FirstLoss=T.PriorHeight;T.Unloaded=Lost;}
    T.Loss+=Dt;
  }else T.Loss=0;
  // Record the final fully supported height before sustained lift-off.
  if(T.Loss<.12&&T.HeightCM<210&&T.Seconds<47){
    T.PriorHeight=T.HeightCM;
    T.HeightCM+=5*Dt;
    auto P=Jack.Plate->GetComponentLocation();P.Z=DeckZ+T.HeightCM-10;
    Jack.Plate->SetWorldLocation(P);
    return false;
  }
  const double Index=10*T.FirstLoss/(V.SpecValue(TEXT("wheelbase"))*FMath::Sin(FMath::DegreesToRadians(20.)));
  const auto Label=FString::Printf(TEXT("lift %d side %d open %d "),T.Vehicle,T.Side,int(T.Release));
  Check(Label+TEXT("level support at all tires"),T.Supports==V.WheelCount()&&T.LevelCouple<100,T.LevelCouple);
  Check(Label+TEXT("pads under correct wheels"),T.Supported,T.HeightCM);
  Check(Label+TEXT("correct release state throughout lift"),T.Configuration,T.Release);
  Check(Label+TEXT("roll force sign or free front axle"),T.Release?T.BarPeak<.01:T.BarPeak>20,T.BarPeak);
  Check(Label+TEXT("rear reaction matches fitment"),V.RearBarRate==0?T.RearPeak<.01:T.RearPeak>10,T.RearPeak);
  Check(Label+TEXT("tandem reaction only on six wheels"),V.WheelCount()==6?T.TandemPeak>10:T.TandemPeak<.01,T.TandemPeak);
  Check(Label+TEXT("observed lift-off"),T.Loss>=.12&&T.FirstLoss>5&&T.Unloaded>=0&&T.Unloaded!=T.Side,Index);
  Check(Label+TEXT("chassis articulates on the plates"),T.RollPeak>.2&&T.RollPeak<40&&
    FVector::Dist2D(T.Start,V.GetActorLocation())<60,T.RollPeak);
  if(!T.Release&&T.Vehicle<2)Jack.Attached[T.Vehicle][T.Side]=Index;
  if(T.Release)Check(Label+TEXT("opening improves articulation"),Index>Jack.Attached[T.Vehicle][T.Side]+1,Index);
  UE_LOG(LogTemp,Display,TEXT("TERRA_LIFT vehicle=%d dir=%d open=%d minDt=%.8f maxDt=%.8f heightCM=%.2f rti=%.2f lost=%d frontN=%.3f rearN=%.3f lastN=%.3f rollDeg=%.3f levelN=%.3f"),
    T.Vehicle,Sign,int(T.Release),T.MinDt,T.MaxDt,T.FirstLoss,Index,T.Unloaded,T.BarPeak,T.RearPeak,T.TandemPeak,T.RollPeak,T.LevelCouple);
  Jack.Running=false;
  if(++Jack.Run<28)return false;
  Jack.Plate->DestroyComponent();Jack.Deck->DestroyComponent();
  return true;
}
}
