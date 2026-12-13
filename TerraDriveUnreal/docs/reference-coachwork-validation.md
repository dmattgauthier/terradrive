# Native vehicle verification

This report accompanies the [vehicle reference and fitting notes](reference-coachwork.md).

## PR #23 review fixes

The Win64 Development build used revision `99c674d25432c79e3e2c3529840f592d661f9c0d` (Git tree `TerraDriveUnreal` at `e118b6f72e4d162bedc7d3d7fe328aad7fe37e05`). Executable SHA-256 was `41c9194efed5ce2252d11e1ddd45d6c3f3c14c84a07461b0b5292d59fc7df6d3`. All five cooked package files matched the original package by SHA-256. Only the executable and build metadata changed in the isolated test copy.

- **RainGlass** passed 102 checks. Vertex distance alone missed the interior of the 6×6 rear window. Selecting glass triangles by closest point produced 11.9113 cm² of projected fracture triangles spanning the center of the pane after a 9 m/s strike.
- **Cockpit** passed 250 checks. The factory POWER gauges previously stayed at zero with a gasoline engine installed. From rest at 60% throttle, peak readings were 19.82% for the HUMMER (stage 1) and 51.62% for the G 580 (stage 2). Both tracked delivered wheel power divided by installed rated power within 0.2 percentage points. The charge arcs stayed off.
- **Interface** passed the same 170 checks through both `verify-energy.ps1` and `verify-fidelity.ps1`. Both now require the four rear steering binding checks. On the new report, `test-interface-coverage.ps1` rejected a 166-row sample and a 170-row sample with one binding check replaced by a duplicate.
- **Damage** passed 294 checks across 12 vehicles with 57 verified captures. The coverage test rejected all three corrupted reports.
- **EnergyLock** initially passed 134 of 135 checks. The preserved failure shows a version 6 fixture containing 14 upgrade slots per car. The corrected fixture uses nine cars with 13 slots each, removes the newer fuel fields and checks that distinct engine stages survive migration. The save loader is unchanged.

Only `TerraEnergyLockValidation.cpp` changed for the rerun at `b895f8d84556274a2bb29446163b4cf7fc488f3d` (Git tree `TerraDriveUnreal` at `aa79ac415793af235b8b39e7807417b0858163f2`). EnergyLock passed all 135 checks on executable SHA-256 `50c4b0ac4dac64e3f17170322a90bcce2aac42b8c264a5c6f0c9833f1e9438f9`. The other four suites ran on the first executable.

These five suites passed 951 checks counting Interface once. Runs were serial, offscreen and bounded with isolated settings, a 14 or 20 FPS cap and a 77 °C guard. Peak GPU temperature was 58.15 °C. Four player files retained their original hashes. These runs establish functional behavior only. The original 15-suite results below are historical.

## Original vehicle package

The original binary predates the review fixes, validation changes and standard donor correction.

| Package input or output | Git ID or SHA-256 |
| --- | --- |
| Git revision | `ae2a5cf523bc7baf41d06319a7f25de41c584a0c` |
| Native source tree (Git object) | `7f522dcaf622c7df6fee3906e2e45241e9c873cb` |
| Windows executable | `63c8cafc75dc42412be3b84f22b51fcdc9587c9cb8c69db4e7d5ea317468d113` |
| Source export | `9252d81c42b8dcc9a8e125bba7a74eb1b5923af9f7ab8c4c4728bad9ae64315b` |
| Terrain blend | `25dd591f11fbd2aa15d740ee06929e81738daae5c1ee40a4cfef4cd6fc7ab3f7` |
| Collision | `36dcf3126e17c8928d8b3cf3edf53e25f6f97ac88db7687b856617da74196cd6` |
| Asset import | `8492a6d4d454411d97506c069fc3102d103a1bc3d95a55d860346ca0918d94bb` |
| Cooked tree | `0eec73472bbe034a58250f420c302818df9ae70ac900e567babb2fcce6b18350` |

## What the game checked

