#pragma once
#include <algorithm>
#include <cmath>

namespace TerraSim {
// Preserve the proving-ground recovery boundary independently of optional maps.
inline bool OutsideProvingGround(float x,float y,float z) {
    return z < -3000.f || x*x+y*y > 56000.f*56000.f;
}
inline float SupportedBrakeMass(float mass,float load,float totalLoad) {
    if(load<=0||totalLoad<=0)return 0;
    return std::max(0.f,mass)*std::clamp(load/totalLoad,0.f,1.f);
}
inline float FootprintCoverage(float distance,float halfExtent,float halfCell) {
    return std::max(0.f,std::min(distance+halfCell,halfExtent)-
                           std::max(distance-halfCell,-halfExtent))/(2*halfCell);
}
inline float FootprintLength(float load, float psi, float width, float radius, bool tracks) {
    if (tracks) return 1.35f;
    return std::clamp(load / (std::max(8.f,psi)*6894.76f*std::max(.12f,width)),
                      .10f, std::min(.65f,radius*1.4f));
}
// Pressure helps a compliant carcass key into loose ground. Excessive airing
// down trades that benefit for lost road stability; it never creates free grip.
inline float PressureGrip(float psi, float stockPsi, bool loose, bool tracks) {
    if (tracks) return 1.f;
    const float ratio=std::clamp(psi/std::max(20.f,stockPsi),.25f,2.5f);
    return loose ? std::clamp(1.f+(1.f-ratio)*.28f,.78f,1.18f)
                 : std::clamp(1.f-std::abs(1.f-ratio)*.12f,.82f,1.f);
}
inline float TerrainGrip(float mu,float load,float staticLoad,float psi,float stockPsi,
                         bool loose,bool tracks,float packing,float slip,float water,float speed) {
    // Mild load sensitivity rewards distributing weight over four tires.
    const float sensitivity=std::clamp(std::pow(std::max(.1f,load/std::max(1.f,staticLoad)),-.07f),.86f,1.12f);
    const float churn=loose ? 1.f-std::clamp(std::abs(slip)-.3f,0.f,1.5f)*.13f*(1.f-packing*.65f) : 1.f;
    const float film=1.f-std::clamp(water*.55f,0.f,.40f)*std::clamp((std::abs(speed)-4.f)/12.f,0.f,1.f);
    return std::max(.06f,mu*PressureGrip(psi,stockPsi,loose,tracks)*sensitivity*churn*film);
}
// The same terrain weights that blend grip and rolling resistance also
// blend the tire response. A surface label can still change for the HUD.
inline float LongitudinalContactScale(float pavementCoverage) {
    return 5.f+5.f*std::clamp(pavementCoverage,0.f,1.f);
}
inline float TrackGripScale(float snowCoverage) {
    return .84f+(1.50f-.84f)*std::clamp(snowCoverage,0.f,1.f);
}
inline float RutResistance(float depth,float radius,float softness,float packing,bool tracks) {
    const float penetration=std::clamp(depth/std::max(.1f,radius),0.f,1.f);
    return penetration*softness*(1.f-packing*.45f)*(tracks?.075f:.23f);
}
inline float RevLimitedTorque(float requested,float previousOmega,float inertia,float dt,
                              float maxOmega,float reactionAtLimit,float dragTorque) {
    if(requested==0)return 0;
    const float direction=requested<0?-1.f:1.f;
    const float allowance=direction*((direction*maxOmega-previousOmega)*inertia/dt+
                                      reactionAtLimit+dragTorque);
    return direction*std::min(std::abs(requested),std::max(0.f,allowance));
}
inline float LimitedWheelOmega(float freeOmega,float stiffness,float speed,float radius,
                              float dt,float inertia,float forceLimit) {
    stiffness=std::max(0.f,stiffness);forceLimit=std::max(0.f,forceLimit);
    const float implicit=(freeOmega+stiffness*speed*radius*dt/inertia)/
                         (1.f+stiffness*radius*radius*dt/inertia);
    const float force=stiffness*(implicit*radius-speed);
    if (std::abs(force)<=forceLimit) return implicit;
    return freeOmega-std::copysign(forceLimit*radius*dt/inertia,force);
}
inline float LimitedAxleOmega(float freeOmega,float c0,float c1,float v0,float v1,
                             float limit0,float limit1,float radius,float dt,float inertia) {
    const float reach=(limit0+limit1)*radius*dt/inertia;
    float lo=freeOmega-reach,hi=freeOmega+reach;
    for(int i=0;i<24;++i){
        const float omega=(lo+hi)*.5f;
        const float f0=std::clamp(c0*(omega*radius-v0),-limit0,limit0);
        const float f1=std::clamp(c1*(omega*radius-v1),-limit1,limit1);
        if(omega+(f0+f1)*radius*dt/inertia>freeOmega)hi=omega;else lo=omega;
    }
    return (lo+hi)*.5f;
}
// Solve brake holding torque together with the tire reaction. Clamping the
// free wheel to zero before the tire solve lets road contact spin it back up.
// At zero angular speed the brake supplies any torque inside its holding band.
inline float BrakedWheelOmega(float freeOmega,float stiffness,float speed,float radius,
                              float dt,float inertia,float forceLimit,float brakeTorque) {
    const float impulse=std::max(0.f,brakeTorque)*dt/inertia;
    const float reactionAtRest=std::clamp(-stiffness*speed,-forceLimit,forceLimit)*radius*dt/inertia;
    const float tendency=freeOmega-reactionAtRest;
    if(std::abs(tendency)<=impulse)return 0;
    return LimitedWheelOmega(freeOmega-std::copysign(impulse,tendency),stiffness,speed,radius,dt,inertia,forceLimit);
}
inline float BrakedAxleOmega(float freeOmega,float c0,float c1,float v0,float v1,
                             float limit0,float limit1,float radius,float dt,float inertia,float brakeTorque) {
    const float impulse=std::max(0.f,brakeTorque)*dt/inertia;
    const float reactionAtRest=(std::clamp(-c0*v0,-limit0,limit0)+std::clamp(-c1*v1,-limit1,limit1))*radius*dt/inertia;
    const float tendency=freeOmega-reactionAtRest;
    if(std::abs(tendency)<=impulse)return 0;
    return LimitedAxleOmega(freeOmega-std::copysign(impulse,tendency),c0,c1,v0,v1,limit0,limit1,radius,dt,inertia);
}

struct TireForces { float Longitudinal=0,Lateral=0; };
// The rolling line is the intersection of the wheel and contact planes.
// In wheel coordinates, axle x normal = (normalUp, 0, -normalForward).
// Projecting the forward vector onto the ground instead gives it an axial
// component whenever a tire is climbing and banked at the same time.
struct RollingTangent { double Forward, Up; };
inline RollingTangent TireRollingTangent(double normalForward,double normalUp) {
    const double length=std::sqrt(normalForward*normalForward+normalUp*normalUp);
    return length>1.e-8 ? RollingTangent{normalUp/length,-normalForward/length}
                        : RollingTangent{1.,0.};
}
inline float AckermannAngle(float axleAngle,float otherAxleAngle,float lateralOffset,float wheelbase) {
    const float signedSpan=std::copysign(std::max(.5f,std::abs(wheelbase)),wheelbase);
    const float curvature=(std::tan(axleAngle)-std::tan(otherAxleAngle))/signedSpan;
    return std::atan(std::tan(axleAngle)/std::max(.35f,1-lateralOffset*curvature));
}
// Spend the friction ellipse on the two slips together. Reserving the entire
// lateral demand first leaves exactly zero longitudinal reaction at full
// lock: even a free rolling wheel is then held still by its rolling drag.
// As longitudinal slip grows it must take a share of the same bounded grip.
inline TireForces CombinedTireForces(float rawLongitudinal,float lateral,
                                    float longitudinalLimit,float lateralLimit) {
    if(longitudinalLimit<=0||lateralLimit<=0)return {};
    const float x=rawLongitudinal/longitudinalLimit,y=lateral/lateralLimit;
    const float scale=std::max(1.f,std::sqrt(x*x+y*y));
    return {rawLongitudinal/scale,lateral/scale};
}
inline float CombinedLongitudinal(float omega,float c,float speed,float radius,
                                 float limit,float lateralFraction) {
    return CombinedTireForces(std::max(0.f,c)*(omega*radius-speed),lateralFraction,limit,1.f).Longitudinal;
}
// Limit the commanded brake torque to what the implicit solve can absorb before
// the tire slows past a rolling slip target. The other drag torques still apply.
inline float AntiLockServiceTorque(float requested,float passiveDrag,float freeOmega,
    float stiffness,float roadVelocity,float radius,float dt,float inertia,
    float forceLimit,float lateralFraction,float pavementCoverage) {
    const float speed=std::abs(roadVelocity);
    if(speed<=2.5f||requested<=0||forceLimit<=0)return requested;
    const float direction=std::copysign(1.f,roadVelocity);
    const float r=std::max(.05f,radius),step=std::max(.001f,dt);
    const float slipFraction=.24f-.11f*std::clamp(pavementCoverage,0.f,1.f);
    // At a long frame the coupled chassis response softens contact stiffness.
    // Allow enough elastic slip to reach useful brake force at that frame rate.
    const float elasticSlip=.85f*forceLimit/std::max(1.f,stiffness);
    const float slipSpeed=std::min(speed*.5f,std::max(speed*slipFraction,elasticSlip));
    const float target=(roadVelocity-direction*slipSpeed)/r;
    const float reaction=CombinedLongitudinal(target,stiffness,roadVelocity,r,forceLimit,lateralFraction);
    // Solve the wheel angular impulse balance at the rolling target for service torque.
    const float available=direction*((freeOmega-target)*inertia/step-reaction*r)-passiveDrag;
    const float limited=std::clamp(available,0.f,requested);
    const float t=std::clamp((speed-2.5f)/2.5f,0.f,1.f);
    return requested+(limited-requested)*t*t*(3.f-2.f*t);
}

// Monotone implicit wheel/contact solve, including genuine brake holding.
// The bracket is the maximum available tire impulse, so it also handles an
// unloaded tire, wheelspin, reverse and a fully locked service brake.
inline float CombinedWheelOmega(float freeOmega,float c,float speed,float radius,
    float dt,float inertia,float limit,float lateralFraction,float brakeTorque) {
    const float impulse=std::max(0.f,brakeTorque)*dt/inertia;
    const float tendency=freeOmega-CombinedLongitudinal(0,c,speed,radius,limit,lateralFraction)*radius*dt/inertia;
    if(std::abs(tendency)<=impulse)return 0;
    const float free=freeOmega-std::copysign(impulse,tendency),reach=std::max(0.f,limit)*radius*dt/inertia;
    float lo=free-reach,hi=free+reach;
    for(int i=0;i<24;++i){const float omega=(lo+hi)*.5f;
        if(omega+CombinedLongitudinal(omega,c,speed,radius,limit,lateralFraction)*radius*dt/inertia>free)hi=omega;else lo=omega;}
    return (lo+hi)*.5f;
}
inline float CombinedAxleOmega(float freeOmega,float c0,float c1,float v0,float v1,
    float limit0,float limit1,float lateral0,float lateral1,float radius,float dt,float inertia,float brakeTorque) {
    const auto reaction=[&](float omega){return CombinedLongitudinal(omega,c0,v0,radius,limit0,lateral0)+CombinedLongitudinal(omega,c1,v1,radius,limit1,lateral1);};
    const float impulse=std::max(0.f,brakeTorque)*dt/inertia,tendency=freeOmega-reaction(0)*radius*dt/inertia;
    if(std::abs(tendency)<=impulse)return 0;
    const float free=freeOmega-std::copysign(impulse,tendency),reach=(std::max(0.f,limit0)+std::max(0.f,limit1))*radius*dt/inertia;
    float lo=free-reach,hi=free+reach;
    for(int i=0;i<24;++i){const float omega=(lo+hi)*.5f;
        if(omega+reaction(omega)*radius*dt/inertia>free)hi=omega;else lo=omega;}
    return (lo+hi)*.5f;
}

// An open differential sends equal torque to the half shafts. A brake on the
// input shaft can arrest their mean, but cannot arrest their difference.
// All torques here are already referred to the wheels.
struct PinionContact {
    float FreeOmega, Stiffness, Speed, Limit, LateralFraction, PassiveDrag;
};
struct PinionSolution {
    float OmegaA, OmegaB;
    float CommonBrakeNm;  // signed torque subtracted at EACH wheel
};
inline PinionSolution OpenPinionBrake(const PinionContact& a,const PinionContact& b,
                                      float radius,float dt,float inertia,float axleBrakeNm) {
    const float capacity=.5f*std::max(0.f,axleBrakeNm);
    auto rolling=[&](const PinionContact& wheel,float torque) {
        return CombinedWheelOmega(wheel.FreeOmega-torque*dt/inertia,wheel.Stiffness,
            wheel.Speed,radius,dt,inertia,wheel.Limit,wheel.LateralFraction,wheel.PassiveDrag);
    };
    if(capacity==0)return {rolling(a,0),rolling(b,0),0};

    // First try a stationary carrier, reflecting B's speed and contact force
    // into the differential coordinate. The brake does no work in this mode.
    const float relative=CombinedAxleOmega(.5f*(a.FreeOmega-b.FreeOmega),
        a.Stiffness,b.Stiffness,a.Speed,-b.Speed,a.Limit,b.Limit,
        a.LateralFraction,b.LateralFraction,radius,dt,2*inertia,a.PassiveDrag+b.PassiveDrag);
    auto needed=[&](const PinionContact& wheel,float omega) {
        return (wheel.FreeOmega-omega)*(inertia/dt)-radius*CombinedLongitudinal(omega,
            wheel.Stiffness,wheel.Speed,radius,wheel.Limit,wheel.LateralFraction);
    };
    const float ta=needed(a,relative),tb=needed(b,-relative);
    float common;
    if(relative==0) {
        // Both tires can stick. Each passive resistance may take either sign.
        // Select the torque nearest zero in their shared interval.
        const float lo=std::max(ta-a.PassiveDrag,tb-b.PassiveDrag);
        const float hi=std::min(ta+a.PassiveDrag,tb+b.PassiveDrag);
        common=lo>0?lo:std::min(0.f,hi);
    }else{
        common=.5f*(ta+tb-std::copysign(a.PassiveDrag,relative)
                         -std::copysign(b.PassiveDrag,-relative));
    }
    if(std::abs(common)<=capacity)return {relative,-relative,common};
    // Outside the hold interval, monotonicity fixes the carrier sign. Both
    // halves see the same saturated torque even if one wheel is in the air.
    const float applied=std::copysign(capacity,common);
    return {rolling(a,applied),rolling(b,applied),applied};
}

// Resolve a static longitudinal demand (N) for an open pinion-braked pair.
// Keep each contact in its own traction interval and each wheel within its
// passive resistance of a shared brake force. No contact on B and zero drag
// there means A can only use its own rolling resistance.
struct PinionHold {float A,B;};
inline PinionHold PinionStaticHold(float a,float b,float limitA,float limitB,
                                    float passiveA,float passiveB,float service) {
    const float bound=std::min(service,std::min(limitA+passiveA,limitB+passiveB));
    a=std::clamp(a,-limitA,limitA);
    b=std::clamp(b,-limitB,limitB);
    const float lo=std::max(a-passiveA,b-passiveB);
    const float hi=std::min(a+passiveA,b+passiveB);
    // If the intervals overlap, the midpoint matches both demands. If they
    // are disjoint, it splits the unavoidable error equally between the hubs.
    const float shared=std::clamp((lo+hi)*.5f,-bound,bound);
    return {std::clamp(a,shared-passiveA,shared+passiveA),
            std::clamp(b,shared-passiveB,shared+passiveB)};
}
}
