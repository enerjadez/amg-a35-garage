#!/usr/bin/env python3
"""Cut five native RPM-band loops and short exhaust pops. No wide pitch shift."""
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_fun_audio import SR, decode, estimate_rpm, fft_filter, norm, track_fire, write_mp3

SRC = Path("/tmp/a35-fun")
OUT = Path("/agent/repos/amg-a35-garage/assets/audio")


def stable_window(x, target, seconds=0.7, lo=None, hi=None):
    times, freqs = track_fire(x)
    rpms = freqs * 30.0
    win = int(seconds * SR)
    step = int(0.03 * SR)
    best = None
    for i in range(0, max(1, len(x) - win), step):
        t0 = i / SR
        t1 = (i + win) / SR
        mask = (times >= t0) & (times <= t1)
        if np.count_nonzero(mask) < 4:
            continue
        med = float(np.median(rpms[mask]))
        if lo is not None and med < lo:
            continue
        if hi is not None and med > hi:
            continue
        err = abs(med - target) / target
        stab = float(np.std(rpms[mask]) / (med + 1e-6))
        rms = float(np.sqrt(np.mean(x[i : i + win] ** 2)))
        score = err + stab * 1.6 - min(rms, 0.18)
        if best is None or score < best[0]:
            best = (score, i, med, rms)
    if best is None:
        raise SystemExit(f"no window near {target}")
    i = best[1]
    return x[i : i + win].copy(), best[2]


def known_rpm(x, expected):
    """Steady dyno clips: trust the firing peak nearest the known RPM."""
    n = 1 << 15
    buf = np.zeros(n)
    m = min(len(x), n)
    buf[:m] = (x[:m] - np.mean(x[:m])) * np.hanning(m)
    spec = np.abs(np.fft.rfft(buf))
    freqs = np.fft.rfftfreq(n, 1.0 / SR)
    want = expected / 30.0
    band = np.where((freqs >= want * 0.82) & (freqs <= want * 1.18))[0]
    if len(band) == 0:
        return float(expected)
    i = band[int(np.argmax(spec[band]))]
    return float(freqs[i] * 30.0)