All 3,936 checks in these 15 suites passed. The runs produced 1,376 captures. Peak GPU temperature was 63.60 °C with a 77 °C guard. These were serial, offscreen functional tests with isolated settings and capped presentation. Most photo sequences used 1280 × 720. The driving clock was fixed for repeatability. No frame throughput or real-time handling conclusion follows from the timings.

| Suite | Checks | Captures | Peak GPU temperature |
| --- | ---: | ---: | ---: |
| SixWheel | 35 | 6 | 63.60 °C |
| Cockpit | 248 | 106 | 62.45 °C |
| Mechanical | 781 | 24 | 62.42 °C |
| Coachwork | 152 | 98 | 61.79 °C |
| Expanded | 380 | 33 | 54.73 °C |
| Art | 132 | 120 | 58.52 °C |
| RainGlass | 101 | 89 | 57.03 °C |
| Winch | 288 | 36 | 55.05 °C |
| Carcass | 33 | 12 | 55.94 °C |
| Interface | 170 | 26 | 56.25 °C |
| GraveRecovery | 34 | 6 | 54.99 °C |
| Ruts | 117 | 16 | 54.39 °C |
| Recovery | 48 | 8 | 55.20 °C |
| Rollover | 685 | 76 | 57.23 °C |
| Orbit | 732 | 720 | 59.44 °C |

### Axle geometry and usable space

The packaged program read back each body and its attached fixed underbody in the vehicle's coordinates. These are triangle counts for the clearance test, which includes the body but excludes moving wheels. The 50 wheel positions account for 1,962 poses. The two rear exhaust and reservoir checks on Grave Digger add 244. The sweep includes a 5 mm clearance allowance. Each pose spans the suspension travel at that steering angle. The largest discrepancy in the 12 assembled vehicles' track, travel and 11 parking diameters was 0.0489 mm relative to the game's build dimensions. This measures consistency of the assembly. The sources for the dimensions and their uncertainty are in the reference notes.

| Model | Body triangles | Underbody triangles | Wheel poses | Track per axle (mm) | Bump / rebound per axle (mm) | Turn diameter (m) |
| --- | ---: | ---: | ---: | --- | --- | ---: |
| Wrangler Rubicon | 767,846 | 3,376 | 152 | 1,636 · 1,636 | 105 / 150 · 107 / 148 | 11.826 |
| Bronco Badlands | 777,525 | 5,744 | 146 | 1,651 · 1,651 | 93 / 129 · 107 / 152 | 12.130 |
| Civic Sport | 610,138 | 6,336 | 140 | 1,536.7 · 1,564.64 | 62 / 98 · 71 / 89 | 11.613 |
| Sprinter 2500 | 1,251,809 | 4,864 | 156 | 1,708 · 1,714 | 79 / 101 · 80 / 100 | 13.777 |
| HUMMER EV SUV | 761,693 | 8,016 | 232 | 1,863 · 1,863 | 143 / 187.2 · 148 / 182.2 | 10.790 |
| Urus Performante | 1,658,649 | 10,064 | 178 | 1,695 · 1,718 | 78 / 112 · 85 / 105 | 11.800 |
| EXP98 | 758,642 | 3,296 | 116 | 1,780 · 1,780 | 100 / 170 · 102 / 168 | 10.973 |
| G 580 | 428,873 | 6,128 | 132 | 1,638 · 1,637 | 94 / 146 · 101 / 139 | 13.600 |
| G 63 4×4² | 429,280 | 5,552 | 136 | 1,764 · 1,758 | 126 / 134 · 132 / 128 | 13.400 |
| G 63 AMG 6×6 | 425,894 | 3,200 | 146 | 1,774 · 1,774 · 1,774 | 141 / 139 · 145 / 135 · 145 / 135 | 14.900 |
| Grave Digger | 279,884 | 64 | 286 | 2,720 · 2,720 | 342 / 420 · 342 / 420 | independent |
| Impreza 22B STi | 302,090 | 6,368 | 142 | 1,480 · 1,500 | 55.41 / 124.59 · 89.78 / 90.22 | 10.400 |

