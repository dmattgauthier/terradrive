#include "TerraRoadValidation.h"
#include "TerraVehicle.h"
#include "Components/BoxComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/World.h"
#include "GameFramework/GameModeBase.h"

namespace TerraRoadValidation {
void Prepare(ATerraVehicle& V,int Index){
  V.SetGarage(false);V.SelectVehicle(Index,false);V.ResetUpgrades(false);
  V.TeleportZone(1);V.Terrain->SetRain(false);
  const auto Spec=V.Terrain->Data->GetArrayField(TEXT("vehicles"))[Index]->AsObject();
  // Transfer case selected as specified by the vehicle on dry pavement.
  const FString Mode=Spec->GetStringField(TEXT("defaultMode"));
  V.FourDrive=V.HasFourDrive()&&Mode!=TEXT("2H");
  V.BatterySOC=V.FuelFraction=.75f;
  V.Pressure=V.PressureTarget=V.SpecValue(TEXT("stockPSIFront"),V.SpecValue(TEXT("stockPSI"),35));
}

namespace {
constexpr double MPH=.44704;
constexpr double LaneCM=10600;
constexpr double StraightHeightCM=8500;
constexpr double Quarter=402.336,Trap=20.1168;
constexpr int LowVehicles[]={0,1,6,7,8,9};
enum class EPhase { Settle, Power, Coast, Brake, Creep };
struct FTrial {
  int Index=0,Direction=1,PeakGear=0,Support=6,Frames=0;
  EPhase Phase=EPhase::Settle;
  float MinDt=FLT_MAX,MaxDt=0;
  bool AllPavement=true,Upright=true;
  double Seconds=0,Distance=0,Speed=0,Origin=0,Next=0;
  double Foot=-1,Three=-1,Thirty=-1,Sixty=-1,Hundred=-1,Seventy=-1,Five=-1;
  double Start60=-1,Start100K=-1,Start70=-1,End=-1,Peak=0,MaxOffset=0;
  double QuarterTime=-1,TrapStart=-1,QuarterMph=-1;
  double CoastAt=0,CoastSeconds=0,CoastLoss=0,Regen=0;
  bool Rolling=false;
  bool AllLow=true,StartedInFirst=false;
  int ElevatedFrames=0;
  double CreepTime=0,StableTime=0,EntryMph=0,Trim=.018;
  double BrakeAt=0,BrakeSpeed=0,PeakRPM=0;
};
struct FSet {
  TWeakObjectPtr<ATerraVehicle> Vehicle;
  int Run=0;
  TWeakObjectPtr<UBoxComponent> Strip;
  bool Started=false;
  FTrial Trial;
} State;
void Controls(ATerraVehicle& V,bool Power,bool Brake){
  V.TestDriverInput=true;V.TestForward=Power;V.TestReverse=false;
  V.TestSteer=0;V.TestStop=Brake;
}
void Start(ATerraVehicle& V,bool Rolling,bool Range){
  auto& R=State.Trial;
  R=FTrial();
  R.Rolling=Rolling;
  R.Index=Range?LowVehicles[State.Run/2]:State.Run/2;
  R.Direction=State.Run%2?-1:1;
  Prepare(V,R.Index);
  if(Range&&V.HasLowRange()){
    V.LowRange=true;V.FourDrive=true;
  }
  Controls(V,false,true);
  const bool Strip=State.Strip.IsValid();
  FVector P((Strip?-35000.:-20600.)*R.Direction,LaneCM,0);
  P.Z=(Strip?StraightHeightCM:V.Terrain->Height(P.X,P.Y))+V.ExpectedRideHeight()*100+7;
  V.SetActorLocationAndRotation(P,FRotator(0,R.Direction>0?0:180,0),false,nullptr,ETeleportType::TeleportPhysics);
  V.Chassis->SetPhysicsLinearVelocity(FVector::ZeroVector);
  V.Chassis->SetPhysicsAngularVelocityInRadians(FVector::ZeroVector);
  State.Started=true;
}

// Keep the original time origin. Interpolate the rollout conventions and
// the speed crossings inside actual native physics frames.
double Crossing(double Target,double A,double B,double StartValue,double EndValue){
  return FMath::Lerp(StartValue,EndValue,FMath::Clamp((Target-A)/(B-A),0.,1.));
}
void Mark(double& Value,double Threshold,double A,double B,double T1,double T2){
  if(Value<0&&A<Threshold&&B>=Threshold)Value=Crossing(Threshold,A,B,T1,T2);
}
void RangeReport(ATerraVehicle& V,const FTrial& R,TFunctionRef<void(const FString&,bool,float)> Check){
  const double Mph=R.Peak/MPH;
  const bool Electric=R.Index==7;
  const FString Label=FString::Printf(TEXT("4L %d %s "),R.Index,R.Direction>0?TEXT("east"):TEXT("west"));
  UE_LOG(LogTemp,Display,TEXT("TERRA_RANGE vehicle=%d dir=%d minDt=%.8f maxDt=%.8f ")
    TEXT("gears=%d rpm=%.1f mph=%.3f ratio=%.5f seconds=%.4f stopM=%.3f offset=%.4f"),
    R.Index,R.Direction,R.MinDt,R.MaxDt,R.PeakGear,R.PeakRPM,Mph,V.EffectiveLowRatio(),R.Seconds,
    R.End-R.BrakeAt,R.MaxOffset);
  Check(Label+TEXT("stays on the level test lane"),
    R.AllPavement&&R.Upright&&R.Support>=2&&R.MaxOffset<2,R.MaxOffset);
  Check(Label+TEXT("keeps the specified reduction and both powered axles"),
    R.AllLow&&FMath::Abs(V.EffectiveLowRatio()-V.SpecValue(TEXT("lowRatio")))<.002f,V.EffectiveLowRatio());
  Check(Label+TEXT("selects the correct forward ratios under load"),
    R.StartedInFirst&&(Electric?R.PeakGear==1:(R.PeakGear>=3&&R.ElevatedFrames>5)),R.PeakGear);
  const bool SpeedOK=R.Index==0?(Mph>23&&Mph<25.7):Electric?(Mph>50&&Mph<53.7):Mph>21;
  Check(Label+TEXT("climbs through first-gear redline or reaches the low motor speed band"),SpeedOK,Mph);
  Check(Label+TEXT("decelerates to rest on the service brakes"),
    R.End>R.BrakeAt+1&&R.End<715&&FMath::Abs(R.Speed)<.20,R.End-R.BrakeAt);
}
void Report(ATerraVehicle& V,const FTrial& R,TFunctionRef<void(const FString&,bool,float)> Check){
  const double Stop60=R.Start60>=0&&R.End>=0?R.End-R.Start60:-1.;
  const double Stop100K=R.Start100K>=0&&R.End>=0?R.End-R.Start100K:-1.;
  const double Stop70=R.Start70>=0&&R.End>=0?R.End-R.Start70:-1.;
  const bool Strip=State.Strip.IsValid();
  const double MeanTrap=R.TrapStart>=0&&R.QuarterTime>R.TrapStart?Trap/(R.QuarterTime-R.TrapStart)/MPH:-1.;
  const FVector Inertia=V.Chassis->GetInertiaTensor()*.0001;
  const auto Frame=V.Chassis->BodyInstance.GetMassSpaceToWorldSpace().GetRotation();
  auto Principal=[&](const FVector& Axis){
    const FVector N=Frame.UnrotateVector(Axis);
    return Inertia.Dot(N*N);
  };
  const double Roll=Principal(V.GetActorForwardVector()),Pitch=Principal(V.GetActorRightVector());
  const double Yaw=Principal(V.GetActorUpVector());
  UE_LOG(LogTemp,Display,TEXT("TERRA_%s vehicle=%d dir=%d massKg=%.2f pressureF=%.2f pressureR=%.2f four=%d ")
    TEXT("foot=%.4f three=%.4f t5=%.4f t30=%.4f t60=%.4f t100k=%.4f t70=%.4f peakMph=%.3f gear=%d peakRPM=%.1f ")
    TEXT("coastMph=%.3f coastS=%.4f lossMps=%.5f regenKJ=%.4f brakeMph=%.3f stop60m=%.4f stop70m=%.4f stop100km=%.4f ")
    TEXT("entryMph=%.4f cruiseS=%.4f quarter=%.4f trap=%.3f terminal=%.3f support=%d maxOffsetM=%.4f distanceM=%.3f ")
    TEXT("frames=%d minDt=%.8f maxDt=%.8f rollKgM2=%.3f pitchKgM2=%.3f yawKgM2=%.3f"),
    R.Rolling?TEXT("STREET"):Strip?TEXT("STRIP"):TEXT("ROAD"),R.Index,R.Direction,V.Mass,V.WheelPressure(0),V.WheelPressure(2),V.FourDrive,
    R.Foot,R.Three,R.Five,R.Thirty,R.Sixty,R.Hundred,R.Seventy,R.Peak/MPH,R.PeakGear,R.PeakRPM,
    R.CoastAt/MPH,R.CoastSeconds,R.CoastLoss,R.Regen/1000.,R.BrakeSpeed/MPH,Stop60,Stop70,Stop100K,
    R.EntryMph,R.StableTime,R.QuarterTime,MeanTrap,R.QuarterMph,R.Support,R.MaxOffset,R.Distance,R.Frames,R.MinDt,R.MaxDt,Roll,Pitch,Yaw);
  const FString Label=FString::Printf(TEXT("%s v%d %s "),R.Rolling?TEXT("street"):Strip?TEXT("strip"):TEXT("road"),R.Index,R.Direction>0?TEXT("east"):TEXT("west"));
  if(!Strip&&!R.Rolling){
    // Historical packages have no road fit. They still need valid moments.
    // Calibrated packages must additionally reproduce the stock fit in Chaos.
    bool Consistent=FMath::Min3(Roll,Pitch,Yaw)>0&&2*FMath::Max3(Roll,Pitch,Yaw)<Roll+Pitch+Yaw;
    auto Matches=[&](double Value,double Reference){return FMath::Abs(Value-Reference)<Reference*.015;};
    if(V.SpecValue(TEXT("inertiaRoll"))>0)
      Consistent&=Matches(Roll,V.SpecValue(TEXT("inertiaRoll")))&&Matches(Pitch,V.SpecValue(TEXT("inertiaPitch")))&&
              Matches(Yaw,V.SpecValue(TEXT("inertiaYaw")));
    else if(R.Index==10&&V.SpecValue(TEXT("wheelMassKG"))>0)
      Consistent&=Matches(Roll,5843.19)&&Matches(Pitch,10330.51)&&Matches(Yaw,11897.61);
    Check(Label+TEXT("physical welded inertia tensor at the stock mass"),
      Consistent&&Matches(V.Chassis->GetMass(),V.Mass),Yaw);
  }
  Check(Label+TEXT("remains on the road under tire power"),R.AllPavement&&R.Upright&&R.Support>=2&&R.MaxOffset<1.7,
    R.MaxOffset);
  if(R.Rolling)Check(Label+TEXT("accelerates from a steady five mph on normal pedals"),
    R.Thirty>0&&R.StableTime>=.45&&FMath::Abs(R.EntryMph-5.)<.12,R.EntryMph);
  else Check(Label+TEXT("passes 30 mph after both rollout marks"),R.Thirty>0&&R.Foot>0&&R.Three>0&&
    R.Thirty>R.Foot&&R.Thirty>R.Three,R.Thirty);
  Check(Label+TEXT("reaches 60 mph without a speed command"),R.Sixty>R.Thirty&&R.Sixty<25,R.Sixty);
  const bool Metric=R.BrakeSpeed<=100/3.6||
    (Stop100K>Stop60&&Stop60>0&&R.Start100K>=R.BrakeAt-.01&&(R.BrakeSpeed<=70*MPH||Stop70>Stop100K));
  Check(Label+TEXT("stops in lane with ordered 70 mph, 100 km/h and 60 mph crossings"),Metric&&R.End>=0&&R.BrakeSpeed>30*MPH&&R.End-R.BrakeAt>3&&
    R.End<(Strip?715.:419.)&&FMath::Abs(R.Speed)<.20,R.End-R.BrakeAt);
  if(Strip)Check(Label+TEXT("clears the quarter mile under power"),
       R.QuarterTime>0&&MeanTrap>35&&FMath::Abs(MeanTrap-R.QuarterMph)<6,R.QuarterTime);
}
}

bool Tick(ATerraVehicle* Vehicle,float Dt,TFunctionRef<void(const FString&,bool,float)> Check,bool Strip,bool Rolling,bool Range){
  auto& V=*Vehicle;
  if(State.Vehicle.Get()!=Vehicle){
    State=FSet();State.Vehicle=Vehicle;
    if(Strip){
      // The in-park straight does not leave space for a standing quarter
      // and braking. A long, level slab uses ordinary bridge contacts.
      auto* Deck=NewObject<UBoxComponent>(V.Terrain.Get(),NAME_None,RF_Transient);
      Deck->InitBoxExtent(FVector(38300,1750,125));
      Deck->SetWorldLocation(FVector(0,LaneCM,StraightHeightCM-125));
      Deck->SetCollisionProfileName(TEXT("BlockAll"));
      Deck->RegisterComponent();
      State.Strip=Deck;
    }
    // Send controls before the vehicle tick. The next observation includes
    // exactly the physics step that consumed those controls.
    V.AddTickPrerequisiteActor(V.GetWorld()->GetAuthGameMode());
  }
  if(!State.Started){Start(V,Rolling,Range);return false;}
  auto& R=State.Trial;
  const FVector P=V.GetActorLocation();
  const double Speed=V.Chassis->GetPhysicsLinearVelocity().X*.01*R.Direction;
  if(R.Phase==EPhase::Settle){
    R.Seconds+=Dt;
    if(R.Seconds>=2.5){
      R.Origin=P.X;R.Speed=Speed;
      R.StartedInFirst=V.Gear==0;
      R.Phase=Rolling?EPhase::Creep:EPhase::Power;R.Seconds=0;
      Controls(V,!Rolling,false);
    }
    return false;
  }
  if(R.Phase==EPhase::Creep){
    // Use the normal pedals to approach a slow roll. Keep the driveline
    // engaged. Do not inject a velocity or touch wheel RPM. End feedback
    // completely at pedal application, before the first timed interval.
    R.CreepTime+=Dt;
    const double Error=5.*MPH-Speed;
    if(FMath::Abs(Error)<.42)R.Trim=FMath::Clamp(R.Trim+.29*Dt*Error,0.,.16);
    const double Demand=.35*Error+R.Trim;
    V.TestDriverInput=false;
    V.TestThrottle=FMath::Clamp(Demand,0.,.21);
    V.TestBrake=FMath::Clamp(-Demand*.50,0.,.12);
    if(FMath::Abs(Error)<.12*MPH&&V.ContactCount>=2&&V.TestBrake<.003)R.StableTime+=Dt;
    else R.StableTime=0;
    if(R.StableTime>=.45||R.CreepTime>10.){
      R.Origin=P.X;R.Speed=Speed;R.EntryMph=Speed/MPH;
      R.Phase=EPhase::Power;
      Controls(V,true,false);
    }
    return false;
  }
  const double Distance=(P.X-R.Origin)*.01*R.Direction;
  const double Time=R.Seconds+Dt;
  ++R.Frames;
  R.MinDt=FMath::Min(R.MinDt,Dt);
  R.MaxDt=FMath::Max(R.MaxDt,Dt);
  R.Peak=FMath::Max(R.Peak,Speed);
  R.Support=FMath::Min(R.Support,V.ContactCount);
  R.MaxOffset=FMath::Max(R.MaxOffset,FMath::Abs(P.Y-LaneCM)*.01);
  R.PeakGear=FMath::Max(R.PeakGear,V.Gear+1);
  R.PeakRPM=FMath::Max(R.PeakRPM,double(V.RPM));
  R.Upright&=V.GetActorUpVector().Z>.8;
  float Slip=0,Load=0,Torque=0;
  for(int I=0;I<V.WheelCount();++I){
    const auto& W=V.WheelState[I];
    if(W.Load>50){
      R.AllPavement&=W.Ground.PavementCoverage>.99f&&W.ContactValid&&W.Constructed==Strip;
      if(Strip)R.AllPavement&=FMath::Abs(W.Contact.Z-StraightHeightCM)<1.;
      Slip=FMath::Max(Slip,FMath::Abs(W.Slip));
      Load+=W.Load;
    }
    Torque+=V.LastWheelDriveNm[I];
  }
  if(Range){
    R.AllLow&=V.LowRange&&V.FourDrive&&V.EffectiveLowRatio()>1;
    if(V.Gear>0&&V.Throttle>.6f&&Torque>50)++R.ElevatedFrames;
  }
  if(Time>=R.Next){
    UE_LOG(LogTemp,Display,TEXT("TERRA_ROAD_TRACE vehicle=%d dir=%d t=%.4f phase=%d mph=%.3f ")
      TEXT("dist=%.3f accel=%.3f th=%.2f br=%.2f rpm=%.1f gear=%d slip=%.4f load=%.1f drive=%.1f ")
      TEXT("force=%.1f regenW=%.1f omegaF=%.3f omegaR=%.3f y=%.4f contacts=%d"),R.Index,R.Direction,Time,
      int(R.Phase),Speed/MPH,Distance,(Speed-R.Speed)/Dt,V.Throttle,V.Brake,V.RPM,V.Gear+1,Slip,Load,
      Torque,V.LastTireForceN,V.LastRegenPowerW,V.WheelState[0].Omega,V.WheelState[2].Omega,(P.Y-LaneCM)*.01,V.ContactCount);
    R.Next+=.25;
  }
  if(R.Phase==EPhase::Power){
    Mark(R.Foot,.3048,R.Distance,Distance,R.Seconds,Time);
    Mark(R.Three,3*MPH,R.Speed,Speed,R.Seconds,Time);
    Mark(R.Five,5*MPH,R.Speed,Speed,R.Seconds,Time);
    Mark(R.Thirty,30*MPH,R.Speed,Speed,R.Seconds,Time);
    Mark(R.Sixty,60*MPH,R.Speed,Speed,R.Seconds,Time);
    Mark(R.Hundred,100/3.6,R.Speed,Speed,R.Seconds,Time);
    Mark(R.Seventy,70*MPH,R.Speed,Speed,R.Seconds,Time);
    if(Strip){
      Mark(R.TrapStart,Quarter-Trap,R.Distance,Distance,R.Seconds,Time);
      if(R.Distance<Quarter&&Distance>=Quarter){
        R.QuarterTime=Crossing(Quarter,R.Distance,Distance,R.Seconds,Time);
        R.QuarterMph=Crossing(Quarter,R.Distance,Distance,R.Speed,Speed)/MPH;
      }
    }
    // The straight lane isolates the gears from steps, wheelspin and turns.
    // End the ungoverned runs at 24 mph. Hold the published limits briefly.
    if(Range){
      const double Target=R.Index==7?51.:24.;
      if(Speed>=Target*MPH)R.CoastSeconds+=Dt;
      const bool Bounded=R.Index==0||R.Index==7;
      if(R.CoastSeconds>=(Bounded?1.5:.25)||Time>=18||Distance>340.){
        R.Phase=EPhase::Brake;
        R.BrakeAt=Distance;R.BrakeSpeed=Speed;
        Controls(V,false,true);
      }
    }else if(Strip?(R.QuarterTime>=0||Time>=31):(Speed>=(Rolling?62:76)*MPH||Distance>=239||Time>=25)){
      R.Phase=EPhase::Coast;
      R.CoastAt=Speed;
      Controls(V,false,false);
    }
  }else if(R.Phase==EPhase::Coast){
    R.CoastSeconds+=Dt;R.CoastLoss=R.CoastAt-Speed;
    R.Regen+=V.LastRegenPowerW*Dt;
    if(R.CoastSeconds>=1.15||Distance>=(Strip?470.:275.)){
      R.Phase=EPhase::Brake;
      R.BrakeSpeed=Speed;R.BrakeAt=Distance;
      Controls(V,false,true);
    }
  }else{
    Mark(R.Start60,-60*MPH,-R.Speed,-Speed,R.Distance,Distance);
    Mark(R.Start100K,-100/3.6,-R.Speed,-Speed,R.Distance,Distance);
    Mark(R.Start70,-70*MPH,-R.Speed,-Speed,R.Distance,Distance);
    if(FMath::Abs(Speed)<.05)R.End=Distance;
  }
  R.Seconds=Time;R.Distance=Distance;R.Speed=Speed;
  if(R.End>=0||Time>=45||Distance>=(Strip?715.:419.)||R.MaxOffset>3||!R.Upright){
    if(Range)RangeReport(V,R,Check);else Report(V,R,Check);
    State.Started=false;
    if(++State.Run==2*(Range?int(UE_ARRAY_COUNT(LowVehicles)):ATerraVehicle::VehicleCount)){
      if(State.Strip.IsValid())State.Strip->DestroyComponent();
      return true;
    }
  }
  return false;
}
}
