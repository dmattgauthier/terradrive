"""Import source-derived geometry/materials with Unreal Editor's Python commandlet."""
import hashlib
import json
import os
import runpy
import unreal

root = unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir())
source = os.path.join(root, 'SourceAssets')
# A direct commandlet run must invalidate a previous success too, even for
# an identical export. Only build-native.ps1 certifies the final export hash.
import_marker = os.path.join(root, 'Saved', 'import-complete.json')
if os.path.isfile(import_marker):
    os.remove(import_marker)
texture_root = os.path.join(root, '..', 'TerraDrive-v1.13', 'dist', 'assets', 'terrain')
with open(os.path.join(source, 'import.json'), encoding='utf8') as stream:
    data = json.load(stream)
tools = unreal.AssetToolsHelpers.get_asset_tools()
edit = unreal.MaterialEditingLibrary
lib = unreal.EditorAssetLibrary
material_usage_readback = {}

def verify_scan_usage(m, role):
    if role not in ['scan','snowrock']:
        return
    edit.set_base_material_usage(m, unreal.MaterialUsage.MATUSAGE_NANITE, True)
    flags = {'nanite': edit.has_material_usage(m, unreal.MaterialUsage.MATUSAGE_NANITE),
             'instancedStaticMeshes': edit.has_material_usage(m, unreal.MaterialUsage.MATUSAGE_INSTANCED_STATIC_MESHES)}
    if not all(flags.values()):
        raise RuntimeError('Missing native scan material usage: ' + m.get_path_name())
    lib.save_loaded_asset(m)
    material_usage_readback[m.get_path_name()] = flags

dipped = runpy.run_path(os.path.join(root, 'Tools', 'passing-lights.py'))


def load_texture(filename, mask=False):
    if not filename:
        return None
    dest = '/Game/Textures/' + os.path.splitext(os.path.basename(filename))[0]
    texture = lib.load_asset(dest) if lib.does_asset_exist(dest) else None
    if texture is None:
        task = unreal.AssetImportTask()
        if filename.startswith('vehicle/'):
            task.filename = os.path.join(source, filename)
            with open(task.filename,'rb') as f:
                stamp = hashlib.sha256(f.read()).hexdigest()[:16]
            if not filename.endswith('_'+stamp+'.png'):
                raise RuntimeError('Mismatched vehicle artwork: ' + filename)
        elif filename.startswith('native/'):
            task.filename = os.path.join(root,'Vendor','Environment',filename[7:])
        else:
            task.filename = os.path.join(texture_root, filename)
        task.destination_path = '/Game/Textures'
        task.automated = True
        task.save = True
        tools.import_asset_tasks([task])
        if not task.imported_object_paths:
            raise RuntimeError('Texture import failed: ' + filename)
        texture = lib.load_asset(task.imported_object_paths[0])
    # The handwheel keys, switches, screens and dials share a single small
    # sheet per car. A sudden seat change cannot wait for streamed-in mips.
    if filename.startswith('vehicle/Cabin_') and not texture.get_editor_property('never_stream'):
        texture.set_editor_property('never_stream', True)
        if not lib.save_loaded_asset(texture) or not texture.get_editor_property('never_stream'):
            raise RuntimeError('Dashboard residency failed for ' + filename)
    if mask:
        texture.set_editor_property('srgb', False)
        lib.save_loaded_asset(texture)
    return texture

park_material = runpy.run_path(os.path.join(root, 'Tools', 'park-materials.py'))['park_material']

