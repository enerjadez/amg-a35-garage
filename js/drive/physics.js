import * as THREE from "three";
import { createDrivetrain, VEHICLE } from "./drivetrain.js";
import { addArenaColliders, ARENA } from "./arena.js";

const WHEELS = [
  { name: "Wheel_FL", x: -0.768, z: 1.3445, steer: true, drive: true },
  { name: "Wheel_FR", x: 0.768, z: 1.3445, steer: true, drive: true },
  { name: "Wheel_RL", x: -0.768, z: -1.3845, steer: false, drive: true },
  { name: "Wheel_RR", x: 0.768, z: -1.3845, steer: false, drive: true },
];

const COM = { x: 0, y: 0.50, z: -0.02 };
const REST = 0.16;
const RADIUS = 0.335;

export async function createPhysics() {
  const RAPIER = (await import("../../lib/rapier/rapier.mjs")).default;
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = 1 / 60;
  addArenaColliders(RAPIER, world);

  const spawn = { x: ARENA.laneRadius, y: 0, z: 0 };
  const chassis = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(spawn.x + COM.x, COM.y, spawn.z + COM.z)
      .setLinearDamping(0.15)
      .setAngularDamping(0.8)
      .setCcdEnabled(true)
      .setAdditionalMassProperties(
        VEHICLE.massKg,
        { x: 0, y: 0, z: 0 },
        { x: 620, y: 980, z: 540 },
        { w: 1, x: 0, y: 0, z: 0 }
      )
  );
  world.createCollider(
    RAPIER.ColliderDesc.roundCuboid(0.82, 0.38, 2.05, 0.08)
      .setTranslation(0, 0.18, 0)
      .setDensity(0)
      .setFriction(0.4),
    chassis
  );

  const vehicle = world.createVehicleController(chassis);
  vehicle.indexUpAxis = 1;
  vehicle.setIndexForwardAxis = 2;

  for (let i = 0; i < WHEELS.length; i++) {
    const w = WHEELS[i];
    vehicle.addWheel(
      { x: w.x, y: 0.335 - COM.y, z: w.z - COM.z },
      { x: 0, y: -1, z: 0 },
      { x: -1, y: 0, z: 0 },
      REST,
      RADIUS
    );
    vehicle.setWheelSuspensionStiffness(i, 58);
    vehicle.setWheelSuspensionCompression(i, 6.2);
    vehicle.setWheelSuspensionRelaxation(i, 7.4);
    vehicle.setWheelMaxSuspensionTravel(i, 0.12);
    vehicle.setWheelFrictionSlip(i, 8.5);
    vehicle.setWheelSideFrictionStiffness(i, 1.0);
    vehicle.setWheelMaxSuspensionForce(i, 28000);
  }

  const drivetrain = createDrivetrain();
  let steer = 0;
  let reverseHold = 0;
  const telemetry = {
    t: 0, rpm: 750, throttle: 0, brake: 0, load: 0, boost: 0,
    gear: 1, speed: 0, slip: 0, driveMode: "sport", limiterActive: false,
    launchArmed: false, events: [],
  };

  function speed() {
    return vehicle.currentVehicleSpeed();
  }

  function reset(toSpawn = true) {
    const x = toSpawn ? ARENA.laneRadius : 0;
    chassis.setTranslation({ x: x + COM.x, y: COM.y, z: COM.z }, true);
    chassis.setRotation({ w: 1, x: 0, y: 0, z: 0 }, true);
    chassis.setLinvel({ x: 0, y: 0, z: 0 }, true);
    chassis.setAngvel({ x: 0, y: 0, z: 0 }, true);
    drivetrain.reset();
    reverseHold = 0;
  }

  function park() {
    chassis.setLinvel({ x: 0, y: 0, z: 0 }, true);
    chassis.setAngvel({ x: 0, y: 0, z: 0 }, true);
    for (let i = 0; i < 4; i++) {
      vehicle.setWheelEngineForce(i, 0);
      vehicle.setWheelBrake(i, 40);
    }
  }

  function step(dt, input) {
    const spd = speed();
    const abs = Math.abs(spd);

    if (input.brake > 0.2 && abs < 0.45) reverseHold += dt;
    else if (input.throttle > 0.1 || abs > 0.6) reverseHold = 0;
    if (reverseHold > 0.35 && input.brake > 0.4 && abs < 0.5) drivetrain.setSelector("R");
    else if (input.throttle > 0.15 && drivetrain.state.selector === "R" && spd > -0.2) drivetrain.setSelector("D");
    else if (drivetrain.state.selector !== "R") drivetrain.setSelector("D");

    const drive = drivetrain.step(dt, input, { speed: spd });

    const maxSteer = THREE.MathUtils.degToRad(abs < 4 ? 32 : abs < 10 ? 22 : 16);
    const targetSteer = -input.steer * maxSteer;
    steer += (targetSteer - steer) * (1 - Math.exp(-dt / 0.08));

    // Ackermann
    const wb = 2.729;
    const track = 1.536;
    let left = steer, right = steer;
    if (Math.abs(steer) > 0.001) {
      const r = wb / Math.tan(steer);
      left = Math.atan(wb / (r - track / 2));
      right = Math.atan(wb / (r + track / 2));
    }

    const rearBias = drive.driveMode === "comfort" ? 0.28 : drive.driveMode === "sport" ? 0.38 : 0.48;
    const force = drive.wheelForce;
    const idleHold = abs < 0.35 && input.throttle < 0.05 && input.brake < 0.05 && !input.rev ? 10 : 0;
    const brake = input.brake * 28 + input.handbrake * 40 + idleHold + (abs > 11.2 ? 18 : 0);

    for (let i = 0; i < 4; i++) {
      const w = WHEELS[i];
      const share = w.z > 0 ? (1 - rearBias) / 2 : rearBias / 2;
      vehicle.setWheelEngineForce(i, w.drive ? force * share * 2 : 0);
      vehicle.setWheelBrake(i, brake);
      vehicle.setWheelSteering(i, w.steer ? (i === 0 ? left : right) : 0);
    }

    vehicle.updateVehicle(dt, RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC);
    world.step();

    telemetry.t += dt;
    telemetry.rpm = drive.rpm;
    telemetry.throttle = drive.throttle;
    telemetry.brake = drive.brake;
    telemetry.load = drive.load;
    telemetry.boost = drive.boost;
    telemetry.gear = drive.gear;
    telemetry.speed = speed();
    telemetry.driveMode = drive.driveMode;
    telemetry.limiterActive = drive.limiterActive;
    telemetry.launchArmed = drive.launchArmed;
    telemetry.events = drive.events;
    telemetry.selector = drive.selector;
    return telemetry;
  }

  function syncVisuals(carRoot, wheelMeshes) {
    const t = chassis.translation();
    const r = chassis.rotation();
    carRoot.position.set(t.x - COM.x, t.y - COM.y, t.z - COM.z);
    carRoot.quaternion.set(r.x, r.y, r.z, r.w);

    for (let i = 0; i < 4; i++) {
      const mesh = wheelMeshes[i];
      if (!mesh) continue;
      const conn = vehicle.wheelChassisConnectionPointCs(i);
      const susp = vehicle.wheelSuspensionLength(i) || REST;
      const steering = vehicle.wheelSteering(i) || 0;
      const rot = vehicle.wheelRotation(i) || 0;
      mesh.position.set(WHEELS[i].x, Math.max(0.335, conn.y + COM.y - susp), WHEELS[i].z);
      const qSteer = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), steering);
      const qRoll = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(-1, 0, 0), rot);
      mesh.quaternion.copy(qSteer).multiply(qRoll);
    }
  }

  function dispose() {
    world.free();
  }

  return {
    RAPIER, world, chassis, vehicle, drivetrain, telemetry,
    step, reset, park, syncVisuals, dispose, speed,
    get spawn() { return { x: ARENA.laneRadius, y: 0, z: 0 }; },
  };
}
