#pragma once
#include <algorithm>
#include <cmath>

namespace TerraSim {
enum class RearMode {Automatic,FrontOnly,Crab,Independent};

// Normalized controls, seconds, m/s and radians. State belongs to one
// vehicle, and has no persistence across recovery or garage swaps.
struct RearRack {
    RearMode Mode=RearMode::Automatic;
    float Hold=0,Fast=0,Rocker=0;
    bool Pressed=false,Blocked=false,WaitForCenter=false;
    static constexpr float MPH=.44704f,MaxAngle=.1745329252f;

    void ResetInput(){
        Hold=0;Pressed=false;Blocked=false;
    }
    void Step(float dt,float speed,float steer,bool enabled,bool hydraulic,
              bool button,float toggle){
        if(!(dt>0))return;
        const float v=std::abs(speed);
        const bool straight=std::abs(steer)<.035f;
        const bool ready=straight&&v<=1.2f*MPH;
        if(!enabled){*this={};return;}
        if(Mode==RearMode::Crab){
            Fast=v>25*MPH?Fast+dt:0;
            if(Fast>10.0001f){Mode=RearMode::Automatic;Fast=0;}
        }else Fast=0;
        if(WaitForCenter&&straight){Mode=RearMode::Automatic;WaitForCenter=false;}
        if(button){
            if(!Pressed){Hold=0;Blocked=false;Pressed=true;}
            if(!ready)Blocked=true;
            if(!Blocked){
                Hold+=dt;
                if(!hydraulic&&Hold>=5.9999f){
                    Mode=RearMode::Crab;Blocked=true;WaitForCenter=false;
                }
            }
        }else if(Pressed){
            if(hydraulic){
                if(!Blocked&&ready&&std::abs(Rocker)<.01f)
                    Mode=Mode==RearMode::Independent?RearMode::Automatic:RearMode::Independent;
            }else if(Hold<5.9999f){
                if(Mode!=RearMode::Automatic){
                    if(straight)Mode=RearMode::Automatic;
                    else WaitForCenter=true;
                }else if(!Blocked&&ready)Mode=RearMode::FrontOnly;
            }
            ResetInput();
        }
        // The switch is labeled by the requested turn. The tail pushes
        // the other way. The auto-centering pump stays enabled.
        const float target=Mode==RearMode::Independent?std::clamp(toggle,-1.f,1.f):0.f;
        const float step=dt/3.f;
        Rocker+=std::clamp(target-Rocker,-step,step);
    }
    float ElectricAngle(float front,float automatic,float speed,float span,float track)const{
        if(Mode==RearMode::FrontOnly)return 0;
        if(Mode!=RearMode::Crab)return automatic;
        // Same rack angle gives translation without yaw. With more front
        // lock, solve the center angle at which the inner rear reaches 10°.
        const float a=std::tan(MaxAngle);
        const float b=.5f*track/std::max(.5f,span);
        const float limit=std::atan(a*std::max(0.f,1.f-b*std::abs(std::tan(front)))/std::max(.35f,1.f-b*a));
        const float crab=std::clamp(front,-limit,limit);
        const float v=std::clamp((std::abs(speed)/MPH-20.f)*.2f,0.f,1.f);
        return crab+(automatic-crab)*v*v*(3-2*v);
    }
};
}
