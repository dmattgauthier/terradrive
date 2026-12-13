#pragma once

#include <algorithm>
#include <cmath>

namespace TerraSim {

// Cosmetic transfer only. Longitudinal slip is the solver's speed ratio.
// The shaded fraction of a dry pass grows with sliding speed, load and
// distance spent spinning in place. Coefficients are art settings.
inline float RubberTransfer(float Slip,float Speed,float Lateral,float RelativeLoad,bool Wet){
    const float Along=std::max(0.f,std::abs(Slip)-.20f)*std::max(2.f,std::abs(Speed));
    const float Across=std::max(0.f,std::abs(Lateral)-1.1f);
    const float Scrub=std::sqrt(Along*Along+Across*Across);
    const float Pressure=std::sqrt(std::clamp(RelativeLoad,0.f,2.25f));
    return std::min(.78f,.92f*Pressure*Scrub/(Scrub+2.8f))*(Wet?.48f:1.f);
}

// Project an elliptical contact patch across the direction of travel.
// A car sliding broadside presents the patch length across its streak.
inline float RubberSpanM(float SectionWidth,float ContactLength,float Alignment){
    const float Tread=.91f*std::clamp(SectionWidth,.05f,1.4f);
    const float Length=std::clamp(ContactLength,.035f,1.8f);
    const float X=std::clamp(Alignment*Alignment,0.f,1.f);
    return std::sqrt(X*Tread*Tread+(1.f-X)*Length*Length);
}
}
