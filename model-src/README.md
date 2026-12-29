# Model sources

The A35 is generated at runtime by `js/model.js` from the published hatchback sizes in `model-src/dimensions.js`.

| Size | Value | Source |
|---|---|---|
| Length, width, height, wheelbase | 4436, 1797, 1405, 2729 mm | Mercedes-AMG A 35 4MATIC press data, December 2018 |
| Track, front / rear | 1573 / 1570 mm | Same press data |
| Front / rear overhang | 917 / 790 mm | Mercedes-AMG A 35 dimension drawing (adds up to 4436 mm) |
| Standard wheels and tires | 8.0 J × 18, 5-twin-spoke, 235/40 R18 | Press data and the 2019 A-Class price list |
| Optional wheels | 19 inch | Press text: 19 inch wheels were optional |

The body shape, lamp outlines, spoke pattern and engine-bay layout are estimates from photographs. They are marked `check` in the parts data where a value was not taken from a published table.

A later pass can replace this generator with a Blender file in this folder, exported to glTF, once a scan or a licensed model is available.
