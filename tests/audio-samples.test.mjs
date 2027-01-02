import fs from "fs";
import path from "path";

const root = path.resolve("assets/audio");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
if (!manifest.layers || manifest.layers.length < 14) throw new Error("expected on/off RPM layers");
for (const layer of manifest.layers) {
  const file = path.join(root, layer.file);
  if (!fs.existsSync(file)) throw new Error("missing " + layer.file);
  if (fs.statSync(file).size < 1000) throw new Error("tiny " + layer.file);
}
for (const pop of manifest.pops || []) {
  if (!fs.existsSync(path.join(root, pop))) throw new Error("missing " + pop);
}
const targets = new Set(manifest.layers.map((l) => l.targetRpm));
for (const rpm of [800, 1500, 2500, 3500, 4500, 5500, 6500]) {
  const near = [...targets].some((t) => Math.abs(t - rpm) / rpm < 0.2);
  if (!near) throw new Error("no layer near " + rpm);
}
console.log("audio samples ok", manifest.layers.length);
