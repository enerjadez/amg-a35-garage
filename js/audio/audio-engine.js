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
  let pops = [];
  let voices = [];
  let preset = EXHAUST_PRESETS.stock;
  let valveMode = "auto";
  let driveMode = "sport";
  let perspective = "chase";
  let nodes = null;
  let lastPop = 0;
  let fade = 0;

  async function loadBuffer(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error("audio missing " + url);
    const raw = await res.arrayBuffer();
    return ctx.decodeAudioData(raw.slice(0));
  }

  function makeVoice(buffer) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(gain);
    gain.connect(nodes.input);
    src.start();
    return { src, gain, buffer };
  }

  function buildGraph() {
    const input = ctx.createGain();
    input.gain.value = 1;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 28;
    hp.Q.value = 0.7;
    const drone = ctx.createBiquadFilter();
    drone.type = "peaking";
    drone.frequency.value = 118;
    drone.Q.value = 1.1;
    drone.gain.value = 0.8;
    const shelf = ctx.createBiquadFilter();
    shelf.type = "highshelf";
    shelf.frequency.value = 3200;
    shelf.gain.value = -0.4;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 9000;
    lp.Q.value = 0.7;
    const shaper = ctx.createWaveShaper();
    shaper.curve = makeCurve(1.05);
    shaper.oversample = "4x";
    const lp2 = ctx.createBiquadFilter();
    lp2.type = "lowpass";
    lp2.frequency.value = 9500;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.knee.value = 6;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.12;
    master = ctx.createGain();
    master.gain.value = 0;
    input.connect(hp);
    hp.connect(drone);
    drone.connect(shelf);
    shelf.connect(lp);
    lp.connect(shaper);
    shaper.connect(lp2);
    lp2.connect(limiter);
    limiter.connect(master);
    master.connect(ctx.destination);
    nodes = { input, hp, drone, shelf, lp, shaper, lp2, limiter };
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

  function applyPreset() {
    if (!nodes) return;
    const open = valveAmount();
    const lp = preset.lowpassClosed + (preset.lowpassOpen - preset.lowpassClosed) * open;
    const droneDb = preset.droneDbClosed + (preset.droneDbOpen - preset.droneDbClosed) * open;
    const shelfDb = preset.shelfDbClosed + (preset.shelfDbOpen - preset.shelfDbClosed) * open;
    nodes.lp.frequency.setTargetAtTime(lp, ctx.currentTime, 0.05);
    nodes.drone.frequency.setTargetAtTime(preset.droneHz, ctx.currentTime, 0.05);
    nodes.drone.gain.setTargetAtTime(droneDb, ctx.currentTime, 0.05);
    nodes.shelf.frequency.setTargetAtTime(preset.shelfHz, ctx.currentTime, 0.05);
    nodes.shelf.gain.setTargetAtTime(shelfDb, ctx.currentTime, 0.05);
    nodes.shaper.curve = makeCurve(preset.drive);
  }

  function valveAmount() {
    if (!preset.valved) return 1;
    if (valveMode === "open") return 1;
    if (valveMode === "closed") return 0;
    if (driveMode === "comfort") return 0.15;
    if (driveMode === "sport+") return 0.9;
    return 0.55;
  }

  async function unlock() {
    if (started && ctx) {
      if (ctx.state === "suspended") await ctx.resume();
      return ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC({ latencyHint: "interactive" });
    buildGraph();
    manifest = await fetch(new URL("../../assets/audio/manifest.json", import.meta.url)).then((r) => r.json());
    const base = new URL("../../assets/audio/", import.meta.url);
    const grouped = new Map();
    for (const layer of manifest.layers) {
      const buf = await loadBuffer(new URL(layer.file, base));
      if (!grouped.has(layer.targetRpm)) grouped.set(layer.targetRpm, { rpm: layer.rpm, targetRpm: layer.targetRpm });
      const slot = grouped.get(layer.targetRpm);
      slot[layer.load] = buf;
      if (layer.load === "on") slot.rpm = layer.rpm;
    }
    layers = [...grouped.values()].sort((a, b) => a.rpm - b.rpm);
    for (const layer of layers) {
      layer.onVoice = makeVoice(layer.on);
      layer.offVoice = makeVoice(layer.off || layer.on);
    }
    for (const file of manifest.pops || []) pops.push(await loadBuffer(new URL(file, base)));
    if (ctx.state === "suspended") await ctx.resume();
    started = true;
    applyPreset();
    return ctx;
  }

  function nearestPair(rpm) {
    if (!layers.length) return null;
    if (rpm <= layers[0].rpm) return [layers[0], layers[0], 0];
    if (rpm >= layers[layers.length - 1].rpm) return [layers[layers.length - 1], layers[layers.length - 1], 0];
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
    voice.gain.gain.setTargetAtTime(gain, now, 0.03);
    const clamped = Math.max(0.85, Math.min(1.15, rate));
    voice.src.playbackRate.setTargetAtTime(clamped, now, 0.03);
  }

  function update(telemetry) {
    if (!started || !telemetry || !layers.length) return;
    const rpm = Math.max(700, telemetry.rpm || 800);
    const throttle = Math.max(0, Math.min(1, telemetry.throttle || 0));
    const load = 0.18 + 0.82 * throttle;
    const pair = nearestPair(rpm);
    if (!pair) return;
    const [a, b, t] = pair;
    const ga = Math.cos(t * Math.PI * 0.5);
    const gb = b === a ? 0 : Math.sin(t * Math.PI * 0.5);
    for (const layer of layers) {
      let onG = 0, offG = 0, rate = 1;
      if (layer === a) {
        onG = ga * load;
        offG = ga * (1 - load);
        rate = rpm / layer.rpm;
      } else if (layer === b) {
        onG = gb * load;
        offG = gb * (1 - load);
        rate = rpm / layer.rpm;
      }
      setVoice(layer.onVoice, onG, rate);
      setVoice(layer.offVoice, offG, rate);
    }

    const events = telemetry.events || [];
    const nowMs = performance.now();
    if (events.some((e) => e.type === "liftoff" || e.type === "downshift") && nowMs - lastPop > 280) {
      playPops(telemetry);
      lastPop = nowMs;
    }

    fade = Math.min(1, fade + 0.04);
    const persp = perspective === "orbit" ? 0.28 : perspective === "cockpit" ? 0.42 : 0.38;
    const target = muted ? 0 : persp * fade * dbToGain(preset.trimDb || 0);
    master.gain.setTargetAtTime(target, ctx.currentTime, 0.05);
    if (telemetry.driveMode) driveMode = telemetry.driveMode;
    applyPreset();
  }

  function playPops(telemetry) {
    if (!pops.length) return;
    const mode = telemetry.driveMode || driveMode;
    if (mode === "comfort") return;
    const open = valveAmount();
    const count = Math.round((mode === "sport+" ? 2 : 1) * preset.crackle * (0.4 + 0.6 * open));
    for (let i = 0; i < count; i++) {
      const buf = pops[(Math.random() * pops.length) | 0];
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      g.gain.value = 0.18 * preset.crackle * open;
      src.connect(g);
      g.connect(nodes.input);
      src.start(ctx.currentTime + i * (0.05 + Math.random() * 0.08));
    }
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
    try { voices.forEach((v) => v.src.stop()); } catch (_) {}
    if (ctx) ctx.close();
    ctx = null;
    started = false;
  }

  return {
    unlock, update, setExhaust, setValve, setDriveMode, setPerspective,
    setMuted, suspend, resume, dispose,
    get ready() { return started; },
    get muted() { return muted; },
    get context() { return ctx; },
    presets: EXHAUST_PRESETS,
  };
}
