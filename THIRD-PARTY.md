# Third-party work and licenses

This project follows the same split as [garage](https://github.com/iprotsiuk/garage):

| What | Where | License |
|---|---|---|
| App code, tools and guides | `index.html`, `app.css`, `js/`, `scripts/`, `README.md` | MIT, see `LICENSE` |
| Library: parts, jobs, procedures, the approximate 3D model | `data/`, `model/`, `model-src/` | CC BY-SA 4.0, see `LICENSE-CC-BY-SA` |
| three.js, OrbitControls, GLTFLoader, RGBELoader and BufferGeometryUtils | `lib/` | MIT, `lib/three-license.txt` |

## Showroom additions

- GLTFLoader, RGBELoader and BufferGeometryUtils: three.js addons, MIT.
- meshopt decoder: meshoptimizer, MIT, copyright (c) 2016-2022 Arseny Kapoulkin. See the header of lib/meshopt_decoder.module.js.
- assets/auto_studio_softbox.hdr: procedurally generated studio environment, CC0.
- assets/a35_v5.glb: showroom geometry generated with Tencent Hunyuan3D 2.1 and refined in Blender, subject to the Tencent Hunyuan 3D 2.1 Community License Agreement.
- lib/rapier/: Rapier 3D 0.21.0 (`@dimforge/rapier3d-compat`), Apache-2.0. See `lib/rapier/LICENSE`.
- Driving audio uses CC0 and CC-BY exhaust, backfire and garage-impulse recordings, sliced into RPM loops and one-shots. Credits are in `CREDITS.md`.

## Garage

The app structure, data-file pattern (`parts`, `jobs`, `procedures`, `check` on unconfirmed values) and the idea of a 3D repair guide come from **Garage by iprotsiuk and contributors**, https://github.com/iprotsiuk/garage.

- Garage code is MIT.
- Garage library material (models, jobs, parts) is CC BY-SA 4.0 from 2026-12-28. This repo does not copy Miata, Silverado or Volvo meshes or job text. It reuses the architecture and writes original A35 data.

Credit line: Garage by iprotsiuk and contributors, https://github.com/iprotsiuk/garage.

## Names

Mercedes-Benz, Mercedes-AMG, A-Class, A35, 4MATIC, Patagonia Red and related names belong to their owners. They are used only to name the car and its parts. This project is not connected with Mercedes-Benz Group AG.

Torque values, capacities and dimensions were looked up in public press data, owner’s manuals and workshop excerpts. Those manuals are not part of this repo.

Work on a car can injure you. Check values against the service manual for your own car before you rely on them.