def material(name, color, roughness=.8, metallic=0, opacity=1,
             sky=False, texture=None, alpha=None, clip=.38, instance_tint=False, normal=None, rough_map=None,
             clearcoat=0, coat_roughness=.15, emissive=None, role='', rain=None):
    emissive = emissive or [0,0,0]
    dest = '/Game/Materials/' + name
    glass_key = [rain, screen['SIGNATURE']] if rain else None
    signature = hashlib.sha256(json.dumps([
        dipped['SIGNATURE'] if role in ('brake','passing') else 5 if instance_tint else 4,
        color, roughness, metallic, opacity, sky,
        texture.get_path_name() if texture else None,
        alpha.get_path_name() if alpha else None, clip,
        clearcoat, coat_roughness, emissive, role, instrument_signature if role=='instruments' else 15 if role=='mirror' else 14 if role in ('brake','lens') else 12 if role in ['scan','snowrock'] else 10, normal.get_path_name() if normal else None, rough_map.get_path_name() if rough_map else None
    ] + ([glass_key] if rain else [])).encode()).hexdigest()
    if lib.does_asset_exist(dest):
        m = lib.load_asset(dest)
        if lib.get_metadata_tag(m, 'TerraMaterialSignature') == signature:
            verify_scan_usage(m, role)
            return m
        edit.delete_all_material_expressions(m)
    else:
        m = tools.create_asset(name, '/Game/Materials', unreal.Material, unreal.MaterialFactoryNew())
    m.set_editor_property('two_sided', True)
    m.set_editor_property('blend_mode', unreal.BlendMode.BLEND_OPAQUE)
    m.set_editor_property('tangent_space_normal', True)
    coated = clearcoat > 0 and opacity >= .95 and not sky
    m.set_editor_property('use_material_attributes', coated)
    attributes = edit.create_material_expression(m, unreal.MaterialExpressionMakeMaterialAttributes, 200, 0) if coated else None
    def connect(node, prop, pin):
        if attributes:
            ok = edit.connect_material_expressions(node, '', attributes, pin)
        else:
            ok = edit.connect_material_property(node, '', prop)
        if not ok:
            raise RuntimeError('Could not connect '+name+' '+pin)
    c = edit.create_material_expression(m, unreal.MaterialExpressionConstant3Vector, -500, 0)
    c.set_editor_property('constant', unreal.LinearColor(*color, 1))
    output = c
    if texture:
        t = edit.create_material_expression(m, unreal.MaterialExpressionTextureSample, -500, 160)
        t.set_editor_property('texture', texture)
        mul = edit.create_material_expression(m, unreal.MaterialExpressionMultiply, -200, 80)
        edit.connect_material_expressions(t, 'RGB', mul, 'A')
        edit.connect_material_expressions(c, '', mul, 'B')
        output = mul
    if not sky and instance_tint:
        channels=[]
        for channel in range(3):
            node=edit.create_material_expression(m,unreal.MaterialExpressionPerInstanceCustomData,-500,-180-channel*65)
            node.set_editor_property('data_index',channel)
            node.set_editor_property('const_default_value',1.)
            channels.append(node)
        rg=edit.create_material_expression(m,unreal.MaterialExpressionAppendVector,-260,-200)
        rgb=edit.create_material_expression(m,unreal.MaterialExpressionAppendVector,-120,-160)
        edit.connect_material_expressions(channels[0],'',rg,'A')
        edit.connect_material_expressions(channels[1],'',rg,'B')
        edit.connect_material_expressions(rg,'',rgb,'A')
        edit.connect_material_expressions(channels[2],'',rgb,'B')
        # Conventional instanced meshes need vertex interpolation; direct
        # pixel-stage per-instance reads only work with Nanite in UE 5.8.
        interpolated=edit.create_material_expression(m,unreal.MaterialExpressionVertexInterpolator,-30,-140)
        if not edit.connect_material_expressions(rgb,'',interpolated,'VS'):
            raise RuntimeError('Could not interpolate instance color: '+name)
        tint=edit.create_material_expression(m,unreal.MaterialExpressionMultiply,40,0)
        edit.connect_material_expressions(output,'',tint,'A')
        edit.connect_material_expressions(interpolated,'',tint,'B')
        output=tint
    if role == 'carbon':
        position=edit.create_material_expression(m,unreal.MaterialExpressionPreSkinnedPosition,-780,80)
        weave=edit.create_material_expression(m,unreal.MaterialExpressionCustom,-450,40)
        weave.set_editor_property('code','float2 q=float2(Local.x+Local.z*.31,Local.y+Local.z*.87)*5.5;float2 cell=floor(q);float parity=fmod(cell.x+cell.y,2);float strand=sin((parity<1?q.x:q.y)*6.283185);float sheen=.58+.30*strand*strand;return float3(.028,.033,.037)*sheen;')
        weave.set_editor_property('output_type',unreal.CustomMaterialOutputType.CMOT_FLOAT3)
        item=unreal.CustomInput();item.set_editor_property('input_name','Local');weave.set_editor_property('inputs',[item])
        interpolator=edit.create_material_expression(m,unreal.MaterialExpressionVertexInterpolator,-600,100)
        if not edit.connect_material_expressions(position,'',interpolator,'VS') or not edit.connect_material_expressions(interpolator,'',weave,'Local'):raise RuntimeError('Carbon local-space interpolation failed')
        output=weave
    if role == 'snowrock':
        # Opaque snow cover follows rock orientation, with broken wind-scoured
        # edges. The original photographic atlas/normal detail remains below it.
        normal_ws=edit.create_material_expression(m,unreal.MaterialExpressionVertexNormalWS,-800,-300)
        position=edit.create_material_expression(m,unreal.MaterialExpressionWorldPosition,-800,-420)
        mask=edit.create_material_expression(m,unreal.MaterialExpressionCustom,-450,-300)
        mask.set_editor_property('code','float wind=sin(P.x*.023+P.y*.011)*sin(P.y*.037-P.z*.029);return saturate(smoothstep(.28,.76,N.z)+wind*.17-.08);')
        mask.set_editor_property('output_type',unreal.CustomMaterialOutputType.CMOT_FLOAT1)
        inputs=[]
        for pin in ['P','N']:
            item=unreal.CustomInput();item.set_editor_property('input_name',pin);inputs.append(item)
        mask.set_editor_property('inputs',inputs)
        edit.connect_material_expressions(position,'',mask,'P');edit.connect_material_expressions(normal_ws,'',mask,'N')
        white=edit.create_material_expression(m,unreal.MaterialExpressionConstant3Vector,-200,-300)
        white.set_editor_property('constant',unreal.LinearColor(.77,.83,.87,1))
        mix=edit.create_material_expression(m,unreal.MaterialExpressionLinearInterpolate,20,30)
        edit.connect_material_expressions(output,'',mix,'A');edit.connect_material_expressions(white,'',mix,'B');edit.connect_material_expressions(mask,'',mix,'Alpha')
        output=mix
    if role == 'mirror':
        # The glass retains the metallic fallback outside the cab. In the
        # driver's view the selected window supplies linear scene radiance.
        pane = edit.create_material_expression(m, unreal.MaterialExpressionTextureSampleParameter2D, -660, 520)
        pane.set_editor_property('parameter_name', 'TerraReflection')
        pane.set_editor_property('texture', lib.load_asset('/Engine/EngineResources/DefaultTexture'))
        pane.set_editor_property('sampler_type', unreal.MaterialSamplerType.SAMPLERTYPE_COLOR)
        gain = edit.create_material_expression(m, unreal.MaterialExpressionScalarParameter, -660, 760)
        gain.set_editor_property('parameter_name', 'TerraReflectionGain')
        gain.set_editor_property('default_value', 0.)
        silver = edit.create_material_expression(m, unreal.MaterialExpressionOneMinus, -390, 680)
        light = edit.create_material_expression(m, unreal.MaterialExpressionMultiply, -120, 570)
        fallback = edit.create_material_expression(m, unreal.MaterialExpressionMultiply, -120, 360)
        for src, pin, dest_node, input_name in [
                (pane, 'RGB', light, 'A'), (gain, '', light, 'B'),
                (gain, '', silver, ''), (silver, '', fallback, 'A'), (output, '', fallback, 'B')]:
            if not edit.connect_material_expressions(src, pin, dest_node, input_name):
                raise RuntimeError('Mirror material connection failed for ' + name)
        connect(light, unreal.MaterialProperty.MP_EMISSIVE_COLOR, 'EmissiveColor')
        output = fallback
    connect(output, unreal.MaterialProperty.MP_EMISSIVE_COLOR if sky else unreal.MaterialProperty.MP_BASE_COLOR, 'EmissiveColor' if sky else 'BaseColor')
    for prop, value, pin in [(unreal.MaterialProperty.MP_ROUGHNESS, roughness, 'Roughness'), (unreal.MaterialProperty.MP_METALLIC, metallic, 'Metallic')]:
        node = edit.create_material_expression(m, unreal.MaterialExpressionConstant, -180, 280)
        node.set_editor_property('r', value)
        connect(node, prop, pin)
    if coated:
        m.set_editor_property('shading_model',unreal.MaterialShadingModel.MSM_CLEAR_COAT)
        # UE keeps MP_CustomData0/1 hidden from Python. MakeMaterialAttributes
        # exposes the engine's ClearCoat/ClearCoatRoughness inputs by name.
        for pin,value in [('ClearCoat',clearcoat),('ClearCoatRoughness',coat_roughness)]:
            node=edit.create_material_expression(m,unreal.MaterialExpressionConstant,-160,340)
            node.set_editor_property('r',value)
            if not edit.connect_material_expressions(node,'',attributes,pin):
                raise RuntimeError('Could not connect '+name+' '+pin)
        if not edit.connect_material_property(attributes,'',unreal.MaterialProperty.MP_MATERIAL_ATTRIBUTES):
            raise RuntimeError('Could not connect material attributes: '+name)
    elif role == 'needles':
        m.set_editor_property('shading_model', unreal.MaterialShadingModel.MSM_TWO_SIDED_FOLIAGE)
        connect(output, unreal.MaterialProperty.MP_SUBSURFACE_COLOR, 'SubsurfaceColor')
        edit.set_base_material_usage(m, unreal.MaterialUsage.MATUSAGE_INSTANCED_STATIC_MESHES, True)
    elif not sky:
        m.set_editor_property('shading_model',unreal.MaterialShadingModel.MSM_DEFAULT_LIT)
    if role == 'instruments':
        if not texture or sky or opacity < 1:
            raise RuntimeError('An instrument face needs a printed opaque surface')
        # Bind the moving needles and numerals to one slot for the entire
        # cluster. The source atlas also supplies the printed radio keys.
        instrument = edit.create_material_expression(m, unreal.MaterialExpressionCustom, -150, 800)
        instrument.set_editor_property('output_type', unreal.CustomMaterialOutputType.CMOT_FLOAT3)
        instrument.set_editor_property('code', instrument_code)
        params = {'Ink': t, 'UV': edit.create_material_expression(
            m, unreal.MaterialExpressionTextureCoordinate, -500, 700)}
        for i, key in enumerate(('GaugeA', 'GaugeB', 'RoadSpeed', 'PanelIndex', 'GearState',
                                 'Energy', 'Charge', 'Grade', 'Bank', 'Trip', 'AirFront',
                                 'AirMiddle', 'AirRear')):
            scalar = edit.create_material_expression(m, unreal.MaterialExpressionScalarParameter, -500, 840+i*120)
            scalar.set_editor_property('parameter_name', 'Terra'+key)
            scalar.set_editor_property('default_value', 0.)
            params[key] = scalar
        inputs = []
        for key in params:
            item = unreal.CustomInput()
            item.set_editor_property('input_name', key)
            inputs.append(item)
        instrument.set_editor_property('inputs', inputs)
        for key, expr in params.items():
            if not edit.connect_material_expressions(expr, 'RGB' if key == 'Ink' else '', instrument, key):
                raise RuntimeError('Instrument connection failed on '+key)
        connect(instrument, unreal.MaterialProperty.MP_EMISSIVE_COLOR, 'EmissiveColor')
    elif not sky and (max(emissive)>0 or role in ('brake','reverse')):
        node=edit.create_material_expression(m,unreal.MaterialExpressionConstant3Vector,-160,500)
        node.set_editor_property('constant',unreal.LinearColor(*emissive,1))
        if role=='passing':
            node=dipped['lamp'](m,node)
        if role in ('brake','reverse'):
            node.set_editor_property('constant',unreal.LinearColor(.156,.00036,.00005,1) if role=='brake' else unreal.LinearColor(.85,.94,1,1))
            gain=edit.create_material_expression(m,unreal.MaterialExpressionScalarParameter,-350,550)
            gain.set_editor_property('parameter_name','TerraLamp');gain.set_editor_property('default_value',0)
            if role=='brake':
                gain=dipped['tail_gain'](m,gain)
            mul=edit.create_material_expression(m,unreal.MaterialExpressionMultiply,0,500)
            edit.connect_material_expressions(node,'',mul,'A');edit.connect_material_expressions(gain,'',mul,'B');node=mul
            if role=='brake':
                # Fine rows of prisms behind the outer lens. Use rest-pose
                # centimetres so the cells move with the lamp. Filter the
                # pattern out before it can alias into bright rows at range.
                local=edit.create_material_expression(m,unreal.MaterialExpressionPreSkinnedPosition,-935,765)
                interp=edit.create_material_expression(m,unreal.MaterialExpressionVertexInterpolator,-745,765)
                foil=edit.create_material_expression(m,unreal.MaterialExpressionCustom,-480,765)
                source=unreal.CustomInput()
                source.set_editor_property('input_name','PosCM')
                foil.set_editor_property('inputs',[source])
                foil.set_editor_property('output_type',unreal.CustomMaterialOutputType.CMOT_FLOAT1)
                foil.set_editor_property('code',"""
float2 cell = float2((PosCM.y + .37*PosCM.x)/.94, PosCM.z/.74);
float2 weight = 1 - smoothstep(.17, .50, fwidth(cell));
float2 prism = cos(cell*6.2831853)*weight;
return 1 + .14*prism.x + .23*prism.y + .15*prism.x*prism.y;
""")
                output=edit.create_material_expression(m,unreal.MaterialExpressionMultiply,140,520)
                for a,b,pin in [(local,interp,'VS'),(interp,foil,'PosCM'),(node,output,'A'),(foil,output,'B')]:
                    if not edit.connect_material_expressions(a,'',b,pin):
                        raise RuntimeError('Could not bind rear lamp prisms '+pin)
                node=output
        connect(node,unreal.MaterialProperty.MP_EMISSIVE_COLOR,'EmissiveColor')
    if normal:
        normal.set_editor_property('srgb',False)
        normal.set_editor_property('compression_settings',unreal.TextureCompressionSettings.TC_NORMALMAP)
        normal.set_editor_property('flip_green_channel',True);lib.save_loaded_asset(normal)
        sample=edit.create_material_expression(m,unreal.MaterialExpressionTextureSample,-450,700)
        sample.set_editor_property('texture',normal);sample.set_editor_property('sampler_type',unreal.MaterialSamplerType.SAMPLERTYPE_NORMAL)
        connect(sample,unreal.MaterialProperty.MP_NORMAL,'Normal')
    if rough_map:
        rough_map.set_editor_property('srgb',False);lib.save_loaded_asset(rough_map)
        sample=edit.create_material_expression(m,unreal.MaterialExpressionTextureSample,-450,850)
        sample.set_editor_property('texture',rough_map);sample.set_editor_property('sampler_type',unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR)
        edit.connect_material_property(sample,'G',unreal.MaterialProperty.MP_ROUGHNESS)
    if sky:
        m.set_editor_property('shading_model', unreal.MaterialShadingModel.MSM_UNLIT)
        m.set_editor_property('is_sky', True)
    if role == 'unfitted':
        # Removed hardware contributes neither opaque depth nor a shadow.
        m.set_editor_property('blend_mode', unreal.BlendMode.BLEND_MASKED)
        m.set_editor_property('opacity_mask_clip_value', .5)
        mask = edit.create_material_expression(m, unreal.MaterialExpressionConstant, -450, 720)
        mask.set_editor_property('r', 0.)
        connect(mask, unreal.MaterialProperty.MP_OPACITY_MASK, 'OpacityMask')
    elif alpha:
        m.set_editor_property('blend_mode', unreal.BlendMode.BLEND_MASKED)
        m.set_editor_property('opacity_mask_clip_value', clip)
        mask = edit.create_material_expression(m, unreal.MaterialExpressionTextureSample, -500, 450)
        separate_scan_grass = role=='scan' and alpha.get_name()=='grass_medium_01_alpha_1k'
        if separate_scan_grass:
            # The authored opacity map is grayscale, so use R rather than its
            # constant alpha channel. Keep the original16-bitPNG unchanged.
            alpha.set_editor_property('srgb',False)
            alpha.set_editor_property('compression_settings',unreal.TextureCompressionSettings.TC_MASKS)
            lib.save_loaded_asset(alpha)
        mask.set_editor_property('texture', alpha)
        mask.set_editor_property('sampler_type',unreal.MaterialSamplerType.SAMPLERTYPE_MASKS if separate_scan_grass else unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR)
        edit.connect_material_property(mask,'R' if separate_scan_grass else ('A' if role=='scan' else 'R'),unreal.MaterialProperty.MP_OPACITY_MASK)
        if separate_scan_grass:
            unreal.log('TERRA_SCAN_GRASS_OPACITY_READY material='+name+' texture='+alpha.get_path_name()+' channel=R clip='+str(clip))
    elif opacity < .95:
        m.set_editor_property('blend_mode', unreal.BlendMode.BLEND_TRANSLUCENT)
        if role in ('glass','lens','mudwater'):
            m.set_editor_property('translucency_lighting_mode',unreal.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING)
            m.set_editor_property('screen_space_reflections',True)
        node = edit.create_material_expression(m, unreal.MaterialExpressionConstant, -180, 400)
        node.set_editor_property('r', opacity)
        if role in ('glass','lens'):
            fresnel=edit.create_material_expression(m,unreal.MaterialExpressionFresnel,-500,500)
            fresnel.set_editor_property('exponent',5.)
            fresnel.set_editor_property('base_reflect_fraction',.04)
            rim=edit.create_material_expression(m,unreal.MaterialExpressionMultiply,-240,520)
            # A clear lamp cover has a bright rim at grazing angles but must
            # leave enough transmission to see the actual reflector.
            rim.set_editor_property('const_b',min(.40,1.-opacity) if role=='lens' else .68-opacity*.5)
            edit.connect_material_expressions(fresnel,'',rim,'A')
            result=edit.create_material_expression(m,unreal.MaterialExpressionAdd,-60,500)
            edit.connect_material_expressions(node,'',result,'A')
            edit.connect_material_expressions(rim,'',result,'B')
            if rain:
                screen['bind'](m, rain, load_texture, result)
            else:
                edit.connect_material_property(result,'',unreal.MaterialProperty.MP_OPACITY)
        elif role == 'mudwater':
            uv=edit.create_material_expression(m,unreal.MaterialExpressionTextureCoordinate,-700,500)
            fade=edit.create_material_expression(m,unreal.MaterialExpressionCustom,-460,500)
            fade.set_editor_property('code','return smoothstep(0.0,1.0,UV.x);')
            fade.set_editor_property('output_type',unreal.CustomMaterialOutputType.CMOT_FLOAT1)
            pin=unreal.CustomInput();pin.set_editor_property('input_name','UV');fade.set_editor_property('inputs',[pin])
            edit.connect_material_expressions(uv,'',fade,'UV')
            result=edit.create_material_expression(m,unreal.MaterialExpressionMultiply,-80,500)
            edit.connect_material_expressions(node,'',result,'A');edit.connect_material_expressions(fade,'',result,'B')
            edit.connect_material_property(result,'',unreal.MaterialProperty.MP_OPACITY)
        else:
            edit.connect_material_property(node, '', unreal.MaterialProperty.MP_OPACITY)
    if role == 'wiper':
        screen['bind'](m, rain, load_texture, None)
    edit.set_base_material_usage(m, unreal.MaterialUsage.MATUSAGE_INSTANCED_STATIC_MESHES, True)
    verify_scan_usage(m, role)
    lib.set_metadata_tag(m, 'TerraMaterialSignature', signature)
    edit.recompile_material(m)
    lib.save_loaded_asset(m)
    return m

