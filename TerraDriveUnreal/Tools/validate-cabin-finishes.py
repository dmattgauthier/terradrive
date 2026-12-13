"""Run without Unreal. Add --imported to verify the completed Unreal import."""
import json
from pathlib import Path
import runpy
import subprocess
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
        assert resolve(dict(slot, role='instrumentMarks')) == (None, {})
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


def validate_import(project):
    marker = project / 'Saved/import-complete.json'
    if not marker.is_file():
        raise ValueError('No completed asset import. Run build-native.ps1 -ImportAssets.')
    receipt = json.loads(marker.read_text(encoding='utf-8-sig'))
    if receipt.get('complete') is not True or not receipt.get('sourceExportSHA256'):
        raise ValueError('Incomplete import. Finish all mesh batches with build-native.ps1.')
    source = json.loads((project / 'SourceAssets/import.json').read_text(encoding='utf8'))
    export_hash = subprocess.check_output(
        ['node', str(project / 'Tools/verify-source-export.mjs')], text=True).strip()
    if (receipt['sourceExportSHA256'] != export_hash or receipt.get('meshes') != len(source['assets'])
            or receipt.get('meshSchema') != source['meshSchema']):
        raise ValueError('Import receipt does not match the current source export.')

    records = {r['id']: r for r in source['materials']}
    bodies = {a['name']: a['slots'] for a in source['assets'] if a['name'].endswith('_body')}
    bindings = receipt.get('cabinBindings', {})
    if bindings.keys() != bodies.keys():
        raise ValueError('Incomplete body readback. Reimport all stock and clearance bodies.')
    if {car['bodyStyle'] for car in source['vehicles']} != models.keys():
        raise ValueError('Missing fleet models in the export.')

    inspected = set()
    for car in source['vehicles']:
        names = {car['asset'] + '_body'} | {fit['bodyAsset'] for fit in car.get('tireFits', [])}
        for name in sorted(names):
            gauge = car['cockpit']['material']
            if gauge not in bodies[name] or records[gauge]['role'] != 'instruments':
                raise ValueError('Missing instrument face on ' + name)
            has_seat = False
            for slot in bodies[name]:
                record = records[slot]
                parent, params = resolve(record)
                actual = bindings[name].get(slot, {})
                if record.get('role') in ('instruments', 'instrumentMarks'):
                    if actual.get('instance') != '/Game/Materials/' + slot:
                        raise ValueError(f'Wrong instrument material on {name} {slot}')
                if not parent:
                    continue
                expected = '/Game/Materials/Automotive/' + table['automotive_instance_name'](record)
                if record['automotiveOwner'] != car['bodyStyle'] or actual.get('instance') != expected:
                    raise ValueError(f'Missing or incorrect cabin binding on {name} {slot}')
                if actual['parent'] != '/Game/AutomotiveMaterials/Materials/' + parent:
                    raise ValueError(f'Wrong parent on {name} {slot}')
                tint = actual['tint']
                if (actual['useTint'] is not True or len(tint) != 3 or
                        not all(abs(a - b) < 1.e-5 for a, b in zip(tint, record['color']))):
                    raise ValueError(f'Wrong or disabled tint on {name} {slot}')
                for key, value in actual['scalars'].items():
                    if not abs(value - params[key]) < 1.e-5:
                        raise ValueError(f'Wrong {key} on {name} {slot}')
                has_seat |= record['role'] == 'cabinSeat'
                inspected.add(slot)
            if not has_seat:
                raise ValueError('No seat upholstery on ' + name)
    return len(inspected), len(bodies)


if __name__ == '__main__' and '--imported' in sys.argv:
    try:
        count, bodies = validate_import(root)
    except (ValueError, KeyError, OSError, subprocess.CalledProcessError) as exc:
        sys.exit(f'Cabin validation failed: {exc}')
    print(count, 'distinct imported cabin material slots across', bodies, 'bodies')
