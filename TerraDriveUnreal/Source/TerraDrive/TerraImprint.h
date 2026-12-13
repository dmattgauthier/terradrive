#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>

namespace TerraSim {
// The six belt centres match the track module in source coordinates,
// expressed here as forward and up. S is distance around the belt in m.
struct BeltPath {
    static constexpr int Shoes=52;
    static constexpr float Half=0.675f,Bar=.067f;
    struct Point {float X,Z;};
    Point Corner[6];
    float Edge[6]{},Length=0;
    explicit BeltPath(float radius):Corner{
        {Half,.028f-radius},{-Half,.028f-radius},{-Half-.06f,.2f-radius},
        {-.19f,.21f},{.19f,.21f},{Half+.06f,.2f-radius}} {
        for(int i=0;i<6;++i){
            const auto a=Corner[i],b=Corner[(i+1)%6];
            Edge[i]=std::hypot(b.X-a.X,b.Z-a.Z);
            Length+=Edge[i];
        }
    }
    Point At(float distance)const{
        float a=std::fmod(distance,Length);
        if(a<0)a+=Length;
        for(int i=0;i<6;++i){
            if(a<=Edge[i]||i==5){
                const auto p=Corner[i],q=Corner[(i+1)%6];
                const float t=std::clamp(a/Edge[i],0.f,1.f);
                return {p.X+(q.X-p.X)*t,p.Z+(q.Z-p.Z)*t};
            }
            a-=Edge[i];
        }
        return Corner[0];
    }
};

// The TGA rows start at one. Zero means no impression. Use a full
// revolution for interpolation, even on tires with many small blocks.
// Adjacent 62.5 mm soil nodes have almost parallel phase vectors.
struct TirePrint {
    static constexpr double Turn=6.283185307179586;
    static constexpr int Belt=16;
    int Row=0;
    double Phase=0,RadPerCM=0;
    static TirePrint Make(int row,double spin,float radius,float projected,bool tracks){
        const double distance=.01/std::clamp(projected,.35f,1.f);
        if(radius<=.05f||!std::isfinite(spin))return {};
        if(!tracks)return {row,spin,distance/radius};
        const double rate=Turn/BeltPath(radius).Length;
        return {Belt,(spin*radius-BeltPath::Half)*rate,distance*rate};
    }
    uint32_t At(float alongCM,float sideCM,float widthM)const{
        if(Row<1||Row>Belt||!(widthM>.05f))return 0;
        const double q=sideCM*.01/widthM;
        if(std::abs(q)>.62)return 0;
        const double cycles=(Phase+alongCM*RadPerCM)/Turn;
        const uint32_t turn=uint32_t(std::lround((cycles-std::floor(cycles))*65536.))&65535u;
        const uint32_t side=uint32_t(128+std::lround(q*200.));
        return turn|(side<<16)|(uint32_t(Row)<<24);
    }
    static int Sheet(uint32_t word){return int(word>>24);}
    static float Across(uint32_t word){return word?(int((word>>16)&255)-128)*.005f:0.f;}
    static double Angle(uint32_t word){return (word&65535u)*(Turn/65536.);}
};
}
