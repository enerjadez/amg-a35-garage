import * as THREE from "three";

function ease(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }

export function createCameras(camera, controls) {
  const chasePos = new THREE.Vector3();
  const chaseLook = new THREE.Vector3();
  const fromPos = new THREE.Vector3();
  const fromQuat = new THREE.Quaternion();
  const toPos = new THREE.Vector3();
  const toQuat = new THREE.Quaternion();
  const tmp = new THREE.Object3D();
  let mode = "orbit"; // orbit | blend | chase | cockpit
  let blend = 0;
  let blendDur = 0.9;
  let cockpit = false;
  const saved = { pos: new THREE.Vector3(), target: new THREE.Vector3(), fov: 36, near: 0.1 };

  function saveOrbit() {
    saved.pos.copy(camera.position);
    saved.target.copy(controls.target);
    saved.fov = camera.fov;
    saved.near = camera.near;
  }

  function startBlend(duration) {
    fromPos.copy(camera.position);
    fromQuat.copy(camera.quaternion);
    blend = 0;
    blendDur = duration || 0.9;
    mode = "blend";
  }

  function desiredChase(carRoot, speed) {
    const back = 7.0 + Math.min(1.4, Math.abs(speed) * 0.08);
    const height = 2.55;
    const local = new THREE.Vector3(0, height, -back);
    local.applyQuaternion(carRoot.quaternion);
    chasePos.copy(carRoot.position).add(local);
    const lookLocal = new THREE.Vector3(0, 0.7, 3.2);
    lookLocal.applyQuaternion(carRoot.quaternion);
    chaseLook.copy(carRoot.position).add(lookLocal);
  }

  function desiredCockpit(carRoot) {
    const eye = new THREE.Vector3(0.36, 1.12, 0.18); // RHD, South Africa
    eye.applyQuaternion(carRoot.quaternion);
    chasePos.copy(carRoot.position).add(eye);
    const look = new THREE.Vector3(0.36, 1.05, 4.5);
    look.applyQuaternion(carRoot.quaternion);
    chaseLook.copy(carRoot.position).add(look);
  }

  function update(dt, carRoot, speed) {
    if (mode === "orbit") return;
    if (cockpit) desiredCockpit(carRoot);
    else desiredChase(carRoot, speed || 0);

    toPos.copy(chasePos);

    if (mode === "blend") {
      blend += Math.max(dt, 1 / 20) / blendDur;
      const t = ease(Math.min(1, blend));
      camera.position.lerpVectors(fromPos, toPos, t);
      camera.lookAt(chaseLook);
      camera.fov = THREE.MathUtils.lerp(saved.fov, cockpit ? 62 : 56, t);
      camera.near = THREE.MathUtils.lerp(saved.near, cockpit ? 0.04 : 0.1, t);
      camera.updateProjectionMatrix();
      if (blend >= 1) mode = cockpit ? "cockpit" : "chase";
      return;
    }

    const tau = cockpit ? 0.08 : 0.16;
    const a = 1 - Math.exp(-Math.max(dt, 1 / 60) / tau);
    camera.position.lerp(toPos, a);
    camera.lookAt(chaseLook);
    const fovTarget = (cockpit ? 62 : 56) + Math.min(4, Math.abs(speed || 0) * 0.25);
    camera.fov += (fovTarget - camera.fov) * a;
    camera.updateProjectionMatrix();
  }

  function enterDrive() {
    saveOrbit();
    controls.enabled = false;
    cockpit = false;
    camera.near = 0.1;
    startBlend(0.55);
  }

  function exitDrive(carRoot) {
    cockpit = false;
    mode = "orbit";
    controls.enabled = true;
    camera.fov = saved.fov;
    camera.near = saved.near;
    camera.updateProjectionMatrix();
    if (carRoot) {
      controls.target.set(carRoot.position.x, 0.58, carRoot.position.z);
      camera.position.set(carRoot.position.x - 3.55, 1.15, carRoot.position.z + 3.85);
    } else {
      camera.position.copy(saved.pos);
      controls.target.copy(saved.target);
    }
    controls.update();
  }

  function toggleCockpit() {
    cockpit = !cockpit;
    if (mode !== "orbit") startBlend(0.45);
    return cockpit;
  }

  return {
    update, enterDrive, exitDrive, toggleCockpit, saveOrbit,
    get mode() { return mode; },
    get cockpit() { return cockpit; },
  };
}
