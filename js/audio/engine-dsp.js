/**
 * Hybrid M260 engine / exhaust DSP.
 * Per-cylinder firing pulses (1-3-4-2) -> twin-scroll collectors ->
 * turbo damping -> digital-waveguide exhaust -> valve mix -> radiation.
 * Intake, turbo, crackle, limiter and road layers sit beside the exhaust path.
 */

const CYL_FIRE = [0, 180, 540, 360]; // cyl 1,2,3,4 at crank degrees in 720° cycle; order 1-3-4-2
const CYL_GAIN = [1.0, 0.97, 1.03, 0.985];
const CYL_SCROLL = [0, 1, 1, 0]; // twin-scroll: 1+4 and 2+3

export const EXHAUST_PRESETS = {
  stock: {
    id: "stock",
    valved: true,
    gain: 0.72,
    closed: { lp: 1150, feedback: 0.12, bright: 0.22, drone: 0.04, crackle: 0.05, level: 0.42 },
    open: { lp: 2900, feedback: 0.18, bright: 0.48, drone: 0.10, crackle: 0.55, level: 0.78 },
    pipes: { runner: 0.36, down: 0.78, mid: 0.92, tail: 0.54 },
    helmholtz: 108,
    metal: 0.18,
    rasp: 0.22,
  },
  akrapovic: {
    id: "akrapovic",
    valved: true,
    gain: 0.86,
    closed: { lp: 1600, feedback: 0.20, bright: 0.32, drone: 0.05, crackle: 0.08, level: 0.50 },
    open: { lp: 5600, feedback: 0.30, bright: 0.82, drone: 0.08, crackle: 0.72, level: 0.92 },
    pipes: { runner: 0.38, down: 0.88, mid: 1.02, tail: 0.58 },
    helmholtz: 132,
    metal: 0.55,
    rasp: 0.28,
  },
  milltek: {
    id: "milltek",
    valved: true,
    gain: 0.88,
    closed: { lp: 1500, feedback: 0.22, bright: 0.30, drone: 0.06, crackle: 0.08, level: 0.50 },
    open: { lp: 3900, feedback: 0.28, bright: 0.58, drone: 0.12, crackle: 0.70, level: 0.94 },
    pipes: { runner: 0.44, down: 0.98, mid: 1.22, tail: 0.70 },
    helmholtz: 142,
    metal: 0.28,
    rasp: 0.34,
  },
  "milltek-nr": {
    id: "milltek-nr",
    valved: false,
    gain: 1.02,
    closed: { lp: 4800, feedback: 0.36, bright: 0.70, drone: 0.34, crackle: 0.85, level: 1.05 },
    open: { lp: 5000, feedback: 0.38, bright: 0.74, drone: 0.36, crackle: 0.90, level: 1.08 },
    pipes: { runner: 0.40, down: 0.92, mid: 1.35, tail: 0.80 },
    helmholtz: 155,
    metal: 0.32,
    rasp: 0.55,
  },
  remus: {
    id: "remus",
    valved: true,
    gain: 0.94,
    closed: { lp: 1550, feedback: 0.22, bright: 0.28, drone: 0.07, crackle: 0.10, level: 0.52 },
    open: { lp: 4100, feedback: 0.33, bright: 0.52, drone: 0.18, crackle: 0.82, level: 1.00 },
    pipes: { runner: 0.46, down: 1.02, mid: 1.18, tail: 0.76 },
    helmholtz: 108,
    metal: 0.22,
    rasp: 0.40,
  },
  armytrix: {
    id: "armytrix",
    valved: true,
    gain: 1.04,
    closed: { lp: 1550, feedback: 0.20, bright: 0.30, drone: 0.08, crackle: 0.12, level: 0.48 },
    open: { lp: 5400, feedback: 0.42, bright: 0.70, drone: 0.22, crackle: 1.00, level: 1.12 },
    pipes: { runner: 0.36, down: 0.84, mid: 1.28, tail: 0.66 },
    helmholtz: 102,
    metal: 0.30,
    rasp: 0.48,
  },
};

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }

