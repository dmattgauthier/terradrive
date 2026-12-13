"""Offline regression checks. Run python Tools/test-cabin-import.py with Node on PATH."""
import hashlib
import json
from pathlib import Path
import runpy
import shutil
import sys
import tempfile
import unittest
from unittest.mock import Mock, patch

TOOLS = Path(__file__).resolve().parent
validator = runpy.run_path(str(TOOLS / 'validate-cabin-finishes.py'))
recipe = validator['table']
validate = validator['validate_import']


class CabinImportTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        for name in ('Tools', 'SourceAssets', 'Content/NativeData', 'Saved'):
            (self.root / name).mkdir(parents=True)
        for name in ('verify-source-export.mjs', 'source-export-state.mjs'):
            shutil.copyfile(TOOLS / name, self.root / 'Tools' / name)

        data = dict(vehicles=[], assets=[], materials=[], meshSchema=2)
        instances, bindings = [], {}
        for index, model in enumerate(recipe['SEATS']):
            key = f'M_{index:03}'
            record = dict(id=key, automotive='alcantara', automotiveOwner=model,
                          role='cabinSeat', color=[.1, .2, .3])
            data['materials'].append(record)
            parent, params = recipe['cabin_finish'](record)
            parent = '/Game/AutomotiveMaterials/Materials/' + parent
            # The old pre-batch instance report looks complete for the entire fleet.
            instances.append(dict(slot=key, parent=parent, switches={'Use Tint': True},
                                  boundLinearColor=record['color'], scalarReadback=params))
            name = model + '_body'
            gauge = f'M_{index + 100:03}'
            data['materials'].append(dict(id=gauge, role='instruments'))
            data['vehicles'].append(dict(id=model, asset=model, bodyStyle=model, cockpit=dict(material=gauge)))
            data['assets'].append(dict(name=name, slots=[key, gauge]))
            path = '/Game/Materials/Automotive/' + recipe['automotive_instance_name'](record)
            bindings[name] = {key: dict(instance=path, parent=parent, useTint=True,
                                        tint=[.100000001, .2, .3], scalars=params)}
            bindings[name][gauge] = dict(instance='/Game/Materials/' + gauge)

        data['materials'].append(dict(id='M_1101', role='instrumentMarks'))
        data['assets'][0]['slots'].append('M_1101')
        bindings['jeep_body']['M_1101'] = dict(instance='/Game/Materials/M_1101')
        data['vehicles'][0]['tireFits'] = [dict(bodyAsset='jeep_clearance_body')]
        data['assets'].append(dict(name='jeep_clearance_body', slots=['M_000', 'M_100', 'M_1101']))
        bindings['jeep_clearance_body'] = bindings['jeep_body'].copy()
        (self.root / 'Saved/automotive-bindings.json').write_text(json.dumps(dict(bindings=instances)))
        hashes = {}
        for file, contents in [('SourceAssets/import.json', json.dumps(data).encode()),
                               ('Content/NativeData/world.json', b'{}'),
                               ('Content/NativeData/terrain.bin', b'ground')]:
            (self.root / file).write_bytes(contents)
            hashes[file] = hashlib.sha256(contents).hexdigest()
        state = json.dumps(hashes).encode()
        (self.root / 'SourceAssets/export-state.json').write_bytes(state)
        self.marker = self.root / 'Saved/import-complete.json'
        self.receipt = dict(complete=True, meshes=len(data['assets']), meshSchema=2,
                            sourceExportSHA256=hashlib.sha256(state).hexdigest(), cabinBindings=bindings)

    def write_receipt(self):
        self.marker.write_text(json.dumps(self.receipt), encoding='utf-8-sig')

    def test_full_import(self):
        self.write_receipt()
        self.assertEqual(validate(self.root), (12, 13))

    def test_first_batch_alone_fails_even_with_all_instances(self):
        (self.root / 'Saved/import-batch-0.json').write_text('{"start":0,"end":1,"complete":true}')
        with self.assertRaisesRegex(ValueError, 'No completed'):
            validate(self.root)

    def test_retry_invalidates_prior_success_before_importing(self):
        self.write_receipt()
        unreal = Mock()
        unreal.Paths.convert_relative_path_to_full.return_value = str(self.root)
        unreal.AssetToolsHelpers.get_asset_tools.side_effect = RuntimeError('interrupted')
        with patch.dict(sys.modules, unreal=unreal), self.assertRaisesRegex(RuntimeError, 'interrupted'):
            runpy.run_path(str(TOOLS / 'import-assets.py'))
        with self.assertRaisesRegex(ValueError, 'No completed'):
            validate(self.root)

    def test_partial_or_stale_receipt(self):
        for key, value in [('complete', False), ('meshes', 1), ('sourceExportSHA256', ''),
                           ('sourceExportSHA256', 'f' * 64), ('cabinBindings', {})]:
            with self.subTest(key=key, value=value), patch.dict(self.receipt, {key: value}):
                self.write_receipt()
                with self.assertRaises(ValueError):
                    validate(self.root)

    def test_missing_clearance_body_or_seat(self):
        bindings = self.receipt['cabinBindings']
        del bindings['jeep_clearance_body']
        self.write_receipt()
        with self.assertRaisesRegex(ValueError, 'Incomplete body'):
            validate(self.root)
        bindings['jeep_clearance_body'] = {}
        self.write_receipt()
        with self.assertRaisesRegex(ValueError, 'cabin binding'):
            validate(self.root)

    def test_wrong_mesh_binding_or_finish(self):
        slots = self.receipt['cabinBindings']['jeep_body']
        for key, value in [('instance', '/Game/Materials/M_000'), ('parent', 'wrong'),
                           ('useTint', False), ('tint', [0, 1, 0]), ('scalars', {'UV Tile U': 1})]:
            with self.subTest(key=key), patch.dict(slots['M_000'], {key: value}):
                self.write_receipt()
                with self.assertRaises(ValueError):
                    validate(self.root)
        for key in ('M_100', 'M_1101'):
            with self.subTest(key=key), patch.dict(slots, {key: slots['M_000']}):
                self.write_receipt()
                with self.assertRaisesRegex(ValueError, 'instrument material'):
                    validate(self.root)


