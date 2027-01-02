import fs from "fs";
import path from "path";

const root = path.resolve("assets/audio");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
if (!manifest.layers || manifest.layers.length < 14) throw new Error("expected on/off RPM layers");
for (const layer of manifest.layers) {
  for (const key of ["file", "rasp"]) {
    const file = path.join(root, layer[key]);
    if (!fs.existsSync(file)) throw new Error("missing " + layer[key]);
    if (fs.statSync(file).size < 1000) throw new Error("tiny " + layer[key]);
  }
}
for (const key of ["bangs", "crackles"]) {
  if (!manifest[key] || manifest[key].length < 4) throw new Error("need several " + key);
  for (const file of manifest[key]) {
    if (!fs.existsSync(path.join(root, file))) throw new Error("missing " + file);
  }
}
for (const key of ["start", "turbo", "flutter", "ir"]) {
  if (!manifest[key] || !fs.existsSync(path.join(root, manifest[key]))) throw new Error("missing " + key);
}
const targets = new Set(manifest.layers.map((l) => l.targetRpm));
for (const rpm of [850, 1800, 3100, 4800, 6400]) {
  if (!targets.has(rpm)) throw new Error("no layer at " + rpm);
}
console.log("audio samples ok", manifest.layers.length, "bangs", manifest.bangs.length);
