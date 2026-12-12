# Wheels, weather and ground contact

Drive the Wrangler through Rutted Hollow or Boreal Snow Basin, then return to hard ground. Look along the tread shoulders as the tires turn. The snow clears faster than the clay. On pavement, press **P** with the default controls to compare the same patch of road in dry and wet conditions.

## What changed

- Beveled tread blocks follow the crown and wrap around the shoulders. Five patterns serve 11 stock tires and 67 larger fits. The 66-inch truck keeps its dedicated chevrons. Raised lettering and ribs sit in the curved rubber. Tire kits keep the vehicle's tread family when the compound changes.
- The Wrangler and Bronco have open door pulls with mounting pads and shaped mirror housings. The Wrangler also has fitted hinge leaves. Both SUVs and the Hummer carry the new tread on their exposed spares.
- Each loaded tire picks up mud, snow, dust and moisture according to its own surface mix, load and tread travel. Spinning in a rut counts. Parked, airborne and overturned wheels and track pods skip pickup. Water rinses the tread. This transient finish follows the tire through rotation and deformation. It leaves the grip calculation and the 36 contact height samples intact.
- Asphalt chips, wind-scoured snow crust and damp clay in packed rut floors add local variation. Rain darkens the ground and gives flatter hard surfaces a stronger sheen. This uses the existing rain switch and grip multiplier. The underlying terrain heights and surface coverage stayed byte-identical to the pre-export files.

## Rolling direction

Projecting the wheel heading onto a compound slope could introduce sideways slip during straight rolling. The force calculation now follows the intersection of the wheel plane and the contact plane, using the axle crossed with the contact normal. Tire marks and rut headings follow that direction.

For a wheel rolling at 10 m/s along the grade on `z = 0.5x + 0.25y` in wheel coordinates, the old projection reported 1.085 m/s of false side speed. The new basis gives zero within 1e-12 m/s across 15 grade and bank combinations in both directions. This is an analytic geometry check. The fleet has no instrumented road-test calibration for these maneuvers. Model shapes and material pickup rates remain estimates.

## Fresh source checks

- `Tools/test-core.cmd` passed 1,953 checks, including 1,024 checks of the material byte layout. The remaining checks include rolling contact and pickup, shedding and rinse behavior.
- `validate-tire-mold.mjs` checked closed tread blocks, 6,336 crown, groove and shoulder rays and 2,628 sidewall probes. Minimum embed was 0.823 mm and minimum relief was 1.224 mm. Crown radius matched within 0.001 mm. The most detailed stock tire had 33,200 triangles.
- `validate-door-hardware.mjs` measured 25.49–32.54 mm of hand clearance across eight pulls and checked 48 mirror samples. The running gear, 12-model and export validators passed. `validate-tire-fit.mjs --expect-vehicles=12` passed 582 checks over 67 kits. The smallest sampled clearance was 18.47 mm on the 6×6.
- The ground detail and blend validators exercised 11,036 and 6,862 scalar shader cases respectively. The export comparison found 98 changed meshes among 381 imports. The 12 vehicle specifications outside model metadata and all tire menus matched the prior local export.

## Windows build

The following measurements use the freshly packaged Unreal 5.8.3 Development build `wheel-ground-detail-1`. The runs used isolated profiles, offscreen 1600 × 900 rendering, a paced 20 Hz fixed clock and a 77 °C GPU stop threshold. These are functional checks. They do not measure real-time throughput.

| Artifact | Git revision or SHA-256 |
| --- | --- |
| Tested source | `ca165d9a6bb797edce1492dafae2c40071444819` |
| Win64 game executable | `1a58de94d380cc9d09d52ade2b7dc4f6a390ab5d73e2d155a2aed44dc7bc2be4` |
| Source export | `ad23f8b06e3363c2302645e3f3307a02287cdfb78f542214d6eed846dc7c05d5` |
| Vehicle collision | `4a23762b5c080b3384e809cdd00746e4ff9dc0430313b58f9e691fbbc41605f8` |
| Asset import | `9aa9c6b327dccc46ed246e259dbb137af83f3e95b55085cc58eabc4a481060ee` |
| Cooked tree | `5cbafe92568fbf9a218cfb53efbc55b2d9ed7d973c80b22da387115913035591` |

All 693 checks passed across 13 runs of `Tools/verify-fidelity.ps1`. The runs produced 147 captures, zero reported runtime errors and a peak GPU reading of 61.42 °C. The largest sampled difference between the rendered rut and collision height was 1.218 mm at the dirt–rock boundary. The installed executable and staged content matched every run. All six player files matched their pre-installation hashes.

| Mode and coverage | Checks |
| --- | ---: |
| Ruts, including two driven passes | 119 |
| Detail, including dry and wet asphalt | 19 |
| Art, 10 views each of Wrangler, Bronco and Hummer | 33 |
| Carcass, including unloaded wheels and pressure changes | 21 |
| GraniteFit, 50-inch Hummer at both steering locks and 16 PSI | 4 |
| Rollover, quick in-place recovery on Wrangler and EarthCruiser | 200 |
| Transitions and RutTransitions, seven material boundaries | 117 |
| Movement, coasting, 12 suspension and braking trials and a barrier | 145 |
| SixWheel, including acceleration and braking with conversions | 35 |

| Stock Wrangler surface | Forward distance | Deepest rut | Rear trail coverage | Weakest coating signal across four tires |
| --- | ---: | ---: | ---: | ---: |
| Mud | 10.0018 m | 45.63 mm | 100% | 92.55% |
| Snow | 10.0293 m | 44.01 mm | 100% | 100% |

In both drives, displaced soil plus compaction matched the excavated volume. At the same tarmac point, grip changed from 0.98 to 0.7448 with unchanged height. The rain parameter reached 680 ground components and the granite surface. The 42-inch tire compressed 44.4, 21.2 and 13.3 mm under comparable loads at low, road and high pressure respectively.

All 12 vehicles crossed the rounded rise from an 8 m/s launch and slowed below 0.1 m/s after three seconds of braking. The Subaru's visible body probes dipped 7.67 mm below the surface on the rise and 12.10 mm during braking. The Urus reached 0.41 mm below the surface while braking. Both registered physical body contact and passed the existing 30 mm visible overlap limit. The [earlier fleet run](fleet-field-realism.md) recorded the same three minima with matching test settings on source `56de2715f6e5ecd91411abe656b37d4df4c092a1`, executable SHA-256 `baa50460b4bfd169394bb0be932398496c6178b1688b51b9995d867b7ad03650`. That comparison uses historical logs and adds no checks to this build.

## Build diagnostics

The first editor compilation stopped on C4458. Renaming the shadowing local resolved it. The final cook reported zero warnings and errors. The separate mesh import still reported tangent warnings on some Wrangler, Bronco, Hummer and 6×6 meshes. A source comparison with `f61b2cb` found unchanged counts of collapsed faces, degenerate UVs and missing normals on the four sampled bodies and rims. The four sampled tire meshes had zero in each category. Local shading artifacts can remain.
