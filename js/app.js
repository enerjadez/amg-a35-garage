import { car, parts, procedures, jobs, menu, safety, toolbox, circuits } from './car.js';
import { createViewer } from './viewer.js';

const $ = id => document.getElementById(id);
const el = (tag, props, ...kids) => {
  const { on, ...rest } = props || {};
  const e = Object.assign(document.createElement(tag), rest);
  if (on) e.addEventListener('click', on);
  e.append(...kids.filter(k => k != null && k !== false));
  return e;
};

const specRow = ([label, value, check]) => el('li', {}, el('span', {}, label, check ? el('small', {}, 'Check on car') : null), el('b', {}, value, check ? el('span', { className: 'check', textContent: 'check' }) : null));

let view, section = 'jobs', jobId = null, stepAt = 0, picked = null;

function stepsOf(id) {
  return jobs[id].procedures.flatMap(pid => procedures[pid].steps.map(s => ({ ...s, proc: pid, procName: procedures[pid].name, safety: procedures[pid].safety || [] })));
}

function toolsOf(id) {
  const ids = [...new Set(stepsOf(id).flatMap(s => s.tools || []).map(t => t.replace(/\?$/, '')))];
  return ids.map(t => toolbox[t]?.name || t);
}

function closeDetail() {
  $('detail').hidden = true;
  view?.clearHighlight();
  picked = null;
}

function setHood(open) {
  view?.setHoodOpen(open);
  $('hood').setAttribute('aria-pressed', String(open));
  $('hood').textContent = open ? 'Close hood' : 'Open hood';
}

function showHome() {
  jobId = null; stepAt = 0;
  closeDetail();
  setHood(false);
  document.body.dataset.mode = 'home';
  $('up').hidden = true;
  $('title').textContent = car.name;
  $('stage').textContent = `${car.body} · approximate model`;
  $('count').textContent = '';
  view?.clearHighlight();
  view?.setWheelOff(false);
  view?.lookAt({ from: [4.8, 1.95, 5.0], at: [0, 0.68, 0] });
  if (section === 'jobs') renderJobs();
  else if (section === 'car') renderCar();
  else renderWiring();
}

function renderJobs(filter = '') {
  const q = filter.trim().toLowerCase();
  const sheet = $('sheet'); sheet.replaceChildren();
  sheet.append(el('p', { className: 'note', textContent: 'Pick a job and follow it on the 3D car. Values marked check are not confirmed on a real car.' }));
  for (const [group, ids] of menu) {
    const list = ids.filter(id => !q || jobs[id].name.toLowerCase().includes(q));
    if (!list.length) continue;
    sheet.append(el('div', { className: 'block' }, el('h2', { textContent: group }), el('ul', { className: 'rows' }, ...list.map(id => el('li', {}, el('button', { className: 'row', on: () => openJob(id) }, el('span', { textContent: jobs[id].name }), el('small', { textContent: `${stepsOf(id).length} steps` })))))));
  }
}

function renderCar(filter = '') {
  const q = filter.trim().toLowerCase();
  const sheet = $('sheet'); sheet.replaceChildren();
  const size = car.size;
  sheet.append(el('div', { className: 'block' }, el('h2', { textContent: 'This car' }), el('ul', { className: 'lines' },
    specRow(['Body', 'W177 hatchback, first A35 release']),
    specRow(['Engine', 'M260 2.0 L turbo, 225 kW']),
    specRow(['Paint', 'designo Patagonia Red metallic, 993', 'check']),
    specRow(['Length', `${Math.round(size.length * 10)} mm`]),
    specRow(['Width', `${Math.round(size.width * 10)} mm`]),
    specRow(['Height', `${Math.round(size.height * 10)} mm`]),
    specRow(['Wheelbase', `${Math.round(size.wheelbase * 10)} mm`]),
  )));
  const ids = Object.keys(parts).filter(id => !q || parts[id].name.toLowerCase().includes(q));
  sheet.append(el('div', { className: 'block' }, el('h2', { textContent: 'Parts' }), el('ul', { className: 'rows' }, ...ids.map(id => el('li', {}, el('button', { className: 'row', on: () => showPart(id) }, el('span', { textContent: parts[id].name })))))));
}

