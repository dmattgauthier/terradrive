#pragma once
#include "TerraSpray.h"

namespace TerraWetRoad {

// Rain already multiplies the terrain's nominal friction by 0.76. This
// modifier accounts only for the additional speed effect on pavement.
// The stock rain preset represents a 2 mm film on level, sealed ground.
// Zheng et al. (2018), Fig. 11, show 10.9 to 14.8% less adhesion between
// 20 and 100 km/h at this depth as pavement texture varies. Use the
// midpoint with a dynamic-pressure interpolation, capped at the data.
// This is NOT a critical hydroplaning speed or a complete tire model.
inline float FilmMM(bool Rain,float Paved,float NormalZ){
    if(!Rain||!(Paved>0)||!(NormalZ>0))return 0;
    const float Drain=std::clamp((NormalZ-.90f)*10.f,0.f,1.f);
    return 2.f*std::min(1.f,Paved)*Drain;
}
inline float Retention(float Film,float Along,float Across){
    if(!(Film>0))return 1.f;
    const float KphSquared=12.96f*(Along*Along+Across*Across);
    const float Water=std::min(Film*.5f,1.f);
    const float Speed=std::clamp((KphSquared-400.f)/9600.f,0.f,1.f);
    return 1.f-.1285f*Water*Speed;
}

// Litres per second intercepted by the rolling footprint. A parcel
// represents many drops. Its diameter, launch and lifetime tune the
// rendering only. A coasting tire or a locked tire displaces water too.
inline TerraSpray::Response Spray(float Film,float Width,float Road,float Load){
    TerraSpray::Response Out;
    const float Speed=std::abs(Road);
    if(!(Load>=100&&Speed>1.5f&&Width>0&&Film>0))return Out;
    const float Litres=Film*Width*(Speed-1.5f);
    const float LoadScale=std::clamp(std::sqrt(Load/3200.f),.4f,1.2f);
    Out.Kind=1;
    Out.Rate=std::min(110.f,8.5f*Litres*LoadScale);
    Out.Radius=.51f;
    Out.Launch=std::clamp(Speed*.235f,.5f,6.8f);
    Out.Up=.61f;
    Out.Fan=.88f;
    Out.Drag=2.8f;
    Out.Life=.68f;
    return Out;
}
}
