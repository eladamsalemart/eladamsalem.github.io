// The control room's agent: a small server on the owner's own computer (127.0.0.1 only) that passes what he writes in the
// control room (#/admin/agent) to Claude Code, working in this repository, and streams the answer back.
// Start it with studio/agent/start-agent.cmd. First run: it makes a token (studio/agent/.token) and prints it; paste it once
// in the control room. Claude Code must be signed in on this computer (run `claude` once and /login).
// Env: AGENT_PORT (8799), BRIDGE_MOCK=1 (answers without Claude, to test the plumbing).
//
// The lead channel (29.11): the development platform (studio/desk/dev) talks with the LIVE lead session, not a new Claude.
// POST /lead {section, text, kind?, item?} appends the owner's line to studio/agent/lead/log.jsonl; GET /lead/log?since=<n>
// returns the lines after line n (the owner's and the lead's). The lead session waits for new owner lines with
// `node studio/agent/lead-wait.mjs` (in the background: it costs nothing while it waits, and its exit wakes the lead) and
// answers with `node studio/agent/lead-say.mjs <section> "<text>"`. /status says whether the lead is listening now.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), REPO = path.resolve(HERE, '..', '..');
const PORT = +process.env.AGENT_PORT || 8799, MOCK = process.env.BRIDGE_MOCK === '1';
const ORIGINS = new Set(['https://eladamsalem.com', 'https://www.eladamsalem.com', 'http://localhost:8197', 'http://127.0.0.1:8197', 'http://localhost:8088', 'http://127.0.0.1:8088']);
const TOKEN_FILE = path.join(HERE, '.token');
const LEAD = path.join(HERE, 'lead'), LOG = path.join(LEAD, 'log.jsonl'), EAR = path.join(LEAD, 'listening');
fs.mkdirSync(LEAD, { recursive: true });
const readLog = () => { try { return fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean); } catch { return []; } };
const listening = () => { try { return Date.now() - fs.statSync(EAR).mtimeMs < 20000; } catch { return false; } };
if (!fs.existsSync(TOKEN_FILE)) fs.writeFileSync(TOKEN_FILE, crypto.randomBytes(24).toString('hex'));
const TOKEN = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
const CONTEXT = fs.readFileSync(path.join(HERE, 'CONTEXT.md'), 'utf8');
const TOOLS = 'Read,Glob,Grep,Edit,Write,WebSearch,WebFetch,Bash(git status:*),Bash(git diff:*),Bash(git log:*),Bash(git add:*),Bash(git commit:*),Bash(git pull:*),Bash(git push:*),Bash(node:*),Bash(python:*)';
const CLAUDE = process.platform === 'win32' ? 'claude.cmd' : 'claude';

const cors = (req, res) => {
  const o = req.headers.origin;
  if (o && ORIGINS.has(o)) {
    res.setHeader('Access-Control-Allow-Origin', o); res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'authorization, content-type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
  }
  return !o || ORIGINS.has(o);
};
const authed = req => (req.headers.authorization || '') === `Bearer ${TOKEN}`;
const body = req => new Promise(r => { let b = ''; req.on('data', d => { b += d; if (b.length > 2e5) req.destroy(); }); req.on('end', () => { try { r(JSON.parse(b || '{}')); } catch { r({}); } }); });
const line = (res, o) => res.write(JSON.stringify(o) + '\n');

