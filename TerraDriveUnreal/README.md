# Terra Drive native port

The [wheel and ground update](docs/wheel-ground-detail.md) covers tire geometry, mud and snow pickup, wet surfaces and rolling contact on banked climbs. Press **P** with the default controls to compare dry and wet pavement.

The [fleet realism notes](docs/fleet-field-realism.md) show the exterior changes for each vehicle, braking measurements with garage upgrades and the terrain changes.

**Granite fault-line crawl** is a six-gate rock ascent under **Esc → Challenges**.
The diagonal notch has two clay-lined low corners and can unload one wheel on each axle. Engage both axle
lockers before taking the center line, or follow the blue stakes along the
right-hand bench in low range.

The garage has one **Tires** card with the supported diameters for each vehicle.
Each larger size shows the minimum suspension stage needed to fit it. Install
that suspension first, then choose the diameter. Compound changes width and
grip at the selected diameter. Large kits use reshaped wheel wells and limits
on upward travel or steering to retain clearance. Older saved kits move to the
nearest supported size at or below the saved diameter, with the required
suspension fitted when an explicit kit was already saved.

The [native validation record](docs/granite-tire-fit-native.json) identifies the
tested Windows build and records the drive times, garage checks and rut checks.

Open **Esc → Challenges** on the trail to choose a route. The three newest
terrain courses are Pine Ridge cross-axle crawl, Copper Dunes crest run and
Boreal drift traverse. Each has six marked gates. The new obstacles are part
of the same terrain surface used for wheel contact.

This pass also refines cockpit instruments across all 12 vehicles, adds
directional slate bedding and finer meadow variation, and smooths longitudinal
tire response at pavement and snow boundaries. See the
[native verification record](docs/terrain-challenge-native.json) for build
hashes and the checks performed on the Windows package.

The [expanded roster and fidelity update](docs/expanded-roster-fidelity.md) adds
Grave Digger and the 1998 Impreza 22B STI, tire-size kits through 50 inches,
recovery at the current position, and a bottom HUD with vehicle-safe camera
framing. It smooths Urus hood reflections, blends the Granite Trials approach,
and reduces terrain shading work. Final native checks cover rollover support,
movement/braking, upgrades, tire fit, recovery, ruts and the full quarry trail.
Exact build hashes and measured real-time comparisons are in the
[native evidence record](docs/expanded-roster-native.json).

The [Urus front and Slate Rim follow-up](docs/urus-quarry-fidelity.md)
rebuilds the Urus Performante hood and front bumper and extends the quarry
art through the finish. The stock Urus cleared all 20 gates in the packaged
Windows build. The record includes six later trail views and the matched
1080p performance comparisons.

The [Urus and Slate Rim art pilot](docs/photoreal-pilot.md) reshapes the Urus
side and rear panels and adds scanned stone shelves and scree to a 400-foot
stretch of the quarry. The Windows package passed 306 checks, including the
full 20-gate route. Matched 1080p Cool and Balanced results are in the pilot
notes.

The [terrain and rut refinement](docs/terrain-ruts-26.md) improves meadow scan
detail, distinct terrain patches and damp mud/snow fringes. Tire footprints now
deform both soft materials across a boundary, with blended compaction and
aperiodic displaced banks. Pavement and rock remain rigid. The
[pass 26 evidence](docs/terrain-ruts-native-26.json) records **927 fresh passing
native checks**, **667 standalone simulation checks**, 50 focused terrain views
and 12 selected behavior views reviewed. The current Windows game is
`Build/Windows/TerraDrive.exe`. Capped functional checks establish behavior;
uncapped performance and long-session thermal stability remain unverified.

The [6×6 pickup correction](docs/g63-sixwheel-proportions.md) replaces the low
triangular cargo bar with a full-height hoop and bent rear stays, joins the
tandem fenders, deepens the wood-lined bed and corrects donor panels/steps that
crossed the tires' travel. The physical three-axle spacing and existing garage
profiles are retained. Only the 6×6 body and optional armor mesh inputs change.
The [pass 25 native record](docs/g63-sixwheel-native-25.json) records **226 fresh
passing checks**, ten manually reviewed 6×6 garage views, driving and rollover
review, and exact package hashes. The full content cook uses the previously
accepted native code. These capped functional checks do not measure uncapped FPS.

