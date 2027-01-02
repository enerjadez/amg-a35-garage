#!/usr/bin/env python3
"""Render listen clips for each exhaust preset and measure loudness and bands."""
import json
import subprocess
import wave
from pathlib import Path

import numpy as np

ROOT = Path("/agent/repos/amg-a35-garage")
AUDIO = ROOT / "assets/audio"
ART = Path("/opt/cursor/artifacts")
ART.mkdir(parents=True, exist_ok=True)
SR = 48000

PRESETS = {
    "stock": dict(lp=5200, bass=0.2, pres=-0.6, pres_hz=1800, rasp=0.18, drive=1.02, crackle=0.22, bang=0.28, turbo=0.12, reverb=0.10, body=0.82, trim=1.4),
    "akrapovic": dict(lp=8600, bass=-0.8, pres=5.4, pres_hz=2800, rasp=0.95, drive=1.12, crackle=0.85, bang=0.70, turbo=0.28, reverb=0.16, body=0.90, trim=0.2),
    "milltek": dict(lp=7800, bass=2.4, pres=1.8, pres_hz=2200, rasp=0.55, drive=1.18, crackle=0.70, bang=0.80, turbo=0.22, reverb=0.18, body=1.00, trim=-0.2),
    "milltek-nr": dict(lp=10800, bass=1.4, pres=3.8, pres_hz=3200, rasp=0.78, drive=1.32, crackle=1.05, bang=1.05, turbo=0.30, reverb=0.22, body=1.12, trim=-1.1),
    "remus": dict(lp=7000, bass=3.6, pres=0.8, pres_hz=1600, rasp=0.40, drive=1.16, crackle=0.62, bang=0.75, turbo=0.20, reverb=0.17, body=1.02, trim=-0.3),
    "armytrix": dict(lp=7600, bass=9.5, pres=0.4, pres_hz=1500, rasp=0.88, drive=1.38, crackle=1.25, bang=1.45, turbo=0.36, reverb=0.28, body=1.08, trim=-1.6),
}


