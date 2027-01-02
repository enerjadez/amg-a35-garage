import { EngineDSP, renderOffline, EXHAUST_PRESETS } from "../js/audio/engine-dsp.js";

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function revSeq(driveMode = "sport+") {
  return (t) => {
    let rpm = 800;
    let throttle = 0.1;
    const events = [];
    if (t < 0.3) { rpm = 800; throttle = 0.08; }
    else if (t < 2.2) { rpm = 800 + (t - 0.3) / 1.9 * 5400; throttle = 0.95; }
    else if (t < 2.5) { rpm = 6200; throttle = 0.95; }
    else { rpm = 6200 - (t - 2.5) * 2800; throttle = 0.05; if (t < 2.52) events.push({ type: "liftoff" }); }
    return { rpm, throttle, load: throttle, boost: throttle * 0.8, speed: 0, driveMode, events, limiterActive: rpm > 6400 };
  };
}

function goertzel(buf, sr, freq) {
  const w = 2 * Math.PI * freq / sr;
  const cw = Math.cos(w);
  let s0 = 0, s1 = 0, s2 = 0;
  const n = buf.length;
  for (let i = 0; i < n; i++) {
    const hann = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
    s0 = buf[i] * hann + 2 * cw * s1 - s2;
    s2 = s1; s1 = s0;
  }
  return s1 * s1 + s2 * s2 - 2 * cw * s1 * s2;
}

const sr = 48000;
for (const id of Object.keys(EXHAUST_PRESETS)) {
  const { L, peak } = renderOffline(id, 1.2, sr, () => ({ rpm: 3000, throttle: 0.7, load: 0.7, boost: 0.6, speed: 4, driveMode: "sport", events: [] }));
  let nan = false, dc = 0, pk = 0;
  for (let i = 0; i < L.length; i++) {
    if (!Number.isFinite(L[i])) nan = true;
    dc += L[i];
    pk = Math.max(pk, Math.abs(L[i]));
  }
  dc /= L.length;
  assert(!nan, `${id} NaN`);
  assert(Math.abs(dc) < 0.02, `${id} DC ${dc}`);
  assert(pk <= 0.95, `${id} peak ${pk}`);
  assert(peak <= 0.95, `${id} dsp peak ${peak}`);
}

// firing frequency at 3000 rpm is 100 Hz
{
  const { L } = renderOffline("stock", 0.6, sr, () => ({ rpm: 3000, throttle: 0.6, load: 0.6, boost: 0.5, speed: 0, driveMode: "sport", events: [] }));
  const slice = L.subarray(Math.floor(0.25 * sr));
  const fFire = goertzel(slice, sr, 100);
  const fHalf = goertzel(slice, sr, 50);
  const fOff = goertzel(slice, sr, 73);
  assert(fFire > fHalf * 0.55, `firing bin ${fFire} vs half-order ${fHalf}`);
  assert(fFire > 1e-4, `firing present ${fFire}`);
}

function bandEnergy(buf, sr, f0, f1) {
  let e = 0;
  for (let f = f0; f <= f1; f += 50) e += goertzel(buf, sr, f);
  return e;
}

const stock = renderOffline("stock", 1.0, sr, () => ({ rpm: 4500, throttle: 0.9, load: 0.9, boost: 0.8, speed: 0, driveMode: "sport+", events: [], valveMode: "open" }));
const akra = renderOffline("akrapovic", 1.0, sr, () => ({ rpm: 4500, throttle: 0.9, load: 0.9, boost: 0.8, speed: 0, driveMode: "sport+", events: [], valveMode: "open" }));
const remus = renderOffline("remus", 1.0, sr, () => ({ rpm: 4500, throttle: 0.9, load: 0.9, boost: 0.8, speed: 0, driveMode: "sport+", events: [], valveMode: "open" }));
stock; 
const hfA = bandEnergy(akra.L, sr, 2000, 5000);
const hfR = bandEnergy(remus.L, sr, 2000, 5000);
assert(hfA > hfR * 0.9, `Akrapovic HF ${hfA} vs Remus ${hfR}`);

const comfort = renderOffline("stock", 1.4, sr, revSeq("comfort"));
const sportp = renderOffline("armytrix", 1.4, sr, revSeq("sport+"));
function lateEnergy(buf) {
  const a = Math.floor(1.15 * sr), b = Math.floor(1.35 * sr);
  let e = 0;
  for (let i = a; i < b; i++) e += buf[i] * buf[i];
  return e;
}
assert(lateEnergy(sportp.L) > lateEnergy(comfort.L) * 0.8, "sport+ should not be quieter than comfort on lift");

console.log("audio dsp ok", { hfA, hfR, stockPeak: stock.peak });
