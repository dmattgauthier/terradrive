// DepositMap is a wrapping cylinder about the chassis. Do not derive these
// coordinates from paint UVs; adjacent doors have unrelated texture islands.
float2 car = (Local.xy - BodyXY.xy) * BodyXY.zw;
float angle = atan2(car.y, abs(car.x) < 0.00001 ? 0.00001 : car.x);
float z = (Local.z - Vertical.x)*Vertical.y;
float2 uv = float2(0.5 + angle*0.1591549431, saturate(z));
float4 coat = Texture2DSampleLevel(DepositMap, DepositMapSampler, uv, 0);
float shell = smoothstep(.48,.86,max(abs(car.x),abs(car.y)));
float falloff = 1-smoothstep(.82,1.0,z);
float rain = saturate(Vertical.z);
coat *= shell*falloff;
// Continuous local grain across the rocker and the wrapped bumper. Fade
// frequencies as soon as they approach the size of the pixel footprint.
struct FilmNoise {
    float hash(float2 p) {
        float3 q = frac(p.xyx * float3(.1031,.1030,.0973));
        q += dot(q, q.yzx+33.33);
        return frac((q.x+q.y)*q.z);
    }
    float noise(float2 p) {
        float2 a=floor(p),b=frac(p);
        b=b*b*(3.-2.*b);
        return lerp(lerp(hash(a),hash(a+float2(1,0)),b.x),
                    lerp(hash(a+float2(0,1)),hash(a+1.),b.x),b.y);
    }
};
FilmNoise f;
// Small, stretched flecks overlap a much broader wet film. Keep their
// direction fixed on the panel, including when the next gear is reverse.
// Both oblique and nearly vertical runs occur in a single wheel wake.
float2 p=float2(Local.x+.87*Local.y,Local.z+.18*Local.y);
float footprint=max(length(ddx(Local)),length(ddy(Local)));
float close=1-smoothstep(.18,.83,footprint);
float mid=1-smoothstep(.56,2.6,footprint);
float wide=1-smoothstep(2.0,6.5,footprint);
float2 wake=float2(-.86*p.x+.51*p.y,.51*p.x+.86*p.y);
float clump=lerp(.5,f.noise(wake*float2(.066,.113)+29.),wide);
float grit=lerp(.5,f.noise(p*.51),mid);
float speck=lerp(.5,f.noise(p*1.85+10.2),close);
float runnel=f.noise(float2(p.x*.94,p.y*.041+6.));
float spray=lerp(.5,f.noise(wake*float2(.29,1.28)+5.6),mid);
float finer=lerp(.5,f.noise(float2(.71*p.x+.70*p.y,.70*p.x-.71*p.y)*float2(.61,2.23)+13.),close);
float pigment=.21*clump+.32*grit+.24*speck+.23*spray;
float density=1-exp2(-3.4*max(max(coat.r,coat.b),coat.g*.67));
float wet=1-exp2(-4.1*coat.a);
float aa=.047+min(.29,.18*footprint);
float scatter=.31*spray+.16*finer+.23*grit+.20*speck+.10*clump;
float threshold=.735-.34*density;
float fleck=smoothstep(threshold-aa,threshold+aa,scatter);
float drift=lerp(.5,runnel,mid);
float drops=smoothstep(.73-aa,.80+aa,.66*spray+.34*clump);
float beads=close*smoothstep(.72,.88,speck+.21*(grit-.5));
float body=saturate(density*(.26+.19*clump)+
  saturate(density*5.7)*(.56*fleck+.28*drops+.19*smoothstep(.57,.81,drift)*wet));
float rainFilm=rain*shell*(.047+.34*beads+.18*smoothstep(.69,.89,drift));
float3 dust=float3(.42,.31,.195)*(.50+.83*pigment);
float3 mud=lerp(float3(.225,.142,.080),float3(.061,.033,.017),max(wet,rain))*(.49+1.1*pigment);
float3 snow=float3(.77,.818,.846)*(.77+.35*grit);
float3 soil=lerp(dust,mud,saturate(coat.r*1.5/(.01+coat.r+coat.g)));
soil=lerp(soil,snow,saturate(coat.b*1.4/(.013+coat.r+coat.g+coat.b)));
float film=saturate(rainFilm+.12*wet);
CoatOpacity=saturate(body*.94+film*(1.-body));
CoatRoughness=lerp(.105,lerp(.88,.36,max(rain,wet)),body);
float ridge=body*.46+.37*beads*rain;
CoatNormal=normalize(float3((grit-.5)*ridge,(.44*speck+.56*spray-.5)*ridge,1.));
return lerp(float3(.021,.029,.039),soil,saturate(body*6.));
