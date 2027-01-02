# Credits

## Physics

- [Rapier](https://rapier.rs) 0.21.0 (`@dimforge/rapier3d-compat`), Apache-2.0. Vendored at `lib/rapier/`. See `lib/rapier/LICENSE`.

## Engine and exhaust audio

The driving sound is a racing-game style player: close-mic exhaust loops crossfaded by RPM, a rasp layer, and separate pop, bang, start, turbo and garage-reverb samples. Exhaust presets change brightness, bass, rasp, crackle and bang strength so the systems do not sound alike.

Freesound original WAVs need a login, so the files in `assets/audio/` were cut from each sound’s public HQ preview.

| What | Author | Source | License | Changes |
|---|---|---|---|---|
| Mercedes-Benz 190E 2.3-16 dyno exhaust, Audix D6 one foot behind the tailpipe. Steady loads, acceleration sweep, deceleration sweep, and a start with a big rev | Chippy569 / Track Time Audio | [19_500_D6](https://freesound.org/people/Chippy569/sounds/162506/), [19_2500_D6](https://freesound.org/people/Chippy569/sounds/162509/), [20_6500_D6](https://freesound.org/people/Chippy569/sounds/162512/), [21_500_D6](https://freesound.org/people/Chippy569/sounds/162515/), [21_2500_D6](https://freesound.org/people/Chippy569/sounds/162518/), [21_6500_D6](https://freesound.org/people/Chippy569/sounds/162521/), [17_ShortSweep_D6](https://freesound.org/people/Chippy569/sounds/162501/), [17_MedSweep_D6](https://freesound.org/people/Chippy569/sounds/162504/), [23_StartBig_D6](https://freesound.org/people/Chippy569/sounds/162525/) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | Trimmed, pitch-corrected into RPM loops, rasp band extracted, start trimmed, encoded as MP3. Naturally aspirated four-cylinder close-mic stand-in for the A35 M260 body. |
| BACKFIRE | CeebFrack | [Freesound 105351](https://freesound.org/people/CeebFrack/sounds/105351/) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | Trimmed and peak-normalised as a bang. The author made this from other Freesound samples. |
| S41-25 Car backfires | craigsmith | [Freesound 675723](https://freesound.org/people/craigsmith/sounds/675723/) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | Individual backfire hits cut out, normalised, encoded as MP3. Vintage effects-library recording. |
| Car Antilag | modusmogulus | [Freesound 797835](https://freesound.org/people/modusmogulus/sounds/797835/) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | Crackle hits and a short flutter cut out, gain raised, encoded as MP3. |
| Audi R8 idle, revs and backfire | Jonas Jocys | [Freesound 457733](https://freesound.org/people/Jonas_Jocys/sounds/457733/) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | Only short backfire hits were kept, high-passed to drop the engine bed. Not used as the engine loop. |
| Car pass-by with afterfire crackle | klankbeeld | [Freesound 873008](https://freesound.org/people/klankbeeld/sounds/873008/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Short crackle hits cut from the pass, high-passed. |
| LA Metro Garage impulse response | djericmark | [Freesound 724684](https://freesound.org/people/djericmark/sounds/724684/) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | Trimmed to a short concrete-garage tail and saved as WAV for the convolver. |

The turbo whistle that rises with boost is a narrow synthesised tone mixed under the recordings. Close turbo recordings found under a usable license were distant pass-bys and were not clear enough to loop.

No YouTube audio is included.

## Showroom

See `THIRD-PARTY.md` for three.js, the v5 model and the studio HDR.
