# AMG A35 garage

The default page is the 3D showroom with the approved v5 Mercedes-AMG A35 model. Switch between Jupiter Red (589) and Patagonia Red metallic (993) using the paint controls or ?paint=jupiter and ?paint=patagonia. The original parts and repair guide is available at ?model=original (garage.html). The showroom model contains no image textures. The lighting is a procedurally generated CC0 studio HDR environment.

Click **Enter car** (or the car itself) to drive a small loop on the showroom floor. WASD or arrow keys drive; on a phone, use the on-screen pedals. **R** revs, **RACE START** holds brake and throttle, **F** gets out once stopped. The Exhaust panel switches exhaust voicings (stock, Akrapovič, Milltek, Remus, Armytrix) and Comfort / Sport / Sport+ drive modes. Engine audio is layered from close-mic CC0 exhaust loops in five RPM bands, with short overrun pops and a short garage reverb, and it starts only after that click. See [CREDITS.md](CREDITS.md).

## Original repair guide

Interactive 3D repair and parts guide for the **2019 Mercedes-AMG A35 4MATIC** hatchback (W177), the first A35 release. Plain JavaScript and [three.js](https://threejs.org), with no build step and no framework.

The app is modeled on [Garage by iprotsiuk and contributors](https://github.com/iprotsiuk/garage): orbit the car, hide the body, click a part, follow a job. This first pass is a shippable body, wheels, brakes, engine-bay outline and two jobs.

**The 3D car is approximate.** There is no LiDAR scan and no licensed mesh. The model is generated in the browser from published hatchback dimensions and photographs. It is meant to be recognizably an A35 in ruby red, not a factory CAD surface.

## Run it

You need Python 3 and a browser.

    python3 -m http.server 8000

Then open http://localhost:8000. There is nothing to build.

    node scripts/check-data.mjs

checks that jobs, parts and procedures agree.

## What it does

- Orbit, zoom and reset the view
- Hide the body to show the wheels, brakes, chassis outline and engine bay
- Open the hood
- Click a part for its name, what it does, and any specs
- Follow **Engine oil and filter** and **Change a road wheel**
- Values that are not confirmed on a real car are marked **check**, and the app says “Check on car”

## The car in this repo

| Item | Choice |
|---|---|
| Model | Mercedes-AMG A 35 4MATIC, W177 hatchback |
| Year | 2019, first release (world premiere October 2018, European market launch January 2019) |
| Paint | designo Patagonia Red metallic, code 993. Screen colour is an approximation |
| Wheels | Standard 8.0 J × 18, 5-twin-spoke, with 235/40 R18 tires. 19 inch wheels were optional |

Patagonia Red reached the compact range in late 2019, after the A35 launch. Early cars were offered in other colours, including Jupiter Red. This guide uses 993 because that is the ruby red named for the brief.

## Dimensions and specs used

| Size or value | Figure | Source |
|---|---|---|
| Length, width, height, wheelbase | 4436, 1797, 1405, 2729 mm | Mercedes-AMG A 35 4MATIC press data, 2018. Some later sheets list width as 1796 mm |
| Track, front / rear | 1573 / 1570 mm | Same press data |
| Front / rear overhang | 917 / 790 mm | Mercedes-AMG A 35 dimension drawing; also auto-data.net |
| Engine | M260, 1991 cm³, 225 kW (306 PS), 400 N·m | Same press data |
| Brakes | Front 350 mm 4-piston, rear 330 mm | Same press data |
| Oil capacity with filter | 5.5 litres | Mercedes-Benz owner’s manual, A-Class hatchback, A 35 4MATIC |
| Oil approval | MB 229.51, 229.52, 229.61, 229.71 | Same owner’s manual |
| Wheel bolts | 80 N·m first stage, then 130 N·m | A-Class hatchback owner’s manual, changing a wheel |
| Drain plug | 40 N·m, new sealing ring | Workshop excerpt for engine 260 in model 177. Marked **check** |
| Oil filter cap | 25 N·m | Same workshop excerpt. Marked **check** |

Socket sizes and jacking-point pictures are marked `?` or **check** where the owner’s manual does not give them.

## Layout

| Path | What |
|---|---|
| `index.html`, `app.css`, `js/`, `lib/` | The app |
| `data/` | Car, parts, jobs, procedures, tools, safety |
| `model/` | Place for future glTF files. Empty in this pass |
| `model-src/` | Published sizes and notes for the procedural model |
| `scripts/` | Data check |

## License

| What | License |
|---|---|
| Code: app, tools, guides | [MIT](LICENSE) |
| Library: parts, jobs, the approximate model | [CC BY-SA 4.0](LICENSE-CC-BY-SA) |

Credit: **Garage by iprotsiuk and contributors, https://github.com/iprotsiuk/garage**. See [THIRD-PARTY.md](THIRD-PARTY.md).

Mercedes-Benz and AMG names belong to their owners. This project is not connected with Mercedes-Benz.

Compare torques and safety steps with the service manual for your car before you rely on them.
