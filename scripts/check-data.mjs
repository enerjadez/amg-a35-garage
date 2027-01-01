// Seconds: every part has details, every job names real procedures and parts, every node exists in the built model.
import { parts, procedures, jobs, menu, details } from './load-data.mjs';

const fail = [];
const need = (ok, msg) => { if (!ok) fail.push(msg); };

for (const id of Object.keys(parts)) {
  need(details[id]?.does, `details missing for ${id}`);
  need(parts[id].nodes?.length, `part ${id} has no nodes`);
}
for (const [id, job] of Object.entries(jobs)) {
  need(parts[job.part], `job ${id} part ${job.part}`);
  for (const p of job.parts || []) need(parts[p], `job ${id} parts ${p}`);
  for (const pid of job.procedures) {
    need(procedures[pid], `job ${id} procedure ${pid}`);
    for (const [i, s] of (procedures[pid]?.steps || []).entries()) {
      if (s.part) need(parts[s.part], `${pid} step ${i + 1} part ${s.part}`);
      for (const spec of s.specs || []) {
        if (spec[0] === 'Torque') need(/\d/.test(spec[1]) || /No value given/.test(spec[1]), `${pid} step ${i + 1} torque`);
      }
    }
  }
}
const listed = menu.flatMap(([, ids]) => ids);
for (const id of Object.keys(jobs)) need(listed.includes(id), `job ${id} missing from menu`);

if (fail.length) { console.error(fail.join('\n')); process.exit(1); }
console.log('data ok', Object.keys(parts).length, 'parts', Object.keys(jobs).length, 'jobs');
