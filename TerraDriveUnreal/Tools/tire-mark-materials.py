"""Lit rubber transfer on pavement. Loose soil uses the terrain itself."""
def make_paved_skid():
    name = 'TireSkid'
    dest = '/Game/Materials/' + name
    m = lib.load_asset(dest) if lib.does_asset_exist(dest) else tools.create_asset(
        name, '/Game/Materials', unreal.Material, unreal.MaterialFactoryNew())
    edit.delete_all_material_expressions(m)
    m.set_editor_property('two_sided', True)
    m.set_editor_property('blend_mode', unreal.BlendMode.BLEND_TRANSLUCENT)
    m.set_editor_property('translucency_lighting_mode', unreal.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING)
    custom = edit.create_material_expression(m, unreal.MaterialExpressionCustom, -320, 120)
    with open(os.path.join(root, 'Tools', 'pavement-wear.ush'), encoding='utf8') as shader:
        custom.set_editor_property('code', shader.read())
    custom.set_editor_property('output_type', unreal.CustomMaterialOutputType.CMOT_FLOAT1)
    pins = []
    for key in ('UV', 'Deposit'):
        pin = unreal.CustomInput()
        pin.set_editor_property('input_name', key)
        pins.append(pin)
    custom.set_editor_property('inputs', pins)
    uv = edit.create_material_expression(m, unreal.MaterialExpressionTextureCoordinate, -650, 100)
    ink = edit.create_material_expression(m, unreal.MaterialExpressionVertexColor, -650, 260)
    if not edit.connect_material_expressions(uv, '', custom, 'UV'):
        raise RuntimeError('Cannot bind tire mark coordinates')
    # VertexColor exposes RGB on its unnamed output, as in body-ground-material.py.
    if not edit.connect_material_expressions(ink, '', custom, 'Deposit'):
        raise RuntimeError('Cannot bind tire mark deposit, taper and scrub')
    if not edit.connect_material_property(custom, '', unreal.MaterialProperty.MP_OPACITY):
        raise RuntimeError('Cannot bind tire mark opacity')
    for prop, value, y in [(unreal.MaterialProperty.MP_BASE_COLOR, .023, -360),
                           (unreal.MaterialProperty.MP_ROUGHNESS, .89, -210),
                           (unreal.MaterialProperty.MP_SPECULAR, .09, -60)]:
        channel = edit.create_material_expression(m, unreal.MaterialExpressionConstant, -330, y)
        channel.set_editor_property('r', value)
        if not edit.connect_material_property(channel, '', prop):
            raise RuntimeError('Cannot bind tire mark finish')
    edit.recompile_material(m)
    lib.save_loaded_asset(m)


make_paved_skid()
