// The lead session answers the owner on the development platform: it appends one line to lead/log.jsonl, which the
// platform shows in that section's chat within a few seconds.
//   node studio/agent/lead-say.mjs <section> "<text>" [item-id]
// section: museum | shows | artists | lovers | system | nights | phones | work
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'lead');
const [section = 'work', text, item] = process.argv.slice(2);
if (!text) { console.error('usage: lead-say.mjs <section> "<text>" [item-id]'); process.exit(1); }
fs.mkdirSync(DIR, { recursive: true });
fs.appendFileSync(path.join(DIR, 'log.jsonl'), JSON.stringify({ at: new Date().toISOString(), from: 'lead', section, kind: 'msg', text, ...(item ? { item } : {}) }) + '\n');
console.log('sent');
