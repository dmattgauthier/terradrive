#pragma once
#include "TerraTireCarcass.h"
#include <algorithm>
#include <cmath>

namespace TerraSim {
// Requested, permitted and mechanically achieved are different states. A
// dog clutch may remain loaded even after the release command is cancelled.
struct FrontStabilizer {
    float HighMS=0,LowMS=0;
    bool Jaw=false,Requested=false,Permitted=false,Open=false;
    bool Available() const { return HighMS>0; }
    bool Waiting() const { return Permitted!=Open; }
    bool Request(bool fourWD,float speedMS) {
        if(Requested){Requested=false;return true;}
        if(!fourWD||!Available()||std::abs(speedMS)>=HighMS)return false;
        // An initial request may be between the release and standby speeds.
        Permitted=Requested=true;
        return true;
    }
    void Update(bool fourWD,float speedMS,bool both,float heightSplitM) {
        if(!fourWD||!Available())Requested=false;
        const float speed=std::abs(speedMS);
        if(!Requested||speed>HighMS)Permitted=false;
        else if(speed<LowMS)Permitted=true;
        if(!Jaw||(both&&std::abs(heightSplitM)<=.012f))Open=Permitted;
    }
};

struct RollContact {
    float Load,Limit,Alignment; // N, N and cosine between normal and suspension
    float Length,MinLength,MaxLength; // loaded length and travel stops in m
    float Speed; // suspension extension speed, m/s
    TireCarcass Tire;
    bool Flexible;

    float Normal(float force) const {
        return std::clamp(Load+force/Alignment,0.f,Limit);
    }
    float Travel(float force) const {
        return Flexible?(Tire.Deflection(Normal(force))-Tire.Deflection(Load))/Alignment:0.f;
    }
    float LengthAt(float force) const {
        return std::clamp(Length+Travel(force),MinLength,MaxLength);
    }
};

// Positive force adds load on the left. Opposite reactions are equal along
// the suspension axis even on dissimilar slopes. No load can be borrowed
// from the air. Include the differential mode of the body inertia and both
// loaded tire radii in one implicit step.
inline float StabilizerTransfer(const RollContact& left,const RollContact& right,
    float rate,float dt,float inverseMass){
    if(rate<=0||left.Alignment<=.35f||right.Alignment<=.35f||
       left.Load<=0||right.Load<=0)return 0;
    const float step=std::max(0.f,dt);
    const float slope=rate/(1+rate*step*step*std::max(0.f,inverseMass));
    const float predicted=step*(right.Speed-left.Speed);
    const float lower=-std::min(left.Load*left.Alignment,(right.Limit-right.Load)*right.Alignment);
    const float upper= std::min(right.Load*right.Alignment,(left.Limit-left.Load)*left.Alignment);
    const auto target=[&](float f){
        const float difference=right.LengthAt(-f)-left.LengthAt(f);
        return slope*(difference+predicted);
    };
    const float initial=target(0);
    if(initial==0)return 0;
    const float bounded=std::clamp(initial,lower,upper);
    if(!left.Flexible&&!right.Flexible)return bounded;
    float a=0,b=bounded,fa=initial,fb=target(b)-b;
    if((initial>0&&fb>=0)||(initial<0&&fb<=0))return b;
    // Deflection increases with load, so the residual always decreases.
    // An ordinary pair on the linear portions solves in the first pass.
    for(int i=0;i<10;++i){
        const float w=i==0?fa/(fa-fb):.5f;
        const float p=a+(b-a)*w;
        const float fp=target(p)-p;
        if(std::abs(fp)<.001f)return p;
        if((fp>0)==(initial>0)){a=p;fa=fp;}else{b=p;fb=fp;}
    }
    return a+(b-a)*(fa/(fa-fb));
}
}
