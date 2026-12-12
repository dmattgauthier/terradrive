"""Drive the native sky and reflections with the selected CC0 panoramas."""
import hashlib
from pathlib import Path
import unreal


def install_dome(root, manifest):
    lib, edit = unreal.EditorAssetLibrary, unreal.MaterialEditingLibrary
    skies = manifest['parkSkies']

    def cube(record):
        key = record['file']
        folder = Path(root) / ('Saved/HighCountry/SkySources' if key.startswith('parkSky/') else 'Vendor/Environment')
        file = folder / Path(key).name
        if hashlib.sha256(file.read_bytes()).hexdigest() != record['sha256']:
            raise RuntimeError('Re-export the park after changing sky sources')
        dest = '/Game/Textures/' + file.stem
        if not lib.does_asset_exist(dest):
            task = unreal.AssetImportTask()
            task.filename, task.destination_path = str(file), '/Game/Textures'
            task.automated, task.save = True, True
            unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
        result = lib.load_asset(dest)
        if not isinstance(result, unreal.TextureCube):
            raise RuntimeError('HDR sky did not import as a cube ' + dest)
        return result

    m = lib.load_asset('/Game/Materials/M_Sky')
    digest = hashlib.sha256(Path(__file__).read_bytes())
    for entry in skies:
        digest.update(entry['sha256'].encode('ascii'))
    textures = [cube(s) for s in skies]
    if lib.get_metadata_tag(m, 'TerraSkyReceipt') == digest.hexdigest() and edit.get_num_material_expressions(m) >= 5:
        return
    edit.delete_all_material_expressions(m)

    def node(kind, x, y):
        return edit.create_material_expression(m, kind, x, y)

    def link(source, pin, target, name):
        if not edit.connect_material_expressions(source, pin, target, name):
            raise RuntimeError('Sky expression connection failed at ' + name)

    def formula(code, x, inputs):
        exp = node(unreal.MaterialExpressionCustom, x, 0)
        exp.set_editor_property('code', code)
        exp.set_editor_property('output_type', unreal.CustomMaterialOutputType.CMOT_FLOAT3)
        args = []
        for name in inputs:
            item = unreal.CustomInput()
            item.set_editor_property('input_name', name)
            args.append(item)
        exp.set_editor_property('inputs', args)
        for name, (src, pin) in inputs.items():
            link(src, pin, exp, name)
        return exp

    camera = node(unreal.MaterialExpressionCameraVectorWS, -1300, 0)
    # The source sun bears -55.743 degrees. The parked world looks
    # towards a light at 136 degrees. Rotate the lookup, keeping the
    # horizon level. View directions also work from the rear mirrors.
    direction = formula("""
float3 d = -normalize(ToEye);
return float3(-.97907034*d.x-.20352214*d.y,
               .20352214*d.x-.97907034*d.y, d.z);
""", -1050, {'ToEye': (camera, '')})
    param = node(unreal.MaterialExpressionScalarParameter, -620, 535)
    param.set_editor_property('parameter_name', 'TerraStorm')
    inputs = {'Rain': (param, ''), 'Look': (direction, '')}
    for index, texture in enumerate(textures):
        name = 'EnvironmentSky' if index == 0 else 'CloudSky'
        sample = node(unreal.MaterialExpressionTextureSampleParameterCube, -640, -60 + index*280)
        sample.set_editor_property('parameter_name', name)
        sample.set_editor_property('texture', texture)
        sample.set_editor_property('sampler_type', unreal.MaterialSamplerType.SAMPLERTYPE_COLOR
                                   if texture.get_editor_property('srgb') else unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR)
        link(direction, '', sample, 'UVs')
        inputs[name] = (sample, 'RGB')

    cloud = 'CloudSky*.238' if len(textures) == 2 else '(.153+min(clear,.42)*.54)'
    light = formula("""
// Keep the solar disc for the viewer. The sun already supplies
// directional illumination, so limit its weight in the cube integral.
float3 clear = min(EnvironmentSky, 27.) * .39;
float3 cloud = """ + cloud + """;
float zenith = smoothstep(.02,.76,Look.z);
cloud *= lerp(float3(1.10,1.13,1.15),float3(.72,.79,.89),zenith);
return lerp(clear,cloud,saturate(Rain));
""", -275, inputs)
    if not edit.connect_material_property(light, '', unreal.MaterialProperty.MP_EMISSIVE_COLOR):
        raise RuntimeError('Failed to bind sky radiance')
    m.set_editor_property('two_sided', True)
    m.set_editor_property('is_sky', True)
    m.set_editor_property('shading_model', unreal.MaterialShadingModel.MSM_UNLIT)
    lib.set_metadata_tag(m, 'TerraSkyReceipt', digest.hexdigest())
    edit.recompile_material(m)
    lib.save_loaded_asset(m)
