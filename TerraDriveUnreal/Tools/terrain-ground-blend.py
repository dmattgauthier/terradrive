"""Unified native ground: filtered coverage, shared samplers, branch only into present biomes."""
blend_report=json.load(open(os.path.join(root,'Saved','terrain-transitions.json'),encoding='utf8'))
masks=[terrain_mask('TerrainBlendA'),terrain_mask('TerrainBlendB'),trail_mask]
prefix,body=terrain_code.split('TerraSurface f;',1)
prefix=prefix.rsplit('};',1)[0]
body=body.replace('f.','')
atlas=data['printAtlas']
if (atlas['file'],atlas['rows'],atlas['period'],atlas['breadth'])!=('TireContact.tga',16,2048,128):
    raise RuntimeError('Invalid tire impression layout')
with open(os.path.join(source,atlas['file']),'rb') as tread:
    if hashlib.sha256(tread.read()).hexdigest()!=atlas['sha256']:
        raise RuntimeError('Tire impression atlas changed since source export')
with open(os.path.join(root,'Tools','soil-imprint.ush'),encoding='utf8') as shader:
    print_code=shader.read()
print_texture=terrain_mask('TireContact')
if (not print_texture.get_editor_property('never_stream') or
        print_texture.get_editor_property('compression_settings')!=unreal.TextureCompressionSettings.TC_BC7):
    print_texture.set_editor_property('compression_settings',unreal.TextureCompressionSettings.TC_BC7)
    print_texture.set_editor_property('never_stream',True)
    print_texture.set_editor_property('address_x',unreal.TextureAddress.TA_WRAP)
    lib.save_loaded_asset(print_texture)
