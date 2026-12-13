#pragma once
#include "TerraSimCore.h"

namespace TerraSim {
struct DriverDemand { float Throttle=0, Brake=0; };

// Modulate engine torque over the last 0.6 m/s. A grade can still push
// the car beyond the threshold, and opposite torque remains available.
inline float RoadGovernor(float speedMps,int direction,float limitMph){
    if(!(limitMph>0)||speedMps*direction<=0)return 1;
    const float margin=(limitMph*.44704f-std::abs(speedMps))/.6f;
    const float x=std::clamp(margin,0.f,1.f);
    return x*x*(3.f-2.f*x);
}

// Instant fuel cut on lift. On tip-in, available turbocharged torque is
// a moving ceiling. Integrate both that ceiling and the air-path lag
// over a constant pedal interval (EPA 2017-01-0533, Figs. 9-13).
struct EngineFilling {
    float Air=0,Ceiling=0;
    float Step(float dt,float pedal,float base=1.f){
        constexpr float a=.20f,b=.77f;
        if(!(dt>0))return 0;
        const float d=std::clamp(pedal,0.f,1.f);
        base=std::clamp(base,0.f,1.f);
        const float initial=std::max(base,Ceiling);
        const float end=std::max(base,d);
        const float u=-std::expm1(-dt/a),v=-std::expm1(-dt/b);
        Ceiling=initial+(end-initial)*v;
        const float start=std::min(Air,d);
        const float slow=std::min(0.f,initial-d)*b/(b-a);
        const float fast=start-d-slow;
        Air=std::clamp(start-fast*u-slow*v,0.f,d);
        // The average, rather than the final torque, gives the impulse
        // for this physics step. At d=0 both terms vanish immediately.
        return std::clamp(d+(fast*a*u+slow*b*v)/dt,0.f,d);
    }
};

// A stopped manual can slip the clutch on launch. After engagement,
// flooring the pedal can't jump engine speed independently of road speed.
struct LaunchClutch {
    bool Locked=false;
    float Speed(float input,float idle,float throttle,float launch){
        if(input<idle*.63f)Locked=false;
        const float freeRPM=ConverterEngineRPM(0,idle,throttle,launch);
        if(input>=freeRPM||(throttle<=.25f&&input>=idle))Locked=true;
        return std::max(input,Locked?idle:freeRPM);
    }
};

// Choose the next ratio from relative torque delivered at the wheels.
// The speed comparison blocks a shift from wheelspin while climbing.
// Partial pedal allows earlier shifts with a margin above lugging speed.
template<class GearAt,class Curve>
int ShiftRequest(int gear,int count,float shaft,float road,float idle,float redline,
                 float demand,const GearAt& ratio,const Curve& torque,bool low=false){
    const float present=ratio(gear);
    const float lug=std::max(idle*1.32f,redline*.19f);
    const float speed=std::max(shaft,road);
    const float rpm=std::max(shaft,idle);
    if(gear>0){
        const float step=ratio(gear-1)/present;
        const float after=std::max(idle,rpm*step);
        if(road<lug&&speed*step<redline*.94f)return -1;
        if(demand>.72f&&speed*step<redline*.84f&&
           torque(after)*step>torque(rpm)*1.12f)return -1;
    }
    if(gear+1==count||shaft>road*1.28f||road<idle)return 0;
    const float step=ratio(gear+1)/present;
    if(road*step<lug+150)return 0;
    // In the transfer case's low range prefer the current ratio for fine
    // control. A wheel spinning on a ledge cannot meet the road-speed test.
    if(low&&road<redline*.58f)return 0;
    if(demand<.72f){
        const float t=std::clamp((demand-.15f)/.57f,0.f,1.f);
        if(shaft>redline*(.34f+.54f*t))return 1;
    }
    if(shaft>redline*.978f)return 1;
    return shaft>redline*.77f&&torque(rpm*step)*step>torque(rpm)*1.003f?1:0;
}

struct ShiftSchedule {
    int Requested=0,Previous=0;
    float Pending=0,Hold=0,Elapsed=0,Duration=0,BeforeRPM=0;
    static float Area(float t,float ramp){
        t=std::clamp(t,0.f,1.f);
        if(t<ramp)return .5f*t*t/ramp;
        if(t<1-ramp)return t-.5f*ramp;
        return 1-ramp-.5f*(1-t)*(1-t)/ramp;
    }
    // Committed ratios resist immediate reversal. Allow another upshift
    // when accelerating rapidly, and let the transmission recover at idle.
    float Step(float dt,int& gear,int count,int request,float shaft,float road,
               float idle,float redline,bool dry){
        if(!(dt>0))return 1;
        if(road<.35f*idle&&shaft<1.4f*idle){
            *this={};gear=0;return 1;
        }
        Hold=std::max(0.f,Hold-dt);
        if(Hold>0&&request==-Previous&&road>idle*1.3f&&shaft<redline*.97f)request=0;
        if(Requested!=request){Pending=0;Requested=request;}
        Pending+=dt;
        if(request&&Elapsed>=Duration&&(Pending>=.095f||shaft>redline*.968f||road<idle)){
            Previous=request;
            gear=std::clamp(gear+request,0,count-1);
            Requested=0;Pending=0;
            Hold=std::min(1.5f,(Previous>0?9.f:6.f)/count);
            Duration=dry?.32f:.20f;
            Elapsed=0;BeforeRPM=std::max(idle,shaft);
        }
        if(Elapsed>=Duration)return 1;
        // Integrate the torque interruption over this step. A dry clutch
        // releases fully. Overlapping hydraulic clutches carry part load.
        const float ramp=dry?.14f:.4f,depth=dry?1.f:.55f;
        const float a=Area(Elapsed/Duration,ramp);
        Elapsed=std::min(Elapsed+dt,Duration);
        const float b=Area(Elapsed/Duration,ramp);
        return std::clamp(1.f-depth*(b-a)*Duration/dt,0.f,1.f);
    }
    float DisplayRPM(float target) const{
        if(Elapsed>=Duration)return target;
        const float t=Elapsed/Duration;
        return BeforeRPM+(target-BeforeRPM)*t*t*(3.f-2.f*t);
    }
};

// Forward torque from an unlocked fluid coupling. S is the measured
// turbine speed divided by pump speed. The two dimensionless curves
// approximate the Autonomie map documented in stock-road.md.
inline float TurbineTorqueRatio(float S){
    return std::clamp(2.f-1.25f*S,1.f,2.f);
}
inline float PumpCapacity(float S){
    // Square of K(stall)/K(S). Use the inverse to include a free-running
    // turbine without a singularity at S=1.
    S=std::clamp(S,0.f,1.f);
    if(S<.4f)return 1.f+.1175f*S;
    if(S<.8f)return 1.047f-.625f*(S-.4f);
    if(S<.92f)return .797f-4.15f*(S-.8f);
    return 3.7375f*(1.f-S);
}
struct FluidDrive {
    float EngineRPM=0,TurbineNm=0;
};

// Solve a quasi-steady impeller balance against the actual engine curve.
// AvailableNm already includes the driver's demand. The idle governor
// and lockup clutch can transmit the requested torque at a lower slip.
template<class F>
FluidDrive Converter(float TurbineRPM,float Idle,float Limit,float Stall,float StallNm,const F& AvailableNm){
    const float Shaft=std::max(0.f,TurbineRPM);
    const float Low=std::max(Idle,Shaft);
    if(!(Stall>Idle&&StallNm>0)||Shaft>=1.42f*Stall||Low>=Limit||AvailableNm(Low)<=0)
        return {Low,AvailableNm(Low)};
    const auto Pump=[=](float Speed){
        const float Normal=Speed/Stall;
        return StallNm*Normal*Normal*PumpCapacity(Shaft/Speed);
    };
    float A=Low,B=Limit;
    if(AvailableNm(Low)<=Pump(Low)){
        B=A;
    }else for(int I=0;I<14;++I){
        const float Speed=.5f*(A+B);
        if(Pump(Speed)>AvailableNm(Speed))B=Speed;
        else A=Speed;
    }
    const float Free=.5f*(A+B);
    // Blend to a locked clutch as turbine speed rises through the
    // full-load stall region. Lockup timing is estimated.
    const float U=std::clamp((Shaft/Stall-.92f)*2.f,0.f,1.f);
    const float Lock=U*U*(3.f-2.f*U);
    const float RPM=Free+Lock*(Low-Free);
    const float Ratio=1.f+(TurbineTorqueRatio(Shaft/RPM)-1.f)*(1.f-Lock);
    return {RPM,AvailableNm(RPM)*Ratio};
}

// An axle carrier follows the signed mean of its half-shafts. A geared center
// divides torque and weights shaft speeds by those same shares (power balance).
inline float TransmissionWheelSpeed(float frontCarrier,float rearCarrier,
    float frontShare,bool frontDriven,bool rearDriven) {
    if(!frontDriven)return rearDriven?rearCarrier:0.f;
    if(!rearDriven)return frontCarrier;
    return rearCarrier+(frontCarrier-rearCarrier)*frontShare;
}
// Existing wheel-end brakes are calibrated on the stock chassis. Tire size,
// portal gearing and conversion mass do not change rotor leverage or clamp force.
inline float StockServiceBrakeTorque(float stockMassKg,float stockRadiusM) {
    constexpr float fullPedalG=1.6f;
    return fullPedalG*9.81f*stockMassKg*stockRadiusM;
}

// Allocate the existing brake authority using the estimated loaded axle balance.
// The same brake torque remains available at low speed for hill holds and ledges.
inline constexpr float BrakeBiasStartMPS=.8f;
inline float FrontServiceBrakeShare(float speed,float demandG,float availableGripG,
    float staticFrontShare,float cgHeight,float axleSpan,int wheelCount) {
    const float standingShare=2.f/std::max(2,wheelCount);
    constexpr float fullBiasMPS=2.5f;
    const float t=std::clamp((std::abs(speed)-BrakeBiasStartMPS)/(fullBiasMPS-BrakeBiasStartMPS),0.f,1.f);
    const float deceleration=std::clamp(std::min(demandG,availableGripG),0.f,.85f);
    const float transfer=deceleration*std::max(0.f,cgHeight)/std::max(.5f,axleSpan);
    const float dynamicShare=std::clamp(staticFrontShare+std::copysign(transfer,speed),.15f,.85f);
    return standingShare+(dynamicShare-standingShare)*t*t*(3.f-2.f*t);
}

inline float AirDragPerSpeed(float speed,float coefficient,float frontalArea) {
    return .5f*1.225f*std::abs(speed)*std::max(0.f,coefficient)*std::max(0.f,frontalArea);
}
// S/Down/LT brakes, then selects reverse after a continuous 0.65s stop.
// Space is a dedicated hold: it never changes gear or applies drive torque.
inline DriverDemand DriverControls(int &direction,bool forward,bool reverse,
    float trigger,float pedal,bool stop,float speed,float dt,float &held,bool &releaseRequired) {
    DriverDemand out;
    releaseRequired=false;
    trigger=std::clamp(trigger,0.f,1.f);pedal=std::clamp(pedal,0.f,1.f);
    const float ahead=forward?1.f:trigger,back=reverse?1.f:pedal;
    if(stop||(ahead>.05f&&back>.05f)){
        out.Brake=stop?1.f:back;held=0;return out;
    }
    const float opposite=direction>0?back:ahead,drive=direction>0?ahead:back;
    if(opposite>.05f){
        out.Brake=std::max(.35f,opposite);
        if(std::abs(speed)>.22f)held=0;
        else held+=std::max(0.f,dt);
        if(held>=.65f){direction=-direction;held=0;}
        return out; // Shift frame stays braked; torque begins on the next frame.
    }
    held=0;out.Throttle=drive;
    return out;
}
}
