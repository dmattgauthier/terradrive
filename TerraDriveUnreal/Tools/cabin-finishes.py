"""Interior finishes for the stock fleet, resolved before importing a material.

The source keeps the existing 'alcantara' family for compatibility with the
original export and records a separate use for the seat, insert and roof.
No geometry, colour or generated material identifier is used to infer a slot.
"""

# First entry is the surrounding upholstery. Second is the centre pad.
SEATS = {
    'jeep': ('cloth', 'woven'),
    'bronco': ('vinyl', 'vinyl'),
    'sedan': ('cloth', 'woven'),
    'van': ('cloth', 'woven'),
    'hummer': ('synthetic', 'ventilated'),
    'urus': ('suede', 'suede'),
    'earthcruiser': ('cloth', 'cloth'),
    'g580': ('nappa', 'ventilated'),
    'g63': ('nappa', 'ventilated'),
    'g63six': ('nappa', 'ventilated'),
    'monster': ('woven', 'woven'),
    'subaru22b': ('cloth', 'woven'),
}

# The perforated stock leather is also a visual analogue for the synthetic
# seat centre in the EV. Every row uses the authored linear upholstery tint.
# Numbers are look-development estimates for the normal and roughness.
FINISHES = {
    'cloth': ('Textile/MI_TextilePlain_Black', .29, .72, .90, 14.),
    'woven': ('Textile/MI_Woven', .33, .70, .89, 16.),
    'vinyl': ('Plastic/MI_Plastic_Polyvinyl', .16, .41, .57, 12.),
    'synthetic': ('Plastic/MI_Plastic_Leather_Black', .17, .39, .55, 12.),
    'ventilated': ('Leather/MI_Leather_Black_Perforated', .22, .39, .53, 9.),
    'nappa': ('Leather/MI_Leather_Smooth_Black', .14, .34, .48, 12.),
    'suede': ('Leather/MI_Suede_Grey', .23, .69, .88, 11.),
    'liner': ('Textile/MI_Headliner_01', .22, .76, .91, 16.),
    'thread': ('Textile/MI_TextilePlain_Black', .13, .53, .75, 8.),
}


def cabin_finish(record):
    if record.get('automotive') != 'alcantara':
        return None, {}
    use = record.get('role')
    model = record.get('automotiveOwner')
    if model not in SEATS or use not in {
            'cabinSeat', 'cabinInsert', 'cabinRoof', 'cabinThread', 'cabin'}:
        return None, {}
    bolster, pad = SEATS[model]
    kind = {
        'cabinSeat': bolster, 'cabinInsert': pad,
        'cabinRoof': 'suede' if model == 'urus' else 'liner',
        'cabinThread': 'thread', 'cabin': bolster
    }[use]
    parent, normal, low, high, repeat = FINISHES[kind]
    return 'Interior/' + parent, {
        'Normal Intensity': normal, 'Roughness Min': low, 'Roughness Max': high,
        'UV Tile U': repeat, 'UV Tile V': repeat
    }


def automotive_instance_name(record):
    owner = record.get('automotiveOwner') or 'urus'
    prefix = 'MI_Urus_' if owner == 'urus' else 'MI_Vehicle_' + owner + '_'
    return prefix + record['automotive'] + '_' + record['id']


def read_body_bindings(mesh, records, reader, edit):
    """Read the materials in use, ignoring abandoned slots left by OBJ reimport."""
    slots = mesh.get_editor_property('static_materials')
    active = {reader.get_lod_material_slot(mesh, 0, i) for i in range(mesh.get_num_sections(0))}
    bindings = {}
    for index in sorted(active):
        if not 0 <= index < len(slots):
            raise RuntimeError('Invalid section material on ' + mesh.get_name())
        key = str(slots[index].get_editor_property('imported_material_slot_name'))
        record = records.get(key)
        if not record:
            continue
        parent, params = cabin_finish(record)
        if not parent and record.get('role') != 'instrumentMarks':
            continue
        instance = mesh.get_material(index)
        if not instance or key in bindings:
            raise RuntimeError('Missing or duplicate binding on ' + mesh.get_name() + ' ' + key)
        binding = bindings[key] = {'instance': instance.get_path_name().split('.')[0]}
        if parent:
            tint = edit.get_material_instance_vector_parameter_value(instance, 'Tint')
            scalars = set(map(str, edit.get_scalar_parameter_names(instance)))
            binding.update(
                parent=instance.get_editor_property('parent').get_path_name().split('.')[0],
                useTint=edit.get_material_instance_static_switch_parameter_value(instance, 'Use Tint'),
                tint=[tint.r, tint.g, tint.b],
                scalars={name: edit.get_material_instance_scalar_parameter_value(instance, name)
                         for name in params if name in scalars})
    return bindings