unreal.log('TERRA_CONTACT_PRINTS rows='+str(len(atlas['surfaces']))+' sha256='+atlas['sha256'])
signature=hashlib.sha256((print_code+atlas['sha256']+terrain_code+blend_report['signature']+open(os.path.join(root,'Tools','terrain-ground-blend.py'),encoding='utf8').read()+repr([(name,[[t.get_path_name() for t in layer['maps']] for layer in layers],wet,scale) for name,layers,wet,scale in terrain_specs])).encode()).hexdigest()
dest='/Game/Materials/Terrain_GroundBlend';m=lib.load_asset(dest) if lib.does_asset_exist(dest) else tools.create_asset('Terrain_GroundBlend','/Game/Materials',unreal.Material,unreal.MaterialFactoryNew())
if lib.get_metadata_tag(m,'TerraGroundBlendSignature')!=signature:
    edit.delete_all_material_expressions(m);m.set_editor_property('two_sided',True);m.set_editor_property('tangent_space_normal',False);m.set_editor_property('blend_mode',unreal.BlendMode.BLEND_OPAQUE)
    pins=['Primary','NormalMap','RoughMap','Secondary','SecondaryNormal','SecondaryRough','Accent','AccentNormal','AccentRough']
    params=','.join('Texture2D '+p for p in pins)+',SamplerState Shared,float3 World,float3 GeoNormal,float3 TerrainAtlas,float Wear,float LooseSoil,float SoilDisplacement,float Churn,float2 TireDirection,float3 Scales,float3 NormalSigns,float3 RoughChannels,float Biome,float Wetness,out float Roughness,out float3 SurfaceNormal'
    for p in pins:body=body.replace(p+'Sampler','Shared')
    library=prefix+'\nfloat3 evaluate('+params+'){\n'+body+'\n}\n};\nTerraSurface f;\n'
    textures={};calls=[]
    for biome,(surface_name,layers,wetness,scales) in enumerate(terrain_specs):
        args=[]
        for layer in layers:
            for tex in layer['maps']:
                key=tex.get_path_name()
                if key not in textures:textures[key]=(tex,'T'+str(len(textures)))
                args.append(textures[key][1])
        vector=lambda values:'float3('+','.join(str(x) for x in values)+')'
        wet_arg='saturate((1-naturalSnow)*2.0)' if biome==6 else str(wetness)
        if biome==0:
            # Damp soil continues beyond the visible mud or melting-snow
            # patches instead of meeting them with a dry airbrushed edge.
            wet_arg='max(.32,max(saturate(naturalWet*1.9)*.80,smoothstep(.04,.65,naturalSnow)*.72))'
        if biome==5:wet_arg='max(.08,saturate(naturalWet*2)*.65)'
        # Match Material Shared:Wrap, including World-group anisotropic filtering.
        # The global trilinear sampler blurs scan detail at grazing angles.
        args+=['View.MaterialTextureBilinearWrapedSampler','World','GeoNormal','terrainAtlas','Wear','LooseSoil','SoilDisplacement','Churn','TireDirection',vector(scales),vector([x['normalY'] for x in layers]),vector([x['roughG'] for x in layers]),str(biome),wet_arg,'rr','nn']
        calls.append('[branch] if(w[%d]>.0005){float rr;float3 nn;float3 cc=f.evaluate(%s);color+=cc*w[%d];rough+=rr*w[%d];normal+=nn*w[%d];}'%(biome,','.join(args),biome,biome,biome))
    code=library+'''float2 uv=(World.yx*.01+400.0)/800.5+(.25/800.5);
float4 a=Texture2DSample(BlendA,GlobalTrilinearClampedSampler,uv);
float4 b=Texture2DSample(BlendB,GlobalTrilinearClampedSampler,uv);
float3 terrainAtlas=Texture2DSample(TrailMask,GlobalTrilinearClampedSampler,uv).rgb;
// Imported rigid trial meshes have no soil vertex stream. Their material
// instance supplies neutral undeformed data while sharing the exact atlas,
// scan layers, world coordinates and edge normals of the surrounding ground.
Wear=lerp(1,Wear,GroundData);LooseSoil*=GroundData;
SoilDisplacement=lerp(128.0/255.0,SoilDisplacement,GroundData);Churn*=GroundData;
TireDirection=lerp(float2(1,0),TireDirection,GroundData);
// Keep the generic effect only for stamps without a recorded mold.
if(dot(PrintPhase,PrintPhase)>.001&&GroundData>.5)TireDirection=float2(0,0);
float w[7]={a.r,a.g,a.b,a.a,b.r,b.g,b.b};float sum=0;float paved=saturate(w[1]*16);
// Moisture follows the continuous physical cover, before visual competition.
// A thin isolated snow patch is still slushy even when it wins this pixel;
// exposed dirt between patches can remain damp even when snow loses it.
float naturalSnow=w[6],naturalWet=w[2]+w[3];
// Competitive coverage exposes patches of each original surface. Detail is
// confined to mixed fringes; pavement keeps a quieter, narrow shoulder.
[unroll]for(int i=0;i<7;i++){[branch]if(w[i]>0&&w[i]<1){
float2 seed=float2(i*13.7,i*7.3);
float grain=(f.noise(World.xy*.0025+seed)*.50+f.noise(World.xy*.011+seed*2.3)*.32+f.noise(World.xy*.041+seed*4.7)*.18)*2-1;
w[i]=pow(w[i],lerp(3.2,1.5,paved))*exp2(grain*lerp(i==6?8.0:7.0,.35,paved));}sum+=w[i];}
[unroll]for(int i=0;i<7;i++)w[i]/=max(sum,.0001);
// Preserve identifiable patches inside the existing coverage fringe. Close
// material contacts have narrow joins; distant pixels widen the join to
// suppress sparkle. This changes shading only, never the traction weights.
float dominant=0;[unroll]for(int i=0;i<7;i++)dominant=max(dominant,w[i]);
float footprint=max(length(ddx(World.xy*.01)),length(ddy(World.xy*.01)));
float join=min(.49,lerp(.34,.46,paved)+footprint*.22);sum=0;
// A wide join may exceed the dominant weight in a multi-biome mix. Never
// add coverage to absent biomes; only subtract a nonnegative threshold.
float threshold=max(0,dominant-join);
[unroll]for(int i=0;i<7;i++){w[i]=max(0,w[i]-threshold);sum+=w[i];}
[unroll]for(int i=0;i<7;i++)w[i]/=max(sum,.0001);
float3 color=0,normal=0;float rough=0;
'''+ '\n'.join(calls)+'\n'+print_code+'''
// Exposed soil in the wheel lanes, with the original scan detail and rut relief.
float track=b.a*(1-w[1])*(1-w[4])*(1-w[6]*.55);
color=lerp(color,color*float3(1.09,1.025,.92)+float3(.026,.013,.004),track*.68);
// Rain shares the game's traction switch. Water collects on level,
// compacted ground. Porous sand and snow keep more of their dry texture.
float slopeDrain=smoothstep(.55,.99,GeoNormal.z);
float basin=saturate((terrainAtlas.g*255-128)/127);
float retention=saturate(.33+.36*slopeDrain+.26*basin+.14*(1-Wear)+.20*w[1]);
float damp=saturate(RainFilm)*retention*(1-.52*w[5]-.76*w[6]);
float sheen=damp*slopeDrain*lerp(.59,1.0,w[1]+w[4]);
color*=lerp(float3(1,1,1),float3(.54,.58,.61),damp);
Roughness=lerp(rough,min(rough,.19+.09*rough),sheen);
SurfaceNormal=normalize(lerp(normal,GeoNormal,.26*sheen));
Specular=lerp(.12+.33*w[6],.36,sheen);
return color;
'''
    custom=edit.create_material_expression(m,unreal.MaterialExpressionCustom,0,0);custom.set_editor_property('code',code);custom.set_editor_property('output_type',unreal.CustomMaterialOutputType.CMOT_FLOAT3)
    all_inputs=['World','GeoNormal','Wear','LooseSoil','SoilDisplacement','Churn','TireDirection','BlendA','BlendB','TrailMask','GroundData','RainFilm']+[pin for tex,pin in textures.values()]
    inputs=[]
    all_inputs+=['PrintPhase','PrintCasing','TreadAtlas']
    for name in all_inputs:item=unreal.CustomInput();item.set_editor_property('input_name',name);inputs.append(item)
    custom.set_editor_property('inputs',inputs)
    outputs=[]
    for name,kind in [('Roughness',unreal.CustomMaterialOutputType.CMOT_FLOAT1),('SurfaceNormal',unreal.CustomMaterialOutputType.CMOT_FLOAT3),('Specular',unreal.CustomMaterialOutputType.CMOT_FLOAT1)]:
        item=unreal.CustomOutput();item.set_editor_property('output_name',name);item.set_editor_property('output_type',kind);outputs.append(item)
    custom.set_editor_property('additional_outputs',outputs)
    for name,klass,output in [('World',unreal.MaterialExpressionWorldPosition,''),('GeoNormal',unreal.MaterialExpressionVertexNormalWS,''),('Wear',unreal.MaterialExpressionVertexColor,'R'),('LooseSoil',unreal.MaterialExpressionVertexColor,'G'),('SoilDisplacement',unreal.MaterialExpressionVertexColor,'B'),('Churn',unreal.MaterialExpressionVertexColor,'A'),('TireDirection',unreal.MaterialExpressionTextureCoordinate,'')]:
        node=edit.create_material_expression(m,klass,-600,-200);edit.connect_material_expressions(node,output,custom,name)
    for index,slot in [(1,'PrintPhase'),(2,'PrintCasing')]:
        coord=edit.create_material_expression(m,unreal.MaterialExpressionTextureCoordinate,-630,-400-170*index)
        coord.set_editor_property('coordinate_index',index)
        if not edit.connect_material_expressions(coord,'',custom,slot):
            raise RuntimeError('Missing soil coordinate '+slot)
    textures['contact_prints']=(print_texture,'TreadAtlas')
    for tex,pin in [(masks[0],'BlendA'),(masks[1],'BlendB'),(masks[2],'TrailMask')]+list(textures.values()):
        obj=edit.create_material_expression(m,unreal.MaterialExpressionTextureObject,-600,100);obj.set_editor_property('texture',tex)
        if not tex.get_editor_property('srgb'):obj.set_editor_property('sampler_type',unreal.MaterialSamplerType.SAMPLERTYPE_NORMAL if tex.get_editor_property('compression_settings')==unreal.TextureCompressionSettings.TC_NORMALMAP else unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR)
        edit.connect_material_expressions(obj,'',custom,pin)
    ground_data=edit.create_material_expression(m,unreal.MaterialExpressionScalarParameter,-500,-600)
    ground_data.set_editor_property('parameter_name','GroundData');ground_data.set_editor_property('default_value',1.)
    edit.connect_material_expressions(ground_data,'',custom,'GroundData')
    rain=edit.create_material_expression(m,unreal.MaterialExpressionScalarParameter,-500,-720)
    rain.set_editor_property('parameter_name','RainFilm')
    rain.set_editor_property('default_value',0.)
    rain.set_editor_property('use_custom_primitive_data',True)
    rain.set_editor_property('primitive_data_index',0)
    if not edit.connect_material_expressions(rain,'',custom,'RainFilm'):
        raise RuntimeError('Rain film is not connected to the shared terrain')
    for output,prop in [('',unreal.MaterialProperty.MP_BASE_COLOR),('Roughness',unreal.MaterialProperty.MP_ROUGHNESS),('SurfaceNormal',unreal.MaterialProperty.MP_NORMAL),('Specular',unreal.MaterialProperty.MP_SPECULAR)]:
        if not edit.connect_material_property(custom,output,prop):raise RuntimeError('Ground blend output failed: '+output)
    edit.recompile_material(m);lib.set_metadata_tag(m,'TerraGroundBlendSignature',signature);lib.save_loaded_asset(m)
    open(os.path.join(root,'Saved','terrain-ground-shader.hlsl'),'w').write(code)
# A uniform parameter keeps rigid imported granite neutral without changing
# its collision mesh, colored markers, acquired maps or original source data.
rigid_path='/Game/Materials/Terrain_QuarryBlend'
rigid=lib.load_asset(rigid_path) if lib.does_asset_exist(rigid_path) else tools.create_asset('Terrain_QuarryBlend','/Game/Materials',unreal.MaterialInstanceConstant,unreal.MaterialInstanceConstantFactoryNew())
edit.set_material_instance_parent(rigid,m)
edit.set_material_instance_scalar_parameter_value(rigid,'GroundData',0.)
lib.save_loaded_asset(rigid)
json.dump({'version':1,'signature':signature,'material':dest,'rigidMaterial':rigid_path,'bakedQuarryLane':True,'coverageTextures':[t.get_path_name() for t in masks],'biomes':7,'sharedSamplers':True},open(os.path.join(root,'Saved','terrain-ground-bindings.json'),'w'),indent=2)
unreal.log('TERRA_GROUND_BLEND_READY '+dest)