The [G-Class and vehicle fidelity update](docs/vehicle-fidelity-24.md) adds a
separate G63 AMG 6×6 with three simulated axles, six driven tire contacts and
five differential locks, and replaces the old G63 selection with the newer
G63 4×4². All ten bodies receive contour or equipment changes. The
[Granite Steps revision](docs/rock-garden-fidelity-24.md) restores bounded scan
detail with matching rendered terrain and tire support. Garage format 8
preserves the nine existing profiles and appends the six-wheeler.

[Prior pass 24 native acceptance](docs/gclass-sixwheel-native-24.md) records
**1,762 passing native checks**, the corrected garage/travel physics command,
source/asset hashes, visual limits and its **11.5 GB cleanup**. The current game is under
`Build/Windows/TerraDrive.exe`.

The [EV locker and energy service update](docs/ev-lockers-energy.md) gives
mechanical and virtual axle locks the same left/right wheel-speed constraint.
The garage and Esc menu offer battery charging, refueling and a saved unlimited
fuel/charge option. ICE vehicles have a fuel gauge and consumption; save format
7 preserves existing builds and adds per-vehicle fuel levels.

The preceding [performance review and stall correction](docs/performance-review-22.md) removes redundant terrain collision payloads and full-world repair rebuilds. Matched native trials reduce terrain repair from about 3.04 seconds to 21.1 ms and lower peak process memory. Frame times vary with warm-up and host memory pressure; exact paired results and limits are documented, without a universal FPS claim. The complete quarry trail now has real-time verification. Development uses feature branches and PRs for Code Review; see [the contribution workflow](../CONTRIBUTING.md).

The preceding [boulder, mud and park round](docs/boulders-mud-park-21.md) joins scanned rock seams into solid boulders, adds 24 varied dry/snow rock variants, a wet Blackwater bog and three additional Summit park routes. Low-speed tire holding and real-time jump measurements accompany the changes. Native verification records **1,812 passing checks**, **152 fresh portable checks** and **252 captures actually reviewed**. This includes 344 checks on the final executable and 1,468 on identical gameplay/dedicated-test code before a general-test fixture repair. Browser source, vehicle meshes and current player settings are preserved. See the [native validation record](docs/validation-native.md) for exact build hashes and measured results.

The preceding round used a 20 FPS cap with temperature monitoring. Its prior real-time quarry profile was not repeated at that time. Current targeted performance evidence is in the performance review above; uncapped endurance and PC-crash stability remain unverified. The earlier [adaptive rollover collision correction](docs/rollover-performance-20.md) remains in use.

The preceding [drivetrain, running gear and soil pass 13](docs/mechanical-soil-13.md) added
staged four-wheel drive, low range, axle lockers and portal conversions in the
garage, more detailed moving wheel-area hardware, surface-specific tire spray
and varied physical rut shoulders. Final package verification is recorded in
[validation-native.md](docs/validation-native.md).

The [rollover and coachwork pass 12](docs/rollover-coachwork-12.md) derives solid
body collision from each exported vehicle, addressing the Sprinter's side-roll
burial. It refines all six bodies and adds ten native review views per model.
Use `Tools/verify-rollover.ps1` for the dedicated native rollover fixtures.

The [Civic and Urus contour revision 11](docs/body-contours-11.md) develops the
bonnet, nose and rear closure shapes on both cars and straightens the Civic's
A-pillar edges. Native Art mode adds close bonnet, rear, pillar and overhead
views for those models. Geometry checks report physical relief in inches.

The [fidelity pass 10](docs/fidelity-10.md) reshapes the Urus side panels with a
continuous physical-height grid and shallower handle recesses. Smaller meadow
tufts, lower scanned plant groups and a less saturated ground palette improve
the landscape's scale. Native evidence is recorded in
[validation-native.md](docs/validation-native.md).

