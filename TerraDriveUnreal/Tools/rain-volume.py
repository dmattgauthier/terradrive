"""Build the local streak volume material once per shader recipe."""
import hashlib
from pathlib import Path
import unreal


def rain_material():
    name = 'M_TerraRain'
    code = Path(__file__).with_name('rain-volume.ush').read_text(encoding='utf8')
    signature = hashlib.sha256(Path(__file__).read_bytes() + code.encode('utf8')).hexdigest()
    lib, edit = unreal.EditorAssetLibrary, unreal.MaterialEditingLibrary
    target = '/Game/Materials/' + name
    if lib.does_asset_exist(target):
        mat = lib.load_asset(target)
        if lib.get_metadata_tag(mat, 'TerraRainRecipe') == signature:
            return
        edit.delete_all_material_expressions(mat)
    else:
        mat = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
            name, '/Game/Materials', unreal.Material, unreal.MaterialFactoryNew())
    mat.set_editor_property('two_sided', True)
    mat.set_editor_property('shading_model', unreal.MaterialShadingModel.MSM_UNLIT)
    mat.set_editor_property('blend_mode', unreal.BlendMode.BLEND_TRANSLUCENT)

    def expression(kind, x, y):
        return edit.create_material_expression(mat, kind, x, y)

    def parameter(key, y, scalar=False):
        kind = unreal.MaterialExpressionScalarParameter if scalar else unreal.MaterialExpressionVectorParameter
        node = expression(kind, -1010, y)
        node.set_editor_property('parameter_name', key)
        return node

    def formula(source, y, output, **inputs):
        node = expression(unreal.MaterialExpressionCustom, -540, y)
        node.set_editor_property('code', source)
        node.set_editor_property('output_type', output)
        pins = []
        for key in inputs:
            pin = unreal.CustomInput()
            pin.set_editor_property('input_name', key)
            pins.append(pin)
        node.set_editor_property('inputs', pins)
        for key, term in inputs.items():
            if not edit.connect_material_expressions(term, '', node, key):
                raise RuntimeError('Missing rain input ' + key)
        return node

    uv = expression(unreal.MaterialExpressionTextureCoordinate, -1010, 0)
    props = expression(unreal.MaterialExpressionTextureCoordinate, -1010, 155)
    props.set_editor_property('coordinate_index', 1)
    world = expression(unreal.MaterialExpressionWorldPosition, -1010, 300)
    eye = expression(unreal.MaterialExpressionCameraPositionWS, -1010, 460)
    timer = expression(unreal.MaterialExpressionTime, -1010, 590)
    drive = parameter('ViewSpeed', 710)
    centre = parameter('CarCentre', 890)
    extent = parameter('CarRadius', 1090)
    rain = parameter('TerraStorm', -220, True)
    offset = formula(code, 270, unreal.CustomMaterialOutputType.CMOT_FLOAT3,
                     Corner=uv, Properties=props, Position=world, Observer=eye,
                     Seconds=timer, ViewSpeed=drive, CarCentre=centre, CarRadius=extent)
    opacity = formula("""
float radial = saturate(1.-Corner.x*Corner.x);
float pulse = 1.-smoothstep(.54,1.,abs(Corner.y));
float shimmer = .88+.12*cos(6.28318*(1.4*Corner.y + Properties.y));
float gain = lerp(.045,.22,Properties.y);
gain *= 1.-.53*smoothstep(370.,1220.,length(Position-Observer));
gain *= 1./(1.+.0003*length(ViewSpeed));
return gain * radial * pulse * shimmer * Cover;
""", -225, unreal.CustomMaterialOutputType.CMOT_FLOAT1, Corner=uv, Properties=props, Cover=rain,
                      ViewSpeed=drive, Position=world, Observer=eye)
    soften = expression(unreal.MaterialExpressionDepthFade, -275, -225)
    soften.set_editor_property('fade_distance_default', 7.)
    if not edit.connect_material_expressions(opacity, '', soften, 'Opacity'):
        raise RuntimeError('Missing contact fade')
    tint = expression(unreal.MaterialExpressionConstant3Vector, -270, -415)
    tint.set_editor_property('constant', unreal.LinearColor(.362, .434, .54, 1))
    prop = unreal.MaterialProperty
    for term, slot in [(offset, prop.MP_WORLD_POSITION_OFFSET), (soften, prop.MP_OPACITY), (tint, prop.MP_EMISSIVE_COLOR)]:
        if not edit.connect_material_property(term, '', slot):
            raise RuntimeError('Missing rain property ' + str(slot))
    lib.set_metadata_tag(mat, 'TerraRainRecipe', signature)
    edit.recompile_material(mat)
    lib.save_loaded_asset(mat)