def loop_fade(x):
    y = x.copy()
    fade = min(360, len(y) // 6)
    ramp = np.linspace(0, 1, fade, dtype=np.float32)
    y[:fade] = x[-fade:] * (1 - ramp) + y[:fade] * ramp
    return y


def breathe(loop, rpm, rng):
    period = max(32, int(SR * 30.0 / max(rpm, 700)))
    y = loop.copy()
    for start in range(0, len(y), period):
        y[start : start + period] *= float(rng.uniform(0.96, 1.04))
    return norm(loop_fade(y), 0.84)


def shape_pop(x, rng):
    ms = float(rng.uniform(0.008, 0.036))
    n = min(len(x), int(ms * SR))
    y = x[:n].copy()
    # Slight high-pass kills the sub thump; low-pass keeps the crackle out of the harsh top.
    y = fft_filter(y, SR, lo=280, hi=float(rng.uniform(2800, 3800)))
    fade = min(36, max(8, n // 4))
    y[:fade] *= np.linspace(0, 1, fade)
    y[-fade:] *= np.linspace(1, 0, fade)
    return norm(y, 0.62)


def main():
    rng = np.random.default_rng(11)
    off_idle_src = decode(SRC / "dyno/off_500.mp3")
    on_lowload = decode(SRC / "dyno/on_500.mp3")
    on_mid = decode(SRC / "dyno/on_2500.mp3")
    off_mid = decode(SRC / "dyno/off_2500.mp3")
    on_lim = decode(SRC / "dyno/on_6500.mp3")
    off_lim = decode(SRC / "dyno/off_6500.mp3")
    sweep_up = decode(SRC / "dyno/sweep_short.mp3")
    sweep_dn = decode(SRC / "dyno/sweep_med.mp3")[int(1.15 * SR) : int(7.55 * SR)]

    idle_off, idle_off_rpm = stable_window(off_idle_src, 1050, 0.72, 960, 1160)
    # Light-load idle is the closest on-throttle recording to a real idle.
    idle_on = on_lowload[: int(0.72 * SR)].copy()
    idle_on_rpm = known_rpm(idle_on, 1274)

    low_on, low_on_rpm = stable_window(sweep_up, 2000, 0.62, 1750, 2300)
    low_off, low_off_rpm = stable_window(sweep_dn, 1950, 0.62, 1700, 2250)
    mid_on, mid_on_rpm = stable_window(sweep_up, 3100, 0.62, 2750, 3500)
    mid_off, mid_off_rpm = stable_window(sweep_dn, 3000, 0.62, 2650, 3400)
    high_on, high_on_rpm = stable_window(sweep_up, 4600, 0.58, 4200, 5000)
    high_off, high_off_rpm = stable_window(sweep_dn, 4500, 0.58, 4100, 4950)
    lim_on = on_lim[: int(min(len(on_lim), 0.7 * SR))].copy()
    lim_off = off_lim[: int(min(len(off_lim), 0.7 * SR))].copy()
    lim_on_rpm = known_rpm(lim_on, 6240)
    lim_off_rpm = known_rpm(lim_off, 6280)

    bands = [
        ("idle", idle_on, idle_on_rpm, idle_off, idle_off_rpm),
        ("low", low_on, low_on_rpm, low_off, low_off_rpm),
        ("mid", mid_on, mid_on_rpm, mid_off, mid_off_rpm),
        ("high", high_on, high_on_rpm, high_off, high_off_rpm),
        ("limiter", lim_on, lim_on_rpm, lim_off, lim_off_rpm),
    ]

    layers = []
    for name, on_win, on_rpm, off_win, off_rpm in bands:
        for load, win, rpm in (("on", on_win, on_rpm), ("off", off_win, off_rpm)):
            loop = breathe(win, rpm, rng)
            file = f"{load}_{name}.mp3"
            rasp = f"rasp_{load}_{name}.mp3"
            write_mp3(OUT / file, loop)
            write_mp3(OUT / rasp, norm(fft_filter(loop, SR, lo=700, hi=5200), 0.75))
            layers.append({
                "file": file,
                "rasp": rasp,
                "load": load,
                "band": name,
                "rpm": round(float(rpm), 1),
                "targetRpm": int(round(rpm)),
                "rms": round(float(np.sqrt(np.mean(loop ** 2))), 4),
            })
            print(f"{file} {len(loop)/SR:.2f}s native {rpm:.0f}")

    sources = [
        decode(SRC / "antilag.mp3"),
        decode(SRC / "klank.mp3"),
        decode(SRC / "r8.mp3"),
        decode(SRC / "pops.mp3"),
    ]
    raw = []
    for src in sources:
        env = np.abs(src)
        hop = int(0.01 * SR)
        for i in range(hop, len(src) - hop, hop):
            if env[i] > 0.07 and env[i] >= env[i - hop] and env[i] >= env[i + hop]:
                a = max(0, i - int(0.003 * SR))
                clip = src[a : a + int(0.04 * SR)]
                if len(clip) >= int(0.01 * SR):
                    raw.append(clip)
            if len(raw) >= 24:
                break
        if len(raw) >= 24:
            break
    if len(raw) < 8:
        raise SystemExit(f"only {len(raw)} pop candidates")
    pop_files = []
    for i, clip in enumerate(raw[:12]):
        shaped = shape_pop(clip, rng)
        name = f"pop_{i}.mp3"
        write_mp3(OUT / name, shaped)
        pop_files.append(name)
        print(name, f"{len(shaped)/SR*1000:.0f} ms")

    burble = fft_filter(idle_off[: int(0.22 * SR)], SR, lo=220, hi=2600)
    fade = int(0.05 * SR)
    burble[-fade:] *= np.linspace(1, 0, fade)
    write_mp3(OUT / "burble.mp3", norm(burble, 0.5))

    manifest = {
        "sampleRate": SR,
        "bands": ["idle", "low", "mid", "high", "limiter"],
        "layers": layers,
        "pops": pop_files,
        "burble": "burble.mp3",
        "start": "start.mp3",
        "turbo": "turbo.mp3",
        "flutter": "flutter.mp3",
        "ir": "garage_ir.wav",
    }
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print("bands ready", len(layers), "pops", len(pop_files))


if __name__ == "__main__":
    main()
