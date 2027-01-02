import * as THREE from "three";
import { createInput } from "./input.js";
import { createCameras } from "./cameras.js";
import { createArena } from "./arena.js";
import { createPhysics } from "./physics.js";
import { createAudioEngine } from "../audio/audio-engine.js";
import { createUpgradeStore } from "../upgrades/upgrade-store.js";
import { createHud, bindTouch } from "../upgrades/hud.js";
import { createUpgradesUi } from "../upgrades/upgrades-ui.js";

export async function attachDriveSession(ctx) {
  const {
    scene, camera, controls, renderer, carRoot, wheelMeshes, shadow, paintKeep,
  } = ctx;

  const arena = createArena(scene);
  const input = createInput();
  const cams = createCameras(camera, controls);
  const audio = createAudioEngine();
  const store = createUpgradeStore();
  const hudRoot = document.getElementById("drive-root");
  const hud = createHud(hudRoot);
  bindTouch(hud.touch, input);

  const catalog = await fetch("./data/exhausts.json").then((r) => r.json()).catch(() => ({ catBacks: [] }));
  const panel = document.getElementById("upg-panel");
  const ui = createUpgradesUi(panel, catalog, store, {
    close: () => ui.close(),
    preview: () => previewRev(),
  });

  let physics = null;
  let state = "orbit";
  let acc = 0;
  let last = performance.now();
  let previewUntil = 0;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let down = null;

  const enterBtn = document.getElementById("btn-enter");
  const statusEl = document.getElementById("status");

  function applyUpgrades(s) {
    audio.setExhaust(s.catBack);
    audio.setValve(s.valve);
    audio.setDriveMode(s.driveMode);
    audio.setMuted(s.muted);
    if (physics) physics.drivetrain.state.driveMode = s.driveMode;
  }
  store.subscribe(applyUpgrades);
  applyUpgrades(store.get());

  async function ensurePhysics() {
    if (physics) return physics;
    statusEl.textContent = "Loading drive…";
    physics = await createPhysics();
    physics.reset(true);
    statusEl.textContent = "Ready · v5";
    return physics;
  }

  async function enter() {
    if (state !== "orbit") return;
    state = "entering";
    try {
      await audio.unlock();
      audio.playColdStart();
    } catch (err) {
      console.warn("Audio unavailable", err);
    }
    try {
      await ensurePhysics();
    } catch (err) {
      console.error(err);
      statusEl.textContent = "Drive failed to load";
      state = "orbit";
      return;
    }
    physics.reset(true);
    arena.visible = true;
    document.body.classList.add("driving");
    input.setEnabled(true);
    cams.enterDrive();
    audio.setPerspective("chase");
    hud.show(true);
    state = "driving";
    window.__A35_DRIVE_STATE__ = state;
  }

  function exit() {
    if (state !== "driving") return;
    const spd = physics ? Math.abs(physics.speed()) : 0;
    if (spd > 0.8) {
      statusEl.textContent = "Stop to get out";
      return;
    }
    state = "exiting";
    input.setEnabled(false);
    hud.show(false);
    ui.close();
    if (physics) physics.park();
    cams.exitDrive(carRoot);
    audio.setPerspective("orbit");
    document.body.classList.remove("driving");
    state = "orbit";
    window.__A35_DRIVE_STATE__ = state;
    if (paintKeep) paintKeep();
  }

  async function previewRev() {
    try { await audio.unlock(); } catch (_) {}
    previewUntil = performance.now() + 2800;
  }

  enterBtn.addEventListener("click", () => enter());
  hud.root.querySelector("#btn-exit").addEventListener("click", () => exit());
  hud.root.querySelector("#btn-camera").addEventListener("click", () => {
    const c = cams.toggleCockpit();
    audio.setPerspective(c ? "cockpit" : "chase");
  });
  hud.root.querySelector("#btn-mode").addEventListener("click", () => {
    const order = ["comfort", "sport", "sport+"];
    const cur = store.get().driveMode;
    store.set({ driveMode: order[(order.indexOf(cur) + 1) % 3] });
  });
  hud.root.querySelector("#btn-upgrades").addEventListener("click", () => ui.toggle());
  hud.root.querySelector("#btn-reset-car").addEventListener("click", () => physics && physics.reset(true));
  hud.root.querySelector("#btn-mute").addEventListener("click", () => store.set({ muted: !store.get().muted }));
  hud.root.querySelector("#btn-race").addEventListener("pointerdown", () => input.setTouch({ brake: 1, throttle: 1 }));
  hud.root.querySelector("#btn-race").addEventListener("pointerup", () => input.setTouch({ brake: 0, throttle: 0 }));

  renderer.domElement.addEventListener("pointerdown", (e) => {
    down = { x: e.clientX, y: e.clientY };
  });
  renderer.domElement.addEventListener("pointerup", (e) => {
    if (!down || state !== "orbit") return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    down = null;
    if (dx * dx + dy * dy > 25) return;
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObject(carRoot, true);
    if (hits.length) enter();
  });

  window.addEventListener("keydown", (e) => {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
    if (state === "driving") {
      if (e.code === "KeyF" || e.code === "Escape") exit();
      if (e.code === "KeyC") {
        const c = cams.toggleCockpit();
        audio.setPerspective(c ? "cockpit" : "chase");
      }
      if (e.code === "KeyM") hud.root.querySelector("#btn-mode").click();
      if (e.code === "KeyU") ui.toggle();
      if (e.code === "KeyN") store.set({ muted: !store.get().muted });
      if (e.code === "Backspace") physics && physics.reset(true);
      if (e.code === "KeyV") {
        const order = ["auto", "open", "closed"];
        const cur = store.get().valve;
        store.set({ valve: order[(order.indexOf(cur) + 1) % 3] });
      }
    } else if (e.code === "Enter" && document.activeElement === enterBtn) {
      enter();
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) audio.suspend();
    else if (state === "driving") audio.resume();
  });

  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (state === "driving" && physics) {
      acc += dt;
      let steps = 0;
      const inputState = input.read(1 / 60);
      inputState.driveMode = store.get().driveMode;
      if (now < previewUntil) {
        inputState.rev = 1;
        inputState.throttle = 0.95;
        inputState.brake = 1;
      }
      while (acc >= 1 / 60 && steps < 8) {
        physics.step(1 / 60, inputState);
        acc -= 1 / 60;
        steps++;
      }
      physics.syncVisuals(carRoot, wheelMeshes);
      if (shadow) {
        shadow.position.x = carRoot.position.x;
        shadow.position.z = carRoot.position.z;
        shadow.rotation.y = Math.atan2(
          2 * (carRoot.quaternion.w * carRoot.quaternion.y + carRoot.quaternion.x * carRoot.quaternion.z),
          1 - 2 * (carRoot.quaternion.y ** 2 + carRoot.quaternion.z ** 2)
        );
      }
      cams.update(dt, carRoot, physics.speed());
      hud.update(physics.telemetry, { cockpit: cams.cockpit });
      audio.update(physics.telemetry);
      controls.target.copy(carRoot.position);
    } else if (state === "orbit") {
      cams.update(dt, carRoot, 0);
    }
  }

  window.__A35__ = {
    enter, exit, previewRev,
    get state() { return state; },
    get telemetry() { return physics ? physics.telemetry : null; },
    setExhaust: (id) => store.set({ catBack: id }),
    setDriveMode: (m) => store.set({ driveMode: m }),
    setValve: (v) => store.set({ valve: v }),
    reset: () => physics && physics.reset(true),
    store, audio,
    debugPose() {
      return {
        car: carRoot.position.toArray(),
        quat: carRoot.quaternion.toArray(),
        cam: camera.position.toArray(),
        camMode: cams.mode,
        wheels: wheelMeshes.map((w) => w.position.toArray()),
      };
    },
  };
  window.__A35_DRIVE_STATE__ = state;

  return { frame, enter, exit, get state() { return state; } };
}
