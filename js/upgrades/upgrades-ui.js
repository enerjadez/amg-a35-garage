export function createUpgradesUi(panel, catalog, store, hooks) {
  const catBacks = catalog.catBacks || [];
  panel.innerHTML = `
    <header>
      <div>
        <span class="badge">Exhaust</span>
        <h2>Aftermarket systems</h2>
      </div>
      <button type="button" id="upg-close" aria-label="Close">✕</button>
    </header>
    <p class="upg-lead">Each system retunes the same M260 synth: pipe resonances, muffler damping, valve path and overrun crackle. Stock stays the factory AMG Performance exhaust.</p>
    <div class="upg-list" id="upg-list"></div>
    <div class="upg-row">
      <span>Valve</span>
      <div class="seg" id="upg-valve">
        <button type="button" data-valve="auto">Auto</button>
        <button type="button" data-valve="open">Open</button>
        <button type="button" data-valve="closed">Closed</button>
      </div>
    </div>
    <div class="upg-row">
      <span>Drive mode</span>
      <div class="seg" id="upg-mode">
        <button type="button" data-mode="comfort">Comfort</button>
        <button type="button" data-mode="sport">Sport</button>
        <button type="button" data-mode="sport+">Sport+</button>
      </div>
    </div>
    <div class="upg-actions">
      <button type="button" id="upg-preview">Preview rev</button>
      <button type="button" id="upg-reset">Reset to stock</button>
    </div>
    <p class="upg-credits">Engine sound is layered from a CC0 VW Golf R exhaust recording by EverydaySounds, then lightly EQ’d per exhaust. See CREDITS.md.</p>
  `;

  const list = panel.querySelector("#upg-list");
  for (const item of catBacks) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "upg-card";
    btn.dataset.id = item.id;
    btn.innerHTML = `<strong>${item.maker}</strong><span>${item.name}</span><small>${item.summary}</small><em>${item.valved ? "Valved" : "Fixed open"}</em>`;
    btn.addEventListener("click", () => store.set({ catBack: item.id }));
    list.appendChild(btn);
  }

  function sync(state) {
    list.querySelectorAll(".upg-card").forEach((c) => c.classList.toggle("active", c.dataset.id === state.catBack));
    const spec = catBacks.find((c) => c.id === state.catBack);
    panel.querySelectorAll("#upg-valve button").forEach((b) => {
      b.classList.toggle("active", b.dataset.valve === state.valve);
      b.disabled = spec && !spec.valved;
    });
    panel.querySelectorAll("#upg-mode button").forEach((b) => b.classList.toggle("active", b.dataset.mode === state.driveMode));
  }

  panel.querySelector("#upg-close").addEventListener("click", () => hooks.close());
  panel.querySelector("#upg-preview").addEventListener("click", () => hooks.preview());
  panel.querySelector("#upg-reset").addEventListener("click", () => store.reset());
  panel.querySelectorAll("#upg-valve button").forEach((b) => b.addEventListener("click", () => store.set({ valve: b.dataset.valve })));
  panel.querySelectorAll("#upg-mode button").forEach((b) => b.addEventListener("click", () => store.set({ driveMode: b.dataset.mode })));
  store.subscribe(sync);
  sync(store.get());

  return {
    open() { panel.hidden = false; panel.classList.add("open"); },
    close() { panel.classList.remove("open"); panel.hidden = true; },
    toggle() { panel.hidden ? this.open() : this.close(); },
    get openState() { return !panel.hidden; },
  };
}
