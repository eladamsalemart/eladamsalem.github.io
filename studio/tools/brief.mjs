// The state of Open Studio in about 15 lines, for the lead and its agents: run this before reading any file.
//   node studio/tools/brief.mjs            everything, short
//   node studio/tools/brief.mjs <section>  museum | shows | artists | lovers | system | nights | phones | work
// Reads only local files and git (and `gh` for the last runs, when present). Prints; changes nothing.
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const sec = process.argv[2] || 'all', want = k => sec === 'all' || sec === k;
const read = p => { try { return fs.readFileSync(path.join(REPO, p), 'utf8'); } catch { return ''; } };
const json = p => { try { return JSON.parse(read(p)); } catch { return null; } };
const sh = c => { try { return execSync(c, { cwd: REPO, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };
const days = t => t ? Math.floor((Date.now() - new Date(t)) / 864e5) : null;
const out = [];

out.push(`git: ${sh('git branch --show-current')} · ${sh('git status --short').split('\n').filter(Boolean).length} changed files · last: ${sh('git log -1 --format="%h %s (%cr)"')}`);

if (want('museum')) {
  const road = read('studio/design/museum-sky/ROADMAP.md'), n = json('studio/design/museum-sky/night-state.json') || {};
  const open = road.split('\n').filter(l => /^\s*(?:[-*]|\d+\.) \[ \]/.test(l));
  out.push(`museum: roadmap ${open.length} open${open[0] ? ` (next: ${open[0].replace(/^\s*(?:[-*]|\d+\.) \[ \]\s*/, '').replace(/\*\*/g, '').slice(0, 90)})` : ''} · night shift ${n.run || '?'} ${n.heartbeat ? days(n.heartbeat) + 'd ago' : ''}${n.stopped ? ` (stopped: ${n.stopped})` : ''}`);
  const av = read('studio/design/art-view/AGENT.md').split('\n').find(l => /^\s*[-*] \[ \]/.test(l));
  if (av) out.push(`art-view queue top: ${av.replace(/^\s*[-*] \[ \]\s*/, '').slice(0, 110)}`);
}
if (want('nights') || want('museum') || want('shows')) {
  const r = json('studio/health/robot/latest.json');
  if (r) { const s = r.summary || {}, reds = (r.flags || []).filter(f => f.sev === 'red');
    out.push(`robot (${r.date ? days(r.date) + 'd old' : '?'}): ${s.red ?? 0} red, ${s.yellow ?? 0} yellow, ${s.regressions ?? 0} regressions`);
    if (want('nights')) reds.slice(0, 6).forEach(f => out.push(`  red · ${f.space || ''} · ${f.check}: ${String(f.text || '').slice(0, 100)}`)); }
  else out.push('robot: no local latest.json (git pull)');
}
if (want('work') || sec === 'all') {
  const w = json('studio/health/work.json'), t = (w && w.tasks) || [];
  out.push(`work.json: ${t.filter(x => x.state === 'working').length} working · ${t.filter(x => x.needs_owner && x.state !== 'done').length} waiting on the owner`);
  const log = read('studio/agent/lead/log.jsonl').split('\n').filter(Boolean), cur = +read('studio/agent/lead/cursor') || 0;
  out.push(`lead channel: ${log.length} lines, ${Math.max(0, log.length - cur)} not yet read by the lead`);
}
if (want('system') || sec === 'all') {
  const runs = sh('gh run list -L 6 --json name,conclusion,status,createdAt -q ".[] | \\"\\(.name): \\(.conclusion // .status)\\""');
  if (runs) out.push('runs: ' + runs.split('\n').join(' · '));
}
if (sec !== 'all' && fs.existsSync(path.join(REPO, `studio/briefs/${sec}.md`))) out.push(`brief: studio/briefs/${sec}.md`);
console.log(out.join('\n'));