with open(os.path.join(root, 'Tools', 'instruments.ush'), encoding='utf8') as cluster:
    instrument_code = cluster.read()
screen = runpy.run_path(os.path.join(root, 'Tools', 'windscreen-materials.py'))
instrument_signature = hashlib.sha256(instrument_code.encode()).hexdigest()
materials = {}
# The former mudwater role retains its original UV fade for old exports.
standing = runpy.run_path(os.path.join(root, 'Tools', 'standing-water.py'))
for d in data['materials']:
    if d.get('role') in ('meadowStem', 'ridge'):
        materials[d['id']] = park_material(d['id'], d['role'], load_texture)
        continue
    color = [c*t for c, t in zip(d['color'], d.get('vertexTint', [1, 1, 1]))]
    if d.get('role') in ('siltwater','marshwater'):
        materials[d['id']] = standing['build'](d)
        continue
    materials[d['id']] = material(d['id'], color, d['roughness'], d['metallic'], d['opacity'],
        texture=load_texture(d.get('diffuse')), alpha=load_texture(d.get('alpha'), True),normal=load_texture(d.get('normal')),rough_map=load_texture(d.get('roughMap'),True),
        clip=d.get('alphaTest') or .38, instance_tint=d.get('instanceTint',False),
        clearcoat=d.get('clearcoat',0),coat_roughness=d.get('coatRoughness',.15),
        emissive=d.get('emissive'),role=d.get('role',''),rain=d.get('rain'))
    if d.get('rain'):
        screen['check'](materials[d['id']], d['role'], d['rain'])
