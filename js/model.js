import * as THREE from 'three';
import { DIM, axleZ, noseZ, tailZ, tireRadius } from '../model-src/dimensions.js';
import { mesh, box, cyl, loft, bodyRing, cabinRing, sample } from './shapes.js';

const paint = () => new THREE.MeshPhysicalMaterial({ color: DIM.paint, metalness: 0.28, roughness: 0.36, clearcoat: 0.7, clearcoatRoughness: 0.18 });
const plastic = (c = 0x1a1c1e) => new THREE.MeshStandardMaterial({ color: c, metalness: 0.12, roughness: 0.64 });
const chrome = () => new THREE.MeshStandardMaterial({ color: 0xd8dce0, metalness: 0.95, roughness: 0.16 });
const glass = () => new THREE.MeshPhysicalMaterial({ color: 0x1a242c, metalness: 0.2, roughness: 0.06, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
const rubber = () => new THREE.MeshStandardMaterial({ color: 0x141414, metalness: 0.04, roughness: 0.92 });
const discMat = () => new THREE.MeshStandardMaterial({ color: 0xb7bdc2, metalness: 0.9, roughness: 0.28 });
const caliperMat = () => new THREE.MeshStandardMaterial({ color: 0xd5d8dc, metalness: 0.45, roughness: 0.36 });
const darkMetal = () => new THREE.MeshStandardMaterial({ color: 0x3a3f44, metalness: 0.7, roughness: 0.4 });
const lamp = (c, e) => new THREE.MeshStandardMaterial({ color: c, emissive: e, emissiveIntensity: 0.55, metalness: 0.15, roughness: 0.22 });

function tag(obj, part) { obj.traverse(o => { o.userData.part = part; }); return obj; }
function add(parent, obj, part) { parent.add(tag(obj, part)); return obj; }

function stations(zFront, zRear, step) {
  const zs = [];
  for (let z = zFront; z > zRear + 1e-6; z -= step) zs.push(+z.toFixed(4));
  zs.push(zRear);
  return zs;
}

function archLift(z, base) {
  let y = base;
  for (const az of [axleZ.front, axleZ.rear]) {
    const d = z - az, r = 0.43;
    if (Math.abs(d) < r) y = Math.max(y, 0.27 + Math.sqrt(r * r - d * d));
  }
  return y;
}

// Body keys: z, half-width, rocker, belt, deck. Deck stays low over the engine bay so the hood is the lid.
const BODY = [
  [noseZ, 0.72, 0.28, 0.68, 0.58],
  [noseZ - 0.16, 0.82, 0.24, 0.78, 0.62],
  [1.78, 0.87, 0.22, 0.88, 0.64],
  [axleZ.front + 0.46, 0.895, 0.20, 0.92, 0.66],
  [axleZ.front, 0.905, 0.20, 0.95, 0.66],
  [axleZ.front - 0.46, 0.898, 0.20, 0.97, 0.68],
  [0.72, 0.898, 0.19, 0.99, 0.90],
  [0.10, 0.898, 0.19, 1.00, 0.92],
  [-0.70, 0.898, 0.19, 1.00, 0.92],
  [axleZ.rear + 0.46, 0.898, 0.20, 0.99, 0.92],
  [axleZ.rear, 0.905, 0.20, 0.99, 0.92],
  [axleZ.rear - 0.46, 0.890, 0.20, 0.97, 0.90],
  [tailZ + 0.28, 0.84, 0.26, 0.92, 0.86],
  [tailZ, 0.74, 0.32, 0.82, 0.78],
];

const CABIN = [
  [0.70, 0.76, 0.96, 1.02],
  [0.42, 0.74, 0.98, 1.22],
  [0.08, 0.73, 0.99, 1.36],
  [-0.35, 0.725, 0.99, 1.405],
  [-0.95, 0.72, 0.98, 1.398],
  [-1.45, 0.70, 0.96, 1.30],
  [-1.78, 0.68, 0.92, 1.14],
  [-2.02, 0.64, 0.86, 0.98],
  [-2.12, 0.60, 0.82, 0.88],
];

function cap(ring, z, mat, name, faceFront) {
  const cy = ring.reduce((s, p) => s + p[1], 0) / ring.length;
  const pos = [0, cy, z];
  for (const [x, y] of ring) pos.push(x, y, z);
  const idx = [];
  for (let k = 0; k < ring.length; k++) {
    const a = 1 + k, b = 1 + (k + 1) % ring.length;
    if (faceFront) idx.push(0, b, a); else idx.push(0, a, b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return mesh(geo, mat, name);
}

function solidLoft(rings, zs, mat, name) {
  const g = new THREE.Group(); g.name = name;
  g.add(loft(rings, zs, mat, name + '_skin'));
  g.add(cap(rings[0], zs[0], mat, name + '_front', true));
  g.add(cap(rings[rings.length - 1], zs[zs.length - 1], mat, name + '_rear', false));
  return g;
}

function makeBody(mats) {
  const zs = stations(noseZ, tailZ, 0.07);
  const rings = zs.map(z => {
    const [hw, y0, belt, top] = sample(BODY, z);
    return bodyRing(hw, archLift(z, y0), belt, top);
  });
  const g = solidLoft(rings, zs, mats.paint, 'body');
  const cabinZ = stations(0.70, -2.12, 0.06);
  const cabinRings = cabinZ.map(z => {
    const [hw, belt, roof] = sample(CABIN, z);
    return cabinRing(hw, belt, roof);
  });
  g.add(solidLoft(cabinRings, cabinZ, mats.paint, 'greenhouse'));
  g.add(box(1.18, 0.40, 2.35, mats.cabin, 'cabin_volume', 0, 1.10, -0.70));
  const hatch = box(1.36, 0.46, 0.06, mats.paint, 'hatch_panel', 0, 0.74, tailZ + 0.14);
  hatch.rotation.x = 0.22;
  g.add(hatch);
  return g;
}

function makeHood(mats) {
  const g = new THREE.Group(); g.name = 'hood';
  const zs = stations(noseZ - 0.06, 0.68, 0.08);
  const rings = zs.map(z => {
    const t = (noseZ - 0.06 - z) / (noseZ - 0.06 - 0.68);
    const hw = 0.70 + t * 0.08;
    const y = 0.80 + t * 0.12;
    return [
      [hw, y], [hw * 0.55, y + 0.012], [0, y + 0.016], [-hw * 0.55, y + 0.012], [-hw, y],
      [-hw, y - 0.028], [0, y - 0.03], [hw, y - 0.028],
    ];
  });
  g.add(loft(rings, zs, mats.paint, 'hood_panel'));
  g.add(cap(rings[0], zs[0], mats.paint, 'hood_nose', true));
  g.add(cap(rings[rings.length - 1], zs[zs.length - 1], mats.paint, 'hood_cowl', false));
  return g;
}

function makeBumpers(mats) {
  const front = new THREE.Group(); front.name = 'front_bumper';
  front.add(box(1.58, 0.26, 0.14, mats.paint, 'bumper_face', 0, 0.42, noseZ - 0.02));
  front.add(box(1.66, 0.05, 0.18, mats.plastic, 'splitter', 0, 0.20, noseZ + 0.04));
  front.add(box(0.36, 0.15, 0.07, mats.plastic, 'intake_l', -0.54, 0.36, noseZ + 0.04));
  front.add(box(0.36, 0.15, 0.07, mats.plastic, 'intake_r', 0.54, 0.36, noseZ + 0.04));
  front.add(box(0.42, 0.11, 0.07, mats.plastic, 'intake_c', 0, 0.30, noseZ + 0.05));
  front.add(box(0.045, 0.13, 0.05, mats.chrome, 'flic_l', -0.74, 0.34, noseZ + 0.05));
  front.add(box(0.045, 0.13, 0.05, mats.chrome, 'flic_r', 0.74, 0.34, noseZ + 0.05));
  front.add(box(0.28, 0.012, 0.02, mats.chrome, 'louvre_l', -0.54, 0.40, noseZ + 0.08));
  front.add(box(0.28, 0.012, 0.02, mats.chrome, 'louvre_r', 0.54, 0.40, noseZ + 0.08));

  const rear = new THREE.Group(); rear.name = 'rear_bumper';
  rear.add(box(1.58, 0.24, 0.14, mats.paint, 'rear_face', 0, 0.40, tailZ - 0.01));
  rear.add(box(1.36, 0.09, 0.20, mats.plastic, 'diffuser', 0, 0.22, tailZ - 0.08));
  for (const x of [-0.46, -0.15, 0.15, 0.46]) rear.add(box(0.024, 0.11, 0.16, mats.plastic, 'fin', x, 0.24, tailZ - 0.07));
  return { front, rear };
}

function makeGrille(mats) {
  const g = new THREE.Group(); g.name = 'grille';
  g.add(box(0.88, 0.20, 0.04, mats.plastic, 'grille_back', 0, 0.62, noseZ - 0.01));
  g.add(box(0.84, 0.026, 0.028, mats.chrome, 'blade_hi', 0, 0.68, noseZ + 0.02));
  g.add(box(0.84, 0.026, 0.028, mats.chrome, 'blade_lo', 0, 0.56, noseZ + 0.02));
  const ring = mesh(new THREE.TorusGeometry(0.052, 0.006, 8, 28), mats.chrome, 'star_ring');
  ring.position.set(0, 0.62, noseZ + 0.04);
  g.add(ring);
  const star = mesh(new THREE.CircleGeometry(0.044, 3), mats.chrome, 'star');
  star.position.set(0, 0.62, noseZ + 0.042);
  g.add(star);
  return g;
}

function makeLights(mats) {
  const hl = (side, name) => {
    const g = new THREE.Group(); g.name = name;
    const lampBox = box(0.34, 0.07, 0.08, mats.head, 'lamp', side * 0.56, 0.74, noseZ - 0.08);
    lampBox.rotation.y = side * -0.42;
    g.add(lampBox);
    g.add(box(0.26, 0.014, 0.025, mats.drl, 'drl', side * 0.56, 0.79, noseZ - 0.04));
    return g;
  };
  const tl = (side, name) => {
    const g = new THREE.Group(); g.name = name;
    g.add(box(0.34, 0.08, 0.05, mats.tail, 'lamp', side * 0.54, 0.84, tailZ + 0.04));
    return g;
  };
  return { headL: hl(-1, 'headlight'), headR: hl(1, 'headlight_r'), tailL: tl(-1, 'taillight'), tailR: tl(1, 'taillight_r') };
}

function makeGlass(mats) {
  const windshield = box(1.28, 0.02, 0.62, mats.glass, 'windshield', 0, 1.16, 0.38);
  windshield.rotation.x = -0.62;
  const rear = box(1.16, 0.02, 0.52, mats.glass, 'rear_glass', 0, 1.02, -1.88);
  rear.rotation.x = 0.62;
  const side = (s, name) => {
    const g = new THREE.Group(); g.name = name;
    g.add(box(0.02, 0.30, 0.62, mats.glass, 'front_door', s * 0.755, 1.16, 0.02));
    g.add(box(0.02, 0.28, 0.50, mats.glass, 'rear_door', s * 0.745, 1.16, -0.62));
    g.add(box(0.02, 0.18, 0.28, mats.glass, 'quarter', s * 0.70, 1.12, -1.28));
    return g;
  };
  return { windshield, rear, sideL: side(-1, 'side_glass'), sideR: side(1, 'side_glass_r') };
}

function makeMirrors(mats) {
  const one = (s, name) => {
    const g = new THREE.Group(); g.name = name;
    g.add(box(0.16, 0.08, 0.11, mats.paint, 'cap', s * 0.92, 1.02, 0.42));
    g.add(box(0.02, 0.06, 0.08, mats.glass, 'glass', s * 1.00, 1.02, 0.40));
    return g;
  };
  return { left: one(-1, 'mirror'), right: one(1, 'mirror_r') };
}

function makeSpoiler(mats) {
  const g = new THREE.Group(); g.name = 'spoiler';
  g.add(box(1.10, 0.028, 0.14, mats.paint, 'blade', 0, 1.16, -1.96));
  return g;
}

function makeExhaust(mats) {
  const g = new THREE.Group(); g.name = 'exhaust';
  for (const x of [-0.50, -0.36, 0.36, 0.50]) {
    const tip = cyl(0.048, 0.048, 0.10, mats.chrome, 'tip', 22);
    tip.rotation.x = Math.PI / 2;
    tip.position.set(x, 0.30, tailZ - 0.08);
    g.add(tip);
    const hole = cyl(0.032, 0.032, 0.02, mats.plastic, 'hole', 16);
    hole.rotation.x = Math.PI / 2;
    hole.position.set(x, 0.30, tailZ - 0.12);
    g.add(hole);
  }
  return g;
}

function makeSkirts(mats) {
  return {
    left: box(0.04, 0.07, 1.85, mats.plastic, 'skirt', -0.90, 0.20, -0.02),
    right: box(0.04, 0.07, 1.85, mats.plastic, 'skirt_r', 0.90, 0.20, -0.02),
  };
}

function tireGeometry() {
  const hw = DIM.wheel.width / 2;
  const R = tireRadius;
  const rim = DIM.wheel.rimIn * 0.0254 / 2;
  const pts = [
    new THREE.Vector2(rim + 0.004, -hw * 0.62),
    new THREE.Vector2(R - 0.018, -hw),
    new THREE.Vector2(R, -hw * 0.72),
    new THREE.Vector2(R, hw * 0.72),
    new THREE.Vector2(R - 0.018, hw),
    new THREE.Vector2(rim + 0.004, hw * 0.62),
  ];
  const geo = new THREE.LatheGeometry(pts, 36);
  geo.rotateZ(Math.PI / 2);
  return geo;
}

function makeWheel(name, x, z, mats) {
  const g = new THREE.Group(); g.name = name;
  g.position.set(x, tireRadius, z);
  g.add(mesh(tireGeometry(), mats.rubber, 'tire'));
  const outer = Math.sign(x) || 1;
  const rimR = DIM.wheel.rimIn * 0.0254 / 2 - 0.012;
  const barrel = cyl(rimR - 0.01, rimR - 0.01, 0.07, mats.rimDark, 'barrel', 32);
  barrel.rotation.z = Math.PI / 2;
  barrel.position.x = -outer * 0.045;
  g.add(barrel);
  // 5-twin-spoke: each spoke is a pair. Pattern is an estimate of the standard RQT wheel.
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5 - Math.PI / 2;
    for (const side of [-1, 1]) {
      const spoke = box(0.022, 0.145, 0.028, mats.rim, 'spoke');
      const ang = a + side * 0.16;
      spoke.position.set(outer * 0.078, Math.cos(ang) * 0.105, Math.sin(ang) * 0.105);
      spoke.rotation.x = ang;
      g.add(spoke);
    }
  }
  const lip = mesh(new THREE.TorusGeometry(rimR - 0.004, 0.008, 8, 32), mats.rim, 'lip');
  lip.rotation.y = Math.PI / 2;
  lip.position.x = outer * 0.082;
  g.add(lip);
  const hub = cyl(0.038, 0.038, 0.03, mats.chrome, 'hub', 18);
  hub.rotation.z = Math.PI / 2;
  hub.position.x = outer * 0.09;
  g.add(hub);
  return g;
}

function makeBrake(name, x, z, front, mats) {
  const g = new THREE.Group(); g.name = name;
  g.position.set(x, tireRadius, z);
  const r = front ? 0.175 : 0.165;
  const disc = cyl(r, r, 0.028, mats.disc, 'disc', 36);
  disc.rotation.z = Math.PI / 2;
  disc.position.x = Math.sign(x) * 0.035;
  g.add(disc);
  const hat = cyl(0.07, 0.07, 0.04, mats.dark, 'hat', 20);
  hat.rotation.z = Math.PI / 2;
  g.add(hat);
  const cal = box(front ? 0.06 : 0.048, front ? 0.16 : 0.12, front ? 0.18 : 0.12, mats.caliper, 'caliper');
  cal.position.set(Math.sign(x) * 0.045, 0.01, front ? -0.12 : -0.10);
  g.add(cal);
  return g;
}

function makeChassis(mats) {
  const g = new THREE.Group(); g.name = 'chassis';
  g.add(box(1.10, 0.04, 3.2, mats.dark, 'floor', 0, 0.15, 0));
  g.add(box(0.06, 0.06, 2.4, mats.dark, 'rail_l', -0.38, 0.22, 0.05));
  g.add(box(0.06, 0.06, 2.4, mats.dark, 'rail_r', 0.38, 0.22, 0.05));
  g.add(box(1.22, 0.04, 0.06, mats.dark, 'axle_f', 0, 0.30, axleZ.front));
  g.add(box(1.22, 0.04, 0.06, mats.dark, 'axle_r', 0, 0.30, axleZ.rear));
  return g;
}

function makeBay(mats) {
  const engine = new THREE.Group(); engine.name = 'engine';
  engine.add(box(0.62, 0.30, 0.48, mats.engine, 'block', 0, 0.54, 1.16));
  engine.add(box(0.50, 0.07, 0.34, mats.cover, 'head', 0, 0.71, 1.16));
  const cover = box(0.54, 0.04, 0.38, mats.cover, 'engine_cover', 0, 0.74, 1.16);
  const cap = cyl(0.030, 0.030, 0.026, mats.plastic, 'oil_cap', 16);
  cap.position.set(-0.10, 0.73, 1.22);
  const filter = cyl(0.048, 0.048, 0.08, mats.plastic, 'oil_filter', 18);
  filter.position.set(0.16, 0.66, 0.98);
  const pan = box(0.38, 0.08, 0.30, mats.dark, 'oil_pan', 0, 0.34, 1.16);
  const plug = cyl(0.014, 0.014, 0.026, mats.chrome, 'oil_drain_plug', 12);
  plug.position.set(0.06, 0.28, 1.16);
  const battery = box(0.18, 0.14, 0.14, mats.plastic, 'battery', -0.48, 0.62, 1.42);
  const tank = cyl(0.06, 0.07, 0.14, mats.coolant, 'coolant_tank', 16);
  tank.position.set(0.48, 0.66, 1.46);
  const air = box(0.24, 0.13, 0.18, mats.plastic, 'air_box', -0.44, 0.60, 1.06);
  const intake = box(0.08, 0.06, 0.30, mats.plastic, 'intake', -0.24, 0.66, 1.22);
  const turbo = cyl(0.06, 0.07, 0.10, mats.dark, 'turbo', 16);
  turbo.rotation.z = Math.PI / 2;
  turbo.position.set(0.18, 0.64, 0.92);
  const rad = box(0.82, 0.32, 0.03, mats.dark, 'radiator', 0, 0.58, 1.78);
  const tray = box(1.00, 0.016, 0.80, mats.plastic, 'undertray', 0, 0.11, 1.20);
  return { engine, cover, cap, filter, pan, plug, battery, tank, air, intake, turbo, rad, tray };
}

export function buildCar() {
  const mats = {
    paint: paint(), plastic: plastic(), chrome: chrome(), glass: glass(), rubber: rubber(),
    disc: discMat(), caliper: caliperMat(), dark: darkMetal(),
    rim: new THREE.MeshStandardMaterial({ color: 0xc5c8cc, metalness: 0.82, roughness: 0.26 }),
    rimDark: new THREE.MeshStandardMaterial({ color: 0x2a2d31, metalness: 0.55, roughness: 0.4 }),
    engine: new THREE.MeshStandardMaterial({ color: 0x9aa1a8, metalness: 0.4, roughness: 0.4 }),
    head: lamp(0xe8eef4, 0x99aacc), drl: lamp(0xf7f9ff, 0xdde6ff), tail: lamp(0x9a1218, 0x7a0a10),
    cabin: new THREE.MeshStandardMaterial({ color: 0x141618, roughness: 0.92 }),
    cover: new THREE.MeshStandardMaterial({ color: 0x8b9298, metalness: 0.28, roughness: 0.42 }),
    coolant: new THREE.MeshPhysicalMaterial({ color: 0xd5e6c4, transparent: true, opacity: 0.72, roughness: 0.2 }),
  };

  const root = new THREE.Group(); root.name = 'car';
  const shell = new THREE.Group(); shell.name = 'shell';
  const rolling = new THREE.Group(); rolling.name = 'rolling';
  const bay = new THREE.Group(); bay.name = 'bay';

  add(shell, makeBody(mats), 'body');
  const hood = makeHood(mats); add(shell, hood, 'hood');
  const bumpers = makeBumpers(mats);
  add(shell, bumpers.front, 'frontBumper');
  add(shell, bumpers.rear, 'rearBumper');
  add(shell, makeGrille(mats), 'grille');
  const lights = makeLights(mats);
  add(shell, lights.headL, 'headlights'); add(shell, lights.headR, 'headlights');
  add(shell, lights.tailL, 'taillights'); add(shell, lights.tailR, 'taillights');
  const glassParts = makeGlass(mats);
  add(shell, glassParts.windshield, 'windshield');
  add(shell, glassParts.rear, 'rearGlass');
  add(shell, glassParts.sideL, 'sideGlass'); add(shell, glassParts.sideR, 'sideGlass');
  const mirrors = makeMirrors(mats);
  add(shell, mirrors.left, 'mirrors'); add(shell, mirrors.right, 'mirrors');
  add(shell, makeSpoiler(mats), 'spoiler');
  add(shell, makeExhaust(mats), 'exhaust');
  const skirts = makeSkirts(mats);
  add(shell, skirts.left, 'skirts'); add(shell, skirts.right, 'skirts');

  const tf = DIM.trackFront / 2, tr = DIM.trackRear / 2;
  add(rolling, makeWheel('wheel_fl', -tf, axleZ.front, mats), 'frontWheelL');
  add(rolling, makeWheel('wheel_fr', tf, axleZ.front, mats), 'frontWheelR');
  add(rolling, makeWheel('wheel_rl', -tr, axleZ.rear, mats), 'rearWheelL');
  add(rolling, makeWheel('wheel_rr', tr, axleZ.rear, mats), 'rearWheelR');
  add(rolling, makeBrake('brake_fl', -tf, axleZ.front, true, mats), 'frontBrakeL');
  add(rolling, makeBrake('brake_fr', tf, axleZ.front, true, mats), 'frontBrakeR');
  add(rolling, makeBrake('brake_rl', -tr, axleZ.rear, false, mats), 'rearBrakeL');
  add(rolling, makeBrake('brake_rr', tr, axleZ.rear, false, mats), 'rearBrakeR');
  add(rolling, makeChassis(mats), 'chassis');

  const b = makeBay(mats);
  add(bay, b.engine, 'engine');
  add(bay, b.cover, 'engineCover');
  add(bay, b.cap, 'oilCap');
  add(bay, b.filter, 'oilFilter');
  add(bay, b.pan, 'oilPan');
  add(bay, b.plug, 'oilDrainPlug');
  add(bay, b.battery, 'battery');
  add(bay, b.tank, 'coolantTank');
  add(bay, b.air, 'airBox');
  add(bay, b.intake, 'intake');
  add(bay, b.turbo, 'turbo');
  add(bay, b.rad, 'radiator');
  add(bay, b.tray, 'undertray');

  root.add(shell, rolling, bay);
  const nodes = {};
  root.traverse(o => { if (o.name) nodes[o.name] = o; });
  return { root, shell, hood, bay, nodes, mats };
}
