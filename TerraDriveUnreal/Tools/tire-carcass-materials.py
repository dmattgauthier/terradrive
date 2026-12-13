"""Build and bind native tire carcass materials for imports and full cooks."""
import hashlib
import json
import os
import re
import unreal

TIRE_ASSET = re.compile(r'_tire(?:_size[0-9]+_0)?$')
ROOT = '/Game/Materials/TireCarcass'
NORMAL = '/Game/AutomotiveMaterials/Materials/Exterior/Rubber/Textures/T_Tire_Sidewall_N'
EDIT = unreal.MaterialEditingLibrary
LIB = unreal.EditorAssetLibrary

# The tread rolls through a stationary contact plane. C++ supplies the plane
# in scaled mesh coordinates and a world-normal displacement in local units.
# Leave the wheel bead fixed and widen only the lower sidewall.
OFFSET = r"""
struct TreadTerrain {
    float4 Patch;
    float4 Packed[5];

    float Read(int pointIndex) {
        int pairIndex = pointIndex / 2;
        uint pair = uint(Packed[pairIndex / 4][pairIndex % 4]);
        return (float((pair >> (12 * (pointIndex & 1))) & 4095u) - 2048.0) * 0.125;
    }

    float Height(float2 position) {
        float2 grid = (position - Patch.xy) * Patch.w;
        if (any(grid < 0.0) || any(grid > 5.0)) return -10000.0;
        int2 index = min(int2(grid), int2(4, 4));
        float2 uv = grid - float2(index);
        int baseIndex = index.y * 6 + index.x;
        float a = Read(baseIndex);
        float b = Read(baseIndex + 1);
        float c = Read(baseIndex + 6);
        float d = Read(baseIndex + 7);
        return uv.x + uv.y <= 1.0
            ? a + (b - a) * uv.x + (c - a) * uv.y
            : d + (c - d) * (1.0 - uv.x) + (b - d) * (1.0 - uv.y);
    }
};

if (Shape.w <= 0.01 && Rock.w <= 0.0) return 0;
float radial = length(Local.xz);
float3 offset = 0;
if (Shape.w > 0.01) {
    float distance = dot(Local, Plane.xyz) + Plane.w;
    float wall = saturate((radial - Shape.x) / max(1.0, Shape.y - Shape.x));
    float inner = smoothstep(0.0, 0.24, wall);
    float flatten = min(Shape.z, max(0.0, -distance)) * inner;
    float shoulder = 1.0 - smoothstep(0.80, 1.0, wall);
    float sector = 1.0 - smoothstep(0.0, 4.0 + Shape.w * 2.0, max(0.0, distance));
    float bulge = sign(Local.y) * Push.w * sector * inner * shoulder;
    offset = Push.xyz * flatten + float3(0, bulge, 0);
}
float3 deformation = TransformLocalVectorToWorld(Parameters, offset);
if (Rock.w <= 0.0) return deformation;

float3 deformed = Local + offset;
float radiusAfterFlex = length(deformed.xz);
float remaining = min(Rock.z - max(0.0, radial - radiusAfterFlex), radiusAfterFlex - Shape.x - 1.0);
if (remaining <= 0.0) return deformation;

// Local bedrock features pinch the loaded tread independently of the main
// contact plane. Move radially inward so the sidewall stays seated on the rim.
float3 samplePoint = TransformLocalVectorToWorld(Parameters, deformed);
float3 pinch = normalize(TransformLocalVectorToWorld(Parameters, float3(-deformed.x, 0, -deformed.z)));
if (pinch.z <= 0.25) return deformation;
TreadTerrain terrain;
terrain.Patch = Rock;
terrain.Packed[0] = H0;
terrain.Packed[1] = H1;
terrain.Packed[2] = H2;
terrain.Packed[3] = H3;
terrain.Packed[4] = H4;
if (samplePoint.z >= terrain.Height(samplePoint.xy) + 0.20) return deformation;

float lo = 0.0;
float hi = remaining;
[unroll] for (int i = 0; i < 7; ++i) {
    float t = (lo + hi) * 0.5;
    float3 p = samplePoint + pinch * t;
    if (p.z < terrain.Height(p.xy) + 0.20) lo = t;
    else hi = t;
}
return deformation + pinch * hi;
"""