class Delay {
  constructor(max) {
    this.buf = new Float32Array(max);
    this.max = max;
    this.i = 0;
  }
  write(x) {
    this.buf[this.i] = x;
    this.i++;
    if (this.i >= this.max) this.i = 0;
  }
  read(d) {
    let r = this.i - d;
    while (r < 0) r += this.max;
    const i0 = r | 0;
    const f = r - i0;
    const i1 = i0 + 1 >= this.max ? 0 : i0 + 1;
    return this.buf[i0] + (this.buf[i1] - this.buf[i0]) * f;
  }
}

class OnePole {
  constructor() { this.z = 0; }
  lp(x, a) { this.z += a * (x - this.z); return this.z; }
  hp(x, a) { const y = this.lp(x, a); return x - y; }
}

class Biquad {
  constructor() { this.x1 = this.x2 = this.y1 = this.y2 = 0; }
  setPeak(sr, f, q, gainDb) {
    const A = Math.pow(10, gainDb / 40);
    const w = (2 * Math.PI * f) / sr;
    const c = Math.cos(w), s = Math.sin(w);
    const alpha = s / (2 * q);
    const b0 = 1 + alpha * A, b1 = -2 * c, b2 = 1 - alpha * A;
    const a0 = 1 + alpha / A, a1 = -2 * c, a2 = 1 - alpha / A;
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0;
    this.a1 = a1 / a0; this.a2 = a2 / a0;
  }
  setNotch(sr, f, q) {
    const w = (2 * Math.PI * f) / sr;
    const c = Math.cos(w), s = Math.sin(w);
    const alpha = s / (2 * q);
    const b0 = 1, b1 = -2 * c, b2 = 1;
    const a0 = 1 + alpha, a1 = -2 * c, a2 = 1 - alpha;
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0;
    this.a1 = a1 / a0; this.a2 = a2 / a0;
  }
  process(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

function rand(state) {
  state.s = (state.s * 1664525 + 1013904223) >>> 0;
  return state.s / 4294967296;
}

export class EngineDSP {
  constructor(sampleRate, seed = 0xA35C0DE) {
    this.sr = sampleRate || 48000;
    this.rng = { s: seed >>> 0 };
    this.rpm = 750;
    this.rpmS = 750;
    this.throttle = 0;
    this.throttleS = 0;
    this.load = 0;
    this.loadS = 0;
    this.boost = 0;
    this.boostS = 0;
    this.speed = 0;
    this.limiter = false;
    this.driveMode = "sport";
    this.valveMode = "auto";
    this.valve = 0.35;
    this.valveS = 0.35;
    this.crank = 0;
    this.preset = EXHAUST_PRESETS.stock;
    this.crossfade = 1;
    this.prevPreset = this.preset;
    this.muted = false;
    this.perspective = "chase";
    this.quality = 1;

    const maxD = Math.ceil(this.sr * 0.03);
    this.scrollA = new Delay(maxD);
    this.scrollB = new Delay(maxD);
    this.pipeDown = new Delay(maxD);
    this.pipeMid = new Delay(maxD);
    this.pipeTail = new Delay(maxD);
    this.pipeOpen = new Delay(maxD);
    this.wgFb = 0;
    this.wgFbOpen = 0;
    this.lpMuff = new OnePole();
    this.lpFb = new OnePole();
    this.lpOpen = new OnePole();
    this.lpOpenFb = new OnePole();
    this.lpTurbo = new OnePole();
    this.hpRad = new OnePole();
    this.dc = new OnePole();
    this.intakeLp = new OnePole();
    this.turboBp = new OnePole();
    this.turboBp2 = new OnePole();
    this.drone = new Biquad();
    this.notch = new Biquad();
    this.metal = new Biquad();
    this.helm = new Biquad();

    this.pulses = [0, 1, 2, 3].map(() => ({ t: 1e9, amp: 0, tau: 0.0012, alpha: 2 }));
    this.lastFire = [-1, -1, -1, -1];
    this.crackle = [];
    this.bov = 0;
    this.limiterPhase = 0;
    this.outPeak = 0;
    this.applyPresetFilters();
  }

  setPreset(id) {
    const next = EXHAUST_PRESETS[id] || EXHAUST_PRESETS.stock;
    if (next === this.preset) return;
    this.prevPreset = this.preset;
    this.preset = next;
    this.crossfade = 0;
    this.applyPresetFilters();
  }

  applyPresetFilters() {
    const p = this.preset;
    this.drone.setPeak(this.sr, p.helmholtz, 1.4, 3.2);
    this.notch.setNotch(this.sr, p.id === "milltek" ? 140 : p.helmholtz + 18, 2.2);
    this.metal.setPeak(this.sr, 2400 + p.metal * 900, 1.1, 2 + p.metal * 5);
    this.helm.setPeak(this.sr, p.helmholtz * 0.92, 2.0, 2.4);
  }

  handleEvent(ev) {
    if (!ev) return;
    if (ev.type === "liftoff" || ev.type === "downshift") this.triggerCrackle(ev.type === "downshift" ? 0.7 : 1);
    if (ev.type === "liftoff") this.bov = 0.55 + 0.45 * this.boostS;
    if (ev.type === "shift") this.triggerCrackle(0.25);
    if (ev.type === "limiter") this.limiterPhase = 1;
  }

  triggerCrackle(scale) {
    const mode = this.driveMode;
    if (mode === "comfort") return;
    const path = this.currentPath();
    let n = path.crackle * scale * (mode === "sport+" ? 1 : 0.5);
    n = Math.round(2 + n * 9);
    if (n <= 0) return;
    const now = this._sampleIndex || 0;
    for (let i = 0; i < n; i++) {
      const delay = 0.02 + rand(this.rng) * 0.7 * scale;
      this.crackle.push({
        at: now + delay * this.sr,
        life: 0.008 + rand(this.rng) * 0.028,
        amp: (0.18 + rand(this.rng) * 0.55) * path.crackle * scale,
        lp: 0,
        hp: 0,
      });
    }
    if (this.crackle.length > 24) this.crackle.splice(0, this.crackle.length - 24);
  }

  currentPath() {
    const p = this.preset;
    if (!p.valved) return p.open;
    let v = this.valveS;
    return {
      lp: lerp(p.closed.lp, p.open.lp, v),
      feedback: lerp(p.closed.feedback, p.open.feedback, v),
      bright: lerp(p.closed.bright, p.open.bright, v),
      drone: lerp(p.closed.drone, p.open.drone, v),
      crackle: lerp(p.closed.crackle, p.open.crackle, v),
      level: lerp(p.closed.level, p.open.level, v),
    };
  }

  updateValveTarget() {
    const p = this.preset;
    if (!p.valved) { this.valve = 1; return; }
    if (this.valveMode === "open") this.valve = 1;
    else if (this.valveMode === "closed") this.valve = 0;
    else {
      const modeOpen = this.driveMode === "comfort" ? 0.12 : this.driveMode === "sport" ? 0.55 : 0.92;
      const loadOpen = clamp(this.throttleS * 0.7 + this.loadS * 0.5, 0, 1);
      this.valve = clamp(modeOpen * 0.55 + loadOpen * 0.7, 0, 1);
    }
  }

  fireCylinder(cyl) {
    const rpm = this.rpmS;
    const load = 0.15 + 0.85 * this.loadS;
    const jitter = (rand(this.rng) - 0.5) * 0.012;
    const ampJ = 1 + (rand(this.rng) - 0.5) * 0.05;
    const tau = (0.00155 - rpm * 6e-8) * (1.05 - 0.25 * load);
    this.pulses[cyl].t = jitter;
    this.pulses[cyl].amp = (0.38 + 0.92 * load) * CYL_GAIN[cyl] * ampJ * (this.limiter ? 0.15 : 1);
    this.pulses[cyl].tau = Math.max(0.00055, tau);
    this.pulses[cyl].alpha = 1.7 + load * 1.1;
  }

  pulseSample(p) {
    if (p.t > 0.02) return 0;
    const x = p.t / p.tau;
    const env = Math.pow(Math.max(x, 0), p.alpha) * Math.exp(-x);
    const noise = (rand(this.rng) * 2 - 1) * 0.035 * env;
    p.t += 1 / this.sr;
    return p.amp * (env + noise);
  }

  process(outL, outR, n) {
    const sr = this.sr;
    const c = 490; // hot exhaust m/s, tuning assumption
    if (!this._sampleIndex) this._sampleIndex = 0;

    for (let i = 0; i < n; i++) {
      this.rpmS += (this.rpm - this.rpmS) * 0.0025;
      this.throttleS += (this.throttle - this.throttleS) * 0.003;
      this.loadS += (this.load - this.loadS) * 0.003;
      this.boostS += (this.boost - this.boostS) * 0.002;
      this.updateValveTarget();
      this.valveS += (this.valve - this.valveS) * 0.0018;
      if (this.crossfade < 1) this.crossfade = Math.min(1, this.crossfade + 1 / (0.2 * sr));

      const dDeg = (360 * this.rpmS) / 60 / sr;
      const prev = this.crank;
      this.crank += dDeg;
      if (this.crank >= 720) this.crank -= 720;

      for (let cyl = 0; cyl < 4; cyl++) {
        const ang = CYL_FIRE[cyl];
        const crossed = this.crank >= prev
          ? prev < ang && this.crank >= ang
          : ang > prev || ang <= this.crank;
        if (crossed) this.fireCylinder(cyl);
      }

      let scrollA = 0, scrollB = 0;
      for (let cyl = 0; cyl < 4; cyl++) {
        const s = this.pulseSample(this.pulses[cyl]);
        if (CYL_SCROLL[cyl] === 0) scrollA += s; else scrollB += s;
      }

      const runner = (this.preset.pipes.runner * sr) / c;
      this.scrollA.write(scrollA);
      this.scrollB.write(scrollB);
      const man = this.scrollA.read(runner) * 0.92 + this.scrollB.read(runner * 1.07) * 0.90;

      const turboA = 1 - Math.exp((-2 * Math.PI * (1800 - this.boostS * 700)) / sr);
      const afterTurbo = this.lpTurbo.lp(man, clamp(turboA, 0.05, 0.6));

      const path = this.currentPath();
      const downD = (this.preset.pipes.down * sr) / c;
      const midD = (this.preset.pipes.mid * sr) / c;
      const tailD = (this.preset.pipes.tail * sr) / c;

      this.pipeDown.write(afterTurbo + this.wgFb * path.feedback);
      const down = this.pipeDown.read(Math.max(2, downD));
      this.wgFb = this.lpFb.lp(down, 0.22);

      this.pipeMid.write(down);
      const mid = this.pipeMid.read(Math.max(2, midD));

      const muffA = 1 - Math.exp((-2 * Math.PI * path.lp) / sr);
      const muffled = this.lpMuff.lp(mid, clamp(muffA, 0.02, 0.85));
      this.pipeTail.write(muffled);
      let exhaust = this.pipeTail.read(Math.max(2, tailD));

      this.pipeOpen.write(mid * 0.85 + this.wgFbOpen * Math.min(0.72, path.feedback + 0.08));
      const open = this.pipeOpen.read(Math.max(2, tailD * 0.72));
      this.wgFbOpen = this.lpOpenFb.lp(open, 0.32);
      const openTone = this.lpOpen.lp(open, clamp(1 - Math.exp((-2 * Math.PI * Math.min(path.lp * 1.35, 9000)) / sr), 0.05, 0.9));
      exhaust = lerp(exhaust, openTone, this.valveS * 0.85);

      exhaust = this.helm.process(exhaust);
      exhaust = this.drone.process(exhaust);
      if (this.preset.id === "milltek") exhaust = this.notch.process(exhaust);
      exhaust = this.metal.process(exhaust);

      const rad = this.hpRad.hp(exhaust, 0.08);
      this._prevEx = this._prevEx || 0;
      const edge = exhaust - this._prevEx;
      this._prevEx = exhaust;
      exhaust = exhaust * 0.62 + rad * (0.28 + path.bright * 0.35) + afterTurbo * (0.18 + path.bright * 0.22) + edge * (1.8 + path.bright * 2.4);

      // Intake + turbo
      const intakeNoise = (rand(this.rng) * 2 - 1) * this.throttleS * (0.04 + 0.08 * this.rpmS / 6500);
      const intake = this.intakeLp.lp(intakeNoise, 0.12 + this.throttleS * 0.2);
      const whistleF = 1800 + this.boostS * 4200 + this.rpmS * 0.15;
      this._wh = (this._wh || 0) + (2 * Math.PI * whistleF) / sr;
      const whistle = Math.sin(this._wh) * this.boostS * 0.035 * (0.4 + this.throttleS);
      const turboNoise = this.turboBp.lp((rand(this.rng) * 2 - 1) * this.boostS * 0.05, 0.25);
      if (this.bov > 0.001) {
        this.bov *= 0.9992;
      }
      const bov = (rand(this.rng) * 2 - 1) * this.bov * 0.12;

      // Mechanical
      const mech = Math.sin(this.crank * Math.PI / 90) * 0.012 * (0.4 + this.rpmS / 8000);

      // Crackles
      let crack = 0;
      const now = this._sampleIndex;
      for (let k = this.crackle.length - 1; k >= 0; k--) {
        const ckl = this.crackle[k];
        if (now >= ckl.at) {
          const age = (now - ckl.at) / sr;
          if (age > ckl.life) { this.crackle.splice(k, 1); continue; }
          const env = Math.exp(-age / (ckl.life * 0.35));
          const nse = rand(this.rng) * 2 - 1;
          ckl.lp += 0.35 * (nse - ckl.lp);
          crack += (nse - ckl.lp) * env * ckl.amp;
        }
      }

      // Road
      const road = (rand(this.rng) * 2 - 1) * Math.min(0.05, Math.abs(this.speed) * 0.004);

      let sample = exhaust * path.level * this.preset.gain;
      sample += intake * (this.perspective === "cockpit" ? 1.6 : 0.7);
      sample += whistle + turboNoise + bov;
      sample += mech * (this.perspective === "cockpit" ? 1.4 : 0.6);
      sample += crack;
      sample += road;

      if (this.perspective === "cockpit") {
        this._cock = this._cock || new OnePole();
        sample = this._cock.lp(sample, 0.28);
      } else if (this.perspective === "orbit") {
        sample *= 0.55;
      }

      // Crossfade marker: slight gain ramp is enough because pipes stay continuous
      sample *= 0.85 + 0.15 * this.crossfade;

      // DC block, gentle saturation, ceiling
      const dc = this.dc.hp(sample, 0.002);
      let y = Math.tanh(dc * 1.15) * 0.89;
      if (this.muted) y = 0;
      const peak = Math.abs(y);
      if (peak > this.outPeak) this.outPeak = peak;

      const pan = 0.08;
      outL[i] = y * (1 - pan);
      if (outR) outR[i] = y * (1 + pan) * 0.98;
      this._sampleIndex++;
    }
  }

  applyTelemetry(t) {
    if (!t) return;
    if (t.rpm != null) this.rpm = t.rpm;
    if (t.throttle != null) this.throttle = t.throttle;
    if (t.load != null) this.load = t.load;
    if (t.boost != null) this.boost = t.boost;
    if (t.speed != null) this.speed = t.speed;
    if (t.limiterActive != null) this.limiter = t.limiterActive;
    if (t.driveMode) this.driveMode = t.driveMode;
    if (t.events) for (const ev of t.events) this.handleEvent(ev);
  }
}

export function renderOffline(presetId, seconds, sampleRate, sequence) {
  const dsp = new EngineDSP(sampleRate, 12345);
  dsp.setPreset(presetId);
  dsp.crossfade = 1;
  const n = Math.floor(seconds * sampleRate);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const block = 128;
  let i = 0;
  while (i < n) {
    const t = i / sampleRate;
    const tel = sequence(t);
    dsp.applyTelemetry(tel);
    if (tel.valveMode) dsp.valveMode = tel.valveMode;
    if (tel.driveMode) dsp.driveMode = tel.driveMode;
    const m = Math.min(block, n - i);
    dsp.process(L.subarray(i, i + m), R.subarray(i, i + m), m);
    i += m;
  }
  return { L, R, peak: dsp.outPeak };
}
