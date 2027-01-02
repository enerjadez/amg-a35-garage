# Credits

## Physics

- [Rapier](https://rapier.rs) 0.21.0 (`@dimforge/rapier3d-compat`), Apache-2.0. Vendored at `lib/rapier/`. See `lib/rapier/LICENSE`.

## Engine and exhaust audio

The driving sound is a racing-game style player: five close-mic RPM-band loops crossfaded by RPM, a rasp layer, and short overrun pops, start, turbo and garage-reverb samples. Exhaust presets change brightness, bass, rasp and crackle strength so the systems do not sound alike.

Freesound original WAVs need a login, so the files in `assets/audio/` were cut from each sound’s public HQ preview.

| What | Author | Source | License | Changes |
|---|---|---|---|---|
| Mercedes-Benz 190E 2.3-16 dyno exhaust, Audix D6 one foot behind the tailpipe. Steady loads, acceleration sweep, deceleration sweep, and a start with a big rev | Chippy569 / Track Time Audio | [19_500_D6](https://freesound.org/people/Chippy569/sounds/162506/), [19_2500_D6](https://freesound.org/people/Chippy569/sounds/162509/), [20_6500_D6](https://freesound.org/people/Chippy569/sounds/162512/), [21_500_D6](https://freesound.org/people/Chippy569/sounds/162515/), [21_2500_D6](https://freesound.org/people/Chippy569/sounds/162518/), [21_6500_D6](https://freesound.org/people/Chippy569/sounds/162521/), [17_ShortSweep_D6](https://freesound.org/people/Chippy569/sounds/162501/), [17_MedSweep_D6](https://freesound.org/people/Chippy569/sounds/162504/), [23_StartBig_D6](https://freesound.org/people/Chippy569/sounds/162525/) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | Trimmed into five native RPM-band loops, rasp band extracted, start trimmed, encoded as MP3. Naturally aspirated four-cylinder close-mic stand-in for the A35 M260 body. |
| Car Antilag | modusmogulus | [Freesound 797835](https://freesound.org/people/modusmogulus/sounds/797835/) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | Short overrun pops and a short flutter cut out, high-passed, low-passed, encoded as MP3. |
| Car pass-by with afterfire crackle | klankbeeld | [Freesound 873008](https://freesound.org/people/klankbeeld/sounds/873008/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Short crackle hits cut from the pass, high-passed and low-passed into overrun pops. |
| LA Metro Garage impulse response | djericmark | [Freesound 724684](https://freesound.org/people/djericmark/sounds/724684/) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | Trimmed to a short concrete-garage tail and saved as WAV for the convolver. |

The turbo whistle that rises with boost is a narrow synthesised tone mixed under the recordings. Close turbo recordings found under a usable license were distant pass-bys and were not clear enough to loop.

No YouTube audio is included.

## Showroom

See `THIRD-PARTY.md` for three.js, the v5 model and the studio HDR.
