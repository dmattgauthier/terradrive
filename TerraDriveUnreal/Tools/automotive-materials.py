"""Bind original vehicle geometry to the locally acquired Epic Automotive pack.

Executed by import-assets.py. Licensed UAssets remain local; this recipe is
public. Parents are never edited. Import through Fab > Add to Project first.
"""
import runpy
cabin_recipe = runpy.run_path(os.path.join(root, 'Tools', 'cabin-finishes.py'))
cabin_finish = cabin_recipe['cabin_finish']

automotive_parents = {
    'paint': 'Exterior/CarPaint/MI_CarPaint_White',
    'carbon': 'Exterior/CarbonFiber/MI_CarbonFiber',
    'black': 'Exterior/Plastic/MI_Plastic_Glossy',
    'rubber': 'Exterior/Rubber/MI_Rubber_Rough',
    'metal': 'Exterior/Metal/MI_Metal_Chrome_01',
    'satinMetal': 'Exterior/Metal/MI_Metal_Chrome_01',
    'plastic': 'Interior/Plastic/MI_Plastic_SmallGrain_black',
    'alcantara': 'Interior/Leather/MI_Suede_Grey',
    'canvas': 'Interior/Textile/MI_TextilePlain_Black',
    'wheel': 'Exterior/CarPaint/MI_CarPaint_Black',
    'rotor': 'Exterior/BrakeRotor/MI_BrakeRotor_Carbon_Ceramic',
    'brakeSteel': 'Exterior/BrakeRotor/MI_BrakeRotor_Iron_Clean',
    'wood': 'Interior/Wood/MI_Wood_Oak_Veneer_02',
}
automotive_overrides = {
    'paint': {'PaintRoughness': .48, 'MinRoughness': .075, 'MaxRoughness': .12,
              'OrangePeelIntensity': .047, 'OrangePeelSize': 15., 'ClearcoatIntensity': 1.},
    'carbon': {'Clear Coat Amount': .85, 'Clear Coat Roughness': .18,
               'Normal Intensity': .59, 'Roughness Min': .27, 'Roughness Max': .41,
               'UV Tile U': 55., 'UV Tile V': 55., 'Anisotropy': 0.},
    'black': {'Roughness Min': .13, 'Roughness Max': .22, 'Normal Intensity': .12},
    'metal': {'Roughness Min': .16, 'Roughness Max': .26},
    'satinMetal': {'Roughness Min': .34, 'Roughness Max': .46},
    'wheel': {'MinRoughness': .22, 'MaxRoughness': .30, 'OrangePeelIntensity': .015, 'PaintRoughness': .45},
    'rotor': {'Roughness Min': .36, 'Roughness Max': .51, 'Crack Intensity': .15},
    'brakeSteel': {'Roughness Min': .31, 'Roughness Max': .47, 'Normal Intensity': .20},
    'canvas': {'Normal Intensity': .46, 'Roughness Min': .71, 'Roughness Max': .90,
               'UV Tile U': 12., 'UV Tile V': 12.},
    'wood': {'Roughness Min': .40, 'Roughness Max': .60, 'Clear Coat Amount': .15},
}
# Additional layers only on the main body finish. Painted badges, the
# monster-truck graphics and enamel wheel inlays keep their own tints.
body_coats = {
    'metallic': {'PaintRoughness': .50, 'FlakeOrientation': .60, 'FlakeSize': 8.,
                 'FlakeDensity': .18, 'FlakeDensityMin': .14, 'FlakeTintWeight': .06,
                 'BinderOpacity': .34, 'MinRoughness': .080, 'MaxRoughness': .132},
    'pearl': {'PaintRoughness': .41, 'FlakeOrientation': .56, 'FlakeSize': 8.,
              'FlakeDensity': .19, 'FlakeDensityMin': .15, 'FlakeTintWeight': .02,
              'BinderOpacity': .425, 'PearlGradient': .10, 'PearlFalloff': .46,
              'PearlPhase': .09, 'PearlIntensity': .032},
    'satin': {'PaintRoughness': .52, 'FlakeOrientation': .58, 'FlakeSize': 8.,
              'FlakeDensity': .12, 'FlakeDensityMin': .105, 'FlakeTintWeight': .04,
              'BinderOpacity': .38, 'MinRoughness': .255, 'MaxRoughness': .34,
              'OrangePeelIntensity': .022, 'ClearcoatIntensity': .79},
    'utility': {'PaintRoughness': .57, 'MinRoughness': .132, 'MaxRoughness': .19,
                'ClearcoatIntensity': .9, 'OrangePeelIntensity': .067},
}
automotive_instances = {}
automotive_bindings = []
for record in data['materials']:
    role = record.get('automotive', '')
    if not role:
        continue
    if role not in automotive_parents:
        raise RuntimeError('Unknown automotive finish: ' + role)
    cabin_parent, cabin_scalars = cabin_finish(record)
    parent_path = '/Game/AutomotiveMaterials/Materials/' + (cabin_parent or automotive_parents[role])
    if not lib.does_asset_exist(parent_path):
        raise RuntimeError('Missing Epic Automotive Materials: add the acquired pack to TerraDrive through Epic Launcher/Fab. Required: ' + parent_path)
    # Key by source material too: chrome, radiator slats and plate backing
    # need different tints even though they use the same Epic master family.
    owner = record.get('automotiveOwner', 'urus') or 'urus'
    name = cabin_recipe['automotive_instance_name'](record)
    dest = '/Game/Materials/Automotive/' + name
    instance = lib.load_asset(dest) if lib.does_asset_exist(dest) else tools.create_asset(
        name, '/Game/Materials/Automotive', unreal.MaterialInstanceConstant,
        unreal.MaterialInstanceConstantFactoryNew())
    parent = lib.load_asset(parent_path)
    edit.set_material_instance_parent(instance, parent)
    scalars = set(str(n) for n in edit.get_scalar_parameter_names(instance))
    vectors = set(str(n) for n in edit.get_vector_parameter_names(instance))
    switch_names = set(str(n) for n in edit.get_static_switch_parameter_names(instance))
    # Vinyl defaults to its green sample colour even after the Tint vector
    # has been written. Enable the parameter on our instance before binding.
    if cabin_parent:
        if 'Use Tint' not in switch_names:
            raise RuntimeError('Missing cabin tint switch on ' + name)
        if not edit.get_material_instance_static_switch_parameter_value(instance, 'Use Tint'):
            edit.set_material_instance_static_switch_parameter_value(instance, 'Use Tint', True)
            edit.update_material_instance(instance)
            vectors = set(str(n) for n in edit.get_vector_parameter_names(instance))
        if 'Tint' not in vectors or not edit.get_material_instance_static_switch_parameter_value(instance, 'Use Tint'):
            raise RuntimeError('Disabled cabin tint on ' + name)
    switches_to_disable = ['Add Dust', 'Add Fingerprints', 'Add Stains']
    coat = record.get('bodyCoat', '')
    if coat and (role != 'paint' or coat not in {'solid', *body_coats}):
        raise RuntimeError('Unknown body finish: ' + name)
    if role in ('paint', 'wheel'):
        # Restore switches on an incremental import as well as a clean cook.
        for parameter, enabled in [('UseFlakes', coat in ('metallic', 'pearl', 'satin')),
                                   ('UsePearl', coat == 'pearl'), ('UseOrangePeel', True)]:
            if parameter not in switch_names:
                raise RuntimeError('Missing automotive switch: ' + parameter)
            edit.set_material_instance_static_switch_parameter_value(instance, parameter, enabled)
            if edit.get_material_instance_static_switch_parameter_value(instance, parameter) != enabled:
                raise RuntimeError('Could not bind ' + parameter + ' on ' + name)
    if role == 'carbon': switches_to_disable += ['Use Anisotropy']
    for parameter in switches_to_disable:
        if parameter in switch_names:
            edit.set_material_instance_static_switch_parameter_value(instance, parameter, False)
            if edit.get_material_instance_static_switch_parameter_value(instance, parameter):
                raise RuntimeError('Could not disable automotive switch: ' + parameter)
    values = {'Dust Intensity': 0., 'Fingerprints Intensity': 0., 'Stains Intensity': 0.}
    values.update(cabin_scalars)
    values.update(automotive_overrides.get(role, {}))
    values.update(body_coats.get(coat, {}))
    # Keep a warm yellow under the clearcoat at grazing angles. The darker
    # blue can show a little more of the secondary reflection.
    if coat == 'pearl' and owner == 'urus':
        values['PearlIntensity'] = .020
    for parameter, value in values.items():
        if parameter in scalars:
            # UE 5.8's setter returns false even after setting the value
            # (MaterialEditingLibrary.cpp); verify the actual readback.
            edit.set_material_instance_scalar_parameter_value(instance, parameter, value)
            if abs(edit.get_material_instance_scalar_parameter_value(instance, parameter)-value)>1.e-5:
                raise RuntimeError('Could not set automotive scalar: ' + parameter)
    color = record['color']
    # THREE source colors have already been converted from sRGB to linear.
    # The former .14 linear override made authored near-black carbon a pale
    # grey (about .41 sRGB), flattening the bonnet, intakes and spoiler. Keep
    # the designed charcoal tint and the acquired parent's weave/clear coat.
    if role == 'rotor': color = [.20, .20, .20]
    color_name = 'BaseColor' if role in ('paint', 'wheel') else 'Tint'
    if color_name in vectors:
        edit.set_material_instance_vector_parameter_value(instance, color_name, unreal.LinearColor(*color, 1))
        actual = edit.get_material_instance_vector_parameter_value(instance, color_name)
        if max(abs(a-b) for a,b in zip([actual.r,actual.g,actual.b],color))>1.e-5:
            raise RuntimeError('Could not set automotive color: ' + name)
    overrides = instance.get_editor_property('base_property_overrides')
    overrides.set_editor_property('override_two_sided', True)
    overrides.set_editor_property('two_sided', True)
    instance.set_editor_property('base_property_overrides', overrides)
    edit.update_material_instance(instance)
    # UE 5.8 permits usage overrides on our instance. The acquired master
    # stays untouched while the rotor's instanced renderer gets cooked shaders.
    if role in ('rotor', 'brakeSteel'):
        usage = unreal.MaterialUsage.MATUSAGE_INSTANCED_STATIC_MESHES
        edit.set_material_usage_override(instance, usage, True, True)
        edit.update_material_instance(instance)
        if not edit.has_material_usage(instance, usage) or not edit.has_material_usage_override(instance, usage):
            raise RuntimeError('Automotive rotor instancing usage was not retained: ' + dest)
    lib.save_loaded_asset(instance)
    materials[record['id']] = instance
    switches = {str(n): edit.get_material_instance_static_switch_parameter_value(instance,n)
                for n in edit.get_static_switch_parameter_names(instance)}
    automotive_bindings.append({'slot': record['id'], 'role': role, 'owner': owner, 'instance': dest, 'parent': parent_path, 'switches': switches,
        'coat':coat, 'sourceLinearColor':record['color'], 'boundLinearColor':list(color),
        'instancedStaticMeshes':edit.has_material_usage(instance,unreal.MaterialUsage.MATUSAGE_INSTANCED_STATIC_MESHES),
        'instancedUsageOverride':edit.has_material_usage_override(instance,unreal.MaterialUsage.MATUSAGE_INSTANCED_STATIC_MESHES),
        'scalarReadback':{parameter:edit.get_material_instance_scalar_parameter_value(instance,parameter)
                          for parameter in values if parameter in scalars}})
with open(os.path.join(root, 'Saved', 'automotive-bindings.json'), 'w', encoding='utf8') as stream:
    json.dump({'publisher': 'Epic Games', 'pack': 'Automotive Materials', 'bindings': automotive_bindings}, stream, indent=2)
if automotive_bindings:
    unreal.log('TERRA_AUTOMOTIVE_BOUND ' + str(len(automotive_bindings)))
