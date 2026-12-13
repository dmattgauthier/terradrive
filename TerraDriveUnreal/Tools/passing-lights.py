"""Build the dipped-beam projection and isolate tail lights from the centre stop."""
import hashlib
import os
import unreal

edit = unreal.MaterialEditingLibrary
lib = unreal.EditorAssetLibrary
tools = unreal.AssetToolsHelpers.get_asset_tools()
with open(os.path.join(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir()),
                       'Tools', 'passing-lights.py'), 'rb') as stream:
    SIGNATURE = hashlib.sha256(stream.read()).hexdigest()


def feed(source, dest, pin):
    if not edit.connect_material_expressions(source, '', dest, pin):
        raise RuntimeError('Lamp connection failed at ' + pin)


def scalar(m, name, x, y):
    value = edit.create_material_expression(m, unreal.MaterialExpressionScalarParameter, x, y)
    value.set_editor_property('parameter_name', name)
    value.set_editor_property('default_value', 0.)
    return value


def optical(m, code, values, x, y):
    fn = edit.create_material_expression(m, unreal.MaterialExpressionCustom, x, y)
    inputs = []
    for name in values:
        pin = unreal.CustomInput()
        pin.set_editor_property('input_name', name)
        inputs.append(pin)
    fn.set_editor_property('inputs', inputs)
    fn.set_editor_property('output_type', unreal.CustomMaterialOutputType.CMOT_FLOAT1)
    fn.set_editor_property('code', code)
    for name, value in values.items():
        feed(value, fn, name)
    return fn


def local_direction(m, expression, y):
    source = edit.create_material_expression(m, expression, -1200, y)
    local = edit.create_material_expression(m, unreal.MaterialExpressionTransform, -970, y)
    local.set_editor_property('transform_source_type',
                              unreal.MaterialVectorCoordTransformSource.TRANSFORMSOURCE_WORLD)
    local.set_editor_property('transform_type', unreal.MaterialVectorCoordTransform.TRANSFORM_LOCAL)
    feed(source, local, '')
    return local


def tail_gain(m, brake):
    position = edit.create_material_expression(m, unreal.MaterialExpressionPreSkinnedPosition, -1180, 940)
    point = edit.create_material_expression(m, unreal.MaterialExpressionVertexInterpolator, -980, 940)
    feed(position, point, 'VS')
    # A high centre stop lamp cannot double as a night-time position lamp.
    # Approximate a broad horizontal field around the car's rear axis. A
    # small lobe follows each molded facet, so ribbing survives braking.
    code = """
float hi = max(StopLevel, TailLevel * smoothstep(28.,32.,abs(PosCM.y)));
float3 eye = normalize(ToEye);
float3 facet = normalize(Facet);
float h2 = (eye.y*eye.y) / (.166*.166);
float v2 = (eye.z*eye.z) / (.135*.135);
float field = .32 + .68*saturate(-eye.x) / (1. + h2*h2 + v2);
float3 delta = reflect(float3(1,0,0),facet) - eye;
float glint = exp2(-8.*dot(delta,delta));
return hi * field * (.52 + .48*glint);
"""
    return optical(m, code, {
        'StopLevel': brake,
        'TailLevel': scalar(m, 'TerraTail', -980, 1110),
        'PosCM': point,
        'ToEye': local_direction(m, unreal.MaterialExpressionCameraVectorWS, 1360),
        'Facet': local_direction(m, unreal.MaterialExpressionPixelNormalWS, 1610)
    }, -480, 1040)


def lamp(m, colour):
    mul = edit.create_material_expression(m, unreal.MaterialExpressionMultiply, 0, 500)
    feed(colour, mul, 'A')
    feed(scalar(m, 'TerraLamp', -365, 695), mul, 'B')
    return mul


def beam(left):
    name = 'Native_DippedLeft' if left else 'Native_DippedRight'
    path = '/Game/Materials/' + name
    if lib.does_asset_exist(path):
        m = lib.load_asset(path)
        if lib.get_metadata_tag(m, 'TerraBeam') == SIGNATURE:
            return
        edit.delete_all_material_expressions(m)
    else:
        m = tools.create_asset(name, '/Game/Materials', unreal.Material, unreal.MaterialFactoryNew())
    m.set_editor_property('material_domain', unreal.MaterialDomain.MD_LIGHT_FUNCTION)
    m.set_editor_property('shading_model', unreal.MaterialShadingModel.MSM_UNLIT)
    uv = edit.create_material_expression(m, unreal.MaterialExpressionTextureCoordinate, -720, 0)
    # UE maps local Z and Y to U and V respectively. The function contains
    # angular distribution only. UE supplies distance falloff and shadows.
    code = """
float2 slope = (UVs - .5) * 1.400415; // twice tan(35 degrees)
float side = SHOULDERSIGN * slope.y;
float rise = slope.x;
float shoulder = smoothstep(0., .086, side);
float cutoffRise = -.010 + shoulder*.008;
float edge = 1.-smoothstep(cutoffRise-.006, cutoffRise+.004, rise);
float2 reach = float2((side-.023)/.122, (rise+.034)/.046);
float2 fill = float2((side-.062)/.365, (rise+.109)/.100);
float2 verge = float2((side-.22)/.213, (rise+.061)/.050);
return edge * saturate(.86*exp2(-dot(reach,reach)) + .19*exp2(-dot(fill,fill))
       + .16*exp2(-dot(verge,verge))) * smoothstep(-.38,-.07,rise);
""".replace('SHOULDERSIGN', '-1.' if left else '1.')
    fn = optical(m, code, {'UVs': uv}, -310, 0)
    if not edit.connect_material_property(fn, '', unreal.MaterialProperty.MP_EMISSIVE_COLOR):
        raise RuntimeError('No output on ' + path)
    lib.set_metadata_tag(m, 'TerraBeam', SIGNATURE)
    edit.recompile_material(m)
    if not lib.save_loaded_asset(m):
        raise RuntimeError('Could not save ' + path)


for is_left in (False, True):
    beam(is_left)