class SlotBindingTest(unittest.TestCase):
    def setUp(self):
        engine = Mock()
        with patch.dict(sys.modules, unreal=engine):
            self.slots = runpy.run_path(str(TOOLS / 'tire-carcass-materials.py'))
        self.reader = engine.get_default_object.return_value

    def test_reads_actual_parent_and_tint_only_from_active_sections(self):
        mesh, slot, edit, instance = Mock(), Mock(), Mock(), Mock()
        mesh.get_num_lods.return_value = 1
        slot.get_editor_property.return_value = 'M_005'
        mesh.get_editor_property.return_value = [slot, slot]  # abandoned slot at index 0
        mesh.get_num_sections.return_value = 2
        self.reader.get_lod_material_slot.return_value = 1
        mesh.get_material.return_value = instance
        instance.get_path_name.return_value = '/Game/Old.Old'
        instance.get_editor_property.return_value.get_path_name.return_value = '/Game/Suede.Suede'
        edit.get_material_instance_vector_parameter_value.return_value = Mock(r=0, g=1, b=0)
        edit.get_material_instance_static_switch_parameter_value.return_value = False
        edit.get_scalar_parameter_names.return_value = ['UV Tile U']
        edit.get_material_instance_scalar_parameter_value.return_value = 2
        record = dict(automotive='alcantara', automotiveOwner='bronco', role='cabinSeat',
                      color=[.1, .1, .1])
        asset = dict(name='bronco_body', slots=['M_005'])
        actual = recipe['read_body_bindings'](mesh, asset, {'M_005': record}, self.slots, edit)
        mesh.get_material.assert_called_once_with(1)
        self.assertEqual(actual['M_005'], dict(instance='/Game/Old', parent='/Game/Suede',
                                               tint=[0, 1, 0], useTint=False, scalars={'UV Tile U': 2}))

    def test_longer_slot_id_is_not_bound_to_its_prefix(self):
        mesh, slot, other, marks, trim = Mock(), Mock(), Mock(), Mock(), Mock()
        slot.get_editor_property.return_value = 'namespace:M_1101_0'
        other.get_editor_property.return_value = 'M_110'
        mesh.get_editor_property.return_value = [slot, other]
        mesh.get_material.side_effect = [None, marks, trim, marks]
        marks.get_path_name.return_value = '/Game/Materials/M_1101.M_1101'
        asset = dict(name='sprinter_2500_body', slots=['M_110', 'M_1101'])
        self.slots['bind_mesh_materials'](mesh, asset, {'M_110': trim, 'M_1101': marks})
        mesh.set_material.assert_called_once_with(0, marks)
        mesh.get_num_lods.return_value = 1
        mesh.get_num_sections.return_value = 1
        self.reader.get_lod_material_slot.return_value = 0
        records = {'M_1101': dict(role='instrumentMarks')}
        actual = recipe['read_body_bindings'](mesh, asset, records, self.slots, None)
        self.assertEqual(actual, {'M_1101': {'instance': '/Game/Materials/M_1101'}})


if __name__ == '__main__':
    unittest.main()