texture_names = {'dirt':'forest_ground_04_diff_2k.jpg', 'asphalt':'asphalt_02_diff_1k.jpg',
    'mud':'brown_mud_02_diff_2k.jpg', 'wetland':'brown_mud_02_diff_2k.jpg',
    'rock':'mossy_rock_diff_1k.jpg', 'sand':'sand_03_diff_1k.jpg'}
terrain_script = os.path.join(root, 'Tools', 'terrain-materials.py')
with open(terrain_script, encoding='utf8') as terrain_stream:
    exec(compile(terrain_stream.read(), terrain_script, 'exec'), globals())
for name, color in [('mud',[.19,.12,.07]), ('water',[.40,.60,.68]), ('snow',[.90,.95,1]), ('sand',[.69,.50,.26]), ('stone',[.28,.26,.21]), ('grass',[.19,.25,.065])]:
    material('Spray_'+name, color, .3 if name == 'water' else .94)
material('M_Sky', [.38,.58,.78], sky=True)
runpy.run_path(os.path.join(root,'Tools','sky-material.py'))['install_dome'](root, data)
runpy.run_path(os.path.join(root,'Tools','rain-volume.py'))['rain_material']()
exec(compile(open(os.path.join(root,'Tools','tire-mark-materials.py'),encoding='utf8').read(),'tire-mark-materials.py','exec'),globals())
body_ground_script = os.path.join(root, 'Tools', 'body-ground-material.py')
# This self-contained script uses a local variable named material. Keep its
# globals isolated from this importer's material() factory and asset tables.
exec(compile(open(body_ground_script, encoding='utf8').read(), body_ground_script, 'exec'),
     {'__name__': '__terra_body_ground__', '__file__': body_ground_script})
