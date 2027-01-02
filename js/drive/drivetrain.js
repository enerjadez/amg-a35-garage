/** Pure M260 + 7G-DCT drivetrain. No DOM. Usable from Node tests. */

export const VEHICLE = {
  massKg: 1550,
  wheelRadiusM: 0.323,
  idleRpm: 750,
  redlineRpm: 6500,
  limiterRpm: 6550,
  peakPowerW: 225000,
  peakTorqueNm: 400,
  finalDrive: 4.13,
  efficiency: 0.88,
  inertia: 0.19,
  gears: { R: 3.375, 1: 3.857, 2: 2.429, 3: 1.536, 4: 1.049, 5: 0.776, 6: 0.604, 7: 0.48 },
  torqueCurve: [
    [750, 120], [1500, 240], [2000, 310], [2500, 365], [3000, 400],
    [4000, 400], [4500, 400], [5000, 392], [5800, 370], [6100, 352], [6500, 330],
  ],
};

const MODE = {
  comfort: { up: [0, 2400, 2300, 2200, 2100, 2050, 2000, 1950], downHyst: 900, hold: 0.55, crackle: 0.08, launchRpm: 0 },
  sport: { up: [0, 4200, 4300, 4400, 4500, 4550, 4600, 4650], downHyst: 1000, hold: 0.48, crackle: 0.5, launchRpm: 2800 },
  "sport+": { up: [0, 6200, 6250, 6300, 6320, 6340, 6360, 6380], downHyst: 1100, hold: 0.42, crackle: 1, launchRpm: 3300 },
};

