#!/usr/bin/env python3
"""Slice CC0 Golf R exhaust audio into RPM layers. Source stays outside the repo."""
import json
import wave
from pathlib import Path

import numpy as np

SRC = Path("/tmp/a35-samples/golf_r.wav")
OUT = Path("/agent/repos/amg-a35-garage/assets/audio")
# ~20% spacing so playback-rate stays near +/-15% between neighbours.
TARGETS = [800, 1000, 1250, 1550, 1900, 2350, 2900, 3550, 4350, 5300, 6500]
SR = 48000


def load_wav(path):
    with wave.open(str(path)) as w:
        sr = w.getframerate()
        x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
        if w.getnchannels() > 1:
            x = x.reshape(-1, w.getnchannels()).mean(axis=1)
    return x, sr


def write_wav(path, x, sr=SR):
    x = np.clip(x, -1, 1)
    pcm = (x * 32767.0).astype(np.int16)
    with wave.open(str(path), "w") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())


def mag_at(spec, freqs, f):
    if f <= freqs[1] or f >= freqs[-2]:
        return 0.0
    k = int(round(f / (freqs[1] - freqs[0])))
    k = max(1, min(len(spec) - 2, k))
    return float(spec[k - 1] + spec[k] + spec[k + 1])


def estimate_rpm(seg, sr):
    win = len(seg)
    spec = np.abs(np.fft.rfft(seg * np.hanning(win)))
    freqs = np.fft.rfftfreq(win, 1 / sr)
    best_rpm, best = 800, -1.0
    for rpm in range(700, 6900, 20):
        f = rpm / 30.0
        fund = mag_at(spec, freqs, f)
        h2 = mag_at(spec, freqs, 2 * f)
        h3 = mag_at(spec, freqs, 3 * f)
        score = 2.2 * fund + 0.9 * h2 + 0.35 * h3
        # A fixed exhaust resonance sits near 52-56 Hz. Do not treat it as firing
        # when the true idle fundamental is an octave below.
        if 1450 <= rpm <= 1750:
            low = mag_at(spec, freqs, f * 0.5)
            if low > fund * 0.18:
                score *= 0.25
        if h2 > fund * 2.4 and rpm > 1800:
            score *= 0.45
        if score > best:
            best, best_rpm = score, rpm
    # Idle: firing near 26-30 Hz, with the pipe resonance near twice that.
    idle_f = 27.0
    idle_fund = mag_at(spec, freqs, idle_f)
    idle_h2 = mag_at(spec, freqs, idle_f * 2)
    if idle_fund > 20 and idle_h2 > idle_fund * 1.2 and best_rpm < 2000:
        # refine idle rpm from the low peak
        band = (freqs >= 23) & (freqs <= 32)
        if np.any(band):
            k = np.where(band)[0][np.argmax(spec[band])]
            idle_rpm = int(round(freqs[k] * 30 / 20.0) * 20)
            if 700 <= idle_rpm <= 1100:
                return idle_rpm
    return best_rpm


