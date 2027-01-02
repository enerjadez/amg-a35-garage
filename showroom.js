import * as THREE from "three";
import { OrbitControls } from "./lib/OrbitControls.js";
import { GLTFLoader } from "./lib/GLTFLoader.js";
import { RGBELoader } from "./lib/RGBELoader.js";
import { MeshoptDecoder } from "./lib/meshopt_decoder.module.js";
import { attachDriveSession } from "./js/drive/session.js";

const params = new URLSearchParams(window.location.search);

const initialPaint = params.get("paint") || "jupiter";
const initialCam = params.get("cam") || "front34";
const modelKey = params.get("model") || "v5";
const cleanMode = params.get("clean") === "1";

if (cleanMode) {
  document.querySelector(".hud-top").style.display = "none";
  document.querySelector(".controls").style.display = "none";
  document.getElementById("status").style.display = "none";
}

const MODEL_FILES = {
  v5: { url: "./assets/a35_v5.glb", label: "v5" },
};
const activeModel = MODEL_FILES.v5;

// Deep, rich Mercedes-AMG automotive clearcoat presets tuned for dark-studio strip-softbox HDRI (zero white blowout!)
const PAINTS = {
  jupiter: {
    label: "Jupiter Red (589) · Solid Gloss Clearcoat",
    color: 0xb20a10,
    metalness: 0.08,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 0.95,
  },
  patagonia: {
    label: "Patagonia Red Metallic (993) · Metallic Clearcoat",
    color: 0x620312,
    metalness: 0.68,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.035,
    envMapIntensity: 1.15,
  },
};

const CAM_PRESETS = {
  front34: { pos: [-3.55, 1.15, 3.85], target: [0, 0.58, 0.05] },
  front:   { pos: [0.0, 0.88, 4.95],   target: [0, 0.60, 0.0] },
  side:    { pos: [-5.50, 0.90, 0.0],  target: [0, 0.58, 0.0] },
  rear34:  { pos: [3.55, 1.15, -3.85], target: [0, 0.58, -0.05] },
  rear:    { pos: [0.0, 0.88, -4.95],  target: [0, 0.60, 0.0] },
};

const container = document.getElementById("canvas-wrap");
const statusEl = document.getElementById("status");
const paintLabelEl = document.getElementById("paint-label");

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0d12);
scene.fog = new THREE.Fog(0x0b0d12, 11, 28);

const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.1, 100);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI * 0.49;

function setCameraPreset(name) {
  const p = CAM_PRESETS[name] || CAM_PRESETS.front34;
  camera.position.set(...p.pos);
  controls.target.set(...p.target);
  controls.update();
  document.querySelectorAll("button[data-cam]").forEach(b => b.classList.toggle("active", b.dataset.cam === name));
}