if not callable(material):
    raise RuntimeError('A material helper replaced the importer material factory')
material('Native_Unfitted', [0,0,0], role='unfitted')
material('Native_SuspensionSteel',[.035,.05,.055],.48,.72)
material('Native_PortalSpring',[.48,.009,.006],.33,.32)
material('Native_RunningGearRubber',[.012,.016,.018],.86,.02)
material('Native_Chrome',[.45,.53,.57],.25,.88)
material('Native_GlassFracture',[.38,.45,.49],.19,.12,.74,role='glass')
exec(compile(open(os.path.join(root,'Tools','automotive-materials.py'),encoding='utf8').read(),'automotive-materials.py','exec'),globals())

exec(compile(open(os.path.join(root,'Tools','close-rocks.py'),encoding='utf8').read(),'close-rocks.py','exec'))
runpy.run_path(os.path.join(root, 'Tools', 'body-weather.py'))
carcass_recipe = runpy.run_path(os.path.join(root, 'Tools', 'tire-carcass-materials.py'))
carcass_slots = carcass_recipe['build_tire_carcass_materials'](data)
bind_mesh_materials = carcass_recipe['bind_mesh_materials']
for i, asset in enumerate(data['assets']):
    # A fresh commandlet per small group bounds Interchange/MeshDescription
    # working memory on 16 GB machines. Finalization runs only in the last group.
    batch_start = int(os.environ.get('TERRA_IMPORT_START', '0'))
    batch_end = int(os.environ.get('TERRA_IMPORT_END', str(len(data['assets']))))
    if not batch_start <= i < batch_end:
        continue
    dest = '/Game/Meshes/' + asset['name']
    mesh = lib.load_asset(dest) if lib.does_asset_exist(dest) else None
    if mesh and (lib.get_metadata_tag(mesh, 'TerraMeshSchema') != str(data['meshSchema']) or
                 lib.get_metadata_tag(mesh, 'TerraMeshHash') != asset.get('sha256','') or
                 (asset['name'].startswith('scan_native_') and lib.get_metadata_tag(mesh,'TerraRockClosure')!='closed-scan-v3:'+asset['sha256'])):
        mesh = None
    if mesh is None:
        task = unreal.AssetImportTask()
        task.filename = os.path.join(source, asset['name']+'.obj')
        task.destination_path = '/Game/Meshes'
        task.destination_name = asset['name']
        task.automated = True
        task.save = True
        task.replace_existing = True
        options = unreal.FbxImportUI()
        options.import_mesh = True
        options.import_materials = False
        options.import_textures = False
        options.import_as_skeletal = False
        options.mesh_type_to_import = unreal.FBXImportType.FBXIT_STATIC_MESH
        options.static_mesh_import_data.combine_meshes = True
        options.static_mesh_import_data.import_uniform_scale = 1.
        options.static_mesh_import_data.convert_scene = False
        options.static_mesh_import_data.convert_scene_unit = False
        options.static_mesh_import_data.normal_import_method = unreal.FBXNormalImportMethod.FBXNIM_IMPORT_NORMALS
        options.static_mesh_import_data.generate_lightmap_u_vs = False
        task.options = options
        tools.import_asset_tasks([task])
        if not task.imported_object_paths:
            raise RuntimeError('Import failed: ' + asset['name'])
        mesh = lib.load_asset(task.imported_object_paths[0])
    is_tire = carcass_recipe['TIRE_ASSET'].search(asset['name']) is not None
    changed_materials = bind_mesh_materials(mesh, asset, carcass_slots if is_tire else materials)
    # Impact dents copy the selected vehicle's render mesh once, on the first
    # damaging contact. Keep CPU vertex data for bodies only, not scenery.
    if asset['name'].endswith('_body'):
        # Setting an already-true editor property can rebuild unchanged bodies.
        if not mesh.get_editor_property('allow_cpu_access'):
            mesh.set_editor_property('allow_cpu_access', True)
        if not mesh.get_editor_property('allow_cpu_access'):
            raise RuntimeError('Damage mesh CPU data unavailable: ' + asset['name'])
    body = mesh.get_editor_property('body_setup')
    if (asset['name'] in ['scan_mountainside_0','scan_boulder_01_0'] or asset['name'].startswith('scan_native_')) and lib.get_metadata_tag(mesh,'TerraNaniteRevision')!='1':
        # The editor subsystem is not instantiated in Python commandlets.
        # Editor property writes run the mesh's property-change/build path.
        nanite=mesh.get_editor_property('nanite_settings')
        nanite.set_editor_property('enabled',True)
        nanite.set_editor_property('fallback_relative_error',0.)
        nanite.set_editor_property('fallback_percent_triangles',1.)
        mesh.set_editor_property('nanite_settings',nanite)
        if body:body.set_editor_property('double_sided_geometry',True)
        lib.set_metadata_tag(mesh,'TerraNaniteRevision','1')
    if body and body.get_editor_property('collision_trace_flag') != unreal.CollisionTraceFlag.CTF_USE_COMPLEX_AS_SIMPLE:
        body.set_editor_property('collision_trace_flag', unreal.CollisionTraceFlag.CTF_USE_COMPLEX_AS_SIMPLE)
    lib.set_metadata_tag(mesh, 'TerraMeshSchema', str(data['meshSchema']))
    lib.set_metadata_tag(mesh, 'TerraMeshHash', asset.get('sha256',''))
    saved = lib.save_loaded_asset(mesh, only_if_is_dirty=not changed_materials)
    if changed_materials and not saved:
        raise RuntimeError('Cannot save material bindings: ' + asset['name'])
    if asset['name'].endswith('_body'):
        needed = {m['id'] for m in data['materials'] if m['id'] in asset['slots'] and
                  m.get('role') in ('wiper', 'wheelLiner')}
        if needed:
            carcass_recipe['verify_body_finishes'](mesh, asset, materials, needed)
        unreal.log('TERRA_BODY_BIND ' + asset['name'] + ' ' + ' '.join(sorted(needed)))
    if asset['name'].startswith('scan_native_'):
        close_rock_mesh(mesh,asset['sha256'])
        configure_boulder_collision(mesh,asset['sha256'])
        for slot in mesh.get_editor_property('static_materials'):
            if slot.material_interface.get_editor_property('blend_mode') != unreal.BlendMode.BLEND_OPAQUE:
                raise RuntimeError('A boulder material is not opaque: '+asset['name'])
    unreal.log('TERRA_IMPORT %d/%d %s' % (i+1, len(data['assets']), asset['name']))
    mesh = None
    task = None
    unreal.SystemLibrary.collect_garbage()