function lerp(a, b, t) { return a + (b - a) * t; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function smoothstep(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }

export function torqueAt(rpm) {
  const c = VEHICLE.torqueCurve;
  const r = clamp(rpm, c[0][0], c[c.length - 1][0]);
  let tq = c[c.length - 1][1];
  for (let i = 0; i < c.length - 1; i++) {
    if (r >= c[i][0] && r <= c[i + 1][0]) {
      const u = (r - c[i][0]) / (c[i + 1][0] - c[i][0]);
      tq = lerp(c[i][1], c[i + 1][1], smoothstep(u));
      break;
    }
  }
  const omega = (Math.max(r, 1) * Math.PI) / 30;
  const maxT = VEHICLE.peakPowerW / omega;
  return Math.min(tq, maxT, VEHICLE.peakTorqueNm);
}

export function wheelRpmFromSpeed(speedMps, gear) {
  const g = gear === "R" ? VEHICLE.gears.R : VEHICLE.gears[gear] || VEHICLE.gears[1];
  const wheelRevPerSec = Math.abs(speedMps) / (2 * Math.PI * VEHICLE.wheelRadiusM);
  return wheelRevPerSec * g * VEHICLE.finalDrive * 60;
}

export function createDrivetrain() {
  const state = {
    rpm: VEHICLE.idleRpm,
    gear: 1,
    selector: "D",
    throttle: 0,
    brake: 0,
    boost: 0,
    load: 0,
    driveMode: "sport",
    limiterActive: false,
    launchArmed: false,
    shiftTimer: 0,
    shiftCut: 0,
    timeSinceShift: 1,
    clutch: 1,
    events: [],
  };

  function emit(type, extra) {
    state.events.push({ type, t: extra && extra.t, ...extra });
  }

  function coupledRpm(speed) {
    if (state.selector === "N" || state.selector === "P") return null;
    const gear = state.selector === "R" ? "R" : state.gear;
    return Math.max(VEHICLE.idleRpm, wheelRpmFromSpeed(speed, gear));
  }

  function maybeShift(speed, dt) {
    if (state.selector !== "D") return;
    const mode = MODE[state.driveMode] || MODE.sport;
    state.timeSinceShift += dt;
    if (state.shiftTimer > 0 || state.timeSinceShift < mode.hold) return;
    const absSpeed = Math.abs(speed);
    if (state.throttle > 0.12 && state.gear < 7 && state.rpm > mode.up[state.gear] && absSpeed > 1.2) {
      state.gear += 1;
      state.shiftTimer = 0.12;
      state.shiftCut = 0.12;
      state.timeSinceShift = 0;
      emit("shift", { gear: state.gear });
      return;
    }
    if (state.gear > 1) {
      const ratio = (VEHICLE.gears[state.gear] || 1) / (VEHICLE.gears[state.gear - 1] || 1);
      const downAt = Math.min(mode.up[state.gear - 1] - 700, mode.up[state.gear - 1] * ratio - 280);
      const coastDown = state.throttle < 0.08 && state.rpm < 1500;
      if ((state.rpm < downAt && absSpeed > 0.8) || coastDown) {
        state.gear -= 1;
        state.shiftTimer = 0.14;
        state.shiftCut = 0.08;
        state.timeSinceShift = 0;
        emit("downshift", { gear: state.gear });
      }
    }
  }

  function step(dt, input, telemetryIn) {
    state.events = [];
    const speed = telemetryIn.speed || 0;
    const absSpeed = Math.abs(speed);
    let throttle = clamp(input.throttle || 0, 0, 1);
    const brake = clamp(input.brake || 0, 0, 1);
    const rev = !!input.rev;
    state.brake = brake;
    state.driveMode = input.driveMode || state.driveMode;

    if (input.shiftUp && state.selector === "D" && state.gear < 7) {
      const next = coupledRpm(speed);
      if (!next || wheelRpmFromSpeed(speed, state.gear + 1) > 1400) {
        state.gear += 1;
        state.shiftTimer = 0.12;
        emit("shift", { gear: state.gear });
      }
    }
    if (input.shiftDown && state.selector === "D" && state.gear > 1) {
      if (wheelRpmFromSpeed(speed, state.gear - 1) < VEHICLE.redlineRpm - 150) {
        state.gear -= 1;
        state.shiftTimer = 0.14;
        emit("downshift", { gear: state.gear });
      }
    }

    if (absSpeed < 0.35 && brake > 0.6 && throttle > 0.85 && (state.driveMode === "sport+" || state.driveMode === "sport")) {
      if (!state.launchArmed) emit("launch");
      state.launchArmed = true;
    }
    if (state.launchArmed && brake < 0.2) state.launchArmed = false;

    const inNeutral = rev || state.selector === "N" || state.selector === "P" || (absSpeed < 0.4 && brake > 0.4 && throttle > 0.2); 
    if (rev) state.launchArmed = false;
    if (rev) throttle = Math.max(throttle, 0.92);

    const prevThrottle = state.throttle;
    state.throttle += (throttle - state.throttle) * (1 - Math.exp(-dt / 0.04));

    const boostTarget = clamp((state.throttle * 0.35 + state.throttle * Math.min(1, state.rpm / 2800) * 0.75) * (state.limiterActive ? 0.2 : 1), 0, 1);
    const tau = boostTarget > state.boost ? 0.32 : 0.14;
    state.boost += (boostTarget - state.boost) * (1 - Math.exp(-dt / tau));

    if (state.shiftTimer > 0) state.shiftTimer = Math.max(0, state.shiftTimer - dt);
    if (state.shiftCut > 0) state.shiftCut = Math.max(0, state.shiftCut - dt);

    maybeShift(speed, dt);

    const coupled = coupledRpm(speed);
    const slipping = inNeutral || coupled == null || absSpeed < 1.1 || state.launchArmed || state.shiftCut > 0;
    state.clutch = slipping ? 0.15 : 1;

    let targetRpm = VEHICLE.idleRpm;
    const wotTq = torqueAt(state.rpm) * (0.18 + 0.82 * state.boost) * state.throttle;
    const friction = 18 + state.rpm * 0.012;
    const engineBrake = state.throttle < 0.05 ? 22 + state.rpm * 0.01 : 0;

    if (slipping) {
      if (state.launchArmed) {
        const hold = (MODE[state.driveMode] || MODE.sport).launchRpm || 3000;
        targetRpm = hold;
        const err = hold - state.rpm;
        state.rpm += err * (1 - Math.exp(-dt / 0.08));
      } else if (state.throttle < 0.04 && !rev) {
        const idleErr = VEHICLE.idleRpm - state.rpm;
        state.rpm += idleErr * (1 - Math.exp(-dt / 0.12));
        state.rpm = clamp(state.rpm, 700, VEHICLE.limiterRpm);
      } else {
        const net = wotTq - friction - engineBrake * (1 - state.throttle);
        const alpha = net / VEHICLE.inertia;
        state.rpm = clamp(state.rpm + (alpha * dt * 30) / Math.PI, 680, VEHICLE.limiterRpm + 40);
      }
    } else {
      const match = coupled;
      const blip = state.events.some((e) => e.type === "downshift") ? 400 : 0;
      targetRpm = match + blip;
      state.rpm += (targetRpm - state.rpm) * (1 - Math.exp(-dt / 0.05));
    }

    if (state.rpm >= VEHICLE.limiterRpm) {
      state.limiterActive = true;
      state.rpm = VEHICLE.limiterRpm - 80 - Math.random() * 40;
      emit("limiter");
    } else if (state.rpm < VEHICLE.limiterRpm - 180) {
      state.limiterActive = false;
    }

    if (prevThrottle > 0.45 && throttle < 0.12 && state.rpm > 2800) emit("liftoff");

    const cut = state.shiftCut > 0 || state.limiterActive ? 0.08 : 1;
    const driveTorque = slipping && !state.launchArmed && absSpeed < 0.5 && brake > 0.3
      ? 0
      : wotTq * cut * (state.launchArmed && brake > 0.3 ? 0 : 1);
    state.load = clamp(driveTorque / VEHICLE.peakTorqueNm, 0, 1.05);

    const gearRatio = state.selector === "R" ? VEHICLE.gears.R : VEHICLE.gears[state.gear] || 1;
    const wheelForce = (driveTorque * gearRatio * VEHICLE.finalDrive * VEHICLE.efficiency) / VEHICLE.wheelRadiusM;
    const signedForce = state.selector === "R" ? -wheelForce : wheelForce;

    let gearLabel = state.selector === "D" ? state.gear : state.selector;
    if (state.launchArmed) gearLabel = state.gear;

    return {
      rpm: state.rpm,
      throttle: state.throttle,
      brake,
      load: state.load,
      boost: state.boost,
      gear: gearLabel,
      gearIndex: state.gear,
      selector: state.selector,
      driveMode: state.driveMode,
      limiterActive: state.limiterActive,
      launchArmed: state.launchArmed,
      wheelForce: signedForce,
      engineBrake: engineBrake,
      events: state.events.slice(),
      crackleScale: (MODE[state.driveMode] || MODE.sport).crackle,
    };
  }

  function setSelector(sel) {
    if (sel === "P" || sel === "N" || sel === "D" || sel === "R") state.selector = sel;
  }

  function reset() {
    state.rpm = VEHICLE.idleRpm;
    state.gear = 1;
    state.selector = "D";
    state.boost = 0;
    state.limiterActive = false;
    state.launchArmed = false;
    state.shiftTimer = 0;
    state.events = [];
  }

  return { state, step, setSelector, reset, torqueAt };
}
