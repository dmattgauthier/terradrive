"""Run with Python 3. No editor, graphics device or acquired materials needed."""
import json
from pathlib import Path
import runpy
import sys
import unittest
from types import SimpleNamespace
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
with patch.dict(sys.modules, unreal=SimpleNamespace(MaterialEditingLibrary=None, EditorAssetLibrary=None)):
    bind = runpy.run_path(str(ROOT / 'Tools' / 'tire-carcass-materials.py'))['bind_mesh_materials']


class Mesh:
    def __init__(self, keys):
        self.slots = [SimpleNamespace(get_editor_property=lambda name, key=k: key) for k in keys]
        self.materials = [None] * len(keys)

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