def make_loop(seg, fade=1200):
    seg = seg.astype(np.float32).copy()
    fade = min(fade, len(seg) // 4)
    ramp = np.linspace(0, 1, fade, dtype=np.float32)
    head = seg[:fade].copy()
    tail = seg[-fade:].copy()
    seg[:fade] = tail * (1 - ramp) + head * ramp
    seg[-fade:] = seg[:fade]
    peak = np.max(np.abs(seg)) + 1e-9
    seg *= 0.89 / peak
    return seg


def main():
    x, sr = load_wav(SRC)
    assert sr == SR
    hop = int(0.25 * sr)
    win = int(0.40 * sr)
    frames = []
    for i0 in range(0, len(x) - win, hop):
        seg = x[i0:i0 + win]
        rms = float(np.sqrt(np.mean(seg * seg)))
        rpm = estimate_rpm(seg, sr)
        frames.append((i0 / sr, rpm, rms))

    # slope
    rows = []
    for i, (t, rpm, rms) in enumerate(frames):
        prev = frames[max(0, i - 2)][1]
        nxt = frames[min(len(frames) - 1, i + 2)][1]
        slope = (nxt - prev) / 1.0
        rows.append((t, rpm, rms, slope))

    OUT.mkdir(parents=True, exist_ok=True)
    manifest = {"sampleRate": SR, "source": "golf_r", "layers": []}

    def pick(target, load):
        best = None
        for t, rpm, rms, slope in rows:
            if rms < 0.02:
                continue
            err = abs(rpm - target) / target
            if err > 0.10:
                continue
            if target <= 900:
                i0 = int(t * sr)
                seg = x[i0:i0 + int(0.4 * sr)]
                spec = np.abs(np.fft.rfft(seg * np.hanning(len(seg)))) ** 2
                freqs = np.fft.rfftfreq(len(seg), 1 / sr)
                total = spec.sum() + 1e-20
                mid = spec[(freqs >= 1000) & (freqs < 3000)].sum() / total
                if mid > 0.02:
                    continue
            if abs(slope) > 350:
                continue
            if load == "on" and slope < -120:
                continue
            if load == "off" and slope > 40:
                continue
            # prefer closer rpm, then louder for on, quieter for off
            if load == "off":
                score = -err * 8 - max(slope, 0) * 0.01 - rms * 0.4
            else:
                score = -err * 8 + rms + max(slope, 0) * 0.0004
            if best is None or score > best[0]:
                best = (score, t, rpm, rms, slope)
        return best

    loop_len = int(0.72 * sr)
    for target in TARGETS:
        for load in ("on", "off"):
            hit = pick(target, load)
            if hit is None and load == "off":
                hit = pick(target, "on")
            if hit is None:
                print("MISSING", target, load)
                continue
            _, t, rpm, rms, slope = hit
            i0 = int(t * sr)
            seg = x[i0:i0 + loop_len]
            if len(seg) < loop_len:
                continue
            # Confirm the slice's strongest low peak matches the labeled RPM,
            # either as the firing fundamental or, at idle, its second harmonic.
            check = seg[: int(0.4 * sr)]
            spec = np.abs(np.fft.rfft(check * np.hanning(len(check))))
            freqs = np.fft.rfftfreq(len(check), 1 / sr)
            band = (freqs > 20) & (freqs < 260)
            peak_f = float(freqs[band][np.argmax(spec[band])])
            fire_rpm = peak_f * 30
            half_rpm = peak_f * 15
            if min(abs(fire_rpm - rpm) / rpm, abs(half_rpm - rpm) / max(rpm, 1)) > 0.18:
                print("reject mismatch", target, load, "labeled", rpm, "peak", round(peak_f, 1))
                # skip this candidate by marking it unusable
                rows[rows.index((t, rpm, rms, slope))] = (t, -1, rms, slope)
                hit = pick(target, load)
                if hit is None:
                    print("MISSING", target, load)
                    continue
                _, t, rpm, rms, slope = hit
                i0 = int(t * sr)
                seg = x[i0:i0 + loop_len]
            loop = make_loop(seg)
            name = f"{load}_{target:04d}.wav"
            write_wav(OUT / name, loop)
            manifest["layers"].append({
                "file": name,
                "load": load,
                "rpm": int(rpm),
                "targetRpm": target,
                "sourceTime": round(t, 2),
                "rms": round(rms, 4),
                "slope": round(slope, 1),
            })
            print(f"{name}: src t={t:.2f}s rpm={rpm} rms={rms:.3f} slope={slope:.0f}")

    # A few short overrun ticks taken from falling-RPM moments in the same recording.
    pops = []
    for t, rpm, rms, slope in rows:
        if slope < -400 and rms > 0.04 and 1800 < rpm < 5200:
            i0 = int((t + 0.05) * sr)
            tick = x[i0:i0 + int(0.09 * sr)]
            if len(tick) < 100:
                continue
            env = np.hanning(len(tick)).astype(np.float32)
            tick = tick * env
            pops.append(tick)
            if len(pops) >= 4:
                break
    if pops:
        # store as separate one-shots
        for i, tick in enumerate(pops):
            peak = np.max(np.abs(tick)) + 1e-9
            write_wav(OUT / f"pop_{i}.wav", tick * (0.7 / peak))
        manifest["pops"] = [f"pop_{i}.wav" for i in range(len(pops))]
        print("pops", len(pops))

    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2))
    print("wrote", OUT)


if __name__ == "__main__":
    main()
