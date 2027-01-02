const KEY = "a35-upgrades-v1";

const DEFAULTS = {
  schema: 1,
  catBack: "stock",
  valve: "auto",
  driveMode: "sport",
  muted: false,
};

const VALID_CAT = new Set(["stock", "akrapovic", "milltek", "milltek-nr", "remus", "armytrix"]);
const VALID_VALVE = new Set(["auto", "open", "closed"]);
const VALID_MODE = new Set(["comfort", "sport", "sport+"]);

function sanitize(raw) {
  const s = { ...DEFAULTS, ...(raw && typeof raw === "object" ? raw : {}) };
  if (!VALID_CAT.has(s.catBack)) s.catBack = "stock";
  if (!VALID_VALVE.has(s.valve)) s.valve = "auto";
  if (!VALID_MODE.has(s.driveMode)) s.driveMode = "sport";
  s.muted = !!s.muted;
  s.schema = 1;
  return s;
}

export function createUpgradeStore() {
  let state = { ...DEFAULTS };
  try {
    state = sanitize(JSON.parse(localStorage.getItem(KEY) || "null"));
  } catch (_) {
    state = { ...DEFAULTS };
  }
  const listeners = new Set();

  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (_) {}
  }

  function get() { return { ...state }; }

  function set(patch) {
    state = sanitize({ ...state, ...patch });
    persist();
    for (const fn of listeners) fn(get());
    return get();
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function reset() { return set({ ...DEFAULTS }); }

  return { get, set, subscribe, reset };
}
