"""Run without Unreal. Add --imported to verify the cooked project's slot bindings."""
import json
from pathlib import Path
import runpy
import sys

tools = Path(__file__).resolve().parent
root = tools.parent
table = runpy.run_path(str(tools / 'cabin-finishes.py'))
resolve = table['cabin_finish']
models = table['SEATS']
assert len(models) == 12
seen = set()
for key in models:
    for use in ('cabinSeat', 'cabinInsert', 'cabinThread', 'cabinRoof', 'cabin'):
        slot = dict(automotive='alcantara', automotiveOwner=key, role=use)
        parent, params = resolve(slot)
        assert parent.startswith('Interior/')
        assert 0 < params['Roughness Min'] < params['Roughness Max'] <= 1
        assert 0 < params['Normal Intensity'] < 1
        assert params['UV Tile U'] == params['UV Tile V']
        seen.add(parent)
        assert resolve(dict(slot, automotive='rubber')) == (None, {})
        assert resolve(dict(slot, role='instruments')) == (None, {})
        assert resolve(dict(slot, role='')) == (None, {})
        if use == 'cabinSeat':
            if key == 'bronco':
                assert 'Polyvinyl' in parent
            if key in ('g63six', 'g63', 'g580'):
                assert 'Leather_Smooth' in parent
            if key == 'urus':
                assert 'Suede' in parent
        if use == 'cabinInsert' and key == 'hummer':
            assert 'Perforated' in parent
assert len(seen) == 8
print(len(models), 'vehicles,', len(seen), 'distinct material parents')
if '--imported' in sys.argv:
    source = json.loads((root / 'SourceAssets/import.json').read_text(encoding='utf8'))
    instances = json.loads((root / 'Saved/automotive-bindings.json').read_text(encoding='utf8'))
    bindings = {r['slot']: r for r in instances['bindings']}
    by_id = {r['id']: r for r in source['materials']}
    bodies = {a['name']: a['slots'] for a in source['assets']}
    inspected = set()
    for car in source['vehicles']:
        count = 0
        for material in bodies[car['asset'] + '_body']:
            record = by_id[material]
            parent, params = resolve(record)
            if not parent:
                continue
            assert record['automotiveOwner'] == car['bodyStyle'], car['id']
            binding = bindings[material]
            assert binding['parent'] == '/Game/AutomotiveMaterials/Materials/' + parent
            assert binding['switches']['Use Tint'] is True, (car['id'], material, parent)
            assert binding['boundLinearColor'] == record['color']
            for name, value in params.items():
                if name in binding['scalarReadback']:
                    assert abs(binding['scalarReadback'][name] - value) < 1.e-5
            count += record['role'] == 'cabinSeat'
            inspected.add(material)
        assert count, car['id']
    print(len(inspected), 'distinct imported cabin material slots')