At low speed the HUMMER moved 7.59 m forward and 0.97 m sideways in CrabWalk. Grave Digger's powered rear-steering trial rotated the vehicle 36.14° over 6.09 m, with a peak lateral contact speed of 0.119 m/s. The ideal rolling calculation was 40.52°. These figures describe the test, with tire slip, friction and the approximated mass distribution active.

### Visual checks

Every vehicle has the same 10 exterior and cabin inspection views, 48 azimuths at 7.5° spacing, eight detail frames and four hub-height elevations. The steering column camera looks down the shaft so it can catch a wheel assembled upside down, overlapping keys and misaligned spokes. Other checks exercise the moving dials, driver camera, live mirror targets, dirt, rain, glass, winch line, articulation, recovery, impacts and rollover. Screenshots and third-party references stay local or at their original links.

On the 6×6 the instrument needles followed tire pressure through 32.00, 30.81 and 22.00 PSI. The largest readback difference at the three sampled times was below 0.000001 PSI. This build has one target shared by all three circuits. Independent pressure controls are a separate change. The full-lock probe measured at least 26.719 mm between the tire envelope and the suspension hardware at each of four portal stages.

The profile, settings and log files checked before and after the run retained their original six hashes. The previous and current vehicles are both available in the local comparison gallery. The asphalt captures show hard-edged dark patches behind the 6×6. The test also revealed that one grey suede material had been used for multiple seat and roof surfaces. Changes to road transfer and upholstery are outside the package identified here.

### Further tests on this executable

The full-lock steering test passed 728 checks. The body contact run passed 577 checks with 96 captures. Five checks passed on changing the fitted body after damage. The full damage run passed 294 checks and produced 57 verified captures after the verifier change described below. These results are separate from the 15 suites in the table. The standalone C++ test program passed 1,666 simulation checks.

### Source geometry

The reference inspection passed 765 checks across 12 vehicles. The wheel tests covered 2,182 stock positions in the source geometry. The equipment tests sampled 48,688 poses for 67 kits. There were 90 pillar probes, 18 shoulder-belt guides, five harness legs and 20 lower trim returns. The rain checks measured 23 front blades and five rear blades over 127 poses. Front separation was at least 31.76 mm. Rear blade carriers were checked with 522,560 probes. These are mesh measurements. They cannot establish production tolerances or measured grip.

### Preserved failures and corrections

- The original damage verifier expected nine vehicles. The first 12-vehicle run completed with a clean game exit, 294 unique cases, no failed case and no reported render errors. Its receipt still failed because it expected 228 checks and collected just 45 captures. The new verifier at `cb755df68e8ac27fadec92b57f9b0ac785febe89` checks 22 cases per car, two extra garage cases on vehicle 8 and four per terrain boundary. It rejected each of three corrupted test matrices with unchanged totals. The rerun used the same Windows executable. The startup log change is outside that executable.
- Of 23 source suites, 22 passed at the packaged revision. The standard G 63 comparison fixture failed at rear heater strip 5. The standard pane is 271 mm lower than the 4×4² pane. At `2caabbb0397614f452bdd14ee29ece9ae2184c96` the standard fixture uses the lower pane dimensions and explicitly checks both bus bars. That test then exposed the donor inheriting the portal truck’s 2,872 mm wheelbase. The fixture now takes the 2,890 mm wheelbase, tracks and tires from the separate standard AMG reference. At `a9ccd4c9057f0b3cd68b535bec88516e0195d67a`, the standard-shape run passed 98 checks. The two production portal bodies retained their own tests. The stock 12-vehicle roster has no standard-height G 63.

## Reproduce

From the Unreal project directory, use the build and dependency instructions in [the native README](../README.md). This revision requires a fresh source export, import and cook. Run one command at a time.

