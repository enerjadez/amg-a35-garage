const GAME_KEYS = new Set([
  "KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
  "Space", "KeyR", "KeyC", "KeyF", "KeyM", "KeyN", "KeyV", "KeyU", "KeyE", "KeyQ",
  "Backspace",
]);

export function createInput() {
  const keys = new Set();
  const touch = { throttle: 0, brake: 0, steer: 0, handbrake: 0, rev: 0 };
  let enabled = false;
  let shiftUp = false;
  let shiftDown = false;
  const steerS = { v: 0 };
  const throttleS = { v: 0 };
  const brakeS = { v: 0 };

  function typing(el) {
    if (!el) return false;
    const tag = el.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
  }

  function onKey(e, down) {
    if (!enabled) return;
    if (typing(e.target)) return;
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (down) keys.add(e.code);
    else keys.delete(e.code);
    if (down && (e.code === "KeyE")) shiftUp = true;
    if (down && (e.code === "KeyQ")) shiftDown = true;
  }

  const kd = (e) => onKey(e, true);
  const ku = (e) => onKey(e, false);
  window.addEventListener("keydown", kd);
  window.addEventListener("keyup", ku);
  window.addEventListener("blur", () => keys.clear());
  document.addEventListener("visibilitychange", () => { if (document.hidden) keys.clear(); });

  function axis(neg, pos) {
    return (keys.has(pos) ? 1 : 0) - (keys.has(neg) ? 1 : 0);
  }

  function read(dt) {
    const pad = navigator.getGamepads ? navigator.getGamepads()[0] : null;
    let throttle = 0, brake = 0, steer = 0, handbrake = 0, rev = 0;
    if (enabled) {
      throttle = (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0);
      brake = (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0);
      steer = axis("KeyA", "KeyD") + axis("ArrowLeft", "ArrowRight");
      steer = Math.max(-1, Math.min(1, steer));
      handbrake = keys.has("Space") ? 1 : 0;
      rev = keys.has("KeyR") ? 1 : 0;
      throttle = Math.max(throttle, touch.throttle);
      brake = Math.max(brake, touch.brake);
      if (Math.abs(touch.steer) > 0.02) steer = touch.steer;
      handbrake = Math.max(handbrake, touch.handbrake);
      rev = Math.max(rev, touch.rev);
      if (pad && pad.mapping === "standard") {
        throttle = Math.max(throttle, pad.buttons[7] ? pad.buttons[7].value : 0);
        brake = Math.max(brake, pad.buttons[6] ? pad.buttons[6].value : 0);
        const sx = pad.axes[0] || 0;
        if (Math.abs(sx) > 0.12) steer = sx;
        handbrake = Math.max(handbrake, pad.buttons[0] && pad.buttons[0].pressed ? 1 : 0);
        rev = Math.max(rev, pad.buttons[2] && pad.buttons[2].pressed ? 1 : 0);
        if (pad.buttons[5] && pad.buttons[5].pressed) shiftUp = true;
        if (pad.buttons[4] && pad.buttons[4].pressed) shiftDown = true;
      }
    }
    const k = 1 - Math.exp(-(dt || 0.016) / 0.08);
    steerS.v += (steer - steerS.v) * k;
    throttleS.v += (throttle - throttleS.v) * (1 - Math.exp(-(dt || 0.016) / 0.05));
    brakeS.v += (brake - brakeS.v) * (1 - Math.exp(-(dt || 0.016) / 0.05));
    const out = {
      throttle: throttleS.v,
      brake: brakeS.v,
      steer: steerS.v,
      handbrake,
      rev,
      shiftUp,
      shiftDown,
      keys,
    };
    shiftUp = false;
    shiftDown = false;
    return out;
  }

  function setTouch(partial) { Object.assign(touch, partial); }
  function setEnabled(v) { enabled = !!v; if (!enabled) keys.clear(); }
  function pressed(code) { return keys.has(code); }
  function dispose() {
    window.removeEventListener("keydown", kd);
    window.removeEventListener("keyup", ku);
  }

  return { read, setTouch, setEnabled, pressed, dispose, keys };
}
