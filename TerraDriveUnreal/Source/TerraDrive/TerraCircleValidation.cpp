#include "TerraRoadValidation.h"
#include "TerraVehicle.h"
#include "Components/BoxComponent.h"
#include "Engine/World.h"
#include "GameFramework/GameModeBase.h"

// A separate command-line trial uses a 300 ft diameter circle. This is
// an increasing-speed steering test, not a timed instrumented skidpad lap.
namespace TerraRoadValidation {
namespace {
constexpr double TargetRadius=45.72;
const FVector DeckCM(-12000,14200,8500);
struct FWindow {
  double Time=0,Accel=0,Speed=0,Radius=0,Yaw=0;
  void Add(const FWindow& O,double Factor=1){
    Time+=O.Time*Factor;Accel+=O.Accel*Factor;Speed+=O.Speed*Factor;
    Radius+=O.Radius*Factor;Yaw+=O.Yaw*Factor;
  }
};
struct FCircle {
  int Trial=0,Frames=0,Active=0,First=0,MinimumSupport=6;
  float MinDt=FLT_MAX,MaxDt=0;
  bool Surface=true;
  double Age=0,Next=0,Distance=0,Integral=0,Demand=0;
  double Worst=0,BestG=0,BestSpeed=0,BestRadius=0,BestYaw=0,MinUp=1;
  FVector LastVelocity=FVector::ZeroVector;
  FWindow Sum;
  TArray<FWindow> Recent;
  void Record(const FWindow& Sample){
    // A one second trailing integral from measured chassis velocity.
    // A lost line resets it, so a departure or spin cannot be a record.
    Recent.Add(Sample);Sum.Add(Sample);
    while(First<Recent.Num()&&Sum.Time-Recent[First].Time>=1.-1.e-5){
      Sum.Add(Recent[First++],-1);
    }
    if(Sum.Time>=1.-1.e-5&&Sum.Accel/Sum.Time>BestG){
      BestG=Sum.Accel/Sum.Time;BestSpeed=Sum.Speed/Sum.Time;
      BestRadius=Sum.Radius/Sum.Time;BestYaw=Sum.Yaw/Sum.Time;
    }
  }
};
struct FPad {
  TWeakObjectPtr<ATerraVehicle> Car;
  TWeakObjectPtr<UBoxComponent> Pavement;
  FCircle Run;
} Pad;

void BeginCircle(ATerraVehicle& V,int Trial){
  auto& R=Pad.Run;
  R=FCircle();R.Trial=Trial;
  const int Dir=Trial%2?-1:1;
  Prepare(V,Trial/2);
  V.TestDriverInput=false;V.TestThrottle=V.TestSteer=V.Steer=0;V.TestBrake=1;
  V.SetActorLocationAndRotation(DeckCM+FVector(0,-Dir*TargetRadius*100,V.ExpectedRideHeight()*100+5),
    FRotator::ZeroRotator,false,nullptr,ETeleportType::TeleportPhysics);
  V.Chassis->SetPhysicsLinearVelocity(FVector::ZeroVector);
  V.Chassis->SetPhysicsAngularVelocityInRadians(FVector::ZeroVector);
}

// Driver model only commands the ordinary steering rack and pedals.
// Steering uses radial error, outward velocity and a slow trim integral.
void CircleControls(ATerraVehicle& V,FCircle& R,int Dir,float Dt,double Error,double Rate,double Speed){
  const double Span=V.AxleOffsetM(0)-.5*(V.AxleOffsetM(1)+V.AxleOffsetM(V.AxleCount()-1));
  const double Rack=FMath::DegreesToRadians(double(V.TireKitSteeringDegrees))/(1+Speed*.025);
  R.Integral=FMath::Clamp(R.Integral+.009*Error*Dt,-.05,.13);
  const double Angle=Span/TargetRadius+.025*Error+.024*Rate+R.Integral;
  V.TestSteer=FMath::Clamp(Dir*Angle/Rack,-1.,1.);
  const double T=R.Age-2;
  const double TargetSpeed=T<4?2.5*T:FMath::Sqrt(100+(T-4)*.031*9.81*TargetRadius);
  const double Err=TargetSpeed-Speed;
  R.Demand=FMath::Clamp(R.Demand+.28*Err*Dt,0.,.9);
  const double Pedal=R.Demand+.29*Err;
  V.TestThrottle=FMath::Clamp(Pedal,0.,1.);
  V.TestBrake=FMath::Clamp(-Pedal,0.,.15);
}
}

bool CircleTick(ATerraVehicle* Car,float Dt,TFunctionRef<void(const FString&,bool,float)> Check){
  auto& V=*Car;
  if(Pad.Car.Get()!=Car){
    Pad=FPad();Pad.Car=Car;
    V.AddTickPrerequisiteActor(V.GetWorld()->GetAuthGameMode());
    // A real Chaos slab in an isolated test process, above the map. No
    // changes to world height queries, wheel contact code or grip.
    auto* Deck=NewObject<UBoxComponent>(V.Terrain.Get(),NAME_None,RF_Transient);
    Deck->InitBoxExtent(FVector(9000,9000,125));
    Deck->SetWorldLocation(DeckCM-FVector(0,0,125));
    Deck->SetCollisionProfileName(TEXT("BlockAll"));
    Deck->RegisterComponent();
    Pad.Pavement=Deck;
    BeginCircle(V,0);
    return false;
  }
  auto& R=Pad.Run;
  R.Age+=Dt;
  if(R.Age<2)return false;
  ++R.Frames;
  R.MinDt=FMath::Min(R.MinDt,Dt);
  R.MaxDt=FMath::Max(R.MaxDt,Dt);
  const int Dir=R.Trial%2?-1:1;
  FVector Delta=(V.GetActorLocation()-DeckCM)*.01;
  Delta.Z=0;
  const double Radius=Delta.Size(),Error=Radius-TargetRadius;
  const FVector Radial=Delta.GetSafeNormal();
  const FVector Tangent(-Radial.Y*Dir,Radial.X*Dir,0);
  const FVector Velocity=V.Chassis->GetPhysicsLinearVelocity()*.01;
  const double Out=Radial|Velocity;
  const double Speed=Tangent|Velocity;
  const double Yaw=V.Chassis->GetPhysicsAngularVelocityInRadians().Z*Dir;
  const double Up=V.GetActorUpVector().Z;
  R.MinUp=FMath::Min(R.MinUp,Up);
  R.Worst=FMath::Max(R.Worst,FMath::Abs(Error));
  R.Distance+=Speed*Dt;
  R.MinimumSupport=FMath::Min(R.MinimumSupport,V.ContactCount);
  for(int I=0;I<V.WheelCount();++I){
    const auto& W=V.WheelState[I];
    if(W.Load>50)R.Surface&=W.ContactValid&&W.Constructed&&W.Ground.PavementCoverage>.999f&&
      FMath::Abs(W.Contact.Z-DeckCM.Z)<1.;
  }
  const double A=((R.LastVelocity-Velocity)|Radial)/9.81;
  R.LastVelocity=Velocity;
  const bool OnLine=FMath::Abs(Error)<=1&&FMath::Abs(Out)<.7&&Speed>6&&Up>.91&&
    FMath::Abs(Yaw*Radius/Speed-1)<.16&&V.ContactCount==V.WheelCount();
  if(OnLine){++R.Active;R.Record({Dt,A,Speed*Dt,Radius*Dt,Yaw*Dt});}
  else {R.First=0;R.Recent.Reset();R.Sum=FWindow();}
  CircleControls(V,R,Dir,Dt,Error,Out,FMath::Max(0.,Speed));
  if(R.Age>=R.Next){
    UE_LOG(LogTemp,Display,TEXT("TERRA_CIRCLE_TRACE vehicle=%d dir=%d t=%.3f r=%.4f v=%.4f radial=%.4f yaw=%.4f ")
      TEXT("g=%.4f best=%.4f steer=%.4f th=%.3f br=%.3f up=%.4f support=%d"),
      R.Trial/2,Dir,R.Age,Radius,Speed,Out,Yaw,A/Dt,R.BestG,V.Steer,V.Throttle,V.Brake,Up,V.ContactCount);
    R.Next=R.Age+.25;
  }
  if(R.Worst<3&&R.Age<40&&Up>.90&&R.MinimumSupport>=2)return false;
  UE_LOG(LogTemp,Display,TEXT("TERRA_CIRCLE vehicle=%d dir=%d t=%.3f peakG=%.4f v=%.4f r=%.4f yaw=%.4f ")
    TEXT("delta=%.4f minUp=%.4f frames=%d active=%d support=%d distance=%.4f minDt=%.8f maxDt=%.8f"),
    R.Trial/2,Dir,R.Age,R.BestG,R.BestSpeed,R.BestRadius,R.BestYaw,R.Worst,R.MinUp,R.Frames,R.Active,R.MinimumSupport,R.Distance,R.MinDt,R.MaxDt);
  const FString Label=FString::Printf(TEXT("circle v%d %s "),R.Trial/2,Dir>0?TEXT("right"):TEXT("left"));
  Check(Label+TEXT("tires roll on the test pavement"),R.Surface&&R.MinimumSupport>=2&&R.MinUp>.8,R.MinimumSupport);
  Check(Label+TEXT("holds the line through a full circumference"),R.Distance>2*PI*TargetRadius&&R.Active*Dt>8,R.Distance);
  const double Expected=R.BestSpeed*R.BestSpeed/(9.81*FMath::Max(1.,R.BestRadius));
  Check(Label+TEXT("sustained cornering agrees with speed and radius"),
    R.BestG>.35&&R.BestG<1.35&&FMath::Abs(R.BestG-Expected)<.06,R.BestG);
  if(R.Trial+1==ATerraVehicle::VehicleCount*2){
    if(Pad.Pavement.IsValid())Pad.Pavement->DestroyComponent();
    V.TestSteer=V.TestThrottle=0;V.TestBrake=1;
    return true;
  }
  BeginCircle(V,R.Trial+1);
  return false;
}
}
