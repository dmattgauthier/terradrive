#pragma once
#include <algorithm>
#include <cmath>
#include <initializer_list>

// SI-only functions shared by the actual Unreal simulation and the small
// standalone regression executable. No engine or graphics dependency.
namespace TerraSim {
// An automatic's fluid coupling lets the engine rise above stationary input
// shaft speed under throttle. Stall speed is an estimate, not extra torque.
inline float ConverterEngineRPM(float shaftRPM,float idleRPM,float throttle,float stallRPM){
    const float launch=idleRPM+std::clamp(throttle,0.f,1.f)*(std::max(idleRPM,stallRPM)-idleRPM);
    return std::max(shaftRPM,launch);
}
// Implicit contact response includes the supported body's inertia. This keeps
// long render frames from alternating full bump force and airborne wheels.
// Normal and two tangential constraints act on the same body; reserve inertia
// for all three instead of independently spending the entire response budget.
inline constexpr float ContactCoupling=3.f;
inline float SuspensionForce(float compression,float velocity,float spring,float damping,float mass,float normalZ,float dt){
    const float step=std::max(0.f,dt),m=std::max(1.f,mass),response=damping+spring*step;
    return (spring*compression-response*velocity+response*9.81f*normalZ*step*ContactCoupling)/(1+response*step*ContactCoupling/m);
}
// The published travel is wheel travel about the loaded ride position, not
// an extra 30 cm of compression for every vehicle. Rubber bump stops engage
// only in the final third of bump travel. A tangent-stiffness solve keeps the
// rapidly rising stop force stable at the game's capped frame rates.
inline float SuspensionBumpTravel(float travel,float extraTravel,float stockRebound=-1.f) {
    const float bump=stockRebound<0.f ? travel*.58f : travel-stockRebound;
    return std::max(.055f,bump+std::max(0.f,extraTravel)*.45f);
}
struct SuspensionLimits { float Bump,Rebound; };
inline SuspensionLimits SuspensionRange(float stroke,float nominalBump,float extra,float kitStop) {
    // A longer damper adds 45% compression and 55% extension. Neither
    // static spring preload nor a tire clearance stop adds free travel.
    const float extension=stroke-nominalBump;
    return {std::min(kitStop,SuspensionBumpTravel(stroke,extra,extension)),
            extension+std::max(0.f,extra)*.55f};
}
inline float ProgressiveSuspensionForce(float compression,float velocity,float spring,
    float damping,float mass,float normalZ,float dt,float bumpTravel,float responseMass=0) {
    const float m=std::max(1.f,mass),load=m*9.81f,k=std::max(1.f,spring);
    const float travel=std::max(.04f,bumpTravel),preload=load/k;
    const float stopLength=travel*.32f;
    const float stop=std::max(0.f,(compression-preload-travel*.68f)/stopLength);
    const float stopForce=load*2.4f*stop*stop;
    const float tangent=k+load*4.8f*stop/stopLength;
    // A high-speed compression valve lets the wheel rise over a sharp seam
    // instead of transmitting the entire damper spike to the chassis. The
    // rebound valve and ordinary body-motion damping remain unchanged.
    const float compressionSpeed=std::max(0.f,-velocity);
    const float valve=.28f+.72f*std::min(1.f,1.25f/std::max(.001f,compressionSpeed));
    const float damper=damping*valve;
    const float step=std::max(0.f,dt),response=damper+tangent*step;
    // Static corner mass sets preload and bump progression. The force response
    // also rotates the chassis, so its inertia can be much smaller (a wide
    // monster truck's measured normal response is ~500 kg, not its 1361 kg
    // corner share). Keeping those quantities separate preserves ride height
    // without overspending the roll impulse when tire grip acts concurrently.
    const float responseM=responseMass>0?std::clamp(responseMass,1.f,m):m;
    const float normalLoad=load*normalZ;
    const float compliant=normalLoad+(k*compression+stopForce-normalLoad-response*velocity)/
        (1+response*step*ContactCoupling/responseM);
    if(step<=0)return compliant;
    // At full bump the rubber stop becomes a unilateral travel constraint.
    // A tangent spring alone weakens as its implicit denominator grows and
    // can let a long frame push the front axle through the body. Spend only
    // the impulse needed to reach the end of travel, never a velocity reset.
    const float stopConstraint=normalLoad+responseM*
        ((compression-preload-travel)/step-velocity)/step;
    return std::max(compliant,stopConstraint);
}
// Full-bump reactions share a rigid body with every wheel's brake/lateral
// force. Predict those queued impulses first, then project only the extra
// unilateral stop impulses. The normal spring solve remains unchanged.
inline constexpr int MaximumSuspensionContacts=6;
struct SuspensionBumpContact {
    float PredictedVelocity=0,TargetVelocity=0,MaximumImpulse=0,Impulse=0;
};
// Constant queued force acts across Chaos substeps. Bound every substep's
// displacement, not just its final velocity, so existing inward momentum
// cannot cross full bump halfway through a long render frame.
inline float SuspensionBumpTargetVelocity(float clearance,float velocity,float dt,int substeps) {
    const float step=std::max(.0001f,dt);const int n=std::clamp(substeps,1,12);
    float delta=-1e30f;
    for(int k=1;k<=n;++k){const float t=step*k/n,weight=step*k*(k+1)/(2.f*n*n);
        delta=std::max(delta,(-clearance-velocity*t)/weight);
    }
    return velocity+delta;
}
inline void SolveSuspensionBumpContacts(SuspensionBumpContact* contacts,
    const float inverseResponse[MaximumSuspensionContacts][MaximumSuspensionContacts],int count) {
    count=std::clamp(count,0,MaximumSuspensionContacts);
    for(int i=0;i<count;++i)contacts[i].Impulse=0;
    for(int pass=0;pass<12;++pass)for(int order=0;order<count;++order){
        const int i=(pass&1)?count-1-order:order;auto& c=contacts[i];
        const float diagonal=inverseResponse[i][i];
        if(c.MaximumImpulse<=0||diagonal<=0)continue;
        float velocity=c.PredictedVelocity;
        for(int j=0;j<count;++j)velocity+=inverseResponse[i][j]*contacts[j].Impulse;
        c.Impulse=std::clamp(c.Impulse+(c.TargetVelocity-velocity)/diagonal,0.f,c.MaximumImpulse);
    }
}
inline float ContactStiffness(float raw,float mass,float dt){
    return std::max(0.f,raw)/(1+std::max(0.f,raw)*std::max(0.f,dt)*ContactCoupling/std::max(1.f,mass));
}
inline float EffectiveContactMass(float mass,float ix,float iy,float iz,float tx,float ty,float tz){
    const float inverse=1/std::max(1.f,mass)+tx*tx/std::max(1.f,ix)+ty*ty/std::max(1.f,iy)+tz*tz/std::max(1.f,iz);
    return 1/inverse;
}
// Electronic traction control cuts drive and applies bounded wheel braking;
// it does not lock either axle or create extra contact grip.
inline float TractionControlledTorque(float requested,float omega,float speed,float radius,float inertia,float dt,float stiffness,float limit,float drag,int direction){
    const float r=std::max(.05f,radius),step=std::max(.001f,dt);
    // Compensate for numerical contact compliance: a long frame needs more
    // elastic slip to develop the same bounded fraction of available grip.
    const float elastic=.85f*limit/std::max(1.f,stiffness);
    const float target=(speed+direction*std::max({.35f,std::abs(speed)*.18f,elastic}))/r;
    const float reaction=r*std::clamp(stiffness*(target*r-speed),-limit,limit);
    const float friction=(target<0?-1.f:1.f)*drag;
    const float available=(target-omega)*inertia/step+reaction+friction;
    const float drive=direction*std::min(std::abs(requested),direction*available);
    return std::clamp(drive,-limit*r,limit*r);
}
// Wheelspin must not carry a nearly stationary vehicle into cruising gears.
// Road RPM supplies the shift demand; shaft RPM still guards an upshift.
inline int AutomaticGear(int gear,int last,float shaftRPM,float roadRPM,float redline){
    if(gear>0&&roadRPM<1500.f)return gear-1;
    if(gear<last&&roadRPM>redline*.85f&&shaftRPM>redline*.85f&&shaftRPM<roadRPM*1.35f)return gear+1;
    return gear;
}
inline bool ValidSupport(float distance, float minTravel, float maxTravel,
                         float normalDotUp) {
    return std::isfinite(distance) && distance >= minTravel &&
           distance <= maxTravel && normalDotUp > .15f;
}
struct AxleTorque { float left, right; };
inline AxleTorque SplitAxleTorque(float torque, float leftCapacity,
                                 float rightCapacity, bool locked) {
    const float sign = torque < 0 ? -1.f : 1.f;
    const float requested = std::abs(torque);
    leftCapacity = std::max(0.f, leftCapacity);
    rightCapacity = std::max(0.f, rightCapacity);
    if (!locked) {
        // An open differential delivers equal shaft torque. The lightly loaded
        // wheel limits both sides; a small allowance lets that wheel spin.
        const float each = std::min(requested * .5f,
                                   std::min(leftCapacity, rightCapacity) + 12.f);
        return {sign * each, sign * each};
    }
    const float sum = leftCapacity + rightCapacity;
    if (sum < 1.f) return {torque * .5f, torque * .5f};
    return {torque * leftCapacity / sum, torque * rightCapacity / sum};
}
inline float WheelOmega(float freeOmega, float stiffness, float longitudinalSpeed,
                        float radius, float dt, float inertia) {
    return (freeOmega + stiffness * longitudinalSpeed * radius * dt / inertia) /
           (1.f + stiffness * radius * radius * dt / inertia);
}
inline float SoilTarget(float maxSink, float load, float width, float length,
                        float slip,float churn=0) {
    const float stress = load / std::max(.025f, width * length);
    // Maximum available depth is a dig/soil-layer limit, not the ordinary
    // static deflection. A parked tire must not excavate half that layer.
    // Reaching the deepest limit requires accumulated shear work in one area.
    const float ordinary=.20f+std::min(1.5f,std::abs(slip))*.12f;
    const float disturbed=ordinary+(1-ordinary)*std::clamp(churn,0.f,1.f);
    return maxSink * std::clamp(std::pow(stress / 150000.f, .68f), 0.f, 1.f) *
           disturbed;
}
inline float SoilChurnDose(float previous,float slip,float speed,float dt,float coverage) {
    const float excess=std::clamp(std::abs(slip)-.35f,0.f,1.65f);
    // Sustained stationary spin can dig a hole. A passing rolling footprint
    // has little exposure and must not instantly behave like fully fluid mud.
    const float working=.25f+.75f/(1+std::abs(speed)*.8f);
    return std::clamp(previous+std::max(0.f,dt)*std::clamp(coverage,0.f,1.f)*excess*.055f*working,0.f,1.f);
}
struct SoilContactPatch { float Length,Depth; };
inline SoilContactPatch SoftSoilFootprint(float pressurePatch,float load,float width,float radius,
                                        float maxSink,float slip,float churn,float oldDepth=0) {
    const float base=std::max(.025f,pressurePatch),r=std::max(.05f,radius);
    if(maxSink<=0||load<=0)return {base,0};
    float depth=SoilTarget(maxSink,load,width,base,slip,churn),length=base;
    // A tire sinking into soil contacts a finite rolling arc, not just its
    // short hard-road pressure patch. Solve area and pressure/sink together;
    // otherwise a 10 cm centre stamp digs a wall below the front support
    // witness and traps a fully loaded vehicle in its own parked footprint.
    for(int i=0;i<8;++i){
        const float d=std::clamp(std::max(depth,oldDepth),0.f,r);
        length=std::max(base,2.f*std::sqrt(std::max(0.f,2*r*d-d*d)));
        depth=(depth+SoilTarget(maxSink,load,width,length,slip,churn))*.5f;
    }
    const float d=std::clamp(std::max(depth,oldDepth),0.f,r);
    length=std::max(base,2.f*std::sqrt(std::max(0.f,2*r*d-d*d)));
    return {length,SoilTarget(maxSink,load,width,length,slip,churn)};
}
inline float SoilResponse(float dt,float speed,float patchLength,float slip,float packing) {
    // Respond within a passing footprint, rather than requiring seconds of
    // stationary wheelspin. The time integration stays stable at varied FPS.
    const float rate=(10.f+std::abs(speed)/std::max(.1f,patchLength)*3.f+
                      std::min(2.f,std::abs(slip))*8.f)*(1.f-packing*.55f);
    return 1.f-std::exp(-std::max(0.f,dt)*rate);
}
inline float SoilCutDepth(float currentHeight,float targetDepth,float coverage,float response) {
    // Exponential convergence is bounded by the target. An absolute 5 cm
    // per-stamp cap made short patches depend on frame rate and grid phase.
    return std::max(0.f,(currentHeight+targetDepth*std::clamp(coverage,0.f,1.f))*std::clamp(response,0.f,1.f));
}
inline float FilteredSoilLoad(float previous,float supportedLoad,float dt) {
    // Soil responds to a supported load over a finite footprint passage,
    // rather than chasing a single rolling-envelope witness/load spike.
    const float response=1.f-std::exp(-std::max(0.f,dt)/.10f);
    return std::max(0.f,previous+(std::max(0.f,supportedLoad)-previous)*response);
}
// A tire leaves a loaded flat-ish floor and rounded collapsing walls. The
// former rectangular target put nearly vertical sides onto a 6.25 cm grid.
// A quintic falloff has zero first/second derivatives at both joins, so the
// physical normals stay continuous as a wheel crosses successive grid cells.
inline float SmoothSoilEdge(float t) {
    t=std::clamp(t,0.f,1.f);
    return std::clamp(t*t*t*(t*(t*6.f-15.f)+10.f),0.f,1.f);
}
inline float GrooveOuterHalfWidth(float halfWidth,float depth) {
    return std::max(.09f,halfWidth)+std::clamp(.035f+std::max(0.f,depth)*.65f,.055f,.18f);
}
inline float GrooveCrossSection(float lateral,float halfWidth,float depth) {
    const float core=std::max(.09f,halfWidth)*.64f;
    const float outer=GrooveOuterHalfWidth(halfWidth,depth);
    return 1.f-SmoothSoilEdge((std::abs(lateral)-core)/(outer-core));
}
struct SoilBank {
    float fraction,width,height;
};
inline SoilBank SoilBankShape(int surface,float tireWidth,float depth,float loose,float slip) {
    const float churn=std::clamp(std::abs(slip),0.f,1.5f)/1.5f;
    // Snow loses pore space under load; sand and wet soil displace more of
    // their volume sideways. Low broad banks cannot repeatedly turn into the
    // tire-high volcanoes made by re-cutting the old rolling front pile.
    if(surface==6)return {.22f,.17f+depth*.35f,std::min(.10f,depth*(.40f+churn*.08f))};
    if(surface==5)return {.74f,std::max(.17f,tireWidth*.70f)+depth*.30f,std::min(.13f,depth*.62f)};
    if(surface==0)return {.08f+std::clamp(loose,0.f,1.f)*.66f,.14f+depth*.40f,std::min(.11f,depth*.58f)};
    return {.80f,std::max(.16f,tireWidth*.58f)+depth*.30f,std::min(.09f,depth*.64f)};
}
inline SoilBank BlendedSoilBank(const float *coverage,float tireWidth,float depth,float loose,float slip) {
    SoilBank result{0,0,0};float sum=0;
    // Excavation already reflects the local layer thickness. Mix the loose
    // material's repose/compaction properties across natural fringes as well,
    // instead of switching the entire berm when the tire centre changes ID.
    for(int surface:{0,2,3,5,6}){
        const float w=std::max(0.f,coverage[surface]);
        if(w<=0)continue;
        const auto bank=SoilBankShape(surface,tireWidth,depth,loose,slip);
        result.fraction+=w*bank.fraction;result.width+=w*bank.width;result.height+=w*bank.height;sum+=w;
    }
    if(sum>0){result.fraction/=sum;result.width/=sum;result.height/=sum;}
    return result;
}
inline float SoilBankProfile(float lateral,float inner,float width) {
    const float t=(std::abs(lateral)-inner)/std::max(.05f,width);
    if(t<=.000001f||t>=.999999f)return 0;
    // Unit peak, compact support and C2 joins at undisturbed ground.
    const float a=t*(1-t);
    return 64.f*a*a*a;
}
inline float FrictionScale(float longitudinal, float lateral, float mu,
                           float load) {
    const float force = std::hypot(longitudinal, lateral);
    return force > 0 ? std::min(1.f, mu * std::max(0.f, load) / force) : 1.f;
}
inline int RequestedDirection(int direction, bool forward, bool reverse,
                             float speed, float dt, float &held) {
    const bool opposite = (direction > 0 && reverse) || (direction < 0 && forward);
    if (!opposite || std::abs(speed) >= .22f) held = 0;
    else if ((held += dt) > .45f) { held = 0; return -direction; }
    return direction;
}
}