```powershell
.\Tools\build-native.ps1 -ImportAssets -Package -ImportBatchSize 96 -CookShaderWorkers 3
.\Tools\test-core.cmd
node Tools/validate-reference-coachwork.mjs
node Tools/validate-cabins.mjs
node Tools/validate-windscreen.mjs
.\Tools\verify-fidelity.ps1 -Mode Expanded -CaptureWidth 1280 -CapturePace 14
.\Tools\verify-fidelity.ps1 -Mode Cockpit -CaptureWidth 1280 -CapturePace 14
.\Tools\verify-fidelity.ps1 -Mode Orbit -CaptureWidth 1280 -CapturePace 14 -TimeoutSeconds 2400
```

The suite names in the table are `Tools/verify-fidelity.ps1 -Mode` values. The Orbit output is the longest image sequence. Do not count verification images as evidence of a particular playing frame rate.

## Earlier attempts

The old install used for the side-by-side camera pass came from `ca165d9a6bb797edce1492dafae2c40071444819` with SHA-256 `1a58de94d380cc9d09d52ade2b7dc4f6a390ab5d73e2d155a2aed44dc7bc2be4`. It already had the wheel and ground work. It is a visual comparison, with no inference about performance or the effect of this branch alone.

The logs, screenshots and packages remain in separate local directories under `Saved/CoachworkAtlas`. Below are the failing native runs and the successful intermediate builds used for inspection. Counts from these packages are excluded from the final run.