The [terrain and vehicle detail pass 9](docs/terrain-models-9.md) adds varied
grass/root patches, continuously warped texture coordinates and clearer snow
wind detail. All six bodies gain curved ceramic glazing borders, and the Urus
gains recessed optical bowls and convex projector lenses. Native evidence is
recorded in [validation-native.md](docs/validation-native.md).

The [coachwork refinement 8](docs/model-refinement-8.md) develops all six vehicle
bodies, including Urus compound surfaces, open Civic grille cells, formed
Sprinter side panels, and SUV bonnet/cowl details. Project-owned Epic Automotive
Materials instances preserve the authored dark carbon tint. The
[rut refinement](docs/rut-refinement.md) replaces repeated pointed soil piles
with continuous rounded grooves, broad bounded shoulders, packed snow and
surface-specific exposed-soil shading. Run `Tools/verify-ruts.ps1` for the
physical profile fixtures and `Tools/verify-winter.ps1 -Mode Art` for all nine
vehicles' current close native views. Art and rut fixtures use the Quality preset at a
20 FPS test cap; player saves and graphics settings are isolated.

Soft-ground footprints now couple tire pressure, sink and the rolling contact
arc, so a loaded tire works the soil supporting its front edge instead of
digging a short pocket beneath its centre. Snow compaction respects a finite
local layer, and sustained wheelspin develops deeper disturbance over time.
`Tools/verify-ruts.ps1 -DrivenOnly` runs the two actual stock-Jeep mud/snow
trials; the complete rut check includes those trials and the six-surface
physical profile fixtures.

Winter Expedition has been removed at the player’s request, including its destination button, travel key, map preparation and cooked-map entries. The proving ground retains its snow region, snow deformation and shared acquired winter textures/rocks. See [destination removal](docs/winter-level.md).

The proving ground gains sharper acquired snow/grass scans, physical snow relief, slushy fringes and more meadow planting. See [winter-ground-detail.md](docs/winter-ground-detail.md). The [vehicle model refinement](docs/model-refinement-7.md) adds recessed Urus geometry, body-detail corrections and revised factory tires/wheels. [Momentum and suspension](docs/momentum-and-suspension.md) explains the shaped undertray and progressive suspension stops. Use `Tools/verify-winter.ps1 -Mode Detail`, `Movement` or `Art` for the focused native checks.

Target: Unreal Engine **5.8.3**, Windows x64. The simulation is native C++, with Chaos rigid-body dynamics, native static mesh assets, procedural terrain and instanced tire spray. There is no web view, JavaScript runtime or HTTP server in the native game.

The [terrain transition update](docs/terrain-transitions.md) replaces hard material boundaries with shared coverage: narrow pavement shoulders, damp mud/marsh fringes, scattered stone and broken snow cover. Ground color, normal detail, roughness, grip and rolling resistance grade through the fringes while terrain interiors stay distinct. Use `Tools/verify-render.ps1 -Mode Transitions` for the focused native checks and boundary captures.

The [rendering and GPU update](docs/rendering-and-gpu.md) corrects angle-dependent quarry rock visibility and adds **Tab → 03 Graphics**. The new default is Cool at 30 FPS; Balanced at 45 FPS and Quality at 60 FPS are selectable. Garage previews run at 20 FPS and background rendering at 15 FPS. Native verification is capped and records GPU telemetry with a conservative temperature cutoff.

The [all-vehicle coachwork round](docs/model-refinement-6.md) revises the six models' glazing, cabin surfaces and body details. It includes open Urus windshield/hatch surrounds, native seat/headrest shading, flatter SUV fender shelves, Civic panel changes, Sprinter liners and HUMMER haunch/mirror changes. Use `node Tools/validate-models.mjs` for the geometry and glazing regression checks; native build evidence is in `docs/native-validation.json`.