# Interpolate the unloaded mesh position so deposits rotate with the rubber
# through deformation, including at UV seams and on individually molded lugs.
FINISH = r"""
FilmRoughness = DryRoughness;
if (H4.z + H4.w == 0.0) return Tint;
uint2 pair = uint2(H4.zw);
float4 layer = float4(pair.x & 255u, pair.x >> 8, pair.y & 255u, pair.y >> 8) / 255.0;
float coverage = dot(layer.xyz, float3(1,1,1));
float3 ratio = layer.xyz / max(coverage, .001);
float r = length(RestCM.xz);
float wall = saturate((r - Shape.x) / max(Shape.y - Shape.x, 1.0));
float shoulder = smoothstep(.44, .93, wall);
// Tread faces wipe clean first. Clay and snow sit between the blocks.
float recess = smoothstep(.09, .84, Shape.y-r) * shoulder;
float3 p = RestCM;
float2 plane = p.xz + p.y * float2(.73, -.62);
float footprint = max(length(ddx(p)), length(ddy(p)));
struct TireGrain {
    float4 hash(float2 tile) {
        float4 h = frac((tile.x + float4(0,1,0,1)) * .1031 +
                        (tile.y + float4(0,0,1,1)) * .1379);
        h *= h + 33.33;
        return frac(h * (h + 7.31));
    }
    float noise(float2 uv) {
        float4 h = hash(floor(uv));
        float2 f = frac(uv);
        f = f*f*(3.0-2.0*f);
        return lerp(lerp(h.x,h.y,f.x), lerp(h.z,h.w,f.x), f.y) - .5;
    }
};
TireGrain g;
float blotch = g.noise(plane*.31) * (1-smoothstep(1.2,3.2,footprint));
float crumb = g.noise((p.zx - p.y*.45)*1.38) * (1-smoothstep(.23,.76,footprint));
float speck = g.noise(plane*5.0) * (1-smoothstep(.06,.21,footprint));
float grain = .64*blotch + .44*crumb + .26*speck;
float edge = smoothstep(.04,.64,wall + grain*.55);
float deposit = .07 + .29*shoulder + .62*recess + grain;
float residue = smoothstep(.24,.68,deposit + .23*(coverage-1));
float mask = edge * saturate(coverage) * (.09+.91*residue) * (.43+.57*shoulder);
float wet = layer.w * edge * saturate(.35+.74*shoulder+grain);
float3 earth = lerp(float3(.125,.070,.037), float3(.048,.024,.012), layer.w);
float3 solids = earth*ratio.x + float3(.49,.57,.64)*ratio.y + float3(.24,.157,.077)*ratio.z;
float3 rubber = Tint * (1-.32*wet);
FilmRoughness = lerp(lerp(DryRoughness,.28,wet),dot(ratio,float3(.67-.32*layer.w,.77,.91)),mask);
return lerp(rubber, solids * (1+grain*.51), mask);
"""

def build_finish(material, local, vectors, color, rough):
    position = EDIT.create_material_expression(material, unreal.MaterialExpressionVertexInterpolator, -520, 600)
    if not EDIT.connect_material_expressions(local, '', position, 'VS'):
        raise RuntimeError('Cannot interpolate tire position')
    finish = EDIT.create_material_expression(material, unreal.MaterialExpressionCustom, 0, 200)
    finish.set_editor_property('code', FINISH)
    finish.set_editor_property('output_type', unreal.CustomMaterialOutputType.CMOT_FLOAT3)
    bindings = [('RestCM', position, ''), ('Shape', vectors['Shape'], 'RGBA'),
                ('H4', vectors['H4'], 'RGBA'), ('Tint', color, 'RGB'), ('DryRoughness', rough, '')]
    inputs = []
    for pin, _, _ in bindings:
        item = unreal.CustomInput()
        item.set_editor_property('input_name', pin)
        inputs.append(item)
    finish.set_editor_property('inputs', inputs)
    output = unreal.CustomOutput()
    output.set_editor_property('output_name', 'FilmRoughness')
    output.set_editor_property('output_type', unreal.CustomMaterialOutputType.CMOT_FLOAT1)
    finish.set_editor_property('additional_outputs', [output])
    for pin, source, channel in bindings:
        if not EDIT.connect_material_expressions(source, channel, finish, pin):
            raise RuntimeError('Cannot bind tire finish ' + pin)
    connect(finish, '', material, unreal.MaterialProperty.MP_BASE_COLOR)
    connect(finish, 'FilmRoughness', material, unreal.MaterialProperty.MP_ROUGHNESS)

def connect(node, output, material, property_name):
    if not EDIT.connect_material_property(node, output, property_name):
        raise RuntimeError('Cannot connect tire material property ' + str(property_name))

