# Stock road performance

These are the real-world comparisons and assumptions for the road model. The figures in the first table are reference values. Packaged measurements are still pending.

## Reference conditions

The comparison uses the installed powertrain, axle ratios, tires, default drive mode and factory pressures. Timing starts at throttle application. For comparison with published results the fixture records the first 0.3048 m, the former 3 mph timing threshold, and the 60 and 70 mph speed crossings. Car and Driver [changed its rollout convention in 2019](https://www.caranddriver.com/features/a30085446/acceleration-testing-procedure-change-rollout/). Its [braking procedure](https://www.caranddriver.com/features/a32018270/how-we-test-cars/) includes repeated, instrumented stops. Here each direction uses a single stop. The native fixture does not measure brake fade or mimic preloading the transmission at launch.

| Case | Reference acceleration | Reference stopping distance from 70 mph | Differences and evidence |
| --- | ---: | ---: | --- |
| Wrangler Rubicon | 7.5 s | 212 ft | [JL four-door V6 automatic on 285/70R17](https://www.caranddriver.com/reviews/a23030392/2018-jeep-wrangler-jl-four-door-rubicon-automatic/), earlier model year, old timing |
| Bronco Badlands | 6.2–6.3 s | 189–197 ft | [Wildtrak](https://www.caranddriver.com/reviews/a39937813/2021-ford-bronco-4-door-wildtrak-by-the-numbers/) and [First Edition](https://www.caranddriver.com/reviews/a37103139/2021-ford-bronco-first-edition-v6-by-the-numbers/) tests share the 2.7 and ten-speed. They have 35-inch MTs. The Badlands has 33-inch ATs. |
| Civic Sport | 8.8 s | 170 ft | [2022 2.0 CVT sedan](https://www.caranddriver.com/reviews/a39599595/2022-honda-civic-sport-by-the-numbers/), same powertrain, all-season 18-inch tires |
| Sprinter Crew | 11.6 s | 194 ft | [Earlier 3.0 V6, 6,016 lb](https://www.caranddriver.com/reviews/a15126133/2010-mercedes-benz-sprinter-test-review/), heavier test van, old timing |
| HUMMER EV SUV | 3.5 s estimated with launch mode | 199 ft | [GMC, p. 8](https://www.gmc.com/content/dam/gmc/na/us/english/index/about/download-brochures/2024-models/GMTH23CT000-2024-HUMMER-EV-SUV-FO-031924.pdf#page=8) gives the launch claim. [The instrumented SUV](https://www.caranddriver.com/reviews/a43294574/2024-gmc-hummer-ev-suv-drive/) used 22-inch ATs and reported different results with the launch program disabled. Our 3X uses the Extreme Off-Road tires. |
| Urus Performante | 3.0 s | 152 ft | [Instrumented 657 hp car on 22-inch Trofeo R](https://www.caranddriver.com/reviews/a43720085/2023-lamborghini-urus-performante-by-the-numbers/), 1 ft rollout. [Lamborghini](https://www.lamborghini.com/original/DAM/lamborghini/facelift_2019/model_detail/gateway_urus/performante/2022/banner/pdf/2023/04092023_URUS%20PERFORMANTE_DIGITAL_BROCHURE_WCAG_EN.pdf#page=26) specifies 3.3 s to 100 km/h and an eight-speed automatic. |
| EarthCruiser EXP | — | — | [Isuzu’s 6.6 V8 and 6L90](https://isuzucv.com/en/app/site/pdf?file=npr-hd_gas_specs.pdf) supply 425 lb-ft at 3,800 rpm and 350 hp at 4,500. [EarthCruiser](https://earthcruiser.com/earthcruiser-announces-next-generation-overland-vehicle-platform/) fits its own transfer case and axles. No comparable instrumented run for the body, load and tires. |
| G 580 | 4.1 s | 162 ft | [Test vehicle on Falken road tires](https://www.caranddriver.com/reviews/a60733534/2025-mercedes-benz-g580-ev-drive/). Surface grip and equipment can differ. |
| G 63 4×4² | 5.0 s to 100 km/h | — | [ADAC](https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/mercedes-benz/g-klasse/463-facelift-6/333606/). [MotorTrend](https://www.motortrend.com/reviews/2022-mercedes-amg-g63-4x4-squared-first-drive-review) lists 5.0 to 60 mph as a manufacturer estimate |
| G 63 AMG 6×6 | 7.9 s to 100 km/h at 4.1 t | — | [2013 drive](https://mbpassion.de/2013/11/unserer-erstkontakt-unsere-testfahrt-im-ultra-gelaendewagen-der-g63-amg-6x6/) and [second account](https://www.t-online.de/mobilitaet/autos/id_66375018/mercedes-benz-g-63-amg-6x6-.html) for the heavier derivative. The game uses [3,850 kg](https://gazoo.com/catalog/maker/MERCEDES_BENZ/GCLASS/199412/10090782/). The 5.9 s to 60 mph figure is from a [prototype drive](https://www.caranddriver.com/reviews/a15115267/mercedes-benz-g63-amg-6x6-prototype-drive-review/). It is an estimate. |
| Grave Digger | — | — | [Edmunds](https://www.edmunds.com/car-reviews/features/testing-the-grave-digger-monster-truck.html) discusses the unconventional tires and axle mass of an earlier competition truck. No representative 70 mph stop. |
| Impreza 22B STI | 4.7 s | 164 ft | [Period test](https://www.caranddriver.com/reviews/a15140145/subaru-impreza-22b-sti-archived-test-review/), old timing, driver-launched five-speed. Its rolling start took 6.3 s. |

Acceleration is to 60 mph unless a different terminal speed is given. The timing data are a guide to the scale of each vehicle’s performance. Tests of a different tire, body, launch program or vintage have additional uncertainty. No measured target is used as a velocity command.

## Road load

I used [EPA test-car target loads](https://www.epa.gov/compliance-and-fuel-economy-data/data-cars-used-testing-fuel-economy) from the [2024 workbook](https://www.epa.gov/system/files/documents/2025-05/24-testcar-2025-05.xlsx) and [2025 workbook](https://www.epa.gov/system/files/documents/2026-01/25-testcar-2026-01-21.xlsx). The table identifies spreadsheet rows for these specific revisions. All are reported tests. [EPA's coastdown analysis](https://www.epa.gov/sites/default/files/2020-05/documents/sae-2020-01-1064-use-trans-data-isola-indiv-loss-coastdown-road-load-coeff.pdf#page=2) explains the target curve `A + B v + C v²`. With v in mph the result is in lbf. The table uses target coefficients and omits dynamometer settings.

| Application | Year / row | Test vehicle ID | A | B | C | Total N at 60 mph |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| Bronco 2.7L 10-speed, 4.46 | 2024 / 750 | MLA60032 | 48.13 | 0.2982 | 0.04577 | 1027 |
| Civic 4DR 158 hp, selectable CVT | 2024 / 1674 | EM4T1C | 31.43 | -0.1444 | 0.0192 | 409 |
| HUMMER EV SUV 804 hp | 2024 / 1455 | RVTCB210 | 54.26 | 0.3984 | 0.04629 | 1089 |
| Urus Performante | 2024 / 4147 | LB636_16891 | 65.05 | 0.1686 | 0.03167 | 842 |
| G 580 with EQ Technology | 2025 / 2737 | N465PSM120x4-Z2558 | 49.46 | 0.2532 | 0.03917 | 915 |
| AMG G 63 4×4² | 2024 / 2542 | G463E40DETC-Z2367 | 66.32 | 0.7234 | 0.066 | 1545 |

The EPA terms describe the whole vehicle in the tested configuration. They include losses from the air, drivetrain and tires. Treat the coefficients as a starting point for these six trims. Wheels, tires and test weights can differ. For vehicles without a matching test, the game estimates projected area from the assembled body and wheels and uses an estimated drag coefficient.

## Cornering and stopping

Braking distance and steady cornering describe a complete vehicle. Weight transfer, road texture, aerodynamics and tire temperature all affect the result. The initial estimates use the 70 mph stop and 300 ft circle where available. A friction ellipse couples the two demands.

The lateral curve uses the [Fiala expression in section 2.2, equation 6](https://ddl.stanford.edu/sites/g/files/sbiybj25996/files/media/file/marty_avec2018_fullpaper_0.pdf#page=2). Small slip angles first develop cornering force in proportion to the contact load. As more of the contact patch slides, force approaches the loaded tire's friction limit. I used [NCHRP 774, figure 49 and table 24](https://www.me.psu.edu/toboldlygo/Publications/Reports/nchrp_rpt_774.pdf#page=76) and a [205/65 R15 summer tire experiment, figures 4–8 and tables 2–3](https://mdpi-res.com/d_attachment/sensors/sensors-22-06380/article_deploy/sensors-22-06380-v2.pdf?version=1661437919#page=14) to bound the initial slopes. The latter measured a lag between changing the slip angle and reaching steady cornering force. I used the published speed and load fit within a limited range of equivalent loads, with numerical damping for coarse frames. This is an estimate for the other sizes, particularly large low-pressure tires. The coefficients are listed with the native model codes in [road-calibration.mjs](../Tools/road-calibration.mjs).

## Pressure controls on the G 63 6×6

The starting road pressure was 32 PSI. The [AMG technical release, tire pressure control section](https://a2.myautoworld.com/4821/) describes four 20 L tanks, separate axle circuits, beadlock wheels and an inflation time under 20 seconds from 0.5 to 1.8 bar. [Mercedes Japan, p. 2](https://www.mercedes-benz.jp/news/release/2014/20140425_1.pdf#page=2) also identifies the sand function. The game uses those examples as its stock minimum and road setting. These are simulation values.

Use the usual pressure keys for all wheels. Hold Crawl (Left Shift on the default keyboard) and tap the pressure keys to cycle forward or backward between all, front, middle and rear. Release Crawl and use the same keys to adjust the selected pair. The HUD lists the readings from front to back. The three dial faces from the vehicle branch use the same axle readings when both changes are installed. A common adjustment brings each axle back to the shared target gradually. A garage service sets it immediately. Individual offsets last for the outing. Changing vehicles restores the stored common setting, keeping the existing settings and upgrade formats. An optional field carries a common sand setting below the older 8 PSI save minimum. The pressure array still encodes 8 PSI in that case so earlier versions can read the save.

The calculation assumes constant temperature, a 103 L cavity per tire and a 10 bar starting reserve. The valve rate of 0.98 PSI per second approximates the published inflation time with a full reserve. Valve behaviour, delivery, temperature and tank pressure are estimates. In the game an empty supply leaves the compressor to do the work. Vented air leaves the circuit.

## Reproduce

Use a fresh Windows package with the matching data export. From the Unreal project run each test separately. The road tests use a fixed clock and NullRHI. Their reported durations measure simulated motion.

```powershell
node Tools/validate-road-calibration.mjs
node Tools/validate-road-projection.mjs
.\Tools\verify-road.ps1 -Mode Road -Hz 60
.\Tools\verify-road.ps1 -Mode Strip -Hz 60
.\Tools\verify-road.ps1 -Mode Street -Hz 60
.\Tools\verify-road.ps1 -Mode Coast -Hz 60
.\Tools\verify-road.ps1 -Mode Circle -Hz 60
.\Tools\verify-road.ps1 -Mode Range -Hz 60
.\Tools\verify-road.ps1 -Mode Lift -Hz 60
.\Tools\verify-road.ps1 -Mode Air -Hz 60
```