function renderWiring() {
  const sheet = $('sheet'); sheet.replaceChildren();
  const n = Object.keys(circuits).length;
  sheet.append(el('p', { className: 'note', textContent: n ? '' : 'Wiring is not drawn yet. Circuits will go in data/circuits.js, the same way garage stores them.' }));
}

function openJob(id) {
  jobId = id; stepAt = 0;
  view.setWheelOff(false);
  document.body.dataset.mode = 'job';
  $('up').hidden = false; $('upText').textContent = 'Jobs';
  $('title').textContent = jobs[id].name;
  $('stage').textContent = car.name;
  $('count').textContent = `${stepsOf(id).length} steps`;
  const job = jobs[id], sheet = $('sheet'); sheet.replaceChildren();
  const notes = [...new Set(job.procedures.flatMap(p => procedures[p].safety || []))].map(k => safety[k]).filter(Boolean);
  if (notes.length) sheet.append(el('div', { className: 'block' }, el('h2', { textContent: 'Safety' }), el('ul', { className: 'bullets' }, ...notes.map(t => el('li', { textContent: t })))));
  const tools = toolsOf(id);
  if (tools.length) sheet.append(el('div', { className: 'block' }, el('h2', { textContent: 'Tools' }), el('ul', { className: 'bullets' }, ...tools.map(t => el('li', { textContent: t })))));
  const supplies = [...new Set(job.procedures.flatMap(p => procedures[p].supplies || []))];
  if (supplies.length) sheet.append(el('div', { className: 'block' }, el('h2', { textContent: 'Supplies' }), el('ul', { className: 'bullets' }, ...supplies.map(t => el('li', { textContent: t })))));
  sheet.append(el('div', { className: 'block' }, el('h2', { textContent: 'Steps' }), el('ul', { className: 'rows' }, ...job.procedures.map(pid => el('li', {}, el('button', { className: 'row', on: () => startGuide(id, stepsOf(id).findIndex(s => s.proc === pid)) }, el('span', { textContent: procedures[pid].name }), el('small', { textContent: `${procedures[pid].steps.length}` })))))));
  const nav = el('nav', { className: 'one' }, el('button', { className: 'go', textContent: 'Start', on: () => startGuide(id, 0) }));
  sheet.append(nav);
  if (job.part) { view.mark(job.part); view.lookAt(job.view || procedures[job.procedures[0]].steps.find(s => s.view)?.view); }
  setHood(id === 'oilChange');
}

function startGuide(id, at) {
  jobId = id; stepAt = Math.max(0, at | 0);
  document.body.dataset.mode = 'guide';
  drawStep();
}

function drawStep() {
  const all = stepsOf(jobId), s = all[stepAt];
  $('up').hidden = false; $('upText').textContent = jobs[jobId].name;
  $('title').textContent = s.procName;
  $('stage').textContent = `Step ${stepAt + 1} of ${all.length}`;
  $('count').textContent = '';
  const sheet = $('sheet'); sheet.replaceChildren();
  const now = el('div', { id: 'now' });
  now.append(el('p', { id: 'do', textContent: s.do }));
  if (s.specs?.length) now.append(el('ul', { className: 'lines' }, ...s.specs.map(specRow)));
  if (s.tools) now.append(el('ul', { className: 'lines' }, el('li', {}, el('span', {}, 'Tools'), el('b', { textContent: s.tools.length ? s.tools.map(t => (toolbox[t.replace(/\?$/, '')]?.name || t) + (t.endsWith('?') ? ' ?' : '')).join(', ') : 'By hand' }))));
  if (s.stuck?.length) now.append(el('ul', { id: 'help' }, ...s.stuck.map(t => el('li', { textContent: t }))));
  const outline = el('div', { id: 'outline' }, ...all.map((st, i) => el('button', { on: () => { stepAt = i; drawStep(); }, 'aria-current': i === stepAt ? 'step' : null }, el('span', { textContent: st.do }), el('b', { textContent: String(i + 1) }))));
  now.append(outline);
  const nav = el('nav', {},
    el('button', { textContent: '‹', disabled: stepAt === 0, on: () => { stepAt--; drawStep(); } }),
    el('button', { textContent: 'Jobs', on: showHome }),
    el('button', { className: 'go', textContent: stepAt === all.length - 1 ? 'Done' : 'Next', on: () => { if (stepAt === all.length - 1) showHome(); else { stepAt++; drawStep(); } } }),
  );
  sheet.append(now, nav);
  if (s.part) view.mark(s.part); else view.clearHighlight();
  if (s.view) view.lookAt(s.view);
  view.setWheelOff(jobId === 'wheelChange' && /wheel is off|take the wheel off/.test(s.do));
  if (s.part === 'hood' || jobId === 'oilChange') {
    setHood(s.do !== 'Close the hood.');
  }
}

