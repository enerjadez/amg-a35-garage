import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { renderOffline, EXHAUST_PRESETS } from "../../js/audio/engine-dsp.js";

const outDir = process.argv[2] || "/opt/cursor/artifacts";
fs.mkdirSync(outDir, { recursive: true });

function writeWav(file, L, R, sr) {
  const n = L.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + n * 4, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    const l = Math.max(-1, Math.min(1, L[i]));
    const r = Math.max(-1, Math.min(1, R[i]));
    buf.writeInt16LE((l * 32767) | 0, 44 + i * 4);
    buf.writeInt16LE((r * 32767) | 0, 46 + i * 4);
  }
  fs.writeFileSync(file, buf);
}

function sequence(t) {
  const events = [];
  let rpm = 780, throttle = 0.08, load = 0.08, boost = 0.02;
  if (t < 0.45) {
    rpm = 780; throttle = 0.08;
  } else if (t < 2.35) {
    const u = (t - 0.45) / 1.9;
    rpm = 780 + u * 5450;
    throttle = 0.96; load = 0.92; boost = Math.min(1, u * 1.2);
  } else if (t < 2.7) {
    rpm = 6230; throttle = 0.96; load = 0.9; boost = 1;
  } else {
    rpm = Math.max(820, 6230 - (t - 2.7) * 2600);
    throttle = 0.04; load = 0.05; boost = Math.max(0, 1 - (t - 2.7) * 2);
    if (t < 2.74) events.push({ type: "liftoff" });
  }
  return {
    rpm, throttle, load, boost, speed: 0, driveMode: "sport+",
    events, limiterActive: rpm > 6400, valveMode: "open",
  };
}

const sr = 48000;
const seconds = 4.2;
const ids = ["stock", "akrapovic", "milltek", "milltek-nr", "remus", "armytrix"];
for (const id of ids) {
  const { L, R, peak } = renderOffline(id, seconds, sr, sequence);
  const wav = path.join(outDir, `a35_rev_${id}.wav`);
  writeWav(wav, L, R, sr);
  console.log(id, "peak", peak.toFixed(3), wav);
}
console.log("presets", Object.keys(EXHAUST_PRESETS).join(","));
