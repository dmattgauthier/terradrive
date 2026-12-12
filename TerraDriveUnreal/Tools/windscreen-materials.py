"""Build model-specific wet glass and its matching blade material."""
import hashlib
import os
import unreal

with open(os.path.join(os.path.dirname(__file__), 'windscreen.ush'), encoding='utf-8') as src:
    WATER = src.read()
with open(__file__, 'rb') as src:
    SIGNATURE = hashlib.sha256(src.read()+WATER.encode()).hexdigest()

MAT = unreal.MaterialEditingLibrary
LIB = unreal.EditorAssetLibrary
PROP = unreal.MaterialProperty
OUT = unreal.CustomMaterialOutputType


def data_texture(filename, load_texture, lookup):
    # These exact bytes encode coordinates, including values on either
    # side of a carry. Do not transcode to BC, add mips or stream them.
    texture = load_texture(filename)
    settings = {
        'srgb': False,
        'compression_settings': unreal.TextureCompressionSettings.TC_VECTOR_DISPLACEMENTMAP,
        'mip_gen_settings': unreal.TextureMipGenSettings.TMGS_NO_MIPMAPS,
        'filter': unreal.TextureFilter.TF_BILINEAR if lookup else unreal.TextureFilter.TF_NEAREST,
        'address_x': unreal.TextureAddress.TA_CLAMP,
        'address_y': unreal.TextureAddress.TA_CLAMP,
        'never_stream': True,
    }
    for key, value in settings.items():
        texture.set_editor_property(key, value)
    if not LIB.save_loaded_asset(texture) or any(
            texture.get_editor_property(key) != val for key, val in settings.items()):
        raise RuntimeError('Cannot retain windscreen data ' + filename)
    return texture


def bind(material, config, load_texture, opacity):
    def node(cls, x, y, **settings):
        expr = MAT.create_material_expression(material, cls, x, y)
        for key, val in settings.items():
            expr.set_editor_property(key, val)
        return expr

    def shader(code, return_type, x, y, **sources):
        pins = []
        for name in sources:
            item = unreal.CustomInput()
            item.set_editor_property('input_name', name)
            pins.append(item)
        expr = node(unreal.MaterialExpressionCustom, x, y, inputs=pins,
                    code=code, output_type=return_type)
        for name, item in sources.items():
            src, output = item if isinstance(item, tuple) else (item, '')
            if not MAT.connect_material_expressions(src, output, expr, name):
                raise RuntimeError('Missing windscreen pin ' + name)
        return expr

    def target(expr, prop):
        if not MAT.connect_material_property(expr, '', prop):
            raise RuntimeError('Missing windscreen output ' + str(prop))

    uv = node(unreal.MaterialExpressionTextureCoordinate, -1350, 620)
    rear = config.get('rear', False)
    state = node(unreal.MaterialExpressionVectorParameter, -1350, 760,
                 parameter_name='TailFilm' if rear else 'WindscreenFilm', default_value=unreal.LinearColor(0, -1, 0, 0),
                 use_custom_primitive_data=True, primitive_data_index=4 if rear else 0)
    linear = unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR
    if 'poses' in config:
        tex = data_texture(config['poses'], load_texture, True)
        pose = node(unreal.MaterialExpressionTextureObjectParameter, -1350, 950,
                    parameter_name='BladeMotion',
                    texture=tex, sampler_type=linear)
        code = """
if (Film.x <= 0.) return float3(0,0,0);
float page = round(.5 - UV.y);
float row = page*%d. + .5 + saturate(Film.x)*%d.;
float2 st = float2(UV.x, row/%d.);
float3 hiByte = Texture2DSampleLevel(Path, PathSampler, st, 0).rgb;
float3 loByte = Texture2DSampleLevel(Path, PathSampler, st+float2(0,.5), 0).rgb;
float3 deltaCM = (hiByte*65280. + loByte*255. - 32768.)/192.;
return TransformLocalVectorToWorld(Parameters, deltaCM);
""" % (config['frames'], config['frames']-1, config['height'])
        motion = shader(code, OUT.CMOT_FLOAT3, -810, 840, UV=uv, Film=(state, 'RGBA'), Path=pose)
        target(motion, PROP.MP_WORLD_POSITION_OFFSET)
        return

    size = node(unreal.MaterialExpressionConstant2Vector, -1350, 940,
                r=config['width'], g=config['height'])
    if config['sweep']:
        tex = data_texture(config['sweep'], load_texture, False)
        sampler = node(unreal.MaterialExpressionTextureSampleParameter2D, -1350, 1140,
                       parameter_name='BladeSweep',
                       texture=tex, sampler_type=linear)
        mask = (sampler, 'RGB')
    else:
        mask = node(unreal.MaterialExpressionConstant3Vector, -1350, 1140,
                    constant=unreal.LinearColor(0, 0, 0, 0))
    drops = shader(WATER, OUT.CMOT_FLOAT4, -870, 880, UV=uv, Metres=size,
                   Film=(state, 'RGBA'), Mask=mask)
    target(shader('return normalize(float3(Drops.xy,1.));', OUT.CMOT_FLOAT3,
                  -300, 900, Drops=drops), PROP.MP_NORMAL)
    target(shader('return saturate(Base + .28*Drops.z);', OUT.CMOT_FLOAT1,
                  60, 730, Base=opacity, Drops=drops), PROP.MP_OPACITY)
    material.set_editor_property('refraction_method', unreal.RefractionMode.RM_PIXEL_NORMAL_OFFSET)
    target(shader('return 1. + .025 * Drops.z;', OUT.CMOT_FLOAT1,
                  -300, 1080, Drops=drops), PROP.MP_REFRACTION)
    target(shader('return float3(.38,.43,.46) * Drops.w;', OUT.CMOT_FLOAT3,
                  -300, 1270, Drops=drops), PROP.MP_EMISSIVE_COLOR)


def check(material, role, config):
    # Check both the recompiled graph and assets reused in later batches.
    # Missing connections can otherwise leave a working sweep on the glass
    # while the arm itself stays parked.
    motion = role == 'wiper'
    if role not in ('glass', 'wiper') or motion != ('poses' in config):
        raise RuntimeError('Mismatched windscreen recipe for ' + material.get_path_name())
    pins = [PROP.MP_WORLD_POSITION_OFFSET] if motion else [
        PROP.MP_NORMAL, PROP.MP_OPACITY, PROP.MP_REFRACTION, PROP.MP_EMISSIVE_COLOR]
    for pin in pins:
        source = MAT.get_material_property_input_node(material, pin)
        if not isinstance(source, unreal.MaterialExpressionCustom):
            raise RuntimeError('Disconnected windscreen output ' + material.get_path_name() + ' ' + str(pin))
    filename = config['poses' if motion else 'sweep']
    if filename:
        parameter = 'BladeMotion' if motion else 'BladeSweep'
        texture = MAT.get_material_default_texture_parameter_value(material, parameter)
        expected = os.path.splitext(os.path.basename(filename))[0]
        if not texture or texture.get_name() != expected:
            raise RuntimeError('Missing windscreen texture ' + material.get_path_name() + ' ' + expected)
        unreal.log('TERRA_PANE_MAP ' + material.get_name() + ' ' + parameter + ' ' + texture.get_name())