function showPart(id) {
  picked = id;
  const p = parts[id];
  view.mark(id);
  if (p.shell && view.bodyHidden) { view.setBodyHidden(false); $('body').textContent = 'Hide body'; $('body').setAttribute('aria-pressed', 'false'); }
  const box = $('detail'); box.hidden = false;
  box.replaceChildren(
    el('div', { id: 'part' }, el('h2', { textContent: p.name }), el('button', { id: 'shut', textContent: 'Close', on: closeDetail })),
    el('p', { id: 'does', textContent: p.does || '' }),
    p.specs?.length ? el('ul', { className: 'lines' }, ...p.specs.map(specRow)) : null,
    el('p', { className: 'note', textContent: 'The 3D shape is an approximation from published sizes and photographs.' }),
  );
}

function bind() {
  $('brand').onclick = showHome;
  $('up').onclick = () => { if (document.body.dataset.mode === 'guide') openJob(jobId); else showHome(); };
  for (const b of $('sections').querySelectorAll('button')) b.onclick = () => {
    section = b.dataset.section;
    for (const x of $('sections').querySelectorAll('button')) x.toggleAttribute('aria-current', x === b);
    showHome();
  };
  $('sections').querySelector('[data-section=jobs]').setAttribute('aria-current', '');
  $('search').oninput = () => { if (section === 'jobs') renderJobs($('search').value); else if (section === 'car') renderCar($('search').value); };
  $('body').onclick = () => {
    const on = !view.bodyHidden;
    view.setBodyHidden(on);
    $('body').textContent = on ? 'Show body' : 'Hide body';
    $('body').setAttribute('aria-pressed', String(on));
  };
  $('hood').onclick = () => {
    setHood(!view.hoodOpen);
  };
  $('reset').onclick = () => view.reset();
  $('keys').onclick = () => {
    const open = $('keyList').hidden;
    $('keyList').hidden = !open;
    $('keys').setAttribute('aria-expanded', String(open));
  };
  $('keyList').replaceChildren(...[
    ['Drag', 'Turn the car'], ['Scroll', 'Zoom'], ['Click', 'Part details'], ['B', 'Hide or show the body'], ['O', 'Open or close the hood'], ['R', 'Reset the view'], ['/', 'Find a job or part'],
  ].map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: v }))));
  addEventListener('keydown', e => {
    if (e.target.matches('input,textarea')) return;
    if (e.key === '/') { e.preventDefault(); $('search').focus(); }
    if (e.key === 'b' || e.key === 'B') $('body').click();
    if (e.key === 'o' || e.key === 'O') $('hood').click();
    if (e.key === 'r' || e.key === 'R') $('reset').click();
  });
}

async function main() {
  bind();
  try {
    view = createViewer($('gl'), { onPick: showPart });
    $('view').classList.add('ready');
    $('load').hidden = true;
    showHome();
  } catch (err) {
    console.error(err);
    $('load').textContent = 'The car didn’t load. Reload the page.';
  }
}

main();
