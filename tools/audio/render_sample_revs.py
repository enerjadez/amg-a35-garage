#!/usr/bin/env python3
"""Offline RPM-layer renderer used to make listen clips and measurements."""
import json
import subprocess
import wave
from pathlib import Path

import numpy as np

ROOT = Path("/agent/repos/amg-a35-garage")
AUDIO = ROOT / "assets/audio"
SR = 48000

PRESETS = {
    "stock": dict(lp=8200, drone=118, drone_db=1.1, shelf=3200, shelf_db=-0.2, drive=1.04, crackle=0.35, trim=0.0),
    "akrapovic": dict(lp=9000, drone=130, drone_db=0.6, shelf=3400, shelf_db=1.3, drive=1.08, crackle=0.55, trim=-0.4),
    "milltek": dict(lp=8600, drone=124, drone_db=1.4, shelf=3000, shelf_db=0.4, drive=1.10, crackle=0.60, trim=-0.3),
    "milltek-nr": dict(lp=9000, drone=140, drone_db=2.2, shelf=2800, shelf_db=0.8, drive=1.16, crackle=0.85, trim=-0.8),
    "remus": dict(lp=8400, drone=108, drone_db=1.8, shelf=2800, shelf_db=0.2, drive=1.12, crackle=0.70, trim=-0.5),
    "armytrix": dict(lp=9000, drone=104, drone_db=2.1, shelf=3000, shelf_db=0.9, drive=1.18, crackle=1.00, trim=-1.0),
}


