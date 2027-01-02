# Credits

## Physics

- [Rapier](https://rapier.rs) 0.21.0 (`@dimforge/rapier3d-compat`), Apache-2.0. Vendored at `lib/rapier/`. See `lib/rapier/LICENSE`.

## Engine and exhaust audio

The driving sound is a sample-based RPM-layer player. Loops were cut from one CC0 recording and are crossfaded by RPM, with separate on-load and off-load layers. Exhaust presets only apply gentle EQ, filtering and a light waveshaper on top of that recording. A few short overrun ticks were taken from lift-off moments in the same recording.

| What | Author | Source | License | Changes |
|---|---|---|---|---|
| VW Golf R exhaust lap, Kyalami | EverydaySounds | [Freesound 268622](https://freesound.org/people/EverydaySounds/sounds/268622/) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | Cut into RPM loops and short overrun ticks, peak-normalised, encoded as MP3 for the browser. The Golf R is a 2.0 turbo inline-four, used here as the recorded stand-in for the A35 M260. |

The Freesound file shipped here is the site’s HQ preview of that CC0 recording, because the original WAV requires a Freesound login. No YouTube audio is included.

## Showroom

See `THIRD-PARTY.md` for three.js, the v5 model and the studio HDR.