// Dark satin automotive showroom floor
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(18, 64),
  new THREE.MeshStandardMaterial({ color: 0x13161e, roughness: 0.36, metalness: 0.18, envMapIntensity: 0.55 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.002;
floor.receiveShadow = true;
scene.add(floor);

const ring = new THREE.Mesh(
  new THREE.RingGeometry(2.68, 2.71, 96),
  new THREE.MeshBasicMaterial({ color: 0x353c4c, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
);
ring.rotation.x = -Math.PI / 2;
ring.position.y = 0.001;
scene.add(ring);

function createContactShadow() {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 512;
  const ctx = c.getContext("2d");
  ctx.save();
  ctx.translate(256, 256);
  ctx.scale(0.66, 1.0);
  const g = ctx.createRadialGradient(0, 0, 35, 0, 0, 235);
  g.addColorStop(0.0, "rgba(0,0,0,0.95)");
  g.addColorStop(0.55, "rgba(0,0,0,0.70)");
  g.addColorStop(0.82, "rgba(0,0,0,0.24)");
  g.addColorStop(1.0, "rgba(0,0,0,0.0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 235, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 5.4),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })
  );
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = 0.002;
  return plane;
}
const contactShadow = createContactShadow();
scene.add(contactShadow);
const carRoot = new THREE.Group();
carRoot.name = "A35Root";
scene.add(carRoot);
let driveSession = null;
const wheelMeshes = [];

// Controlled low-glare key & rim lights (HDRI softboxes do the primary specular ribbons!)
const keyLight = new THREE.DirectionalLight(0xfff6ee, 0.95);
keyLight.position.set(4.5, 6.5, 5.0);
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0xcfe0ff, 0.65);
rimLight.position.set(-5.0, 3.8, -4.5);
scene.add(rimLight);

const bodyPaintMaterials = [];

function applyPaint(key) {
  const spec = PAINTS[key] || PAINTS.jupiter;
  for (const m of bodyPaintMaterials) {
    m.color.setHex(spec.color);
    m.metalness = spec.metalness;
    m.roughness = spec.roughness;
    m.clearcoat = spec.clearcoat;
    m.clearcoatRoughness = spec.clearcoatRoughness;
    m.envMapIntensity = spec.envMapIntensity;
    m.needsUpdate = true;
  }
  paintLabelEl.textContent = "Paint: " + spec.label + " · Dark Automotive Softbox Studio";
  document.getElementById("btn-jupiter").classList.toggle("active", key === "jupiter");
  document.getElementById("btn-patagonia").classList.toggle("active", key === "patagonia");
}

const pmrem = new THREE.PMREMGenerator(renderer);
pmrem.compileEquirectangularShader();

let hdriReady = false, modelReady = false;
function checkReady() {
  if (hdriReady && modelReady) {
    statusEl.textContent = "Ready · " + activeModel.label;
    renderer.render(scene, camera);
    window.__SHOWROOM_READY__ = true;
  }
}

const isOriginal = ["original", "v1", "garage"].includes(params.get("model"));
if (!isOriginal) new RGBELoader().load("./assets/auto_studio_softbox.hdr", (tex) => {
  scene.environment = pmrem.fromEquirectangular(tex).texture;
  tex.dispose();
  pmrem.dispose();
  hdriReady = true;
  checkReady();
});

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
if (!isOriginal) loader.load(activeModel.url, (gltf) => {
  const root = gltf.scene;
  const sharedPaintMat = new THREE.MeshPhysicalMaterial({
    name: "BodyPaint", color: 0xb20a10, metalness: 0.08, roughness: 0.14,
    clearcoat: 1.0, clearcoatRoughness: 0.04, reflectivity: 0.9, envMapIntensity: 0.95,
  });
  bodyPaintMaterials.push(sharedPaintMat);

  root.traverse((obj) => {
    if (!obj.isMesh) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const upgraded = mats.map((m) => {
      if (!m) return m;
      const mn = (m.name || "").toLowerCase();
      if (mn.includes("bodypaint") || (obj.name && obj.name.includes("BodyPaint"))) return sharedPaintMat;
      if (mn.includes("glass")) {
        return new THREE.MeshPhysicalMaterial({
          name: "Glass", color: 0x05070a, metalness: 0.10, roughness: 0.03,
          clearcoat: 1.0, clearcoatRoughness: 0.02, envMapIntensity: 1.25,
        });
      }
      if (mn.includes("chrome") || mn.includes("rimmachined")) m.envMapIntensity = 1.4;
      return m;
    });
    obj.material = Array.isArray(obj.material) ? upgraded : upgraded[0];
  });
  scene.add(root);
  applyPaint(initialPaint);
  setCameraPreset(initialCam);
  const movers = [...root.children];
  for (const child of movers) carRoot.attach(child);
  scene.remove(root);
  for (const name of ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"]) {
    const w = carRoot.getObjectByName(name);
    if (w) wheelMeshes.push(w);
  }
  contactShadow.position.set(0, 0.002, 0);
  modelReady = true;
  checkReady();
  attachDriveSession({
    scene, camera, controls, renderer, carRoot, wheelMeshes, shadow: contactShadow,
    paintKeep: () => applyPaint(document.getElementById("btn-patagonia").classList.contains("active") ? "patagonia" : "jupiter"),
  }).then((session) => { driveSession = session; window.__DRIVE_SESSION__ = session; }).catch((err) => {
    console.error(err);
    statusEl.textContent = "Showroom ready · drive unavailable";
  });
});

document.getElementById("btn-jupiter").addEventListener("click", () => applyPaint("jupiter"));
document.getElementById("btn-patagonia").addEventListener("click", () => applyPaint("patagonia"));
document.querySelectorAll("button[data-cam]").forEach((btn) => btn.addEventListener("click", () => {
  if (driveSession && driveSession.state !== "orbit") return;
  setCameraPreset(btn.dataset.cam);
}));
let isAgx = true;
document.getElementById("btn-tone").addEventListener("click", (e) => {
  isAgx = !isAgx;
  renderer.toneMapping = isAgx ? THREE.AgXToneMapping : THREE.ACESFilmicToneMapping;
  e.target.textContent = isAgx ? "AgX" : "ACES";
});
window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
function animate(now) {
  requestAnimationFrame(animate);
  if (driveSession) driveSession.frame(now || performance.now());
  if (!driveSession || driveSession.state === "orbit") controls.update();
  renderer.render(scene, camera);
}
animate();