// The Lab is served from here too (29.11): Chrome's Local Network Access blocks a public page (eladamsalem.com) from
// calling 127.0.0.1, so the Lab opens at http://127.0.0.1:<port>/studio/desk/dev/ and talks to the bridge as its own
// origin. Read-only: only GET of files under studio/desk, studio/app and studio/health (the Lab borrows the Desk's and the app's files).
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.ktx2': 'image/ktx2', '.mp4': 'video/mp4', '.webm': 'video/webm' };
const SELF = new Set([`http://127.0.0.1:${PORT}`, `http://localhost:${PORT}`]);
function serveFile(req, res) {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (!/^\/studio\/(desk|app|health)\//.test(u) || u.includes('..')) return false;   // health: work.json and the robot's files
  let f = path.join(REPO, u); if (u.endsWith('/')) f = path.join(f, 'index.html');
  if (!f.startsWith(path.join(REPO, 'studio')) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.statusCode = 404; res.end(); return true; }
  res.setHeader('content-type', MIME[path.extname(f).toLowerCase()] || 'application/octet-stream'); res.setHeader('cache-control', 'no-cache');
  fs.createReadStream(f).pipe(res); return true;
}

http.createServer(async (req, res) => {
  const local = SELF.has('http://' + (req.headers.host || ''));         // only when addressed as 127.0.0.1/localhost (no DNS rebinding)
  if (local && req.method === 'GET' && req.url.startsWith('/studio/') && serveFile(req, res)) return;
  if (local && req.method === 'GET' && req.url === '/local-token') {          // the Lab served from here gets the token without pasting it; another site's page can't read it (no CORS header)
    const o = req.headers.origin; if (o && !SELF.has(o)) { res.statusCode = 403; return res.end(); }
    res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ token: TOKEN }));
  }
  if (req.headers.origin && SELF.has(req.headers.origin)) { /* same origin: no CORS needed */ }
  else if (!cors(req, res)) { res.statusCode = 403; return res.end(); }
  if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
  if (req.url === '/status') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ ok: true, authed: authed(req), mock: MOCK, lead: listening() })); }
  if (req.url.startsWith('/lead')) {
    if (!authed(req)) { res.statusCode = 401; return res.end('token'); }
    res.setHeader('content-type', 'application/json; charset=utf-8'); res.setHeader('cache-control', 'no-store');
    if (req.method === 'GET' && req.url.startsWith('/lead/log')) {
      const since = +new URL(req.url, 'http://x').searchParams.get('since') || 0, all = readLog();
      return res.end(JSON.stringify({ n: all.length, lines: all.slice(since), lead: listening() }));
    }
    if (req.method === 'POST' && req.url === '/lead') {
      const { section, text, kind, item } = await body(req);
      if (!text || typeof text !== 'string' || text.length > 8000) { res.statusCode = 400; return res.end('{}'); }
      const row = { at: new Date().toISOString(), from: 'owner', section: /^[a-z]{2,12}$/.test(section || '') ? section : 'work', kind: kind === 'task' ? 'task' : 'msg', text, ...(item ? { item: String(item).slice(0, 64) } : {}) };
      fs.appendFileSync(LOG, JSON.stringify(row) + '\n');
      return res.end(JSON.stringify({ ok: true, lead: listening() }));
    }
    res.statusCode = 404; return res.end('{}');
  }
  if (req.url === '/ask' && req.method === 'POST') {
    if (!authed(req)) { res.statusCode = 401; return res.end('token'); }
    const { message, session } = await body(req);
    if (!message || typeof message !== 'string') { res.statusCode = 400; return res.end(); }
    res.setHeader('content-type', 'application/x-ndjson; charset=utf-8'); res.setHeader('cache-control', 'no-store');
    if (MOCK && message.includes('[לוח משימות')) {   // the Desk's עבודה tab: a canned answer with a work-ops block, to test the whole loop
      const t = 'הבנתי. פיצלתי את זה למשימה אחת ברורה, ורשמתי הערה על משימה קיימת.\n```work-ops\n[{"op":"create","title":"להוסיף תצוגת טלפון לעריכת התערוכות","details":"גמור כש: העריכה נפתחת ועובדת בטלפון (390 פיקסלים), בלי גלילה לצדדים, ונבדקה בתמונה.","priority":1,"area":"museum","status":"planned"},{"op":"note","id":"w1","body":"קיבלתי. אתחיל מהמסך המשותף ואבדוק בטלפון."}]\n```\n';
      for (const w of t.split(/(?<=\n| )/)) { line(res, { t: w }); await new Promise(r => setTimeout(r, 40)); } line(res, { done: true, session: session || 'mock' }); return res.end(); }
    if (MOCK) { for (const w of `קיבלתי: ${message}`.split(' ')) { line(res, { t: w + ' ' }); await new Promise(r => setTimeout(r, 60)); } line(res, { done: true, session: session || 'mock' }); return res.end(); }
    const args = ['-p', message, '--output-format', 'stream-json', '--verbose', '--append-system-prompt', CONTEXT, '--permission-mode', 'acceptEdits', '--allowedTools', TOOLS];
    if (session && /^[\w-]{8,64}$/.test(session)) args.push('--resume', session);
    const p = spawn(CLAUDE, args, { cwd: REPO, shell: process.platform === 'win32', windowsHide: true });
    let buf = '', sid = session || '', err = '';
    p.stdout.on('data', d => {
      buf += d; let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!l) continue;
        let j; try { j = JSON.parse(l); } catch { continue; }
        if (j.session_id) sid = j.session_id;
        if (j.type === 'assistant' && j.message && Array.isArray(j.message.content)) for (const c of j.message.content) {
          if (c.type === 'text' && c.text) line(res, { t: c.text });
          else if (c.type === 'tool_use') line(res, { tool: c.name });
        }
      }
    });
    p.stderr.on('data', d => { err += d; });
    p.on('close', code => { line(res, { done: true, session: sid, error: code ? (err.trim().slice(-300) || `exit ${code}`) : undefined }); res.end(); });
    res.on('close', () => { if (p.exitCode === null) p.kill(); });
    return;
  }
  res.statusCode = 404; res.end();
}).listen(PORT, '127.0.0.1', () => {
  console.log(`Open Studio agent on http://127.0.0.1:${PORT}${MOCK ? ' (mock)' : ''}`);
  console.log(`Token (paste it once in the control room, tab "סוכן"): ${TOKEN}`);
});
