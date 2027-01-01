import * as THREE from 'three';

export function mesh(geo, mat, name) {
  const m = new THREE.Mesh(geo, mat);
  m.name = name;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function box(w, h, d, mat, name, x = 0, y = 0, z = 0) {
  const m = mesh(new THREE.BoxGeometry(w, h, d), mat, name);
  m.position.set(x, y, z);
  return m;
}

export function cyl(rTop, rBot, h, mat, name, segs = 24) {
  return mesh(new THREE.CylinderGeometry(rTop, rBot, h, segs), mat, name);
}

// Loft closed rings. Each ring is [[x,y], ...] with the same point count. zs[i] is the station.
export function loft(rings, zs, mat, name) {
  const n = rings[0].length, s = rings.length;
  const pos = [], idx = [];
  for (let i = 0; i < s; i++) for (const [x, y] of rings[i]) pos.push(x, y, zs[i]);
  for (let i = 0; i < s - 1; i++) {
    for (let k = 0; k < n; k++) {
      const a = i * n + k, b = i * n + (k + 1) % n, c = (i + 1) * n + k, d = (i + 1) * n + (k + 1) % n;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return mesh(geo, mat, name);
}

export function bodyRing(hw, y0, yBelt, yTop) {
  return [
    [0, y0],
    [hw * 0.42, y0],
    [hw * 0.78, y0 + 0.012],
    [hw, y0 + 0.05],
    [hw, (y0 + yBelt) * 0.5],
    [hw * 0.995, yBelt],
    [hw * 0.97, yTop],
    [hw * 0.55, yTop + 0.012],
    [0, yTop + 0.018],
    [-hw * 0.55, yTop + 0.012],
    [-hw * 0.97, yTop],
    [-hw * 0.995, yBelt],
    [-hw, (y0 + yBelt) * 0.5],
    [-hw, y0 + 0.05],
    [-hw * 0.78, y0 + 0.012],
    [-hw * 0.42, y0],
  ];
}

export function cabinRing(hw, yBelt, yRoof) {
  const mid = (yBelt + yRoof) * 0.5;
  return [
    [hw, yBelt],
    [hw * 0.92, mid],
    [hw * 0.78, yRoof - 0.02],
    [hw * 0.4, yRoof],
    [0, yRoof + 0.008],
    [-hw * 0.4, yRoof],
    [-hw * 0.78, yRoof - 0.02],
    [-hw * 0.92, mid],
    [-hw, yBelt],
    [-hw * 0.7, yBelt - 0.01],
    [0, yBelt - 0.012],
    [hw * 0.7, yBelt - 0.01],
  ];
}

export function lerp(a, b, t) { return a + (b - a) * t; }

export function sample(keys, z) {
  if (z >= keys[0][0]) return keys[0].slice(1);
  if (z <= keys[keys.length - 1][0]) return keys[keys.length - 1].slice(1);
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (z <= a[0] && z >= b[0]) {
      const t = (a[0] - z) / (a[0] - b[0]);
      return a.slice(1).map((v, k) => lerp(v, b[k + 1], t));
    }
  }
  return keys[0].slice(1);
}