if batch_end < len(data['assets']):
    unreal.log('TERRA_IMPORT_BATCH_COMPLETE %d:%d' % (batch_start, batch_end))
    with open(os.path.join(root, 'Saved', 'import-batch-%d.json' % batch_start), 'w', encoding='utf8') as stream:
        json.dump({'start':batch_start,'end':batch_end,'complete':True},stream)

else:
    exec(compile(open(os.path.join(root,'Tools','import-fab.py'),encoding='utf8').read(),'import-fab.py','exec'),globals())
    # Release mesh/material working objects before saving the proving ground.
    materials.clear()
    unreal.SystemLibrary.collect_garbage()
    level = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    if lib.does_asset_exist('/Game/Maps/ProvingGround'):
        ok = level.load_level('/Game/Maps/ProvingGround')
    else:
        ok = level.new_level('/Game/Maps/ProvingGround')
    if not ok or not level.save_current_level():
        raise RuntimeError('Could not create/load/save ProvingGround')
    lib.save_directory('/Game', only_if_is_dirty=True, recursive=True)
    with open(os.path.join(root, 'Saved', 'material-usage-readback.json'), 'w', encoding='utf8') as stream:
        json.dump({'scanMaterials': material_usage_readback, 'complete': True}, stream, indent=2)
    # The per-batch automotive report describes available instances. Only
    # after every batch can we inspect all saved stock and clearance bodies.
    records = {r['id']: r for r in data['materials']}
    cabin_bindings = {}
    for asset in data['assets']:
        name = asset['name']
        if not name.endswith('_body'):
            continue
        mesh = lib.load_asset('/Game/Meshes/' + name)
        if not mesh or lib.get_metadata_tag(mesh, 'TerraMeshHash') != asset['sha256']:
            raise RuntimeError('Missing or stale imported body: ' + name)
        cabin_bindings[name] = cabin_recipe['read_body_bindings'](mesh, asset, records, carcass_recipe, edit)
        mesh = None
        unreal.SystemLibrary.collect_garbage()
    with open(import_marker, 'w', encoding='utf8') as stream:
        json.dump({'meshes':len(data['assets']), 'meshSchema':data['meshSchema'],
            'damageCpuBodies':list(cabin_bindings), 'cabinBindings':cabin_bindings,
            'map':'/Game/Maps/ProvingGround', 'complete':True}, stream)
    unreal.log('TERRA_IMPORT_COMPLETE')
