import fs from "fs";
import path from "path";

const root = path.resolve("assets/audio");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
if (!manifest.layers || manifest.layers.length < 10) throw new Error("expected on/off RPM band layers");
const bands = new Set(manifest.layers.map((l) => l.band));
for (const band of ["idle", "low", "mid", "high", "limiter"]) {
  if (!bands.has(band)) throw new Error("missing band " + band);
}
for (const layer of manifest.layers) {
  for (const key of ["file", "rasp"]) {
    const file = path.join(root, layer[key]);
    if (!fs.existsSync(file)) throw new Error("missing " + layer[key]);
    if (fs.statSync(file).size < 1000) throw new Error("tiny " + layer[key]);
  }
  if (!(layer.rpm > 700 && layer.rpm < 7000)) throw new Error("bad rpm " + layer.file);
}
if (!manifest.pops || manifest.pops.length < 6) throw new Error("need several pops");
for (const file of manifest.pops) {
  if (!fs.existsSync(path.join(root, file))) throw new Error("missing " + file);
}
for (const key of ["burble", "start", "turbo", "flutter", "ir"]) {
  if (!manifest[key] || !fs.existsSync(path.join(root, manifest[key]))) throw new Error("missing " + key);
}
console.log("audio samples ok", manifest.layers.length, "pops", manifest.pops.length);
