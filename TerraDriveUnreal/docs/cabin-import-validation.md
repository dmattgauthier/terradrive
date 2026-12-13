# Cabin import verification for PR #29

On `3555f7d`, a complete list of material instances could pass validation
before the first mesh finished importing. The validator now requires a
completed import for the current export and reads the materials bound to
active body sections. Printed gauges and plain switch markings use separate
materials from the roof lining, including after mesh batching.

## Checks after integrating main at `98e7741`

Run the following from `TerraDriveUnreal` with a current source export.

- `node Tools/validate-cabin-finishes.mjs --exported` passed 48 role checks
  and the material batching checks. All 12 stock bodies retained their
  printed gauges. The Wrangler, Bronco and Sprinter kept separate plain
  switch markings. EarthCruiser retained its roof liner and Grave Digger
  had no fabric roof slot.
- `python Tools/test-cabin-import.py` passed eight tests, covering incomplete
  batches, interrupted retries, stale receipts, missing stock or clearance
  assignments, material properties and active slots. The eight tests in
  `Tools/test-material-slots.py` also passed, covering 2,649 assignments
  and 12 cases with overlapping material IDs.
- `node --test --test-skip-pattern="full exporter recovers" Tools/test-source-export-reuse.mjs`
  passed 12 tests. The separate truncated legacy export case was skipped.
  A full 482-mesh export ran directly. The collision bake covered 360 hulls
  on 30 bodies with a maximum sampled support error of 0.250 cm.
- `node Tools/validate-cabins.mjs` checked all 12 assembled cabins, including
  sightlines, steering clearance and lining geometry.

## Unreal import and readback

`Tools/build-native.ps1 -DriveLocalData -SkipBuild -SkipExport -ImportAssets -ImportBatchSize 96`
ran six serial NullRHI commandlets. Each reported zero errors. Peak sampled
GPU temperature was 60.67 °C with a 77 °C cutoff.

`python Tools/validate-cabin-finishes.py --imported` rejected the real
intermediate state after 96 meshes. After all 482 meshes it accepted the
receipt and the active sections on 12 stock and 18 clearance bodies. These
contained 131 cabin bindings (50 distinct materials from eight parents),
30 printed gauge bindings and nine plain switch bindings. The largest
absolute difference in a linear tint channel was below 0.000000026.

The editor used isolated asset copies and the existing Windows editor module.
Unreal logged tangent and normal diagnostics on some meshes. A separate OBJ
check found no collapsed UV triangles among 8,400 stock gauge and switch
triangles. This pass did not build, cook, render or drive the packaged game.

| Input or output | Revision or SHA-256 |
| --- | --- |
| Tested source | `53f1f5d79d5ecea757d2707c08d72c1e0da66fe3` |
| Source export | `f188f3044cf5dc7952913aeb006789e66098801400fe2cce3360c50219e4b675` |
| Verified collision bake | `3cd2fc389ab095601b879a06a59c38b57ea4cbf5e7d789684a32692a7626ebbd` |
| Import receipt | `2320959ffb76c025d908b6a9a241286337d2fadec60b89b3c2074795a0b1d070` |
| UE 5.8 UnrealEditor-Cmd.exe | `4dbab2739e7afef7ec96cdfe48a63211742209f9a56af0620cf228913d64fb0c` |
| UnrealEditor-TerraDrive.dll | `1cec4fcf8c2e5bdf66a83db4153e83cfa57932fae468f6d802c3bfb301047fca` |
| Node 24.19.0 | `3602f2bb1a10f2cbab4c36886218a33c1ab3db87290e73b033c46c77147d0237` |
| Python 3.11.8 | `050919938cef4c0497ea8f7345ef2b5ba34672ea181bc9b5bd125fa453671aba` |

## Earlier reproduction

Before integrating the printed gauge changes from main, the original
validator accepted 32 cabin materials from `Saved/automotive-bindings.json`
during the first batch. The new check rejected the same files. The monitor
stopped that run when it could not confirm a temperature sample. Its logs
were retained. A retry on `eca1016` passed with 381 meshes. The results above
come from the separate 482-mesh run on the integrated branch.