The earlier [vehicle and landscape pass](docs/realism-terrain.md) added curved-surface normals and rounded fittings, automotive finishes across the original six vehicles, lighter view-dependent glazing, MW landscape textures/foliage and scanned Winter Scene snow, rock and ice. It requires the acquired **MW Landscape Auto Material** and **Automotive Winter Scene** packs as well as Automotive Materials. The document explains how the packs feed the deformable native terrain and how to add them from your Epic library.

The latest physics correction restores finite-tread support on uneven rigid ledges after the sphere query rejects a side contact. See [ground-contact.md](docs/ground-contact.md) and run `Tools/verify-native.ps1 -GroundOnly` for the focused regression. Current bodies remain procedural approximations; [vehicle-art-production.md](docs/vehicle-art-production.md) describes the recommended mesh, material and reference-review pipeline for a substantial visual improvement.

The Urus art update is described in [urus-automotive.md](docs/urus-automotive.md): reconstructed coachwork, inset glazing, deeper intake and diffuser geometry, dished 22-inch wheels and actual Epic Automotive Materials instances. The material pack is a separately acquired build dependency; its original UAssets are not distributed in this source repository. The reference reconstruction is improved but remains below the precision and detail of a production racing-game vehicle asset.

The latest native model/scenery changes are documented in [urus-slate-rim.md](docs/urus-slate-rim.md): sculpted V8 Urus Performante body/cabin surfaces and the 1,065-foot Slate Rim quarry trail, with matching CC0 cliff, boulder, grass and ground scans. It is the ninth challenge, selectable with J. The previous [body-shapes-and-fab.md](docs/body-shapes-and-fab.md) round retains the other five body refinements, circular Summit loop and African Slate Quarry scenery. Optional Fab content is imported from your own Epic cache; raw licensed assets are excluded from this public source.

## Build

Install Unreal Engine 5.8, Visual Studio with Desktop/Game Development C++, and a Windows 10/11 SDK. Development here uses UE 5.8.3, VS 2026 MSVC 14.51 and SDK 10.0.26100. Node 24 is needed only to convert the supplied source assets. Unreal's bundled Python runs the editor import script.

Before importing, add Epic's free [Automotive Materials](https://www.fab.com/listings/5dd132fe-ee32-4e8c-9cd3-7496547dfb29) pack from your Fab library to this project. Use **Show all projects**, select **TerraDrive**, and choose the nearest available pack version (5.7 in this installation) if the Launcher filters out UE 5.8. Keep the project on UE 5.8.3. The required material parents must exist under `Content/AutomotiveMaterials`; the import script checks for them.

From this directory:

```powershell
.\Tools\build-native.ps1 -ImportAssets -Package
```

The build script uses `TerraDriveTools\UE_5.8` on the checkout drive when that installation exists. It then enables drive-local cache and output paths. For other layouts, pass `-EngineRoot` explicitly. The standard Epic installation is the fallback. Conversion reads the adjacent `TerraDrive-v1.13` folder.

Open `TerraDrive.uproject` to edit. Packaged output is under `Build/Windows/`. Debug symbols stay in `Binaries/Win64` for local diagnosis; packaging omits a second copy. Packaging also regenerates the bounded native garden geology field before staging `NativeData`. Generated assets are recreated with `Tools/export-source.mjs` and `Tools/import-assets.py`; `Content/NativeData` must be staged with the game. `UBA_ROOT` is deliberately project-local so the build accelerator does not need to write to ProgramData.

Run editor import and packaging in a normal Windows process context. A restricted process sandbox can make Unreal exit before logging, and UE 5.8 staging writes a temporary `StagedBuild_TerraDrive.ini` under the installed engine's `Intermediate/Build/BuildCookRun` directory. Automation logs stay in `Saved/AutomationLogs`; importer diagnostics are in `Saved/Logs/import-assets-<start>.log`. The importer uses forward slashes in the Python script argument and requires a fresh completion marker and saved map. Mesh imports run in eight-asset commandlet batches by default to release working memory between batches; `-ImportBatchSize` adjusts that bound. The final batch checks and saves the map and completion marker. Unchanged assets are reused when an interrupted import is restarted.

