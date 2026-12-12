"""Paint a temporary surface layer using a vehicle's tire and spray contacts."""
import hashlib
import os
import unreal


def build_coachwork_weather():
    lib = unreal.EditorAssetLibrary
    edit = unreal.MaterialEditingLibrary
    path = os.path.join(os.path.dirname(__file__), 'body-weather.hlsl')
    with open(path, encoding='utf8') as shader:
        code = shader.read()
    with open(__file__, 'rb') as recipe:
        signature = hashlib.sha256(recipe.read() + code.encode()).hexdigest()
    name = 'M_NativeCoachworkWeather'
    asset = '/Game/Materials/' + name
    material = lib.load_asset(asset) if lib.does_asset_exist(asset) else unreal.AssetToolsHelpers.get_asset_tools().create_asset(
        name, '/Game/Materials', unreal.Material, unreal.MaterialFactoryNew())
    if lib.get_metadata_tag(material, 'TerraWeatherRevision') == signature:
        return
    edit.delete_all_material_expressions(material)
    material.set_editor_property('blend_mode', unreal.BlendMode.BLEND_TRANSLUCENT)
    material.set_editor_property('two_sided', True)
    material.set_editor_property('translucency_lighting_mode', unreal.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING)
    material.set_editor_property('screen_space_reflections', True)

    def wire(a, channel, b, pin):
        if not edit.connect_material_expressions(a, channel, b, pin):
            raise RuntimeError('Failed to bind weather layer ' + pin)

    custom = edit.create_material_expression(material, unreal.MaterialExpressionCustom, -170, 0)
    custom.set_editor_property('code', code)
    custom.set_editor_property('output_type', unreal.CustomMaterialOutputType.CMOT_FLOAT3)
    inputs = []
    for name in ('Local', 'BodyXY', 'Vertical', 'DepositMap'):
        pin = unreal.CustomInput()
        pin.set_editor_property('input_name', name)
        inputs.append(pin)
    custom.set_editor_property('inputs', inputs)
    outputs = []
    for name in ('CoatRoughness', 'CoatOpacity', 'CoatNormal'):
        out = unreal.CustomOutput()
        out.set_editor_property('output_name', name)
        out.set_editor_property('output_type', unreal.CustomMaterialOutputType.CMOT_FLOAT3 if name == 'CoatNormal'
                                else unreal.CustomMaterialOutputType.CMOT_FLOAT1)
        outputs.append(out)
    custom.set_editor_property('additional_outputs', outputs)

    local = edit.create_material_expression(material, unreal.MaterialExpressionPreSkinnedPosition, -870, -260)
    interpolator = edit.create_material_expression(material, unreal.MaterialExpressionVertexInterpolator, -620, -260)
    wire(local, '', interpolator, 'VS')
    wire(interpolator, '', custom, 'Local')
    for i, (name, value) in enumerate([('BodyXY', (0, 0, .004, .01)), ('Vertical', (-70, .006, 0, 0))]):
        param = edit.create_material_expression(material, unreal.MaterialExpressionVectorParameter, -610, -80 + i*190)
        param.set_editor_property('parameter_name', 'Film' + name)
        param.set_editor_property('default_value', unreal.LinearColor(*value))
        wire(param, 'RGBA', custom, name)
    texture = edit.create_material_expression(material, unreal.MaterialExpressionTextureObjectParameter, -610, 300)
    texture.set_editor_property('parameter_name', 'BodyDepositMap')
    texture.set_editor_property('texture', lib.load_asset('/Engine/EngineResources/DefaultTexture'))
    texture.set_editor_property('sampler_type', unreal.MaterialSamplerType.SAMPLERTYPE_COLOR)
    wire(texture, '', custom, 'DepositMap')
    for channel, prop in [('', unreal.MaterialProperty.MP_BASE_COLOR), ('CoatRoughness', unreal.MaterialProperty.MP_ROUGHNESS),
                          ('CoatOpacity', unreal.MaterialProperty.MP_OPACITY), ('CoatNormal', unreal.MaterialProperty.MP_NORMAL)]:
        if not edit.connect_material_property(custom, channel, prop):
            raise RuntimeError('Failed to bind weather output ' + channel)
    edit.recompile_material(material)
    lib.set_metadata_tag(material, 'TerraWeatherRevision', signature)
    if not lib.save_loaded_asset(material):
        raise RuntimeError('Could not save the generated coachwork weather material')
    unreal.log('TERRA_COACHWORK_WEATHER ' + signature)


build_coachwork_weather()
