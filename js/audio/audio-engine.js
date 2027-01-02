import { EXHAUST_PRESETS } from "./engine-dsp.js";

export function createAudioEngine() {
  let ctx = null;
  let node = null;
  let master = null;
  let unlocked = false;
  let muted = false;
  let started = false;

  async function unlock() {
    if (unlocked && ctx) {
      if (ctx.state === "suspended") await ctx.resume();
      return ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC({ latencyHint: "interactive" });
    await ctx.audioWorklet.addModule(new URL("./engine-worklet.js", import.meta.url));
    node = new AudioWorkletNode(ctx, "a35-engine", { outputChannelCount: [2] });
    master = ctx.createGain();
    master.gain.value = 0.85;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 28;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 8;
    comp.ratio.value = 3.2;
    comp.attack.value = 0.004;
    comp.release.value = 0.12;
    node.connect(hp);
    hp.connect(comp);
    comp.connect(master);
    master.connect(ctx.destination);
    if (ctx.state === "suspended") await ctx.resume();
    unlocked = true;
    started = true;
    return ctx;
  }

  function post(msg) {
    if (node) node.port.postMessage(msg);
  }

  function update(telemetry) {
    post({ type: "telemetry", telemetry });
  }

  function setExhaust(id) {
    post({ type: "preset", id });
  }

  function setValve(mode) {
    post({ type: "valve", mode });
  }

  function setDriveMode(mode) {
    post({ type: "driveMode", mode });
  }

  function setPerspective(perspective) {
    post({ type: "perspective", perspective });
  }

  function setMuted(v) {
    muted = !!v;
    post({ type: "mute", muted });
    if (master) master.gain.value = muted ? 0 : 0.85;
  }

  async function suspend() {
    if (ctx && ctx.state === "running") await ctx.suspend();
  }

  async function resume() {
    if (ctx && ctx.state === "suspended") await ctx.resume();
  }

  function dispose() {
    try { node && node.disconnect(); } catch (_) {}
    try { master && master.disconnect(); } catch (_) {}
    if (ctx) ctx.close();
    ctx = node = master = null;
    unlocked = started = false;
  }

  return {
    unlock, update, setExhaust, setValve, setDriveMode, setPerspective,
    setMuted, suspend, resume, dispose,
    get ready() { return started; },
    get muted() { return muted; },
    get context() { return ctx; },
    presets: EXHAUST_PRESETS,
  };
}
