#pragma once
#include <algorithm>
#include <cmath>

namespace TerraSim {

// Transient appearance only. Distance constants are art tuning in metres.
// The four fractions ride on one wheel, independent of the body and axles.
struct TireFilm {
  float Mud=0, Snow=0, Dust=0, Wet=0;

  void Roll(float Dt,float TreadMPS,float LoadN,float ReferenceN,
            float MudCover,float SnowCover,float DustCover,float WaterM,bool Rain) {
    if(!(Dt>0 && LoadN>50 && ReferenceN>0 && std::isfinite(TreadMPS)))return;
    // A sliding, locked tire does not carry a fresh circumference through
    // the patch. Conversely a spinning tire in a stationary rut does.
    const float Distance=std::abs(TreadMPS)*Dt;
    if(Distance==0)return;
    const float Contact=std::clamp(std::sqrt(LoadN/ReferenceN),0.f,1.35f);
    const float Rinse=std::clamp(WaterM/.10f,0.f,1.f);
    const float WetGround=std::max({Rain?.82f:0.f,MudCover*.72f,Rinse});
    const float Solids=1.f-.94f*Rinse;
    // A submerged mud bed still feeds a slurry into the grooves.
    const float Clay=MudCover*(1.f-.40f*Rinse);
    const float Powder=SnowCover*Solids;
    const float Fines=DustCover*Solids*(1.f-WetGround);
    // Exponential exchange keeps a metre of travel consistent at different
    // update rates. Packed clay persists on hard ground longer than snow.
    const float Pickup=Contact*(Clay*.46f+Powder*.70f+Fines*.22f);
    auto Exchange=[&](float& Amount,float Target,float Rate) {
      Amount+=(Target-Amount)*(1.f-std::exp(-Distance*Rate));
    };
    const float Renewal=Pickup+Rinse*.85f;
    Exchange(Mud,Clay,Renewal+.027f);
    Exchange(Snow,Powder,Renewal+.14f);
    Exchange(Dust,Fines,Renewal+.07f);
    Exchange(Wet,WetGround,.045f+WetGround*.95f);
  }

  // The final two floats of CarcassH4 are free after the 36 terrain heights.
  static float Pack(float Low,float High) {
    auto Byte=[](float A){return unsigned(std::clamp(A,0.f,1.f)*255.f+.5f);};
    return float(Byte(Low)|(Byte(High)<<8));
  }
};
}
