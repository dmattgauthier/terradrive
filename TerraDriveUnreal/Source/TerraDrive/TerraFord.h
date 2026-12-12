#pragma once
#include <algorithm>
#include <cmath>

// SI quantities. z is measured up from the centre of the wheel. The
// submerged band ends at the solid bed, even when a tire is deflected.
namespace TerraFord {
constexpr double Density = 998.2; // fresh water near 20 degrees Celsius
constexpr double Gravity = 9.81;

inline double DiskArea(double R,double Z) {
  if(R<=0||Z<=-R)return 0;
  if(Z>=R)return 3.14159265358979323846*R*R;
  return R*R*std::acos(-Z/R)+Z*std::sqrt(std::max(0.,R*R-Z*Z));
}

struct Shape {
  double Volume=0,Front=0,Side=0,Vertical=0;
  double UpliftN() const {return Volume*Density*Gravity;}
};

inline Shape Wheel(double R,double Bead,double Width,double Bed,double Level,bool Tracks=false){
  if(R<=0||Width<=0||Level<=Bed)return {};
  const double A=std::max(-R,Bed),B=std::min(R,Level);
  if(A>=B)return {};
  if(Tracks){
    // An open bogie with a moving belt displaces little water.
    const double Link=1.35*(B-A);
    return {.12*Link*Width,.46*(B-A)*Width,.34*Link,.44*1.35*Width};
  }
  Bead=std::clamp(Bead,0.,R);
  const double Area=DiskArea(R,B)-DiskArea(R,A);
  const double Rim=DiskArea(Bead,B)-DiskArea(Bead,A);
  // Approximate the rounded shoulders and open space between the spokes.
  // A full solid disc at nominal section width exaggerates buoyancy.
  const double Volume=Width*(.88*(Area-Rim)+.13*Rim);
  const double Mid=std::clamp(0.,A,B);
  const double Span=2*std::sqrt(std::max(0.,R*R-Mid*Mid));
  const double Wet=std::min(1.,(B-A)/(.1*R));
  return {std::max(0.,Volume),Width*(B-A),Area-.58*Rim,Width*Span*Wet};
}

// Low Froude numbers permit a bow wave. Use the broadside measurements
// only as a scale check for the body. Wheel and high-speed coefficients
// are estimates, not measured curves for these twelve vehicles.
inline double BodyCd(double Depth,double Speed){
  if(Depth<=0)return 0;
  const double Fr=std::abs(Speed)/std::sqrt(Gravity*Depth);
  if(Fr<.4)return 1.05;
  if(Fr<.72)return 1.05+.54*(Fr-.4)/.32;
  return 1.12+.47/(1+3*(Fr-.72)*(Fr-.72));
}

inline double WaterDrag(double Speed,double Area,double Cd,double MassShare,double Step){
  if(Area<=0||Cd<=0||MassShare<=0||Step<=0)return 0;
  const double K=.5*Density*Cd*Area*std::abs(Speed);
  // The exact scalar quadratic-drag impulse at constant wet area. Cannot
  // reverse a light corner in one explicit step on a fast water entry.
  return -Speed*K/(1+K*Step/MassShare);
}

// Fraction of cab air lost through vents and openings. Drain while clear
// of the pool. This only changes displaced volume, never vehicle mass.
inline double Vent(double Filled,double Wet,double Up,double Step){
  const double Target=std::clamp(Wet,0.,1.);
  const double Seconds=Target<Filled?6.:(Up<.55?1.8:32.);
  return std::clamp(Target+(Filled-Target)*std::exp(-std::max(Step,0.)/Seconds),0.,1.);
}

inline Shape Shell(double Length,double Width,double Depth,double Closed,double Obstruction){
  if(Length<=0||Width<=0||Depth<=0)return {};
  return {Length*Width*Depth*std::clamp(Closed,0.,1.),
      Width*Depth*Obstruction,Length*Depth*Obstruction,
      Length*Width*Obstruction*std::min(1.,Depth/.12)};
}

// Invert the exported column only on the containing triangle. A naturally
// dry cell cannot turn into a new pond simply because a wheel cut a rut.
template<class Read>
inline double Level(double X,double Y,int N,double Origin,double Pitch,Read&& Sample){
  if(N<3||Pitch<=0)return 0;
  const double gx=(X-Origin)/(2*Pitch),gy=(Y-Origin)/(2*Pitch);
  if(gx<0||gy<0||gx*2>=N-1||gy*2>=N-1)return 0;
  const int i=int(gx),j=int(gy),k=2*(i*N+j);
  const double u=gx-i,v=gy-j;
  const bool second=u+v>1;
  const auto b=Sample(k+2*N),c=Sample(k+2),a=Sample(second?k+2*N+2:k);
  const auto water=a.Depth>0?a:b.Depth>0?b:c;
  if(water.Depth<=0)return 0;
  const double bed=a.Bed+(b.Bed-a.Bed)*(second?1-v:u)+(c.Bed-a.Bed)*(second?1-u:v);
  const double stage=water.Bed+water.Depth;
  return bed<stage?stage:0;
}
struct Node {double Bed,Depth;};
}
