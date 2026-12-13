#include "TerraRoadValidation.h"
#include "TerraVehicle.h"
#include "Components/BoxComponent.h"
#include "Engine/World.h"
#include "GameFramework/GameModeBase.h"

namespace TerraRoadValidation {
namespace {
// Full charge removes room for regenerative braking. No vehicle or tire
// speed is imposed during the approach, release or observation.
constexpr int CoastFleet[]={1,2,4,5,7,8};
constexpr int ReferenceMPH[]={30,45,60};
constexpr double ToMPS=.44704,LaneY=10600;

struct FEnergy {
  double Motion=0,Spin=0,Potential=0;
};

FEnergy Energy(const ATerraVehicle& Car){
  FEnergy E;
  E.Motion=.5*Car.Chassis->GetMass()*Car.Chassis->GetPhysicsLinearVelocity().SizeSquared()*.0001;
  E.Potential=-Car.GetWorld()->GetGravityZ()*Car.Chassis->GetMass()*Car.Chassis->GetCenterOfMass().Z*.0001;
  const double Front=Car.WheelInertia(),Rear=Car.SpecValue(TEXT("rearWheelInertia"),Front);
  for(int I=0;I<Car.WheelCount();I++){
    const double Omega=Car.WheelState[I].Omega;
    E.Spin+=.5*(I<2?Front:Rear)*Omega*Omega;
  }
  return E;
}

struct FRunOut{
  int Index=0,Dir=0,Target=0,Phase=0;
  float Elapsed=0,MinDt=FLT_MAX,MaxDt=0;
  double StartX=0,StartMph=0,SumV=0,SumV2=0,LastV=0,Distance=0;
  double Regen=0,Input=0,Offset=0;
  bool Grounded=true;
  FEnergy Initial;

  void Place(ATerraVehicle& Car,int N){
    Index=CoastFleet[N/(2*UE_ARRAY_COUNT(ReferenceMPH))];
    Target=ReferenceMPH[(N/2)%UE_ARRAY_COUNT(ReferenceMPH)];
    Dir=N%2?-1:1;
    Prepare(Car,Index);
    Car.BatterySOC=1.f;
    Car.TestDriverInput=true;
    Car.TestForward=Car.TestReverse=false;
    Car.TestStop=true;Car.TestSteer=0;
    const float X=Dir*-20300;
    Car.SetActorLocationAndRotation(FVector(X,LaneY,Car.Terrain->Height(X,LaneY)+100*Car.ExpectedRideHeight()+8),
        FRotator(0,Dir>0?0:180,0),false,nullptr,ETeleportType::TeleportPhysics);
    Car.Chassis->SetPhysicsLinearVelocity(FVector::ZeroVector);
    Car.Chassis->SetPhysicsAngularVelocityInRadians(FVector::ZeroVector);
    Phase=1;
  }

  bool Step(ATerraVehicle& Car,float Dt){
    Elapsed+=Dt;
    MinDt=FMath::Min(MinDt,Dt);MaxDt=FMath::Max(MaxDt,Dt);
    const double Mph=Car.Chassis->GetPhysicsLinearVelocity().X*Dir*.01/ToMPS;
    const double X=Car.Chassis->GetCenterOfMass().X*.01*Dir;
    if(X>207)return true;
    if(Phase==1&&Elapsed>2.4f){
      Car.TestStop=false;Car.TestForward=true;
      Phase=2;Elapsed=0;
    }else if(Phase==2&&(Mph>=Target+1.5||Elapsed>19)){
      Car.TestForward=false;
      Phase=3;Elapsed=0;
    }else if(Phase==3&&Elapsed>=1.4f){
      Initial=Energy(Car);
      StartX=X;LastV=StartMph=Mph;
      Phase=4;Elapsed=0;
    }else if(Phase==4){
      const double StepM=X-(StartX+Distance);
      Distance+=StepM;
      SumV+=StepM*(LastV+Mph)*.5;
      SumV2+=StepM*(LastV*LastV+LastV*Mph+Mph*Mph)/3.;
      LastV=Mph;
      Offset=FMath::Max(Offset,FMath::Abs(Car.GetActorLocation().Y-LaneY)*.01);
      Regen+=FMath::Abs(Car.LastRegenPowerW)*Dt;
      Input=FMath::Max(Input,double(FMath::Max(Car.Brake,Car.Throttle)));
      for(int J=0;J<Car.WheelCount();J++){
        const auto& W=Car.WheelState[J];
        Grounded&=W.Load>50&&W.ContactValid&&!W.Constructed&&W.Ground.PavementCoverage>.99f;
      }
      if(Elapsed>=3.2f)return true;
    }
    return false;
  }

  void Report(const ATerraVehicle& Car,TFunctionRef<void(const FString&,bool,float)> Check)const{
    const auto Final=Energy(Car);
    const double S=FMath::Max(Distance,.01);
    const double Motion=(Initial.Motion-Final.Motion)/S,Spin=(Initial.Spin-Final.Spin)/S;
    const double Grade=(Initial.Potential-Final.Potential)/S;
    const double Force=Motion+Spin+Grade;
    const FString Label=FString::Printf(TEXT("coast v%d %d mph %s "),Index,Target,Dir==1?TEXT("east"):TEXT("west"));
    Check(Label+TEXT("both pedals released with zero regeneration"),
        Phase==4&&Input<.001&&Regen<.5,Regen);
    Check(Label+TEXT("all tires rolled on pavement through the timed window"),
        Phase==4&&Grounded&&Offset<1.7&&Elapsed>=3.2f&&Distance>19,Distance);
    Check(Label+TEXT("exits the approach band and loses mechanical energy"),
        StartMph>Target-5&&StartMph<Target+6&&LastV<StartMph&&Force>0,Force);
    UE_LOG(LogTemp,Display,TEXT("TERRA_COAST vehicle=%d dir=%d band=%d t=%.4f distance=%.3f ")
        TEXT("start=%.4f end=%.4f mph=%.4f mph2=%.4f translation=%.3f rotation=%.3f grade=%.3f ")
        TEXT("loadN=%.3f pedals=%.5f regenJ=%.3f minDt=%.7f maxDt=%.7f"),
        Index,Dir,Target,Elapsed,Distance,StartMph,LastV,SumV/S,SumV2/S,Motion,Spin,Grade,
        Force,Input,Regen,MinDt,MaxDt);
  }
};

struct FRunOutSet{
  TWeakObjectPtr<ATerraVehicle> Owner;
  FRunOut Trial;
  int Run=0;
} Coast;
} // anonymous namespace

bool CoastTick(ATerraVehicle* Vehicle,float Dt,TFunctionRef<void(const FString&,bool,float)> Check){
  if(Coast.Owner.Get()!=Vehicle){
    Coast=FRunOutSet();Coast.Owner=Vehicle;
    Vehicle->AddTickPrerequisiteActor(Vehicle->GetWorld()->GetAuthGameMode());
  }
  auto& R=Coast.Trial;
  if(!R.Phase)R.Place(*Vehicle,Coast.Run);
  else if(R.Step(*Vehicle,Dt)){
    R.Report(*Vehicle,Check);
    R=FRunOut();
    ++Coast.Run;
  }
  return Coast.Run==2*UE_ARRAY_COUNT(CoastFleet)*UE_ARRAY_COUNT(ReferenceMPH);
}
} // namespace TerraRoadValidation