For an optional **ground-material-only iteration** after the initial asset import, `Tools/rebuild-ground.py` reuses the existing texture loader and ground recipes. It updates dirty project-owned textures/materials and leaves mesh and Fab preparation out of that run. Existing exported data and baked transition masks are required. From this project directory, with the game and editor closed:

```powershell
$groundProject = (Resolve-Path '.\TerraDrive.uproject').Path
$groundScript = (Resolve-Path '.\Tools\rebuild-ground.py').Path.Replace('\','/')
$groundStarted = Get-Date
$groundArgs = @(
    ('"'+$groundProject+'"'), '-run=pythonscript', ('-script="'+$groundScript+'"'),
    '-unattended', '-nullrhi', '-nosplash', '-NoSound', '-stdout', '-FullStdOutLogOutput'
)
$groundProcess = Start-Process -FilePath 'C:\Program Files\Epic Games\UE_5.8\Engine\Binaries\Win64\UnrealEditor-Cmd.exe' -ArgumentList $groundArgs -WindowStyle Hidden -PassThru
$groundProcess.WaitForExit()
$groundProcess.Refresh()
$groundMarker = '.\Saved\ground-rebuild-complete.json'
if ($groundProcess.ExitCode -ne 0 -or !(Test-Path -LiteralPath $groundMarker) -or (Get-Item -LiteralPath $groundMarker).LastWriteTime -lt $groundStarted) {
    throw 'Ground material commandlet did not produce a fresh completion marker.'
}
```

Wait for that commandlet to finish, then run `Tools/build-native.ps1 -Package` for a **full cook**. `-SkipCook` and the C++ staging helper do not incorporate changed materials or textures. The completion marker confirms the material commandlet finished; final rendering must still be checked in the newly cooked game.

The unused Android File Server plugin is explicitly disabled. `Tools/prepare-github.mjs` rejects credential-like configuration values before preparing an upload; do not publish server tokens that Unreal may generate in local settings.

### Automatic Windows installation

Close Terra Drive before building. Every successful `Tools/build-native.ps1 -Package` run (including `-SkipCook`) and `Tools/stage-native-code.ps1` update the main checkout's `Build/Windows` and create or refresh **Terra Drive** on the Windows desktop. Linked Git worktrees use the same installation. Editor and import jobs alone leave it alone.

Launch from that shortcut or `Build/Windows/Start Terra Drive.cmd`. Both use `Build/PlayerData` for your garage, upgrades, settings and records. Running the bare EXE can select a different profile. The installer preserves the old package's Saved folders and imports missing legacy profile files once. Existing profile files take priority.

Packaging stages in a fresh folder and checks both executables, the content containers and any build label. A shortcut failure rolls the swap back. Replaced files remain under `.stage-*/Previous` in the output folder and consume disk space. Keep failed stages for diagnosis. Keep the entire Windows folder together when moving a package.

An explicit `-ArchiveDirectory` also updates the default from a verified copy, excluding the archive's local saves. For isolated candidates or headless CI, use `-ArchiveDirectory <separate-folder> -ArchiveOnly`. Tests use `-ShortcutDirectory` to redirect the shortcut to a disposable desktop. For drive-local tools, logs and caches, pass `-DriveLocalData` with an engine root and archive on the same drive as the checkout. See the [quarry playtest plan](docs/quarry-playtest-plan.md) for storage and verification details.

Drive-local builds store the UnrealBuildTool configuration cache and `.uba` traces under `Saved/BuildData/UnrealUserSettings`. Text build and cook logs are under `Saved/AutomationLogs`. The editor crash monitor also writes there, or to `TerraDriveBuildDiagnostics` at the project drive root when the log path contains spaces. That fallback accommodates Unreal 5.8’s handling of the crash-monitor command line. The build uses the project's `Saved/UnrealBuildTool/BuildConfiguration.xml` for project-specific settings.

The command below runs the native automated driving checks and captures the regions and challenge routes.

```powershell
.\Tools\verify-native.ps1
```