def decode_mp3(path):
    wav = Path("/tmp") / (path.stem + "_dec.wav")
    subprocess.check_call(["ffmpeg", "-y", "-i", str(path), "-ac", "1", "-ar", str(SR), str(wav)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    with wave.open(str(wav)) as w:
        x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
    return x


def load_layers():
    manifest = json.loads((AUDIO / "manifest.json").read_text())
    layers = {}
    for item in manifest["layers"]:
        slot = layers.setdefault(item["targetRpm"], {"rpm": item["rpm"]})
        slot[item["load"]] = decode_mp3(AUDIO / item["file"])
        if item["load"] == "on":
            slot["rpm"] = item["rpm"]
    ordered = [layers[k] for k in sorted(layers)]
    pops = [decode_mp3(AUDIO / p) for p in manifest.get("pops", [])]
    return ordered, pops


def read_loop(buf, pos, rate, n):
    out = np.empty(n, dtype=np.float32)
    length = len(buf)
    p = pos
    for i in range(n):
        i0 = int(p) % length
        i1 = (i0 + 1) % length
        frac = p - int(p)
        out[i] = buf[i0] * (1 - frac) + buf[i1] * frac
        p += rate
        if p >= length:
            p -= length
    return out, p


def biquad_peak(x, sr, f0, q, gain_db):
    A = 10 ** (gain_db / 40)
    w = 2 * np.pi * f0 / sr
    alpha = np.sin(w) / (2 * q)
    b0 = 1 + alpha * A
    b1 = -2 * np.cos(w)
    b2 = 1 - alpha * A
    a0 = 1 + alpha / A
    a1 = -2 * np.cos(w)
    a2 = 1 - alpha / A
    b = np.array([b0, b1, b2]) / a0
    a = np.array([1, a1 / a0, a2 / a0])
    y = np.zeros_like(x)
    x1 = x2 = y1 = y2 = 0.0
    for i, s in enumerate(x):
        yn = b[0] * s + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2
        x2, x1 = x1, s
        y2, y1 = y1, yn
        y[i] = yn
    return y


def one_pole_lp(x, sr, hz):
    a = np.exp(-2 * np.pi * hz / sr)
    y = np.zeros_like(x)
    z = 0.0
    b = 1 - a
    for i, s in enumerate(x):
        z = b * s + a * z
        y[i] = z
    return y


def one_pole_hp(x, sr, hz):
    return x - one_pole_lp(x, sr, hz)


def sequence(t):
    # 7.2 s: idle, rev to 6000, back to idle, two lift points
    if t < 0.8:
        return 820, 0.08
    if t < 3.4:
        u = (t - 0.8) / 2.6
        return 820 + u * 5180, 0.95
    if t < 3.7:
        return 6000, 0.95
    if t < 6.4:
        u = (t - 3.7) / 2.7
        return 6000 - u * 5180, 0.06
    return 820, 0.08


def render(preset_id, layers, pops, seconds=7.2):
    spec = PRESETS[preset_id]
    n = int(seconds * SR)
    out = np.zeros(n, dtype=np.float32)
    pos = {(id(layer), load): 0.0 for layer in layers for load in ("on", "off")}
    block = 256
    i = 0
    pop_at = [int(3.72 * SR), int(3.92 * SR)]
    pop_i = 0
    while i < n:
        m = min(block, n - i)
        t = i / SR
        rpm, thr = sequence(t)
        load = 0.18 + 0.82 * thr
        # nearest pair
        if rpm <= layers[0]["rpm"]:
            a = b = layers[0]
            mix = 0
        elif rpm >= layers[-1]["rpm"]:
            a = b = layers[-1]
            mix = 0
        else:
            a = b = layers[0]
            mix = 0
            for k in range(len(layers) - 1):
                if layers[k]["rpm"] <= rpm <= layers[k + 1]["rpm"]:
                    a, b = layers[k], layers[k + 1]
                    mix = (rpm - a["rpm"]) / (b["rpm"] - a["rpm"])
                    break
        ga = np.cos(mix * np.pi * 0.5)
        gb = 0 if b is a else np.sin(mix * np.pi * 0.5)
        chunk = np.zeros(m, dtype=np.float32)
        for layer, g in ((a, ga), (b, gb)):
            if g <= 0:
                continue
            for load_name, lg in (("on", load), ("off", 1 - load)):
                buf = layer.get(load_name)
                if buf is None:
                    buf = layer["on"]
                rate = np.clip(rpm / layer["rpm"], 0.85, 1.15)
                key = (id(layer), load_name)
                samples, pos[key] = read_loop(buf, pos[key], rate, m)
                chunk += samples * g * lg
        out[i:i + m] = chunk
        i += m

    # pops on the way down
    for at in pop_at:
        if not pops:
            break
        pop = pops[pop_i % len(pops)]
        pop_i += 1
        end = min(n, at + len(pop))
        out[at:end] += pop[: end - at] * 0.22 * spec["crackle"]

    y = one_pole_hp(out, SR, 28)
    y = biquad_peak(y, SR, spec["drone"], 1.1, spec["drone_db"])
    # crude high shelf: add a little highpassed signal
    bright = one_pole_hp(y, SR, spec["shelf"])
    y = y + bright * (10 ** (spec["shelf_db"] / 20) - 1) * 0.35
    y = one_pole_lp(y, SR, spec["lp"])
    drive = spec["drive"]
    y = np.tanh(y * drive) / np.tanh(drive)
    y = one_pole_lp(y, SR, 9500)
    y = one_pole_hp(y, SR, 28)
    # fade in
    fade_n = int(0.25 * SR)
    y[:fade_n] *= np.linspace(0, 1, fade_n)
    y *= 10 ** (spec["trim"] / 20)
    return y


def write_wav(path, x):
    pcm = np.clip(x, -1, 1)
    data = (pcm * 32767).astype(np.int16)
    with wave.open(str(path), "w") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(data.tobytes())


def main():
    out_dir = Path("/opt/cursor/artifacts")
    out_dir.mkdir(parents=True, exist_ok=True)
    layers, pops = load_layers()
    raw_dir = Path("/tmp/a35-renders")
    raw_dir.mkdir(exist_ok=True)
    for preset in PRESETS:
        y = render(preset, layers, pops)
        wav = raw_dir / f"{preset}.wav"
        write_wav(wav, y)
        print("rendered", preset, "peak", float(np.max(np.abs(y))))


if __name__ == "__main__":
    main()
