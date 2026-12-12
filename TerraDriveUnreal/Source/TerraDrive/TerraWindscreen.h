#pragma once
#include <cmath>

// The rain switch stands in for automatic wipe mode. The motor completes
// its current turn before parking. Blade angles use the same crank phase
// as the wet-glass material. A negative phase means no pass has occurred.
struct FTerraWindscreen {
  static constexpr double Period=1.32;
  double Water=0,Turns=-1,Runoff=0;
  bool Moving=false,Primed=false;
  void Step(double Dt,bool Rain,double SpeedMPS){
    if(!(Dt>0))return;
    const double Delay=std::fmax(0.,(.44-Water)/.85);
    Water=Rain?std::fmin(1.,Water+Dt*.85):std::fmax(0.,Water-Dt*.065);
    if(!Rain&&Water<=0&&!Moving){*this={};return;}
    Runoff=std::fmod(Runoff+Dt*(1.+std::fmin(35.,std::fabs(SpeedMPS))*.035),256.);
    if(!Moving){
      if(!Rain||Water<.44)return;
      Dt=std::fmax(0.,Dt-Delay);
      Moving=true;
      Turns=0;
    }
    Turns+=Dt/Period;
    if(Turns>=1){
      Primed=true;
      Moving=Rain;
      Turns=Rain?std::fmod(Turns,1.):1.;
    }
  }
  // On the first revolution, never infer a pass before the motor started.
  float Phase() const {return float(Turns+(Primed&&Moving?2.:0.));}
  float Stroke() const {
    return Moving?float(.5-.5*std::cos(Turns*6.283185307179586)):0.f;
  }
};
