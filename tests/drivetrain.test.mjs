import { createDrivetrain, torqueAt, VEHICLE } from "../js/drive/drivetrain.js";

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

let maxT = 0, maxP = 0;
for (let rpm = 750; rpm <= 6500; rpm += 50) {
  const t = torqueAt(rpm);
  const p = t * rpm * Math.PI / 30;
  maxT = Math.max(maxT, t);
  maxP = Math.max(maxP, p);
  assert(t <= 400.01, `torque ${t} at ${rpm}`);
  assert(p <= 225000 * 1.01, `power ${p} at ${rpm}`);
}
assert(Math.abs(torqueAt(3000) - 400) < 1, "400 Nm at 3000");
assert(Math.abs(torqueAt(4000) - 400) < 1, "400 Nm at 4000");

const d = createDrivetrain();
for (let i = 0; i < 180; i++) d.step(1 / 60, { throttle: 0, brake: 0, rev: false, driveMode: "sport" }, { speed: 0 });
assert(Math.abs(d.state.rpm - 750) < 50, `idle ${d.state.rpm}`);

d.reset();
let peak = 0;
for (let i = 0; i < 240; i++) {
  const out = d.step(1 / 60, { throttle: 1, brake: 0, rev: true, driveMode: "sport+" }, { speed: 0 });
  peak = Math.max(peak, out.rpm);
}
assert(peak > 5000, `rev peak ${peak}`);
assert(peak < 6700, `limiter ${peak}`);

d.reset();
d.setSelector("D");
let gear = 1;
let last = 1;
for (let i = 0; i < 600; i++) {
  const speed = Math.min(10, i * 0.02);
  const out = d.step(1 / 60, { throttle: 0.8, brake: 0, rev: false, driveMode: "sport" }, { speed });
  if (typeof out.gear === "number") {
    assert(out.gear >= last, `shift hunt ${last} -> ${out.gear}`);
    last = out.gear;
    gear = out.gear;
  }
}

d.reset();
d.state.driveMode = "sport+";
const launch = d.step(1 / 60, { throttle: 1, brake: 1, rev: false, driveMode: "sport+" }, { speed: 0 });
assert(launch.launchArmed, "launch armed");

console.log("drivetrain ok", { maxT, maxP: Math.round(maxP), peak, gear });