| Run | Source | Windows executable SHA-256 | Findings |
| --- | --- | --- | --- |
| 01 | `e10c83ce542350b6369b69d04c948e5a1863411f` | `393a0cd5af54626ccdef92b8f7c6c4be16b3c6a857f5b513b4086d9569baf94c` | Expanded 347/350 and Mechanical 674/722. Urus tire and outlet fit, garage portal height and rim expectations. |
| 02 | `75668822843d18a8c378058b1fa4f99e235f3bd4` | `024ef0f26c6cf088168b18c4742417b2cc2f6ba2d99a163c52afe233daf3ccf0` | Coachwork 139/150 and Orbit 680/684. The spray fixture failed its left-wheel test and the orbit cropped the competition tires. |
| 03 | `c140b6d4982bd05f39e17f8131e3501d3c3b66f1` | `ba72211c38ad433097835ded63a36dcd7a413a241823face275804405f70af61` | Mechanical 762/767 and Coachwork 149/150. Front linkage and material slot count. |
| Probe 03 | `4a7e7e14c0f9d0824bc0dde67b45e2da6036b00c` | `84b400cdbca3fd684ed2b7b667220b111da5b5d067a4a3e0179436fba1940684` | Reused 02 assets. Expanded 348/350. Urus towers failed the front tire clearance sweep. |
| 05 | `e9ef0c83f96ce5c7d403b9ece7ca328dac490efb` | `4aefff2502b83d3f1abd424e3b8736c13b369d8810fa393c6b6c1da5a88fff64` | First six camera and geometry modes passed. Driver view still needed model-specific instruments and mirrors. |
| 07 | `ee980061bc426c5da8201af052ec99160e2b07ee` | `4a031fd0dbee51d64cf790b428649ca519d270f7478a561aa9f6df63d2a48007` | 2,269 checks passed before the latest Performante, Civic, instrument and underbody changes. |
| 08 | `73367442290e670936a8367045336fdc8ba723ba` | `07fd90118a3c7505a473a87a92c59f33c185786789a8ac7ee2afb31058e90cde` | Carcass 19/21. The readback still expected two flat substitute guards. Twelve other suites passed. |
| 09a | `9d948b6835f731db16499d81103fff4f8c46e127` | `ac57f1c44aa31390051f71fd44238104680b30c9ee5153d88e91a392e3ecb0be` | Carcass 23/24. The JL nose comparison sampled 90.24 mm too far forward. The following build moved the probes to the axle midpoint coordinate system and reduced the guard height tolerance from 13.5 to 3 mm. |
| 09b | `3262d96b00498f955feccf71047a370ad52d9173` | `545fdb8422e29802ce8bb0c1e3ff61a51321d46a5ca1aea8bd2991ad5a32dfaf` | Carcass 24/24, Cockpit 208/209. The Bronco's bank and grade check differed from the visible pose by 0.6248° on a 0.6° threshold. The inclinometers now sample the post-physics pose. The test takes the worst error over the entire launch and requires less than 0.01°. |
| 09c | `08acf93e91f1821e3667e78a9edc334439253caf` | `2f2019ad9c62c485fdd79439cae6cfb8b609faa0ae83156f40b1eddea89876d6` | Cockpit 209/209, 80 captures, 72.23 °C peak. Maximum recorded angle error 0.00° on Bronco, Hummer and Urus. |
| 10 | `4fe4355eaed48a5b6586b60700fea8a6c44f03ed` | `c167e7eaeafc84db13807d3d164153950533b86d57efd748a1ad778144032dcb` | 1,520/1,520 across Carcass, Cockpit, Coachwork, Mechanical, Expanded. All 728 turning checks passed, peak 75.96 °C. |
| 11 | `740948282c1fec5ee2c1e9b1edb53a5436cee07c` | No executable | Editor compilation caught a shadowed radius and a wrapped mesh pointer. |
| 11b | `399a24354f88598c6e75b9b46579c952c389b14b` | `ac3c4e6cfe7953a70d80ab6153569f888916f4cf1ec92db3a57bdb554b7e87a7` | RainGlass 63/74, 74 captures, 71.63 °C peak. Film cleared but all 11 powered blade sets lacked a cooked motion map. |
| 11c | `2d9988e61dec629cb5e20325beff402aabb61fbc` | `7a8f90bdd6ad1f10978b4bebd6e66fc618c3df4ab0091f77b5409cc09f88f27a` | RainGlass 73/74, 74 captures, 73.98 °C peak. Only the Sprinter wipers remained parked. A separate Winch run passed all 288 checks across 36 captures, peak 73.50 °C. |
| 11d | `0e0bffda1fedd28abba3f3b0310360b9aec70a54` | No executable | Batch 0 stopped on legacy rim slot `M_030` after the importer started requiring exact names. |
| 11e | `738ff77afbc58c2d2e51c4b56b6294df2661057f` | No executable | Import batch 96 stopped because the new check expected `M_521` as the final object name. The G 63 6×6 uses an automotive child material. |
| 11f | `c9fa510d14bdfa7abb9e17a74d380b464d90a774` | `7a8f90bdd6ad1f10978b4bebd6e66fc618c3df4ab0091f77b5409cc09f88f27a` | Reimported the same geometry with the corrected material lookup. RainGlass 74, Art 132, Coachwork 150, Carcass 33, Cockpit 209, Mechanical 777, Expanded 351 and Winch 288 all passed, 471 captures, peak 72.61 °C. |
| 12 | `026cc584b1f7fc82140120f1d6d55bf54d8c8ca0` | `c70defaa2c50d323c50007cb241a98a985a0bec648c44f45b869df3cee37bb43` | RainGlass 101 checks and 89 images. The 1600 × 900 Art run stopped at 77.25 °C after 101 captures. 12b repeated Art from launch at 1280 × 720 with the same graphics preset and clock. It passed 132 checks and produced 120 images, peak 75.82 °C. |
| 13 | `f622d5ff47a80c97eabebea971f5992c0d648fed` | `0c8d3858d5d805171dc4a966d58015508ac8f422da1c915e51cced020c8e318e` | The 1280 × 720 Expanded pass stopped at the 77 °C thermal cutoff after 16 captures, peak 77.14 °C. In the initial HUMMER check the turn command overlapped the selector release. The rack correctly refused the change. |
| 13g | `0ec4bf438c34d0e253782e070373f20439b7bd75` | `e11a1b1c0c1ad893d87bb8210e286ce5804d08e035612d89cbcafc13f428f1ae` | After the timed input correction and offscreen pacing, 374/375 Expanded checks passed. The rear switch gave 4.23° of yaw with zero front lock but the two-second pulse travelled 0.71 m against a 1 m minimum. The new test uses a 1.8 m target, keeps the lower bound, adds a steering arc check and times out after five seconds. |
| 13i | `9af7fac85ec9d731e5b043bbc3fb01e79a70bb44` | `4dbc1fabd41a07cd775a6d8e2309c436c4cfe4a3af671795bc009ab433750cb0` | 374/375 Expanded. The 20% launch turned 4.69° over 1.85 m against a first-order no-slip prediction of 12.56°. That prompted a separate low-speed arc test with tire telemetry, followed by an opposite turn under power. |
| 13j | `2a7d5bf0dcf92943dc66c9c7016df47fb85ffa7c` | `778459e5519fd650dfc9b1254a4d112fbc37eec465165191ee7e34e9360bff1c` | With the old body inertia, crawl yaw 9.70° over 1.82 m against 11.88° for no slip. The opposite turn passed 1 m/s, then side speed oscillated above 3 m/s. Net yaw was −0.30° over 6.10 m and peak normalized longitudinal slip 0.638. Failed powered turn. |
| 13k | `f766d1be63da47bb9752061d1308ebd2759255be` | `842d267f148a9e93616877ce547ed23b76e471f3b9641c1a8493be946d9a4885` | 3891 checks across 15 native suites, 1348 captures, peak 64.83 °C. Powered rear-steer turn reached −36.14° over 6.09 m. |
| 14a | `728b434947bf560a645e71a3065c468f8ebd9a71` | `85e7beb822c1963c41ea407d4d5b4eb9bd42948375193ab4fd888b39ddefdff7` | 3915 checks across 15 suites, 1360 captures, peak 68.19 °C. Includes the stay, Civic headlight and steering wheel fixes. Predates the door trim, narrower track and air hardware. |

