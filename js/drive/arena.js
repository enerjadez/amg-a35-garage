import * as THREE from "three";

export const ARENA = {
  floorRadius: 18,
  laneRadius: 10.8,
  laneWidth: 4.2,
  islandRadius: 6.4,
  barrierRadius: 16.7,
};

export function createArena(scene) {
  const group = new THREE.Group();
  group.name = "DriveArena";
  group.visible = false;

  const lane = new THREE.Mesh(
    new THREE.RingGeometry(ARENA.laneRadius - ARENA.laneWidth / 2, ARENA.laneRadius + ARENA.laneWidth / 2, 96),
    new THREE.MeshStandardMaterial({ color: 0x0e1218, roughness: 0.7, metalness: 0.06, envMapIntensity: 0.12 })
  );
  lane.rotation.x = -Math.PI / 2;
  lane.position.y = 0.004;
  lane.receiveShadow = true;
  group.add(lane);

  const innerLine = new THREE.Mesh(
    new THREE.RingGeometry(ARENA.laneRadius - ARENA.laneWidth / 2, ARENA.laneRadius - ARENA.laneWidth / 2 + 0.06, 96),
    new THREE.MeshBasicMaterial({ color: 0xb5161b, transparent: true, opacity: 0.7, side: THREE.DoubleSide })
  );
  innerLine.rotation.x = -Math.PI / 2;
  innerLine.position.y = 0.006;
  group.add(innerLine);

  const outerLine = innerLine.clone();
  outerLine.geometry = new THREE.RingGeometry(ARENA.laneRadius + ARENA.laneWidth / 2 - 0.06, ARENA.laneRadius + ARENA.laneWidth / 2, 96);
  group.add(outerLine);

  const island = new THREE.Mesh(
    new THREE.CylinderGeometry(ARENA.islandRadius, ARENA.islandRadius + 0.15, 0.28, 48),
    new THREE.MeshStandardMaterial({ color: 0x12161e, roughness: 0.5, metalness: 0.12, envMapIntensity: 0.3 })
  );
  island.position.y = 0.14;
  island.castShadow = true;
  island.receiveShadow = true;
  group.add(island);

  const curb = new THREE.Mesh(
    new THREE.TorusGeometry(ARENA.islandRadius + 0.05, 0.05, 8, 64),
    new THREE.MeshStandardMaterial({ color: 0xb5161b, roughness: 0.4, metalness: 0.3 })
  );
  curb.rotation.x = Math.PI / 2;
  curb.position.y = 0.28;
  group.add(curb);

  scene.add(group);
  return group;
}

export function addArenaColliders(RAPIER, world) {
  const ground = world.createCollider(
    RAPIER.ColliderDesc.cuboid(22, 0.1, 22).setTranslation(0, -0.1, 0).setFriction(1.15)
  );

  world.createCollider(
    RAPIER.ColliderDesc.cylinder(0.16, ARENA.islandRadius).setTranslation(0, 0.16, 0).setFriction(0.6)
  );

  const n = 28;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = Math.cos(a) * ARENA.barrierRadius;
    const z = Math.sin(a) * ARENA.barrierRadius;
    const desc = RAPIER.ColliderDesc.cuboid(1.15, 0.45, 0.22)
      .setTranslation(x, 0.45, z)
      .setRotation({ w: Math.cos(a / 2), x: 0, y: Math.sin(a / 2), z: 0 })
      .setFriction(0.4);
    world.createCollider(desc);
  }
  return ground;
}
