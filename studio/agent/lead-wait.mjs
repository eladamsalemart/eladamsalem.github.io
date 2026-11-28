// The lead session's ear. Run it in the background from the lead session: it waits (no AI, no tokens) until the owner
// writes from the development platform, prints the new lines in one compact block, and exits, which wakes the lead.
// Then the lead answers (lead-say.mjs) and starts this again. While it waits it touches lead/listening every 5 s, so the
// platform can show "the lead is listening". Cursor: lead/cursor (how many log lines the lead has already seen).
//   node studio/agent/lead-wait.mjs            wait for new owner lines
//   node studio/agent/lead-wait.mjs --peek     print what is new without waiting or moving the cursor
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'lead');
const LOG = path.join(DIR, 'log.jsonl'), CUR = path.join(DIR, 'cursor'), EAR = path.join(DIR, 'listening');
fs.mkdirSync(DIR, { recursive: true });
const peek = process.argv.includes('--peek');
const lines = () => { try { return fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean); } catch { return []; } };
let cur = 0; try { cur = +fs.readFileSync(CUR, 'utf8') || 0; } catch {}

const fresh = () => lines().slice(cur).map((l, i) => { try { return { n: cur + i + 1, ...JSON.parse(l) }; } catch { return null; } }).filter(r => r && r.from === 'owner');
const show = rows => rows.map(r => `[${r.section}${r.kind === 'task' ? ' · task' : ''}${r.item ? ' #' + r.item : ''}] ${r.text}`).join('\n');

if (peek) { console.log(show(fresh()) || '(nothing new)'); process.exit(0); }
const touch = () => { try { fs.writeFileSync(EAR, String(process.pid)); } catch {} };
touch();
const tick = setInterval(() => {
  touch();
  const rows = fresh();
  if (!rows.length) return;
  clearInterval(tick);
  fs.writeFileSync(CUR, String(lines().length));
  try { fs.unlinkSync(EAR); } catch {}
  console.log(`OWNER WROTE FROM THE PLATFORM (${rows.length}). Answer each with: node studio/agent/lead-say.mjs <section> "<Hebrew answer>", then run lead-wait.mjs again in the background.`);
  console.log(show(rows));
  process.exit(0);
}, 2000);
