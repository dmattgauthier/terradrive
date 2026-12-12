"""Build the two standing-water parents, including the ground contact fade."""
import hashlib
from pathlib import Path
import unreal


def build(record):
    script = Path(__file__)
    code = script.with_name('standing-water.ush').read_text(encoding='utf8')
    silt = record['role'] == 'siltwater'
    target = '/Game/Materials/' + record['id']
    signature = hashlib.sha256(script.read_bytes() + code.encode('utf8') + bytes([silt])).hexdigest()
    lib, edit = unreal.EditorAssetLibrary, unreal.MaterialEditingLibrary
    props, output = unreal.MaterialProperty, unreal.CustomMaterialOutputType
    if lib.does_asset_exist(target):
        mat = lib.load_asset(target)
        if lib.get_metadata_tag(mat, 'TerraMaterialSignature') == signature:
            return mat
        edit.delete_all_material_expressions(mat)
    else:
        mat = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
            record['id'], '/Game/Materials', unreal.Material, unreal.MaterialFactoryNew())
    mat.set_editor_property('two_sided', True)
    mat.set_editor_property('use_material_attributes', False)
    mat.set_editor_property('tangent_space_normal', False)
    mat.set_editor_property('shading_model', unreal.MaterialShadingModel.MSM_DEFAULT_LIT)
    mat.set_editor_property('blend_mode', unreal.BlendMode.BLEND_TRANSLUCENT)
    mat.set_editor_property('translucency_lighting_mode',
                            unreal.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING)
    mat.set_editor_property('screen_space_reflections', True)
    edit.set_base_material_usage(mat, unreal.MaterialUsage.MATUSAGE_INSTANCED_STATIC_MESHES, True)

    def expression(kind, x, y):
        return edit.create_material_expression(mat, kind, x, y)

    def constant(n, y):
        value = expression(unreal.MaterialExpressionConstant, -910, y)
        value.set_editor_property('r', n)
        return value

    def formula(source, x, y, scalar=False, **args):
        term = expression(unreal.MaterialExpressionCustom, x, y)
        term.set_editor_property('code', source)
        term.set_editor_property('output_type', output.CMOT_FLOAT1 if scalar else output.CMOT_FLOAT3)
        pins = []
        for name in args:
            pin = unreal.CustomInput()
            pin.set_editor_property('input_name', name)
            pins.append(pin)
        term.set_editor_property('inputs', pins)
        for name, node in args.items():
            if not edit.connect_material_expressions(node, '', term, name):
                raise RuntimeError('Missing liquid input ' + name)
        return term

    def parameter(kind, name, y):
        node = expression(kind, -1860, y)
        node.set_editor_property('parameter_name', name)
        return node

    # DepthFade supplies the optical path through liquid in cm, up to the
    # first opaque surface, including dirt, the chassis or an entering wheel.
    depth = expression(unreal.MaterialExpressionDepthFade, -1170, -710)
    depth.set_editor_property('fade_distance_default', 100.)
    rain = parameter(unreal.MaterialExpressionScalarParameter, 'RainAmount', -540)
    params = dict(WorldXY=expression(unreal.MaterialExpressionWorldPosition, -1320, -390),
                  OpticalDepth=depth, Rain=rain, Clock=expression(unreal.MaterialExpressionTime, -1320, -240),
                  Silt=constant(float(silt), -80))
    for key, count in [('Hub', 6), ('Flow', 6), ('Stamp', 12), ('Pulse', 12)]:
        for i in range(count):
            name = key + str(i)
            params[name] = parameter(unreal.MaterialExpressionVectorParameter, name, 134*len(params))
    ripples = formula(code, -760, 0, **params)
    normal = formula('return normalize(float3(-Field.xy,1.));', -360, -200, Field=ripples)
    roughness = formula('return .085 + Wet*.092 + Field.z*.29 + Silt*.041;',
                        -360, 0, True, Field=ripples, Wet=rain, Silt=params['Silt'])
    albedo = formula("""
float3 water = lerp(float3(.038,.087,.065),float3(.116,.068,.033),Silt);
float3 cream = lerp(float3(.62,.71,.66),float3(.41,.31,.182),Silt);
return lerp(water*(1.0-.37*Depth),cream,saturate(Field.z*1.1));
""", -360, 200, Field=ripples, Silt=params['Silt'], Depth=depth)
    # Single-pass transmission with different extinction in the two basins.
    alpha = formula("""
float oblique=pow(1.-saturate(abs(dot(ViewDir,N))),5.);
float absorption=1.-exp(-Depth*lerp(2.18,5.68,Silt));
float mixAlpha=lerp(.08,.89,absorption)+.22*oblique+Field.z*.45;
return min(.97,mixAlpha)*smoothstep(0.,.022,Depth);
""", -360, 420, True, Field=ripples, Silt=params['Silt'], Depth=depth, N=normal,
                    ViewDir=expression(unreal.MaterialExpressionCameraVectorWS, -930, -440))
    # UE's dielectric specular parameter scales normal-incidence reflectance
    # by .08. A water-air boundary is close to .0204 at normal incidence.
    for node, slot in [(albedo, props.MP_BASE_COLOR), (constant(.255, -230), props.MP_SPECULAR),
                       (roughness, props.MP_ROUGHNESS), (normal, props.MP_NORMAL), (alpha, props.MP_OPACITY)]:
        if not edit.connect_material_property(node, '', slot):
            raise RuntimeError('Missing liquid property ' + str(slot))
    lib.set_metadata_tag(mat, 'TerraMaterialSignature', signature)
    edit.recompile_material(mat)
    lib.save_loaded_asset(mat)
    unreal.log('TERRA_BASIN_MATERIAL ' + record['role'] + ' ' + signature)
    return mat
