#include "TerraVehicle.h"
#include "TerraFord.h"
#include "TerraWorld.h"
#include "Components/BoxComponent.h"

// Preserve the tuned wading allowance, including a fitted snorkel. Measure
// head at a chassis-fixed point, not the depth beneath a truck on a bridge.
float ATerraVehicle::WaterAtIntake() const{
  const FVector Intake=GetActorTransform().TransformPosition(
      FVector(.32*Wheelbase*100,0,(Tuning.WaterDepth-CG)*100));
  const float Stage=Terrain->StandingLevel(Intake.X,Intake.Y);
  if(Stage<=0||Stage<=Terrain->Height(Intake.X,Intake.Y))return 0;
  return FMath::Max(0.f,Tuning.WaterDepth+float(Stage-Intake.Z)*.01f);
}

void ATerraVehicle::SimulateFording(float Dt){
  Ford={};
  if(Dt<=0)return;
  const FTransform BodyPose=GetActorTransform();
  const FVector OriginCM=BodyPose.GetLocation();
  // No water in the rest of the park. Keep the broad phase wider than
  // either mesh including the longest tandem and a fully extended wheel.
  if(!((OriginCM.X>6000&&OriginCM.X<23700&&OriginCM.Y>-4700&&OriginCM.Y<9300)||
       (OriginCM.X>-19400&&OriginCM.X< -3700&&OriginCM.Y>-10500&&OriginCM.Y<950))){
    CabinWater=TerraFord::Vent(CabinWater,0,1,Dt);
    return;
  }
  const FVector UpAxis=GetActorUpVector();
  const FVector North=FVector::UpVector;
  const FVector Ahead=GetActorForwardVector().GetSafeNormal2D(1.e-6,FVector::ForwardVector);
  const int Count=WheelCount();

  // Each resistance opposes the velocity at its own line of action.
  // Include angular velocity in this point speed to damp yaw and pitch.
  auto Apply=[&](const FVector& Where,const FVector& Tangent,const FVector& LocalSpeed,
                 const TerraFord::Shape& Wet,double Share,double FrontCd,double SideCd,bool Tire){
    const FVector Across=North^Tangent;
    const auto Drag=[&](const FVector& Axis,double Area,double Cd){
      return Axis*TerraFord::WaterDrag(Axis|LocalSpeed,Area,Cd,Share,Dt);
    };
    const FVector DragN=Drag(Tangent,Wet.Front,FrontCd)+Drag(Across,Wet.Side,SideCd)+
      Drag(North,Wet.Vertical,.81);
    const double BuoyantN=Wet.UpliftN();
    Chassis->AddForceAtLocation((DragN+North*BuoyantN)*100,Where);
    Ford.DragW-=DragN|LocalSpeed;
    Ford.UpliftN+=BuoyantN;
    if(Tire)Ford.WheelUpliftN+=BuoyantN;
    else Ford.BodyUpliftN+=BuoyantN;
  };
  const double SpinMass=(Tracks?24.+Tuning.RotatingMass:WheelInertia())/(Radius*Radius);
  for(int I=0;I<Count;++I){
    const auto& Wheel=WheelState[I];
    const FQuat SteerPose(UpAxis,Wheel.Angle);
    const FVector Across=SteerPose.RotateVector(GetActorRightVector());
    const FVector Tangent=(Across^North).GetSafeNormal2D(1.e-6,Ahead);
    const double Section=Tracks?.48:TireSectionWidth(I);
    const double Projection=FMath::Max(.02,FMath::Sqrt(FMath::Max(0.,1.-Across.Z*Across.Z)));
    const FVector Radial=(North-Across*Across.Z).GetSafeNormal();
    // Three strips resolve a bank or a tipped vehicle across the tread.
    double Depth=0,EffectiveDepth=0,SpinArea=0;
    FVector Waterline=FVector::ZeroVector;
    int Slices=0;
    for(int J=-1;J<=1;++J){
      const FVector P=Wheel.Center+Across*(Section*100*J/3);
      const double Level=Terrain->StandingLevel(P.X,P.Y);
      if(Level<=0)continue;
      const double Bed=Terrain->Height(P.X,P.Y);
      const double Bottom=FMath::Max(-double(Radius),(Bed-P.Z)*.01/Projection);
      const double Top=FMath::Min(double(Radius),(Level-P.Z)*.01/Projection);
      if(Top<=Bottom)continue;
      auto Shape=TerraFord::Wheel(Radius,TireBeadM,Section/3,Bottom,Top,Tracks);
      Shape.Side/=3;
      SpinArea+=Shape.Front;
      const FVector Point=P+Radial*((Top+Bottom)*50);
      const FVector LocalSpeed=Chassis->GetPhysicsLinearVelocityAtPoint(Point)*.01;
      const double Shadow=(LocalSpeed|Tangent)>=0?(I<2?1.:.68):(I>=Count-2?1.:.68);
      Apply(Point,Tangent,LocalSpeed,Shape,.5*Mass*AxleLoadFraction(I/2)/3,.88*Shadow,1.13,true);
      Waterline+=FVector(P.X,P.Y,Level);
      Depth=FMath::Max(Depth,(Level-Bed)*.01);
      EffectiveDepth+=(Top-Bottom)*Projection/3;
      ++Slices;
    }
    if(!Slices)continue;
    ++Ford.WetWheels;
    Ford.ImmersionM=FMath::Max(Ford.ImmersionM,float(EffectiveDepth));
    const double Peripheral=FMath::Abs(Wheel.Omega*Radius);
    Ford.SpinNm[I]=-Radius*TerraFord::WaterDrag(Peripheral,SpinArea,Tracks?.17:.074,SpinMass,Dt);
    Ford.DragW+=Ford.SpinNm[I]*FMath::Abs(Wheel.Omega);

    FTerraDisturbance Pulse;
    Pulse.Position=Waterline/double(Slices);
    Pulse.Velocity=Chassis->GetPhysicsLinearVelocityAtPoint(Pulse.Position)*.01;
    Pulse.HalfWidth=Section*.5;
    Pulse.WaveSpeed=FMath::Clamp(FMath::Sqrt(TerraFord::Gravity*Depth),.36,2.60);
    const double SpeedAtHub=Pulse.Velocity.Size2D();
    const double Agitation=SpeedAtHub+.48*FMath::Abs(Peripheral-SpeedAtHub)+FMath::Abs(Pulse.Velocity.Z);
    Pulse.Strength=FMath::Clamp(Agitation*.1667,0.,1.)*FMath::Clamp(EffectiveDepth/.129,0.,1.);
    Terrain->EnterWater(I,Pulse);
  }

  // A partially sealed floor begins to displace water above the tires.
  // Sample fore, centre, aft and both sides separately. No imaginary
  // sealed passenger compartment around the open tube chassis.
  if(VehicleIndex==10)return;
  constexpr int Along=6,AcrossCount=3;
  const double Length=Number(TEXT("bodyLength"),Number(TEXT("length"),4.8f));
  const double FrontM=Number(TEXT("bodyFrontEndM"),Length*.46f)*.95;
  const double BackM=Number(TEXT("bodyRearEndM"),Length*.46f)*.95;
  const double WidthM=Number(TEXT("bodyWidthM"),Number(TEXT("width"),1.8f))*.86;
  const double DX=(FrontM+BackM)/Along,DY=WidthM/AcrossCount;
  const double Floor=Number(TEXT("clearance"),.24f)-CG;
  const double Profile=FMath::Min(.82,.45*Number(TEXT("height"),1.8f));
  const double Dz=FMath::Max(.045,FMath::Abs(UpAxis.Z));
  double Flood=0;
  for(int I=0;I<Along;++I)for(int J=0;J<AcrossCount;++J){
    const double X=DX*(I+.5)-BackM,Y=DY*(J-1);
    const bool End=I==0||I==Along-1;
    const double Base=Floor+(End?.153:.056);
    const FVector Foot=BodyPose.TransformPosition(FVector(X,Y,Base+Profile*.5)*100);
    const double Level=Terrain->StandingLevel(Foot.X,Foot.Y);
    if(Level<=0)continue;
    const double Bed=Terrain->Height(Foot.X,Foot.Y);
    const double Low=FMath::Max(-Profile*.5,(Bed-Foot.Z)*.01/Dz);
    const double High=FMath::Min(Profile*.5,(Level-Foot.Z)*.01/Dz);
    const double Depth=High-Low;
    if(Depth<=0)continue;
    const FVector Point=Foot+UpAxis*((Low+High)*(UpAxis.Z>=0?50.:-50.));
    // Wheel wells and an open engine bay do not trap a cabin's worth
    // of air. A battery enclosure retains its own displacement.
    const bool Arch=J!=1&&(I==1||I==Along-2||(Count==6&&I==2));
    const double Retained=IsElectric()?.34:.14;
    const double Occupied=End?.28:Arch?.39:.87;
    const double Sealed=Occupied*(1.-(1.-Retained)*CabinWater);
    const double Obstruction=End?.62:Arch?.58:.92;
    auto Shape=TerraFord::Shell(DX,DY,Depth,Sealed,Obstruction);
    Shape.Front/=Along;
    Shape.Side/=AcrossCount;
    if(!End)Flood=FMath::Max(Flood,Depth/.32);
    const FVector LocalSpeed=Chassis->GetPhysicsLinearVelocityAtPoint(Point)*.01;
    const double Cd=TerraFord::BodyCd(Depth,LocalSpeed.Size2D());
    Apply(Point,Ahead,LocalSpeed,Shape,Mass/(Along*AcrossCount),Cd*.84,Cd,false);
  }
  CabinWater=TerraFord::Vent(CabinWater,Flood,UpAxis.Z,Dt);
}
