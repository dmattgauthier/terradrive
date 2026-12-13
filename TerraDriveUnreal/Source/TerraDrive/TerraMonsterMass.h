#pragma once
#include <algorithm>
#include <cmath>

namespace TerraSim {
// The four 645 lb BKT wheel assemblies are included in the 12,000 lb
// reference mass. The thin undertray box excludes their moment arms.
// Use the neutral ride position without creating extra collision shapes.
struct MonsterMass {
    static constexpr float WheelKg=645.f*.45359237f;
    float X2=0,Y2=0,Z2=0; // second moments per kg around the vehicle COM, m²
    float Roll() const {return Y2+Z2;}
    float Pitch() const {return X2+Z2;}
    float Yaw() const {return X2+Y2;}
    static float BoxScale(float secondMoment,float halfExtent){
        return std::sqrt(3*secondMoment)/std::max(.01f,halfExtent);
    }
};
inline MonsterMass MonsterMassDistribution(float mass,float wheelbase,float track,
    float radius,float section,float cg,float clearance,float width,float height){
    if(mass<=4*MonsterMass::WheelKg||wheelbase<=0||track<=0||radius<=0||
       section<=0||width<=0||cg<=clearance||height<=cg)return {};
    const float wheel=4*MonsterMass::WheelKg/mass;
    const float frame=1-wheel;
    const float offset=cg-radius;
    // Keep the specified CG. Bound the equivalent frame between the axles
    // and the floor and roof, centred on the remaining mass.
    const float centre=cg+wheel/frame*offset;
    const float halfHeight=std::max(0.f,std::min(height-centre,centre-clearance));
    // A rim with most rubber outboard of the bead. Use 0.60 m r² for
    // the axial moment and equal radial second moments about X and Z.
    const float radial=.30f*radius*radius;
    const float x2=frame*wheelbase*wheelbase/12+wheel*(wheelbase*wheelbase/4+radial);
    const float y2=frame*width*width/12+wheel*(track*track/4+section*section/12);
    const float z2=frame*halfHeight*halfHeight/3+wheel*radial+wheel/frame*offset*offset;
    return {x2,y2,z2};
}
}
