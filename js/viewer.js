import { THREE, setup } from './scene.js';
import { OrbitControls } from '../lib/OrbitControls.js';
import { buildCar } from './model.js';
import { parts } from './car.js';
import { hood as hoodSpec } from './car.js';

export function createViewer(canvas, { onPick, onHover } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = setup(renderer);
  scene.background = null;

  const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 80);
  camera.position.set(4.8, 1.95, 5.0);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, minDistance: 1.2, maxDistance: 14, target: new THREE.Vector3(0, 0.68, 0) });
  controls.mouseButtons.MIDDLE = THREE.MOUSE.PAN;

  const ground = new THREE.Mesh(new THREE.CircleGeometry(8, 48), new THREE.ShadowMaterial({ opacity: 0.28 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const car = buildCar();
  scene.add(car.root);

  const home = { pos: new THREE.Vector3(4.8, 1.95, 5.0), target: new THREE.Vector3(0, 0.68, 0) };
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let bodyHidden = false, hoodOpen = false, highlight = null;
  const hoodHome = { p: car.hood.position.clone(), q: car.hood.quaternion.clone() };

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function setBodyHidden(on) {
    bodyHidden = on;
    car.shell.visible = !on;
    car.bay.visible = true;
  }

  function setWheelOff(on) {
    const wheel = car.nodes.wheel_fl;
    if (wheel) wheel.visible = !on;
  }

  function setHoodOpen(on) {
    hoodOpen = on;
    car.hood.position.copy(hoodHome.p);
    car.hood.quaternion.copy(hoodHome.q);
    if (!on) return;
    const { pivot, axis, deg } = hoodSpec.pose;
    const p = new THREE.Vector3(...pivot);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...axis), deg * Math.PI / 180);
    car.hood.position.sub(p).applyQuaternion(q).add(p);
    car.hood.quaternion.premultiply(q);
  }

  function reset() {
    camera.position.copy(home.pos);
    controls.target.copy(home.target);
    controls.update();
  }

  function lookAt(view) {
    if (!view) return;
    camera.position.set(...view.from);
    controls.target.set(...view.at);
    controls.update();
  }

  function clearHighlight() {
    if (!highlight) return;
    highlight.traverse(o => { if (o.isMesh && o.userData.base) o.material = o.userData.base; });
    highlight = null;
  }

  function mark(id) {
    clearHighlight();
    if (!id || !parts[id]) return;
    const group = new THREE.Group();
    for (const name of parts[id].nodes) {
      const node = car.nodes[name];
      if (!node) continue;
      node.traverse(o => {
        if (!o.isMesh) return;
        o.userData.base = o.userData.base || o.material;
        const m = o.userData.base.clone();
        if (m.emissive) { m.emissive = new THREE.Color(0xffc800); m.emissiveIntensity = 0.08; }
        o.material = m;
      });
    }
    highlight = car.root;
  }

  function pick(ev) {
    const r = canvas.getBoundingClientRect();
    pointer.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
    pointer.y = -((ev.clientY - r.top) / r.height) * 2 + 1;
    ray.setFromCamera(pointer, camera);
    const hits = ray.intersectObject(car.root, true);
    for (const h of hits) {
      let o = h.object;
      while (o && !o.userData.part) o = o.parent;
      if (!o?.userData.part) continue;
      const id = o.userData.part;
      if (bodyHidden && parts[id]?.shell) continue;
      if (!bodyHidden && parts[id] && !parts[id].shell && h.object.parent !== car.shell) {
        // Prefer the visible shell when the body is on, unless the hit is already a shell part.
      }
      return id;
    }
    return null;
  }

  let down = null;
  canvas.addEventListener('pointerdown', ev => { down = { x: ev.clientX, y: ev.clientY }; });
  canvas.addEventListener('pointermove', ev => {
    const id = pick(ev);
    canvas.classList.toggle('over', !!id);
    onHover?.(id);
  });
  canvas.addEventListener('click', ev => {
    if (down && Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > 5) return;
    const id = pick(ev);
    if (id) onPick?.(id);
  });

  function frame() {
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  resize();
  new ResizeObserver(resize).observe(canvas.parentElement);
  frame();

  return {
    car, setBodyHidden, setHoodOpen, setWheelOff, reset, lookAt, mark, clearHighlight,
    get bodyHidden() { return bodyHidden; },
    get hoodOpen() { return hoodOpen; },
  };
}
