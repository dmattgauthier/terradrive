"""Generate the cover and mountain materials with separate cache keys."""
import hashlib
from pathlib import Path
import unreal


def park_material(name, role, load_texture):
    blade = role == 'meadowStem'
    shader_text = '' if blade else Path(__file__).with_name('ridge-horizon.ush').read_text(encoding='utf8')
    lib, edit = unreal.EditorAssetLibrary, unreal.MaterialEditingLibrary
    path = '/Game/Materials/' + name
    with open(__file__, 'rb') as recipe:
        digest = hashlib.sha256(recipe.read() + (role + shader_text).encode('utf8')).hexdigest()
    if lib.does_asset_exist(path):
        material = lib.load_asset(path)
        if lib.get_metadata_tag(material, 'TerraMaterialSignature') == digest:
            return material
        edit.delete_all_material_expressions(material)
    else:
        material = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
            name, '/Game/Materials', unreal.Material, unreal.MaterialFactoryNew())
    material.set_editor_property('blend_mode', unreal.BlendMode.BLEND_OPAQUE)
    material.set_editor_property('two_sided', True)
    material.set_editor_property('use_material_attributes', False)
    material.set_editor_property('shading_model', unreal.MaterialShadingModel.MSM_TWO_SIDED_FOLIAGE if blade
                                 else unreal.MaterialShadingModel.MSM_DEFAULT_LIT)

    def connect(node, target):
        if not edit.connect_material_property(node, '', target):
            raise RuntimeError('Cannot bind park ' + str(target))

    def expression(node, x, y):
        return edit.create_material_expression(material, node, x, y)

    def shader(y, source, **terms):
        node = expression(unreal.MaterialExpressionCustom, -480, y)
        node.set_editor_property('code', source)
        node.set_editor_property('output_type', unreal.CustomMaterialOutputType.CMOT_FLOAT3)
        args = []
        for key in terms:
            pin = unreal.CustomInput()
            pin.set_editor_property('input_name', key)
            args.append(pin)
        node.set_editor_property('inputs', args)
        for key, term in terms.items():
            if not edit.connect_material_expressions(term, '', node, key):
                raise RuntimeError('Cannot supply park ' + key)
        return node

    world = expression(unreal.MaterialExpressionWorldPosition, -900, 0)
    props = unreal.MaterialProperty
    if blade:
        uv = expression(unreal.MaterialExpressionTextureCoordinate, -900, 210)
        camera = expression(unreal.MaterialExpressionCameraPositionWS, -900, 440)
        clock = expression(unreal.MaterialExpressionTime, -900, 610)
        # OBJ V is inverted by the translator. Unbent height is stored in metres.
        base = shader(-110, """
float blade = saturate(1. - UV.y);
float colony = sin(W.x * .0029 + W.y * .0041) + .54 * sin(W.x * .024 - W.y * .013);
float tone = UV.x + colony * .155;
float3 green = lerp(float3(.048,.092,.025),float3(.139,.174,.035),smoothstep(.07,.58,tone));
float3 aged = lerp(green,float3(.28,.204,.086),smoothstep(.52,.88,tone));
float3 grains = lerp(float3(.23,.138,.069),float3(.43,.33,.17),saturate((UV.x-.83)*7.6));
float3 paint = lerp(aged,grains,smoothstep(.81,.838,UV.x));
return paint * (.39 + .80 * smoothstep(.0,.195,blade)) * (.98 + .07 * colony);
""", W=world, UV=uv)
        connect(base, props.MP_BASE_COLOR)
        connect(base, props.MP_SUBSURFACE_COLOR)
        offset = shader(380, """
float h = saturate(1. - UV.y);
float ripple = .65 * sin(dot(W.xy,float2(.017,.009))-Clock*2.9)
                 + .34 * sin(dot(W.xy,float2(.042,-.013))-Clock*4.3);
float gust = .8 + .62 * sin(dot(W.xy,float2(.004,.009))-Clock*1.63);
float fade = smoothstep(2400.,3450.,length(W-Eye));
return float3(float2(11.,4.5) * (.63+ripple*gust) * h*h, -h * fade * 160.);
""", W=world, UV=uv, Eye=camera, Clock=clock)
        connect(offset, props.MP_WORLD_POSITION_OFFSET)
    else:
        normal = expression(unreal.MaterialExpressionVertexNormalWS, -940, 260)
        rock = expression(unreal.MaterialExpressionTextureObject, -940, 480)
        soil = expression(unreal.MaterialExpressionTextureObject, -940, 740)
        rock.set_editor_property('texture', load_texture('mossy_rock_diff_1k.jpg'))
        soil.set_editor_property('texture', load_texture('forest_ground_04_diff_2k.jpg'))
        base = shader(-100, shader_text, World=world, GeoNormal=normal, Stone=rock, Forest=soil)
        connect(base, props.MP_BASE_COLOR)
    for prop, value, y in [(props.MP_ROUGHNESS, .87, 120), (props.MP_SPECULAR, .13, 245)]:
        node = expression(unreal.MaterialExpressionConstant, -260, y)
        node.set_editor_property('r', value)
        connect(node, prop)
    edit.set_base_material_usage(material, unreal.MaterialUsage.MATUSAGE_INSTANCED_STATIC_MESHES, True)
    lib.set_metadata_tag(material, 'TerraMaterialSignature', digest)
    edit.recompile_material(material)
    lib.save_loaded_asset(material)
    return material