The verifier requires a fresh JSON report, a successful game exit, and all expanded checks passing. Its report and game log are in `Saved/Validation`; rendered screenshots are saved by the packaged game in its `TerraDrive/Saved/Screenshots` directory. These checks cover asset loading, acceleration, braking, steering, snow flotation, soil accounting, region spawns, camera clearance, rollover/airborne contact, moving debris, loop/gap collision, axle lockers, descent assist, nine challenge route spawns, upgrade effects, save/reload isolation, matched stock/tuned driving and garage entry/exit, pressure response, rut continuity and physical scenery contact. They do not establish full behavioral parity with the browser reference.

Use `Tools/verify-electric-pressure.ps1` for isolated nine-vehicle factory/conversion, save migration, moving tire-air and matched road/sand trials. Its user directory is separate from ordinary player settings. `Tools/test-electric-pressure.cmd` runs the portable electric/pressure checks without launching Unreal. Use `Tools/verify-mechanical.ps1` for hardware, save migration, portal ride-height and moving wheel-area checks across all nine vehicles, and `Tools/verify-spray.ps1` for the six material-specific ejection fixtures. `Tools/verify-ruts.ps1` includes physical bank variation, asymmetric displacement, deterministic replay and actual driven mud/snow tracks. Run native checks serially with the game and editor closed before each run.

Use `Tools/verify-native.ps1 -LockersOnly` for the open/locked climb comparison. Each attempt starts with repaired terrain and the same stock setup, so earlier tire ruts and compaction cannot bias the second attempt.

For a C++-only change after a successful cook, `-Package -SkipCook` rebuilds
and stages the cook recorded for the current asset import. The Windows cook
is file-backed so the build can verify the paths and bytes of its complete
payload before staging. Run a full cook after asset or rendering-setting
changes or when the current cooked tree has no matching receipt.
`-ImportAssets -SkipExport` reuses a verified source export. Packaging checks
the export, physical terrain mask, lower-body probes and coachwork hulls
against the completed import receipt. From `TerraDriveUnreal`, recover an
interrupted or older export with
`Tools/build-native.ps1 -ImportAssets -Package`. If the export already
verifies and the asset import is missing or stale, run
`Tools/build-native.ps1 -ImportAssets -SkipExport -Package`. Run
`node --test Tools/test-source-export-reuse.mjs` on Windows to exercise the
interruption and retry checks.

Generated mesh schema 2 accounts for Unreal's OBJ Y-axis conversion. Changing
the schema triggers reimport. Material signatures make interrupted imports
resumable. The native renderer uses screen-space GI/reflections for its
procedural terrain. Source foliage diffuse textures and alpha masks are
imported. OBJ vertex-color variation is currently represented by each
material's average source tint.

For a narrow C++ iteration against an already accepted asset cook, `Tools/stage-native-code.ps1` builds the game target and copies the matching executable/symbols into the packaged folder, checking executable parity and unchanged package sizes/timestamps. It avoids repeatedly archiving unchanged cooked content. It does not cook assets, update external runtime dependencies, or replace the full packaging workflow after content/configuration changes.

## Controls