def build_tire_carcass_materials(manifest):
    tools = unreal.AssetToolsHelpers.get_asset_tools()
    name = 'M_NativeTireCarcass'
    path = ROOT + '/' + name
    signature = hashlib.sha256(open(__file__, 'rb').read()).hexdigest()
    material = LIB.load_asset(path) if LIB.does_asset_exist(path) else tools.create_asset(
        name, ROOT, unreal.Material, unreal.MaterialFactoryNew())
    if LIB.get_metadata_tag(material, 'TerraCarcassSignature') != signature:
        EDIT.delete_all_material_expressions(material)
        material.set_editor_property('two_sided', True)
        color = EDIT.create_material_expression(material, unreal.MaterialExpressionVectorParameter, -330, 160)
        color.set_editor_property('parameter_name', 'RubberTint')
        color.set_editor_property('default_value', unreal.LinearColor(.009, .011, .012, 1))
        rough = EDIT.create_material_expression(material, unreal.MaterialExpressionScalarParameter, -330, 260)
        rough.set_editor_property('parameter_name', 'RubberRoughness')
        rough.set_editor_property('default_value', .92)

        normal_texture = LIB.load_asset(NORMAL)
        if not normal_texture:
            raise RuntimeError('Automotive tire sidewall normal is missing')
        normal = EDIT.create_material_expression(material, unreal.MaterialExpressionTextureSample, -330, 370)
        normal.set_editor_property('texture', normal_texture)
        normal.set_editor_property('sampler_type', unreal.MaterialSamplerType.SAMPLERTYPE_NORMAL)
        uv = EDIT.create_material_expression(material, unreal.MaterialExpressionTextureCoordinate, -600, 370)
        uv.set_editor_property('u_tiling', 2.)
        uv.set_editor_property('v_tiling', 2.)
        if not EDIT.connect_material_expressions(uv, '', normal, 'UVs'):
            raise RuntimeError('Cannot bind tire normal UVs')
        connect(normal, 'RGB', material, unreal.MaterialProperty.MP_NORMAL)

        local = EDIT.create_material_expression(material, unreal.MaterialExpressionPreSkinnedPosition, -710, -430)
        deformation = EDIT.create_material_expression(material, unreal.MaterialExpressionCustom, -330, -400)
        deformation.set_editor_property('code', OFFSET)
        deformation.set_editor_property('output_type', unreal.CustomMaterialOutputType.CMOT_FLOAT3)
        inputs = []
        for pin in ('Local', 'Plane', 'Push', 'Shape', 'Rock', 'H0', 'H1', 'H2', 'H3', 'H4'):
            item = unreal.CustomInput()
            item.set_editor_property('input_name', pin)
            inputs.append(item)
        deformation.set_editor_property('inputs', inputs)
        if not EDIT.connect_material_expressions(local, '', deformation, 'Local'):
            raise RuntimeError('Cannot bind tire mesh relative position')
        vectors = {}
        for index, pin in enumerate(('Plane', 'Push', 'Shape', 'Rock', 'H0', 'H1', 'H2', 'H3', 'H4')):
            vector = EDIT.create_material_expression(material, unreal.MaterialExpressionVectorParameter, -710, -330 + 110*index)
            vectors[pin] = vector
            vector.set_editor_property('parameter_name', 'Carcass' + pin)
            vector.set_editor_property('default_value', unreal.LinearColor(0, 0, 0, 0))
            vector.set_editor_property('use_custom_primitive_data', True)
            vector.set_editor_property('primitive_data_index', index*4)
            if not EDIT.connect_material_expressions(vector, 'RGBA', deformation, pin):
                raise RuntimeError('Cannot bind tire ' + pin)
        connect(deformation, '', material, unreal.MaterialProperty.MP_WORLD_POSITION_OFFSET)
        build_finish(material, local, vectors, color, rough)
        LIB.set_metadata_tag(material, 'TerraCarcassSignature', signature)
        EDIT.recompile_material(material)
        if not LIB.save_loaded_asset(material):
            raise RuntimeError('Cannot save tire carcass material')

    slots = {slot for asset in manifest['assets'] if TIRE_ASSET.search(asset['name']) for slot in asset['slots']}
    results = {}
    for record in manifest['materials']:
        slot = record['id']
        if slot not in slots:
            continue
        color = [a*b for a, b in zip(record['color'], record.get('vertexTint', [1, 1, 1]))]
        instance_sig = hashlib.sha256(json.dumps([signature, color, record['roughness']]).encode()).hexdigest()
        name = 'MI_TireCarcass_' + slot
        path = ROOT + '/' + name
        instance = LIB.load_asset(path) if LIB.does_asset_exist(path) else tools.create_asset(
            name, ROOT, unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
        if LIB.get_metadata_tag(instance, 'TerraCarcassSignature') != instance_sig:
            EDIT.set_material_instance_parent(instance, material)
            EDIT.set_material_instance_vector_parameter_value(instance, 'RubberTint', unreal.LinearColor(*color, 1))
            EDIT.set_material_instance_scalar_parameter_value(instance, 'RubberRoughness', record['roughness'])
            EDIT.update_material_instance(instance)
            LIB.set_metadata_tag(instance, 'TerraCarcassSignature', instance_sig)
            if not LIB.save_loaded_asset(instance):
                raise RuntimeError('Cannot save tire carcass material instance ' + name)
        results[slot] = instance
    if results.keys() != slots:
        raise RuntimeError('Missing tire deformation material slots')
    unreal.log('TERRA_TIRE_CARCASS_MATERIALS count=' + str(len(results)))
    return results


def live_slots(mesh, asset, count):
    # SectionInfoMap is read-only here, even in the editor commandlet.
    reader = unreal.get_default_object(unreal.StaticMeshEditorSubsystem)
    active = {reader.get_lod_material_slot(mesh, lod, section)
              for lod in range(mesh.get_num_lods())
              for section in range(mesh.get_num_sections(lod))}
    if not active or min(active) < 0 or max(active) >= count:
        raise RuntimeError('Cannot read live sections on ' + asset['name'])
    return active


def verify_body_finishes(mesh, asset, finishes, required):
    # An automotive child can have a different object name from its
    # exported ID. Compare the real interface in every live slot instead.
    resolved = resolve_slot_ids(mesh, asset)
    missing = set(required)
    for index in live_slots(mesh, asset, len(resolved)):
        key = resolved[index]
        if key not in required:
            continue
        if mesh.get_material(index) != finishes[key]:
            raise RuntimeError('Wrong live finish %s on %s at %d' % (key, asset['name'], index))
        missing.discard(key)
    if missing:
        raise RuntimeError('No live section for %s on %s' % (sorted(missing), asset['name']))


def resolve_slot_ids(mesh, asset):
    # M_103 is Sprinter glazing and M_1033 moves the wipers. Interchange
    # may add a namespace or a slot suffix, or reorder sections entirely.
    # Treat each numeric token as one ID before consulting the manifest.
    expected = set(asset['slots'])
    slots = mesh.get_editor_property('static_materials')
    active = None
    result = []
    for index, slot in enumerate(slots):
        imported = str(slot.get_editor_property('imported_material_slot_name'))
        if asset['name'].startswith('scan_native_') and imported == 'Terrain_rock':
            # close-rocks.py owns the new faces used to cap the scan.
            result.append(None)
            continue
        tokens = set(re.findall(r'M_[0-9]+', imported))
        if not tokens:
            tokens = set(re.findall(r'M_[0-9]+', str(slot.get_editor_property('material_slot_name'))))
        if not tokens and len(expected) == 1 and imported in ('', 'Default', 'None'):
            tokens = expected
        if len(tokens) != 1 or not tokens.issubset(expected):
            # A reimport can retain disused material slots. Only skip a
            # legacy one if *no* section in any LOD addresses it.
            if active is None:
                active = live_slots(mesh, asset, len(slots))
            if index in active:
                raise RuntimeError('Unexpected active material slot %s on %s at %d' %
                                   (imported, asset['name'], index))
            result.append(None)
            continue
        result.append(next(iter(tokens)))
    missing = expected.difference(result)
    if not result or missing:
        raise RuntimeError('Missing material IDs on %s %s' % (asset['name'], sorted(missing)))
    return result


def bind_mesh_materials(mesh, asset, finishes):
    changed = False
    for index, material_id in enumerate(resolve_slot_ids(mesh, asset)):
        if material_id is None:
            continue
        material = finishes[material_id]
        if mesh.get_material(index) != material:
            mesh.set_material(index, material)
            if mesh.get_material(index) != material:
                raise RuntimeError('Cannot bind material %s to %s slot %d' % (material_id, asset['name'], index))
            changed = True
    return changed


def refresh_imported_tires(manifest):
    tires = [asset for asset in manifest['assets'] if TIRE_ASSET.search(asset['name'])]
    if not tires:
        raise RuntimeError('No imported tire meshes in the source manifest')
    finishes = build_tire_carcass_materials(manifest)
    updated = 0
    for asset in tires:
        mesh = LIB.load_asset('/Game/Meshes/' + asset['name'])
        if not isinstance(mesh, unreal.StaticMesh) or not mesh.get_editor_property('static_materials'):
            raise RuntimeError('Missing imported tire mesh or material slots: ' + asset['name'])
        if bind_mesh_materials(mesh, asset, finishes):
            if not LIB.save_loaded_asset(mesh, only_if_is_dirty=False):
                raise RuntimeError('Cannot save tire material bindings: ' + asset['name'])
            updated += 1
    unreal.log('TERRA_TIRE_CARCASS_BINDINGS meshes=%d updated=%d' % (len(tires), updated))


if __name__ == '__main__':
    root = unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir())
    with open(os.path.join(root, 'SourceAssets', 'import.json'), encoding='utf8') as stream:
        refresh_imported_tires(json.load(stream))