Builds 04, 06 and 09 stopped at compilation. The next revisions fixed Unreal object pointer access and shadowed identifiers. Earlier source checks also caught interference at the EXP steering wheel, Civic light guide and gauge faces. The native checks now measure actual pressed metal on the Wrangler and the G 580 with vertical intersections at nine and eighteen positions, respectively. Counts still cover the separate rail webs, backing and cross braces.

The first tire-fit validation on 10 stopped on a duplicate local variable declaration. After revision `4b82a3a`, `icefit10-tire-fit` passed 586 checks over 67 kits on those same meshes, minimum gap 18.36 mm. The static cuts retained a conservative margin. The independent checker used the new Hummer rear rack value.

In 11b the binding call was unreachable under the scan-only check. The new code binds the wiper maps before material setup, checks the custom output and checks the actual texture on fresh and cached materials. The separate packaged test reads each cooked material and its texture dimensions.

The initial hardtop shortening (`ht14`, local diagnostic before `b994778`) failed the wheel and pressed guard cuts. It also relocated the Bronco's straight side return. The revised tests cover both that return and the forward-facing fold. `old14-armor` found overlaps on 11 accessory sets with all tire options. The first tow measurement hit a triangulation seam on the 22B eye. Paired sections now straddle that seam.

11c exposed a prefix collision. The old importer assigned the Sprinter glass finish `M_103` to the arm slot `M_1033`. It also confused `M_1053` with `M_105` and the optional `M_1063` liners with `M_106`. The new importer matches complete IDs, checks unknowns before rebinding and checks the body slots after import. `slots11d` ran four Python tests, including 2,561 reversed-order assignments across 482 exported meshes and the eight previously ambiguous slots.

`slotInventory11d` inspected all 482 cached mesh tables. `sectionCheck11d` read the rendering section indices for all 29 meshes with surplus slots. Nine disused rim slots had no section references. The other 24 belonged to the rock repair tool, with three active caps. The importer leaves the caps to that tool and only skips an unknown ID when no LOD uses it. `slots11e` passed seven tests at `738ff77`, including the same 2,561 assignments, multi-LOD references and an independently finished rock cap.

The corrected readback compares each live section’s interface against the resolved parent or child. The eight tests in `slots11f` include a renamed child, a missing section and a previously cached wrong binding.

The 11f Python-only import change reused 11c's executable. Its cooked tree hash is `c84c20478bd5be6ee31707e9534369dce7ad5c71901914a17e23ab9a33997154`. The two Sprinter blades appeared in the working and parked views. The newer wagon panes, 3X nose, rear arms and level cameras came later.

