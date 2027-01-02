#!/usr/bin/env python3
"""Build punchy RPM loops, pops, bangs, start, turbo and a short garage IR.

Sources are CC0 / CC-BY Freesound HQ previews already downloaded under /tmp/a35-fun.
Original WAVs need a Freesound login, so the shipped files are cut from those previews.
"""
import json
import subprocess
import wave
from pathlib import Path

import numpy as np

SR = 48000
SRC = Path("/tmp/a35-fun")
OUT = Path("/agent/repos/amg-a35-garage/assets/audio")
OUT.mkdir(parents=True, exist_ok=True)

TARGETS = [850, 1300, 1800, 2400, 3100, 3900, 4800, 5600, 6400]


def decode(path, sr=SR):
    wav = Path("/tmp/a35-fun/_decode.wav")
    subprocess.check_call(
        ["ffmpeg", "-y", "-i", str(path), "-ac", "1", "-ar", str(sr), str(wav)],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    with wave.open(str(wav)) as w:
        x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
    return x


def write_wav(path, x, sr=SR):
    x = np.clip(x, -1, 1)
    pcm = (x * 32767.0).astype(np.int16)
    with wave.open(str(path), "w") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())


def write_mp3(path, x, q=4):
    wav = Path("/tmp/a35-fun/_enc.wav")
    write_wav(wav, x)
    subprocess.check_call(
        ["ffmpeg", "-y", "-i", str(wav), "-codec:a", "libmp3lame", "-q:a", str(q), str(path)],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def fade(x, n=240):
    y = x.copy()
    n = min(n, len(y) // 4)
    if n > 1:
        ramp = np.linspace(0, 1, n, dtype=np.float32)
        y[:n] *= ramp
        y[-n:] *= ramp[::-1]
    return y


def norm(x, peak=0.89):
    p = float(np.max(np.abs(x))) + 1e-9
    return (x * (peak / p)).astype(np.float32)


def fft_filter(x, sr, lo=None, hi=None):
    n = len(x)
    spec = np.fft.rfft(x)
    freqs = np.fft.rfftfreq(n, 1.0 / sr)
    gain = np.ones_like(freqs)
    if lo:
        gain *= 1.0 / (1.0 + (lo / np.maximum(freqs, 1.0)) ** 4)
    if hi:
        gain *= 1.0 / (1.0 + (freqs / hi) ** 4)
    y = np.fft.irfft(spec * gain, n=n)
    return y.astype(np.float32)


def highpass(x, hz, sr=SR):
    return fft_filter(x, sr, lo=hz)


def lowpass(x, hz, sr=SR):
    return fft_filter(x, sr, hi=hz)


def bandpass(x, lo, hi):
    return fft_filter(x, SR, lo=lo, hi=hi)


def estimate_rpm(x, sr=SR):
    """Firing-frequency RPM. Uses the strongest low peak, dropping an octave
    only when the half-frequency peak is a real fundamental."""
    n = 1 << 14
    buf = np.zeros(n)
    m = min(len(x), n)
    if m < 256:
        return 0.0
    buf[:m] = (x[:m] - np.mean(x[:m])) * np.hanning(m)
    spec = np.abs(np.fft.rfft(buf))
    freqs = np.fft.rfftfreq(n, 1.0 / sr)
    band = np.where((freqs >= 24) & (freqs <= 260))[0]
    peaks = []
    for i in band:
        if spec[i] >= spec[i - 1] and spec[i] >= spec[i + 1]:
            peaks.append((float(spec[i]), float(freqs[i])))
    if not peaks:
        return 0.0
    peaks.sort(reverse=True)
    amp, freq = peaks[0]
    half = freq * 0.5
    half_amp = 0.0
    for a, ff in peaks:
        if half >= 24 and abs(ff - half) / half < 0.08:
            half_amp = a
            break
    # A kick-drum exhaust mic often makes the 2nd harmonic the loudest peak.
    if half_amp > 0.55 * amp:
        freq = half
    return freq * 30.0


def track_fire(x, sr=SR, hop=720, win=7200):
    times = []
    rpms = []
    prev = None
    for i in range(0, max(1, len(x) - win), hop):
        rpm = estimate_rpm(x[i : i + win], sr)
        if prev is not None and rpm > 0:
            # keep continuity when the estimator jumps an octave
            cands = [rpm, rpm * 0.5, rpm * 2.0]
            cands = [c for c in cands if 700 <= c <= 7600]
            rpm = min(cands, key=lambda c: abs(c - prev))
        if rpm <= 0:
            rpm = prev or 1200.0
        prev = rpm
        times.append((i + win * 0.5) / sr)
        rpms.append(rpm)
    return np.array(times), np.array(rpms) / 30.0


def resample_to_rpm(x, src_rpm, dst_rpm):
    if src_rpm <= 0:
        return x
    step = dst_rpm / src_rpm
    n = int(len(x) / step) - 2
    if n < 1000:
        return x
    idx = np.arange(n) * step
    i0 = np.floor(idx).astype(np.int32)
    frac = (idx - i0).astype(np.float32)
    i1 = np.minimum(i0 + 1, len(x) - 1)
    return (x[i0] * (1 - frac) + x[i1] * frac).astype(np.float32)


def window_near(x, target_rpm, seconds=0.55):
    times, freqs = track_fire(x)
    rpms = freqs * 30.0
    win = int(seconds * SR)
    best = None
    step = int(0.04 * SR)
    for i in range(0, max(1, len(x) - win), step):
        t0 = i / SR
        t1 = (i + win) / SR
        mask = (times >= t0) & (times <= t1)
        if np.count_nonzero(mask) < 3:
            continue
        med = float(np.median(rpms[mask]))
        err = abs(med - target_rpm) / target_rpm
        stab = float(np.std(rpms[mask]) / (med + 1e-6))
        rms = float(np.sqrt(np.mean(x[i : i + win] ** 2)))
        score = err + stab - min(rms, 0.15)
        if best is None or score < best[0]:
            best = (score, i, med, rms)
    if best is None:
        return x[:win], estimate_rpm(x[:win])
    i = best[1]
    return x[i : i + win], best[2]


def loop_crossfade(x, sr=SR, seconds=0.72):
    n = min(len(x), int(seconds * sr))
    if n < sr // 5:
        n = len(x)
    y = x[:n].copy()
    fade_n = min(int(0.03 * sr), n // 5)
    if fade_n > 8 and len(x) > n + fade_n:
        head = x[:fade_n]
        tail = x[n : n + fade_n]
        ramp = np.linspace(0, 1, fade_n, dtype=np.float32)
        y[:fade_n] = tail * (1 - ramp) + head * ramp
    elif fade_n > 8:
        ramp = np.linspace(0, 1, fade_n, dtype=np.float32)
        y[:fade_n] *= ramp
        y[-fade_n:] *= ramp[::-1]
    return y.astype(np.float32)


def steadiest_window(x, sr, target_rpm, seconds=0.85):
    times, freqs = track_fire(x, sr)
    target_f = target_rpm / 30.0
    win = int(seconds * sr)
    best = None
    step = int(0.05 * sr)
    for i in range(0, max(1, len(x) - win), step):
        t0 = i / sr
        t1 = (i + win) / sr
        mask = (times >= t0) & (times <= t1)
        if np.count_nonzero(mask) < 4:
            continue
        f = freqs[mask]
        err = np.mean(np.abs(f - target_f) / target_f)
        stab = np.std(f) / (np.mean(f) + 1e-6)
        rms = float(np.sqrt(np.mean(x[i : i + win] ** 2)))
        score = err + stab * 1.4 - min(rms, 0.2)
        if best is None or score < best[0]:
            best = (score, i, float(np.median(f) * 30), rms)
    if best is None:
        return x[:win], target_rpm
    i = best[1]
    return x[i : i + win], best[2]


def rpm_candidates(x, sr=SR):
    n = 1 << 14
    buf = np.zeros(n)
    m = min(len(x), n)
    buf[:m] = (x[:m] - np.mean(x[:m])) * np.hanning(m)
    spec = np.abs(np.fft.rfft(buf))
    freqs = np.fft.rfftfreq(n, 1.0 / sr)
    band = np.where((freqs >= 20) & (freqs <= 280))[0]
    peaks = []
    for i in band:
        if spec[i] >= spec[i - 1] and spec[i] >= spec[i + 1]:
            peaks.append((float(spec[i]), float(freqs[i])))
    peaks.sort(reverse=True)
    cands = []
    for amp, freq in peaks[:6]:
        cands.append((amp, freq * 30.0))
        if freq * 15.0 >= 700:
            cands.append((amp * 0.92, freq * 15.0))
    return cands


def rpm_near_target(x, target):
    cands = rpm_candidates(x)
    if not cands:
        return float(target)
    # Prefer a candidate close to the pitch we asked for.
    best = min(cands, key=lambda c: abs(c[1] - target) / target - 0.02 * (c[0] / (cands[0][0] + 1e-9)))
    return float(best[1])


def measured_rpm(x, sr=SR):
    return estimate_rpm(x, sr)


def make_loop_from(x, target, native_rpm=None):
    if native_rpm is None:
        window, native_rpm = window_near(x, target, 0.6)
    else:
        window = x
    pitched = resample_to_rpm(window, native_rpm, target)
    loop = loop_crossfade(pitched, SR, 0.68)
    loop = norm(loop, 0.86)
    return loop, float(target)


def extract_hits(x, sr, min_gap=0.12, thresh_ratio=0.35, pre=0.012, post=0.28, limit=8):
    env = np.abs(x)
    # smooth
    k = 48
    kernel = np.ones(k) / k
    smooth = np.convolve(env, kernel, mode="same")
    peak = float(np.max(smooth)) + 1e-9
    thresh = peak * thresh_ratio
    hits = []
    i = 0
    last = -10
    while i < len(smooth) - 1:
        if smooth[i] >= thresh and smooth[i] >= smooth[i - 1] and smooth[i] >= smooth[min(len(smooth) - 1, i + 1)]:
            t = i / sr
            if t - last >= min_gap:
                a = max(0, i - int(pre * sr))
                b = min(len(x), i + int(post * sr))
                clip = fade(x[a:b].copy(), 64)
                if np.max(np.abs(clip)) > 0.04:
                    hits.append(norm(clip, 0.9))
                    last = t
                    if len(hits) >= limit:
                        break
            i += int(0.02 * sr)
        else:
            i += 1
    return hits


def main():
    on_low = decode(SRC / "dyno/on_500.mp3")
    on_mid = decode(SRC / "dyno/on_2500.mp3")
    on_high = decode(SRC / "dyno/on_6500.mp3")
    off_low = decode(SRC / "dyno/off_500.mp3")
    off_mid = decode(SRC / "dyno/off_2500.mp3")
    off_high = decode(SRC / "dyno/off_6500.mp3")
    sweep_up = decode(SRC / "dyno/sweep_short.mp3")
    sweep_dn = decode(SRC / "dyno/sweep_med.mp3")
    start = decode(SRC / "dyno/start_big.mp3")
    honda = decode(SRC / "honda.mp3")
    c43 = decode(SRC / "c43.mp3")
    gofast = decode(SRC / "gofast.mp3")

    # Known native RPMs for the steady dyno clips. Off-load HQ previews are quiet,
    # so they are normalised before looping.
    off_low = norm(off_low, 0.8)
    off_mid = norm(off_mid, 0.8)
    off_high = norm(off_high, 0.8)
    # The deceleration sweep is only reliable from about 1.2 s to 7.5 s.
    sweep_dn = sweep_dn[int(1.15 * SR) : int(7.55 * SR)]

    print("sweep up", [round(estimate_rpm(sweep_up[i:i + 7200])) for i in range(0, len(sweep_up) - 7200, 7200)])
    print("sweep dn", [round(estimate_rpm(sweep_dn[i:i + 7200])) for i in range(0, max(1, len(sweep_dn) - 7200), 14400)])

    steady_on = {850: (off_low, 1030), 1300: (on_low, 1290), 2400: (on_mid, 2550), 6400: (on_high, 6220)}
    steady_off = {850: (off_low, 1030), 1300: (off_low, 1030), 2400: (off_mid, 2440), 6400: (off_high, 6280)}

    layers = []
    for target in TARGETS:
        for load in ("on", "off"):
            steady = steady_on if load == "on" else steady_off
            if target in steady:
                src, native = steady[target]
                loop, rpm = make_loop_from(src, target, native_rpm=native)
            else:
                src = sweep_up if load == "on" else sweep_dn
                loop, rpm = make_loop_from(src, target)
            checked = rpm_near_target(loop, target)
            if abs(checked - target) / target > 0.045:
                loop = norm(loop_crossfade(resample_to_rpm(loop, checked, target), SR, 0.68), 0.86)
                checked = rpm_near_target(loop, target)
            name = f"{load}_{target:04d}.mp3"
            write_mp3(OUT / name, loop)
            rasp = norm(bandpass(loop, 700, 6200), 0.8)
            rasp_name = f"rasp_{load}_{target:04d}.mp3"
            write_mp3(OUT / rasp_name, rasp)
            layers.append({
                "file": name,
                "rasp": rasp_name,
                "load": load,
                "rpm": target,
                "targetRpm": target,
                "measuredRpm": round(float(checked), 1),
                "rms": round(float(np.sqrt(np.mean(loop ** 2))), 4),
            })
            print(f"layer {name} measured={checked:.0f} target={target} rms={layers[-1]['rms']}")

    # Start flare
    a = int(0.85 * SR)
    b = int(3.15 * SR)
    start_clip = norm(fade(start[a:b], 400), 0.9)
    write_mp3(OUT / "start.mp3", start_clip, q=3)
    print("start", len(start_clip) / SR, "peak", float(np.max(np.abs(start_clip))))

    # Pops, crackles, bangs from several real recordings
    bangs = []
    crackles = []

    craig = decode(SRC / "craig_bang.mp3")
    for hit in extract_hits(craig, SR, min_gap=0.35, thresh_ratio=0.28, post=0.42, limit=6):
        bangs.append(hit)

    backfire = decode(SRC / "backfire.mp3")
    bangs.append(norm(fade(backfire[: int(0.7 * SR)], 80), 0.92))

    r8 = decode(SRC / "r8.mp3")
    r8_hp = highpass(r8, 180)
    for t in (59.70, 63.15, 66.00, 68.25, 73.30, 77.15, 79.05):
        a = int(t * SR)
        clip = r8_hp[a : a + int(0.32 * SR)]
        if len(clip) > 1000 and np.max(np.abs(clip)) > 0.2:
            bangs.append(norm(fade(clip, 48), 0.9))

    antilag = decode(SRC / "antilag.mp3")
    antilag_n = norm(antilag, 0.85)
    for hit in extract_hits(antilag_n, SR, min_gap=0.08, thresh_ratio=0.32, post=0.16, limit=8):
        crackles.append(hit)

    klank = decode(SRC / "klank.mp3")
    klank_hp = highpass(klank, 250)
    for hit in extract_hits(klank_hp, SR, min_gap=0.1, thresh_ratio=0.4, post=0.14, limit=6):
        crackles.append(norm(hit, 0.82))

    # keep the punchiest unique-ish set
    bangs = bangs[:10]
    crackles = crackles[:10]
    if len(bangs) < 4 or len(crackles) < 4:
        raise SystemExit(f"not enough drama samples bangs={len(bangs)} crackles={len(crackles)}")

    bang_files = []
    crack_files = []
    for i, clip in enumerate(bangs):
        name = f"bang_{i}.mp3"
        write_mp3(OUT / name, clip, q=3)
        bang_files.append(name)
    for i, clip in enumerate(crackles):
        name = f"crackle_{i}.mp3"
        write_mp3(OUT / name, clip, q=3)
        crack_files.append(name)
    print("bangs", len(bang_files), "crackles", len(crack_files))

    # Turbo spool: narrow whistle, not hiss, plus a real antilag stutter as flutter.
    t = np.arange(int(1.4 * SR)) / SR
    # rising whistle 1400 -> 2800 Hz with a little breath from bandpassed antilag
    freq = 1400 + 1400 * np.clip(t / 1.1, 0, 1)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    whistle = 0.22 * np.sin(phase) * np.clip(t / 0.15, 0, 1) * np.clip((1.35 - t) / 0.25, 0, 1)
    breath = bandpass(antilag_n[: len(whistle)] if len(antilag_n) > len(whistle) else np.pad(antilag_n, (0, len(whistle) - len(antilag_n))), 1800, 4200)
    turbo = norm(whistle + 0.15 * breath[: len(whistle)], 0.55)
    write_mp3(OUT / "turbo.mp3", turbo.astype(np.float32), q=4)

    flutter_src = antilag_n[int(1.3 * SR) : int(2.6 * SR)]
    flutter = norm(fade(bandpass(flutter_src, 900, 5000), 120), 0.7)
    write_mp3(OUT / "flutter.mp3", flutter, q=3)

    # Short garage IR from the CC0 LA Metro Garage impulse, trimmed so the tail stays short.
    ir = decode(SRC / "ir_la.mp3")
    peak_i = int(np.argmax(np.abs(ir)))
    a = max(0, peak_i - int(0.01 * SR))
    b = min(len(ir), peak_i + int(0.72 * SR))
    ir_clip = ir[a:b].copy()
    # fade the tail
    tail = int(0.18 * SR)
    ir_clip[-tail:] *= np.linspace(1, 0, tail, dtype=np.float32)
    ir_clip = ir_clip / (np.max(np.abs(ir_clip)) + 1e-9) * 0.7
    write_wav(OUT / "garage_ir.wav", ir_clip.astype(np.float32))
    print("ir", len(ir_clip) / SR)

    manifest = {
        "sampleRate": SR,
        "layers": layers,
        "bangs": bang_files,
        "crackles": crack_files,
        "start": "start.mp3",
        "turbo": "turbo.mp3",
        "flutter": "flutter.mp3",
        "ir": "garage_ir.wav",
    }
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print("wrote", OUT)


if __name__ == "__main__":
    main()
