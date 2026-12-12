#pragma once
#include <algorithm>
#include <cmath>

namespace TerraSim {
// Single-line recovery in SI units. Keep the upgrade ratio dimensionless.
constexpr float RecoveryRatedPull=44482.22f;

inline float RecoverySpeed(float PullN,float Upgrade){
    // First-layer line speeds (ft/min), from the ZEON 10-S 89611 chart.
    constexpr float Speed[]={33.7f,14.9f,11.2f,8.5f,6.5f,4.8f};
    const float Stage=std::clamp(PullN/(RecoveryRatedPull*Upgrade),0.f,1.f)*5.f;
    const int Lower=std::min(4,int(Stage));
    const float Feet=Speed[Lower]+(Speed[Lower+1]-Speed[Lower])*(Stage-Lower);
    return Feet*(.3048f/60.f)*Upgrade;
}

struct RecoverySolve {
    float LengthM;
    float TensionN;
};

inline RecoverySolve ResolveRecovery(float Dt,float PathM,float RateMPS,float PaidOutM,
                                     float EffectiveMassKg,float LastPullN,float Upgrade,bool Winding){
    const float Power=std::max(1.f,Upgrade);
    // Never lengthen a short attached line to satisfy the winding stop.
    const float Advance=Winding?std::min(std::max(0.f,PaidOutM-2.f),
        RecoverySpeed(LastPullN,Power)*std::max(0.f,Dt)):0.f;
    const float Length=PaidOutM-Advance;
    const float Stretch=PathM-Length;
    if(!(Dt>0.f&&EffectiveMassKg>0.f&&Stretch>0.f))return {Length,0.f};
    // Extension is positive when the vehicle moves away. Estimate line
    // rigidity from 9.5 mm HMPE, with 2 m equivalent mounting compliance.
    // Solve against the mass at the eye using backward Euler. A negative
    // solution would push on the bumper. Limit the load at the clutch.
    const float K=2700000.f/(std::max(0.f,Length)+2.f);
    const float C=.42f*std::sqrt(EffectiveMassKg*K);
    const float Impedance=C+K*Dt;
    const float Free=K*Stretch+Impedance*RateMPS+C*(Advance/Dt);
    const float Pull=Free/(1.f+Impedance*Dt/EffectiveMassKg);
    return {Length,std::clamp(Pull,0.f,RecoveryRatedPull*Power)};
}
}
