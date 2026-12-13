# Cabin import verification for PR #29

The former exporter reused the roof material for gauge marks. The importer
also prepared its fleet-wide instance report before binding any mesh. On the
first real batch, the validator from `3555f7d` accepted that report and counted
32 cabin materials while the first body was still importing. The new check
rejected the same files. The first run stopped when the monitor
could not confirm a GPU reading after batch one. Its logs and report were retained locally.

## Checks on the PR branch

- `node Tools/validate-cabin-finishes.mjs --exported` passed the 48 role
  assignments and the dial, pointer, display and batching checks. All 12
  exported models retained their seats. Seven had separate untextured
  markings, including 160 triangles on Grave Digger and 80 on EarthCruiser.
  EarthCruiser retained its roof lining. Grave Digger had no roof slot.
- `python Tools/test-cabin-import.py` passed eight tests. They cover valid,
  partial, interrupted and stale imports, missing body and slot evidence,
  incorrect material properties, active sections and overlapping material IDs.
- Twelve export and receipt tests passed with `node --test --test-skip-pattern="full exporter recovers" Tools/test-source-export-reuse.mjs`.
  Two fixtures needed missing dependencies for staging and terrain baking.
  The separate truncated-legacy-export test was skipped. A full PR export ran
  directly with the existing material ID cache.
- The collision bake verified 360 hulls for 30 bodies. Its maximum sampled
  support error was 0.351 cm. Instrument markings remain excluded from the
  structural geometry.

## Unreal import

`Tools/build-native.ps1 -DriveLocalData -SkipBuild -SkipExport -ImportAssets -ImportBatchSize 96`
ran in four serial NullRHI commandlets. The new validator rejected the
intermediate state after the first 96 meshes. All four batches then finished
with zero errors, covering 381 meshes. Peak sampled GPU temperature was
59.93 °C against the 77 °C cutoff.

`python Tools/validate-cabin-finishes.py --imported` accepted the completed
receipt for this export. The active sections on 12 stock bodies and 18
clearance variants yielded 85 upholstery and lining bindings (32 distinct
materials, eight parents) and 17 plain instrument bindings. The largest
absolute linear tint channel difference was below 0.000000015. The receipt
is required even if `Saved/automotive-bindings.json` lists every instance.

## Scope and hashes

The editor used isolated copies of the local assets and the existing Windows
editor module. The collision and slot checks cover this PR's source. No game
build, cook, visual comparison or driving test ran in this pass. Unreal
reported tangent diagnostics on several meshes. A separate OBJ check found
no zero-area UV triangles among the 8,476 new marking triangles.

| Input or output | Revision or SHA-256 |
| --- | --- |
| Tested source | `eca1016fc9649dd85929543933c7ac86bb7eb241` |
| Source export | `770fac2e486f5e76f0fba672e43193c8b6cf32113919aeb6546b697ed9be8888` |
| Vehicle collision bake | `aff90979b69a16b7e6e5f6401b59a9b2454ff963ea3b1a509743b946a97ecd41` |
| UE 5.8 UnrealEditor-Cmd.exe | `4dbab2739e7afef7ec96cdfe48a63211742209f9a56af0620cf228913d64fb0c` |
| UnrealEditor-TerraDrive.dll | `1cec4fcf8c2e5bdf66a83db4153e83cfa57932fae468f6d802c3bfb301047fca` |
| Node 24.19.0 | `3602f2bb1a10f2cbab4c36886218a33c1ab3db87290e73b033c46c77147d0237` |
| Python 3.11.8 | `050919938cef4c0497ea8f7345ef2b5ba34672ea181bc9b5bd125fa453671aba` |
| Import receipt | `b9889bde37e216e85410056c388a1c740bff6e82e337be6297c5916f099e7905` |
