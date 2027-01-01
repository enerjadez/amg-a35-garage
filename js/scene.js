import * as THREE from 'three';
export { THREE };

// Workshop light: overhead key, cooler fill, dark floor bounce.
export function setup(renderer) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.38;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a1c1e);

  const hemi = new THREE.HemisphereLight(0xf2f5f8, 0x4a4038, 1.2);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xfff6ea, 1.35);
  key.position.set(-3.2, 8.5, 4.2);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 5, bottom: -5, near: 1, far: 22 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.03;
  scene.add(key, key.target);

  const fill = new THREE.DirectionalLight(0xd5e2f2, 0.85);
  fill.position.set(4.5, 3.2, -2.4);
  scene.add(fill);

  const rim = new THREE.DirectionalLight(0xffffff, 0.28);
  rim.position.set(0.4, 2.2, -6);
  scene.add(rim);

  return scene;
}
