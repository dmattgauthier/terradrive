#pragma once
#include <algorithm>
#include <cmath>

namespace TerraSim {
// EPA target coefficients for speed in mph and total load in pounds-force.
// The C term is treated as effective aerodynamic drag. A+Bv acts through
// each loaded tire. Their physical components cannot be identified uniquely
// from the total coastdown alone. See docs/stock-road.md.
struct RoadLoad {
    float A=0,B=0,C=0;
    static constexpr float LbfN=4.448221615f, MphMPS=.44704f;
    bool Calibrated() const {return A>0&&C>0;}
    float DragPerSpeed(float speedMPS,float fallback) const {
        return Calibrated()?LbfN*C*std::abs(speedMPS)/(MphMPS*MphMPS):fallback;
    }
    float Rolling(float speedMPS,float stockKg,float pavement,float surface) const {
        if(!Calibrated()||pavement<=0)return surface;
        // Extrapolating a negative B must never make a wheel self-propel.
        const float mph=std::min(80.f,std::abs(speedMPS)/MphMPS);
        const float rr=std::max(0.f,LbfN*(A+B*mph))/(9.81f*std::max(100.f,stockKg));
        // Surface already includes its original blended tarmac share.
        return std::max(0.f,surface+std::clamp(pavement,0.f,1.f)*(rr-.013f));
    }
};


// Pure side force before sharing the friction ellipse with longitudinal
// slip. The Fiala brush polynomial is expanded about zero for small slip.
inline float RoadBrush(float tangent,float stiffness,float peak){
    if(!(peak>0&&stiffness>0))return 0;
    const float u=std::clamp(stiffness*std::abs(tangent)/(3.f*peak),0.f,1.f);
    return -std::copysign(peak*u*(3.f-u*(3.f-u)),tangent);
}

inline float SideRelaxation(float speed,float loadRatio){
    // Sensors 22 (2022), 6380, Eq. 6. Map load to a reference passenger
    // casing and confine the estimate to the measured operating region.
    const float f=std::clamp(4000.f*loadRatio,2000.f,6000.f);
    const float v=std::clamp(std::abs(speed),30.f/3.6f,70.f/3.6f);
    return std::clamp(-.14f+.021f*v+f*(.00019f-.000000016f*f),.30f,.92f);
}

// State is signed tan(alpha) in the tire's local rolling frame. A reversing
// tire has the same side velocity convention. Reset it when unloaded.
// Dampen the increment where the local slope times the integration step
// could swing a free contact through zero. A constant input still reaches
// the same steady-state brush curve at every integration step.
inline float SideResponse(float& state,float side,float forward,float dt,float load,float share,
                          float normalizedStiffness,float peak){
    if(!(load>0&&peak>0&&share>0&&normalizedStiffness>0)){
        state=0;
        return 0;
    }
    const float v=std::max(2.f,std::abs(forward)),h=std::clamp(dt,0.f,.10f);
    const float ratio=load/(share*9.81f);
    const float stiffness=load*normalizedStiffness*
        std::clamp(1.f+.27f*(1.f-ratio),.65f,1.24f);
    const float relax=1.f-std::exp(-v*h/SideRelaxation(v,ratio));
    const float response=relax/(1.f+relax*h*stiffness/(share*v));
    const float target=std::clamp(side/v,-1.f,1.f);
    state+=response*(target-state);
    return RoadBrush(state,stiffness,peak);
}

// A belt governor seeking a part-load economy speed or the rated-power
// peak at wide-open throttle. Log ratio motion bounds pulley slew across
// the full spread. The input shaft comes from the driven carrier, including
// wheel slip. No chassis speed controller or forced engine RPM.
inline float ContinuousRatio(float previous,float dt,float outputRPM,float throttle,
                             float powerRPM,float low,float high) {
    if(!(low>0&&high>=low))return 1.f;
    const float demand=std::clamp(throttle,0.f,1.f);
    const float targetRPM=1450.f+(std::max(1450.f,powerRPM)-1450.f)*demand*demand;
    const float target=std::clamp(targetRPM/std::max(1.f,outputRPM),low,high);
    const float ratio=previous>0?std::clamp(previous,low,high):target;
    const float slew=std::exp(std::clamp(dt,0.f,.2f)*(target>ratio?1.65f:1.10f));
    return std::clamp(target,ratio/slew,ratio*slew);
}
}
