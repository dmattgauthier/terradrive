#pragma once
#include "TerraPressure.h"

namespace TerraSim {
// Three independent circuits on the 37-inch double-beadlock pickup.
// Use gauge PSI throughout. PV is in litre PSI. At a fixed temperature
// a drop in stored PV equals the PV added to the six tire cavities, less
// compressor delivery. The tank does not recharge when power is lost.
struct ThreeCircuitAir {
    static constexpr float BarPSI=14.503774f;
    static constexpr float Sand=.5f*BarPSI,Road=1.8f*BarPSI;
    static constexpr float TankL=4*20.f,FullPSI=10.f*BarPSI;
    static constexpr float ValveRate=.98f;
    // Toroid with 78% of the nominal elliptical section available for air.
    // Carcass, valve coefficient, precharge and compressor flow are estimates.
    static constexpr float TireL=1000.f*.78f*4.9348022f*.34925f*.3175f*.2413f;
    double Storage=TankL*FullPSI;
    float Actual[3]={},Goal[3]={};
    int Selection=-1; // -1 = all, then front, middle and rear
    bool Split=false;
    void Prime(float actual,float target){
        for(int i=0;i<3;++i){Actual[i]=actual;Goal[i]=target;}
    }
    void Select(int step){
        Selection=(Selection+1+(step<0?3:1))%4-1;
    }
    void Link(float target){
        for(auto& g:Goal)g=target;
    }
    bool Change(float increment,float actual,float common,const TirePressureBounds& limits){
        if(Selection<0||Selection>=3||!std::isfinite(increment))return false;
        if(!Split)Prime(actual,common);
        Split=true;
        Goal[Selection]=ClampTirePressure(Goal[Selection]+increment,limits);
        return true;
    }
    // A rigid carcass carries part of the vertical load. With the published
    // pressure interval this contribution rises from zero to 10 kPa. The
    // nominal footprint grows about threefold rather than by 1.8 / 0.5.
    static float BearingPSI(float actual){
        return actual+std::clamp((Road-actual)/13.f,0.f,.1f*BarPSI);
    }
    void Advance(float dt,float speed,bool powered,const TirePressureBounds& limits){
        if(!powered||!std::isfinite(dt)||dt<=0)return;
        const auto system=ResolveTireAirHardware(3);
        const float size=TireAirVolumeScale(.4699f,.3175f);
        // The compressor can deliver directly when the reserve pressure
        // would be too low to push more air into the tires.
        const double supplied=double(dt)*6*TireL*system.InflatePSIPerSecond/size;
        const bool canFill=TireAirCanOperate(system,speed,true,true);
        const bool canVent=TireAirCanOperate(system,speed,true,false);
        double demand=0;
        float fill[3]={},highest=0;
        for(int i=0;i<3;++i){
            const float target=ClampTirePressure(Goal[i],limits);
            float& p=Actual[i];
            p=ClampTirePressure(p,limits);
            if(p>target&&canVent)p=std::max(target,p-dt*system.DeflatePSIPerSecond/size);
            if(p<target&&canFill){
                fill[i]=std::min(target-p,dt*ValveRate);
                highest=std::max(highest,p+fill[i]);
                demand+=2.*TireL*fill[i];
            }
        }
        const double usable=std::max(0.,Storage-TankL*(highest+1.f));
        const double used=std::min(demand,usable+supplied);
        if(demand>0){
            const float scale=float(used/demand);
            for(int i=0;i<3;++i)Actual[i]+=fill[i]*scale;
        }
        Storage=std::clamp(Storage+supplied-used,0.,double(TankL*FullPSI));
    }
};
}