In the first rear-arm source trials, `fix12a` caught an unclosed traversal and `fix12b` measured from the wrong side of the lift-glass seal. `diag12c` found that the 203 mm Ford blade cleared 12.4% of the glass. The revised crank moves the same blade across 15.5%. The arm passes above the bottom seal and below the lamp carrier. `fix12d` caught a width check that included the flare of the rubber. It now measures the lip at 41 stations and the parked angle separately. `fix12e` found that the G 580 box handle had moved off a sample when the upper part of the box narrowed. The back is now a single plane, with the two pivots on one vertical axis. Four gate checks ran together in `fix12f`, 253 assertions.

Run 12 used cooked tree `a7bbe2a6da7b4a9950e58b82f47fb69027651734297069a1daf0859f3ce69ef1`. The six-second hold, independent rear switch, revised portal dimensions, corner closures and less regular water distribution came after that package.

The first independent-steering sweep in `a13` found a 74.8 mm incursion by a Grave Digger lamp into the padded rear tire envelope. The new rail bracket moves both light pairs inboard. The old nearest-triangle filter in `b13` excluded all of the now distant frame at two angles. The broad phase for the 66-inch tire includes an extra 340 mm without shrinking the tire or changing the collision test. The worst gap after the move was 16.5 mm beyond the pad. Early rear-corner checks used stale section names and assumed one plane for both returned pieces. The new check samples both faces along the local normal at six stations. The first visibility rays in `d13` caught the fan guard in front of a reverse light. `e13` tests the extended lenses off the shared centre vertex in four places on each side.

`f13` measured the Wrangler hood at 1.550, 1.470 and 1.360 m across, checked both sets of lamp centres on the JL and Ford and measured their mirror spans. The JL steering sweep checks the narrower sheet and wider flare at 176 poses.

The editor compile at `5ac1b7860b4f1bf3121202df81b62c652cac3374` caught a reference to a private field. The independent steering check now reads the published wheelbase. These revisions share cooked tree `6a78433c51db6cecd75d9d0b8cf7e373adb70b1638aa0655e58a64273ccebc38`.

The last rolling pass in 13k preceded the 6×6 stay and rear-quarter changes, recessed Civic lamp chambers and individual steering controls. It uses the same cooked tree as 13. The reference views also exposed the inverted steering wheel in the racing cab. The new shaft camera and visibility checks cover the corrected orientation.

The source trial `helm14a` found two forward rays hitting parked wipers and partial occlusion of the racing tachometer by a crossbar. I swept the eye and hub through 88 combinations on the two AMGs and traced the tachometer against the wheel and cage at five depths. The final centre of the tachometer is 75 mm to the left of the hub and 27 mm above it. All 192 probe points must be visible. The 6×6 rake check initially measured from the leading edge of an angled tube cut. The corrected test uses the centre of each end ring. It also samples the hidden cut and the visible tip separately on all four legs.

The initial editor build at `64235e2f178bfade538bf1bae5bb373b13c30edd` failed in the new wheel section check. The mesh getter returns Unreal's object pointer wrapper. Declaring the receiving pointer type explicitly fixed the C++ deduction error. No game ran from that attempt.

The first cabin pass (`liner15a` after `728b434`) exceeded the G 580 limit at 454,466 triangles. Independent checks also counted 208,848 Grave Digger vertices and 200,573 Subaru vertices. The 6×6 side-board probe struck the new, taller pressure-vessel housing. The fixes retain the geometry limits. The G steps now use straight extrusions between the two rounded ends. The 22B cargo dividers are flat, the racing seat and engine use shared vertices and the bed still has four boards above the housing. The new probe requires a different named board at each height. In the next run the 6×6 tank became the first surface at the old liner test point. The revised fixture checks both the tank and the wall below. The editor compile at `d484a7330f9e8c3aa00ab070f7b10e2189603179` caught a name collision with a hub offset. The corrected location helper is called `BeamPickup`.
