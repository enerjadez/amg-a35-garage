import { EXHAUST_PRESETS } from "./exhaust-presets.js";

function dbToGain(db) {
  return Math.pow(10, db / 20);
}

export function createAudioEngine() {
  let ctx = null;
  let master = null;
  let started = false;
  let muted = false;
  let manifest = null;
  let layers = [];
  let bangs = [];
  let crackles = [];
  let startBuf = null;
  let flutterBuf = null;
  let turboVoice = null;
  let preset = EXHAUST_PRESETS.stock;
  let valveMode = "auto";
  let driveMode = "sport";
  let perspective = "chase";
  let nodes = null;
  let fade = 0;
  let lastLift = 0;
  let lastShift = 0;
  let lastLimiter = 0;
  let lastBoost = 0;
  let coldStarted = false;
  let engineDuck = 1;

  async function loadBuffer(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error("audio missing " + url);
    const raw = await res.arrayBuffer();
    return ctx.decodeAudioData(raw.slice(0));
  }

  function makeLoop(buffer, dest) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(gain);
    gain.connect(dest);
    src.start();
    return { src, gain };
  }

  function makeCurve(drive) {
    const n = 1024;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * drive) / Math.tanh(drive);
    }
    return curve;
  }

  function buildGraph(irBuffer) {
    const input = ctx.createGain();
    input.gain.value = 1;
    const drama = ctx.createGain();
    drama.gain.value = 1;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 36;
    const bass = ctx.createBiquadFilter();
    bass.type = "lowshelf";
    bass.frequency.value = 90;
    bass.gain.value = 1.5;
    const presence = ctx.createBiquadFilter();
    presence.type = "peaking";
    presence.frequency.value = 2100;
    presence.Q.value = 0.9;
    presence.gain.value = 0;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 6200;
    lp.Q.value = 0.7;
    const shaper = ctx.createWaveShaper();
    shaper.curve = makeCurve(1.08);
    shaper.oversample = "2x";
    const air = ctx.createBiquadFilter();
    air.type = "lowpass";
    air.frequency.value = 9800;
    air.Q.value = 0.6;

    const dry = ctx.createGain();
    dry.gain.value = 0.86;
    const wet = ctx.createGain();
    wet.gain.value = 0.14;
    const conv = ctx.createConvolver();
    conv.normalize = true;
    conv.buffer = irBuffer;

    const sum = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 10;
    comp.ratio.value = 3.2;
    comp.attack.value = 0.006;
    comp.release.value = 0.16;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3.2;
    limiter.knee.value = 2;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.08;
    const ceiling = ctx.createWaveShaper();
    ceiling.curve = makeCurve(1.15);
    master = ctx.createGain();
    master.gain.value = 0;

    input.connect(hp);
    hp.connect(bass);
    bass.connect(presence);
    presence.connect(lp);
    lp.connect(shaper);
    shaper.connect(air);
    air.connect(dry);
    air.connect(conv);
    conv.connect(wet);
    drama.connect(dry);
    drama.connect(conv);
    dry.connect(sum);
    wet.connect(sum);
    sum.connect(comp);
    // Bangs join after the compressor so they can punch through.
    const punch = ctx.createGain();
    punch.gain.value = 1;
    comp.connect(punch);
    drama.connect(punch);
    punch.connect(limiter);
    limiter.connect(ceiling);
    ceiling.connect(master);
    master.connect(ctx.destination);
    nodes = { input, drama, hp, bass, presence, lp, shaper, air, dry, wet, conv, sum, comp, limiter };
  }

  function valveAmount() {
    if (!preset.valved) return 1;
    if (valveMode === "open") return 1;
    if (valveMode === "closed") return 0;
    if (driveMode === "comfort") return 0.12;
    if (driveMode === "sport+") return 1;
    return 0.58;
  }

  function applyPreset() {
    if (!nodes || !ctx) return;
    const open = valveAmount();
    const lp = preset.lowpassClosed + (preset.lowpassOpen - preset.lowpassClosed) * open;
    const bassDb = preset.bassDbClosed + (preset.bassDbOpen - preset.bassDbClosed) * open;
    const presDb = preset.presenceDbClosed + (preset.presenceDbOpen - preset.presenceDbClosed) * open;
    const wet = preset.reverb * (0.55 + 0.45 * open);
    nodes.lp.frequency.setTargetAtTime(lp, ctx.currentTime, 0.04);
    nodes.bass.frequency.setTargetAtTime(preset.bassHz, ctx.currentTime, 0.04);
    nodes.bass.gain.setTargetAtTime(bassDb, ctx.currentTime, 0.04);
    nodes.presence.frequency.setTargetAtTime(preset.presenceHz, ctx.currentTime, 0.04);
    nodes.presence.gain.setTargetAtTime(presDb, ctx.currentTime, 0.04);
    nodes.shaper.curve = makeCurve(preset.drive);
    nodes.wet.gain.setTargetAtTime(wet, ctx.currentTime, 0.05);
    nodes.dry.gain.setTargetAtTime(1 - wet * 0.45, ctx.currentTime, 0.05);
  }

  async function unlock() {
    if (started && ctx) {
      if (ctx.state === "suspended") await ctx.resume();
      return ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC({ latencyHint: "interactive" });
    manifest = await fetch(new URL("../../assets/audio/manifest.json", import.meta.url)).then((r) => r.json());
    const base = new URL("../../assets/audio/", import.meta.url);
    const ir = await loadBuffer(new URL(manifest.ir, base));
    buildGraph(ir);

    const grouped = new Map();
    for (const layer of manifest.layers) {
      const buf = await loadBuffer(new URL(layer.file, base));
      const rasp = await loadBuffer(new URL(layer.rasp, base));
      if (!grouped.has(layer.targetRpm)) grouped.set(layer.targetRpm, { rpm: layer.rpm, targetRpm: layer.targetRpm });
      const slot = grouped.get(layer.targetRpm);
      slot[layer.load] = buf;
      slot[layer.load + "Rasp"] = rasp;
    }
    layers = [...grouped.values()].sort((a, b) => a.rpm - b.rpm);
    for (const layer of layers) {
      layer.onVoice = makeLoop(layer.on, nodes.input);
      layer.offVoice = makeLoop(layer.off || layer.on, nodes.input);
      layer.onRasp = makeLoop(layer.onRasp, nodes.input);
      layer.offRasp = makeLoop(layer.offRasp || layer.onRasp, nodes.input);
    }
    for (const file of manifest.bangs || []) bangs.push(await loadBuffer(new URL(file, base)));
    for (const file of manifest.crackles || []) crackles.push(await loadBuffer(new URL(file, base)));
    startBuf = await loadBuffer(new URL(manifest.start, base));
    flutterBuf = await loadBuffer(new URL(manifest.flutter, base));
    const turboBuf = await loadBuffer(new URL(manifest.turbo, base));
    turboVoice = makeLoop(turboBuf, nodes.drama);
    turboVoice.src.playbackRate.value = 1;
    if (ctx.state === "suspended") await ctx.resume();
    started = true;
    applyPreset();
    return ctx;
  }

  function nearestPair(rpm) {
    if (!layers.length) return null;
    if (rpm <= layers[0].rpm) return [layers[0], layers[0], 0];
    if (rpm >= layers[layers.length - 1].rpm) {
      const last = layers[layers.length - 1];
      return [last, last, 0];
    }
    for (let i = 0; i < layers.length - 1; i++) {
      if (rpm >= layers[i].rpm && rpm <= layers[i + 1].rpm) {
        const t = (rpm - layers[i].rpm) / (layers[i + 1].rpm - layers[i].rpm);
        return [layers[i], layers[i + 1], t];
      }
    }
    return [layers[0], layers[0], 0];
  }

  function setVoice(voice, gain, rate) {
    const now = ctx.currentTime;
    voice.gain.gain.setTargetAtTime(gain, now, 0.025);
    const clamped = Math.max(0.72, Math.min(1.28, rate));
    voice.src.playbackRate.setTargetAtTime(clamped, now, 0.03);
  }

  function shot(buffer, gain, rate, delay, dest) {
    if (!buffer || gain <= 0.001) return;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = gain;
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 7200;
    src.connect(tone);
    tone.connect(g);
    g.connect(dest);
    src.start(ctx.currentTime + delay);
  }

  function pick(list) {
    return list[(Math.random() * list.length) | 0];
  }

  function dramaScale() {
    const mode = driveMode === "sport+" ? 1.35 : driveMode === "comfort" ? 0.25 : 0.8;
    return mode * (0.35 + 0.65 * valveAmount());
  }

  function playCrackleBurst(count, gain) {
    if (!crackles.length) return;
    for (let i = 0; i < count; i++) {
      const rate = 0.86 + Math.random() * 0.32;
      const g = gain * (0.55 + Math.random() * 0.7);
      shot(pick(crackles), g, rate, 0.02 + i * (0.045 + Math.random() * 0.07), nodes.drama);
    }
  }

  function playBang(gain) {
    if (!bangs.length) return;
    const rate = 0.84 + Math.random() * 0.28;
    shot(pick(bangs), gain, rate, 0.01, nodes.drama);
    if (Math.random() > 0.45) {
      shot(pick(bangs), gain * 0.55, rate * (0.92 + Math.random() * 0.12), 0.09 + Math.random() * 0.08, nodes.drama);
    }
  }

  function playColdStart() {
    if (!started || !startBuf || coldStarted) return;
    coldStarted = true;
    shot(startBuf, 0.72, 0.98 + Math.random() * 0.04, 0.02, nodes.drama);
    fade = 0;
  }

  function update(telemetry) {
    if (!started || !telemetry || !layers.length) return;
    if (telemetry.driveMode) driveMode = telemetry.driveMode;
    const rpm = Math.max(700, telemetry.rpm || 800);
    const throttle = Math.max(0, Math.min(1, telemetry.throttle || 0));
    const boost = Math.max(0, Math.min(1, telemetry.boost || 0));
    const open = valveAmount();
    const load = 0.16 + 0.84 * throttle;
    const raspMix = preset.raspClosed + (preset.raspOpen - preset.raspClosed) * open;
    const pair = nearestPair(rpm);
    if (!pair) return;
    const [a, b, t] = pair;
    const ga = Math.cos(t * Math.PI * 0.5);
    const gb = b === a ? 0 : Math.sin(t * Math.PI * 0.5);
    const spin = 0.4 + 0.6 * Math.min(1, Math.max(0, (rpm - 800) / 5400));
    const thrGain = 0.52 + 0.48 * throttle;
    const body = preset.body * engineDuck * spin * thrGain;
    for (const layer of layers) {
      let onG = 0;
      let offG = 0;
      let rate = 1;
      if (layer === a) {
        onG = ga * load;
        offG = ga * (1 - load);
        rate = rpm / layer.rpm;
      } else if (layer === b) {
        onG = gb * load;
        offG = gb * (1 - load);
        rate = rpm / layer.rpm;
      }
      setVoice(layer.onVoice, onG * body, rate);
      setVoice(layer.offVoice, offG * body * 0.92, rate);
      setVoice(layer.onRasp, onG * raspMix * engineDuck, rate);
      setVoice(layer.offRasp, offG * raspMix * 0.8 * engineDuck, rate);
    }

    if (turboVoice) {
      const whistle = boost * preset.turbo * (0.4 + 0.6 * open) * (0.35 + 0.65 * Math.min(1, rpm / 4200));
      turboVoice.gain.gain.setTargetAtTime(whistle, ctx.currentTime, 0.05);
      turboVoice.src.playbackRate.setTargetAtTime(0.82 + boost * 0.45, ctx.currentTime, 0.08);
    }

    const nowMs = performance.now();
    const events = telemetry.events || [];
    const scale = dramaScale();

    if (events.some((e) => e.type === "liftoff") && nowMs - lastLift > 220) {
      lastLift = nowMs;
      const hard = rpm > 4600;
      const count = Math.round((driveMode === "sport+" ? 5 : driveMode === "comfort" ? 1 : 3) * preset.crackle * (0.45 + 0.55 * open));
      playCrackleBurst(Math.max(0, count), 0.22 * preset.crackle * scale);
      if (hard && preset.bang > 0.4) playBang(0.95 * preset.bang * scale);
      if (flutterBuf && boost > 0.25) shot(flutterBuf, 0.28 * preset.turbo * scale, 0.9 + Math.random() * 0.2, 0.03, nodes.drama);
    }

    if (events.some((e) => e.type === "shift") && nowMs - lastShift > 160) {
      lastShift = nowMs;
      engineDuck = 0.18;
      if (preset.bang > 0.35 || driveMode !== "comfort") {
        playBang(0.8 * Math.max(0.35, preset.bang) * scale);
        playCrackleBurst(driveMode === "sport+" ? 2 : 1, 0.16 * preset.crackle * scale);
      }
    }

    if ((telemetry.limiterActive || events.some((e) => e.type === "limiter")) && nowMs - lastLimiter > 90) {
      lastLimiter = nowMs;
      engineDuck = 0.35;
      playCrackleBurst(1, 0.2 * preset.crackle * scale);
      if (preset.bang > 0.6) playBang(0.28 * preset.bang * scale);
    }

    if (events.some((e) => e.type === "downshift") && nowMs - lastLift > 180) {
      playCrackleBurst(driveMode === "sport+" ? 3 : 1, 0.14 * preset.crackle * scale);
    }

    if (lastBoost - boost > 0.18 && flutterBuf && nowMs - lastLift > 120) {
      shot(flutterBuf, 0.2 * preset.turbo * scale, 0.88 + Math.random() * 0.24, 0.0, nodes.drama);
    }
    lastBoost = boost;
    engineDuck += (1 - engineDuck) * 0.18;

    fade = Math.min(1, fade + (coldStarted ? 0.02 : 0.045));
    const persp = perspective === "orbit" ? 0.22 : perspective === "cockpit" ? 0.4 : 0.46;
    const target = muted ? 0 : persp * fade * dbToGain(preset.trimDb || 0);
    master.gain.setTargetAtTime(target, ctx.currentTime, 0.05);
    applyPreset();
  }

  function setExhaust(id) {
    preset = EXHAUST_PRESETS[id] || EXHAUST_PRESETS.stock;
    applyPreset();
  }
  function setValve(mode) { valveMode = mode; applyPreset(); }
  function setDriveMode(mode) { driveMode = mode; applyPreset(); }
  function setPerspective(p) { perspective = p; }
  function setMuted(v) { muted = !!v; }

  async function suspend() {
    if (ctx && ctx.state === "running") await ctx.suspend();
  }
  async function resume() {
    if (ctx && ctx.state === "suspended") await ctx.resume();
  }
  function dispose() {
    if (ctx) ctx.close();
    ctx = null;
    started = false;
    coldStarted = false;
  }

  return {
    unlock, update, setExhaust, setValve, setDriveMode, setPerspective,
    setMuted, suspend, resume, dispose, playColdStart,
    get ready() { return started; },
    get muted() { return muted; },
    get context() { return ctx; },
    presets: EXHAUST_PRESETS,
  };
}
