// Loads the A35 data files. The rest of the app reads from here.
const NAMES = ['car', 'parts', 'procedures', 'jobs', 'menu', 'checks', 'safety', 'tools', 'circuits', 'areas', 'groups'];
const all = await Promise.all(NAMES.map(n => import(`../data/${n}.js`)));
const data = Object.fromEntries(NAMES.map((n, i) => [n, all[i]]));

export const [car, parts, procedures, jobs, menu, checks, safety, toolbox, circuits] = all.map(m => m.default);
export const { areas } = data.areas;
export const { hood } = data.groups;
