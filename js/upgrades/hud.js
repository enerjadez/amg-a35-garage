export function createHud(root) {
  root.innerHTML = `
    <div class="drive-hud" id="drive-hud" hidden>
      <div class="cluster">
        <div class="tach" aria-hidden="true">
          <svg viewBox="0 0 120 120">
            <circle cx="60" cy="60" r="52" class="tach-bg"/>
            <circle cx="60" cy="60" r="52" class="tach-fg" id="tach-arc"/>
          </svg>
          <div class="tach-read"><b id="hud-rpm">750</b><span>rpm</span></div>
        </div>
        <div class="speed-block">
          <div class="gear" id="hud-gear">1</div>
          <div class="speed"><b id="hud-speed">0</b><span>km/h</span></div>
          <div class="mode-pill" id="hud-mode">Sport</div>
        </div>
      </div>
      <div class="drive-actions">
        <button type="button" id="btn-camera">Chase</button>
        <button type="button" id="btn-mode">Sport</button>
        <button type="button" id="btn-upgrades">Exhaust</button>
        <button type="button" id="btn-race">RACE START</button>
        <button type="button" id="btn-reset-car">Reset</button>
        <button type="button" id="btn-mute">Sound</button>
        <button type="button" id="btn-exit">Get out</button>
      </div>
      <p class="hint" id="drive-hint">W/S drive · A/D steer · R rev · Space brake · C camera · F exit</p>
    </div>
    <div class="touch-pad" id="touch-pad" hidden>
      <div class="steer-btns">
        <button type="button" data-touch="left">◀</button>
        <button type="button" data-touch="right">▶</button>
      </div>
      <div class="pedals">
        <button type="button" data-touch="brake">Brake</button>
        <button type="button" data-touch="rev">Rev</button>
        <button type="button" data-touch="gas">Gas</button>
      </div>
    </div>
  `;

  const hud = root.querySelector("#drive-hud");
  const touch = root.querySelector("#touch-pad");
  const arc = root.querySelector("#tach-arc");
  const circ = 2 * Math.PI * 52;
  arc.style.strokeDasharray = String(circ);

  function show(driving) {
    hud.hidden = !driving;
    const mobile = window.innerWidth < 820;
    touch.hidden = !(driving && mobile);
  }

  function update(t, extras) {
    if (!t) return;
    root.querySelector("#hud-rpm").textContent = String(Math.round(t.rpm));
    root.querySelector("#hud-speed").textContent = String(Math.max(0, Math.round(Math.abs(t.speed) * 3.6)));
    root.querySelector("#hud-gear").textContent = String(t.gear);
    const mode = t.driveMode === "sport+" ? "Sport+" : t.driveMode === "comfort" ? "Comfort" : "Sport";
    root.querySelector("#hud-mode").textContent = mode;
    root.querySelector("#btn-mode").textContent = mode;
    const u = Math.max(0, Math.min(1, t.rpm / 6500));
    arc.style.strokeDashoffset = String(circ * (1 - u * 0.75));
    if (extras && extras.cockpit) root.querySelector("#btn-camera").textContent = "Cockpit";
    else root.querySelector("#btn-camera").textContent = "Chase";
    root.querySelector("#btn-race").classList.toggle("armed", !!t.launchArmed);
  }

  return { show, update, hud, touch, root };
}

export function bindTouch(touchEl, input) {
  const state = { left: 0, right: 0, gas: 0, brake: 0, rev: 0 };
  function apply() {
    input.setTouch({
      steer: state.right - state.left,
      throttle: state.gas,
      brake: state.brake,
      rev: state.rev,
    });
  }
  function set(name, v) {
    if (name === "left") state.left = v;
    if (name === "right") state.right = v;
    if (name === "gas") state.gas = v;
    if (name === "brake") state.brake = v;
    if (name === "rev") state.rev = v;
    apply();
  }
  touchEl.querySelectorAll("[data-touch]").forEach((btn) => {
    const name = btn.dataset.touch;
    const down = (e) => { e.preventDefault(); btn.setPointerCapture(e.pointerId); set(name, 1); };
    const up = (e) => { e.preventDefault(); set(name, 0); };
    btn.addEventListener("pointerdown", down);
    btn.addEventListener("pointerup", up);
    btn.addEventListener("pointercancel", up);
    btn.addEventListener("pointerleave", up);
  });
}
