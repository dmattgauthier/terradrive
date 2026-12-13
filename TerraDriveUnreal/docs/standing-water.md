# Standing water and wet roads

## Contact with the ground

The export grades the banks before it places the obstacles. After grading the service road and obstacles it recomputes depth from the bed. Each water surface ends at the intersection of the water plane and the one-metre triangles used for tire contact. A dry depression outside either basin stays dry.

The two synthetic beds in [validate-basin-clipping.mjs](../Tools/validate-basin-clipping.mjs) have diamond-shaped shorelines. With half-diagonal *r* and centre depth *r*/4, their exact area is 2*r*² and volume is *r*³/6. At `7d6dc07c694cd8ccde4ab948f425febab0929cef`, the maximum area and volume errors were below 0.0000061 m² and 0.0000029 m³ respectively. The script checked all 263,169 height and surface entries for changes. [The full export test](../Tools/validate-standing-water.mjs) independently integrates the terrain triangles and checks them against the exported surfaces.

## Immersion and forces

Each wheel contributes its submerged area between the bed and waterline. The model discounts the shoulders and the open space in the rim. A track uses the wetted section of an open bogie. The body displaces water separately. Buoyant force equals the estimated displaced volume times 998.2 kg/m³ times 9.81 m/s². The water at an intake is measured relative to a point on the vehicle, so a vehicle above the water on a bridge can stay clear.

The drag calculation uses projected wetted area, local velocity and a coefficient that varies with the ratio of speed to the square root of gravity times depth. [UNSW Water Research Laboratory, vehicle stability tests, Table 6-1](https://www.unsw.edu.au/content/dam/pdfs/engineering/civil-environmental/water-research-laboratory/publications/WRL-TR2017-07-Vehicle-Stability-Testing-for-Flood-Flows.pdf) provides a reference range for the body in broadside flow. The longitudinal and wheel coefficients, trapped-air fractions and venting time constants are estimates. The drag impulse assumes constant submerged area within one physics step.

The game uses still water. The visible wake does not change the water level. Venting changes buoyancy and leaves the simulated vehicle mass unchanged. These approximations cannot determine a safe crossing depth.

## Rain on the paved straight

Rain previously multiplied grip by 0.76 at every speed. The [FHWA review of wet surfaces](https://highways.dot.gov/safety/speed-management/guidelines-use-variable-speed-limit-systems-wet-weather/chapter-2-driver) reports reductions of 20 to 30% even on thin films. I kept 0.76 as the wet multiplier at low speed. The [KIT inner-drum experiments, figures 11–14](https://link.springer.com/article/10.1007/s41104-020-00056-z) found little dependence on film thickness at 50 km/h. They found a greater effect on brake force at 80 km/h. Tire temperature, rubber, tread and slip speed matter alongside drainage.

The game's rain preset assumes a 2 mm film on level pavement. In the [numerical study by Zheng et al., figure 11](https://onlinelibrary.wiley.com/doi/10.1155/2018/5916180), adhesion at that depth fell by 10.9% to 14.8% from 20 to 100 km/h for the two extreme surface textures tested. They used 240 kPa and 3,922 N. I used the middle of this interval, 12.85%, with a squared-speed interpolation from 20 to 100 km/h and a constant value beyond each endpoint. Longitudinal and lateral speeds are measured in the tire’s contact plane. The effect fades with paving coverage and on grades. This approximation leaves the separate load and tire-pressure response intact. Tracks, rocks and loose surfaces keep their previous wet behavior.

A moving loaded wheel now throws a fan of water over the road. Width, rolling speed, film depth and wheel load set its rate. The droplets are groups of particles for display. They do not add ford depth, buoyancy or soil resistance. This model cannot predict full hydroplaning or a particular tire’s wet braking distance.

The Transitions run makes twelve passes on the paved straight. The Civic, Wrangler and stock 6×6 each make a dry and a wet stop in both directions. The fixture sets wheel and chassis speed to 100 km/h once, coasts for at least 0.54 seconds and requests full service braking. It interpolates the 80 and 20 km/h crossings on the measured chassis trajectory. The test checks the whole contact path, reads back grip and spray, and compares each wet stop against its matching dry pass.

## Verification

After a fresh export, run both geometry checks and the standalone simulation tests. Run the packaged cases one at a time with isolated settings.

```powershell
node Tools/validate-basin-clipping.mjs
node Tools/validate-standing-water.mjs
.\Tools\test-core.cmd
.\Tools\verify-fidelity.ps1 -Mode Transitions
.\Tools\verify-fidelity.ps1 -Mode Ruts
.\Tools\verify-fidelity.ps1 -Mode Rollover
```
