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
float2 p = float2(Local.x + Local.y*.87,Local.z+Local.y*.21-Local.x*.12);
float footprint=max(length(ddx(Local)),length(ddy(Local)));
float close=1-smoothstep(.18,.83,footprint);
float mid=1-smoothstep(.55,2.6,footprint);
float clump=f.noise(p*.097+29.);
float grit=lerp(.5,f.noise(p*.46),mid);
float speck=lerp(.5,f.noise(p*1.65+10.2),close);
float pigment=.42*clump+.36*grit+.22*speck;
float density=1-exp2(-4.8*max(max(coat.r,coat.b),coat.g*.7));
float threshold=.30+.62*pigment;
float aa=.035+min(.24,.17*footprint);
float fleck=smoothstep(threshold-aa,threshold+aa,density);
float body=saturate(density*(.44+.39*(1.-grit))+.68*fleck);
float wet=1-exp2(-3.6*coat.a);
float beads=close*smoothstep(.72,.88,speck+.21*(grit-.5));
float runnel=f.noise(float2(p.x*.92,p.y*.037+6.));
float rainFilm=rain*shell*(.10+.37*beads+.13*smoothstep(.68,.89,runnel)*mid);
float3 dust=float3(.385,.262,.147)*(.59+.64*pigment);
float3 mud=lerp(float3(.163,.082,.042),float3(.062,.028,.013),max(wet,rain))*(.58+.85*pigment);
float3 snow=float3(.77,.818,.846)*(.77+.35*grit);
float3 soil=lerp(dust,mud,saturate(coat.r*1.5/(.01+coat.r+coat.g)));
soil=lerp(soil,snow,saturate(coat.b*1.4/(.013+coat.r+coat.g+coat.b)));
float film=saturate(rainFilm+.21*wet);
CoatOpacity=saturate(body*.94+film*(1.-body));
CoatRoughness=lerp(.105,lerp(.88,.35,max(rain,wet)),body);
CoatNormal=normalize(float3(grit-.5,speck-.5,1.)*float3(.31*body+.43*beads*rain,.34*body+.43*beads*rain,1.));
return lerp(float3(.021,.029,.039),soil,saturate(body*5.));