| Input | Action |
|---|---|
| W / S or arrows | Drive; keep opposite input held through a full stop for 0.65 seconds to select reverse/forward |
| A / D or arrows | Progressive steering |
| G | HUMMER EV SUV with wheels centered at a crawl or stopped. Tap for front steering only, hold six seconds for CrabWalk. Tap again for automatic. |
| G, then N / M | Grave Digger with wheels centered and stopped. Tap G to select independent rear steering. Hold N for a left turn or M for a right turn. Release to recenter, then tap G at rest for assistance. |
| Space | Brake and hold; does not select reverse |
| Right mouse + mouse | Orbit in chase view or look around the cabin. Release to face forward in driver view. |
| C | Cycle from chase to near, driver's seat and back to chase |
| 1–9 | Trail, tarmac, rock, mud, marsh, sand, Summit park, snow, Granite Trials |
| J | Cycle challenge routes, including [Perimeter Expedition](docs/perimeter-expedition.md) |
| V | Open vehicle selection while stopped |
| T | Equip/remove supported flotation tracks while stopped; select the factory diameter in Tires first |
| F / L | Available four-wheel high drive / low range; change near a stop |
| Z / U / I | Rear / front / center differential lock when equipped; stop and select the required driveline first |
| Shift + W | Crawl throttle |
| K | Descent assist on supported vehicles |
| + / - | Raise/lower the front pressure target by 2 PSI; equals/numpad-plus and hyphen/numpad-minus are supported |
| X / Q | Attach/detach nearest standing-tree anchor / reel winch |
| Tab | Open vehicle and upgrade garage while stopped; return to driving |
| Drag / scroll over garage vehicle | Orbit / zoom; Front, Side, Rear and Reset buttons select views |
| Arrow keys / Page Up / Page Down in garage | Orbit / zoom with the keyboard |
| Mouse on garage buttons | Select a vehicle, category stage, reset to stock, or drive |
| Escape in garage | Return to driving |
| P | Dry/rain response |
| R | Right vehicle at its current position; keeps challenge progress, damage and energy |
| Restart route in Esc menu | Return to the region or challenge start |
| Backspace | Repair deformed soil and clear tire marks |
| Esc | Pause menu: controls, graphics, recovery, route restart, energy service and exit |

Gamepad left stick steers. Right/left triggers request forward/reverse; opposite input brakes before selecting direction. The bottom face button is a dedicated brake/hold.

This is a migration preview. Browser regression results are reference evidence, not proof of native parity. See `docs/validation-native.md` for observed native results and remaining limits.

See [offroad-challenges.md](docs/offroad-challenges.md) for route descriptions, driving techniques and the native axle/contact model.

The game opens in the scrollable twelve-vehicle garage. Upgrades save independently for each vehicle. Most parts have three stages, while the Tires card lists every diameter the vehicle supports. Drivetrain, differential, portal, EV conversion and tire-air stages retain factory capabilities and describe the current configuration separately from factory-character notes. The Upgrades menu shows actual front/rear PSI, the front target, air-system status and **−2 / +2** and **ROAD PRESSURE** controls. Rear pressure follows the vehicle's axle-pressure ratio. Garage adjustment and vehicle selection service the saved target immediately; installed trail systems change actual pressure over time and pause beyond their operating speed. Seven terrain surfaces use layered photographic textures, normal maps and world-space variation. See [pass 14](docs/expedition-electric-14.md) for current stages and pressure behavior, and the earlier [garage-and-terrain.md](docs/garage-and-terrain.md) for the original integration.

Player-facing measurements use mph, feet/inches, pounds, PSI, horsepower and pounds-force. The new tire-contact and model pass is described in [terrain-interaction-and-models.md](docs/terrain-interaction-and-models.md). Run `Tools/test-core.cmd` for the standalone simulation checks.

Earlier controls and researched refinements for the original six vehicles are described in [vehicle-model-research.md](docs/vehicle-model-research.md). Their regression coverage includes brake input/holding, forward/reverse wheel orientation, Hummer physical ride height, garage camera persistence and separate tire/rim scaling. The earlier nine-vehicle additions are described in [pass 14](docs/expedition-electric-14.md); the current twelve-vehicle roster is documented in [expanded roster fidelity](docs/expanded-roster-fidelity.md).

See [lighting-tracks-urus.md](docs/lighting-tracks-urus.md) for the original V8 Urus Performante, brake/reverse lights, CC0 scan sources and photographic sky. Vendored native sources are under Vendor/Environment. Run Tools/fetch-environment-assets.py only to recover missing source downloads; normal builds use the included offline copies.

The corrective [surface deformation round](docs/surface-deformation.md) replaces dark off-road tread ribbons with physical grooves, raised shoulders, compacted snow, light dusty dirt trails and bent grass instances. Rubber skidmarks are restricted to pavement traction loss. Backspace repairs terrain, plants and marks. The same document records the inspected Fab library, the downloaded quarry pack and additional free asset candidates.