def decode(path):
    wav = Path("/tmp/a35-fun/_rend.wav")
    subprocess.check_call(["ffmpeg", "-y", "-i", str(path), "-ac", "1", "-ar", str(SR), str(wav)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    with wave.open(str(wav)) as w:
        return np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0


def write_wav(path, x):
    pcm = (np.clip(x, -1, 1) * 32767).astype(np.int16)
    with wave.open(str(path), "w") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def load_bank():
    manifest = json.loads((AUDIO / "manifest.json").read_text())
    layers = {}
    for item in manifest["layers"]:
        slot = layers.setdefault(item["targetRpm"], {"rpm": item["rpm"]})
        slot[item["load"]] = decode(AUDIO / item["file"])
        slot[item["load"] + "Rasp"] = decode(AUDIO / item["rasp"])
    ordered = []
    for band in manifest.get("bands", []):
        slot = {"band": band}
        rpms = []
        for item in manifest["layers"]:
            if item["band"] != band:
                continue
            slot[item["load"]] = decode(AUDIO / item["file"])
            slot[item["load"] + "Rasp"] = decode(AUDIO / item["rasp"])
            slot[item["load"] + "Rpm"] = item["rpm"]
            rpms.append(item["rpm"])
        slot["rpm"] = float(np.mean(rpms))
        ordered.append(slot)
    ordered.sort(key=lambda s: s["rpm"])
    pops = [decode(AUDIO / f) for f in manifest["pops"]]
    burble = decode(AUDIO / manifest["burble"])
    start = decode(AUDIO / manifest["start"])
    turbo = decode(AUDIO / manifest["turbo"])
    flutter = decode(AUDIO / manifest["flutter"])
    ir = decode(AUDIO / manifest["ir"])
    return ordered, pops, burble, start, turbo, flutter, ir


def read_loop(buf, pos, rate, n):
    length = len(buf)
    idx = pos + np.arange(n, dtype=np.float64) * rate
    idx = np.mod(idx, length)
    i0 = np.floor(idx).astype(np.int32)
    frac = (idx - i0).astype(np.float32)
    i1 = (i0 + 1) % length
    out = buf[i0] * (1.0 - frac) + buf[i1] * frac
    end = (pos + n * rate) % length
    return out.astype(np.float32), float(end)


def fft_eq(x, lp, bass_db, pres_db, pres_hz):
    spec = np.fft.rfft(x)
    freqs = np.fft.rfftfreq(len(x), 1 / SR)
    gain = np.ones_like(freqs)
    gain *= 1.0 / (1.0 + (freqs / lp) ** 4)
    gain *= 1.0 / (1.0 + (36 / np.maximum(freqs, 1)) ** 4)
    # lowshelf-ish
    shelf = 10 ** (bass_db / 20)
    gain *= 1 + (shelf - 1) / (1 + (freqs / 110) ** 2)
    # presence peak
    peak = 10 ** (pres_db / 20)
    gain *= 1 + (peak - 1) * np.exp(-0.5 * ((freqs - pres_hz) / (pres_hz * 0.45)) ** 2)
    y = np.fft.irfft(spec * gain, n=len(x))
    return y.astype(np.float32)


def place(dst, clip, at, gain, rate=1.0):
    if rate != 1.0:
        n = int(len(clip) / rate)
        idx = np.arange(n) * rate
        i0 = np.floor(idx).astype(int)
        frac = idx - i0
        i1 = np.minimum(i0 + 1, len(clip) - 1)
        clip = clip[i0] * (1 - frac) + clip[i1] * frac
    a = int(at * SR)
    b = min(len(dst), a + len(clip))
    if a >= len(dst) or b <= a:
        return
    dst[a:b] += clip[: b - a] * gain


def timeline(seconds, sport_plus=False):
    """RPM / throttle curve with event times."""
    n = int(seconds * SR)
    t = np.arange(n) / SR
    rpm = np.full(n, 850.0)
    thr = np.full(n, 0.08)
    events = []

    def seg(t0, t1, r0, r1, th):
        m = (t >= t0) & (t < t1)
        u = (t[m] - t0) / max(1e-6, t1 - t0)
        rpm[m] = r0 + (r1 - r0) * u
        thr[m] = th

    if seconds < 10:
        seg(0.0, 1.5, 850, 850, 0.05)
        seg(1.5, 2.15, 850, 3600, 0.9)
        seg(2.15, 2.55, 3600, 1100, 0.05)
        events.append((2.16, "liftoff", 3600))
        seg(2.55, 4.35, 1100, 6550, 1.0)
        seg(4.35, 4.85, 6400, 6480, 1.0)
        events.append((4.40, "limiter", 6500))
        events.append((4.55, "limiter", 6480))
        events.append((4.70, "limiter", 6520))
        seg(4.85, 5.7, 6400, 2800, 0.02)
        events.append((4.86, "liftoff", 6400))
        seg(5.7, 6.7, 2800, 6200, 1.0)
        events.append((6.55, "shift", 6100))
        seg(6.7, 7.15, 4200, 4600, 0.85)
        seg(7.15, 8.0, 4600, 1800, 0.04)
        events.append((7.16, "liftoff", 4600))
    else:
        seg(0.0, 1.6, 850, 850, 0.05)
        seg(1.6, 2.4, 850, 4200, 0.95)
        seg(2.4, 2.9, 4200, 1400, 0.04)
        events.append((2.41, "liftoff", 4200))
        seg(2.9, 5.2, 1400, 6550, 1.0)
        events.append((5.05, "limiter", 6520))
        events.append((5.18, "limiter", 6480))
        seg(5.2, 6.3, 6400, 3000, 0.02)
        events.append((5.21, "liftoff", 6400))
        seg(6.3, 8.0, 3000, 6400, 1.0)
        events.append((7.15, "shift", 6000))
        seg(8.0, 9.3, 4300, 6500, 1.0)
        events.append((9.15, "shift", 6400))
        events.append((9.2, "limiter", 6500))
        seg(9.3, 11.2, 6400, 2400, 0.03)
        events.append((9.32, "liftoff", 6300))
        seg(11.2, 13.2, 2400, 5200, 0.9)
        seg(13.2, 15.0, 5200, 1600, 0.05)
        events.append((13.22, "liftoff", 5200))
    return rpm, thr, events


def render(preset_name, seconds, seed, sport_plus=False):
    rng = np.random.default_rng(seed)
    p = PRESETS[preset_name]
    layers, pops, burble, start, turbo, flutter, ir = BANK
    rpm, thr, events = timeline(seconds, sport_plus)
    n = len(rpm)
    body = np.zeros(n, dtype=np.float32)
    rasp = np.zeros(n, dtype=np.float32)
    drama = np.zeros(n, dtype=np.float32)
    positions = {id(layer): [0.0, 0.0, 0.0, 0.0] for layer in layers}

    hop = 256
    for i in range(0, n, hop):
        sl = slice(i, min(n, i + hop))
        r = float(rpm[i])
        th = float(thr[i])
        load = 0.16 + 0.84 * th
        # nearest pair
        if r <= layers[0]["rpm"]:
            a = b = layers[0]
            mix = 0
        elif r >= layers[-1]["rpm"]:
            a = b = layers[-1]
            mix = 0
        else:
            a = layers[0]
            b = layers[-1]
            mix = 0
            for k in range(len(layers) - 1):
                if layers[k]["rpm"] <= r <= layers[k + 1]["rpm"]:
                    a, b = layers[k], layers[k + 1]
                    mix = (r - a["rpm"]) / (b["rpm"] - a["rpm"])
                    break
        ga = np.cos(mix * np.pi * 0.5)
        gb = 0 if b is a else np.sin(mix * np.pi * 0.5)
        nn = sl.stop - sl.start
        acc_b = np.zeros(nn, dtype=np.float32)
        acc_r = np.zeros(nn, dtype=np.float32)
        for layer, g in ((a, ga), (b, gb)):
            if g <= 0:
                continue
            tsec = i / SR
            depth = 0.005 + 0.01 * (0.5 + 0.5 * np.sin(tsec * 1.7 + seed))
            hz = 4.0 + 5.0 * (0.5 + 0.5 * np.sin(tsec * 0.9 + seed * 0.3))
            live = r * (1.0 + depth * np.sin(2 * np.pi * hz * tsec))
            on_rate = float(np.clip(live / layer["onRpm"], 0.85, 1.15))
            off_rate = float(np.clip(live / layer["offRpm"], 0.85, 1.15))
            pos = positions[id(layer)]
            on, pos[0] = read_loop(layer["on"], pos[0], on_rate, nn)
            off, pos[1] = read_loop(layer["off"], pos[1], off_rate, nn)
            onr, pos[2] = read_loop(layer["onRasp"], pos[2], on_rate, nn)
            offr, pos[3] = read_loop(layer["offRasp"], pos[3], off_rate, nn)
            acc_b += g * (on * load + off * (1 - load) * 0.92)
            acc_r += g * (onr * load + offr * (1 - load) * 0.8)
        spin = 0.38 + 0.62 * min(1.0, max(0.0, (r - 800) / 5400))
        thr_g = 0.5 + 0.5 * th
        start_duck = 0.22 if (i / SR) < 1.35 else 1.0
        tsec = i / SR
        depth = 0.005 + 0.01 * (0.5 + 0.5 * np.sin(tsec * 1.7 + seed))
        hz = 4.0 + 5.0 * (0.5 + 0.5 * np.sin(tsec * 0.9 + seed * 0.3))
        jitter = 1.0 + depth * np.sin(2 * np.pi * hz * tsec)
        cycle = 1.0 + 0.012 * np.sin(2 * np.pi * (r / 30.0) * tsec)
        breath = jitter * cycle
        body[sl] = acc_b * p["body"] * spin * thr_g * start_duck * 0.72 * breath
        rasp[sl] = acc_r * p["rasp"] * spin * thr_g * start_duck * 0.72 * breath

    # turbo whistle follows throttle
    turbo_g = np.clip(thr, 0, 1) * p["turbo"] * 0.55
    tpos = 0.0
    turbo_track = np.zeros(n, dtype=np.float32)
    for i in range(0, n, hop):
        nn = min(hop, n - i)
        chunk, tpos = read_loop(turbo, tpos, 0.9, nn)
        turbo_track[i : i + nn] = chunk * turbo_g[i]

    place(drama, start, 0.02, 0.42, 1.0)
    mode = 1.15 if sport_plus else 0.9
    # Pops sit about 8 dB under the engine body.
    pop_gain = 0.11 * mode

    def pop_burst(when, count, gain):
        t = when + 0.02
        n_pops = int(np.clip(count, 1, 12))
        for _k in range(n_pops):
            clip = pops[int(rng.integers(0, len(pops)))]
            place(drama, clip, t, gain * float(rng.uniform(0.62, 1.0)), float(rng.uniform(0.94, 1.08)))
            t += float(rng.uniform(0.028, 0.08))
        if rng.random() > 0.62:
            clip = pops[int(rng.integers(0, len(pops)))]
            place(drama, clip, t + 0.02, gain * 1.05, float(rng.uniform(1.06, 1.16)))

    for when, kind, erpm in events:
        if kind == "liftoff":
            want = 9 if sport_plus else 6
            count = int(round(want * (0.55 + 0.45 * min(1.2, p["crackle"]))))
            pop_burst(when, max(3, min(12, count)), pop_gain * p["crackle"])
            place(drama, burble, when + 0.05, 0.07 * p["crackle"] * mode, float(rng.uniform(0.96, 1.04)))
            place(drama, flutter, when + 0.04, 0.14 * p["turbo"] * mode, float(rng.uniform(0.9, 1.15)))
        elif kind == "shift":
            a = int(when * SR)
            b = min(n, a + int(0.08 * SR))
            body[a:b] *= 0.42
            rasp[a:b] *= 0.42
            pop_burst(when + 0.03, 2 if sport_plus else 1, pop_gain * max(0.4, p["crackle"]))
        elif kind == "limiter":
            a = int(when * SR)
            b = min(n, a + int(0.05 * SR))
            body[a:b] *= 0.55
            pop_burst(when, 1, pop_gain * 0.7 * p["crackle"])

    engine = fft_eq(body + rasp, p["lp"], p["bass"], p["pres"], p["pres_hz"])
    engine = np.tanh(engine * p["drive"]) / np.tanh(p["drive"])
    # short garage tail
    wet = np.convolve(engine + drama * 0.45, ir[: int(0.7 * SR)], mode="full")[:n]
    wet /= np.max(np.abs(wet)) + 1e-6
    wet *= np.max(np.abs(engine)) + 1e-6
    mix = engine * (1 - p["reverb"] * 0.35) + wet * p["reverb"] + drama * 0.72 + turbo_track
    mix = np.tanh(mix * 1.05) / np.tanh(1.05)
    return mix.astype(np.float32)


def master_to_target(x, target_lufs=-16.0, ceiling=0.68):
    """Match loudness, then keep peaks near -3 dBTP."""
    wav = Path("/tmp/a35-fun/_master.wav")
    write_wav(wav, x)
    proc = subprocess.run(
        ["ffmpeg", "-i", str(wav), "-af", "ebur128", "-f", "null", "-"],
        stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
    )
    lufs = None
    for line in proc.stderr.splitlines():
        if "I:" in line and "LUFS" in line:
            try:
                lufs = float(line.split("I:")[1].split("LUFS")[0])
            except ValueError:
                pass
    if lufs is None:
        y = x
    else:
        y = x * (10 ** ((target_lufs - lufs) / 20))
    peak = float(np.max(np.abs(y))) + 1e-9
    if peak > ceiling:
        y = y * (ceiling / peak)
    return y.astype(np.float32)


def measure(path):
    proc = subprocess.run(
        ["ffmpeg", "-i", str(path), "-af", "ebur128=peak=true", "-f", "null", "-"],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    text = proc.stderr
    lufs = None
    tp = None
    for line in text.splitlines():
        if "I:" in line and "LUFS" in line:
            try:
                lufs = float(line.split("I:")[1].split("LUFS")[0])
            except ValueError:
                pass
        if "Peak:" in line and "dBFS" in line:
            try:
                tp = float(line.split("Peak:")[1].split("dBFS")[0])
            except ValueError:
                pass
    x = decode(path)
    spec = np.abs(np.fft.rfft(x * np.hanning(len(x)))) ** 2
    freqs = np.fft.rfftfreq(len(x), 1 / SR)
    tot = spec.sum() + 1e-12

    def band(a, b):
        m = (freqs >= a) & (freqs < b)
        return 10 * np.log10(spec[m].sum() / tot + 1e-12)

    return {
        "lufs": lufs,
        "truePeakDb": tp,
        "peak": float(np.max(np.abs(x))),
        "dc": float(np.mean(x)),
        "bandsDb": {
            "40_150": round(band(40, 150), 2),
            "150_500": round(band(150, 500), 2),
            "500_2000": round(band(500, 2000), 2),
            "2000_6000": round(band(2000, 6000), 2),
            "6000_12000": round(band(6000, 12000), 2),
        },
    }


BANK = None


def main():
    global BANK
    BANK = load_bank()
    report = {}
    for i, name in enumerate(PRESETS):
        audio = master_to_target(render(name, 8.0, 100 + i, sport_plus=(name == "armytrix")))
        wav = ART / f"a35_fun_{name}.wav"
        mp3 = ART / f"a35_fun_{name}.mp3"
        write_wav(wav, audio)
        subprocess.check_call(["ffmpeg", "-y", "-i", str(wav), "-codec:a", "libmp3lame", "-q:a", "3", str(mp3)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        report[name] = measure(mp3)
        print(name, report[name])
        wav.unlink()
    show = master_to_target(render("armytrix", 15.0, 7, sport_plus=True))
    wav = ART / "a35_fun_armytrix_showcase.wav"
    mp3 = ART / "a35_fun_armytrix_showcase.mp3"
    write_wav(wav, show)
    subprocess.check_call(["ffmpeg", "-y", "-i", str(wav), "-codec:a", "libmp3lame", "-q:a", "3", str(mp3)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    report["armytrix_showcase"] = measure(mp3)
    print("showcase", report["armytrix_showcase"])
    wav.unlink()
    (ART / "a35_fun_measurements.json").write_text(json.dumps(report, indent=2) + "\n")
    preview = ROOT / "assets/audio/previews"
    preview.mkdir(parents=True, exist_ok=True)
    for name in list(PRESETS) + ["armytrix_showcase"]:
        src = ART / f"a35_fun_{name}.mp3"
        (preview / src.name).write_bytes(src.read_bytes())
    (preview / "a35_fun_measurements.json").write_text(json.dumps(report, indent=2) + "\n")

    # preset difference: max band delta
    names = list(PRESETS)
    worst = 0
    for i, a in enumerate(names):
        for b in names[i + 1 :]:
            deltas = [abs(report[a]["bandsDb"][k] - report[b]["bandsDb"][k]) for k in report[a]["bandsDb"]]
            worst = max(worst, max(deltas))
            print(f"delta {a}/{b} max {max(deltas):.2f} dB")
    print("largest pairwise band delta", worst)


if __name__ == "__main__":
    main()
