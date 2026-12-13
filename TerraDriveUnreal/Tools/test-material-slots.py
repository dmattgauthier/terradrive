"""Run with Python 3. No editor, graphics device or acquired materials needed."""
import json
from pathlib import Path
import runpy
import sys
import unittest
from types import SimpleNamespace
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
reader = SimpleNamespace(get_lod_material_slot=lambda mesh, lod, section: mesh.lods[lod][section])
editor = SimpleNamespace(MaterialEditingLibrary=None, EditorAssetLibrary=None, StaticMeshEditorSubsystem=None,
                         get_default_object=lambda _: reader)
with patch.dict(sys.modules, unreal=editor):
    recipe = runpy.run_path(str(ROOT / 'Tools' / 'tire-carcass-materials.py'))
    bind = recipe['bind_mesh_materials']
    verify = recipe['verify_body_finishes']


class Mesh:
    def __init__(self, keys):
        self.slots = [SimpleNamespace(get_editor_property=lambda name, key=k: key) for k in keys]
        self.materials = [None] * len(keys)
        self.lods = [list(range(len(keys)))]

    def get_num_lods(self):
        return len(self.lods)

    def get_num_sections(self, lod):
        return len(self.lods[lod])

    def get_editor_property(self, name):
        assert name == 'static_materials'
        return self.slots

    def set_material(self, index, material):
        self.materials[index] = material

    def get_material(self, index):
        return self.materials[index]


class Assignments(unittest.TestCase):
    def test_sprinter_reordered_and_cached(self):
        names = ['M_103', 'M_105', 'M_106', 'M_1033', 'M_1053', 'M_1063']
        asset = {'name': 'sprinter_2500_trail_clearance_body', 'slots': names}
        expected = {k: object() for k in names}
        keys = [names[i] for i in (3, 0, 5, 2, 4, 1)]
        mesh = Mesh(['import.' + key + '_0' for key in keys])
        self.assertTrue(bind(mesh, asset, expected))
        self.assertEqual(mesh.materials, [expected[k] for k in keys])
        self.assertFalse(bind(mesh, asset, expected))

    def test_rejects_unidentified_or_unknown_slots_before_changes(self):
        names = ['M_103', 'M_1033']
        for key in ['M_10335', 'M_1033_M_103', 'None', '']:
            with self.subTest(slot=key):
                mesh = Mesh(['M_1033', key])
                with self.assertRaises(RuntimeError):
                    bind(mesh, {'name': 'body', 'slots': names}, dict.fromkeys(names, 1))
                self.assertEqual(mesh.materials, [None, None])

    def test_unnamed_slot_with_one_unambiguous_material(self):
        mesh = Mesh(['Default'])
        self.assertTrue(bind(mesh, {'name': 'pin', 'slots': ['M_000']}, {'M_000': 1}))
        self.assertEqual(mesh.materials, [1])

    def test_bound_interfaces_and_live_sections(self):
        asset = {'name': 'body', 'slots': ['M_521', 'M_1033']}
        finishes = {'M_521': 'MI_Vehicle_g63six_plastic_M_521', 'M_1033': 'M_1033'}
        mesh = Mesh(asset['slots'])
        bind(mesh, asset, finishes)
        verify(mesh, asset, finishes, set(finishes))
        mesh.lods = [[0, 0]]
        with self.assertRaises(RuntimeError):
            verify(mesh, asset, finishes, set(finishes))
        mesh.lods = [[0, 1]]
        mesh.materials[1] = 'M_103'
        with self.assertRaises(RuntimeError):
            verify(mesh, asset, finishes, set(finishes))

    def test_old_rim_slot_must_be_unused_on_every_lod(self):
        asset = {'name': 'rim', 'slots': ['M_762', 'M_029', 'M_761']}
        finishes = {k: k for k in asset['slots']}
        mesh = Mesh(['M_762', 'M_761', 'M_030', 'M_029'])
        mesh.lods = [[0, 1, 3, 0, 0], [3, 0]]
        self.assertTrue(bind(mesh, asset, finishes))
        self.assertEqual(mesh.materials, ['M_762', 'M_761', None, 'M_029'])
        mesh.lods[1].append(2)
        with self.assertRaises(RuntimeError):
            bind(mesh, asset, finishes)

    def test_scan_closure_keeps_its_own_material(self):
        mesh = Mesh(['M_461', 'Terrain_rock'])
        mesh.materials[1] = 'cap'
        self.assertTrue(bind(mesh, {'name': 'scan_native_boulder_02', 'slots': ['M_461']}, {'M_461': 'stone'}))
        self.assertEqual(mesh.materials, ['stone', 'cap'])

    def test_missing_active_appearance(self):
        with self.assertRaises(RuntimeError):
            bind(Mesh(['M_103']), {'name': 'van', 'slots': ['M_103', 'M_1033']}, {'M_103': 'glass'})

    def test_exported_catalogue(self):
        path = ROOT / 'SourceAssets' / 'import.json'
        if not path.exists():
            self.skipTest('Run export-source.mjs to check all imported names')
        total = collisions = 0
        for asset in json.loads(path.read_text(encoding='utf8'))['assets']:
            slots = asset['slots']
            finishes = dict(zip(slots, range(len(slots))))
            mesh = Mesh(slots[::-1])
            with self.subTest(asset=asset['name']):
                self.assertTrue(bind(mesh, asset, finishes))
                self.assertEqual(mesh.materials, list(reversed(range(len(slots)))))
                self.assertFalse(bind(mesh, asset, finishes))
            total += len(slots)
            collisions += sum(any(m in k for m in slots[:i]) for i, k in enumerate(slots))
        self.assertGreater(total, 0)
        print(f'{total} assignments, {collisions} former prefix collisions')


if __name__ == '__main__':
    unittest.main()
