#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>

// A vehicle-local map is independent of the triangle UV islands and of the
// player's world coordinates. U wraps around both sills and the ends, with
// the seam at the tail. V increases from the unloaded ground plane in cm.
namespace TerraBodyFilm {
constexpr int Columns=512,Rows=128;
constexpr float InvTurn=.15915494309189534f;
struct Deposit { float Mud=0,Dust=0,Snow=0,Water=0; };
struct Body {float CenterX,CenterY,HalfLength,HalfWidth,Ground,Height;};
struct UV {float U,V,TexelsPerCM;};
inline UV Project(const Body& b,float x,float y,float z){
  const float a=(x-b.CenterX)/b.HalfLength,c=(y-b.CenterY)/b.HalfWidth;
  const float d2=std::max(.1f,a*a+c*c);
  const float du=InvTurn*std::sqrt((c*c)/(b.HalfLength*b.HalfLength)+(a*a)/(b.HalfWidth*b.HalfWidth))/d2;
  return {.5f+std::atan2(c,a)*InvTurn,(z-b.Ground)/b.Height,std::max(.08f,du*Columns)};
}

inline Deposit Composition(int surface,int parcel,bool rain){
  if(parcel==4||parcel==5||surface==1||surface==4)return {}; // Stones and stems don't stick.
  if(surface==6)return {0,0,1,.09f};
  if(parcel==1)return {surface==2?.47f:.12f,0,0,1};
  if(surface==2||surface==3)return {1,0,0,.65f};
  if(surface==5)return {rain?.24f:0,.74f,0,rain?.42f:0};
  return rain?Deposit{.61f,.16f,0,.48f}:Deposit{0,.46f,0,0};
}

// Work in the wheel plane. A trailing lug releases material with its own
// tangential velocity, then the material follows a drag-limited arc. The
// centre and spread of that arc drive fine spray. Larger parcels use the
// independent 3-D body hit in UpdateSpray.
struct Arc {float Along,Above,Spread;};
inline Arc TrailingArc(float radiusM,float treadMPS,float roadMPS,float drag,float fan,float release){
  if(!(radiusM>0)||!std::isfinite(treadMPS)||!std::isfinite(roadMPS))return {};
  const float v=std::min(24.f,std::abs(treadMPS));
  if(v<.35f)return {};
  const float sign=treadMPS<0?-1.f:1.f;
  const float theta=.97f+.38f*std::clamp(fan,-1.f,1.f);
  const float c=std::cos(theta),s=std::sin(theta);
  const float t=std::min(.19f,radiusM*(.52f+1.18f*release)/v);
  const float k=std::max(.12f,drag);
  const float q=-std::expm1(-k*t)/k;
  // Vehicle motion cancels at release. Air drag subsequently retards the
  // droplet in the ground frame while the chassis continues forward.
  return {-sign*(radiusM*s+v*c*q)+roadMPS*(q-t),
    -radiusM*c+v*s*q-9.81f*(t-q)/k,
    radiusM*(.24f+.19f*release)+v*q*.14f};
}

// An underfloor strike must not wrap through the chassis and project a
// second stain on the far door. Weight only outward, near-skin hits.
inline float ExteriorExposure(const Body& b,float x,float y,float nx,float ny,float nz){
  if(!std::isfinite(x+y+nx+ny+nz))return 0;
  const float a=(x-b.CenterX)/b.HalfLength,d=(y-b.CenterY)/b.HalfWidth;
  const float shell=std::clamp((std::max(std::abs(a),std::abs(d))-.64f)/.19f,0.f,1.f);
  const float facing=a*nx+d*ny+.30f*std::max(0.f,nz);
  return shell*std::clamp((facing-.04f)*1.85f,0.f,1.f);
}

// Deposit a separate fan of fine spray carried along the rocker. The
// trailing distance increases with road speed. Keep the small high
// velocity droplets separate from the ballistic clump contacts.
struct Mist {float Along,Above,Length,Height,Gain;};
inline Mist SideMist(float radius,float tread,float speed,float fan,float release){
  if(!(radius>0)||!std::isfinite(tread+speed+fan+release)||std::abs(tread)<.35f)return {};
  const float wake=std::clamp(std::abs(speed),0.f,25.f);
  const float aft=radius*(1.15f+1.05f*release)+(.08f+.042f*fan)*wake;
  const float k=std::clamp((std::abs(tread)-1.5f)/10.f,0.f,1.f);
  const float height=radius*(.19f+.56f*fan+.45f*(1.f-release)+k*.46f);
  return {std::copysign(aft,-tread),height,
          (.95f+release*.42f)*radius+.04f*wake,.57f*radius+.08f*radius*fan,.29f*k};
}

inline void Add(Deposit& p,const Deposit& source,float amount){
  const float a=std::clamp(amount,0.f,1.f);
  const float w=source.Water*a;
  p.Dust*=1-.62f*w;
  p.Snow*=1-.38f*w;
  p.Mud*=1-.23f*w;
  p.Mud+=(1-p.Mud)*a*source.Mud;
  p.Dust+=(1-p.Dust)*a*source.Dust;
  p.Snow+=(1-p.Snow)*a*source.Snow;
  p.Water+=(1-p.Water)*w;
}

struct Grid {
  Deposit Cells[Rows][Columns]{};
  float Peak=0;
  static float Maximum(const Deposit& p){
    return std::max(std::max(p.Mud,p.Dust),std::max(p.Snow,p.Water));
  }
  void Land(const Body& body,float x,float y,float z,const Deposit& source,float gain,float lengthCM,float heightCM){
    if(!(gain>0&&Maximum(source)>0)||!std::isfinite(x)||!std::isfinite(y)||!std::isfinite(z))return;
    const UV uv=Project(body,x,y,z);
    const float a=uv.U*Columns-.5f,b=uv.V*Rows-.5f;
    const float du=std::clamp(uv.TexelsPerCM*lengthCM,1.6f,48.f);
    const float dv=std::clamp(heightCM*Rows/body.Height,1.6f,40.f);
    if(b+dv<0||b-dv>=Rows)return;
    const int y0=std::max(0,int(std::ceil(b-dv))),y1=std::min(Rows-1,int(std::floor(b+dv)));
    const int x0=int(std::ceil(a-du)),x1=int(std::floor(a+du));
    for(int j=y0;j<=y1;++j){
      const float v=(j-b)/dv;
      for(int i=x0;i<=x1;++i){
        const float u=(i-a)/du,f=1.f-u*u-v*v;
        if(f<=0)continue;
        auto& p=Cells[j][(i+Columns)%Columns];
        Add(p,source,gain*f*f);
        Peak=std::max(Peak,Maximum(p));
      }
    }
  }
  // Different residence times let dusty, muddy and snow-covered panels dry
  // differently. These are visual estimates in seconds, not friction inputs.
  void Weather(float dt,bool rain,float speed){
    if(!(dt>0)||Peak==0)return;
    const float flow=1.f+std::min(std::abs(speed),40.f)*.024f;
    const float mud=std::exp(-dt*(rain?.022f:.0007f)*flow);
    const float dust=std::exp(-dt*(rain?.17f:.0055f)*flow);
    const float snow=std::exp(-dt*(rain?.075f:.008f)*flow);
    const float water=std::exp(-dt*(rain?.01f:.083f)*flow);
    Peak=0;
    for(auto& row:Cells)for(auto& p:row){
      p.Mud*=mud;p.Dust*=dust;p.Snow*=snow;p.Water*=water;
      Peak=std::max(Peak,Maximum(p));
    }
    if(Peak<.5f/255){for(auto& row:Cells)for(auto& p:row)p={};Peak=0;}
  }
};
}
