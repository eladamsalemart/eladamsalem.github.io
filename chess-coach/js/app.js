/* Chess Coach — the page: board, game flow, coach cards, lessons, rating.
   Teaching flow: before your move the coach stays quiet (hints only when you ask);
   after your move it explains what you did, what else was possible, and the plan from here. */
(function () {
  'use strict';
  const E = Engine, C = Coach, LS = Lessons.L;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  // Bidi: wrap chess notation (moves, squares, move lists) in <bdi> so it reads correctly inside Hebrew text.
  const TOK = '(?:\\d+\\.(?:\\.\\.)?|\\.\\.\\.|…)?(?:O-O(?:-O)?|[KQRBN][a-h1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8]|[a-h][1-8](?:=[QRBN])?)[+#]?[!?]*';
  const NOTATION = new RegExp('(' + TOK + '(?:(?:, ?| |-|/)' + TOK + ')*)', 'g');
  const bt = s => String(s).split(NOTATION).map((part, i) => (i % 2 ? '<bdi>' + esc(part) + '</bdi>' : esc(part))).join('');
  const md = s => bt(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  const sanH = s => `<bdi class="sanx">${esc(s)}</bdi>`;

  // ================= every named opening (eco.js) =================
  const ECO = window.ECO || { F: [], L: [] };
  const ecoMap = new Map(), ecoPre = new Set();
  ECO.L.forEach((l, i) => { if (!ecoMap.has(l[3])) ecoMap.set(l[3], i); const t = l[3].split(' '); for (let k = 1; k <= t.length; k++) ecoPre.add(t.slice(0, k).join(' ')); });
  function ecoInfo(i) {
    const l = ECO.L[i], f = ECO.F[l[1]];
    const [st, sub] = l[2].includes('|') ? l[2].split('|') : ['', l[2]];
    return { i, eco: l[0], fi: l[1], he: f[1] + (st ? ` (${st})` : ''), enFam: f[0], sub, fam: f[2], m: l[3], ply: l[3].split(' ').length };
  }
  function ecoIdentify(sans) { for (let k = sans.length; k >= 1; k--) { const i = ecoMap.get(sans.slice(0, k).join(' ')); if (i != null) return ecoInfo(i); } return null; }
  const ecoExact = sans => { const i = sans.length ? ecoMap.get(sans.join(' ')) : null; return i != null ? ecoInfo(i) : null; };
  const ecoInBook = sans => !sans.length || ecoPre.has(sans.join(' '));
  const inTheory = sans => Book.inBook(sans) || ecoInBook(sans);
  // "Sicilian Defense · Najdorf Variation" in Hebrew + English
  const ecoLabel = e => `${esc(e.he)}${e.sub ? ` · <bdi dir="ltr" class="en">${esc(e.sub)}</bdi>` : ''}`;
  // Name of the opening at this point: the Hebrew-explained line, or the deeper official name when there is one
  function openingAt(sans) {
    const op = Book.identify(sans), eo = ecoIdentify(sans);
    const opPly = op ? op.m.split(' ').length : 0;
    if (eo && eo.ply > opPly) return { html: ecoLabel(eo), op, eo };
    if (op) return { html: bt(op.n), op, eo };
    return null;
  }

  // ================= state =================
  const KEY = 'chessCoach.v2', OLD_KEY = 'chessCoach.v1';
  function defaults() { return { rating: 1000, games: [], settings: { autoHints: false, sound: true, offset: 0, coords: true, noteDepth: 2 }, read: {}, issues: {}, game: null, calibrated: false }; }
  const REASON_HE = { checkmate: 'מט', stalemate: 'פט', '50-move rule': 'חוק 50 המהלכים', 'threefold repetition': 'חזרה משולשת', 'insufficient material': 'חומר לא מספיק', resignation: 'כניעה' };
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && typeof s.rating === 'number') { const d = defaults(); return Object.assign(d, s, { settings: Object.assign(d.settings, s.settings || {}) }); }
      const o = JSON.parse(localStorage.getItem(OLD_KEY)); // keep rating & history from the first version
      if (o && typeof o.rating === 'number') {
        const d = defaults();
        d.rating = o.rating; d.read = o.read || {}; d.issues = o.issues || {};
        d.games = (o.games || []).map(g => Object.assign({}, g, { reason: REASON_HE[g.reason] || g.reason, op: null }));
        if (o.settings) { d.settings.sound = o.settings.sound !== false; d.settings.offset = o.settings.offset || 0; d.settings.coords = o.settings.coords !== false; }
        return d;
      }
    } catch (e) { }
    return defaults();
  }
  let S = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } }
  let G = S.game;

  try { localStorage.removeItem('chessCoach.archive'); } catch (e) { } // old per-game archive (no longer used)
  let PROF = null; // cached profile
  const profile = () => (PROF || (PROF = Profile.build(S.games, LS)));

  // viewPly: reviewing an old move; preView: showing the position before move i (to compare alternatives)
  let lens = null, marks = [];
  let epoch = 0, busy = false, botThinking = false, viewPly = null, preView = null, turn = null, sel = -1, arrows = [], arrowKey = null;

  // ================= worker =================
  let worker = null, reqId = 0; const pending = new Map();
  function resetWorker() {
    if (worker) worker.terminate();
    pending.forEach(p => p.reject('reset')); pending.clear();
    worker = new Worker('js/worker.js');
    worker.onmessage = e => { const p = pending.get(e.data.id); if (!p) return; pending.delete(e.data.id); e.data.ok ? p.resolve(e.data.res) : p.reject(e.data.error); };
  }
  function ask(nMoves, opts, nullMove) {
    const id = ++reqId;
    const moves = G.moves.slice(0, nMoves).map(m => m.uci);
    return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); worker.postMessage({ id, start: G.start, moves, opts, nullMove: !!nullMove }); });
  }

  // the human-like opponent (Maia) lives in its own worker, so the model stays loaded between games
  let maiaW = null;
  function askMaia(model, nMoves, preload) {
    if (!maiaW) {
      maiaW = new Worker('js/maia-worker.js');
      maiaW.onmessage = e => { const p = pending.get(e.data.id); if (!p) return; pending.delete(e.data.id); e.data.ok ? p.resolve(e.data.res) : p.reject(e.data.error); };
    }
    const id = ++reqId;
    const moves = preload ? [] : G.moves.slice(0, nMoves).map(m => m.uci);
    return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); maiaW.postMessage({ id, model, start: G.start, moves, preload: !!preload }); });
  }

  function askFen(fen, opts) {
    const id = ++reqId;
    return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); worker.postMessage({ id, start: fen, moves: [], opts, nullMove: false }); });
  }

  // ================= position helpers =================
  function posAt(n) {
    const p = new E.Pos(G.start);
    const k = n == null ? G.moves.length : n;
    for (let i = 0; i < k; i++) p.make(p.parseUci(G.moves[i].uci));
    return p;
  }
  const startSide = () => (G.start.split(' ')[1] === 'b' ? 1 : 0);
  const sideOfPly = i => (startSide() + i) % 2;
  const sansTo = n => G.moves.slice(0, n).map(m => m.san);
  function movedBefore(ply, side, sq) { const n = E.sqName(sq); return G.moves.slice(0, ply).some((m, i) => sideOfPly(i) === side && m.uci.slice(2, 4) === n); }
  function castled(c) { return G.moves.some((m, i) => sideOfPly(i) === c && m.san.startsWith('O-O')); }
  const moveNo = i => { const ply = i + (startSide() === 1 ? 1 : 0); return Math.floor(ply / 2) + 1 + (sideOfPly(i) === 0 ? '.' : '…'); };
  const lessonTitle = id => (LS[id] ? LS[id].t : id);
  const scoreWhite = (cp, side) => side === 0 ? cp : -cp;
  const colorName = c => (c === 0 ? 'לבן' : 'שחור');
  const plural = (n, one, many) => (n === 1 ? one : n + ' ' + many);

  // ================= bot strength =================
  function botRating() { return clamp(Math.round(S.rating + (S.settings.offset || 0)), 400, 2600); }
  function botParams(R) {
    return {
      depth: R < 700 ? 2 : R < 1100 ? 3 : R < 1500 ? 4 : R < 1900 ? 5 : 6,
      time: R < 1300 ? 900 : 1600,
      window: clamp((2000 - R) * 0.08, 0, 110),   // how far from the best move it may wander (1000 → 80cp)
      temp: clamp((2000 - R) * 0.04, 5, 60),
      blunder: clamp((1500 - R) / 12000, 0, 0.08), // an occasional real slip (1000 → ~4% of moves, never two close together)
      maxDrop: clamp(120 + (1500 - R) * 0.2, 100, 300), // and how big it may be (1000 → about 2 pawns, not a whole piece)
      book: R < 900 ? 0.85 : 0.95
    };
  }
  // The opponent plays like a real person of its level: Maia (trained on millions of Lichess games of players
  // at 1100 / 1500 / 1900) predicts the move a human of that level would choose; we sample from it.
  // T (temperature) sets how consistent it is: low T = its most typical move, high T = more human slips.
  // Calibrated by bot-vs-bot matches (the old engine bot at "1000" scored like Maia-1900!).
  function humanParams(R) {
    if (R >= 2150) return null; // above the human models' range — the engine plays
    const band = (lo, hi, tLo, tHi) => tLo + (tHi - tLo) * clamp((R - lo) / (hi - lo), 0, 1);
    if (R < 800) return { model: 1100, T: 1.0, label: 'מתחיל' };
    if (R < 1100) return { model: 1100, T: band(800, 1100, 0.95, 0.6), label: '' };
    if (R < 1400) return { model: 1500, T: band(1100, 1400, 0.95, 0.6), label: '' };
    return { model: 1900, T: band(1400, 2150, 0.95, 0.25), label: '' };
  }
  function humanPick(pr, H, ply) {
    const T = ply < 10 ? H.T * 0.7 : H.T; // the first moves: the main, classical lines people of this level play
    const c = pr.filter((x, i) => i === 0 || x.p >= 0.03); // nothing a person of this level would almost never play
    const w = c.map(x => Math.pow(x.p, 1 / T)), tot = w.reduce((a, b) => a + b, 0);
    let r = Math.random() * tot;
    for (let i = 0; i < c.length; i++) { r -= w[i]; if (r <= 0) return c[i]; }
    return c[0];
  }
  function bookMove() {
    const sans = sansTo(G.moves.length);
    if (sans.length >= 16) return null;
    if (Math.random() > botParams(G.botRating).book) return null;
    const cont = Book.continuations(sans);
    if (!cont.length) return null;
    const w = cont.map(c => Math.sqrt(c.weight)), tot = w.reduce((a, x) => a + x, 0);
    let r = Math.random() * tot, pick = cont[0];
    for (let i = 0; i < cont.length; i++) { r -= w[i]; if (r <= 0) { pick = cont[i]; break; } }
    const p = posAt(); const m = p.parseSan(pick.san);
    return m ? p.uci(m) : null;
  }
  function pickBotMove(res) {
    const P = botParams(G.botRating);
    const lines = res.lines.filter(l => l.exact);
    if (!lines.length) return res.lines[0].uci;
    const best = lines[0].score;
    if (best > E.MATE - 300 && Math.random() < 0.92) return lines[0].uci;
    const ply = G.moves.length, early = ply < 16;
    if (!early && ply - (G.botSlip == null ? -99 : G.botSlip) > 14 && Math.random() < P.blunder) {
      const pool = lines.filter(l => best - l.score > 90 && best - l.score <= P.maxDrop && l.score > -E.MATE + 300);
      if (pool.length) { G.botSlip = ply; pool.sort((a, b) => b.score - a.score); return pool[Math.floor(Math.random() * Math.min(2, pool.length))].uci; }
    }
    const win = early ? Math.min(P.window, 35) : P.window; // in the opening it plays principled moves
    const cand = lines.filter(l => best - l.score <= win);
    const w = cand.map(l => Math.exp(-(best - l.score) / P.temp)), tot = w.reduce((a, x) => a + x, 0);
    let r = Math.random() * tot;
    for (let i = 0; i < cand.length; i++) { r -= w[i]; if (r <= 0) return cand[i].uci; }
    return cand[0].uci;
  }

  // ================= endgame trainer =================
  // Silman's idea: learn the endings of your level, one tier at a time — and play them out, not just read them.
  // You play the position against the full-strength engine; the goal is checked for you (mate / promote / hold).
  const EG = [
    { id: 'kq', tier: 1, i: '♕', t: 'מט עם מלכה', fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1', you: 0, goal: 'mate', lim: 30, ls: 'kq-vs-k',
      plan: ['המלכה סוגרת את המלך השחור ב"קופסה": עומדת במרחק קפיצת פרש ממנו, והקופסה קטנה בכל מהלך.', 'כשהמלך השחור תקוע בשורה האחרונה — מביאים את המלך שלך קרוב.', 'מט: המלכה בשורה האחרונה, והמלך שלך שומר עליה.', '⚠️ זהירות מפט — תמיד תשאיר למלך השחור משבצת אחת לזוז אליה, עד המט.'] },
    { id: 'rr', tier: 1, i: '♜', t: 'מט "סולם" עם שני צריחים', fen: '8/8/8/3k4/8/8/8/R3K2R w - - 0 1', you: 0, goal: 'mate', lim: 15, ls: 'mate-patterns',
      plan: ['צריח אחד חוסם שורה, השני נותן שח בשורה שמעליה — והמלך נדחף אחורה.', 'מחליפים תפקידים, כמו לטפס בסולם, עד השורה האחרונה.', 'אם המלך מתקרב לצריח — מרחיקים את הצריח לצד השני של הלוח.'] },
    { id: 'sq', tier: 1, i: '♙', t: 'מירוץ רגלי — כלל הריבוע', fen: '8/8/1k6/8/7P/8/8/K7 w - - 0 1', you: 0, goal: 'promote', lim: 8, ls: 'rule-of-square',
      plan: ['צייר בראש ריבוע מהרגלי עד שורת ההכתרה.', 'המלך השחור מחוץ לריבוע? הוא לא יספיק לתפוס — פשוט רצים קדימה.', 'כל מהלך של המלך שלך מבזבז זמן.'] },
    { id: 'kr', tier: 2, i: '♖', t: 'מט עם צריח', fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1', you: 0, goal: 'mate', lim: 40, ls: 'kr-vs-k',
      plan: ['הצריח חותך את המלך השחור לחלק קטן של הלוח.', 'המלך שלך מתקרב. כשהמלכים עומדים מול מול — שח מהצריח דוחף את המלך אחורה.', 'כשאין שח טוב — מהלך המתנה עם הצריח, רחוק מהמלך השחור.', 'הקופסה מתכווצת עד המט בשורה האחרונה.'] },
    { id: 'opp', tier: 2, i: '♔', t: 'אופוזיציה — מלך ורגלי', fen: '8/8/4k3/8/4K3/8/4P3/8 w - - 0 1', you: 0, goal: 'promote', lim: 20, ls: 'opposition',
      plan: ['המלכים עומדים מול מול — מי שצריך לזוז, נאלץ לפנות את הדרך.', 'יש לך מהלך רגלי "חינם" של צעד אחד: השתמש בו כדי שהתור יעבור לשחור.', 'המלך שלך הולך לפני הרגלי; הרגלי מתקדם רק כשהדרך בטוחה.'] },
    { id: 'hold', tier: 2, i: '🛡', t: 'הגנה: עצור את הרגלי', fen: '8/8/8/8/4k3/4p3/8/4K3 w - - 0 1', you: 0, goal: 'hold', lim: 12, ls: 'opposition',
      plan: ['המשבצת שמול הרגלי היא הבית של המלך שלך — לא בורחים הצידה.', 'כשהמלך השחור עוקף — תפוס אופוזיציה: מלך מול מלך, עם משבצת אחת ביניהם.', 'כשהרגלי מגיע לשורה השנייה — המלך שלך עומד מולו: זה פט, או שהרגלי נופל.'] },
    { id: 'luc', tier: 3, i: '🌉', t: 'לוסנה — בונים גשר', fen: '1K6/1P1k4/8/8/8/8/r7/2R5 w - - 0 1', you: 0, goal: 'promote', lim: 25, ls: 'lucena',
      plan: ['קודם שח מהצריח, כדי להרחיק את המלך השחור עוד טור.', 'הצריח שלך עולה לשורה הרביעית — זה ה"גשר".', 'המלך יוצא מהפינה; כשהצריח השחור נותן שחים מהצד, הצריח שלך חוסם אותם.'] },
    { id: 'phi', tier: 3, i: '🧱', t: 'פילידור — הגנה עם צריח', fen: '4k3/7R/1r6/3KP3/8/8/8/8 b - - 0 1', you: 1, goal: 'hold', lim: 12, ls: 'philidor',
      plan: ['הצריח שלך שומר על השורה השלישית מבחינתך — המלך הלבן לא יכול להתקדם.', 'כשהרגלי הלבן מתקדם — הצריח שלך יורד לסוף הלוח ונותן שחים מאחור.', 'המלך שלך נשאר מול הרגלי.'] }
  ];
  let egShowPlan = false;
  const EG_BY = Object.fromEntries(EG.map(d => [d.id, d]));
  const EG_TIER = { 1: 'שלב 1 · מתחילים', 2: 'שלב 2 · בערך 1000–1300', 3: 'שלב 3 · 1300 ומעלה' };
  const egGoalT = D => D.goal === 'mate' ? `מט תוך ${D.lim} מהלכים` : D.goal === 'promote' ? 'להכתיר את הרגלי (והמלכה שורדת)' : `להחזיק ${D.lim} מהלכים בלי להפסיד`;
  const egTierFor = () => S.rating < 1000 ? 1 : S.rating < 1300 ? 2 : 3;
  function qCount(p, side) { let n = 0; for (let q = 0; q < 128; q++) { if (q & 0x88) continue; const v = p.b[q]; if (v && (v & 7) === 5 && (v & 8 ? 1 : 0) === side) n++; } return n; }
  function startEg(id) {
    const D = EG_BY[id]; if (!D) return;
    if (drill) { drill = null; document.body.classList.remove('drilling'); }
    exitLab(); rvStop(); rv = null; if (document.body.classList.contains('reviewing')) { document.body.classList.remove('reviewing'); layout(); } askLog = []; spokenKeys.clear(); if (window.speechSynthesis) speechSynthesis.cancel();
    const p0 = new E.Pos(D.fen);
    G = S.game = { id: Date.now(), you: D.you, start: D.fen, moves: [], result: null, takebacks: 0, botRating: 2400, flipped: false, evalW: 0, goals: [], eg: id, egQ: [qCount(p0, 0), qCount(p0, 1)] };
    epoch++; resetWorker(); clearView(); turn = null; busy = false; botThinking = false; tab = 'exp'; topBig = true; egShowPlan = false;
    save(); closeSheet(); renderAll(); next(); window.scrollTo(0, 0);
  }
  // At your turn (after the engine replied): has the goal been reached — or missed?
  function egCheck() {
    const D = EG_BY[G.eg], p = posAt(), mine = G.moves.filter(m => m.by === 'you').length, me = G.you, them = me ^ 1;
    if (D.goal === 'promote' && qCount(p, me) > G.egQ[me]) return egEnd(true, 'הכתרת — והמלכה שלך שורדת!'), true;
    if (qCount(p, them) > G.egQ[them]) return egEnd(false, 'היריב הכתיר רגלי.'), true;
    const last = [...G.moves].reverse().find(m => m.by === 'you');
    if (D.goal === 'hold' && last && last.note && last.note.evalYou != null && last.note.evalYou < -650) return egEnd(false, 'העמדה נהייתה אבודה — המחשב ינצח מכאן.'), true;
    if (D.goal === 'promote' && last && last.note && last.note.evalYou != null && last.note.evalYou < 50 && mine >= 2) return egEnd(false, 'הניצחון ברח — מכאן זה כבר תיקו.'), true;
    if (mine >= D.lim) return egEnd(D.goal === 'hold', D.goal === 'hold' ? `החזקת ${D.lim} מהלכים — ההגנה עבדה!` : `עברו ${D.lim} מהלכים ועדיין אין ${D.goal === 'mate' ? 'מט' : 'הכתרה'}.`), true;
    return false;
  }
  function egEnd(ok, why) {
    if (G.result) return;
    const D = EG_BY[G.eg], mine = G.moves.filter(m => m.by === 'you').length;
    const yours = G.moves.filter(m => m.by === 'you' && m.note), accs = yours.filter(m => m.note.acc != null).map(m => m.note.acc);
    const acc = accs.length ? Math.round(accs.reduce((a, x) => a + x, 0) / accs.length) : null;
    G.result = { result: ok ? 'win' : 'loss', reason: why, eg: true, ok, acc, delta: 0, old: S.rating, now: S.rating, hints: 0, n: mine };
    const R = (S.egs || (S.egs = {}))[D.id] || (S.egs[D.id] = { tries: 0, ok: 0, best: null });
    R.tries++; if (ok) { R.ok++; R.last = Date.now(); if (D.goal !== 'hold' && (R.best == null || mine < R.best)) R.best = mine; }
    epoch++; busy = false; botThinking = false; turn = null; topBig = true;
    save(); clearView(); renderAll();
    speakOnce('eg' + G.id, ok ? 'כל הכבוד! ' + why : why);
  }
  function egIntro(D) {
    return `<div class="th"><span class="av">👨‍🏫</span><b>${D.i} ${esc(D.t)}</b></div><p class="tt">🎯 <b>המטרה:</b> ${egGoalT(D)}. המחשב מגן הכי טוב שהוא יכול.</p><ol class="egplan">${D.plan.map(t => `<li>${t}</li>`).join('')}</ol>`;
  }
  function egStatus() {
    const D = EG_BY[G.eg], mine = G.moves.filter(m => m.by === 'you').length;
    return `<p class="tt small egst">🏁 <b>${esc(D.t)}</b> · ${D.goal === 'hold' ? 'החזקת' : 'מהלך'} <b>${mine}/${D.lim}</b> · <button class="linkb" data-act="egplan">📋 התוכנית</button></p>`;
  }
  function egResultHtml(card) {
    const D = EG_BY[G.eg], R = G.result, st = (S.egs || {})[D.id] || {};
    const nx = EG.find(d => d.tier >= D.tier && d !== D && !((S.egs || {})[d.id] || {}).ok) || null;
    let h = card ? `<div class="card end"><div class="ch"><span class="who">${R.ok ? '🏆 הצלחת!' : '🔁 עוד לא'}</span><span class="san">${D.i} ${esc(D.t)}</span></div>` : `<div class="th"><span class="av">👨‍🏫</span><b>${R.ok ? '🏆 הצלחת!' : '🔁 עוד לא — נסה שוב'}</b></div>`;
    h += `<p class="tt">${esc(R.reason)}${R.ok && D.goal !== 'hold' ? ` (${plural(R.n, 'מהלך אחד', 'מהלכים')}${st.best != null && st.best < R.n ? `, השיא שלך: ${st.best}` : ''})` : ''}</p>`;
    if (!R.ok) {
      const bi = G.moves.map((m, k) => k).filter(k => G.moves[k].by === 'you' && G.moves[k].note && ['mistake', 'blunder'].includes(G.moves[k].note.cls)).shift();
      const n = bi != null ? G.moves[bi].note : null;
      if (n && n.alts && n.alts[0]) h += `<p class="tt small">📍 זה נשבר במהלך <b>${pieceWord(G.moves[bi].san)}</b>. עדיף היה: <b>${pieceWord(n.alts[0].san)}</b>${n.alts[0].t ? ' — ' + noCoords(n.alts[0].t) : ''} <button class="linkb" data-show="best:${bi}">👁 הראה על הלוח</button></p>`;
      h += `<p class="tt small">💡 ${D.plan[0]}</p>`;
    }
    h += `<div class="qs"><button class="q go" data-act="eg:${D.id}">🔁 שוב</button>${nx ? `<button class="q" data-act="eg:${nx.id}">הבא: ${nx.i} ${esc(nx.t)}</button>` : ''}<button class="q" data-act="egmenu">🏁 כל הסיומים</button><button class="q" data-l="${D.ls}">📚 השיעור</button></div>`;
    return h + (card ? `<div class="btnrow" style="margin-top:8px"><button class="btn" data-act="new">♟ חזרה למשחק רגיל</button></div></div>` : '');
  }
  function openEgMenu() {
    const rec = egTierFor(), R = S.egs || {};
    openSheet({ title: '🏁 מאמן סיומים', render: body => {
      let h = `<p class="small muted" style="margin:0 0 6px">הסיומים שכל שחקן צריך לדעת — לפי שלבים, כמו בספר של סילמן. משחקים אותם עד הסוף מול המחשב, והמאמן בודק אם הגעת למטרה.</p>`;
      for (const t of [1, 2, 3]) {
        h += `<div class="sub">${EG_TIER[t]}${t === rec ? ' <span class="egrec">מומלץ לרמה שלך</span>' : ''}</div>`;
        h += EG.filter(d => d.tier === t).map(d => { const r = R[d.id]; return `<button class="egrow" data-eg="${d.id}"><span class="egi">${d.i}</span><span class="egt"><b>${esc(d.t)}</b><small>${egGoalT(d)}</small></span><span class="egs">${r && r.ok ? `✅${r.best != null ? `<small>${r.best} מהלכים</small>` : ''}` : r && r.tries ? `<small>${plural(r.tries, 'ניסיון', 'ניסיונות')}</small>` : ''}</span></button>`; }).join('');
      }
      body.innerHTML = h;
      body.querySelectorAll('[data-eg]').forEach(b => b.onclick = () => startEg(b.dataset.eg));
    } });
  }

  // ================= game flow =================
  function newGame(color) {
    if (color === 'r') color = Math.random() < 0.5 ? 'w' : 'b';
    G = S.game = { id: Date.now(), you: color === 'b' ? 1 : 0, start: E.START_FEN, moves: [], result: null, takebacks: 0, botRating: botRating(), flipped: false, evalW: 20 };
    G.goals = pickGoals();
    exitLab(); rvStop(); rv = null; if (document.body.classList.contains('reviewing')) { document.body.classList.remove('reviewing'); layout(); } askLog = []; spokenKeys.clear(); if (window.speechSynthesis) speechSynthesis.cancel();
    epoch++; resetWorker(); clearView(); turn = null; busy = false; botThinking = false; tab = 'exp';
    save(); closeSheet(); renderAll(); warmMaia(); next();
  }
  function warmMaia() { const H = G && humanParams(G.botRating); if (H) askMaia(H.model, 0, true).catch(() => {}); }
  const nextColor = () => (G && G.you === 0 ? 'b' : 'w'); // alternate colours, game after game
  // ---- goals: before each game the teacher picks what to practise (from your past games), and scores it after ----
  const DEFAULT_GOALS = [
    { k: 'threats', title: 'לראות מה היריב מאיים', todo: 'לפני כל מהלך: על מה המהלך האחרון של המחשב תוקף?', ls: ['blunder-check', 'hanging-pieces'] },
    { k: 'phase-open', phase: 'open', title: 'פתיחה טובה', todo: 'לפתח פרשים ורצים, לתפוס את המרכז ולהצריח לפני מהלך 10.', ls: ['development', 'castling'] }
  ];
  function pickGoals() {
    const P = profile();
    const fx = S.nextFocus; S.nextFocus = null;
    const ws = (fx ? [Object.assign({}, fx, { base: goalBase(fx.k, P, fx) })] : []).concat(P.work.filter(w => !fx || w.k !== fx.k).slice(0, fx ? 1 : 2).map(w => ({ k: w.k, phase: w.phase, title: w.title, todo: w.k === 'tag' && LS[w.ls[0]] ? LS[w.ls[0]].s.replace(/\*\*/g, '') : w.todo, ls: w.ls, base: goalBase(w.k, P, w) })));
    for (const d of DEFAULT_GOALS) if (ws.length < 2 && !ws.some(w => w.k === d.k)) ws.push(Object.assign({ base: goalBase(d.k, P, d) }, d));
    return ws;
  }
  function goalBase(k, P, w) {
    if (k.startsWith('phase-')) { const x = P.phases && P.phases[k.slice(6)]; return x && x.n ? x.acc : null; }
    if (k === 'hints') return P.hpm;
    if (k === 'opening') return (w.ls || [])[0] || null;
    return null;
  }
  // How did this game go on each goal? -> { ok: true|false|null, t }
  function scoreGoal(gl, x) {
    const tag = (gl.ls || [])[0];
    if (gl.k === 'threats') { const T = x.thr[0] + x.thr[1]; return !T ? { ok: null, t: 'לא היו איומים ממשיים במשחק הזה.' } : { ok: x.thr[1] === 0, t: `זיהית ${x.thr[0]} מתוך ${T} האיומים של המחשב.` }; }
    if (gl.k === 'tactics') { const T = x.tac[0] + x.tac[1]; return !T ? { ok: null, t: 'לא היו הזדמנויות טקטיות במשחק הזה.' } : { ok: x.tac[0] >= x.tac[1], t: `מצאת ${x.tac[0]} מתוך ${T} ההזדמנויות הטקטיות.` }; }
    if (gl.k === 'tag') { const n = x.bad[tag] || 0; return { ok: n === 0, t: n ? `הטעות הזאת חזרה ${n === 1 ? 'פעם אחת' : n + ' פעמים'}.` : 'בלי אף טעות מהסוג הזה — כל הכבוד!' }; }
    if (gl.k.startsWith('phase-')) {
      const ph = x.ph[gl.k.slice(6)]; if (!ph[0]) return { ok: null, t: 'המשחק לא הגיע לשלב הזה.' };
      const acc = Math.round(ph[1] / ph[0]);
      const target = gl.base == null ? 75 : gl.base;
      return { ok: acc >= target && !ph[2] ? true : (ph[2] >= 2 || acc < target - 5) ? false : null, t: `דיוק ${acc}%${gl.base != null ? ` (הממוצע שלך היה ${gl.base}%)` : ''}${ph[2] ? `, ${ph[2] === 1 ? 'טעות אחת' : ph[2] + ' טעויות'}` : ', בלי טעויות'}.` };
    }
    if (gl.k === 'opening') return x.f && x.f === gl.base ? { ok: x.r !== 'loss', t: `שיחקת את הפתיחה הזאת — ${x.r === 'win' ? 'וניצחת' : x.r === 'draw' ? 'ויצא תיקו' : 'והפסדת'}.` } : { ok: null, t: 'הפתיחה הזאת לא הופיעה במשחק הזה.' };
    if (gl.k === 'hints') { const hpm = x.n ? x.hints / x.n : 0; return { ok: gl.base == null || hpm < gl.base, t: `${hpm.toFixed(1)} רמזים למהלך${gl.base != null ? ` (לפני: ${gl.base.toFixed(1)})` : ''}.` }; }
    return { ok: null, t: '' };
  }
  function goalsHtml(withScore) {
    const gs = G.goals || [];
    if (!gs.length) return '';
    const g = S.games[S.games.length - 1], x = withScore && g && g.id === G.id ? g.x : null;
    return `<div class="sub">🎯 ${x ? 'איך עמדת ביעדים של המשחק' : 'היעדים שלך למשחק הזה'}</div><ul class="pts goals">${gs.map(gl => {
      const r = x ? scoreGoal(gl, x) : null;
      const cls = r ? (r.ok === true ? 'good' : r.ok === false ? 'warn' : 'info') : 'info';
      return `<li class="${cls}">${r ? (r.ok === true ? '✅ ' : r.ok === false ? '🔁 ' : '➖ ') : ''}<b>${esc(gl.title)}</b> — ${esc(r ? r.t : gl.todo)}${learnChip((gl.ls || [])[0])}</li>`;
    }).join('')}</ul>`;
  }

  function clearView() { viewPly = null; preView = null; sel = -1; arrows = []; arrowKey = null; lens = null; marks = []; }
  function next() {
    if (!G || G.result) { renderAll(); return; }
    if (G.pause != null) { if (G.pause === G.moves.length - 1 && G.moves[G.pause].note) { renderAll(); return; } G.pause = null; }
    const p = posAt();
    if (p.side === G.you) startUserTurn(); else botTurn();
  }
  const COACH_MS = 900;

  // Everything the coach knows about the position before your move (computed quietly while you think).
  async function analyzeTurn(ply) {
    const pos = posAt(ply);
    const res = await ask(ply, { timeMs: COACH_MS, maxDepth: 14, multiPV: 3 });
    const bestCp = C.cpFromScore(res.lines[0].score);
    let threat = null;
    if (ply > 0 && !pos.inCheck() && G.moves[ply - 1] && G.moves[ply - 1].by === 'it') {
      const tr = await ask(ply, { timeMs: 380, maxDepth: 7, multiPV: 1 }, true);
      threat = C.threatNote(pos, tr.lines[0], -bestCp);
    }
    const ideas = buildIdeas(pos, res, threat, ply);
    return { res, threat, ideas, bestCp };
  }

  function startUserTurn() {
    const ep = epoch, ply = G.moves.length, pos = posAt();
    const myTurn = turn = { ply, ready: false, hint: S.settings.autoHints ? 3 : 0, botPeek: false };
    myTurn.done = analyzeTurn(ply);
    renderCoach();
    myTurn.done.then(d => {
      if (ep !== epoch || turn !== myTurn) return;
      Object.assign(myTurn, d); myTurn.ready = true;
      const last = G.moves[ply - 1];
      if (last && last.note && last.by === 'it') { last.note.threat = d.threat ? d.threat.pt : null; last.note.threatUci = d.threat ? d.threat.move : null; save(); }
      if (S.settings.autoHints) { G.evalW = scoreWhite(d.bestCp, pos.side); renderEval(); }
      if (!myTurn.moved) { if (lens) applyLens(); renderCoach(); renderBoard(); }
    }).catch(e => { if (e !== 'reset') console.warn(e); });
  }

  function submitMove(m) { if (drill) drillMove(m); else if (lab) labMove(m); else { if (pend) { pend = null; arrows = []; marks = []; } const r = riskOf(m); if (r) askCheck(m, r); else userMove(m); } }

  // ================= "stop — did you check?" (Heisman: real chess vs hope chess) =================
  // Before a move that leaves one of your pieces to be taken (and the engine doesn't approve it), the coach asks you
  // to run the check yourself: checks, captures, threats. It asks — it doesn't tell — unless you ask to see. 3 per game.
  const PV = [0, 100, 300, 300, 500, 900, 0];
  function riskOf(m) {
    if (S.settings.blunderCheck === false || !G || G.eg || G.result || !turn || !turn.ready || !turn.res) return null;
    if ((G.checksUsed || 0) >= 3) return null;
    const pos = posAt(), uci = pos.uci(m);
    if ((turn.res.lines || []).some(l => l.exact && l.uci === uci && C.cpFromScore(l.score) >= turn.bestCp - 120)) return null;
    const after = pos.clone(); after.make(m);
    if (after.status() !== 'playing') return null;
    const fr = C.freeTargets(after).filter(h => h.g >= 200).sort((a, b) => b.g - a.g);
    if (!fr.length) return null;
    const capV = (E.mFlag(m) & E.F_CAP) ? PV[pos.b[E.mTo(m)] & 7] : 0;
    if (capV >= fr[0].g) return null; // a fair trade, not a blunder
    return Object.assign({ t: after.b[fr[0].s] & 7 }, fr[0]);
  }
  let pend = null; // a move waiting for "did you check?" — { m, r, shown }
  function askCheck(m, r) {
    G.checksUsed = (G.checksUsed || 0) + 1;
    const K = S.chk || (S.chk = { n: 0, re: 0 }); K.n++; save();
    pend = { m, r, shown: false, uci: posAt().uci(m), ply: G.moves.length };
    sel = -1; marks = []; arrows = [uciArrow(pend.uci, 'blue')]; arrowKey = null; topBig = false;
    renderAll(); window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function checkHtml() {
    const p = posAt(), t = p.b[E.mFrom(pend.m)] & 7, left = 3 - (G.checksUsed || 0);
    let h = `<div class="th"><span class="av">👨‍🏫</span><b>🛑 רגע — בדקת?</b></div>`;
    if (pend.shown) h += `<p class="tt" style="color:var(--bad)">⭕ אחרי המהלך, <b>${C.DEF[pend.r.t]} שלך</b> (בעיגול) יכול להילקח — הפסד של בערך ${plural(Math.round(pend.r.g / 100), 'רגלי אחד', 'רגלים')}.</p>`;
    else h += `<p class="tt">לפני שאתה מזיז את <b>${C.DEF[t]}</b> <span class="lg blue">➜</span>: מה המחשב יכול לעשות <b>אחרי</b>? <b>♚ שחים · ⚔️ הכאות · 🎯 איומים</b>${left ? '' : ' <span class="muted small">(הבדיקה האחרונה במשחק)</span>'}</p>`;
    h += `<div class="qs turnq"><button class="q go" data-act="chkre">🤔 אחשוב שוב</button>${pend.shown ? '' : '<button class="q" data-act="chkshow">👁 מה בסכנה?</button>'}<button class="q" data-act="chkgo">▶ שחק בכל זאת</button></div>`;
    return h;
  }
  function checkAction(a) {
    if (!pend) return;
    if (a === 'chkshow') { pend.shown = true; marks = [{ sq: E.sqName(pend.r.s), color: 'red' }]; return renderAll(); }
    const m = pend.m; pend = null; arrows = []; arrowKey = null;
    if (a === 'chkre') { S.chk.re++; save(); marks = []; renderAll(); toast('🤔 חפש מהלך שלא משאיר כלום תלוי'); return; }
    if (a === 'chkoff') { S.settings.blunderCheck = false; save(); toast('הבדיקה כבויה — אפשר להחזיר במסך 📈 התקדמות'); }
    marks = []; userMove(m);
  }


  // ================= practice: find the better move yourself =================
  let drill = null; // { items, k, label, pos, last, state: ask|right|shown|done, tries, hint, msg, solved }
  const drillItem = () => drill.items[drill.k];
  function drillItemsFromGame() {
    const out = [];
    G.moves.forEach((m, i) => {
      const n = m.note; if (m.by !== 'you' || !n || !n.alts || !n.alts.length) return;
      if (!(['mistake', 'blunder'].includes(n.cls) || (n.flags && n.flags.tactic === 'missed'))) return;
      const best = n.alts[0].cp; if (best == null) return;
      const ok = n.alts.filter(a => a.cp != null && a.cp >= best - 60).map(a => ({ uci: a.uci, san: a.san, t: a.t || '', cp: a.cp }));
      const why = (n.why && n.why[0]) || n.pts.find(p => p.k === 'bad') || (n.aware || []).find(p => p.k !== 'good');
      out.push({ id: G.id + ':' + i, gid: G.id, fen: posAt(i).fen(), you: G.you, last: i ? G.moves[i - 1].uci : null, played: m.san, playedUci: m.uci, mv: moveNo(i) + m.san, ok, best, why: why ? why.t : '', c: why ? why.c : null, cls: n.cls, solved: 0, due: S.games.length });
    });
    return out.slice(0, 6);
  }
  const gameDrills = () => (S.drills || []).filter(d => d.gid === G.id);
  // Spaced repetition (Cepeda et al. 2006): a position you got wrong comes back after 1, 3, 7, 21 and 60 days.
  // Right on the first try moves it up a box; "show answer" sends it back to the start. Box 5 = learned.
  const SRS_DAYS = [1, 1, 3, 7, 21, 60], DAY = 864e5;
  function srsFix(d) { if (d.box == null) { d.box = Math.min(d.solved || 0, 4); d.at = (d.due == null || d.due <= S.games.length) ? Date.now() : Date.now() + DAY; } return d; }
  function srsAll() { return (S.drills || []).map(srsFix); }
  const dueDrills = (n) => srsAll().filter(d => d.box < 5 && d.at <= Date.now() && (!G || d.gid !== G.id)).sort((a, b) => a.at - b.at).slice(0, n || 5);
  const warmDrills = () => dueDrills(5);
  function srsGrade(it, clean) {
    srsFix(it); const was = it.box;
    it.box = clean ? Math.min(5, it.box + 1) : Math.max(1, it.box);
    it.at = Date.now() + SRS_DAYS[it.box] * DAY - 36e5; // an hour early, so "tomorrow" is tomorrow morning too
    const L = S.srs || (S.srs = { n: 0, ok: 0, learned: 0 });
    if (drill && drill.review) { L.n++; if (clean) L.ok++; S.revDay = dayStr(0); }
    if (it.box === 5 && was < 5) L.learned++;
  }
  function srsMiss(it) { srsFix(it); it.box = 0; it.at = Date.now() + DAY - 36e5; const L = S.srs || (S.srs = { n: 0, ok: 0, learned: 0 }); if (drill && drill.review) L.n++; }
  function whenHe(t) { const d = Math.round((t - Date.now()) / DAY); return d <= 0 ? 'היום' : d === 1 ? 'מחר' : d === 2 ? 'מחרתיים' : `בעוד ${d} ימים`; }

  // ================= puzzles: daily tactics (what every guide says lifts a 1000 player fastest) =================
  // 1,312 Lichess puzzles (public domain, CC0) rated 500–1700, each one played 2,000+ times, with themes.
  // Like chess.com/lichess: a puzzle rating that moves with you, 5 a day, a streak; like Aimchess: more of the themes you miss.
  const PZ_THEME = {
    mateIn1: ['מט במהלך אחד', 'mate-patterns', 'יש מט מיד. בדוק כל שח אפשרי — גם אלה שנראים מוזרים.'],
    mateIn2: ['מט בשני מהלכים', 'mate-patterns', 'מהלך ראשון מכריח (לרוב שח), השני הוא מט.'],
    backRankMate: ['מט בשורה האחורית', 'back-rank', 'המלך כלוא מאחורי הרגלים שלו — צריח או מלכה בשורה האחרונה נותנים מט.'],
    hangingPiece: ['כלי תלוי', 'hanging-pieces', 'כלי של היריב לא מוגן (או מוגן פחות מדי) — פשוט לוקחים.'],
    fork: ['מזלג', 'fork', 'כלי אחד תוקף שני כלים בבת אחת — היריב יכול להציל רק אחד.'],
    pin: ['ריתוק', 'pin', 'כלי לא יכול לזוז, כי מאחוריו עומד כלי חשוב יותר (או המלך). תוקפים את הכלי המרותק.'],
    skewer: ['שיפוד', 'skewer', 'תוקפים כלי יקר בקו; כשהוא בורח — לוקחים את מה שעומד מאחוריו.'],
    discoveredAttack: ['התקפה מגולה', 'discovered-attack', 'זזים עם כלי אחד וחושפים התקפה של כלי שעמד מאחוריו — שני איומים בבת אחת.'],
    doubleCheck: ['שח כפול', 'double-check', 'שני כלים נותנים שח ביחד — אי אפשר לחסום או להכות את שניהם, המלך חייב לזוז.'],
    trappedPiece: ['כלי לכוד', 'trapped-piece', 'לכלי של היריב אין לאן לברוח — תוקפים אותו ותופסים.'],
    capturingDefender: ['לוקחים את המגן', 'removing-defender', 'מכים את הכלי ששומר — ואז מה שהוא שמר נופל.'],
    deflection: ['הסטה', 'deflection', 'מכריחים כלי מגן לעזוב את המשבצת שהוא שומר עליה.'],
    attraction: ['פיתוי', 'decoy', 'מקריבים כדי למשוך כלי (לרוב המלך) למשבצת שבה הוא נתפס.'],
    promotion: ['הכתרה', 'promotion', 'הרגלי מגיע לשורה האחרונה והופך למלכה — לפעמים שווה להקריב בשביל זה.']
  };
  const pzMain = th => th.find(t => PZ_THEME[t]) || 'hangingPiece';
  let PZ = null;
  function loadPuzzles() { if (!PZ) { PZ = fetch('js/puzzles.json').then(r => r.json()); PZ.catch(() => { PZ = null; }); } return PZ; }
  function puzState() {
    if (!S.puz) S.puz = { r: clamp(Math.round(S.rating - 100), 600, 1500), n: 0, ok: 0, th: {}, done: {}, day: '', streak: 0, today: 0 };
    const P = S.puz;
    if (P.dayCount !== dayStr(0)) P.today = 0;
    if (P.day && P.day !== dayStr(0) && P.day !== dayStr(-1)) P.streak = 0; // a day was missed
    return P;
  }
  function dayStr(off) { const t = new Date(Date.now() + off * 864e5); return t.getFullYear() + '-' + (t.getMonth() + 1) + '-' + t.getDate(); }
  function pzWeight(t) { const x = S.puz.th[t]; return !x || x[1] < 2 ? 1.5 : 0.6 + 2 * (1 - x[0] / x[1]); }
  function pickPuzzles(all, n, theme) {
    const P = puzState(), out = [];
    if (theme) { const th = all.filter(p => p[4].split(' ').includes(theme)); if (th.length >= 10) all = th; }
    const fresh = all.filter(p => !P.done[p[0]]), pool0 = fresh.length >= 20 ? fresh : all;
    for (let k = 0; k < n; k++) {
      let w = 100, pool = [];
      while (pool.length < 8 && w < 1500) { pool = pool0.filter(p => Math.abs(p[3] - P.r) <= w && !out.includes(p)); w += 75; }
      if (!pool.length) break;
      const ws = pool.map(p => pzWeight(pzMain(p[4].split(' ')))), tot = ws.reduce((a, b) => a + b, 0);
      let r = Math.random() * tot, pick = pool[0];
      for (let i = 0; i < pool.length; i++) { r -= ws[i]; if (r <= 0) { pick = pool[i]; break; } }
      out.push(pick);
    }
    return out.map(pzItem);
  }
  function pzItem(p) {
    const pos = new E.Pos(p[1]), mv = p[2].split(' ');
    pos.make(pos.parseUci(mv[0]));
    const th = p[4].split(' ');
    return { kind: 'puz', pid: p[0], fen: pos.fen(), you: pos.side, last: mv[0], line: mv.slice(1), rating: p[3], th, main: pzMain(th) };
  }
  // ---- your opening repertoire: the book lines you actually play, move by move, with spaced repetition ----
  const REP_PLY = 10; // 5 moves each side — enough to reach a healthy middlegame, few enough to remember
  function repExtend(sans) { const out = sans.slice(); while (out.length < REP_PLY) { const c = Book.continuations(out)[0]; if (!c) break; out.push(c.san); } return out; }
  function repLines() {
    const cnt = {};
    for (const g of S.games.slice(-40)) { if (!g.op) continue; const o = Book.list.find(x => x.n === g.op); if (!o || o.m.split(' ').length < 2) continue; const k = g.you + '|' + o.m; cnt[k] = (cnt[k] || 0) + 1; }
    const mine = Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ you: +k[0], base: k.slice(2), n }));
    const out = [];
    for (const you of [0, 1]) {
      const my = mine.filter(x => x.you === you).slice(0, 3);
      const def = you === 0 ? ['e4 e5 Nf3 Nc6 Bc4'] : ['e4 e5', 'd4 d5'];
      const src = my.length ? my : def.map(b => ({ you, base: b, n: 0 }));
      for (const x of src) {
        const seq = repExtend(x.base.split(' ')), o = Book.identify(seq) || Book.identify(x.base.split(' '));
        const key = you + ':' + seq.join(' ');
        if (!out.some(l => l.key === key)) out.push({ key, you, seq, o, played: x.n });
      }
    }
    return out;
  }
  const repSt = key => { const R = S.rep || (S.rep = {}); return R[key] || (R[key] = { box: 0, at: 0, n: 0, ok: 0 }); };
  const repDue = () => repLines().filter(l => repSt(l.key).box < 5 && repSt(l.key).at <= Date.now());
  function startRep(all) {
    const ls = all ? repLines() : repDue();
    if (!ls.length) return toast('אין פתיחות לחזרה היום ✅');
    startDrill(ls.map(l => ({ kind: 'rep', key: l.key, you: l.you, seq: l.seq, o: l.o, played: l.played, fen: E.START_FEN, last: null })), '📖 הפתיחות שלך');
  }
  function repAuto() { // the computer's moves of the line, until it's your turn (or the line ends)
    const it = drillItem(), p = drill.pos;
    while (drill.step < it.seq.length && p.side !== it.you) { const m = p.parseSan(it.seq[drill.step]); if (!m) break; drill.last = p.uci(m); p.make(m); drill.step++; }
    if (drill.step >= it.seq.length) repDone();
  }
  function repMove(m) {
    const it = drillItem(), p = drill.pos, san = p.san(m), want = it.seq[drill.step];
    sel = -1;
    if (san === want) {
      playSound(p, m); drill.last = p.uci(m); p.make(m); drill.step++; arrows = []; drill.msg = '';
      if (drill.step >= it.seq.length) return repDone();
      busy = true; renderAll();
      const ep = epoch; setTimeout(() => { if (ep !== epoch || !drill || drillItem() !== it) return; busy = false; const before = drill.pos.clone(); repAuto(); const mm = drill.last && before.parseUci(drill.last); if (mm) playSound(before, mm); renderAll(); }, 450);
      return;
    }
    drill.tries++; drill.failed = true;
    const wm = p.parseSan(want);
    drill.msg = `${pieceWord(san)} — לא המהלך של הפתיחה הזאת. ${drill.tries >= 2 ? 'החץ הירוק מראה את המהלך.' : 'נסה שוב — מה המהלך שמפתח ותופס מרכז?'}`;
    arrows = [uciArrow(p.uci(m), 'red')].concat(drill.tries >= 2 && wm ? [uciArrow(p.uci(wm), 'green')] : []);
    renderAll();
  }
  function repDone() {
    const it = drillItem(), st = repSt(it.key), clean = !drill.failed && !drill.hint;
    st.n++; if (clean) st.ok++; S.repDay = dayStr(0);
    st.box = clean ? Math.min(5, st.box + 1) : Math.max(0, st.box - 1);
    st.at = Date.now() + SRS_DAYS[Math.max(1, st.box)] * DAY - 36e5;
    drill.state = clean ? 'right' : 'shown'; if (clean) drill.solved++;
    busy = false; arrows = []; save(); renderAll();
  }
  function repCard() {
    const it = drillItem(), N = drill.items.length, st = repSt(it.key), o = it.o;
    let h = `<div class="card drill"><div class="ch"><span class="who">📖 פתיחה ${drill.k + 1}/${N}</span><span class="san">${o ? bt(o.n) : ''}</span><span class="spacer"></span><button class="btn ghost" data-act="dexit">✕ סיום</button></div>`;
    h += `<p style="margin:4px 0">${it.you === 0 ? '⚪ אתה לבן' : '⚫ אתה שחור'}${it.played ? ` · שיחקת את זה ${plural(it.played, 'פעם אחת', 'פעמים')}` : ' · פתיחה מומלצת להתחלה'}. שחק את המהלכים של הפתיחה — המחשב עונה לפי הספר.</p>`;
    h += `<div class="repdots">${it.seq.map((x, k) => `<span class="${k < drill.step ? 'on' : ''} ${k % 2 === it.you ? 'me' : ''}"></span>`).join('')}</div>`;
    if (drill.state === 'ask') {
      if (drill.msg) h += `<div class="alert dang">${drill.msg}</div>`;
      h += `<div class="btnrow"><button class="btn hint" data-act="dhint">💡 רמז</button></div>`;
    } else {
      h += drill.state === 'right' ? `<div class="alert book">✅ <b>כל הפתיחה בלי טעות!</b><br><span class="muted small">${st.box >= 5 ? '🎓 את הפתיחה הזאת אתה כבר יודע.' : `🔁 תחזור אליך ${whenHe(st.at)} (${srsDots(st.box)}).`}</span></div>` : `<div class="alert hintbox">👍 סיימת — עם עזרה. <span class="muted small">היא תחזור אליך מחר.</span></div>`;
      if (o) h += `<p class="small" style="margin:6px 0">💡 <b>הרעיון:</b> ${esc(o.i || '')}</p><p class="small" style="margin:0 0 6px">🧭 <b>התוכנית שלך מכאן:</b> ${esc((it.you === 0 ? o.w : o.b) || '')}</p>`;
      h += `<div class="btnrow"><button class="btn pri" data-act="dnext">${drill.k + 1 < N ? 'לפתיחה הבאה ›' : 'סיום'}</button></div>`;
    }
    return h + '</div>';
  }
  function repHtml() {
    const due = repDue().length, ls = repLines();
    return `<div class="alert teach">📖 <b>הפתיחות שלך</b> — ${due ? `${plural(due, 'פתיחה אחת', 'פתיחות')} לחזרה היום.` : 'אין חזרה היום ✅'} <span class="small muted">${ls.length} פתיחות במאגר, לפי מה שאתה משחק.</span><div class="btnrow">${due ? `<button class="btn" data-act="rep">📖 לחזרה (${due})</button>` : ''}<button class="btn ghost" data-act="repall">כל הפתיחות</button></div></div>`;
  }

  // ---- the Woodpecker, made personal (Smith & Tikkanen): the puzzles you missed, again and again, faster each cycle ----
  // A set of up to 20 missed puzzles is frozen; each cycle plays all of them in order, timed. No rating change (you've seen them).
  function wpState() { const P = puzState(); P.miss = P.miss || []; P.wp = P.wp || null; return P; }
  function wpReady() { const P = wpState(); return P.wp ? P.wp.set.length : P.miss.length >= 5 ? Math.min(20, P.miss.length) : 0; }
  async function startWoodpecker() {
    const P = wpState();
    if (!P.wp) { if (P.miss.length < 5) return toast('צריך לפחות 5 פאזלים שנכשלת בהם'); P.wp = { set: P.miss.slice(-20), cycles: [] }; P.miss = P.miss.filter(id => !P.wp.set.includes(id)); save(); }
    try {
      const all = await loadPuzzles(), by = new Map(all.map(p => [p[0], p]));
      const items = P.wp.set.map(id => by.get(id)).filter(Boolean).map(pzItem);
      if (!items.length) { P.wp = null; save(); return toast('הסט ריק'); }
      startDrill(items, `🪶 נקר · מחזור ${P.wp.cycles.length + 1}`);
      if (drill) drill.wp = { t0: Date.now() };
    } catch (e) { toast('הפאזלים לא נטענו — צריך חיבור לרשת פעם אחת'); }
  }
  const mmss = sec => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  function wpFinish() {
    const P = wpState(), n = drill.items.length, ok = drill.solved, sec = Math.round((Date.now() - drill.wp.t0) / 1000);
    const cs = P.wp.cycles; cs.push({ d: Date.now(), n, ok, sec });
    const prev = cs.length > 1 ? cs[cs.length - 2] : null;
    let msg = `🪶 מחזור ${cs.length}: ${ok}/${n} ב-${mmss(sec)}`;
    if (prev && sec < prev.sec) msg += ` · מהר פי ${(prev.sec / Math.max(1, sec)).toFixed(1)}`;
    if (ok === n && (cs.length >= 3 || (prev && prev.ok === n))) { msg += ' · 🎓 הסט נלמד!'; P.wpDone = (P.wpDone || 0) + 1; P.wp = null; }
    save(); return msg;
  }
  function wpHtml() {
    const P = wpState(), n = wpReady();
    if (!n) return P.miss.length ? `<p class="small muted" style="margin:4px 0 0">🪶 נקר: ${P.miss.length}/5 פאזלים שנכשלת בהם — ב-5 נפתח לך סט אישי לחזרה.</p>` : '';
    const cs = P.wp ? P.wp.cycles : [];
    return `<div class="wp"><b>🪶 הנקר שלך</b> — ${plural(n, 'פאזל אחד', 'פאזלים')} שנכשלת בהם, שוב ושוב, עד שהם אוטומטיים.${cs.length ? `<br><span class="small">${cs.slice(-3).map((c, k) => `מחזור ${cs.length - Math.min(3, cs.length) + k + 1}: ${c.ok}/${c.n} ב-${mmss(c.sec)}`).join(' · ')}</span>` : ''}<div class="btnrow"><button class="btn" data-act="wp">🪶 ${cs.length ? `מחזור ${cs.length + 1}` : 'התחל מחזור ראשון'}</button></div></div>`;
  }
  async function startPuzzles(theme, label) {
    try { const all = await loadPuzzles(); startDrill(pickPuzzles(all, 5, theme), label || 'הפאזלים של היום'); }
    catch (e) { toast('הפאזלים לא נטענו — צריך חיבור לרשת פעם אחת'); }
  }
  function puzMove(m) {
    const it = drillItem(), p = drill.pos, uci = p.uci(m), san = p.san(m), want = it.line[drill.step];
    const q = p.clone(); q.make(m); const mate = q.status() === 'checkmate';
    sel = -1;
    if (uci === want || mate) {
      playSound(p, m); p.make(m); drill.last = uci; drill.step++; arrows = [];
      if (mate || drill.step >= it.line.length) return puzDone(true);
      drill.msg = `✅ <b>${sanH(san)}</b> — נכון! עכשיו היריב עונה…`; busy = true; renderAll();
      const ep = epoch;
      setTimeout(() => {
        if (ep !== epoch || !drill || drillItem() !== it) return;
        const r = p.parseUci(it.line[drill.step]); playSound(p, r); p.make(r); drill.last = it.line[drill.step]; drill.step++;
        busy = false; drill.msg = '✅ נכון. היריב ענה — <b>מה עכשיו?</b>'; renderAll();
      }, 650);
      return;
    }
    drill.tries++; drill.failed = true; arrows = [uciArrow(uci, 'red')];
    if (drill.tries >= 2) return puzShow();
    drill.msg = `${sanH(san)} — לא זה. ${drill.hint ? 'נסה שוב.' : 'נסה שוב, או קח רמז.'}`;
    renderAll();
  }
  function puzShow() {
    const it = drillItem(), p = drill.pos, ep = epoch; drill.failed = true; drill.state = 'playing'; busy = true;
    drill.msg = '👀 הנה הפתרון…'; renderAll();
    const stepOnce = () => {
      if (ep !== epoch || !drill || drillItem() !== it) return;
      if (drill.step >= it.line.length) { busy = false; return puzDone(false); }
      const u = it.line[drill.step], m = p.parseUci(u); const mine = drill.step % 2 === 0;
      arrows = mine ? [uciArrow(u, 'green')] : []; renderAll();
      setTimeout(() => { if (ep !== epoch || !drill || drillItem() !== it) return; playSound(p, m); p.make(m); drill.last = u; drill.step++; renderAll(); setTimeout(stepOnce, 500); }, mine ? 900 : 300);
    };
    setTimeout(stepOnce, 400);
  }
  function puzDone(solved) {
    const it = drillItem(), P = puzState(), clean = solved && !drill.failed;
    const score = clean ? (drill.hint ? 0.5 : 1) : 0;
    const exp = 1 / (1 + Math.pow(10, (it.rating - P.r) / 400)), K = P.n < 20 ? 32 : 16;
    const delta = drill.wp ? 0 : Math.round(K * (score - exp));
    if (!drill.wp) { P.r = clamp(P.r + delta, 400, 2400); P.n++; }
    if (!clean && !drill.wp) { const M = wpState().miss; if (!M.includes(it.pid) && !(P.wp && P.wp.set.includes(it.pid))) { M.push(it.pid); if (M.length > 40) M.shift(); } }
    { const h = P.hist || (P.hist = []), d0 = dayStr(0); if (h.length && h[h.length - 1][0] === d0) h[h.length - 1][1] = P.r; else h.push([d0, P.r]); if (h.length > 120) h.shift(); } if (clean) { if (!drill.wp) P.ok++; drill.solved++; }
    if (!drill.wp) { const x = P.th[it.main] || (P.th[it.main] = [0, 0]); x[1]++; if (clean) x[0]++; }
    P.done[it.pid] = 1;
    const d = dayStr(0);
    if (P.day !== d) { P.streak = P.day === dayStr(-1) ? (P.streak || 0) + 1 : 1; P.day = d; P.today = 0; }
    P.dayCount = d; if (!drill.wp) P.today = (P.today || 0) + 1;
    drill.state = clean ? 'right' : 'shown'; drill.delta = delta; busy = false;
    if (clean) drill.msg = `✅ <b>פתרת!</b>${drill.hint ? ' (עם רמז)' : ''}`;
    save(); renderAll();
  }
  function puzCard() {
    const it = drillItem(), N = drill.items.length, P = puzState(), T = PZ_THEME[it.main];
    let h = `<div class="card drill puz"><div class="ch"><span class="who">🧩 פאזל ${drill.k + 1}/${N}</span><span class="san">דירוג פאזלים <b>${P.r}</b>${P.streak ? ` · 🔥 ${P.streak}` : ''}</span><span class="spacer"></span><button class="btn ghost" data-act="dexit">✕ סיום</button></div>`;
    if (drill.state === 'ask' || drill.state === 'playing') {
      h += `<div class="oneline">${it.you === 0 ? '⚪ לבן' : '⚫ שחור'} משחק — <b>מצא את המהלך הכי חזק.</b> <span class="muted">(קושי ${it.rating})</span></div>`;
      if (drill.state === 'ask' && drill.step === 0 && !drill.msg) h += `<p class="small muted" style="margin:4px 0">היריב בדיוק שיחק (מסומן בצהוב). קודם שאל: יש לי <b>שח</b>? <b>הכאה</b>? <b>איום</b>?</p>`;
      if (drill.msg) h += `<div class="alert ${/לא זה/.test(drill.msg) ? 'dang' : 'hintbox'}">${drill.msg}</div>`;
      if (drill.hint >= 1) h += `<div class="alert hintbox">💡 <b>הנושא: ${T[0]}</b> — ${T[2]}</div>`;
      if (drill.hint >= 2) { const u = it.line[drill.step] || '', pc = drill.pos.b[E.nameSq(u.slice(0, 2))] & 7; if (u) h += `<div class="alert hintbox">💡 שחק עם ${C.DEF[pc]} שב-<bdi>${u.slice(0, 2)}</bdi>.</div>`; }
      if (drill.state === 'ask') h += `<div class="btnrow">${drill.hint < 2 ? `<button class="btn hint" data-act="dhint">💡 ${drill.hint ? 'עוד רמז' : 'רמז'}</button>` : ''}<button class="btn" data-act="dshow">👀 הראה פתרון</button></div>`;
    } else {
      h += drill.state === 'right' ? `<div class="alert book">${drill.msg} ${drill.wp ? '' : `<span class="pzd up">+${Math.max(0, drill.delta)}</span>`}</div>` : `<div class="alert dang">❌ הפעם לא. ${drill.wp ? '' : `<span class="pzd down">${drill.delta}</span>`} <span class="muted small">— זה בסדר, ככה לומדים לזהות את התבנית.</span></div>`;
      h += `<div class="alert teach">🧠 <b>הנושא: ${T[0]}</b><br>${T[2]}${learnChip(T[1])}</div>`;
      const st = P.th[it.main]; if (st && st[1] >= 2) h += `<p class="small muted" style="margin:4px 0">ב${T[0]} פתרת ${st[0]} מתוך ${st[1]}.${st[0] / st[1] < 0.5 ? ' המאמן יביא לך עוד כאלה.' : ''}</p>`;
      h += `<div class="btnrow"><button class="btn pri" data-act="dnext">${drill.k + 1 < N ? 'לפאזל הבא ›' : 'סיום'}</button><a class="btn ghost" href="https://lichess.org/training/${it.pid}" target="_blank" rel="noopener">↗ lichess</a></div>`;
    }
    return h + '</div>';
  }
  function puzInvite() {
    const P = puzState(), left = Math.max(0, 5 - (P.today || 0));
    return `<div class="alert pzinv">🧩 <b>${left ? `${left} פאזלים יומיים` : 'סיימת את הפאזלים של היום!'}</b>${P.streak ? ` · 🔥 רצף ${P.streak} ${P.streak === 1 ? 'יום' : 'ימים'}` : ''}<br><span class="small">${P.n ? puzSummary() : 'טקטיקה קצרה כל יום — ההרגל שהכי מקדם שחקנים ברמה 1000: מזלגות, ריתוקים, כלים תלויים ומטים.'}</span><div class="btnrow"><button class="btn${left ? ' pri' : ''}" data-act="puz">🧩 ${left ? 'לפאזלים' : 'עוד 5 פאזלים'}</button></div>${wpHtml()}</div>`;
  }
  function puzSummary() {
    const P = puzState(), rows = Object.entries(P.th).filter(([t]) => PZ_THEME[t]).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1]);
    return `🧩 דירוג פאזלים <b>${P.r}</b> · נפתרו ${P.ok}/${P.n}${rows.length ? '<br><span class="small muted">הכי קשה לך: ' + rows.slice(0, 2).map(([t, x]) => `${PZ_THEME[t][0]} (${x[0]}/${x[1]})`).join(', ') + '</span>' : ''}`;
  }
  // ================= score out of 10 (like a teacher's mark) =================
  function score10(n) {
    if (!n || !n.cls) return null;
    const a = Math.round((n.acc != null ? n.acc : 50) / 10);
    return { book: 10, best: 10, excellent: 9, good: clamp(a, 7, 8), inaccuracy: 6, mistake: clamp(a, 4, 5), blunder: clamp(a, 1, 3) }[n.cls];
  }
  const scorePill = n => { const s = score10(n); return s == null ? '' : `<span class="s10 c-${n.cls}"><b>${s}</b>/10</span>`; };

  // ================= mistake lab: stop, look several moves ahead, experiment on the board, then fix =================
  let lab = null;
  const PTS = [0, 1, 3, 3, 5, 9, 0];
  function matYou(p, you) { let s = 0; for (const q of p.pieces()) { const x = p.b[q]; s += ((x >> 3) === you ? 1 : -1) * PTS[x & 7]; } return s; }
  const mvNo = p => p.full + (p.side === 0 ? '.' : '…');
  async function openLab(i) {
    const m = G.moves[i], n = m && m.note;
    if (!n || drill) return;
    if (busy) { toast(botThinking ? 'רגע — המחשב חושב' : 'רגע — המאמן בודק'); return; }
    const before = posAt(i), best = (n.alts && n.alts[0]) || null;
    lab = { i, base: before.fen(), you: G.you, played: { uci: m.uci, san: m.san }, best: best ? { uci: best.uci, san: best.san } : null,
      lines: { bad: [m.uci], good: best ? [best.uci] : [] }, mode: 'bad', step: 0, free: [], auto: true, loading: true, id: ++reqId, fb: [], evalBase: findEvalAt(i - 1) };
    lens = null; preView = null; viewPly = null; sel = -1;
    document.body.classList.add('labbing');
    labSync(); renderAll(); window.scrollTo({ top: 0, behavior: 'smooth' });
    const id = lab.id, afterBad = before.clone(); afterBad.make(before.parseUci(m.uci));
    try {
      const rb = afterBad.status() === 'playing' ? await askFen(afterBad.fen(), { maxDepth: 12, timeMs: 1600 }) : null;
      const rg = best ? await askFen(before.fen(), { onlyUci: [best.uci], maxDepth: 12, timeMs: 1600 }) : null;
      if (!lab || lab.id !== id) return;
      const lb = rb && rb.lines[0], lg = rg && rg.lines[0];
      lab.lines.bad = [m.uci].concat(lb ? trimPv(afterBad.fen(), lb.pv, 7) : []);
      if (lg) lab.lines.good = trimPv(before.fen(), lg.pv, 8);
      lab.cp = { bad: lb ? -C.cpFromScore(lb.score) : afterBad.status() === 'checkmate' ? 10000 : 0, good: lg ? C.cpFromScore(lg.score) : null };
    } catch (e) { if (!lab || lab.id !== id) return; }
    lab.loading = false; lab.sum = labSummary();
    labSync(); renderAll();
  }
  // ▶ "show me": the line plays by itself, one move every ~2.4s (any tap on the controls stops it)
  let labTimer = 0;
  function labPlay(on) {
    clearTimeout(labTimer); if (!lab) return;
    lab.play = on && lab.mode !== 'free';
    if (lab.play) { if (lab.step >= labSeq().length) { lab.step = 0; labSync(); renderAll(); } labTimer = setTimeout(labTick, 700); }
    else renderTop();
  }
  function labTick() {
    if (!lab || !lab.play || lab.mode === 'free') return;
    const N = labSeq().length;
    if (lab.step < N) labStepTo(lab.step + 1, true);
    if (lab && lab.step < N) labTimer = setTimeout(labTick, 2400); else if (lab) { lab.play = false; renderTop(); }
  }
  // circles: red = your piece that can be taken for free, green = his piece you can take for free
  function labMarks(p) {
    const mine = p.side === lab.you, out = [];
    const myHang = mine ? C.dangerNow(p) : C.freeTargets(p), hisHang = mine ? C.freeTargets(p) : [];
    myHang.slice(0, 2).forEach(t => out.push({ sq: E.sqName(t.s), color: 'red' }));
    hisHang.slice(0, 1).forEach(t => out.push({ sq: E.sqName(t.s), color: 'green' }));
    return out;
  }
  // ================= 🧭 the strategy room: stop on your turn, see 3 plans as a tree on the board, play each one =================
  const TREE = { a: ['א', 'green'], b: ['ב', 'gold'], c: ['ג', 'purple'] };
  const PLAN_LS = { open: ['development', 'center', 'castling'], mid: ['plans-which-side', 'attack-the-king', 'piece-activity', 'open-files'], end: ['king-activity', 'passed-pawn', 'opposition', 'rook-behind-passer'] };
  async function openPlan() {
    if (!G || drill || lab || G.result) return;
    if (busy) { toast(botThinking ? 'רגע — המחשב חושב' : 'רגע — המאמן בודק'); return; }
    const n = G.moves.length, base = posAt(n);
    if (base.side !== G.you) { toast('חדר האסטרטגיה נפתח בתור שלך'); return; }
    clearView();
    const ph = phaseOf(base, n), R = C.strategy(base, { you: G.you, phase: ph, castled: c => castledAt(c, n) });
    lab = { kind: 'plan', i: n, base: base.fen(), you: G.you, played: null, best: null, lines: { a: [], b: [], c: [] }, titles: {}, mode: 'a', step: 0, free: [], auto: true,
      loading: true, id: ++reqId, fb: [], evalBase: n ? findEvalAt(n - 1) : 0, cp: {}, mate: {}, phase: ph, R };
    lens = null; preView = null; sel = -1;
    document.body.classList.add('labbing');
    labSync(); renderAll(); window.scrollTo({ top: 0, behavior: 'smooth' });
    const id = lab.id;
    try {
      const r = await askFen(base.fen(), { multiPV: 3, maxDepth: 12, timeMs: 2600 });
      if (!lab || lab.id !== id) return;
      r.lines.slice(0, 3).forEach((l, j) => { const k = 'abc'[j]; lab.lines[k] = trimPv(lab.base, l.pv, 8); lab.cp[k] = C.cpFromScore(l.score); lab.mate[k] = C.mateIn(l.score); });
    } catch (e) { if (!lab || lab.id !== id) return; }
    for (const k of 'abc') if (lab.lines[k].length) lab.titles[k] = planTitle(k);
    // same idea twice? tell them apart by the piece that starts it (in words, no squares)
    const withPiece = k => { const p = new E.Pos(lab.base), w = [];
      for (const u of lab.lines[k]) { const m = p.parseUci(u); if (!m) break; if (p.side === lab.you) { const t = p.b[E.mFrom(m)] & 7, fl = E.mFlag(m); w.push((fl & E.F_CASTLE) ? 'הצרחה' : PIECE_HE[t] + ((fl & E.F_CAP) ? ' לוקח' : '')); } p.make(m); if (w.length >= 2) break; }
      return w.join(' ואז '); };
    const cnt = {}; for (const k of 'abc') if (lab.titles[k]) cnt[lab.titles[k].t] = (cnt[lab.titles[k].t] || 0) + 1;
    const seen = {};
    for (const k of 'abc') { const T = lab.titles[k]; if (!T || cnt[T.t] < 2) continue; let x = T.t + ' · ' + withPiece(k); if (seen[x]) x += ' (דרך ' + (seen[x] + 1) + ')'; seen[T.t + ' · ' + withPiece(k)] = (seen[T.t + ' · ' + withPiece(k)] || 0) + 1; T.t = x; }
    if (lab.cp.a != null) lab.evalBase = (lab.you === 0 ? 1 : -1) * lab.cp.a;
    lab.loading = false; labSync(); renderAll();
  }
  // about n moves of a line — but never stop in the middle of an exchange or a check
  function trimPv(fen, pv, n) {
    const p = new E.Pos(fen), out = [];
    for (const u of pv) {
      const m = p.parseUci(u); if (!m) break;
      const cap = E.mFlag(m) & E.F_CAP; out.push(u); p.make(m);
      if ((out.length >= n && !cap && !p.inCheck()) || out.length >= n + 3) break;
    }
    return out;
  }
  // what a line is "about", from your moves in it
  function planTitle(k) {
    const seq = lab.lines[k], ph = lab.phase;
    if (lab.mate[k] > 0) return { t: `♚ מט בעוד ${lab.mate[k]}`, idea: 'רצף כפוי שנגמר במט. כל מהלך מכריח — שח, הכאה או איום שאין לו תשובה.' };
    const p = new E.Pos(lab.base), f = { cap: 0, chk: 0, king: 0, pawn: 0, castle: 0, dev: 0, rook: 0, mine: 0 };
    for (const u of seq) {
      const m = p.parseUci(u); if (!m) break;
      const mine = p.side === lab.you, t = p.b[E.mFrom(m)] & 7, fl = E.mFlag(m);
      if (mine) {
        if (fl & E.F_CAP) f.cap++;
        if (fl & E.F_CASTLE) { if (f.mine < 2) f.castle++; } else if (t === 6) f.king++;
        f.mine++;
        if (t === 1) f.pawn++; if (t === 4) f.rook++;
        if ((t === 2 || t === 3) && (E.mFrom(m) >> 4) === (lab.you ? 7 : 0)) f.dev++;
      }
      p.make(m); if (mine && p.inCheck()) f.chk++;
    }
    const mat = labStepNote(seq, seq.length).mat;
    // a bare king: the mating technique
    const b0 = new E.Pos(lab.base), m0 = b0.parseUci(seq[0]), t0 = b0.b[E.mFrom(m0)] & 7;
    if (b0.pieces(lab.you ^ 1).length === 1) {
      const heavy = b0.pieces(lab.you).some(q => [4, 5].includes(b0.b[q] & 7));
      if (heavy) return t0 === 6 ? { t: '👑 המלך בא לעזור', idea: 'לבד המלכה (או הצריח) לא יכולים לתת מט — המלך שלך חייב להתקרב ולשמור על המשבצות ליד מלך היריב.' }
        : { t: '📦 להקטין את הקופסה', idea: 'המלכה/הצריח סוגרים את מלך היריב בתוך "קופסה" שהולכת וקטנה, עד שהוא נדחק לשוליים. בלי שחים מיותרים — ותמיד לבדוק שיש לו מהלך (פט!).' };
    }
    // in the endgame the first move tells the story
    if (lab.phase === 'end' && t0 === 1) return { t: '🏃 רגלי להכתרה', idea: 'רגלי חופשי שמתקדם מכריח את היריב להקדיש כלי לעצור אותו. "רגלי חופשי צריך לדחוף" — עם המלך או הצריח מאחוריו.' };
    if (lab.phase === 'end' && t0 === 6) return { t: '👑 המלך נכנס למשחק', idea: 'בסיום המלך הוא כלי תוקף: הוא מתקרב לרגלים, אוכל רגלים חלשים ומלווה את הרגלי שלך להכתרה.' };
    if (mat >= 2 && f.cap) return { t: '⚔️ לזכות בחומר', idea: 'יש כאן טקטיקה שזוכה בחומר. לפני שלוקחים — סופרים: מה אני לוקח, מה הוא לוקח בחזרה.' };
    if (f.chk >= 2) return { t: '⚡ מתקפה על המלך', idea: 'שחים שמכריחים את המלך לזוז, ובסוף זכייה בחומר או מט. שחים הם המהלכים הכי כופים — בודקים אותם ראשונים.' };
    if (f.castle) return { t: '🏰 להצריח', idea: 'המלך עובר למקום בטוח והצריח נכנס למשחק. אחרי ההצרחה אפשר להתחיל תוכנית.' };
    if (f.dev >= 2 || (f.dev && ph === 'open')) return { t: '🐎 לפתח כלים', idea: 'כל כלי שיוצא מהשורה האחורית מוסיף כוח למרכז ומקרב את ההצרחה. מי שמפתח מהר — תוקף ראשון.' };
    if (ph === 'end' && f.king >= 2) return { t: '👑 המלך נכנס למשחק', idea: 'בסיום המלך הוא כלי תוקף: הוא מתקרב לרגלים, אוכל רגלים חלשים ומלווה את הרגלי שלך להכתרה.' };
    if (f.pawn >= 2) return ph === 'end' ? { t: '🏃 רגלי להכתרה', idea: 'רגלי חופשי שמתקדם מכריח את היריב להקדיש כלי לעצור אותו. "רגלי חופשי צריך לדחוף" — עם המלך או הצריח מאחוריו.' } : { t: '♟ פריצת רגלים', idea: 'דחיפת רגלים פותחת טורים ואלכסונים לכלים שלך ותופסת שטח בצד שבו אתה חזק.' };
    if (f.rook >= 2) return { t: '🏰 צריח פעיל', idea: 'צריח בטור פתוח או בשורה השביעית תוקף רגלים ולוחץ על המלך. צריח פסיבי הוא כמו כלי שלא קיים.' };
    if (f.cap) return { t: '⚔️ חילופים', idea: ph === 'end' || mat > 0 ? 'כשאתה מוביל — מחליפים כלים ומפשטים את העמדה.' : 'חילוף שמשנה את מבנה העמדה. שאל: הכלי שנשאר לי טוב יותר מהכלי שנשאר לו?' };
    const s = labStepNote(seq, 1);
    return { t: '♟ ' + pieceWord(s.san), idea: s.pts[0] ? shortT(s.pts[0].t) : 'משפר את העמדה צעד אחר צעד — הכלי הכי פחות פעיל נכנס למשחק.' };
  }
  function planHead() {
    const PN = Profile.PHASE_NAME, br = lab && !lab.loading && lab.mode !== 'free' && (lab.step || lab.map) && lab.titles[lab.mode];
    if (br) { const T = TREE[lab.mode]; return `<div class="th nowrap"><span class="tl t-${T[1]}">${T[0]}</span><b class="brt">${br.t.replace(/^\S+\s/, '')}</b><span class="spacer"></span><button class="hb" data-act="labx">✕ למשחק</button></div>`; }
    return `<div class="th nowrap"><span class="av">🧭</span><b>אסטרטגיה · ${PN[lab.phase]}</b><span class="spacer"></span><button class="hb" data-act="labx">✕ למשחק</button></div>`;
  }
  function planTabs() {
    const ks = ['a', 'b', 'c'].filter(k => lab.lines[k].length);
    return `<div class="tree row">${ks.map(k => { const p = new E.Pos(lab.base), m = p.parseUci(lab.lines[k][0]);
      return `<button class="br ${lab.mode === k && (lab.step || lab.map) ? 'on' : ''}" data-act="labgo:${k}" aria-label="תוכנית ${TREE[k][0]}: ${esc(lab.titles[k].t)}"><span class="tl t-${TREE[k][1]}">${TREE[k][0]}</span><small>${esc(lab.titles[k].t.replace(/^\S+\s/, ''))}</small></button>`; }).join('')}<button class="br ${lab.mode === 'free' ? 'on' : ''}" data-act="labmode:free"><span class="tl">🧪</span><small>נסה</small></button></div>`;
  }
  function planBody(tabs, nav) {
    const seq = labSeq(), N = seq.length, R = lab.R, ks = ['a', 'b', 'c'].filter(k => lab.lines[k].length);
    let h = '';
    if (lab.step === 0 && lab.map) {
      const T = TREE[lab.mode], TT = lab.titles[lab.mode];
      h += `<p class="tt small">🗺️ המספרים על הלוח: <span class="lg ${T[1]}">➜</span> אתה · <span class="lg blue">➜</span> המחשב</p>` + wordChips(seq, lineCol);
      h += `<p class="tt small">💡 ${TT.idea}</p>` + lineList(seq) + tabs;
      return h + nav;
    }
    if (lab.step === 0) {
      h += tabs;
      h += `<p class="tt small">🌳 <b>${ks.length} דרכים להמשיך</b> — החצים על הלוח. לחץ על ענף ותראה את כל התוכנית בחצים ממוספרים:</p>`;
      const said = new Set();
      h += `<div class="branches">${ks.map(k => { const T = lab.titles[k], again = said.has(T.idea); said.add(T.idea);
        return `<p><span class="tl t-${TREE[k][1]}">${TREE[k][0]}</span> <b>${T.t}</b> <span class="muted small">${C.evalWords(lab.cp[k] || 0)}</span><br><span class="small">${again ? 'אותו רעיון — בדרך אחרת.' : T.idea}</span></p>`; }).join('')}</div>`;
      const bare = new E.Pos(lab.base).pieces(lab.you ^ 1).length === 1;
      h += `<p class="tt">🎯 <b>${bare ? 'למלך שלו לא נשארו כלים — יש לך מט! דוחקים אותו לשוליים ומביאים את המלך שלך.' : bt(R.line)}</b></p>`;
      const pr = (R.plan || []).slice(0, 3);
      if (pr.length) h += `<div class="sumbox"><p><b>📋 העקרונות בעמדה הזאת:</b></p>${pr.map(x => `<p>• ${x.t}${LS[x.c] ? ` <button class="lk" data-l="${x.c}">📚 דוגמה</button>` : ''}</p>`).join('')}</div>`;
      let ids = PLAN_LS[lab.phase].slice();
      const base = new E.Pos(lab.base), them = base.pieces(lab.you ^ 1);
      if (lab.phase === 'end' && them.length === 1) ids = base.pieces(lab.you).some(q => (base.b[q] & 7) === 5) ? ['kq-vs-k', 'stalemate'] : ['kr-vs-k', 'opposition'];
      ids = ids.filter(id => LS[id] && !pr.some(x => x.c === id)).slice(0, 3);
      h += `<div class="qs">${lab.phase === 'open' ? `<button class="q" data-sheet="open">📖 התוכנית של הפתיחה</button>` : ''}${ids.map(id => `<button class="q" data-l="${id}">📚 ${esc(LS[id].t)}</button>`).join('')}</div>`;
    } else {
      const s = labStepNote(seq, lab.step), T = TREE[lab.mode];
      const mk = marks.some(x => x.color === 'red') ? `⭕ <b style="color:var(--bad)">אדום</b> = כלי שלך בסכנה. ` : '';
      h += `<p class="tt step"><b class="say">${s.mine ? '👤 אתה' : '🤖 המחשב'}: ${pieceWord(s.san)}</b><br>${s.pts[0] ? noCoords(shortT(s.pts[0].t)) : ''}</p><p class="tt small">${mk}⚖️ חומר: ${fmtMat(s.mat)}${lab.step < N ? ` · <span class="lg ${lineCol(lab.step, !s.mine)}">➜${lab.step + 1}</span> המהלך הבא` : ''}</p>`;
      if (lab.step === N) h += `<div class="sumbox"><p>📍 <b>בסוף הענף:</b> ${C.evalWords(lab.cp[lab.mode] || 0)} · חומר ${fmtMat(s.mat)}</p><p>💡 <b>הרעיון:</b> ${lab.titles[lab.mode].idea}</p><p>🧪 רוצה לבדוק רעיון משלך? פשוט הזז כלי על הלוח.</p></div>`;
      h += tabs;
      h += wordChips(seq);
    }
    return h + nav;
  }
  function treeArrows() { return ['a', 'b', 'c'].filter(k => lab.lines[k].length).map(k => Object.assign(uciArrow(lab.lines[k][0], TREE[k][1]), { label: TREE[k][0] })); }
  // the line as numbered arrows on the board — no animation, you read it like a map
  function lineCol(j, mine) { return lab.kind === 'plan' ? (mine ? TREE[lab.mode][1] : 'blue') : lab.mode === 'bad' && j === 0 ? 'red' : mine ? (lab.mode === 'good' ? 'green' : 'gold') : 'blue'; }
  function lineArrows(seq, from, n) {
    const p = labPosAt(seq, from), out = [];
    for (let j = from; j < Math.min(seq.length, from + n); j++) {
      const m = p.parseUci(seq[j]); if (!m) break;
      out.push(Object.assign(uciArrow(seq[j], lineCol(j, p.side === lab.you)), { label: String(j + 1), op: j === from || from === 0 ? 1 : 0.45 }));
      p.make(m);
    }
    return out;
  }
  // the same line in words: one tappable row per move
  function lineList(seq) {
    return `<div class="slist">${seq.map((u, j) => { const s = labStepNote(seq, j + 1), t = s.pts[0] ? noCoords(shortT(s.pts[0].t)) : '';
      return `<button class="srow ${s.mine ? 'me' : 'it'} ${lab.step === j + 1 ? 'on' : ''}" data-act="labstep:${j + 1}"><span class="sn a-${lineCol(j, s.mine)}">${j + 1}</span><span class="sw"><b>${s.mine ? '👤 אתה' : '🤖 המחשב'}: ${pieceWord(s.san)}</b>${t ? `<small>${t}</small>` : ''}</span></button>`; }).join('')}</div>`;
  }
  // compact move chips without notation: number + piece
  const PIECE_HE = { 1: 'רגלי', 2: 'פרש', 3: 'רץ', 4: 'צריח', 5: 'מלכה', 6: 'מלך' };
  const GLY = { 1: '♟', 2: '♞', 3: '♝', 4: '♜', 5: '♛', 6: '♚' };
  function wordChips(seq, colOf) {
    const p = new E.Pos(lab.base), out = [];
    seq.forEach((u, k) => { const m = p.parseUci(u), t = p.b[E.mFrom(m)] & 7, cap = E.mFlag(m) & E.F_CAP, mine = p.side === lab.you;
      out.push(`<button class="lc ${k + 1 === lab.step ? 'on' : ''} ${mine ? 'me' : 'it'}" data-act="labstep:${k + 1}" aria-label="מהלך ${k + 1}: ${mine ? 'אתה' : 'המחשב'} — ${pieceWord(p.san(m))}">${colOf ? `<span class="sn a-${colOf(k, mine)}">${k + 1}</span>` : k + 1 + ' '}${GLY[t]}${cap ? '×' : ''}</button>`); p.make(m); });
    return `<div class="lchips">${out.join('')}</div>`;
  }
  function labSeq() { return lab.mode === 'free' ? lab.free : lab.lines[lab.mode]; }
  function labPosAt(seq, k) { const p = new E.Pos(lab.base); for (let j = 0; j < k; j++) p.make(p.parseUci(seq[j])); return p; }
  function labSync() {
    const seq = labSeq();
    lab.step = clamp(lab.step, 0, seq.length);
    lab.pos = labPosAt(seq, lab.step);
    lab.last = lab.step ? seq[lab.step - 1] : (lab.i ? G.moves[lab.i - 1].uci : null);
    arrows = []; marks = [];
    if (lab.mode !== 'free' && lab.step < seq.length && !lab.loading) {
      arrows = lab.kind === 'plan' && lab.step === 0 && !lab.map ? treeArrows() : lineArrows(seq, lab.step, lab.step === 0 ? 6 : 2);
    }
    if (lab.mode !== 'free' && !lab.loading && lab.step > 0) marks = labMarks(lab.pos);
    if (lab.mode !== 'free') lab.evalW = lab.step === 0 ? lab.evalBase : lab.cp && lab.step === seq.length && lab.cp[lab.mode] != null ? (lab.you === 0 ? 1 : -1) * lab.cp[lab.mode] : lab.evalW;
    if (lab.mode === 'free' && lab.step === 0 && lab.kind === 'plan') arrows = lab.loading ? [] : treeArrows();
    else if (lab.mode === 'free' && lab.step === 0) arrows = [uciArrow(lab.played.uci, 'red')].concat(lab.best ? [uciArrow(lab.best.uci, 'green')] : []);
  }
  // what one move of a line did, in words
  function labStepNote(seq, k) {
    const p = labPosAt(seq, k - 1), m = p.parseUci(seq[k - 1]), mine = p.side === lab.you;
    const d = C.describeMove(p, m, { who: mine ? 'you' : 'it' });
    const after = p.clone(); after.make(m);
    return { no: mvNo(p), san: p.san(m), mine, cap: (E.mFlag(m) & E.F_CAP) ? ((E.mFlag(m) & E.F_EP) ? 1 : p.b[E.mTo(m)] & 7) : 0, pts: d.pts, mat: matYou(after, lab.you) - matYou(new E.Pos(lab.base), lab.you), check: after.inCheck(), mate: after.status() === 'checkmate' };
  }
  const fmtMat = d => d > 0 ? `<b class="up">+${d}</b> בשבילך` : d < 0 ? `<b class="down">${d}</b> (אתה בפיגור)` : 'שווה';
  function ledger(seq) {
    const you = [], it = [];
    for (let k = 1; k <= seq.length; k++) { const s = labStepNote(seq, k); if (s.cap) (s.mine ? you : it).push(C.NAME[s.cap]); }
    const end = seq.length ? labStepNote(seq, seq.length).mat : 0;
    return { you, it, end };
  }
  function labSummary() {
    const n = G.moves[lab.i].note, out = [], bad = lab.lines.bad, good = lab.lines.good;
    const LB = ledger(bad), LG = good.length ? ledger(good) : null;
    const keys = [];        // the reasons found, most important first (for the "why was it a mistake?" question)
    // 1. the computer had just captured — recapture first
    const prev = lab.i > 0 ? G.moves[lab.i - 1] : null;
    if (prev && prev.by === 'it' && /x/.test(prev.san) && lab.best && lab.best.uci.slice(2, 4) === prev.uci.slice(2, 4) && /x/.test(lab.best.san))
      keys.push('recap'), out.push(`🔄 <b>המחשב בדיוק לקח לך כלי</b> (${sanH(prev.san)}). השאלה הראשונה אחרי הכאה: <b>אפשר להחזיר?</b> ${sanH(lab.best.san)} היה מחזיר את החומר.`);
    // 2. something of yours was already under attack — and your move didn't deal with it
    const base = new E.Pos(lab.base), dz = C.dangerNow(base).sort((a, b) => b.g - a.g);
    if (dz.length) {
      const d0 = dz[0], after1 = labPosAt(bad, 1);
      const still = C.freeTargets(after1).some(t => t.s === d0.s); // after your move it can still be taken
      const att = base.clone(); att.makeNull(); const by = att.attackers(d0.s, base.side ^ 1)[0];
      if (still && labStepNote(bad, 1).mat >= 0) keys.push('hang'), out.push(`⚠️ <b>מה שלא ראית:</b> על ${d0.name} שלך <b>כבר הייתה התקפה</b>${by != null ? ` (של ${C.pdesc(base, by)})` : ''} — והמהלך שלך לא טיפל בזה. השאלה הראשונה בכל תור: <b>מה המחשב מאיים עכשיו?</b>`);
    }
    // 3. the reply you didn't see
    if (bad.length > 1) {
      const r = labStepNote(bad, 2), t = r.pts[0] ? r.pts[0].t : '';
      out.push(`🎯 <b>התשובה שלא חישבת:</b> ${sanH(r.no + r.san)}${t ? ' — ' + t : ''}`);
    }
    // 3. a check that achieves nothing / a greedy capture
    if (/\+/.test(lab.played.san) && !/#/.test(lab.played.san)) keys.push('check'), out.push(`⚡ <b>שח זה לא אוטומטית טוב.</b> אחרי השח המחשב פשוט מגן — ושאל: מה השגתי? האם הכלי שלי נשאר במקום טוב?`);
    const myCap = labStepNote(bad, 1).cap;
    if (myCap && LG && LG.end > LB.end) keys.splice(keys.includes('recap') || keys.includes('hang') ? 1 : 0, 0, 'greedy'), out.push(`🍬 <b>לקחת ${C.NAME[myCap]}</b> — אבל זה עלה יותר ממה שזה הרוויח. לפני שלוקחים: מה קורה אחרי שאני לוקח?`);
    // 4. where it goes wrong, and how deep
    let lossAt = -1; const m1 = labStepNote(bad, 1).mat;
    for (let k = 2; k <= bad.length; k++) if (labStepNote(bad, k).mat < Math.min(m1, 0) - 0) { lossAt = k; break; }
    // the biggest single loss along the line
    let big = null, prevMat = m1;
    for (let k = 2; k <= bad.length; k++) { const st = labStepNote(bad, k); if (!st.mine && st.cap && (!big || PTS[st.cap] > PTS[big.cap])) big = Object.assign({ k }, st); prevMat = st.mat; }
    if (big && PTS[big.cap] >= 3) out.push(`💥 <b>המכה הגדולה:</b> ${sanH(big.no + big.san)} — המחשב לוקח לך <b>${C.NAME[big.cap]}</b> (${PTS[big.cap]} נקודות), ${big.k - 1} חצאי-מהלכים אחרי המהלך שלך.`);
    if (lossAt > 0 && !(big && big.k === lossAt && PTS[big.cap] >= 3)) { const s = labStepNote(bad, lossAt); out.push(`📉 <b>איפה זה נשבר:</b> ${lossAt} חצאי-מהלכים אחרי המהלך שלך (${sanH(s.no + s.san)}) — ${s.mine ? 'אתה' : 'המחשב'} ${s.cap ? `לוקח ${C.NAME[s.cap]}` : 'משיג יתרון'}. ${lossAt >= 4 ? 'זה עמוק — לכן לא ראית. ' : ''}ברמה שלך כדאי לחשב לפחות 3 צעדים: <b>אני → הוא → אני</b>.`); }
    // 5. the bottom line
    const ev = cp => cp == null ? '' : ` · ${C.evalWords(cp)}`;
    let bl = `⚖️ <b>החשבון בסוף:</b><br>❌ אחרי ${sanH(lab.played.san)}: חומר ${fmtMat(LB.end)}${ev(lab.cp && lab.cp.bad)}`;
    if (LG) bl += `<br>✅ אחרי ${sanH(lab.best.san)}: חומר ${fmtMat(LG.end)}${ev(lab.cp && lab.cp.good)}`;
    out.push(bl);
    if (n.why && n.why[0] && !out.some(x => x.includes('התשובה'))) out.unshift(`❌ ${n.why[0].t}`);
    keys.push('reply'); lab.why = keys[0]; lab.whys = keys;
    out.push(`🧠 <b>בפעם הבאה, לפני שאתה זז:</b> (1) מה המחשב בדיוק עשה — לקח? איים? (2) מה הוא יענה על המהלך שלי — שח, הכאה, איום? (3) מי יותר חומר אחרי 3 מהלכים?`);
    return out;
  }
  // Self-explanation (de Bruin et al. 2007: explaining the move, not just seeing it, is what builds understanding):
  // before the summary, you say in your own words — by choosing — why it was a mistake.
  const WHY = {
    hang: ['🛡 משהו שלי כבר היה מותקף ולא טיפלתי', 'כלי שלך כבר היה מותקף — והמהלך שלך לא הציל אותו.'],
    reply: ['🔮 לא בדקתי מה הוא יענה', 'לא בדקת מה המחשב יענה על המהלך שלך.'],
    recap: ['🔄 לא החזרתי את הכלי שהוא לקח', 'המחשב בדיוק לקח — והיה אפשר להחזיר.'],
    greedy: ['🍬 לקחתי בלי לבדוק מה קורה אחרי', 'לקחת כלי — אבל לא בדקת מה קורה אחרי שאתה לוקח.'],
    check: ['⚡ נתתי שח שלא משיג כלום', 'השח לא השיג כלום — המחשב פשוט הגן ונשאר עם יתרון.'],
  };
  function whyQuiz() {
    const opts = [lab.why, ...['hang', 'reply', 'greedy', 'check', 'recap'].filter(k => k !== lab.why)].slice(0, 4);
    const r = lab.id % 4, mix = opts.slice(r).concat(opts.slice(0, r)); // stable order for this lab, the answer not always first
    return `<div class="sumbox ask"><p>✍️ <b>רגע לפני הסיכום — במילים שלך:</b> למה ${sanH(lab.played.san)} הייתה טעות?</p><div class="qs">${mix.map(k => `<button class="q" data-act="labwhy:${k}">${WHY[k][0]}</button>`).join('')}<button class="q ghost" data-act="labwhy:skip">דלג ›</button></div></div>`;
  }
  function whyVerdict() {
    if (lab.guess === 'skip') return '';
    if (lab.guess === lab.why) return `<p class="tt verdict ok">✅ <b>בדיוק!</b> זיהית את הטעות בעצמך — ככה זה נזכר.</p>`;
    if ((lab.whys || []).includes(lab.guess)) return `<p class="tt verdict ok">✅ <b>נכון, גם זה.</b> והעיקר: ${WHY[lab.why][1]}</p>`;
    return `<p class="tt verdict">🤔 <b>לא בדיוק.</b> הסיבה העיקרית: ${WHY[lab.why][1]}</p>`;
  }
  function labStepTo(k, auto) {
    if (!lab || lab.busy) return;
    if (!auto && lab.play) { lab.play = false; clearTimeout(labTimer); }
    const seq = labSeq();
    if (lab.mode !== 'free' && k === lab.step + 1 && k <= seq.length) { const p = labPosAt(seq, lab.step); playSound(p, p.parseUci(seq[lab.step])); }
    lab.step = k; labSync(); renderAll(true);
  }
  function labMode(md) {
    if (!lab) return;
    if (lab.play) { lab.play = false; clearTimeout(labTimer); }
    lab.mode = md; lab.map = false; lab.step = md === 'free' ? lab.free.length : 0;
    if (md === 'free' && !lab.free.length) lab.fb = [];
    labSync(); renderAll();
  }
  async function labMove(m) {
    if (!lab || lab.busy || lab.loading) return;
    const p = lab.pos, u = p.uci(m), san = p.san(m), mover = p.side;
    if (lab.mode !== 'free') { lab.free = labSeq().slice(0, lab.step); lab.fb = []; lab.mode = 'free'; }
    else lab.free = lab.free.slice(0, lab.step);
    sel = -1; playSound(p, m);
    const before = p.clone();
    lab.free.push(u); lab.step = lab.free.length; labSync();
    lab.busy = true; lab.fb.push({ san: mvNo(before) + san, mine: mover === lab.you, wait: true });
    renderAll(true);
    const id = lab.id;
    try {
      // judge the move against the best move from the same position (same scale as in the game)
      const r0 = await askFen(before.fen(), { maxDepth: 9, timeMs: 900, multiPV: 1 });
      const r1 = lab.pos.status() === 'playing' ? await askFen(lab.pos.fen(), { maxDepth: 9, timeMs: 900 }) : null;
      if (!lab || lab.id !== id) return;
      const bestCp = C.cpFromScore(r0.lines[0].score), bestSan = r0.lines[0].san;
      const st = lab.pos.status();
      const mvCp = st === 'checkmate' ? 10000 : st !== 'playing' ? 0 : -C.cpFromScore(r1.lines[0].score);
      const cls = C.classify(bestCp, mvCp, bestSan === san);
      const f = lab.fb[lab.fb.length - 1];
      Object.assign(f, { wait: false, cls: cls.k, acc: Math.round(cls.acc), best: bestSan === san ? null : bestSan, words: C.evalWords(mover === lab.you ? mvCp : -mvCp) });
      lab.evalW = (lab.pos.side === 0 ? 1 : -1) * (r1 ? C.cpFromScore(r1.lines[0].score) : 0);
      lab.busy = false; renderAll();
      if (lab.auto && r1 && lab.pos.side !== lab.you) {
        await sleep(450); if (!lab || lab.id !== id) return;
        const rep = r1.lines[0], rm = lab.pos.parseUci(rep.uci), d = C.describeMove(lab.pos, rm, { who: 'it' });
        playSound(lab.pos, rm);
        lab.fb.push({ san: mvNo(lab.pos) + rep.san, mine: false, bot: true, t: d.pts[0] ? d.pts[0].t : '' });
        lab.free.push(rep.uci); lab.step = lab.free.length; labSync(); renderAll(true);
      }
    } catch (e) { if (lab && lab.id === id) { lab.busy = false; renderAll(); } }
  }
  function exitLab() { clearTimeout(labTimer); lab = null; arrows = []; marks = []; sel = -1; document.body.classList.remove('labbing'); }
  function labAction(a) {
    if (!lab && a !== 'labopen') return;
    const [k, v] = a.split(':');
    if (k === 'labx') { exitLab(); if (rv && G.result) return rvGo(rv.i); renderAll(); return; }
    if (k === 'labmode') return labMode(v);
    if (k === 'labstep') return labStepTo(+v);
    if (k === 'labplay') return labPlay(!lab.play);
    if (k === 'labgo') { labMode(v); lab.map = true; labSync(); renderAll(); return; }
    if (k === 'labtree') { lab.map = false; lab.step = 0; labSync(); renderAll(); return; }
    if (k === 'labprev') return labStepTo(lab.step - 1);
    if (k === 'labnext') return labStepTo(lab.step + 1);
    if (k === 'labreset') { lab.free = []; lab.fb = []; lab.mode = 'free'; lab.step = 0; labSync(); renderAll(); return; }
    if (k === 'labwhy') {
      lab.guess = v;
      if (v !== 'skip') { const w = S.why || (S.why = {}); const e = w[lab.why] || (w[lab.why] = [0, 0]); e[1]++; if ((lab.whys || []).includes(v)) e[0]++; save(); }
      renderAll(); return;
    }
    if (k === 'labauto') { lab.auto = !lab.auto; renderAll(); return; }
    if (k === 'labfix') {
      const i = lab.i; exitLab(); G.pause = null;
      let guard = 40; while (G.moves.length > i && guard--) undo();
      toast('חזרת לנקודת הטעות — עכשיו שחק את המהלך הנכון'); window.scrollTo({ top: 0, behavior: 'smooth' }); return;
    }
    if (k === 'labcont') { const wasPause = G.pause === lab.i; exitLab(); if (wasPause) { G.pause = null; clearView(); save(); renderAll(); botTurn(); } else { clearView(); renderAll(); } return; }
  }
  function labTop() {
    const plan = lab.kind === 'plan';
    if (plan && lab.loading) return planHead() + `<div class="thinking"><span class="spin"></span>המאמן בונה 3 תוכניות אפשריות…</div>`;
    const n = plan ? null : G.moves[lab.i].note, c = plan ? null : C.CLS[n.cls] || { label: '' };
    if (plan && lab.mode !== 'free') {
      const N = labSeq().length;
      const nav = lab.step === 0 && !lab.map ? '' : `<div class="lnav"><button class="hb" data-act="labtree">🌳 עץ</button><button class="hb ${lab.step ? '' : 'on'}" data-act="labstep:0">🗺️ הכל</button><button class="hb big" data-act="labprev" ${lab.step ? '' : 'disabled'} aria-label="מהלך אחורה">◀</button><span class="muted small">${lab.step}/${N}</span><button class="hb big" data-act="labnext" ${lab.step < N ? '' : 'disabled'} aria-label="מהלך קדימה">▶</button></div>`;
      return planHead() + planBody(planTabs(), nav);
    }
    if (plan) return labFree(planHead(), planTabs());
    let h = `<div class="th nowrap"><b>${pieceWord(lab.played.san)}</b> ${scorePill(n)}<span class="spacer"></span>${G.result ? `<button class="hb" data-act="labx">↩ לסקירה</button>` : `<button class="hb fix" data-act="labfix">🔁 תקן</button><button class="hb" data-act="labcont">▶ ${G.pause === lab.i ? 'המשך' : 'למשחק'}</button><button class="hb" data-act="labx" aria-label="סגירת המעבדה">✕</button>`}</div>`;
    let tabs = `<div class="seg3"><button class="${lab.mode === 'bad' ? 'on' : ''}" data-act="labmode:bad">❌ מה ששיחקת</button>${lab.best ? `<button class="${lab.mode === 'good' ? 'on' : ''}" data-act="labmode:good">✅ מה היה עדיף</button>` : ''}<button class="${lab.mode === 'free' ? 'on' : ''}" data-act="labmode:free">🧪 נסה</button></div>`;
    if (lab.loading) return h + tabs + `<div class="thinking"><span class="spin"></span>המאמן מחשב כמה מהלכים קדימה…</div>`;
    if (lab.mode !== 'free') {
      const seq = labSeq(), N = seq.length;
      const nav = `<div class="lnav"><button class="hb ${lab.step ? '' : 'on'}" data-act="labstep:0">🗺️ הכל</button><button class="hb big" data-act="labprev" ${lab.step ? '' : 'disabled'} aria-label="מהלך אחורה">◀</button><span class="muted small">${lab.step}/${N}</span><button class="hb big" data-act="labnext" ${lab.step < N ? '' : 'disabled'} aria-label="מהלך קדימה">▶</button><button class="hb" data-act="labstep:${N}">⏭ סיכום</button></div>`;
      if (lab.step === 0) h += (lab.mode === 'bad'
        ? `<p class="tt small">🗺️ <b>כל ההמשך על הלוח</b> — עקוב אחרי המספרים: <span class="lg red">➜1</span> המהלך שלך${seq[1] ? ` · <span class="lg blue">➜2</span> התשובה שלא ראית` : ''}. לחץ על מהלך כדי לעצור עליו:</p>`
        : `<p class="tt small">🗺️ <b>ככה זה היה נראה</b> עם <span class="lg green">➜1</span> המהלך העדיף. לחץ על מהלך כדי לעצור עליו:</p>`) + wordChips(seq, lineCol) + lineList(seq);
      else {
        const s = labStepNote(seq, lab.step);
        const key = lab.mode === 'bad' && lab.step === 2 ? '<span class="key">🎯 זה המהלך שלא ראית</span><br>' : '';
        const mk = marks.some(x => x.color === 'red') ? `<span class="small">⭕ <b style="color:var(--bad)">עיגול אדום</b> = כלי שלך שאפשר לקחת בחינם.</span> ` : '';
        h += `<p class="tt step">${key}<b class="say">${s.mine ? '👤 אתה' : '🤖 המחשב'}: ${pieceWord(s.san)}</b><br>${s.pts[0] ? noCoords(shortT(s.pts[0].t)) : (s.mine ? 'מהלך שלך.' : 'תשובת המחשב.')}</p><p class="tt small">${mk}⚖️ חומר: ${fmtMat(s.mat)}${lab.step < N ? ` · <span class="lg ${lineCol(lab.step, !s.mine)}">➜${lab.step + 1}</span> המהלך הבא` : ''}</p>`;
        if (lab.step === N && lab.mode === 'bad' && !lab.guess) h += noCoords(whyQuiz());
        else if (lab.step === N) h += (lab.guess && lab.mode === 'bad' ? whyVerdict() : '') + `<div class="sumbox">${lab.sum.map(t => `<p>${noCoords(t)}</p>`).join('')}</div>`;
      }
      h += tabs + (lab.step ? wordChips(seq) : '') + nav;
    } else return labFree(h, tabs);
    return h;
  }
  function labFree(h, tabs) {
    {
      h += tabs + `<div class="lnav"><button class="hb" data-act="labreset">↩ ${lab.kind === 'plan' ? 'להתחלה' : 'לנקודת הטעות'}</button><button class="hb" data-act="labprev" ${lab.step ? '' : 'disabled'}>◀</button><button class="hb" data-act="labauto">${lab.auto ? '🤖 המחשב עונה ✓' : '🤖 לא עונה'}</button></div>`;
      if (lab.step === 0 && !lab.fb.length && lab.kind === 'plan') h += `<p class="tt">🧪 <b>שחק כאן חופשי</b> מהעמדה של עכשיו — זה לא נכנס למשחק. המחשב עונה, ואני נותן ציון מ-10 לכל מהלך שלך. החצים: התוכניות א׳ ב׳ ג׳.</p>`;
      else if (lab.step === 0 && !lab.fb.length) h += `<p class="tt">🧪 <b>שחק כאן חופשי</b> — זה לא נכנס למשחק. אדום = מה ששיחקת, ירוק = הכי טוב. נסה מהלך ותראה מה קורה (וכמה הוא שווה מתוך 10).</p>`;
      const fb = lab.fb.slice(-4).reverse();
      if (fb.length) h += `<div class="fb">${fb.map(f => f.wait ? `<p>${sanH(f.san)} <span class="spin"></span></p>` : f.bot ? `<p>🤖 ${sanH(f.san)} — ${f.t || 'המחשב עונה.'}</p>` : `<p>${f.cls ? `<span class="s10 c-${f.cls}"><b>${score10({ cls: f.cls, acc: f.acc })}</b>/10</span> ` : ''}${sanH(f.san)} ${f.cls ? `<span class="lbl c-${f.cls}">${C.CLS[f.cls].label}</span>` : ''}${f.best ? ` · עדיף ${sanH(f.best)}` : ''} <span class="small muted">${f.words || ''}</span></p>`).join('')}</div>`;
    }
    return h;
  }


  // ================= 🎬 game review (like chess.com): the whole game again — on the board, with arrows and words, no notation =================
  let rv = null, rvTimer = 0;
  const BADC = ['inaccuracy', 'mistake', 'blunder'];
  const isBadAt = i => { const m = G.moves[i], n = m && m.note; return !!(m && m.by === 'you' && n && (BADC.includes(n.cls) || (n.flags && n.flags.tactic === 'missed'))); };
  const isKeyAt = i => { const m = G.moves[i], n = m && m.note; return !!(m && m.by === 'you' && n && (isBadAt(i) || (n.flags && n.flags.tactic === 'found'))); };
  // a move in words, no squares: "הפרש לוקח, עם שח"
  function pieceWord(san) {
    san = String(san).replace(/^\d+(\.|…)+/, '').trim();
    if (/^O-O-O/.test(san)) return 'הצרחה ארוכה';
    if (/^O-O/.test(san)) return 'הצרחה';
    const p = /^[NBRQK]/.test(san) ? PNAME[san[0]] : 'רגלי';
    return p + (san.includes('x') ? ' לוקח' : ' זז') + (/=/.test(san) ? ' והופך למלכה' : '') + (san.includes('#') ? ' — מט!' : san.includes('+') ? ', עם שח' : '');
  }
  // coach sentences without coordinates: the board shows where
  function noCoords(h) {
    return String(h || '')
      .replace(/(ב|ל|מ)-<bdi[^>]*>([^<]+)<\/bdi>/g, (_, pre, x) => /^[a-h][1-8]$/.test(x.trim()) ? '' : ': ' + pieceWord(x))
      .replace(/<bdi[^>]*>([^<]+)<\/bdi>/g, (_, x) => /^[a-h][1-8]$/.test(x.trim()) || /^[a-h](, ?[a-h])*$/.test(x.trim()) ? '' : pieceWord(x))
      .replace(/ ?(ב|ל|מ)-[a-h][1-8]/g, '').replace(/\b[a-h][1-8]\b/g, '').replace(/\b[NBRQK]?[a-h]?x?[a-h][1-8][+#]?/g, '')
      .replace(/\(\s*\d+\s*\)/g, '').replace(/\(\s*\)/g, '').replace(/\s+([,.):])/g, '$1').replace(/:\s*,/g, ':').replace(/\s{2,}/g, ' ').trim();
  }
  function rvEval(i) { const e = i < 0 ? 0 : findEvalAt(i); return e == null ? 0 : G.you === 0 ? e : -e; }
  // the advantage graph: up = you are better. Dots = the moments that matter (tap to jump)
  function rvGraph(h0) {
    const n = G.moves.length, H = h0 || 46, y = cp => 50 - 46 * Math.tanh(cp / 500);
    const pts = [[0, 50]]; for (let i = 0; i < n; i++) pts.push([(i + 1) / n * 100, y(rvEval(i))]);
    const line = pts.map(p => p[0].toFixed(2) + ',' + p[1].toFixed(2)).join(' ');
    const area = `M0,50 L${line.replace(/ /g, ' L')} L100,50 Z`;
    const cur = rv && rv.i != null ? (rv.i + 1) / n * 100 : null;
    const dots = []; for (let i = 0; i < n; i++) if (isKeyAt(i)) { const c = G.moves[i].note.cls, k = isBadAt(i) ? (BADC.includes(c) ? c : 'mistake') : 'best';
      dots.push(`<button class="rvd c-${k} ${rv && rv.i === i ? 'on' : ''}" style="left:${((i + 1) / n * 100).toFixed(1)}%;top:${y(rvEval(i)).toFixed(1)}%" data-act="rvgo:${i}" aria-label="${isBadAt(i) ? 'טעות' : 'מהלך מצוין'} — לחץ כדי לראות">${C.CLS[k].sym}</button>`); }
    return `<div class="rvg" style="height:${H}px" data-graph="1"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="100" fill="#403d39"/><rect width="100" height="50" fill="#4a4743"/><path d="${area}" fill="rgba(232,239,233,.85)"/><line x1="0" y1="50" x2="100" y2="50" stroke="#5c7a68" stroke-width=".6" vector-effect="non-scaling-stroke"/>${cur != null ? `<line x1="${cur}" y1="0" x2="${cur}" y2="100" stroke="#ffd35a" stroke-width="2" vector-effect="non-scaling-stroke"/>` : ''}</svg>${dots.join('')}<span class="rvl up">▲ אתה טוב</span><span class="rvl dn">▼ המחשב טוב</span></div>`;
  }
  function rvStart(play) {
    rv = { i: -1, play: false }; topBig = true;
    document.body.classList.add('reviewing'); navLabel(true);
    rvGo(-1); layout(); renderTop(); // measure with the graph bar in place window.scrollTo({ top: 0, behavior: 'smooth' });
    if (play) rvPlay(true);
  }
  function rvExit() { rvStop(); rv = null; topBig = false; document.body.classList.remove('reviewing'); navLabel(false); layout(); clearView(); renderAll(); }
  function navLabel(on) { const s = document.querySelector('#navNext small'), l = document.querySelector('#navLast small'); if (s) s.textContent = on ? 'הבא' : 'קדימה'; if (l) l.textContent = on ? 'רגע חשוב' : 'עכשיו'; }
  function rvStop() { clearTimeout(rvTimer); if (rv) rv.play = false; }
  function rvGo(i, auto) {
    if (!rv || !G) return;
    if (!auto) rvStop();
    const n = G.moves.length; i = clamp(i, -1, n - 1);
    clearView(); rv.i = i; rv.alt = false; topBig = i < 0;
    if (i < 0) viewPly = -1;
    else {
      const m = G.moves[i], nt = m.note; viewPly = i;
      if (isBadAt(i)) {
        const good = nt.flags && nt.flags.tactic === 'missed' && nt.flags.tacUci ? nt.flags.tacUci : nt.alts && nt.alts[0] && nt.alts[0].uci;
        preView = i; // the moment before your move: what you played (red), his answer (blue), what was better (green)
        arrows = [uciArrow(m.uci, 'red')].concat(nt.flags && nt.flags.reply ? [uciArrow(nt.flags.reply, 'blue')] : [], good ? [uciArrow(good, 'green')] : []);
      } else arrows = [uciArrow(m.uci, m.by === 'you' ? 'green' : 'blue')];
    }
    renderAll(true);
    if (auto && i >= 0) { const p = posAt(i); playSound(p, p.parseUci(G.moves[i].uci)); }
  }
  function rvPlay(on) {
    clearTimeout(rvTimer); if (!rv) return;
    rv.play = on; if (!on) { renderTop(); return; }
    if (rv.i >= G.moves.length - 1) rvGo(-1, true);
    renderTop(); rvTimer = setTimeout(rvTick, 900);
  }
  function rvTick() {
    if (!rv || !rv.play) return;
    if (rv.i >= G.moves.length - 1) { rv.play = false; renderTop(); return; }
    rvGo(rv.i + 1, true);
    if (isBadAt(rv.i)) { rv.play = false; renderTop(); speak(rvBadText(rv.i)); toast('⏸ עצרתי ברגע חשוב — כאן כדאי ללמוד'); return; }
    rvTimer = setTimeout(rvTick, 1700);
  }
  function rvNextKey(d) {
    const n = G.moves.length;
    for (let j = (rv.i == null ? -1 : rv.i) + d; j >= 0 && j < n; j += d) if (isKeyAt(j)) return rvGo(j);
    toast(d > 0 ? 'אין עוד רגעים חשובים — זה הסוף' : 'זה הרגע החשוב הראשון');
  }
  function rvBadText(i) {
    const n = G.moves[i].note;
    const bad = (n.aware || []).find(p => p.k === 'bad') || (n.why || [])[0] || (n.aware || []).find(p => p.k !== 'good') || {};
    let t = noCoords(shortT(bad.t || 'המהלך הזה איבד יתרון.'));
    if (/לענות/.test(t) && !/חץ|—/.test(t)) t = t.replace(/\.?\s*$/, '') + ' — <b>החץ הכחול</b> מראה איך.';
    return t;
  }
  function rvAction(a) {
    const [k, v] = a.split(':');
    if (k === 'rvx') return rvExit();
    if (k === 'rvgo') return rvGo(+v);
    if (k === 'rvprev') return rvGo(rv.i - 1);
    if (k === 'rvnext') return rvGo(rv.i + 1);
    if (k === 'rvplay') return rvPlay(!rv.play);
    if (k === 'rvkey') return rvNextKey(+v || 1);
    if (k === 'rvalt') { // a good move that had something even better
      const i = rv.i, m = G.moves[i], b = m.note.alts[0]; rv.alt = !rv.alt;
      if (rv.alt) { preView = i; arrows = [uciArrow(m.uci, 'gold'), uciArrow(b.uci, 'green')]; } else { preView = null; arrows = [uciArrow(m.uci, 'green')]; }
      renderAll(); return;
    }
  }
  function botCls(j) {
    const a = G.moves[j - 1], b = G.moves[j + 1];
    if (!a || !b || a.by !== 'you' || b.by !== 'you' || !a.note || !b.note || a.note.evalYou == null || b.note.bestYou == null) return null;
    return C.classify(-a.note.evalYou, -b.note.bestYou, b.note.bestYou <= a.note.evalYou + 15);
  }

  // ================= 👨‍🏫 the teacher's report: after a game — your level, where you lose points, and how to get better =================
  const AREAS = {
    safety: { i: '🛡', t: 'שמירה על הכלים', what: 'השארת כלי בלי הגנה, והמחשב לקח אותו.', how: 'לפני שאתה משחק — שאל: "אחרי המהלך שלי, איזה כלי שלי נשאר בלי שומר? מה המחשב יכול לקחת בחינם?"', ls: ['hanging-pieces', 'blunder-check'], pz: 'hangingPiece', pzt: 'כלים תלויים', goal: { k: 'tag', ls: ['hanging-pieces'] } },
    threats: { i: '👁', t: 'לראות מה המחשב מאיים', what: 'המחשב איים על משהו — והמהלך שלך לא טיפל בזה.', how: 'אחרי כל מהלך של המחשב, לפני שאתה חושב על התוכנית שלך: "למה הוא שיחק את זה? על מה הוא תוקף עכשיו?"', ls: ['blunder-check', 'checks-captures-threats'], pz: 'hangingPiece', pzt: 'לראות סכנות', goal: { k: 'threats' } },
    tactics: { i: '⚔️', t: 'לראות הזדמנויות', what: 'היה לך מהלך שזוכה בחומר או נותן מט — ולא ראית אותו.', how: 'בכל מהלך עבור לפי הסדר: שחים → לקיחות → איומים. סימנים להזדמנות: כלי של היריב בלי הגנה, מלך חשוף, שני כלים שלו על אותו קו.', ls: ['checks-captures-threats', 'candidate-moves'], pz: 'fork', pzt: 'טקטיקה', goal: { k: 'tactics' } },
    greedy: { i: '🍬', t: 'לקחת בלי לבדוק', what: 'לקחת כלי — ולא בדקת מה המחשב לוקח בחזרה.', how: 'לפני כל לקיחה: "מה הוא לוקח בחזרה?" ספור כמה כלים תוקפים את המשבצת וכמה מגינים עליה.', ls: ['piece-values', 'trades'], pz: 'hangingPiece', pzt: 'חישוב לקיחות', goal: { k: 'tag', ls: ['piece-values'] } },
    checks: { i: '⚡', t: 'שחים שלא משיגים כלום', what: 'נתת שח, המחשב פשוט הגן — והכלי שלך נשאר במקום גרוע.', how: 'שח טוב רק אם הוא משיג משהו: זוכה בחומר, מוביל למט או משפר את הכלי. שאל: "מה יקרה אחרי שהוא יגן?"', ls: ['check', 'candidate-moves'], pz: 'mateIn2', pzt: 'שחים שעובדים', goal: { k: 'tag', ls: ['check'] } },
    opening: { i: '🏗', t: 'הפתיחה', what: 'בפתיחה הכלים יצאו לאט מדי או לא למקומות הנכונים.', how: 'ב-10 המהלכים הראשונים: רגלי למרכז, פרשים ורצים החוצה, הצרחה. לא להזיז את אותו כלי פעמיים ולא להוציא את המלכה מוקדם.', ls: ['development', 'center', 'castling'], pz: 'opening', pzt: 'פתיחה', goal: { k: 'phase-open', phase: 'open' } },
    king: { i: '🏰', t: 'בטיחות המלך', what: 'המלך שלך נשאר חשוף.', how: 'להצריח עד מהלך 10, ואחרי ההצרחה לא לדחוף את הרגלים שלפני המלך.', ls: ['castling', 'king-safety'], pz: 'kingsideAttack', pzt: 'התקפה על המלך', goal: { k: 'tag', ls: ['castling'] } },
    plan: { i: '🧭', t: 'תוכנית באמצע המשחק', what: 'באמצע המשחק המהלכים לא עבדו יחד לפי תוכנית.', how: 'כשאין טקטיקה: מצא את הכלי הכי פחות פעיל ושפר אותו, שים צריח בטור פתוח, ותקוף בצד שבו יש לך יותר כלים.', ls: ['piece-activity', 'plans-which-side', 'open-files'], pz: 'middlegame', pzt: 'אמצע המשחק', goal: { k: 'phase-mid', phase: 'mid' } },
    endgame: { i: '👑', t: 'משחק הסיום', what: 'בסיום הכלים — ובמיוחד המלך — לא עבדו מספיק.', how: 'בסיום המלך הוא כלי תוקף: הבא אותו למרכז. רגלי חופשי — לדחוף. כשאתה מוביל — מחליפים כלים.', ls: ['king-activity', 'passed-pawn', 'rook-behind-passer'], pz: 'endgame', pzt: 'סיומים', goal: { k: 'phase-end', phase: 'end' } },
    convert: { i: '🏁', t: 'לסגור משחק מנצח', what: 'היית ביתרון גדול — והוא הלך לאיבוד.', how: 'כשאתה מוביל: לא ממהרים. מחליפים כלים, שומרים על כל כלי, ובכל מהלך בודקים קודם מה המחשב מאיים.', ls: ['when-ahead', 'converting'], pz: 'crushing', pzt: 'לממש יתרון', goal: { k: 'threats' } }
  };
  const W_CLS = { inaccuracy: 1, mistake: 2, blunder: 3 };
  // which area a weak move belongs to
  function moveArea(i) {
    const m = G.moves[i], n = m.note, f = n.flags || {};
    const tags = new Set((n.why || []).concat((n.pts || []).filter(p => p.k === 'bad'), (n.aware || []).filter(p => p.k !== 'good')).map(p => p.c).filter(Boolean));
    const has = (...a) => a.some(t => tags.has(t));
    if (f.threat === 'missed') return 'threats';
    if (f.tactic === 'missed') return 'tactics';
    if (f.reply) { const q = posAt(i); q.make(q.parseUci(m.uci)); const r = q.parseUci(f.reply); if (r && (E.mFlag(r) & E.F_CAP)) return /x/.test(m.san) ? 'greedy' : 'safety'; }
    if (has('hanging-pieces', 'piece-values', 'trapped-piece')) return /x/.test(m.san) ? 'greedy' : 'safety';
    if (has('check') || (/\+/.test(m.san) && !/#/.test(m.san))) return 'checks';
    if (has('castling', 'king-safety')) return 'king';
    if (n.phase === 'open' || has('development', 'center', 'early-queen', 'same-piece-twice', 'knight-rim', 'flank-pawns')) return 'opening';
    return n.phase === 'end' ? 'endgame' : 'plan';
  }
  // the shape of the game: castling, development, the queen, the king in the endgame, a won game let go
  function structure() {
    const out = [], ys = [];
    const p = new E.Pos(G.start);
    G.moves.forEach((m, i) => { const mv = p.parseUci(m.uci); if (m.by === 'you') ys.push({ i, fen: p.fen(), t: p.b[E.mFrom(mv)] & 7, from: E.mFrom(mv), fl: E.mFlag(mv), ph: m.note && m.note.phase }); p.make(mv); });
    const c = ys.findIndex(y => y.fl & E.F_CASTLE);
    if (c < 0 && ys.length >= 12 && ys.slice(0, 12).some(y => y.ph !== 'end')) {
      const y = ys[9], q = new E.Pos(y.fen), cm = q.legalMoves().find(mv => E.mFlag(mv) & E.F_CASTLE);
      out.push({ a: 'king', w: 2, i: y.i, fen: y.fen, arrows: cm ? [[q.uci(cm), 'green']] : [], t: `לא הצרחת בכלל — המלך נשאר במרכז.${cm ? ' כאן, במהלך ה-10 שלך, כבר אפשר היה להצריח (החץ הירוק).' : ''}` });
    } else if (c >= 12) out.push({ a: 'king', w: 1, i: ys[c].i, fen: ys[c].fen, arrows: [], t: `הצרחת רק במהלך ה-${c + 1} שלך — מאוחר. עד אז המלך היה חשוף.` });
    if (ys.length >= 11) {
      const y = ys[10], q = new E.Pos(y.fen), home = G.you === 0 ? ['b1', 'g1', 'c1', 'f1'] : ['b8', 'g8', 'c8', 'f8'];
      const left = home.filter((sq, k) => { const x = q.b[E.nameSq(sq)]; return x && (x >> 3) === G.you && (x & 7) === (k < 2 ? 2 : 3); });
      if (left.length >= 2) out.push({ a: 'opening', w: 2, i: y.i, fen: y.fen, marks: left, arrows: [], t: `אחרי 10 מהלכים עוד ${left.length} ${left.length === 2 ? 'כלים קלים' : 'כלים קלים'} שלך עמדו בבית (מסומנים בעיגול). כלי שלא יצא — לא משחק.` });
    }
    const qm = ys.slice(0, 7).filter(y => y.t === 5);
    if (qm.length >= 2) { const y = qm[0], q = new E.Pos(y.fen); out.push({ a: 'opening', w: 1.5, i: y.i, fen: y.fen, arrows: [[G.moves[y.i].uci, 'red']], t: `המלכה יצאה מוקדם (${qm.length} מהלכי מלכה ב-7 המהלכים הראשונים). המחשב מפתח כלים תוך כדי שהוא רודף אחריה.` }); }
    { const moved = {}; let hit = null; const q = new E.Pos(G.start); const sqOf = {};
      G.moves.forEach((m, i) => { const mv = q.parseUci(m.uci); const fr = E.mFrom(mv), to = E.mTo(mv);
        if (m.by === 'you' && ys.findIndex(y => y.i === i) < 10 && !(E.mFlag(mv) & E.F_CAP) && [2, 3].includes(q.b[fr] & 7)) { const id = sqOf[fr] || fr; moved[id] = (moved[id] || 0) + 1; sqOf[to] = id; if (moved[id] === 3 && !hit) hit = i; }
        q.make(mv); });
      if (hit != null) out.push({ a: 'opening', w: 1, i: hit, fen: posAt(hit).fen(), arrows: [[G.moves[hit].uci, 'red']], t: 'הזזת את אותו כלי שלוש פעמים בפתיחה — במקום להוציא כלים חדשים.' }); }
    const ends = ys.filter(y => y.ph === 'end');
    if (ends.length >= 6 && !ends.some(y => y.t === 6)) out.push({ a: 'endgame', w: 1.5, i: ends[0].i, fen: ends[0].fen, arrows: [], t: `בסיום שיחקת ${ends.length} מהלכים — והמלך לא זז אפילו פעם אחת. בסיום המלך צריך לצאת למרכז.` });
    // a big lead that was let go
    const ev = ys.map(y => ({ i: y.i, e: rvEval(y.i) })), top = ev.reduce((a, x) => (x.e > a.e ? x : a), { e: -1e9 });
    if (top.e >= 300 && G.result && G.result.result !== 'win') {
      const after = ys.filter(y => y.i > top.i && G.moves[y.i].note).sort((a, b) => G.moves[a.i].note.acc - G.moves[b.i].note.acc)[0];
      if (after) { const m = G.moves[after.i]; out.push({ a: 'convert', w: 3, i: after.i, fen: after.fen, arrows: [[m.uci, 'red']].concat(m.note.alts && m.note.alts[0] ? [[m.note.alts[0].uci, 'green']] : []), t: `היית ביתרון גדול (${C.evalWords(top.e)}) — ובסוף ${G.result.result === 'draw' ? 'יצא תיקו' : 'הפסדת'}. הנה המהלך שבו זה התחיל להתפרק.` }); }
    }
    return out;
  }
  function estLevel(acc) {
    const T = [[45, 400], [55, 600], [65, 800], [72, 1000], [78, 1200], [84, 1450], [89, 1700], [93, 2000], [97, 2400]];
    if (acc <= T[0][0]) return T[0][1]; if (acc >= T[T.length - 1][0]) return T[T.length - 1][1];
    for (let k = 1; k < T.length; k++) if (acc <= T[k][0]) { const [a0, r0] = T[k - 1], [a1, r1] = T[k]; return Math.round((r0 + (r1 - r0) * (acc - a0) / (a1 - a0)) / 50) * 50; }
  }
  function buildReport() {
    const mine = G.moves.map((m, i) => ({ m, i })).filter(x => x.m.by === 'you' && x.m.note);
    if (!mine.length) return null;
    const acc = mine.reduce((a, x) => a + x.m.note.acc, 0) / mine.length;
    const bots = G.moves.map((m, i) => m.by !== 'you' ? botCls(i) : null).filter(Boolean);
    const botAcc = bots.length >= 3 ? bots.reduce((a, x) => a + x.acc, 0) / bots.length : null;
    const prev = S.games.filter(g => g.id !== G.id && g.acc != null).slice(-10), avg = prev.length ? prev.reduce((a, g) => a + g.acc, 0) / prev.length : null;
    const ph = {}; for (const k of ['open', 'mid', 'end']) { const l = mine.filter(x => x.m.note.phase === k); ph[k] = l.length ? { n: l.length, acc: l.reduce((a, x) => a + x.m.note.acc, 0) / l.length, bad: l.filter(x => BADC.includes(x.m.note.cls)).length } : null; }
    // where the points went
    const A = {};
    const add = (k, w, ex) => { const a = A[k] || (A[k] = { k, w: 0, n: 0, ex: [] }); a.w += w; a.n++; if (ex) a.ex.push(Object.assign({ w }, ex)); };
    for (const x of mine) {
      if (!isBadAt(x.i)) continue;
      const n = x.m.note, w = W_CLS[n.cls] || 1.5, k = moveArea(x.i), good = n.flags && n.flags.tactic === 'missed' && n.flags.tacUci ? n.flags.tacUci : n.alts && n.alts[0] && n.alts[0].uci;
      add(k, w, { i: x.i, fen: posAt(x.i).fen(), arrows: [[x.m.uci, 'red']].concat(n.flags && n.flags.reply ? [[n.flags.reply, 'blue']] : [], good ? [[good, 'green']] : []), t: rvBadText(x.i), cls: n.cls });
    }
    for (const s of structure()) add(s.a, s.w, s);
    // the middlegame/endgame with no single big mistake but a low accuracy
    for (const k of ['mid', 'end']) if (ph[k] && ph[k].n >= 5 && ph[k].acc < 70 && !A[k === 'mid' ? 'plan' : 'endgame']) add(k === 'mid' ? 'plan' : 'endgame', 1, null);
    const areas = Object.values(A).sort((a, b) => b.w - a.w);
    areas.forEach(a => a.ex.sort((x, y) => y.w - x.w));
    // what went well
    const good = [];
    const tf = mine.filter(x => x.m.note.flags && x.m.note.flags.tactic === 'found').length, ts = mine.filter(x => x.m.note.flags && x.m.note.flags.threat === 'seen').length;
    if (tf) good.push(`⚔️ מצאת ${tf === 1 ? 'הזדמנות טקטית אחת' : tf + ' הזדמנויות טקטיות'} לבד.`);
    if (ts) good.push(`👁 זיהית ${ts === 1 ? 'איום אחד' : ts + ' איומים'} של המחשב וטיפלת בהם.`);
    for (const k of ['open', 'mid', 'end']) if (ph[k] && ph[k].n >= 4 && ph[k].acc >= 85 && !ph[k].bad) good.push(`✅ ${Profile.PHASE_NAME[k]} נקי — בלי טעויות.`);
    const ci = mine.find(x => /^O-O/.test(x.m.san)); if (ci && mine.indexOf(ci) < 10) good.push('🏰 הצרחת בזמן — המלך היה מוגן.');
    if (!mine.some(x => x.m.note.cls === 'blunder')) good.push('🛡 בלי אף טעות חמורה.');
    // across games
    const g = S.games.find(x => x.id === G.id); if (g) { g.areas = areas.slice(0, 3).map(a => a.k); save(); }
    const past = S.games.filter(x => x.id !== G.id && x.areas).slice(-6);
    const again = areas[0] ? past.filter(x => x.areas.includes(areas[0].k)).length : 0;
    // level: measured against the computer you played (its strength is known), else against your own average
    const BR = G.botRating || botRating(), r50 = x => Math.round(x / 50) * 50;
    const est = botAcc != null ? r50(BR + clamp((acc - botAcc) * 20, -400, 400)) : avg != null && prev.length >= 3 ? r50(S.rating + clamp((acc - avg) * 20, -300, 300)) : estLevel(acc);
    return { acc, botAcc, avg, nPrev: prev.length, est, ph, areas, good, again, nPast: past.length };
  }
  // a small board with coloured arrows and circled squares (from your side)
  function repBoard(fen, arr, mk) {
    const p = new E.Pos(fen), f = G.you === 1;
    let h = '<div class="mini rep" dir="ltr">';
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const sq = f ? r * 16 + (7 - c) : (7 - r) * 16 + c;
      h += `<div class="sq ${(r + c) % 2 ? 'd' : 'l'}" style="left:${c * 12.5}%;top:${r * 12.5}%"></div>`;
      if (p.b[sq]) h += `<div class="pc" style="left:${c * 12.5}%;top:${r * 12.5}%;background-image:url('${PIECE_IMG[pieceKey(p.b[sq])]}')"></div>`;
    }
    h += `<svg class="arrows" viewBox="0 0 8 8">${marksSvg((mk || []).map(s => ({ sq: s, color: 'gold' })), f)}${arrowsSvg((arr || []).map(a => ({ from: a[0].slice(0, 2), to: a[0].slice(2, 4), color: a[1] })), f)}</svg></div>`;
    return h;
  }
  function reportHtml(R) {
    const pc = a => a == null ? '—' : Math.round(a) + '%';
    let h = `<div class="rep-lvl"><div class="rl-box"><span class="rl-n">${pc(R.acc)}</span><span class="rl-l">הדיוק שלך</span></div><div class="rl-box"><span class="rl-n">~${R.est}</span><span class="rl-l">רמת המשחק הזה</span></div>${R.botAcc != null ? `<div class="rl-box dark"><span class="rl-n">${pc(R.botAcc)}</span><span class="rl-l">המחשב (${G.botRating || botRating()})</span></div>` : ''}</div>`;
    h += `<p class="small">${R.avg != null ? `${R.acc >= R.avg + 3 ? '📈 <b>מעל</b> הממוצע שלך' : R.acc <= R.avg - 3 ? '📉 <b>מתחת</b> לממוצע שלך' : '➖ בערך כמו הממוצע שלך'} (${pc(R.avg)} ב-${plural(R.nPrev, 'משחק קודם', 'משחקים קודמים')}). ` : ''}הדירוג שלך ${S.rating}. <span class="muted">"רמת המשחק" היא הערכה: ${R.botAcc != null ? `השוואה בין הדיוק שלך לדיוק של המחשב, שהרמה שלו ידועה (${G.botRating || botRating()})` : 'לפי הדיוק'} — לא דירוג רשמי.</span></p>`;
    h += `<div class="sub">⏱ איך שיחקת בכל שלב</div>` + ['open', 'mid', 'end'].map(k => { const x = R.ph[k]; return `<div class="phrow"><span>${Profile.PHASE_NAME[k]}</span>${x ? `${bar(x.acc)}<span class="small">${pc(x.acc)}${x.bad ? ` · <b style="color:var(--bad)">${x.bad === 1 ? 'טעות אחת' : x.bad + ' טעויות'}</b>` : ' · נקי ✓'}</span>` : '<span class="small muted">לא הגענו</span>'}</div>`; }).join('');
    if (R.areas.length) {
      h += `<div class="sub">🔧 איפה הלכו הנקודות — ${R.areas.length > 1 ? `${Math.min(3, R.areas.length)} הדברים` : 'הדבר'} הכי חשובים לשפר</div>`;
      R.areas.slice(0, 3).forEach((a, k) => {
        const D = AREAS[a.k], ex = a.ex[0];
        h += `<div class="repw"><div class="rw-h"><span class="rw-n">${k + 1}</span><b>${D.i} ${D.t}</b>${a.n > 1 ? `<span class="small muted">· ${a.n} פעמים</span>` : ''}</div>`;
        h += `<p class="small">${ex ? ex.t : D.what}</p>`;
        if (ex && ex.fen) h += repBoard(ex.fen, ex.arrows, ex.marks) + (ex.arrows && ex.arrows.length > 1 ? `<p class="cap small"><span class="lg red">➜</span> מה ששיחקת${ex.arrows.some(x => x[1] === 'blue') ? ' · <span class="lg blue">➜</span> התשובה של המחשב' : ''}${ex.arrows.some(x => x[1] === 'green') ? ' · <span class="lg green">➜</span> מה היה עדיף' : ''}</p>` : '');
        h += `<p class="how">💡 <b>איך משתפרים:</b> ${D.how}</p>`;
        if (k === 0 && R.again) h += `<p class="small warn-t">🔁 זה חזר גם ב-${R.again} מתוך ${R.nPast} המשחקים הקודמים — זה הדבר שהכי כדאי לתקן עכשיו.</p>`;
        h += `<div class="chips">${ex && ex.i != null ? `<button class="chip" data-rp="show:${ex.i}">👁 הראה לי במשחק</button>` : ''}<button class="chip" data-rp="pz:${a.k}">🧩 5 פאזלים: ${D.pzt}</button>${D.ls.filter(id => LS[id]).slice(0, 2).map(id => `<button class="chip" data-l="${id}">📚 ${esc(LS[id].t)}</button>`).join('')}</div></div>`;
      });
    } else h += `<div class="sub">🌟 לא מצאתי חולשה של ממש במשחק הזה</div><p class="small">שיחקת נקי. הצעד הבא: לעלות רמה מול המחשב.</p>`;
    if (R.good.length) h += `<div class="sub">💪 מה עשית טוב</div><ul class="pts">${R.good.slice(0, 4).map(t => `<li class="good">${t}</li>`).join('')}</ul>`;
    const P = profile(), w = P.work && P.work[0];
    if (P.n >= 3 && w) h += `<div class="sub">📈 לאורך ${P.n} המשחקים שלך</div><p class="small">הנושא שהכי חוזר: <b>${esc(w.title)}</b> — ${esc(w.why)}</p>`;
    const top = R.areas[0];
    if (top) { const D = AREAS[top.k]; h += `<div class="alert teach"><b>🎯 המשימה שלך למשחק הבא: ${D.t}</b><br><span class="small">${D.how}</span><div class="btnrow"><button class="btn pri" data-rp="goal:${top.k}">🎯 זו המטרה שלי למשחק הבא</button></div></div>`; }
    return h;
  }
  // ================= progress: are you actually getting better? =================
  // Trends, not single games: rating, accuracy, mistakes per game, puzzle rating; recurring weak areas; the review deck.
  const srsDots = b => '●'.repeat(Math.min(b, 5)) + '○'.repeat(Math.max(0, 5 - b));
  const mistakesOf = g => g.x && g.x.ph ? g.x.ph.open[2] + g.x.ph.mid[2] + g.x.ph.end[2] : null;
  const avgOf = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  function trendChart(key, pts, o) {
    // pts: [{v, l}] oldest → newest; one series, so no legend; the last value is labelled directly
    if (pts.length < 2) return `<p class="small muted">${o.empty || 'עוד משחק או שניים ויהיה כאן גרף.'}</p>`;
    const W = 320, H = 96, L = 30, R = 10, T = 10, B = 14;
    const vs = pts.map(p => p.v);
    let lo = Math.min(...vs), hi = Math.max(...vs);
    if (o.lo != null) lo = Math.min(lo, o.lo); if (o.hi != null) hi = Math.max(hi, o.hi);
    if (hi - lo < (o.span || 10)) { const m = (hi + lo) / 2, sp = o.span || 10; lo = m - sp / 2; hi = m + sp / 2; }
    const n = pts.length, X = i => L + (W - L - R) * i / (n - 1), Y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
    const f = o.fmt || (v => Math.round(v));
    const line = pts.map((p, i) => `${X(i).toFixed(1)},${Y(p.v).toFixed(1)}`).join(' ');
    const dots = n <= 30 ? pts.map((p, i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(p.v).toFixed(1)}" r="${i === n - 1 ? 4.5 : 2.6}" fill="#81b64c" stroke="#262421" stroke-width="${i === n - 1 ? 2 : 1}"/>`).join('') : `<circle cx="${X(n - 1)}" cy="${Y(vs[n - 1])}" r="4.5" fill="#81b64c" stroke="#262421" stroke-width="2"/>`;
    const hits = pts.map((p, i) => { const x0 = i ? (X(i - 1) + X(i)) / 2 : L, x1 = i < n - 1 ? (X(i) + X(i + 1)) / 2 : W; return `<rect class="th" x="${x0.toFixed(1)}" y="0" width="${(x1 - x0).toFixed(1)}" height="${H}" data-i="${i}" fill="transparent"/>`; }).join('');
    const lastX = X(n - 1), lastY = Y(vs[n - 1]);
    return `<div class="trend" data-trend="${key}" dir="ltr"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.aria || '')}">
      <line x1="${L}" x2="${W - R}" y1="${Y(hi).toFixed(1)}" y2="${Y(hi).toFixed(1)}" stroke="#4a4743" stroke-width="1"/>
      <line x1="${L}" x2="${W - R}" y1="${Y(lo).toFixed(1)}" y2="${Y(lo).toFixed(1)}" stroke="#4a4743" stroke-width="1"/>
      <text x="${L - 4}" y="${(Y(hi) + 3.5).toFixed(1)}" text-anchor="end" class="tax">${f(hi)}</text>
      <text x="${L - 4}" y="${(Y(lo) + 3.5).toFixed(1)}" text-anchor="end" class="tax">${f(lo)}</text>
      <text x="${L}" y="${H - 2}" class="tax">${esc(pts[0].l0 || 'ראשון')}</text><text x="${W - R}" y="${H - 2}" text-anchor="end" class="tax">${esc(pts[n - 1].l0 || 'אחרון')}</text>
      <line class="tx" x1="0" x2="0" y1="${T}" y2="${H - B}" stroke="#bab9b8" stroke-width="1" stroke-dasharray="2 2" visibility="hidden"/>
      <polyline points="${line}" fill="none" stroke="#81b64c" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>${dots}
      <text x="${Math.min(lastX, W - R)}" y="${(lastY < T + 14 ? lastY + 16 : lastY - 8).toFixed(1)}" text-anchor="end" class="tlv">${f(vs[n - 1])}</text>${hits}</svg>
      <div class="trd" dir="rtl">${pts[n - 1].l}</div></div>`;
  }
  function bindTrends(root, data) {
    root.querySelectorAll('[data-trend]').forEach(el => {
      const pts = data[el.dataset.trend], svg = el.querySelector('svg'), cross = el.querySelector('.tx'), rd = el.querySelector('.trd');
      if (!pts) return;
      const show = r => { const i = +r.dataset.i, x = +r.getAttribute('x') + +r.getAttribute('width') / 2; rd.innerHTML = pts[i].l; cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.setAttribute('visibility', 'visible'); };
      svg.querySelectorAll('.th').forEach(r => { r.addEventListener('pointerenter', () => show(r)); r.addEventListener('pointerdown', () => show(r)); });
      svg.addEventListener('pointerleave', () => { cross.setAttribute('visibility', 'hidden'); rd.innerHTML = pts[pts.length - 1].l; });
    });
  }
  function cmpTile(label, now, before, fmt, goodUp, unit) {
    let d = '';
    if (now != null && before != null) {
      const diff = now - before, good = goodUp ? diff > 0 : diff < 0, small = Math.abs(diff) < (unit || 1);
      d = small ? `<span class="tdl">כמו קודם</span>` : `<span class="tdl ${good ? 'up' : 'dn'}">${good ? '▲ השתפרת' : '▼ ירידה'} (${diff > 0 ? '+' : '−'}${fmt(Math.abs(diff))})</span>`;
    }
    return `<div class="tile"><div class="stl">${label}</div><div class="stn">${now == null ? '—' : fmt(now)}</div>${d}</div>`;
  }
  function statsData() {
    const gs = S.games, D = {};
    D.rating = gs.filter(g => g.rating != null).map((g, k) => ({ v: g.rating, l: `משחק ${k + 1}: דירוג <b>${g.rating}</b> (${g.delta >= 0 ? '+' : ''}${g.delta || 0})` })).slice(-40);
    const ag = gs.filter(g => g.acc != null);
    D.acc = ag.map((g, k) => ({ v: g.acc, l: `משחק ${gs.indexOf(g) + 1}: דיוק <b>${g.acc}%</b> · ${g.r === 'win' ? 'ניצחון' : g.r === 'draw' ? 'תיקו' : 'הפסד'}` })).slice(-30);
    const mg = gs.filter(g => mistakesOf(g) != null);
    D.err = mg.map(g => ({ v: mistakesOf(g), l: `משחק ${gs.indexOf(g) + 1}: <b>${plural(mistakesOf(g), 'טעות אחת', 'טעויות')}</b>` })).slice(-30);
    const ph = (S.puz && S.puz.hist) || [];
    D.puz = ph.map(([d, r]) => ({ v: r, l: `${d.split('-').reverse().slice(0, 2).join('/')}: דירוג פאזלים <b>${r}</b>`, l0: d.split('-').reverse().slice(0, 2).join('/') })).slice(-60);
    return D;
  }
  function statsHtml(D) {
    const gs = S.games, ag = gs.filter(g => g.acc != null), mg = gs.filter(g => mistakesOf(g) != null);
    const last = (a, f, k) => a.slice(-k).map(f), prev = (a, f, k) => a.slice(-2 * k, -k).map(f);
    const k = 5;
    const accNow = avgOf(last(ag, g => g.acc, k)), accBefore = ag.length >= 2 * k ? avgOf(prev(ag, g => g.acc, k)) : null;
    const errNow = avgOf(last(mg, mistakesOf, k)), errBefore = mg.length >= 2 * k ? avgOf(prev(mg, mistakesOf, k)) : null;
    const r10 = gs.length > 1 ? gs[Math.max(0, gs.length - 11)].rating : null;
    let h = `<p class="small muted" style="margin:0 0 8px">${gs.length ? `${plural(gs.length, 'משחק אחד', 'משחקים')} עד עכשיו. משווים את 5 המשחקים האחרונים ל-5 שלפניהם — מגמה, לא משחק בודד.` : 'עוד לא שיחקת משחק. אחרי כמה משחקים תראה כאן איך אתה משתפר.'}</p>`;
    h += `<div class="tiles">${cmpTile('דירוג', S.rating, r10, v => Math.round(v), true)}${cmpTile('דיוק ממוצע', accNow, accBefore, v => Math.round(v) + '%', true, 1)}${cmpTile('טעויות למשחק', errNow, errBefore, v => (Math.round(v * 10) / 10).toString(), false, 0.3)}${cmpTile('פאזלים', S.puz ? S.puz.r : null, D.puz.length > 7 ? D.puz[D.puz.length - 8].v : null, v => Math.round(v), true)}</div>`;
    h += `<div class="sub">📈 הדירוג שלך</div>` + trendChart('rating', D.rating, { aria: 'דירוג לאורך המשחקים', span: 40 });
    h += `<div class="sub">🎯 דיוק בכל משחק</div>` + trendChart('acc', D.acc, { aria: 'דיוק באחוזים בכל משחק', fmt: v => Math.round(v) + '%', span: 10 });
    h += `<div class="sub">❌ טעויות בכל משחק <span class="muted small">(פחות = טוב)</span></div>` + trendChart('err', D.err, { aria: 'מספר טעויות בכל משחק', lo: 0, span: 3 });
    h += `<div class="sub">🧩 דירוג פאזלים לפי ימים</div>` + trendChart('puz', D.puz, { aria: 'דירוג פאזלים לפי ימים', span: 40, empty: 'פתור פאזלים יומיים כמה ימים — ויהיה כאן גרף.' });
    // recurring weak areas: last 10 games with a teacher's report, vs the 10 before
    const rg = gs.filter(g => g.areas && g.areas.length), cnt = a => a.reduce((m, g) => (g.areas.forEach(x => m[x] = (m[x] || 0) + 1), m), {});
    if (rg.length) {
      const L10 = rg.slice(-10), P10 = rg.slice(-20, -10), c = cnt(L10), cp = cnt(P10);
      const rows = Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 5);
      h += `<div class="sub">🔧 מה חוזר בדוחות המורה <span class="muted small">(${plural(L10.length, 'משחק אחרון', 'משחקים אחרונים')})</span></div>`;
      h += rows.map(([a, n]) => { const A = AREAS[a]; if (!A) return ''; const was = P10.length ? (cp[a] || 0) / P10.length : null, now = n / L10.length; const tr = was == null ? '' : now < was - 0.1 ? '<span class="tdl up">▼ פחות מבעבר</span>' : now > was + 0.1 ? '<span class="tdl dn">▲ יותר מבעבר</span>' : ''; return `<div class="phrow"><span>${A.i} ${esc(A.t)}</span>${bar(100 * now)}<span class="small">${n} מתוך ${L10.length} ${tr}</span></div>`; }).join('');
    }
    // everything you train, in one place
    { const P = S.puz || {}, eg = Object.values(S.egs || {}).filter(r => r.ok).length, rl = repLines(), rk = rl.filter(l => repSt(l.key).box >= 5).length, st = planStreak();
      h += `<div class="sub">📚 התרגולים שלך</div><div class="tiles">${[['🗓 ימי אימון מלאים', (S.planDays || []).length + (st ? ` · 🔥${st}` : '')], ['🧩 פאזלים שפתרת', P.ok || 0], ['🏁 סיומים שהצלחת', `${eg}/${EG.length}`], ['📖 פתיחות שנלמדו', `${rk}/${rl.length}`], ['🪶 סטים של נקר', P.wpDone || 0], ['🎓 טעויות שנלמדו', (S.srs || {}).learned || 0]].map(([l, v]) => `<div class="tile"><div class="stl">${l}</div><div class="stn">${v}</div></div>`).join('')}</div>`; }
    // the "stop and check" habit
    const K = S.chk || { n: 0, re: 0 };
    h += `<div class="sub">🛑 "רגע — בדקת?"</div><p class="small" style="margin:0 0 4px">${K.n ? `המאמן עצר אותך ${plural(K.n, 'פעם אחת', 'פעמים')} לפני מהלך מסוכן, ו-${K.re} מהן חשבת שוב. המטרה: שהבדיקה תהיה הרגל שלך — ואז המאמן כמעט לא יצטרך לעצור.` : 'לפני מהלך שמשאיר כלי תלוי, המאמן עוצר ושואל: בדקת שחים, הכאות ואיומים? (עד 3 פעמים במשחק)'}</p><button class="linkb" data-act="chktoggle">${S.settings.blunderCheck === false ? '▶ הפעל את הבדיקה' : '⏸ כבה את הבדיקה'}</button>`;
    // the review deck
    const all = srsAll(), act = all.filter(d => d.box < 5), due = dueDrills(99), L = S.srs || { n: 0, ok: 0, learned: 0 };
    h += `<div class="sub">🔁 חפיסת הטעויות שלך (חזרה מרווחת)</div>`;
    if (!act.length && !L.learned) h += `<p class="small muted">כשתטעה במשחק, העמדה תיכנס לכאן ותחזור אליך אחרי יום, 3 ימים, שבוע, 3 שבועות וחודשיים — עד שהיא נלמדת.</p>`;
    else {
      const nb = b => act.filter(d => d.box === b).length;
      h += `<div class="srsrow"><div><b>${due.length}</b><span>לחזרה היום</span></div><div><b>${nb(0) + nb(1)}</b><span>חדשות</span></div><div><b>${nb(2) + nb(3) + nb(4)}</b><span>בלמידה</span></div><div><b>${L.learned}</b><span>🎓 נלמדו</span></div></div>`;
      if (L.n) h += `<p class="small muted" style="margin:4px 0">בחזרות פתרת נכון ${Math.round(100 * L.ok / L.n)}% (${L.ok} מתוך ${L.n}). יעד: 70% ומעלה.</p>`;
      if (due.length) h += `<div class="btnrow"><button class="btn pri" data-act="drill-warm">🔁 חזור עכשיו על ${plural(Math.min(5, due.length), 'עמדה אחת', 'עמדות')}</button></div>`;
      else { const nx = act.slice().sort((a, b) => a.at - b.at)[0]; if (nx) h += `<p class="small">✅ אין חזרות להיום. החזרה הבאה: <b>${whenHe(nx.at)}</b>.</p>`; }
    }
    // the same numbers as a table (for anyone who'd rather read than look at lines)
    if (gs.length) h += `<details class="more"><summary>📋 המספרים בטבלה (10 משחקים אחרונים)</summary><table class="sttab"><tr><th>#</th><th>תוצאה</th><th>דיוק</th><th>טעויות</th><th>דירוג</th></tr>${gs.slice(-10).map((g, i, a) => `<tr><td>${gs.length - a.length + i + 1}</td><td>${g.r === 'win' ? 'ניצחון' : g.r === 'draw' ? 'תיקו' : 'הפסד'}</td><td>${g.acc != null ? g.acc + '%' : '—'}</td><td>${mistakesOf(g) ?? '—'}</td><td>${g.rating ?? '—'}</td></tr>`).reverse().join('')}</table></details>`;
    return h;
  }
  // ================= "something broke" — the error log, shown and copied (nothing leaves the phone) =================
  function openBugs() {
    const L = window.__errLog ? window.__errLog.get() : [];
    const ver = 'גרסה 27', dev = (navigator.userAgent.match(/(iPhone|iPad|Android|Mac OS X|Windows)[^;)]*/) || [''])[0];
    const txt = [`המורה לשחמט — ${ver}`, dev, `משחקים: ${S.games.length} · דירוג ${S.rating}`, G ? `עמדה: ${posAt().fen()}${G.eg ? ' · סיום ' + G.eg : ''}` : '', ...L.slice(-10).map(e => `${new Date(e.t).toLocaleString('he-IL')} · ${e.m} @ ${e.w}`)].filter(Boolean).join('\n');
    openSheet({ title: '🛠 דווח על בעיה', render: body => {
      body.innerHTML = `<p class="small" style="margin:0 0 8px">משהו לא עבד? כאן רשומות התקלות האחרונות שהאפליקציה זיהתה. הכל נשמר רק בטלפון שלך. לחץ "העתק", והדבק את זה בשיחה עם מי שמתחזק את האפליקציה — יחד עם משפט על מה ניסית לעשות.</p>
        <div class="sub">${L.length ? `${plural(L.length, 'תקלה אחת', 'תקלות')} נרשמו` : '✅ לא נרשמו תקלות'}</div>
        <pre class="buglog" dir="ltr">${esc(txt)}</pre>
        <div class="btnrow"><button class="btn pri" id="bugCopy">📋 העתק</button>${L.length ? '<button class="btn" id="bugClear">🗑 נקה</button>' : ''}</div>`;
      $('bugCopy').onclick = () => { (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast('הועתק ✓'), () => { const r = document.createRange(); r.selectNodeContents(body.querySelector('.buglog')); const sl = getSelection(); sl.removeAllRanges(); sl.addRange(r); toast('סמן והעתק'); }); };
      const c = $('bugClear'); if (c) c.onclick = () => { window.__errLog.clear(); closeSheet(); toast('נוקה'); };
    } });
  }
  function openStats() {
    openSheet({ title: '📈 ההתקדמות שלך', render: body => { const D = statsData(); body.innerHTML = statsHtml(D); bindCoach(body, true); bindTrends(body, D); } });
  }

  function openReport() {
    if (!G || !G.result) return;
    const R = buildReport(); if (!R) { toast('אין מספיק מהלכים לדוח'); return; }
    openSheet({ title: '👨‍🏫 דוח המורה — מה לשפר', render: body => {
      body.innerHTML = reportHtml(R);
      body.querySelectorAll('[data-l]').forEach(b => b.onclick = () => openLesson(b.dataset.l));
      body.querySelectorAll('[data-rp]').forEach(b => b.onclick = () => {
        const [k, v] = b.dataset.rp.split(':');
        if (k === 'show') { closeSheet(); if (!rv) rvStart(); rvGo(+v); return; }
        if (k === 'pz') { closeSheet(); if (rv) rvExit(); const D = AREAS[v]; startPuzzles(D.pz, '🧩 ' + D.pzt); return; }
        if (k === 'goal') { const D = AREAS[v]; S.nextFocus = Object.assign({ title: D.t, todo: D.how, ls: D.ls }, D.goal); save(); b.textContent = '✅ נקבע — אזכיר לך בתחילת המשחק הבא'; b.disabled = true; return; }
      });
    } });
  }
  // one line for the end bubble: the biggest thing to fix
  function reportTeaser() {
    try { const R = buildReport(); if (!R || !R.areas.length) return ''; const D = AREAS[R.areas[0].k]; return `<p class="tt small">🔧 הדבר הכי חשוב לשפר מהמשחק הזה: <b>${D.i} ${D.t}</b></p>`; } catch (e) { return ''; }
  }
  function rvSummary() {
    const mine = G.moves.map((m, i) => ({ m, i })).filter(x => x.m.by === 'you' && x.m.note);
    const bots = G.moves.map((m, i) => m.by !== 'you' ? botCls(i) : null).filter(Boolean);
    const avg = l => l.length ? (l.reduce((a, x) => a + x, 0) / l.length) : null;
    const accY = avg(mine.map(x => x.m.note.acc)), accB = bots.length >= 3 ? avg(bots.map(x => x.acc)) : null;
    const face = a => a >= 90 ? '😃' : a >= 80 ? '🙂' : a >= 65 ? '😐' : '😕';
    const r = G.result, title = r.result === 'win' ? '🏆 ניצחת' : r.result === 'draw' ? '½ תיקו' : '💪 הפסד — לומדים ממנו';
    let h = `<div class="th nowrap"><b style="white-space:nowrap">סקירת המשחק</b> <span class="muted small" style="white-space:nowrap">${title}</span><span class="spacer"></span><button class="hb" data-act="rvx" aria-label="סגירת הסקירה">✕</button></div>`;
    const fmt = a => a == null ? '—' : a.toFixed(1);
    h += `<div class="rvtab">`;
    h += `<div class="rvr who"><span></span><span>👤 אתה</span><span></span><span>🤖 המחשב</span></div>`;
    h += `<div class="rvr acc"><span>דיוק</span><span class="accbox me">${fmt(accY)}</span><span></span><span class="accbox">${fmt(accB)}</span></div>`;
    const cntY = k => mine.filter(x => x.m.note.cls === k).length, cntB = k => bots.filter(x => x.k === k).length;
    const miss = mine.filter(x => x.m.note.flags && x.m.note.flags.tactic === 'missed' && !BADC.includes(x.m.note.cls)).length;
    const rows = ['book', 'best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder'];
    for (const k of rows) {
      const y = cntY(k), b = cntB(k);
      if (!y && !b && !['best', 'mistake', 'blunder'].includes(k)) continue;
      h += `<div class="rvr c-${k}"><span>${C.CLS[k].label}</span><b class="n">${y}</b><span class="mbig c-${k}">${C.CLS[k].sym}</span><b class="n">${accB == null ? '' : b}</b></div>`;
      if (k === 'mistake') h += `<div class="rvr c-miss"><span>פספוס</span><b class="n">${miss}</b><span class="mbig c-blunder">✕</span><b class="n"></b></div>`;
    }
    h += `</div>`;
    const ph = ['open', 'mid', 'end'].map(p => { const a = avg(mine.filter(x => x.m.note.phase === p).map(x => x.m.note.acc)); return a == null ? '' : `<span class="phs">${Profile.PHASE_NAME[p]} <span class="pe">${face(a)}</span></span>`; }).join('');
    if (ph) h += `<div class="phrow">${ph}</div>`;
    const keys = mine.filter(x => isBadAt(x.i)).length;
    h += `<p class="tt">${keys ? `🎯 ${keys === 1 ? 'היה <b>רגע אחד</b> שבו' : `היו <b>${keys} רגעים</b> שבהם`} פספסת משהו. נעבור על המשחק מההתחלה, מהלך אחרי מהלך — <b>ונעצור בדיוק שם</b>.` : '🌟 לא היו טעויות של ממש! בוא נראה את המשחק ואת הרגעים הטובים.'}</p>`;
    h += `<div class="qs turnq"><button class="q go" data-act="rvgo:0">התחל סקירה</button>${keys ? `<button class="q" data-act="rvkey:1">⏭ לטעות הראשונה</button>` : ''}<button class="q" data-act="report">👨‍🏫 דוח המורה</button></div>`;
    return h;
  }
  function reviewTop() {
    if (rv.i < 0) {
      if (!rv.play && G.moves.length) return rvSummary();
      return `<div class="th nowrap"><span class="av">🎬</span><b>עמדת הפתיחה</b><span class="spacer"></span><button class="hb" data-act="rvx">✕</button></div><p class="tt">כאן הכל התחיל. ${rv.play ? 'מנגן…' : 'לחץ ▶ נגן — המשחק יתנגן ויעצור בכל רגע חשוב.'}</p>` + rvNav();
    }
    const i = rv.i, m = G.moves[i], n = m.note, mine = m.by === 'you';
    let h = `<div class="th nowrap rvh"><span class="av">${mine ? '👤' : '🤖'}</span><b>${mine ? 'אתה' : 'המחשב'}: ${pieceWord(m.san)}</b>${mine && n ? ` <span class="mbig c-${n.cls}">${C.CLS[n.cls].sym}</span><span class="lbl c-${n.cls}">${C.CLS[n.cls].label}</span>` : ''}<span class="spacer"></span><button class="hb" data-act="rvx" aria-label="סגירת הסקירה">✕</button></div>`;
    if (mine && n && isBadAt(i)) {
      const best = n.flags && n.flags.tactic === 'missed' && n.flags.tacUci ? null : n.alts && n.alts[0];
      h += `<div class="pausebar qs turnq"><button class="q main" data-act="lab:${i}">🔍 מה פספסתי?</button><button class="q" data-act="labtry:${i}">🎯 נסה בעצמך</button></div>`;
      h += `<p class="tt">❌ ${rvBadText(i)}</p>`;
      h += `<p class="tt small legend"><span class="lg red">➜</span> מה ששיחקת${n.flags && n.flags.reply ? ` · <span class="lg blue">➜</span> מה המחשב היה עונה` : ''} · <span class="lg green">➜</span> מה היה עדיף</p>`;
      if (best) h += `<p class="tt">✅ <b>עדיף:</b> ${pieceWord(best.san)} — ${noCoords(best.t || '')}</p>`;
      else h += `<p class="tt">✅ <b>החץ הירוק</b> — כאן הייתה לך הזדמנות לזכות במשהו. מצא בעצמך!</p>`;
    } else if (mine && n) {
      const mp = mainPoint(n);
      h += `<p class="tt">${n.flags && n.flags.tactic === 'found' ? '🎯 <b>מצאת את זה!</b> ' : ''}${noCoords(mp && mp.t)}</p>`;
      if (!['best', 'book'].includes(n.cls) && n.alts && n.alts[0]) h += `<div class="qs"><button class="q" data-act="rvalt">${rv.alt ? '↩ חזרה למהלך שלך' : '★ מה היה עוד יותר טוב?'}</button></div>${rv.alt ? `<p class="tt small"><span class="lg gold">➜</span> מה ששיחקת · <span class="lg green">➜</span> עוד יותר טוב: ${pieceWord(n.alts[0].san)} — ${noCoords(n.alts[0].t)}</p>` : ''}`;
    } else {
      const bn = m.note;
      h += `<p class="tt">${noCoords(bn && bn.pts && bn.pts[0] ? bn.pts[0].t : 'תשובת המחשב.')}</p>`;
    }
    return h + rvNav();
  }
  function rvNav() { return ''; } // ⏮ ▶ ⏭ live in the bottom bar (like chess.com)


  // ================= the coach bubble ABOVE the board (like chess.com's Coach): reacts to every move =================
  function topBubble() {
    if (!G || drill) return '';
    if (lab) return labTop();
    if (rv && G.result) return reviewTop();
    if (pend && (pend.ply !== G.moves.length || G.result)) pend = null;
    if (pend) return checkHtml();
    const av = '<span class="av">👨‍🏫</span>';
    // an answer the board is showing right now
    if (lens && !(G.pause != null && lens === 'best:' + G.pause && viewPly == null)) {
      const L = lensData(lens);
      if (L) return `<div class="th">${av}<b>${esc(Q_LABEL[lens.split(':')[0]] || (L.cap || '').replace(/<[^>]+>/g, '') || 'על הלוח')}</b><span class="spacer"></span><button class="hb" data-act="lensx">‹ חזרה</button></div><div class="tbody">${L.html}</div>`;
    }
    const at = viewPly != null ? viewPly : null;
    if (G.eg && EG_BY[G.eg] && at == null) {
      if (G.result) return egResultHtml(false);
      if (!G.moves.length || egShowPlan) return egIntro(EG_BY[G.eg]) + (turn && !botThinking ? `<div class="qs turnq">${egShowPlan ? '<button class="q go" data-act="egplan">✓ הבנתי</button>' : ''}<button class="q" data-lens="hint">💡 רמז</button><button class="q" data-l="${EG_BY[G.eg].ls}">📚 השיעור</button></div>` : '');
    }
    // the move being looked at (review) or your last move (live)
    let i = at != null ? at : G.moves.length - 1;
    if (i >= 0 && G.moves[i].by !== 'you') i = at != null ? i : i - 1;
    const yours = i >= 0 && G.moves[i] && G.moves[i].by === 'you' ? i : -1;
    let h = '';
    if (yours >= 0) {
      const m = G.moves[yours], n = m.note;
      if (!n) return `<div class="th">${av}<span class="thinking"><span class="spin"></span>בודק את המהלך שלך…</span></div>`;
      const bad = ['inaccuracy', 'mistake', 'blunder'].includes(n.cls), missed = n.flags && n.flags.tactic === 'missed';
      const c = C.CLS[n.cls], paused = G.pause === yours && at == null;
      const better = !bad && !['best', 'book'].includes(n.cls) && n.alts && n.alts.length;
      const hb = bad ? '' : `<button class="hb" data-lens="${better ? 'best' : 'good'}:${yours}">${better ? '★ מדויק יותר?' : '✅ למה?'}</button>`;
      h += `<div class="th nowrap">${av}<b>${pieceWord(m.san)}</b> ${scorePill(n)}<span class="lbl c-${n.cls}">${c.label}</span><span class="spacer"></span>${at != null ? `<span class="muted small">צפייה</span>${hb}` : paused ? '<span class="pz">⏸ עצרנו</span>' : hb}</div>`;
      const ch = [];
      if (bad || missed) ch.push(`<button class="q main" data-act="lab:${yours}">🔍 מה פספסתי?</button>`, `<button class="q" data-act="labtry:${yours}">🧪 נסה</button>`);
      if (paused) ch.push(`<button class="q" data-act="retry">🔁 שוב</button>`, `<button class="q" data-act="cont">▶ המשך</button>`);
      const one = bad ? ((n.aware || []).find(p => p.k === 'bad') || (n.why || [])[0] || {}).t : (mainPoint(n) || {}).t;
      if (paused || bad) { if (paused) h += `<div class="pausebar qs turnq">${ch.join('')}</div>`; else h += `<div class="qs turnq">${ch.join('')}</div>`; ch.length = 0; }
      if (bad && at == null && lens === 'best:' + yours) h += `<p class="tt small legend"><span class="lg red">➜1</span> המהלך שלך${n.flags && n.flags.reply ? ` · <span class="lg blue">➜2</span> מה המחשב עונה` : ''} · <span class="lg green">➜</span> הכי טוב</p>`;
      if (one) h += `<p class="tt clamp">${noCoords(shortT(one))}</p>`;
      if (bad && n.alts && n.alts[0]) h += `<p class="tt small clamp">✅ עדיף: <b>${pieceWord(n.alts[0].san)}</b> <span class="lg green">➜</span> — ${noCoords(n.alts[0].t || '')}</p>`;
      if (ch.length) h += `<div class="qs">${ch.join('')}</div>`;
    }
    // a new chapter of the game (opening → middlegame → endgame) — said once, in the bubble
    if (at == null && !G.result) {
      const N = G.moves.length;
      for (const j of [N - 2, N - 1]) if (j >= 0) {
        const p0 = phaseOf(posAt(j), j), p1 = phaseOf(posAt(j + 1), j + 1);
        if (p0 === p1 || p1 === 'open') continue;
        const t = p1 === 'mid' ? '📍 <b>עברנו לאמצע המשחק.</b> עכשיו צריך תוכנית: מה לתקוף ואיזה כלי לשפר.' : '🏁 <b>הגענו לסיום.</b> המלך יוצא להילחם, ורגלי חופשי שווה זהב.';
        speakOnce('ph' + j, t);
        h += `<p class="tt chap">${t} <button class="q" data-act="plan">🧭 איזו תוכנית?</button></p>`;
      }
    }
    // the computer's reply + your turn
    if (at == null && G.pause == null && !G.result) {
      const last = G.moves[G.moves.length - 1];
      if (botThinking) h += `<p class="tt muted"><span class="spin"></span> המחשב חושב…</p>`;
      else if (last && last.by === 'it') {
        const bn = last.note, p = posAt();
        const warn = p.inCheck() ? ' <b style="color:var(--bad)">· אתה בשח!</b>' : turn && turn.ready && (turn.threat || (turn.ideas.danger || []).length) ? ' <b style="color:var(--bad)">· ⚠️ יש סכנה — תמצא?</b>' : '';
        h += `<p class="tt clamp">🤖 <b>${sanH(moveNo(G.moves.length - 1) + last.san)}</b>${bn && bn.pts[0] ? ' — ' + bn.pts[0].t : ''}${turn ? ` · ♟ <b>תורך</b>${warn}` : ''}</p>`;
      } else if (turn) h += G.moves.length ? `<p class="tt">♟ <b>תורך.</b></p>` : `<div class="th">${av}<b>המאמן</b></div><p class="tt">♟ <b>תורך.</b> אני מגיב לכל מהלך שלך עם ציון מ-10, ועוצר כשיש טעות כדי שנבין אותה יחד.</p>`;
      if (turn && !botThinking) h += `<div class="qs turnq"><button class="q" data-lens="hint">💡 רמז</button><button class="q" data-lens="blind">👀 מה לא רואה?</button><button class="q" data-act="plan">🧭 אסטרטגיה</button><button class="q" data-lens="attack">🎯 לתקוף?</button>${!G.moves.length && S.games.length && !G.eg ? (() => { const it = planItems().filter(x => !x.opt), d = it.filter(x => x.done).length; return d < it.length ? `<button class="q go" data-act="plansheet">🗓 האימון של היום ${d}/${it.length}</button>` : ''; })() : ''}</div>`;
      if (!h) h = `<div class="th">${av}<b>המאמן</b></div><p class="tt">שחק מהלך — אני מגיב לכל מהלך שלך, ועוצר כשיש טעות.</p>`;
    } else if (G.result && at == null) h = `<div class="th">${av}<b>🏁 המשחק נגמר</b></div>${rvGraph(40)}${reportTeaser()}<div class="qs"><button class="q go" data-act="report">👨‍🏫 דוח המורה: מה לשפר</button><button class="q" data-act="review">🎬 סקירת המשחק</button></div>`;
    else if (at != null && yours < 0) h = `<div class="th">${av}<b>מהלך המחשב</b></div><p class="tt">לחץ ◀ ▶ כדי לעבור למהלכים שלך.</p>`;
    return (G.eg && EG_BY[G.eg] && at == null && !G.result ? egStatus() : '') + h;
  }
  // one sentence for the bubble: drop the trailing advice and the (nested) explanations in parentheses
  function shortT(t) {
    t = String(t).replace(/ לפני כל מהלך שאל:.*$/, '');
    for (let k = 0; k < 3; k++) t = t.replace(/ ?\([^()]*\)/g, '');
    return t.replace(/\s+,/g, ',');
  }
  // The bubble lives in a fixed slot above the board (so the board never moves). It shrinks to its text,
  // sitting right above the board; "⌄ עוד" opens it over the board, "⌃ פחות" closes it (and every new move closes it).
  let topBig = false, topN = -1;
  function renderTop() {
    const el = $('coachTop'); if (!el) return;
    const h = topBubble(), n = G ? G.moves.length : 0;
    if (n !== topN) { topN = n; topBig = false; }
    el.classList.toggle('hidden', !h); el.classList.toggle('big', topBig);
    if (!h) { el.innerHTML = ''; return; }
    el.innerHTML = `<div class="cin">${h}</div><button class="cexp" data-act="topbig" aria-expanded="${topBig}">${topBig ? '⌃ פחות' : '⌄ עוד'}</button>`;
    const cin = el.firstChild, b = el.lastChild; cin.scrollTop = 0; bindCoach(el);
    const over = cin.scrollHeight > cin.clientHeight + 4;
    b.hidden = !(over || topBig);
    cin.classList.toggle('over', !b.hidden); // room at the top for the ⌄ button
    b.style.top = (cin.offsetTop - 11) + 'px'; // on the bubble's top edge, in the middle
  }

  function startDrill(items, label) {
    if (!items.length) return;
    epoch++; resetWorker(); busy = false; botThinking = false;
    drill = { items, k: 0, label, solved: 0 };
    clearView(); loadDrill(); tab = 'exp';
    document.body.classList.add('drilling');
    renderAll(); window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function loadDrill() {
    const it = drillItem();
    Object.assign(drill, { pos: new E.Pos(it.fen), last: it.last, state: 'ask', tries: 0, hint: 0, msg: '', step: 0, failed: false, delta: 0 });
    arrows = []; arrowKey = null; sel = -1;
    if (it.kind === 'rep') repAuto();
  }
  function endDrill() {
    drill = null; arrows = []; sel = -1; busy = false;
    document.body.classList.remove('drilling');
    save(); renderAll(); next();
  }
  async function drillMove(m) {
    if (drillItem().kind === 'puz') return puzMove(m);
    if (drillItem().kind === 'rep') return repMove(m);
    const it = drillItem(), p = drill.pos, uci = p.uci(m), san = p.san(m);
    sel = -1; playSound(p, m);
    const okm = it.ok.find(o => o.uci === uci);
    if (okm) return drillRight(m, okm.san, okm.t);
    if (uci === it.playedUci) { drill.tries++; drill.msg = `זה בדיוק מה ששיחקת במשחק (${sanH(san)}) — נסה מהלך אחר.`; arrows = [uciArrow(uci, 'red')]; renderAll(); return; }
    busy = true; drill.msg = 'בודק את המהלך…'; renderCoach();
    const ep = epoch;
    try {
      const r = await askFen(it.fen, { onlyUci: [uci], maxDepth: 10, timeMs: 900 });
      if (ep !== epoch || !drill) return;
      busy = false;
      const cp = C.cpFromScore(r.lines[0].score);
      if (cp >= it.best - 60) return drillRight(m, san, 'גם זה מהלך טוב — המאמן מאשר!');
      drill.tries++;
      drill.msg = `${sanH(san)} — לא מספיק טוב (${cp < it.best - 250 ? 'אחריו מאבדים חומר או עמדה' : 'יש מהלך טוב ממנו'}). ${drill.tries >= 2 ? 'רוצה רמז?' : 'נסה שוב.'}`;
      arrows = [uciArrow(uci, 'red')];
    } catch (e) { busy = false; if (e === 'reset') return; }
    renderAll();
  }
  function drillRight(m, san, t) {
    const it = drillItem();
    drill.last = drill.pos.uci(m); drill.pos.make(m);
    drill.state = 'right'; drill.solved++;
    it.solved++; srsGrade(it, !drill.tries && !drill.hint);
    drill.msg = `✅ <b>נכון! ${sanH(san)}</b>${t ? ' — ' + t : ''}`;
    arrows = []; save(); renderAll();
  }
  function drillCard() {
    if (drillItem().kind === 'puz') return puzCard();
    if (drillItem().kind === 'rep') return repCard();
    const it = drillItem(), N = drill.items.length;
    let h = `<div class="card drill"><div class="ch"><span class="who">🎯 תרגול ${drill.k + 1}/${N}</span><span class="san">${esc(drill.label)}</span><span class="spacer"></span><button class="btn ghost" data-act="dexit">✕ סיום</button></div>`;
    const cl = C.CLS[it.cls];
    h += `<p style="margin:4px 0">במהלך <b>${sanH(it.mv)}</b> שיחקת את זה${cl ? ` — וזו הייתה <b>${cl.sym} ${cl.label}</b>` : ' — והחמצת הזדמנות'}. הלוח מראה את העמדה <b>לפני</b> המהלך.</p>`;
    if (drill.state === 'ask') {
      h += `<div class="oneline">🤔 <b>מצא מהלך טוב יותר</b> ושחק אותו על הלוח. קודם שאל: מה מאוים? יש לי שח, הכאה או איום?</div>`;
      if (drill.msg) h += `<div class="alert ${/לא מספיק|בדיוק/.test(drill.msg) ? 'dang' : 'hintbox'}">${drill.msg}</div>`;
      if (drill.hint >= 1) { const fr = it.ok[0].uci.slice(0, 2), pc = new E.Pos(it.fen).b[E.nameSq(fr)] & 7; h += `<div class="alert hintbox">💡 רמז: שחק עם ${C.DEF[pc]} שב-<bdi>${fr}</bdi>.${it.c ? ' הנושא: ' + learnChip(it.c) : ''}</div>`; }
      h += `<div class="btnrow">${drill.hint < 1 ? `<button class="btn hint" data-act="dhint">💡 רמז</button>` : ''}<button class="btn" data-act="dshow">👀 הראה תשובה</button><button class="btn" data-act="dnext">דלג ›</button></div>`;
    } else {
      if (drill.state === 'right') h += `<div class="alert book">${drill.msg}<br><span class="muted small">${it.box >= 5 ? '🎓 העמדה הזאת נלמדה — היא לא תחזור יותר.' : `🔁 תחזור אליך ${whenHe(it.at)} (${srsDots(it.box)}).`}</span></div>`;
      else h += `<div class="alert hintbox">👀 <b>התשובה:</b> ${it.ok.map(o => `${sanH(o.san)}${o.t ? ' — ' + o.t : ''}`).join('<br>')}<br><span class="muted small">העמדה הזאת תחזור אליך ${whenHe(it.at)} — ככה זוכרים (חזרה מרווחת).</span></div>`;
      if (it.why) h += `<div class="sub">ולמה ${sanH(it.played)} היה טעות</div>${ptsHtml([{ t: it.why, c: it.c, k: 'bad' }])}`;
      h += `<div class="btnrow"><button class="btn pri" data-act="dnext">${drill.k + 1 < N ? 'לעמדה הבאה ›' : 'סיום התרגול'}</button></div>`;
    }
    return h + `</div>`;
  }
  function drillAction(a) {
    if (!drill) return;
    if (a === 'dexit') return endDrill();
    if (drillItem().kind === 'rep') {
      if (a === 'dhint') { const it = drillItem(), m = drill.pos.parseSan(it.seq[drill.step]); drill.hint = 1; if (m) arrows = [uciArrow(drill.pos.uci(m), 'green')]; }
      if (a === 'dnext') {
        if (drill.k + 1 >= drill.items.length) { const n = drill.items.length, ok = drill.solved; endDrill(); toast(`📖 ${ok} מתוך ${n} פתיחות בלי טעות`); return; }
        drill.k++; loadDrill();
      }
      return renderAll();
    }
    if (drillItem().kind === 'puz') {
      if (a === 'dhint') { drill.hint = Math.min(2, drill.hint + 1); arrows = []; }
      if (a === 'dshow') return puzShow();
      if (a === 'dnext') {
        if (drill.k + 1 >= drill.items.length) { const n = drill.items.length, ok = drill.solved; if (drill.wp) { const m = wpFinish(); endDrill(); toast(m); return; } endDrill(); toast(`פתרת ${ok} מתוך ${n} · דירוג פאזלים ${S.puz.r}`); return; }
        drill.k++; loadDrill();
      }
      return renderAll();
    }
    if (a === 'dhint') { drill.hint = 1; arrows = []; }
    if (a === 'dshow') { const it = drillItem(); drill.state = 'shown'; srsMiss(it); arrows = it.ok.map((o, k) => uciArrow(o.uci, k ? 'blue' : 'green')); save(); }
    if (a === 'dnext') {
      if (drill.k + 1 >= drill.items.length) { const n = drill.items.length, ok = drill.solved; endDrill(); toast(`סיימת: פתרת ${ok} מתוך ${n}`); return; }
      drill.k++; loadDrill();
    }
    renderAll();
  }

  async function userMove(m) {
    const ep = epoch, pos = posAt(), ply = G.moves.length;
    const san = pos.san(m), uci = pos.uci(m);
    const tp = (turn && turn.ply === ply) ? turn : null;
    if (tp) tp.moved = true;
    G.moves.push({ uci, san, by: 'you', note: null });
    G.redo = []; // a new move replaces whatever was taken back
    tab = 'exp';
    busy = true; clearView();
    playSound(pos, m);
    renderAll(true);
    try {
      const pre = tp ? await tp.done : await analyzeTurn(ply);
      if (ep !== epoch) return;
      const res = pre.res;
      let line = res.lines.find(l => l.uci === uci && l.exact);
      if (!line) {
        const r = await ask(ply, { onlyUci: [uci], maxDepth: Math.max(3, res.depth), timeMs: 1000 });
        if (ep !== epoch) return;
        line = r.lines[0];
      }
      const hints = tp ? (tp.hint + (tp.botPeek ? 1 : 0)) : 0;
      G.moves[ply].note = buildUserNote(pos, m, line, pre, ply, hints);
      G.evalW = G.moves[ply].note.evalW;
      turn = null; save();
      renderAll();
      if (checkEnd()) { busy = false; return; }
      const nt = G.moves[ply].note;
      if (['mistake', 'blunder'].includes(nt.cls) && nt.alts && nt.alts.length && S.settings.pause !== false) {
        G.pause = ply; busy = false; save();
        lens = 'best:' + ply; applyLens(); renderAll(); coachTop();
        return;
      }
      await botTurn();
    } catch (e) { if (e !== 'reset') { console.warn(e); busy = false; } }
  }

  async function botTurn() {
    const ep = epoch, pos = posAt(), ply = G.moves.length;
    busy = true; botThinking = true; renderCoach();
    const t0 = Date.now();
    try {
      let uci = null, humanP = null;
      const H = humanParams(G.botRating);
      if (H) {
        try {
          const pr = await askMaia(H.model, ply);
          if (ep !== epoch) return;
          const pick = humanPick(pr, H, ply);
          if (pick) { uci = pick.uci; humanP = pick.p; }
        } catch (e) { if (e === 'reset') return; console.warn('maia', e); }
      }
      if (!uci) uci = bookMove();
      if (!uci) {
        const P = botParams(G.botRating);
        const res = await ask(ply, { maxDepth: P.depth, timeMs: P.time, multiPV: 99 });
        if (ep !== epoch) return;
        uci = pickBotMove(res);
      }
      const wait = Math.max(0, 500 + Math.random() * 400 - (Date.now() - t0));
      await sleep(wait);
      if (ep !== epoch) return;
      const m = pos.parseUci(uci);
      const san = pos.san(m);
      const note = buildBotNote(pos, m, ply);
      if (humanP != null) note.hp = Math.round(humanP * 100);
      G.moves.push({ uci, san, by: 'it', note });
      botThinking = false; busy = false;
      clearView();
      playSound(pos, m);
      save();
      if (posAt().status() === 'playing') { if (G.eg && egCheck()) return; startUserTurn(); renderAll(true); } // turn first, so the bot card opens hidden
      else { renderAll(true); checkEnd(); }
    } catch (e) { if (e !== 'reset') { console.warn(e); botThinking = false; busy = false; renderCoach(); } }
  }

  function checkEnd() {
    const p = posAt(), st = p.status();
    if (st === 'playing') return false;
    let result, reason;
    if (st === 'checkmate') { result = p.side === G.you ? 'loss' : 'win'; reason = 'מט'; }
    else { result = 'draw'; reason = { stalemate: 'פט', fifty: 'חוק 50 המהלכים', repetition: 'חזרה משולשת', insufficient: 'חומר לא מספיק' }[st]; }
    finishGame(result, reason);
    return true;
  }

  function finishGame(result, reason) {
    if (G.result) return;
    if (G.eg) { const D = EG_BY[G.eg]; const ok = D.goal === 'hold' ? result === 'draw' : result === 'win'; return egEnd(ok, ok ? (D.goal === 'hold' ? `תיקו (${reason}) — הגנת!` : reason === 'מט' ? 'מט!' : reason) : reason === 'פט' ? 'פט! למלך השחור לא נשארה אף משבצת — וזה תיקו. השאר לו משבצת עד המט.' : reason === 'כניעה' ? 'ויתרת — אפשר לנסות שוב.' : `${reason}.`); }
    const score = result === 'win' ? 1 : result === 'draw' ? 0.5 : 0;
    const Rb = G.botRating, Ru = S.rating;
    const exp = 1 / (1 + Math.pow(10, (Rb - Ru) / 400));
    let K = S.games.length < 10 ? 40 : 24;
    if (G.takebacks) K = K / 2;
    const delta = Math.round(K * (score - exp));
    const old = S.rating;
    S.rating = clamp(S.rating + delta, 100, 3200);
    const yours = G.moves.filter(m => m.by === 'you' && m.note);
    const accs = yours.filter(m => m.note.acc != null).map(m => m.note.acc);
    const acc = accs.length ? Math.round(accs.reduce((a, x) => a + x, 0) / accs.length) : null;
    const hints = yours.reduce((a, m) => a + (m.note.hints || 0), 0);
    const op = Book.identify(sansTo(G.moves.length));
    G.result = { result, reason, delta, acc, old, now: S.rating, hints };
    const x = Profile.record(G, Book, result);
    S.drills = srsAll().filter(d => d.box < 5 && d.gid !== G.id).concat(drillItemsFromGame().map(d => Object.assign(d, { box: 0, at: Date.now() + DAY - 36e5 }))).slice(-60);
    S.games.push({ id: G.id, d: Date.now(), r: result, reason, you: G.you, bot: Rb, delta, rating: S.rating, acc, n: G.moves.length, op: op ? op.n : null, tb: G.takebacks, hints, x });
    PROF = null;
    epoch++; busy = false; botThinking = false; turn = null;
    tab = 'exp'; save(); clearView(); renderAll(); coachTop();
  }

  // Undo takes back your last move (and the computer's answer); redo puts them back, notes and all.
  function undo() {
    if (!G || !G.moves.length) return;
    epoch++; resetWorker(); G.pause = null;
    const popped = [];
    while (G.moves.length) { const m = G.moves.pop(); popped.unshift(m); if (m.by === 'you') break; }
    if (G.result) { const wasEg = G.result.eg; G.result = null; if (!wasEg) { S.games.pop(); PROF = null; S.drills = (S.drills || []).filter(d => d.gid !== G.id); } }
    G.takebacks++;
    if (popped.every(m => m.note)) (G.redo || (G.redo = [])).push(popped); else G.redo = [];
    afterJump(); toast('המהלך בוטל');
    next();
  }
  function redo() {
    if (!G || !G.redo || !G.redo.length) return;
    epoch++; resetWorker(); G.pause = null;
    G.moves.push(...G.redo.pop());
    G.takebacks = Math.max(0, G.takebacks - 1);
    afterJump(); toast('המהלך הוחזר');
    if (!checkEnd()) next();
  }
  function afterJump() {
    if (lab) exitLab();
    askLog = [];
    busy = false; botThinking = false; turn = null; clearView();
    const e = findEvalAt(G.moves.length - 1); G.evalW = e != null ? e : 20;
    save(); renderAll();
  }

  // ================= notes =================
  const GOOD = ['book', 'best', 'excellent', 'good'];
  function buildUserNote(pos, m, line, pre, ply, hints) {
    const res = pre.res, I = pre.ideas;
    const us = pos.side, uci = pos.uci(m), san = pos.san(m);
    const best = res.lines[0];
    const sansAfter = sansTo(ply).concat(san);
    const inBook = Book.inBook(sansAfter);
    const bestCp = C.cpFromScore(best.score), mvCp = C.cpFromScore(line.score);
    const cls = C.classify(bestCp, mvCp, best.uci === uci, inBook);
    if (!['book', 'best'].includes(cls.k) && cls.loss >= 8) {
      const sw = C.pvSwing(pos, line.pv, us, 6).delta, bw = C.pvSwing(pos, best.pv, us, 6).delta;
      if (bw - sw >= 250 && cls.loss >= 15) cls.k = 'blunder';
      else if (bw - sw >= 150 && ['excellent', 'good', 'inaccuracy'].includes(cls.k)) cls.k = 'mistake';
    }
    const good = GOOD.includes(cls.k);
    const d = C.describeMove(pos, m, { who: 'you', movedBefore: s => movedBefore(ply, us, s) });
    let pts = d.pts;
    if (good) {
      const looksLoose = pts.some(p => (p.c === 'hanging-pieces' && p.k === 'bad') || (p.c === 'piece-values' && p.k === 'warn'));
      if (looksLoose) {
        pts = pts.filter(p => !(p.c === 'hanging-pieces' && p.k === 'bad') && !(p.c === 'piece-values' && p.k === 'warn'));
        const sw = C.pvSwing(pos, line.pv, us, 4).delta;
        if (sw <= -150) pts.push({ t: 'הקרבה אמיתית! אתה נותן חומר, אבל ההמשך מצדיק את זה.', c: 'gambits', k: 'good' });
        else pts.push({ t: 'זה נראה לא מוגן, אבל אם המחשב ייקח — זה יעלה לו ביוקר. יש כאן נקודה טקטית.', c: 'hanging-pieces', k: 'good' });
      }
    }
    if (['mistake', 'blunder'].includes(cls.k)) pts = pts.filter(p => !(p.k === 'good' && ['development', 'center', 'fianchetto', 'outposts', 'open-files'].includes(p.c)));
    if (pos.legalMoves().length === 1) pts.unshift({ t: 'מהלך כפוי — זה היה המהלך החוקי היחיד.', c: null, k: 'info' });
    else if (good && C.mateIn(line.score) < 0) pts.push({ t: 'העמדה אבודה (מט בדרך) — אבל זו הייתה ההגנה העיקשת ביותר.', c: 'when-behind', k: 'info' });
    if (!good) pts = pts.filter(p => !(p.c === 'piece-activity' && p.k === 'info'));
    if (!pts.length) pts.push({ t: good ? 'מהלך שקט ששומר על העמדה.' : 'מהלך שקט — אבל ראה למטה למה הוא בעייתי.', c: null, k: 'info' });

    // Did you notice the danger? Did you find the tactic?
    const aware = [], flags = { threat: null, tactic: null, motif: null };
    const reply = line.pv && line.pv[1];
    if (!good && reply) flags.reply = reply; // the answer you didn't see — drawn on the board
    const dangerSqs = (I.danger || []).map(x => x.sq);
    const lastBot = G.moves[ply - 1];
    const recapture = lastBot && lastBot.by === 'it' && /x/.test(lastBot.san) && uci.slice(2, 4) === lastBot.uci.slice(2, 4);
    if ((pre.threat || dangerSqs.length) && !recapture) {
      const what = pre.threat ? `המחשב איים ב-${sanH(pre.threat.san)}${pre.threat.desc ? ' (' + pre.threat.desc + ')' : ''}` : `${I.danger[0].name} היה מותקף`;
      if (good) { flags.threat = 'seen'; aware.push({ t: `שמת לב לסכנה: ${what} — והמהלך שלך מטפל בזה.`, c: pre.threat ? pre.threat.c : 'hanging-pieces', k: 'good' }); }
      else if (reply && ((pre.threat && reply === pre.threat.move) || dangerSqs.includes(reply.slice(2, 4)))) flags.threat = 'missed', aware.push({ t: `פספסת סכנה: ${what}, והמהלך שלך לא טיפל בזה. לפני כל מהלך שאל: על מה המהלך האחרון של המחשב תוקף?`, c: 'blunder-check', k: 'bad' });
    }
    if (I.tactic) {
      const t = I.tactic;
      const found = uci === t.line.uci || (t.kind === 'mate' ? C.mateIn(line.score) > 0 : ['best', 'excellent'].includes(cls.k));
      flags.tactic = found ? 'found' : 'missed'; flags.motif = t.motif; flags.tacUci = t.line.uci;
      if (found) aware.push({ t: t.kind === 'mate' ? 'מצאת את המט! 🎯' : 'מצאת את הטקטיקה! 🎯 בדיוק כך מזהים הזדמנות.', c: t.motif, k: 'good' });
      else aware.push({ t: t.kind === 'mate' ? `היה לך כאן מט כפוי (${sanH(t.line.san)}). חפש תמיד קודם שחים!` : `החמצת הזדמנות: היה אפשר לזכות בכ-${plural(Math.round(t.gain / 100), 'נקודה אחת', 'נקודות')} חומר עם ${sanH(t.line.san)}.`, c: t.motif, k: 'tactic' });
    }

    let why = [];
    if (!good) why = C.explainMistake(pos, m, line, best, ply + (startSide() === 1 ? 1 : 0));
    let repeat = null;
    if (['mistake', 'blunder'].includes(cls.k)) {
      const tags = new Set(why.concat(pts.filter(p => p.k === 'bad'), aware.filter(p => p.k !== 'good')).map(p => p.c).filter(Boolean));
      tags.forEach(c => { S.issues[c] = (S.issues[c] || 0) + 1; });
      const rep = [...tags].filter(c => LS[c] && S.issues[c] >= 3).sort((a, b) => S.issues[b] - S.issues[a])[0];
      if (rep) repeat = { c: rep, n: S.issues[rep] };
    }

    // What else was possible (on the position before your move)
    const alts = (I.cands || []).filter(c => c.uci !== uci).slice(0, 3).map(c => ({ san: c.san, uci: c.uci, cp: c.cp, t: c.t, c: c.c }));

    // The plan from here (as if it were your move again)
    let plan = [];
    const after = pos.clone(); after.make(m);
    if (!after.inCheck() && after.status() === 'playing' && Math.abs(mvCp) < 9000) {
      after.makeNull();
      try { plan = C.planAdvice(after, { castled, lines: [] }).slice(0, 3); } catch (e) { plan = []; }
    }

    const ex = Book.exact(sansAfter);
    return {
      cls: cls.k, acc: Math.round(cls.acc), pts, why, aware, alts, plan, hints, flags, repeat, phase: phaseOf(pos, ply),
      refute: !good && line.pv && line.pv[1] ? line.pv[1] : null,
      evalW: scoreWhite(mvCp, us), evalYou: mvCp, bestYou: bestCp,
      opening: ex ? ex.n : null, book: inBook
    };
  }

  // Game phase of a position: endgame when little material is left, opening in the first 10 moves.
  function phaseOf(pos, ply) {
    let np = 0;
    for (const s of pos.pieces()) { const t = pos.b[s] & 7; if (t >= 2 && t <= 5) np += E.VALUE[t]; }
    if (np <= 3000) return 'end';
    const full = Math.floor((ply + startSide()) / 2) + 1;
    return full <= 10 ? 'open' : 'mid';
  }

  function buildBotNote(pos, m, ply) {
    const d = C.describeMove(pos, m, { who: 'it', movedBefore: s => movedBefore(ply, pos.side, s) });
    const sansAfter = sansTo(ply).concat(pos.san(m));
    const inBook = Book.inBook(sansAfter), ex = Book.exact(sansAfter);
    const pts = d.pts.slice();
    if (inBook) pts.unshift({ t: ex ? `מהלך תיאוריה: זו <b>${bt(ex.n)}</b>.` : 'מהלך פתיחה מקובל (תיאוריה).', c: ex ? ex.f : 'opening-repertoire', k: 'info' });
    if (!pts.length) pts.push({ t: 'מהלך שקט — המחשב משפר את העמדה שלו.', c: 'piece-activity', k: 'info' });
    return { pts, opening: ex ? ex.n : null, book: inBook };
  }

  function buildIdeas(pos, res, threat, ply) {
    const us = pos.side, sans = sansTo(ply);
    const lines = res.lines.filter(l => l.exact).slice(0, 3);
    const best = lines[0] || res.lines[0];
    const I = { check: pos.inCheck(), alerts: [], danger: [], book: [], plan: [], cands: [], tactic: null };
    if (threat) I.alerts.push(threat.pt);
    const threatTo = threat ? threat.move.slice(2, 4) : null;
    const danger = C.dangerNow(pos).filter(x => E.sqName(x.s) !== threatTo);
    I.danger = danger.map(x => ({ sq: E.sqName(x.s), name: x.name }));
    if (danger.length) I.alerts.push({ t: `${danger[0].name} מותקף ויכול ללכת לאיבוד — הגן עליו, הזז אותו (או צור איום גדול יותר).`, c: 'hanging-pieces', k: 'threat' });
    const mi = C.mateIn(best.score);
    if (mi > 0) I.tactic = { kind: 'mate', n: mi, line: best, motif: 'mate-patterns', text: mi === 1 ? 'יש לך <b>מט במהלך אחד</b>! תמצא אותו?' : `יש לך <b>מט כפוי ב-${mi} מהלכים</b>! התחל משחים.` };
    else {
      const sw = C.pvSwing(pos, best.pv, us, 5).delta;
      if (sw >= 180 && C.cpFromScore(best.score) > 120) {
        const d = C.describeMove(pos, pos.parseUci(best.uci), { who: 'you' });
        const tac = d.pts.find(p => p.k === 'tactic' || p.k === 'threat');
        const free = d.pts.find(p => /בחינם/.test(p.t));
        const motif = tac ? tac.c : free ? 'hanging-pieces' : 'checks-captures-threats';
        const what = tac ? lessonTitle(tac.c) : free ? 'כלי שאפשר לקחת בחינם' : 'רצף של מהלכים כופים';
        const n = Math.round(sw / 100);
        I.tactic = { kind: 'win', gain: sw, line: best, motif, text: `<b>יש כאן טקטיקה!</b> אפשר לזכות בכ-${plural(n, 'נקודה אחת', 'נקודות')} חומר — חפש <b>${esc(what)}</b>.` };
      }
    }
    if (G.start === E.START_FEN && sans.length < 20 && Book.inBook(sans)) {
      I.book = Book.continuations(sans).slice(0, 4).map(c => { const m = pos.parseSan(c.san); return m ? { san: c.san, uci: pos.uci(m), name: c.best.n, idea: c.best.i } : null; }).filter(Boolean);
    }
    try { I.plan = C.planAdvice(pos, { castled, lines }); } catch (e) { I.plan = []; }
    I.cands = lines.map(l => {
      const m = pos.parseUci(l.uci);
      const d = C.describeMove(pos, m, { who: 'you', movedBefore: s => movedBefore(ply, us, s) });
      const ok = d.pts.filter(p => !(p.c === 'hanging-pieces' && p.k === 'bad') && !(p.c === 'piece-values' && p.k === 'warn'));
      const top = ok.find(p => p.k === 'tactic' || p.k === 'threat') || ok.find(p => p.k === 'good') || ok.find(p => p.k === 'info') || ok[0] || { t: 'שומר על האיזון — המנוע אוהב את המהלך הזה.', c: null };
      return { san: l.san, uci: l.uci, cp: C.cpFromScore(l.score), t: top.t, c: top.c, pv: l.pvSan.slice(0, 5) };
    });
    return I;
  }

  // ================= board =================
  const boardEl = $('board');
  const sqEls = [];
  let piecesLayer, svgLayer;
  function buildBoard() {
    boardEl.innerHTML = '';
    for (let i = 0; i < 64; i++) { const d = document.createElement('div'); d.className = 'sq'; d.setAttribute('role', 'button'); d.tabIndex = -1; d.style.left = (i % 8) * 12.5 + '%'; d.style.top = Math.floor(i / 8) * 12.5 + '%'; boardEl.appendChild(d); sqEls.push(d); }
    sqEls[0].tabIndex = 0;
    piecesLayer = document.createElement('div'); piecesLayer.style.cssText = 'position:absolute;inset:0'; piecesLayer.setAttribute('aria-hidden', 'true'); boardEl.appendChild(piecesLayer);
    svgLayer = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svgLayer.setAttribute('class', 'arrows'); svgLayer.setAttribute('viewBox', '0 0 8 8'); boardEl.appendChild(svgLayer);
  }
  const isFlipped = () => (drill ? drillItem().you === 1 : G ? (G.you === 1) !== !!G.flipped : false);
  const curPos = () => (drill ? drill.pos : lab ? lab.pos : posAt());
  function disp(sq) { const f = sq & 7, r = sq >> 4; const fl = isFlipped(); return { c: fl ? 7 - f : f, r: fl ? r : 7 - r }; }
  function sqAt(c, r) { const fl = isFlipped(); const f = fl ? 7 - c : c, rk = fl ? r : 7 - r; return rk * 16 + f; }
  const pieceKey = p => ((p >> 3) ? 'b' : 'w') + ' pnbrqk'[p & 7];

  function shownPly() {
    if (preView != null) return preView;
    if (viewPly == null) return G.moves.length;
    return viewPly + 1;
  }
  function canMove() { if (drill) return drill.state === 'ask' && !busy; if (lab) return !lab.busy && !lab.loading; return G && !G.result && G.pause == null && viewPly == null && preView == null && !busy && posAt().side === G.you; }

  function renderBoard(animate) {
    const n = shownPly(), p = drill ? drill.pos : lab ? lab.pos : posAt(n);
    const last = drill ? drill.last : lab ? lab.last : n > 0 ? G.moves[n - 1].uci : null;
    const lf = last ? E.nameSq(last.slice(0, 2)) : -1, lt = last ? E.nameSq(last.slice(2, 4)) : -1;
    const targets = sel >= 0 ? p.legalMoves().filter(m => E.mFrom(m) === sel).map(m => E.mTo(m)) : [];
    const chk = p.inCheck() ? p.ksq[p.side] : -1;
    for (let i = 0; i < 64; i++) {
      const c = i % 8, r = Math.floor(i / 8), sq = sqAt(c, r);
      const el = sqEls[i];
      let cls = 'sq ' + (((sq >> 4) + (sq & 7)) % 2 ? 'l' : 'd');
      if (sq === lf || sq === lt) cls += ' last';
      if (sq === sel) cls += ' sel';
      if (sq === chk) cls += ' chk';
      if (targets.includes(sq)) cls += p.b[sq] ? ' ring' : ' dot';
      el.className = cls;
      { const pc = p.b[sq], nm = 'abcdefgh'[sq & 7] + ((sq >> 4) + 1);
        const al = nm + (pc ? `, ${PNAME[' PNBRQK'[pc & 7]] || 'רגלי'} ${pc & 8 ? 'שחור' : 'לבן'}` : '') + (sq === sel ? ', נבחר' : targets.includes(sq) ? ', אפשר לזוז לכאן' : '') + (sq === chk ? ', בשח' : '');
        if (el._al !== al) { el.setAttribute('aria-label', al); el._al = al; el.dataset.sq = sq; } }
      let lab = '';
      if (S.settings.coords) {
        if (r === 7) lab += `<span class="coord f">${'abcdefgh'[sq & 7]}</span>`;
        if (c === 0) lab += `<span class="coord r">${(sq >> 4) + 1}</span>`;
      }
      if (el._lab !== lab) { el.innerHTML = lab; el._lab = lab; }
    }
    // keep the piece elements that did not change (rebuilding all 32 images made the board flicker on iPhone)
    const old = new Map();
    piecesLayer.querySelectorAll('.pc').forEach(el => { if (!el.classList.contains('drag')) old.set(el.dataset.k, el); else el.remove(); });
    piecesLayer.querySelectorAll('.mbadge').forEach(el => el.remove());
    for (const sq of p.pieces()) {
      const d = disp(sq), k = sq + ':' + p.b[sq] + ':' + d.c + d.r;
      const fresh = !(animate && sq === lt && lf >= 0);
      if (fresh && old.has(k)) { old.delete(k); continue; }
      const el = document.createElement('div');
      el.className = 'pc'; el.dataset.sq = sq; el.dataset.k = k;
      el.style.left = d.c * 12.5 + '%'; el.style.top = d.r * 12.5 + '%';
      el.style.backgroundImage = `url("${PIECE_IMG[pieceKey(p.b[sq])]}")`;
      if (!fresh) {
        const f = disp(lf);
        el.style.transform = `translate(${(f.c - d.c) * 100}%,${(f.r - d.r) * 100}%)`;
        requestAnimationFrame(() => requestAnimationFrame(() => { el.classList.add('anim'); el.style.transform = ''; }));
      }
      piecesLayer.appendChild(el);
    }
    old.forEach(el => el.remove());
    if (!drill && !lab && n > 0 && lt >= 0) {
      const mv = G.moves[n - 1], nt = mv.note;
      const k = nt && nt.cls ? nt.cls : nt && nt.book ? 'book' : null;
      if (k) { const d = disp(lt), b = document.createElement('div'); b.className = 'mbadge c-' + k; b.textContent = C.CLS[k].sym; b.style.left = `calc(${(d.c + 1) * 12.5}% - 19px)`; b.style.top = `calc(${d.r * 12.5}% + 1px)`; piecesLayer.appendChild(b); }
    }
    boardEl.classList.toggle('past', preView != null);
    drawArrows(); renderCap();
  }

  function arrowPath(x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
    const sw = 0.09, hw = 0.24, hl = 0.36, start = 0.18;
    const sx = x1 + ux * start, sy = y1 + uy * start, bx = x2 - ux * hl, by = y2 - uy * hl;
    const pts = [[sx + nx * sw, sy + ny * sw], [bx + nx * sw, by + ny * sw], [bx + nx * hw, by + ny * hw], [x2, y2], [bx - nx * hw, by - ny * hw], [bx - nx * sw, by - ny * sw], [sx - nx * sw, sy - ny * sw]];
    return pts.map(p => p[0].toFixed(3) + ',' + p[1].toFixed(3)).join(' ');
  }
  const ARROW_COL = { green: 'rgba(60,170,90,.85)', blue: 'rgba(60,130,230,.85)', red: 'rgba(225,60,50,.85)', gold: 'rgba(210,160,40,.9)', purple: 'rgba(150,100,230,.85)' };
  function arrowsSvg(list, flipped) {
    return list.map(a => {
      const f = E.nameSq(a.from), t = E.nameSq(a.to);
      const pos = s => { const fl = s & 7, r = s >> 4; return flipped ? [7 - fl + 0.5, r + 0.5] : [fl + 0.5, 7 - r + 0.5]; };
      const [x1, y1] = pos(f), [x2, y2] = pos(t);
      return `<polygon points="${arrowPath(x1, y1, x2, y2)}" fill="${ARROW_COL[a.color] || ARROW_COL.green}"${a.op != null && a.op < 1 ? ` fill-opacity="${a.op}"` : ''}/>`;
    }).join('');
  }
  const MARK_COL = { red: 'rgba(235,70,55,.95)', gold: 'rgba(240,190,40,.98)', green: 'rgba(60,180,95,.95)', blue: 'rgba(70,140,240,.95)', purple: 'rgba(160,110,240,.95)' };
  function marksSvg(list, flipped) {
    const xy = s => { const fl = s & 7, r = s >> 4; return flipped ? [7 - fl + 0.5, r + 0.5] : [fl + 0.5, 7 - r + 0.5]; };
    return list.map(m => { const [x, y] = xy(E.nameSq(m.sq)); return `<circle cx="${x}" cy="${y}" r="0.43" fill="none" stroke="${MARK_COL[m.color] || MARK_COL.gold}" stroke-width="0.09"/>`; }).join('');
  }
  function labelsSvg(list, flipped) {
    const xy = s => { const fl = s & 7, r = s >> 4; return flipped ? [7 - fl + 0.5, r + 0.5] : [fl + 0.5, 7 - r + 0.5]; };
    const used = {};
    return list.filter(a => a.label).map(a => { let [x, y] = xy(E.nameSq(a.to)); const k = a.to, c = used[k] = (used[k] || 0) + 1; if (c > 1) x -= 0.42 * (c - 1); return `<g><circle cx="${x + 0.3}" cy="${y - 0.3}" r="0.2" fill="${ARROW_COL[a.color] || ARROW_COL.green}" stroke="#fff" stroke-width="0.03"/><text x="${x + 0.3}" y="${y - 0.3}" font-size="0.26" font-weight="700" fill="#fff" text-anchor="middle" dominant-baseline="central">${a.label}</text></g>`; }).join('');
  }
  function drawArrows() { if (svgLayer) { const f = isFlipped(); svgLayer.innerHTML = marksSvg(marks, f) + arrowsSvg(arrows, f) + labelsSvg(arrows, f); } }
  const uciArrow = (u, color) => ({ from: u.slice(0, 2), to: u.slice(2, 4), color });

  // ---- input ----
  let drag = null;
  function sqFromPoint(x, y) {
    const r = boardEl.getBoundingClientRect();
    const c = Math.floor((x - r.left) / r.width * 8), rr = Math.floor((y - r.top) / r.height * 8);
    if (c < 0 || c > 7 || rr < 0 || rr > 7) return -1;
    return sqAt(c, rr);
  }
  boardEl.addEventListener('pointerdown', e => {
    ensureAudio();
    if (rv && G && G.result && !lab) return;
    if (!drill && !lab && (viewPly != null || preView != null)) { clearView(); renderAll(); return; }
    if (!canMove()) { if (G && !G.result && busy) toast(botThinking ? 'המחשב חושב…' : 'המאמן בודק…'); return; }
    const sq = sqFromPoint(e.clientX, e.clientY); if (sq < 0) return;
    if (tapSquare(sq)) {
      const el = piecesLayer.querySelector(`.pc[data-sq="${sq}"]`);
      if (el) { drag = { sq, x0: e.clientX, y0: e.clientY, el, moved: false }; boardEl.setPointerCapture(e.pointerId); }
    }
  });
  // returns true when a piece of yours got selected
  function tapSquare(sq) {
    const p = curPos();
    if (sel >= 0 && sel !== sq && tryMove(p, sel, sq)) return false;
    const pc = p.b[sq];
    if (pc && (pc >> 3) === p.side) { sel = sq; renderBoard(); return true; }
    sel = -1; renderBoard(); return false;
  }
  // keyboard: arrows move between squares, Enter/Space selects or moves (screen readers activate with a click)
  boardEl.addEventListener('keydown', e => {
    const t = e.target, i = sqEls.indexOf(t); if (i < 0) return;
    const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }[e.key];
    if (d) { e.preventDefault(); const j = i + d; if (j >= 0 && j < 64 && !(Math.abs(d) === 1 && Math.floor(j / 8) !== Math.floor(i / 8))) { t.tabIndex = -1; sqEls[j].tabIndex = 0; sqEls[j].focus(); } return; }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (canMove()) tapSquare(+t.dataset.sq); }
  });
  boardEl.addEventListener('click', e => { if (e.detail === 0 && sqEls.includes(e.target) && canMove()) tapSquare(+e.target.dataset.sq); }); // assistive-tech activation
  boardEl.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    drag.moved = true; drag.el.classList.add('drag');
    drag.el.style.transform = `translate(${dx}px,${dy}px) scale(1.12)`;
  });
  function endDrag(e) {
    if (!drag) return;
    const d = drag; drag = null;
    if (!d.moved) return;
    const sq = sqFromPoint(e.clientX, e.clientY);
    d.el.classList.remove('drag'); d.el.style.transform = '';
    if (sq >= 0 && sq !== d.sq) { const p = curPos(); tryMove(p, d.sq, sq); }
  }
  boardEl.addEventListener('pointerup', endDrag);
  boardEl.addEventListener('pointercancel', () => { if (drag) { drag.el.classList.remove('drag'); drag.el.style.transform = ''; drag = null; } });

  function tryMove(p, from, to) {
    const ms = p.legalMoves().filter(m => E.mFrom(m) === from && E.mTo(m) === to);
    if (!ms.length) return false;
    if (ms.length > 1) { choosePromotion(p, ms); return true; }
    submitMove(ms[0]);
    return true;
  }
  function choosePromotion(p, ms) {
    const col = p.side ? 'b' : 'w';
    openSheet({ title: 'הכתרה ל…', render: body => {
      body.innerHTML = `<div class="promo">${[5, 4, 3, 2].map(t => `<button data-t="${t}" style="background-image:url('${PIECE_IMG[col + ' pnbrqk'[t]]}')" aria-label="${C.NAME[t]}"></button>`).join('')}</div><p class="muted small" style="text-align:center">כמעט תמיד בוחרים מלכה.</p>`;
      body.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { const t = +b.dataset.t; closeSheet(); submitMove(ms.find(m => E.mPromo(m) === t)); });
    } });
  }

  // ================= sound =================
  let actx = null;
  function ensureAudio() { if (S.settings.voice !== false) unlockVoice(); if (!actx && S.settings.sound) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } } }
  function beep(f, d, v) {
    if (!actx || !S.settings.sound) return;
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = 'triangle'; o.frequency.value = f; g.gain.value = v || 0.06;
    g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + d);
    o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + d);
  }
  function playSound(pos, m) {
    const q = pos.clone(); q.make(m);
    { const sr = $('sr'); if (sr) sr.textContent = (pos.side === 0 ? 'לבן: ' : 'שחור: ') + sanSay(pos.san(m)); }
    if (q.inCheck()) { beep(740, 0.12, 0.07); setTimeout(() => beep(980, 0.12, 0.06), 90); }
    else if (E.mFlag(m) & E.F_CAP) beep(330, 0.12, 0.09);
    else beep(520, 0.07, 0.06);
  }

  // ================= rendering =================
  // Browse the game move by move (like chess.com): -1 = the starting position, null = now
  function navTo(v) {
    if (lab) return labStepTo(v == null ? labSeq().length : v < 0 ? 0 : v);
    if (rv && G && G.result) return v == null ? rvNextKey(1) : rvGo(v); // in the review: ⏭ = the next moment that matters
    if (!G || drill) return;
    const n = G.moves.length;
    if (v != null) v = clamp(v, -1, n - 1);
    if (v === n - 1) v = null;
    clearView(); viewPly = v; renderAll();
  }
  function navStep(d) {
    if (lab) return labStepTo(lab.step + d);
    if (rv && G && G.result) return rvGo(rv.i + d);
    if (!G || drill) return;
    const n = G.moves.length, cur = viewPly == null ? n - 1 : viewPly;
    if (d > 0 && viewPly == null) { toast(G.redo && G.redo.length ? 'זו העמדה הנוכחית — "החזר" מחזיר מהלך שביטלת' : 'זו העמדה הנוכחית'); return; }
    if (d < 0 && cur < 0) return;
    navTo(cur + d);
  }
  function renderAll(animate) { renderHeader(); renderOpening(); renderBoard(animate); renderEval(); renderStrip(); renderRvBar(); renderCoach(); }
  function renderRvBar() {
    const el = $('rvBar'); if (!el) return;
    const on = !!(rv && G && G.result && G.moves.length);
    el.classList.toggle('hidden', !on);
    el.innerHTML = on ? rvGraph(46) : '';
    if (on) bindCoach(el);
  }
  function renderHeader() {
    $('rYou').textContent = S.rating;
    $('rBot').textContent = G && G.eg ? 'תרגול סיום' : 'מחשב ' + (G ? G.botRating : botRating());
    renderCtrl();
  }
  function renderCtrl() {
    const n = G ? G.moves.length : 0, cur = viewPly == null ? n - 1 : viewPly;
    $('navFirst').classList.toggle('off', cur < 0);
    $('navPrev').classList.toggle('off', cur < 0);
    $('navNext').classList.toggle('off', viewPly == null);
    $('navLast').classList.toggle('off', viewPly == null && !(rv && G && G.result));
    $('undoBtn').classList.toggle('off', !(G && G.moves.some(m => m.by === 'you')));
    $('redoBtn').classList.toggle('off', !(G && G.redo && G.redo.length));
    $('redoBtn').style.display = G && G.redo && G.redo.length ? '' : 'none';
  }
  function renderOpening() {
    if (lab && lab.kind === 'plan') { $('openingName').innerHTML = `🧭 חדר אסטרטגיה — ${Profile.PHASE_NAME[lab.phase]}`; return; }
    if (lab) { $('openingName').innerHTML = `🔬 מעבדת טעויות — ${pieceWord(lab.played.san)}`; return; }
    if (rv && G && G.result) { $('openingName').innerHTML = '🎬 סקירת המשחק'; return; }
    if (G && G.eg && EG_BY[G.eg] && !drill && !lab) { $('openingName').innerHTML = `🏁 מאמן סיומים — ${esc(EG_BY[G.eg].t)}`; return; }
    if (drill) { $('openingName').innerHTML = drillItem().kind === 'rep' ? '📖 הפתיחות שלך — ' + (drillItem().o ? bt(drillItem().o.n) : '') : drillItem().kind === 'puz' ? '🧩 פאזלים — טקטיקה יומית' : '🎯 תרגול — מצא את המהלך הטוב יותר'; return; }
    const n = shownPly(), sans = sansTo(n);
    const leave = theoryLeave(sans);
    const at = openingAt(leave ? sans.slice(0, leave - 1) : sans);
    const who = leave ? (G.moves[leave - 1].by === 'you' ? 'יצאת מהתיאוריה' : 'המחשב יצא מהתיאוריה') : '';
    const pn = $('phaseNow');
    if (pn && G) { const ph = phaseOf(posAt(n), n); const accs = G.moves.slice(0, n).filter(m => m.by === 'you' && m.note && m.note.acc != null).map(m => m.note.acc); pn.innerHTML = ['open', 'mid', 'end'].map(k => `<span class="${k === ph ? 'on' : ''}">${{ open: '📖', mid: '⚔️', end: '🏁' }[k]} ${Profile.PHASE_NAME[k]}</span>`).join('') + (accs.length ? `<span class="accnow">דיוק ${Math.round(accs.reduce((a, x) => a + x, 0) / accs.length)}%</span>` : ''); }
    const ph = G ? phaseOf(posAt(n), n) : 'open', accs = G ? G.moves.slice(0, n).filter(m => m.by === 'you' && m.note && m.note.acc != null).map(m => m.note.acc) : [];
    const tag = `<span class="phtag ph-${ph}">${{ open: '📖 פתיחה', mid: '⚔️ אמצע', end: '🏁 סיום' }[ph]}${accs.length ? ` · ${Math.round(accs.reduce((a, x) => a + x, 0) / accs.length)}%` : ''}</span>`;
    $('openingName').innerHTML = tag + (at ? `📖 ${at.html}${leave ? ` <span class="muted">· ${who}</span>` : ''}` : (n ? `<span class="muted">${who || 'פתיחה ללא שם'}</span>` : '📖 פתיחות והגנות — הקש ללמוד'));
  }
  function renderEval() {
    if (!G) return;
    let ew = G.evalW || 0;
    const at = viewPly != null ? viewPly : preView != null ? preView - 1 : null;
    if (at != null) { const nt = findEvalAt(at); ew = nt != null ? nt : 20; }
    if (lab && lab.evalW != null) ew = lab.evalW;
    const youW = G.you === 0;
    const pctW = C.winPct(clamp(ew, -2000, 2000));
    const fw = youW ? pctW : 100 - pctW;
    $('evalFill').style.width = fw + '%'; $('evalbar').classList.toggle('lo', fw < 16);
    $('evalTxt').textContent = C.fmtEval(youW ? ew : -ew);
  }
  function findEvalAt(i) { for (let j = i; j >= 0; j--) { const n = G.moves[j].note; if (n && n.evalW != null) return n.evalW; } return null; }

  const CLS_COLOR = { book: 'var(--book)', best: 'var(--acc)', excellent: 'var(--acc)', good: '#a9dcb0', inaccuracy: 'var(--warn)', mistake: '#f39a5a', blunder: 'var(--bad)' };
  function renderStrip() {
    const el = $('strip');
    el.innerHTML = G.moves.map((m, i) => {
      const n = m.note, cls = n && n.cls ? C.CLS[n.cls] : null;
      const sym = cls ? `<i class="cb c-${n.cls}">${cls.sym}</i>` : '';
      return `<button class="mv ${m.by === 'you' ? 'you' : ''} ${viewPly === i ? 'on' : ''}" data-i="${i}"><span class="n">${moveNo(i)}</span>${esc(m.san)}${sym}</button>`;
    }).join('');
    el.querySelectorAll('.mv').forEach(b => b.onclick = () => { const i = +b.dataset.i; const v = (viewPly === i || (viewPly == null && i === G.moves.length - 1 && !G.result)) ? null : i; clearView(); viewPly = v; renderAll(); });
    const on = el.querySelector('.on');
    if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' }); else el.scrollLeft = viewPly === -1 ? 0 : el.scrollWidth;
  }

  function learnChip(c) { return c && LS[c] ? ` <button class="learn" data-l="${c}">${esc(LS[c].t)}</button>` : ''; }
  function ptsHtml(pts) { return `<ul class="pts">${pts.map(p => `<li class="${p.k}">${p.t}${learnChip(p.c)}</li>`).join('')}</ul>`; }
  const evalBadge = cpYou => `<span class="badge ev" dir="ltr">${C.fmtEval(cpYou)}</span>`;
  const fmtYou = cp => `<span class="ce" dir="ltr">${C.fmtEval(cp)}</span>`;

  function openingBlurb(name, compact) {
    const o = Book.list.find(x => x.n === name); if (!o) return '';
    const youW = G.you === 0;
    return `<div class="alert book"><b>📖 ${bt(o.n)}</b><br>${bt(o.i)}${compact ? '' : `<br><span class="muted small">התוכנית שלך (${youW ? 'לבן' : 'שחור'}):</span> ${bt(youW ? o.w : o.b)}`}${learnChip(o.f)}</div>`;
  }

  // The official name reached with this move (from the full list), when it says more than the Hebrew line already shown
  function ecoNote(i) {
    const e = ecoExact(sansTo(i + 1)), n = G.moves[i].note;
    if (!e) return '';
    const o = n && n.opening ? Book.list.find(x => x.n === n.opening) : null;
    if (o && o.m === e.m) return '';
    return `<p class="small ecoline">📜 שם רשמי: <b>${ecoLabel(e)}</b> <span class="muted" dir="ltr">${e.eco}</span></p>`;
  }

  function candBtn(key, c, color, k) {
    return `<button class="cand" data-arrow="${key}" data-u="${c.uci}" data-c="${color}"><span class="cs">${k != null ? k + '. ' : ''}${sanH(c.san)}</span><span class="ct">${c.t || ''}</span>${c.cp != null ? fmtYou(c.cp) : ''}</button>`;
  }

  // Card for your move: the main lesson, shown only after you moved.
  function yourCard(i, review, depthOverride) {
    const m = G.moves[i], n = m.note;
    let h = `<div class="card mine ${review ? 'review' : ''}"><div class="ch"><span class="who">המהלך שלך</span><span class="san">${sanH(moveNo(i) + m.san)}</span><span class="spacer"></span>`;
    if (!n) return h + `</div><div class="thinking"><span class="spin"></span>המאמן בודק את המהלך שלך…</div></div>`;
    if (n.cls) { const c = C.CLS[n.cls]; h += `<span class="badge ${c.color}">${c.sym} ${c.label}</span>`; }
    if (n.evalYou != null) h += evalBadge(n.evalYou);
    h += `</div>`;
    const depth = depthOverride || clamp(S.settings.noteDepth || 2, 1, 3);
    if (n.evalYou != null) h += `<p class="verdict">${C.evalWords(n.evalYou)}.</p>`;
    const hasWhy = n.why && n.why.length;
    if (depth === 1) {
      // Summary: the single most important point
      h += ptsHtml([hasWhy ? n.why[0] : n.pts[0]].filter(Boolean));
    } else {
      h += `<div class="sub">מה עשית</div>` + ptsHtml(n.pts);
      if (hasWhy) h += `<div class="why"><div class="sub">${n.cls === 'inaccuracy' ? 'למה זה לא מדויק' : 'למה זו טעות'}</div>${ptsHtml(n.why)}</div>`;
    }
    if (n.aware && n.aware.length) h += ptsHtml(n.aware);
    if (n.repeat && LS[n.repeat.c]) h += `<div class="alert repeat">🔁 <b>דפוס חוזר אצלך:</b> ${esc(LS[n.repeat.c].t)} — כבר ${n.repeat.n} פעמים בטעויות שלך. שווה לקרוא את השיעור.${learnChip(n.repeat.c)}</div>`;
    if (depth >= 3) {
      if (n.alts && n.alts.length) {
        h += `<div class="sub">${['best', 'book'].includes(n.cls) ? 'גם אלה היו טובים' : 'מה עוד היה אפשר'}</div>`;
        h += n.alts.map((a, k) => candBtn(`pre:${i}:${a.uci}`, a, k === 0 ? 'green' : 'blue', null)).join('');
        if (preView === i) h += `<p class="muted small" style="margin:4px 0 0">הלוח מציג את העמדה <b>לפני</b> המהלך שלך: <span style="color:var(--bad)">אדום</span> = מה ששיחקת, <span style="color:var(--blue)">כחול/ירוק</span> = החלופה. הקש על הלוח כדי לחזור.</p>`;
      }
      if (n.opening) h += openingBlurb(n.opening, false);
      if (n.plan && n.plan.length) h += `<div class="sub">התוכנית מכאן</div>${ptsHtml(n.plan)}`;
    } else if (n.opening) h += `<p class="small" style="margin:4px 0 0">📖 ${bt(n.opening)}</p>`;
    h += ecoNote(i);
    if (!depthOverride) h += `<div class="levels"><span class="muted small">🔎 כמה לפרט?</span>${['קצר', 'רגיל', 'להעמיק'].map((t, k) => `<button class="lv ${depth === k + 1 ? 'on' : ''}" data-depth="${k + 1}">${t}</button>`).join('')}</div>`;
    if (depth < 3 && !depthOverride) h += `<p class="muted small" style="margin:2px 0 0">ב"להעמיק": מה עוד היה אפשר לשחק (על הלוח), הפתיחה והתוכנית מכאן.</p>`;
    if (n.hints != null) h += `<p class="hintsused">${n.hints ? `💡 השתמשת ב-${plural(n.hints, 'רמז אחד', 'רמזים')} במהלך הזה` : '💪 בלי רמזים — מצאת את המהלך לבד'}</p>`;
    return h + `</div>`;
  }

  // Card for the computer's move: in a live game the explanation waits until you ask (it is part of your thinking).
  function botCard(i, full) {
    const m = G.moves[i], n = m.note;
    const live = !full && turn && turn.ply === i + 1 && !G.result;
    const open = full || !live || turn.botPeek;
    let h = `<div class="card ${full ? 'review' : ''}"><div class="ch"><span class="who">המחשב</span><span class="san">${sanH(moveNo(i) + m.san)}</span><span class="spacer"></span></div>`;
    if (!n) return h + `</div>`;
    if (!open) {
      if (n.opening) h += `<p class="small" style="margin:2px 0 6px">📖 ${bt(n.opening)}</p>`;
      h += ecoNote(i);
      return h + `<div class="btnrow"><button class="btn" data-act="peek">🤔 מה המחשב עשה? (רמז)</button></div><p class="muted small" style="margin:6px 0 0">נסה קודם לבד: על מה המהלך הזה תוקף? מה הוא מכין?</p></div>`;
    }
    h += ptsHtml(n.pts);
    if (n.threat && (full || G.result)) h += ptsHtml([n.threat]);
    if (n.opening && full) h += openingBlurb(n.opening, true);
    h += ecoNote(i);
    if (n.threatUci && (full || G.result)) h += `<div class="btnrow"><button class="btn" data-arrow="thr${i}" data-u="${n.threatUci}" data-c="red">הראה את האיום</button></div>`;
    return h + `</div>`;
  }

  const HINT_BTN = ['💡 רמז ראשון', '💡 רמז נוסף', '👀 הראה מהלכים טובים'];
  const HINT_STEP = ['', 'רמז 1 מתוך 3: איפה להסתכל', 'רמז 2 מתוך 3: מה קורה בעמדה', 'רמז 3 מתוך 3: מהלכים טובים'];
  // Explanation tab, your turn: a short prompt — think alone; hint and strategy are one tap away.
  function turnCard() {
    if (!turn) return '';
    const myMoves = G.moves.filter(m => m.by === 'you').length;
    let h = myMoves ? '' : introHtml();
    h += `<div class="card turn"><div class="ch"><span class="who">תורך</span><span class="san">${myMoves ? '' : 'אתה משחק ב' + colorName(G.you)}</span><span class="spacer"></span></div>`;
    const p = posAt();
    if (p.inCheck()) h += `<div class="alert dang">אתה בשח! הזז את המלך, חסום את השח, או הכה את הכלי שנותן שח.${learnChip('check')}</div>`;
    const tip = myMoves ? teacherTip(p) : null;
    if (tip) h += `<div class="alert teach">👨‍🏫 ${esc(tip.tip)}${learnChip(tip.ls[0])}</div>`;
    h += `<p style="margin:2px 0 4px">חשוב לבד ושחק. אחרי המהלך אסביר מה עשית, מה עוד היה אפשר ומה התוכנית.</p>`;
    h += `<div class="btnrow"><button class="btn hint" data-tab="hint">💡 צריך רמז?</button><button class="btn" data-tab="strat">🧭 מה קורה בעמדה?</button>${myMoves >= 6 ? `<button class="btn ghost" data-act="resign">🏳 כניעה</button>` : ''}</div>`;
    return h + `</div>`;
  }
  // Hint tab: the thinking checklist, then hints one level at a time (each one counts).
  function hintPanel() {
    if (!G || G.result) return `<div class="card"><p style="margin:0">המשחק נגמר — אין רמזים. אפשר לעבור על המהלכים עם ◀ ▶ ולקרוא את ההסבר של כל מהלך.</p></div>`;
    if (viewPly != null || preView != null) return `<div class="card"><p style="margin:0">רמזים זמינים רק בעמדה הנוכחית.</p><div class="btnrow"><button class="btn pri" data-act="live">חזרה למשחק</button></div></div>`;
    if (!turn || busy) return `<div class="card"><div class="thinking"><span class="spin"></span>${botThinking ? 'המחשב חושב… הרמזים יהיו זמינים כשיגיע תורך.' : 'רגע…'}</div></div>`;
    const lv = turn.hint;
    let h = `<div class="card turn ideas"><div class="ch"><span class="who">💡 רמזים</span><span class="san">${lv ? esc(HINT_STEP[lv]) : ''}</span><span class="spacer"></span></div>`;
    h += `<div class="think"><b>🧠 קודם תשאל את עצמך:</b><ol><li>על מה המהלך האחרון של המחשב תוקף?</li><li>יש לי שח, הכאה או איום?</li><li>אחרי המהלך שלי — כל הכלים שלי מוגנים?</li></ol>${learnChip('thinking-process')}</div>`;
    if (lv >= 1) {
      if (!turn.ready) h += `<div class="thinking"><span class="spin"></span>המאמן מכין רמז…</div>`;
      else h += hintHtml(turn.ideas, lv);
    } else h += `<p class="muted small" style="margin:6px 0 0">יש 3 רמזים, כל אחד מגלה קצת יותר. הם נספרים בסיכום, כדי שתראה איך אתה מתקדם לבד.</p>`;
    if (lv < 3) h += `<div class="btnrow"><button class="btn hint" data-act="hint">${HINT_BTN[lv]}</button></div>`;
    const lastBot = G.moves.length && G.moves[G.moves.length - 1].by === 'it' ? G.moves.length - 1 : null;
    if (lastBot != null && !turn.botPeek) h += `<div class="btnrow"><button class="btn" data-act="peek">🤔 מה המחשב עשה במהלך האחרון?</button></div>`;
    return h + `</div>`;
  }

  // Strategy tab: what is going on in the position (both sides), the phase, and the plan.
  function castledAt(c, n) { return G.moves.slice(0, n).some((m, i) => sideOfPly(i) === c && m.san.startsWith('O-O')); }
  function strategyHtml() {
    const n = shownPly(), pos = posAt(n), you = G.you, ph = phaseOf(pos, n);
    const R = C.strategy(pos, { you, phase: ph, castled: c => castledAt(c, n) });
    let h = `<div class="card strat"><div class="ch"><span class="who">🧭 מה קורה במשחק</span><span class="san">${n ? 'אחרי ' + sanH(moveNo(n - 1) + G.moves[n - 1].san) : 'עמדת הפתיחה'}</span><span class="spacer"></span></div>`;
    h += `<div class="phasebar">${['open', 'mid', 'end'].map(k => `<span class="${k === ph ? 'on' : ''}">${Profile.PHASE_NAME[k]}</span>`).join('')}</div>`;
    h += ptsHtml([R.intro]);
    h += `<div class="oneline">🎯 <b>התוכנית במשפט אחד:</b> ${bt(R.line)}</div>`;
    const ew = findEvalAt(n - 1);
    if (ew != null && n) h += `<p class="verdict">${C.evalWords(you === 0 ? ew : -ew)}. <span class="muted small">(לפי ההערכה אחרי המהלך האחרון שלך)</span></p>`;
    h += `<div class="sub">⚖ ההבדלים בין שני הצדדים <span class="muted">(שיטת סילמן: מתכננים לפי ההבדלים)</span></div><div class="imb">` +
      R.imb.map(r => `<button class="imbrow ${r.who > 0 ? 'me' : r.who < 0 ? 'opp' : ''}" data-l="${r.c}"><span class="lab">${r.label}</span><span class="who">${r.who > 0 ? '👤 לך' : r.who < 0 ? '🤖 ליריב' : '= שווה'}</span><span class="t">${bt(r.t)}</span></button>`).join('') + `</div><p class="muted small" style="margin:2px 0 0">הקש על שורה כדי ללמוד על הנושא.</p>`;
    if (R.breaks.length) h += `<p class="small">💥 <b>פריצות רגלים אפשריות לך:</b> ${R.breaks.map(x => sanH(x)).join(', ')} — מהלכי רגלי שפותחים את העמדה בצד שבו אתה רוצה לשחק.${learnChip('pawn-chains')}</p>`;
    h += `<details class="more" data-k="stdet" ${openDet.stdet ? 'open' : ''}><summary>🔎 פירוט מלא: אתה, היריב והתוכנית</summary>`;
    h += ptsHtml([R.material]);
    h += `<div class="sub">👤 אתה</div>${ptsHtml(R.you)}`;
    h += `<div class="sub">🤖 היריב</div>${ptsHtml(R.them.map(x => Object.assign({}, x, { t: x.t.replace(/^אצל היריב: /, '') })))}`;
    if (R.plan.length) h += `<div class="sub">🧭 רעיונות לתוכנית</div>${ptsHtml(R.plan)}`;
    h += `</details>`;
    h += `<p class="muted small" style="margin:8px 0 0">זו תמונה כללית של העמדה, לא המהלך הבא.</p>`;
    return h + `</div>`;
  }

  // ---------- opening tab: the opening of this game, move by move, and what "theory" means ----------
  function theoryLeave(sans) { for (let k = 1; k <= sans.length; k++) if (!inTheory(sans.slice(0, k))) return k; return 0; }
  function openingTabHtml() {
    const n = shownPly(), sans = sansTo(n), you = G.you;
    const leave = theoryLeave(sans);
    const inBookSans = leave ? sans.slice(0, leave - 1) : sans;
    const at = openingAt(inBookSans), eo = ecoIdentify(inBookSans);
    const curated = at && at.op;
    let h = `<div class="card opn">`;
    if (!n) {
      h += `<div class="ch"><span class="who">📖 הפתיחה</span><span class="spacer"></span></div><p>עוד לא שוחק אף מהלך. ${you === 0 ? 'אתה הלבן — אתה בוחר את הפתיחה. המהלכים הראשונים הנפוצים: <bdi>1.e4</bdi> (משחק פתוח וטקטי), <bdi>1.d4</bdi> (משחק אסטרטגי יותר).' : 'אתה השחור — תצטרך לבחור הגנה מול מה שהלבן יפתח.'}</p>`;
      h += `<div class="btnrow"><button class="btn pri" data-act="guide">🗂 מדריך כל הפתיחות וההגנות</button></div>`;
      return h + `</div>`;
    }
    const name = at ? at.html : 'עוד אין שם לפתיחה';
    const famId = curated ? curated.f : eo && eo.fam ? eo.fam : null;
    const isDef = /הגנ/.test((curated ? curated.n : '') + (eo ? eo.he : '')) || (famId && /petrov|philidor|sicilian|french|carokann|scandi|pirc|alekhine|slav|kid|grunfeld|nimzo|benoni|dutch/.test(famId));
    h += `<div class="ch"><span class="who">📖 הפתיחה במשחק</span><span class="spacer"></span>${eo ? `<span class="badge" dir="ltr">${eo.eco}</span>` : ''}</div>`;
    h += `<h2 class="opname">${name}</h2>`;
    if (eo) h += `<p class="muted small" style="margin:-4px 0 6px" dir="ltr">${esc(eo.enFam)}${eo.sub ? ': ' + esc(eo.sub) : ''}</p>`;
    const idea = curated ? curated.i : famId && LS[famId] ? LS[famId].s : '';
    if (idea) h += `<p>${md(idea)}</p>`;
    h += `<p class="small muted">${isDef ? `<b>הגנה</b> = הדרך שבה השחור עונה לפתיחה של הלבן. ${you === 1 ? 'זו ההגנה שלך במשחק הזה.' : 'זו ההגנה שהמחשב בחר מול הפתיחה שלך.'}` : `<b>פתיחה</b> = הדרך שבה הלבן מתחיל את המשחק. ${you === 0 ? 'זו הפתיחה שלך במשחק הזה.' : 'זו הפתיחה שהמחשב בחר.'}`}</p>`;
    // in or out of theory
    if (!leave) h += `<div class="alert book">✅ <b>אנחנו בתיאוריה.</b> כל המהלכים עד עכשיו הם מהלכים מוכרים שנחקרו ונכתבו בספרי הפתיחות.</div>`;
    else {
      const lm = G.moves[leave - 1], byYou = lm.by === 'you';
      const ln = lm.note && lm.note.cls ? C.CLS[lm.note.cls] : null;
      h += `<div class="alert ${byYou ? 'warn' : 'tac'}">🚪 <b>יצאנו מהתיאוריה במהלך ${sanH(moveNo(leave - 1) + lm.san)}</b> — ${byYou ? 'אתה' : 'המחשב'} שיחק מהלך שלא מופיע בספרי הפתיחות.${byYou && ln ? ` המאמן דירג אותו: <b>${ln.sym} ${ln.label}</b>.` : ''} זה לא אומר בהכרח שהמהלך גרוע — רק שמכאן אין "מפה" מוכנה, וחושבים לבד לפי העקרונות.</div>`;
    }
    h += `<details class="more" data-k="whatth" ${openDet.whatth ? 'open' : ''}><summary>❓ מה זה "תיאוריה"?</summary><p class="small">תיאוריית פתיחות = אוסף המהלכים שנחקרו במשך מאות שנים ושמם נכתב בספרים — למשל "ההגנה הסיציליאנית" או "הגנת פילידור". כל עוד שני השחקנים משחקים מהלכים מהרשימה, אומרים שהם "בתיאוריה" (באנגלית: <i>in book</i>). ברגע שמישהו משחק מהלך אחר — "יצאנו מהתיאוריה" (<i>out of book</i>). ברמה שלך זה קורה מוקדם, וזה בסדר: מה שחשוב הוא לא לשנן קווים אלא להבין את <b>הרעיונות</b> — מרכז, פיתוח, הצרחה — ואז אפשר לשחק טוב גם כשהיריב מפתיע.</p>${learnChip('opening-repertoire')}</details>`;
    // the story, move by move
    const upto = Math.min(sans.length, leave ? leave + 1 : sans.length, 24);
    h += `<div class="sub">המהלכים של הפתיחה, אחד אחד <span class="muted">(הקש כדי לראות על הלוח)</span></div><div class="story">`;
    let lastName = '';
    for (let i = 0; i < upto; i++) {
      const m = G.moves[i], s2 = sansTo(i + 1), inb = inTheory(s2);
      const ex = Book.exact(s2), ee = ecoExact(s2);
      let txt = '';
      if (ex && ex.n !== lastName) { txt = `<b>${bt(ex.n)}</b> — ${bt(ex.i)}`; lastName = ex.n; }
      else if (ee) txt = `<b>${ecoLabel(ee)}</b>`;
      const np = m.note && m.note.pts && m.note.pts.find(p => !/מהלך תיאוריה|מהלך פתיחה מקובל/.test(p.t));
      if (!txt && np) txt = np.t;
      if (txt && np && (ex || ee) && i >= (leave || 99) - 1) txt += '<br>' + np.t;
      const out = !inb && i === leave - 1;
      h += `<button class="st ${m.by === 'you' ? 'you' : ''} ${out ? 'out' : ''} ${viewPly === i ? 'on' : ''}" data-nav="${i}"><span class="sm">${sanH(moveNo(i) + m.san)}</span><span class="who2">${m.by === 'you' ? 'אתה' : 'המחשב'}${inb ? ' · 📖' : out ? ' · 🚪 מחוץ לתיאוריה' : ''}</span><span class="tx">${txt || (inb ? 'מהלך תיאוריה' : '')}</span></button>`;
    }
    h += `</div>`;
    if (curated) {
      h += `<div class="sub">התוכניות של שני הצדדים</div>`;
      h += `<p class="${you === 0 ? 'mine' : ''}"><b>♔ הלבן${you === 0 ? ' (אתה)' : ''}:</b> ${bt(curated.w)}</p><p class="${you === 1 ? 'mine' : ''}"><b>♚ השחור${you === 1 ? ' (אתה)' : ''}:</b> ${bt(curated.b)}</p>`;
      if (curated.t) h += `<div class="alert warn">⚠ <b>מלכודת / טיפ:</b> ${bt(curated.t)}</div>`;
    }
    if (leave && phaseOf(posAt(n), n) === 'open') {
      const R = C.strategy(posAt(n), { you, phase: 'open', castled: c => castledAt(c, n) });
      h += `<div class="sub">🧭 מחוץ לתיאוריה משחקים לפי העקרונות — איפה אתה עומד:</div>${ptsHtml(R.you)}`;
    }
    if (!leave && viewPly == null && !G.result) {
      const cont = Book.continuations(sans), nx = cont.length ? [] : ecoNext(sans);
      const list = cont.length ? cont.slice(0, 5).map(c => `<p><b>${sanH(c.san)}</b> ← <b>${bt(c.best.n)}</b><br><span class="small">${bt(c.best.i)}</span></p>`) : nx.slice(0, 5).map(x => `<p><b>${sanH(x.san)}</b> ← ${ecoLabel(x.e)}</p>`);
      if (list.length) h += `<details class="more" data-k="nextth" ${openDet.nextth ? 'open' : ''}><summary>👀 מה התיאוריה ממשיכה מכאן? (זה כמו רמז)</summary>${list.join('')}</details>`;
    }
    h += `<div class="btnrow" style="margin-top:10px">${famId && LS[famId] ? `<button class="btn" data-l="${famId}">📚 השיעור המלא: ${esc(LS[famId].t)}</button>` : eo ? `<button class="btn" data-fi="${eo.fi}">📚 ${esc(ECO.F[eo.fi][1])}</button>` : ''}<button class="btn" data-act="guide">🗂 כל הפתיחות וההגנות</button></div>`;
    return h + `</div>`;
  }

  // ================= today's training: one short checklist that ties the parts together =================
  // Research says: steady serious practice beats everything else (Charness et al. 2005). So: a little of each, every day.
  const dayOf = t => { const d = new Date(t); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  function planItems() {
    const P = puzState(), today = dayStr(0), wd = dueDrills(9).length, rd = repDue().length, pt = P.dayCount === today ? (P.today || 0) : 0;
    const played = S.games.some(g => g.d && dayOf(g.d) === today);
    const egOk = Object.values(S.egs || {}).some(r => r.last && Date.now() - r.last < 7 * DAY);
    const it = [
      { k: 'rev', i: '🔁', t: wd ? `חזרה על ${plural(wd, 'טעות אחת', 'טעויות')} ממשחקים קודמים` : S.revDay === today ? 'חזרת על הטעויות של היום' : 'אין טעויות לחזרה היום', done: !wd, act: 'drill-warm' },
      { k: 'puz', i: '🧩', t: `5 פאזלים${pt && pt < 5 ? ` (${pt}/5)` : ''}`, done: pt >= 5, act: 'puz' },
      { k: 'rep', i: '📖', t: rd ? `${plural(rd, 'פתיחה אחת', 'פתיחות')} שלך לחזרה` : S.repDay === today ? 'חזרת על הפתיחות של היום' : 'אין פתיחות לחזרה היום', done: !rd, act: 'rep' },
      { k: 'game', i: '♟', t: 'משחק אחד, ואחריו דוח המורה', done: played, act: null }
    ];
    if (!egOk) it.push({ k: 'eg', i: '🏁', t: 'סיום אחד השבוע', done: false, act: 'egmenu', opt: true });
    return it;
  }
  function planStreak() {
    const D = S.planDays || [];
    let n = 0; for (let k = D.includes(dayStr(0)) ? 0 : 1; D.includes(dayStr(-k)); k++) n++;
    return n;
  }
  function planHtml() {
    const it = planItems(), core = it.filter(x => !x.opt), done = core.filter(x => x.done).length;
    if (done === core.length) { const D = S.planDays || (S.planDays = []); if (!D.includes(dayStr(0))) { D.push(dayStr(0)); if (D.length > 120) D.shift(); save(); } }
    const st = planStreak();
    return `<div class="plan"><div class="plh"><b>🗓 האימון של היום</b><span class="pln">${done}/${core.length}</span>${st ? `<span class="small">🔥 ${plural(st, 'יום', 'ימים')} ברצף</span>` : ''}</div>${it.map(x => `<div class="pli ${x.done ? 'done' : ''}"><span class="plc">${x.done ? '✓' : ''}</span><span class="plt">${x.i} ${x.t}</span>${!x.done && x.act ? `<button class="q" data-act="${x.act}">התחל</button>` : ''}</div>`).join('')}</div>`;
  }

  // The teacher opens every game: which game this is, what it already knows about you, and today's focus.
  function introHtml() {
    const P = profile(), you = G.you, num = S.games.length + 1;
    let h = `<div class="card intro"><div class="ch"><span class="who">👨‍🏫 המורה</span><span class="san">משחק ${num}</span><span class="spacer"></span></div>`;
    h += `<p class="small muted" style="margin:0 0 6px">אתה ב<b>${colorName(you)}</b> · המחשב משחק ברמה <b>${G.botRating}</b> (מותאם לדירוג שלך, ${S.rating})</p>`;
    if (!S.games.length) {
      h += `<p>שלום! אני המורה שלך. שחק לבד — <b>אחרי כל מהלך</b> תקבל סימן (★ מצוין … ?? טעות חמורה), משפט אחד, וכפתורים ש<b>מראים לך על הלוח עם חצים</b>: מה הכי טוב, מה פספסת, אילו פתיחות יש ומה התוכנית.</p>`;
      if (!S.calibrated) {
        const opts = [[600, 'מתחיל'], [800, ''], [1000, ''], [1200, ''], [1400, ''], [1600, ''], [1800, 'מתקדם']];
        h += `<div class="sub">מתחילים ברמה שלך — מה הדירוג שלך בערך (למשל ב-chess.com)?</div><div class="seg wrap">${opts.map(([r, t]) => `<button data-r="${r}" class="${S.rating === r ? 'on' : ''}">${r}${t ? `<small>${t}</small>` : ''}</button>`).join('')}</div>`;
      }
      h += `<div class="alert teach">${goalsHtml(false)}<span class="small muted">בסוף המשחק אגיד לך איך עמדת בהם.</span></div>`;
      h += puzInvite();
      return h + `</div>`;
    }
    const pts = [];
    const fav = favOpening(P, you);
    if (fav) pts.push(`📖 ${you === 0 ? 'כלבן אתה פותח בדרך כלל ב-' : 'כשחור, '}${fav}`);
    if (P.strengths[0]) pts.push(`💪 ${P.strengths[0].t}`);
    if (P.weaknesses[0]) pts.push(`🔧 ${P.weaknesses[0].t}`);
    if (pts.length) h += `<div class="sub">מה אני כבר יודע עליך</div><ul class="pts">${pts.map(t => `<li>${t}</li>`).join('')}</ul>`;
    h += `<div class="alert teach">${goalsHtml(false)}<span class="small muted">בסוף המשחק אגיד לך איך עמדת בהם.</span></div>`;
    h = h.replace('</p>', '</p>' + planHtml());
    h += puzInvite();
    if (P.n < 3) h += `<p class="small muted">עוד ${plural(3 - P.n, 'משחק אחד', 'משחקים')} ואכיר אותך טוב יותר.</p>`;
    h += profileDetails('pi');
    return h + `</div>`;
  }
  const FIRST_NAMES = { e4: '1.e4', d4: '1.d4', c4: '1.c4', Nf3: '1.Nf3' };
  function favOpening(P, you) {
    const side = you === 0 ? P.white : P.black;
    let best = null, first = null;
    for (const k in side) for (const o of side[k]) if (!best || o.n > best.n) { best = o; first = k; }
    if (!best) return '';
    const fm = `<bdi>${esc(FIRST_NAMES[first] || '1.' + first)}</bdi>`;
    return you === 0 ? `${fm}, ובעיקר <b>${bt(best.name)}</b> (${best.score}% מהנקודות)` : `מול ${fm} אתה משחק בעיקר <b>${bt(best.name)}</b> (${best.score}% מהנקודות)`;
  }

  // A personal reminder from the profile: the most important thing this player should watch for right now.
  function teacherTip(p) {
    if (S.games.filter(g => g.x).length < 2) return null;
    const ph = phaseOf(p, G.moves.length);
    return profile().work.find(w => w.tip && (!w.phase || w.phase === ph)) || null;
  }

  function hintHtml(I, lv) {
    let h = '';
    const danger = I.alerts.length > 0, tac = I.tactic;
    // Level 1: a nudge — where to look, not what to play
    const nudges = [];
    if (danger) nudges.push(`⚠ <b>יש סכנה בעמדה.</b> בדוק מה המהלך האחרון של המחשב תוקף, ואילו כלים שלך לא מוגנים.`);
    if (tac) nudges.push(tac.kind === 'mate' ? `⚡ <b>יש לך מט!</b> בדוק את כל השחים.` : `⚡ <b>יש לך הזדמנות טקטית.</b> סרוק שחים, הכאות ואיומים.`);
    if (!danger && !tac) nudges.push(I.book.length ? `📖 אתה עדיין בתיאוריה. חשוב על עקרונות הפתיחה: מרכז, פיתוח, הצרחה.` : `🧭 אין סכנה מיידית ואין טקטיקה. זה הזמן לשפר את העמדה — איזה כלי שלך הכי פחות פעיל? מה התוכנית?`);
    h += `<div class="alert hintbox">${nudges.join('<br>')}</div>`;
    if (lv >= 2) {
      for (const a of I.alerts) {
        const isThreat = turn.threat && a === turn.threat.pt;
        h += `<div class="alert dang">${a.t}${learnChip(a.c)}${isThreat ? `<div class="btnrow"><button class="btn" data-arrow="thr-now" data-u="${turn.threat.move}" data-c="red">הראה על הלוח</button></div>` : ''}</div>`;
      }
      if (tac) {
        const fr = tac.line.uci.slice(0, 2); const pc = posAt().b[E.nameSq(fr)] & 7;
        h += `<div class="alert tac">${tac.text}${learnChip(tac.motif)}<br><span class="muted">רמז:</span> השתמש ב${C.DEF[pc]} שב-<bdi>${fr}</bdi>.</div>`;
      }
      if (I.plan.length) h += `<div class="sub">תוכנית</div>${ptsHtml(I.plan)}`;
      if (I.book.length) h += `<div class="sub">התיאוריה כאן</div>` + I.book.map(b => `<button class="cand" data-arrow="book-${b.uci}" data-u="${b.uci}" data-c="gold"><span class="cs">${sanH(b.san)}</span><span class="ct"><b>${bt(b.name)}</b> <span class="muted">— ${bt(b.idea)}</span></span></button>`).join('');
    }
    if (lv >= 3) {
      if (tac) h += `<div class="alert tac"><span class="muted">הפתרון:</span> <b>${sanH(tac.line.san)}</b>${tac.line.pvSan.length > 1 ? ` <span class="muted small">${sanH(tac.line.pvSan.slice(0, 5).join(' '))}</span>` : ''}</div>`;
      if (I.cands.length) h += `<div class="sub">המהלכים הטובים של המאמן</div>` + I.cands.map((c, k) => candBtn(`cand-${c.uci}`, c, k === 0 ? 'green' : 'blue', k + 1)).join('');
    }
    return h;
  }

  // ================= the visual coach: one short card, and "lenses" that draw on the board =================
  // Every lens answers one question with arrows and circles on the board + one or two lines of text.
  const METER = ['blunder', 'mistake', 'inaccuracy', 'good', 'excellent', 'best'];
  function meterHtml(k) {
    const idx = k === 'book' ? 5 : METER.indexOf(k);
    return `<div class="meter" title="כמה המהלך טוב">${METER.map((c, j) => `<i class="m${j} ${j <= idx ? 'on' : ''} ${j === idx ? 'cur' : ''}"></i>`).join('')}</div>`;
  }
  const lensBtn = (key, label, cls) => `<button class="lens ${cls || ''} ${lens === key ? 'on' : ''}" data-lens="${key}">${label}</button>`;
  function lensBox(keys) {
    if (!lens || !keys.includes(lens)) return '';
    const L = lensData(lens);
    return L && L.html ? `<div class="lensbox">${L.html}</div>` : '';
  }
  // Book moves from the position after n plies: arrows + names
  function theoryOptions(n) {
    if (G.start !== E.START_FEN || n >= 24) return [];
    const sans = sansTo(n), pos = posAt(n);
    let out = [];
    if (Book.inBook(sans)) out = Book.continuations(sans).slice(0, 4).map(c => ({ san: c.san, name: bt(c.best.n), idea: c.best.i ? bt(c.best.i) : '' }));
    if (!out.length && inTheory(sans)) out = ecoNext(sans).slice(0, 4).map(x => ({ san: x.san, name: ecoLabel(x.e), idea: '' }));
    return out.map(o => { const m = pos.parseSan(o.san); return m ? Object.assign(o, { uci: pos.uci(m) }) : null; }).filter(Boolean);
  }
  const OPT_COL = ['gold', 'blue', 'purple', 'green'];
  function optionsLens(n, whoLabel) {
    const o = theoryOptions(n);
    if (!o.length) return { html: `🚪 <b>אין כאן המשך מוכר מהספרים</b> — יצאנו מהתיאוריה. מעכשיו משחקים לפי העקרונות: לפתח כלים, לשלוט במרכז, להצריח.` };
    return {
      arrows: o.map((x, k) => Object.assign(uciArrow(x.uci, OPT_COL[k]), { label: k + 1 })),
      cap: `📖 ${whoLabel}: ${o.length} מהלכים מוכרים`,
      html: `<div class="small muted" style="margin-bottom:4px">📖 ${whoLabel} — כל חץ מוביל לפתיחה אחרת:</div>` + o.map((x, k) => `<div class="opt"><span class="num c${k}">${k + 1}</span><b>${sanH(x.san)}</b> ← <b>${x.name}</b>${x.idea ? `<div class="small muted">${x.idea}</div>` : ''}</div>`).join('')
    };
  }
  // The most passive piece and a better square for it (a simple, visible plan)
  function improvePiece(pos, ph) {
    const us = pos.side, them = us ^ 1;
    const mob = (q, sq) => q.legalMoves().filter(m => E.mFrom(m) === sq).length;
    let best = null;
    for (const sq of pos.pieces(us)) {
      const t = pos.b[sq] & 7;
      if (!(t === 2 || t === 3 || (ph !== 'open' && t === 4))) continue;
      const m0 = mob(pos, sq);
      for (const m of pos.legalMoves()) {
        if (E.mFrom(m) !== sq || (E.mFlag(m) & E.F_CAP)) continue;
        const to = E.mTo(m), q = pos.clone(); q.make(m);
        const att = q.attackers(to, them);
        if (att.some(s => (q.b[s] & 7) === 1) || att.length > q.attackers(to, us).length) continue;
        q.makeNull();
        const f = to & 7, r = to >> 4, cen = 3.5 - Math.max(Math.abs(f - 3.5), Math.abs(r - 3.5));
        const gain = mob(q, to) - m0 + cen;
        if (gain >= 3 && (!best || gain > best.gain)) best = { gain, uci: pos.uci(m), t, from: E.sqName(sq), to: E.sqName(to), m0, m1: mob(q, to) };
      }
    }
    return best;
  }
  const HOME_MINORS = [['b1', 'g1', 'c1', 'f1'], ['b8', 'g8', 'c8', 'f8']];
  function planLens(n) {
    const pos = posAt(n), you = G.you, ph = phaseOf(pos, n);
    const R = C.strategy(pos, { you, phase: ph, castled: c => castledAt(c, n) });
    let mine = pos; if (pos.side !== you) { if (pos.inCheck()) mine = null; else { mine = pos.clone(); mine.makeNull(); } }
    const arrows = [], mk = [], leg = [];
    if (mine) {
      (R.breaks || []).slice(0, 2).forEach(s => { const m = mine.parseSan(s); if (m) arrows.push(uciArrow(mine.uci(m), 'purple')); });
      if (arrows.length) leg.push(`<span class="lg purple">➜</span> פריצת רגלי: פותחת את העמדה בצד שלך`);
      const imp = improvePiece(mine, ph);
      if (imp) { arrows.push(uciArrow(imp.uci, 'blue')); leg.push(`<span class="lg blue">➜</span> ${C.DEF[imp.t]} ב-<bdi>${imp.from}</bdi> פסיבי (${imp.m0} משבצות). ב-<bdi>${imp.to}</bdi> הוא שולט ב-${imp.m1}`); }
      if (ph === 'open') {
        const home = HOME_MINORS[you].filter(sq => { const pc = pos.b[E.nameSq(sq)]; return pc && (pc >> 3) === you && [2, 3].includes(pc & 7); });
        home.forEach(sq => mk.push({ sq, color: 'gold' }));
        if (home.length) leg.push(`<span class="lg gold">◯</span> ${plural(home.length, 'כלי אחד עוד לא יצא', 'כלים עוד לא יצאו')} — לפתח!`);
      }
    }
    return { arrows, marks: mk, cap: `🧭 ${bt(R.line)}`, html: `<div class="phasebar sm">${['open', 'mid', 'end'].map(k => `<span class="${k === ph ? 'on' : ''}">${Profile.PHASE_NAME[k]}</span>`).join('')}</div>🎯 <b>${bt(R.line)}</b>${leg.length ? `<div class="legend">${leg.join('<br>')}</div>` : ''}<button class="more" data-sheet="strat">⚖ ההשוואה המלאה בינך לבין המחשב ›</button>` };
  }
  function hintLens() {
    if (!turn || !turn.ready) return { html: `<div class="thinking"><span class="spin"></span>המאמן מכין רמז…</div>` };
    const I = turn.ideas, lv = Math.max(1, turn.hint), mk = [], ar = [];
    let t;
    if (I.tactic) t = I.tactic.kind === 'mate' ? '⚡ <b>יש לך מט!</b> בדוק את כל השחים.' : '⚡ <b>יש לך הזדמנות טקטית.</b> סרוק שחים, הכאות ואיומים.';
    else if (I.alerts.length) t = '⚠ <b>יש סכנה.</b> הכלי המסומן באדום בבעיה — על מה המהלך האחרון של המחשב תוקף?';
    else t = I.book.length ? '📖 עדיין בתיאוריה: מרכז, פיתוח, הצרחה.' : '🧭 אין סכנה מיידית — שפר את הכלי הכי פחות פעיל.';
    (I.danger || []).forEach(d => mk.push({ sq: d.sq, color: 'red' }));
    if (turn.threat) mk.push({ sq: turn.threat.move.slice(2, 4), color: 'red' });
    const b = I.tactic ? I.tactic.line : I.cands[0];
    if (lv >= 2 && b) { const fr = b.uci.slice(0, 2); mk.push({ sq: fr, color: 'gold' }); t += `<br>💡 שחק עם <b>${C.DEF[posAt().b[E.nameSq(fr)] & 7]}</b> שמסומן בצהוב.`; }
    if (lv >= 3 && b) { ar.push(uciArrow(b.uci, 'green')); const c = I.cands.find(x => x.uci === b.uci); t += `<br>✅ <b>${sanH(b.san)}</b>${c && c.t ? ' — ' + c.t : ''}`; }
    return { arrows: ar, marks: mk, cap: `💡 רמז ${lv}/3`, html: t + (lv < 3 ? `<div class="btnrow"><button class="btn hint sm" data-lens-more="hint">💡 עוד רמז (${lv}/3)</button></div>` : '') };
  }
  function candsLens() {
    if (!turn || !turn.ready) return { html: `<div class="thinking"><span class="spin"></span>המאמן בודק מהלכים…</div>` };
    const cs = turn.ideas.cands.slice(0, 3), col = ['green', 'blue', 'purple'];
    return {
      arrows: cs.map((c, k) => Object.assign(uciArrow(c.uci, col[k]), { label: k + 1 })), cap: '🔍 המהלכים הטובים כאן',
      html: `<div class="small muted" style="margin-bottom:4px">🔍 בדיקת מהלכים: שלושת המהלכים הכי טובים (נספר כרמז)</div>` + cs.map((c, k) => `<div class="opt"><span class="num g${k}">${k + 1}</span><b>${sanH(c.san)}</b> ${fmtYou(c.cp)}<div class="small">${c.t || ''}</div></div>`).join('')
    };
  }
  function botLens(i) {
    const n = G.moves[i].note, live = turn && turn.ply === i + 1 && !G.result;
    if (!n) return { html: '' };
    if (live && !turn.ready) return { html: `<div class="thinking"><span class="spin"></span>בודק מה המחשב רוצה…</div>` };
    const ar = [], mk = [];
    let t = n.pts.slice(0, 2).map(p => p.t).join('<br>');
    if (n.threatUci) { ar.push(uciArrow(n.threatUci, 'red')); t += `<br><b style="color:var(--bad)">⚠ ${n.threat ? n.threat.t.replace(/^⚠\s*/, '') : 'יש איום'}</b>`; }
    else t += `<br><span class="muted">✓ אין איום ישיר על הכלים שלך.</span>`;
    if (live) (turn.ideas.danger || []).forEach(d => mk.push({ sq: d.sq, color: 'red' }));
    return { arrows: ar, marks: mk, pre: live || i === G.moves.length - 1 ? null : i + 1, cap: n.threatUci ? '⚠ החץ האדום: מה המחשב מאיים' : '🤖 מה המחשב עשה', html: t };
  }
  function lensData(key) {
    if (!key || !G) return null;
    const [k, a] = key.split(':'), i = +a;
    const last = G.moves.length;
    const after = j => (j + 1 >= last ? null : j + 1);
    if (k === 'hint') return hintLens();
    if (k === 'cands') return candsLens();
    if (k === 'plan') return planLens(shownPlyBase());
    if (k === 'open') return optionsLens(last, 'המהלכים שלך מהספרים');
    if (k === 'bot') return botLens(i);
    if (k === 'attack') return attackLens(shownPlyBase());
    if (k === 'phase') return phaseLens(shownPlyBase());
    if (k === 'blind') return blindLens();
    if (k === 'op') return openingLens(i);
    const m = G.moves[i], n = m && m.note; if (!n) return null;
    if (k === 'best') { const b = n.alts[0], rp = n.flags && n.flags.reply && ['inaccuracy', 'mistake', 'blunder'].includes(n.cls) ? n.flags.reply : null;
      return { pre: i, arrows: [Object.assign(uciArrow(m.uci, 'red'), rp ? { label: '1' } : {}), uciArrow(b.uci, 'green')].concat(rp ? [Object.assign(uciArrow(rp, 'blue'), { label: '2' })] : []), cap: `✅ הכי טוב היה ${sanH(b.san)}`, html: `<span class="lg red">➜</span> מה ששיחקת: <b>${sanH(m.san)}</b> · <span class="lg green">➜</span> הכי טוב: <b>${sanH(b.san)}</b>${G.pause === i ? '' : ` — ${b.t}`}<div class="small muted">הלוח מראה את העמדה לפני המהלך שלך.</div>` }; }
    if (k === 'miss') { const tp = n.aware.find(p => p.k === 'tactic'); return { pre: i, arrows: [uciArrow(n.flags.tacUci, 'green')], cap: '💥 מה פספסת', html: (tp ? tp.t : '') + learnChip(n.flags.motif) }; }
    if (k === 'good') return goodLens(i);
    if (k === 'why') return { pre: after(i), arrows: n.refute ? [uciArrow(n.refute, 'red')] : [], cap: '❌ למה זו טעות', html: n.why.slice(0, 2).map(p => p.t + learnChip(p.c)).join('<br>') };
    if (k === 'next') return Object.assign(optionsLens(i + 1, 'מה המחשב יכול לענות'), { pre: after(i) });
    return null;
  }
  // the board view in review mode (plan lens works on what is shown)
  const shownPlyBase = () => (viewPly == null ? G.moves.length : viewPly + 1);
  function applyLens() {
    const L = lensData(lens) || {};
    arrows = L.arrows || []; marks = L.marks || []; preView = L.pre != null ? L.pre : null; sel = -1; arrowKey = null;
  }
  function setLens(key, more, force) {
    if (lens === key && !more && !force) { lens = null; arrows = []; marks = []; preView = null; renderAll(); return; }
    if (key === 'hint' && turn) turn.hint = more ? Math.min(3, turn.hint + 1) : Math.max(1, turn.hint);
    if (key === 'cands' && turn) turn.hint = 3;
    if (key.startsWith('bot:') && turn && turn.ply === +key.split(':')[1] + 1) turn.botPeek = true;
    lens = key; applyLens(); renderAll();
    const t0 = ($('coachTop') || $('board')).getBoundingClientRect().top;
    if (t0 < 0) window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function renderCap() {
    const el = $('lensCap'); if (!el) return;
    if ($('coachTop')) { el.classList.add('hidden'); return; }
    const L = lens ? lensData(lens) : null;
    el.innerHTML = L && L.cap ? `<span>${L.cap}</span><button class="x" aria-label="סגירה">✕</button>` : '';
    el.classList.toggle('hidden', !(L && L.cap));
    const x = el.querySelector('.x'); if (x) x.onclick = () => setLens(lens);
  }
  // The main point of your move, in one sentence
  function mainPoint(n) {
    if (n.why && n.why.length) return n.why[0];
    return (n.aware || []).find(p => p.k === 'good') || (n.aware || []).find(p => p.k === 'tactic') || n.pts.find(p => p.k === 'tactic' || p.k === 'good') || n.pts[0];
  }
  function sayHtml(n) {
    const bad = ['inaccuracy', 'mistake', 'blunder'].includes(n.cls);
    if (!bad) { const mp = mainPoint(n); return mp ? `<p class="say">👨‍🏫 ${mp.t}${learnChip(mp.c)}</p>` : ''; }
    const miss = (n.aware || []).find(p => p.k === 'bad');
    const why = n.why || [];
    const lines = [];
    const prob = miss || why[0];
    if (prob) lines.push(`<li class="p1">❌ ${prob.t.replace(/ לפני כל מהלך שאל:.*$/, '')}${learnChip(prob.c)}</li>`);
    const cost = why.find(p => /מפסיד|מט כפוי/.test(p.t));
    if (cost && cost !== prob) lines.push(`<li class="p2">📉 ${cost.t}</li>`);
    else if (miss && why[0] && why[0] !== prob) lines.push(`<li class="p2">📉 ${why[0].t}</li>`);
    const b = n.alts && n.alts[0];
    if (b) lines.push(`<li class="p3">✅ הכי טוב היה <b>${sanH(b.san)}</b> — ${b.t}</li>`);
    return `<ul class="say3">${lines.join('')}</ul>`;
  }
  // Card for your move: icon, meter, one sentence, and lenses
  function moveCard(i, review) {
    const m = G.moves[i], n = m.note;
    let h = `<div class="card mv2 ${review ? 'review' : ''}">`;
    if (!n) return h + `<div class="rv"><span class="bigbadge">…</span><div class="rvt"><b>${sanH(moveNo(i) + m.san)}</b></div></div><div class="thinking"><span class="spin"></span>המאמן בודק את המהלך שלך…</div></div>`;
    const c = C.CLS[n.cls];
    h += `<div class="rv"><span class="bigbadge c-${n.cls}">${c.sym}</span><div class="rvt"><div><b>${sanH(moveNo(i) + m.san)}</b> <span class="lbl c-${n.cls}">${c.label}</span></div>${meterHtml(n.cls)}</div>${n.evalYou != null ? `<span class="ev" dir="ltr">${C.fmtEval(n.evalYou)}</span>` : ''}</div>`;
    if (!review && G.pause === i) h += `<div class="pausebar">⏸ <b>רגע, עצרתי.</b> על הלוח: <span style="color:var(--bad)">אדום</span> = מה ששיחקת, <span style="color:var(--acc)">ירוק</span> = מה שהיה הכי טוב.<div class="btnrow"><button class="btn pri" data-act="retry">🔁 נסה שוב</button><button class="btn" data-act="cont">▶ המשך את המשחק</button></div></div>`;
    h += sayHtml(n);
    if (n.repeat && LS[n.repeat.c]) h += `<p class="small" style="margin:0 0 4px;color:var(--warn)">🔁 דפוס חוזר אצלך: <b>${esc(LS[n.repeat.c].t)}</b> (${n.repeat.n} פעמים)</p>`;
    const keys = [], btns = [];
    const add = (k, l, cl) => { keys.push(k); btns.push(lensBtn(k, l, cl)); };
    if (!['best', 'book'].includes(n.cls) && n.alts && n.alts.length) add('best:' + i, '✅ מה הכי טוב', 'good');
    if (n.flags && n.flags.tactic === 'missed' && n.flags.tacUci && (!n.alts[0] || n.alts[0].uci !== n.flags.tacUci || ['best', 'book'].includes(n.cls))) add('miss:' + i, '💥 מה פספסת', 'tac');
    if (n.why && n.why.length) add('why:' + i, '❌ למה זו טעות', 'bad');
    if (theoryOptions(i + 1).length) add('next:' + i, '📖 מה המחשב יכול לענות');
    h += `<div class="lensrow">${btns.join('')}<button class="lens ghost" data-sheet="move:${i}">📝 הסבר מלא</button></div>${lensBox(keys)}`;
    return h + `</div>`;
  }
  // The computer's move, in one line + "what does it want?"
  function botRow(i, review) {
    const m = G.moves[i], n = m.note;
    const name = n && n.opening ? ` <span class="bk">📖 ${bt(n.opening)}</span>` : '';
    let h = `<div class="botrow"><span class="who">🤖 המחשב:</span> <b>${sanH(moveNo(i) + m.san)}</b>${name}${n && n.pts[0] && !(n.book && n.opening) ? `<div class="small">${n.pts[0].t}</div>` : ''}</div>`;
    const keys = ['bot:' + i];
    h += `<div class="lensrow">${lensBtn('bot:' + i, '🤔 מה הוא מאיים?')}${review ? `<button class="lens ghost" data-sheet="move:${i}">📝 הסבר מלא</button>` : ''}</div>${lensBox(keys)}`;
    return h;
  }
  // Your turn: the computer's last move + the thinking tools
  function turnCard2() {
    const n = G.moves.length, myMoves = G.moves.filter(m => m.by === 'you').length;
    if (G.pause != null) return '';
    let h = `<div class="card turn2">`;
    if (n && G.moves[n - 1].by === 'it') h += botRow(n - 1, false);
    if (turn && turn.ready && (turn.threat || (turn.ideas.danger || []).length) && lens !== 'bot:' + (n - 1) && lens !== 'hint') h += `<div class="alert dang warnthr">⚠️ <b>זהירות!</b> ${turn.threat ? 'המחשב מאיים על משהו.' : 'יש לך כלי בסכנה.'} תמצא מה? <button class="lens bad" data-lens="bot:${n - 1}">הראה לי</button></div>`;
    if (botThinking) return h + `<div class="thinking"><span class="spin"></span>המחשב חושב…</div></div>`;
    if (!turn) return h + `</div>`;
    const p = posAt();
    h += `<div class="yt"><b>♟ תורך</b>${myMoves ? '' : ` · אתה ב${colorName(G.you)}`}<span class="spacer"></span>${myMoves >= 6 ? `<button class="btn ghost sm" data-act="resign">🏳 כניעה</button>` : ''}</div>`;
    if (p.inCheck()) h += `<div class="alert dang">אתה בשח! הזז את המלך, חסום, או הכה את הכלי שנותן שח.</div>`;
    else if (myMoves) { const tip = teacherTip(p); if (tip) h += `<p class="small" style="margin:0 0 4px">👨‍🏫 ${esc(tip.tip)}</p>`; }
    const keys = ['hint', 'cands', 'plan', 'open'], lv = turn.hint;
    h += `<div class="lensrow">${lensBtn('hint', '💡 רמז' + (lv ? ` ${lv}/3` : ''), 'hint')}${lensBtn('cands', '🔍 מהלכים טובים')}${lensBtn('plan', '🧭 תוכנית')}${n < 24 && G.start === E.START_FEN ? lensBtn('open', '📖 פתיחות') : ''}</div>${lensBox(keys)}`;
    return h + `</div>`;
  }
  function moreRow() {
    return `<div class="morerow"><span class="muted small">📚 להעמיק:</span><button class="chip" data-sheet="open">📖 הפתיחה</button><button class="chip" data-sheet="strat">🧭 אסטרטגיה</button><button class="chip" data-act="guide">🗂 כל הפתיחות</button><button class="chip" data-act="puz">🧩 פאזלים</button>${(() => { const n = dueDrills(9).length; return n ? `<button class="chip due" data-act="drill-warm">🔁 חזרה <b>${n}</b></button>` : ''; })()}<button class="chip" data-act="egmenu">🏁 סיומים</button><button class="chip" data-act="stats">📈 התקדמות</button><span class="spacer"></span><button class="chip ghostchip" data-act="bugs" aria-label="דווח על בעיה">🛠</button><span class="muted small" style="opacity:.6">גרסה 27</span></div>`;
  }
  function openCoachSheet(title, fn) {
    openSheet({ title, render: body => { body.innerHTML = fn(); bindCoach(body, true); } });
  }
  function openSheetKey(k) {
    if (k === 'open') return openCoachSheet('📖 הפתיחה במשחק', openingTabHtml);
    if (k === 'strat') return openCoachSheet('🧭 מה קורה במשחק', strategyHtml);
    if (k.startsWith('move:')) { const i = +k.slice(5); return openCoachSheet('📝 ' + G.moves[i].san, () => G.moves[i].by === 'you' ? yourCard(i, true, 3) : botCard(i, true)); }
  }

  // ================= the coach, as a conversation =================
  // Every move gets a coach message (sign, accuracy, what you could do instead); under it, questions you can ask.
  // Each answer becomes the next message and draws on the board. "Close explanation" leaves only the arrows.
  let askLog = [];          // [{own, q}] — questions asked (own: 'm<i>' a move, 'p<i>' a phase change, 'now<ply>' your turn, 'v<i>' review)
  let chatOpen = false;     // the bubble above the board says it all; the full conversation opens on demand
  const asked = (own, q) => askLog.some(a => a.own === own && a.q === q);
  function askQ(own, q) {
    if (!asked(own, q)) askLog.push({ own, q });
    if (q === 'blind' && turn) turn.hint = Math.max(1, turn.hint);
    setLens(q, false, true);
    const L = lensData(q); if (L) speak(L.html);
    window.scrollTo({ top: 0, behavior: 'smooth' }); // the answer shows in the bubble above the board
  }
  // ---- Hebrew voice ----
  const PNAME = { N: 'פרש', B: 'רץ', R: 'צריח', Q: 'מלכה', K: 'מלך' };
  function sanSay(s) {
    s = s.replace(/^\d+(\.|…)+/, '').trim();
    if (/^O-O-O/.test(s)) return 'הצרחה ארוכה';
    if (/^O-O/.test(s)) return 'הצרחה קצרה';
    const m = s.match(/^([NBRQK])?([a-h]?[1-8]?)(x)?([a-h][1-8])(=([NBRQ]))?([+#])?$/);
    if (!m) return s;
    let t = (m[1] ? PNAME[m[1]] : 'רגלי') + (m[3] ? ' לוקח ב-' : ' ל-') + m[4];
    if (m[6]) t += ' והופך ל' + PNAME[m[6]];
    if (m[7] === '+') t += ', שח'; if (m[7] === '#') t += ', מט';
    return t;
  }
  function plain(html) {
    return String(html).replace(/<bdi[^>]*>([^<]+)<\/bdi>/g, (_, x) => sanSay(x)).replace(/<button[^>]*>[\s\S]*?<\/button>/g, '').replace(/<[^>]+>/g, ' ')
      .replace(/&[a-z]+;/g, ' ').replace(/[\u{1F300}-\u{1FAFF}☀-➿★✓⏸➜◯]/gu, ' ').replace(/\s+/g, ' ').trim();
  }
  let voiceOk = false;
  function unlockVoice() { if (voiceOk || !window.speechSynthesis) return; try { speechSynthesis.speak(new SpeechSynthesisUtterance(' ')); voiceOk = true; } catch (e) { } }
  function speak(html) {
    if (S.settings.voice === false || !window.speechSynthesis || drill) return;
    const t = plain(html); if (!t) return;
    const u = new SpeechSynthesisUtterance(t.slice(0, 400));
    u.lang = 'he-IL'; u.rate = 1.02;
    const v = speechSynthesis.getVoices().find(x => /^he|^iw/i.test(x.lang)); if (v) u.voice = v;
    speechSynthesis.speak(u);
  }
  const spokenKeys = new Set();
  function speakOnce(key, html) { if (spokenKeys.has(key)) return; spokenKeys.add(key); speak(html); }

  // ---- openings & defenses: what each move means ----
  const isDefense = name => /^הגנ|הגנת|הגנה/.test(name);
  function openingInfo(i) {
    const sans = sansTo(i + 1);
    const ex = Book.exact(sans);
    if (ex) return { name: ex.n, o: ex };
    const e = ecoExact(sans);
    return e ? { name: e.he + (e.sub ? ' · ' + e.sub : ''), e } : null;
  }
  function openingLine(i) {
    if (G.start !== E.START_FEN || i > 30) return '';
    const m = G.moves[i], sans = sansTo(i + 1);
    if (inTheory(sansTo(i)) && !inTheory(sans)) return `<p class="opl out">🚪 <b>${m.by === 'you' ? 'כאן יצאת מהתיאוריה' : 'כאן המחשב יצא מהתיאוריה'}</b> — מהלך שלא מופיע בספרי הפתיחות. זו לא טעות בהכרח; מעכשיו משחקים לפי העקרונות.</p>`;
    const oi = openingInfo(i); if (!oi) return '';
    const def = isDefense(oi.name), mine = m.by === 'you';
    return `<p class="opl">${def ? '🛡' : '📖'} <b>${mine ? (def ? 'אתה משחק את' : 'בחרת ב') : (def ? 'המחשב בחר ב' : 'המחשב משחק את')}${bt(oi.name)}</b> <span class="muted small">(${def ? 'הגנה = התשובה של השחור לפתיחה' : 'פתיחה = התוכנית של הלבן מההתחלה'})</span></p>`;
  }
  function openingLens(i) {
    const oi = openingInfo(i) || (() => { const at = ecoIdentify(sansTo(i + 1)); return at ? { name: at.he, e: at } : null; })();
    if (!oi) return { html: 'עדיין אין לפתיחה שם — אלה מהלכים כלליים.' };
    const o = oi.o || Book.identify(sansTo(i + 1));
    const def = isDefense(oi.name), youW = G.you === 0;
    let h = `<b>${def ? '🛡' : '📖'} ${bt(oi.name)}</b><br>`;
    h += def ? `<span class="small muted">הגנה היא הדרך שבה השחור עונה לפתיחה של הלבן. ${G.you === 1 ? 'זו ההגנה שלך.' : 'זו ההגנה שהמחשב בחר נגדך.'}</span>` : `<span class="small muted">פתיחה היא התוכנית של הלבן מהמהלכים הראשונים. ${G.you === 0 ? 'זו הפתיחה שלך.' : 'זו הפתיחה שהמחשב בחר.'}</span>`;
    if (o) {
      h += `<div style="margin-top:6px">💡 <b>הרעיון:</b> ${bt(o.i)}</div>`;
      h += `<div style="margin-top:4px">👤 <b>התוכנית שלך (${youW ? 'לבן' : 'שחור'}):</b> ${bt(youW ? o.w : o.b)}</div>`;
      h += `<div style="margin-top:4px">🤖 <b>מה המחשב ינסה:</b> ${bt(youW ? o.b : o.w)}</div>`;
      if (o.t) h += `<div style="margin-top:4px;color:var(--warn)">⚠ <b>מלכודת:</b> ${bt(o.t)}</div>`;
      if (o.f && LS[o.f]) h += `<div class="btnrow"><button class="btn sm" data-l="${o.f}">📚 השיעור המלא: ${esc(LS[o.f].t)}</button></div>`;
    }
    return { html: h, cap: `${def ? '🛡' : '📖'} ${bt(oi.name)}` };
  }

  // ---- phases: when do we move from opening to middlegame to endgame ----
  const minorsHome = (pos, c) => HOME_MINORS[c].filter(sq => { const pc = pos.b[E.nameSq(sq)]; return pc && (pc >> 3) === c && [2, 3].includes(pc & 7); }).length;
  function phaseWhy(pos, n, ph) {
    if (ph === 'end') { const q = pos.pieces().some(s => (pos.b[s] & 7) === 5); return q ? 'נשאר מעט חומר על הלוח' : 'המלכות ירדו ונשארו מעט כלים'; }
    if (ph === 'mid') { const h = minorsHome(pos, 0) + minorsHome(pos, 1); return h <= 2 ? 'כמעט כל הכלים כבר יצאו מהבית' : 'עברו 10 מהלכים'; }
    return 'המהלכים הראשונים: מפתחים כלים ותופסים את המרכז';
  }
  function phaseMsg(i) {
    const p0 = phaseOf(posAt(i), i), p1 = phaseOf(posAt(i + 1), i + 1);
    if (p0 === p1 || p1 === 'open') return '';
    const own = 'p' + i, pos = posAt(i + 1);
    const h = p1 === 'mid'
      ? `📍 <b>עברנו לאמצע המשחק!</b> <span class="muted">(${phaseWhy(pos, i + 1, 'mid')})</span><br>הפתיחה נגמרה. עכשיו צריך <b>תוכנית</b>: מה לתקוף, איזה כלי לשפר, ובכל מהלך — לבדוק שחים, הכאות ואיומים.`
      : `🏁 <b>הגענו לסיום (End Game)!</b> <span class="muted">(${phaseWhy(pos, i + 1, 'end')})</span><br>בסיום <b>המלך יוצא להילחם</b>, ורגלי חופשי שווה זהב. כל מהלך רגלי חשוב.`;
    speakOnce('ph' + i, h);
    return msgBox('chapter', h, own, p1 === 'mid' ? [['plan', '🧭 מה התוכנית?'], ['attack', '🎯 מה שווה לתקוף?'], ['phase', '📍 מה חשוב עכשיו?']] : [['phase', '🏁 מה חשוב בסיום?'], ['plan', '🧭 מה התוכנית?']]);
  }
  function phaseLens(n) {
    const pos = posAt(n), ph = phaseOf(pos, n), you = G.you, mk = [];
    const P = {
      open: ['לפתח פרשים ורצים — כל כלי שיוצא שולט במשבצות', 'לתפוס את המרכז (e4, d4, e5, d5) עם רגלים וכלים', 'להצריח מוקדם — המלך בטוח והצריח נכנס למשחק', 'לא להוציא את המלכה מוקדם ולא להזיז כלי פעמיים בלי סיבה'],
      mid: ['בכל מהלך: שחים, הכאות ואיומים — שלך ושל היריב', 'למצוא תוכנית לפי ההבדלים בין הצדדים (מה חלש אצלו? מה חזק אצלך?)', 'לשפר את הכלי הכי פחות פעיל', 'לתקוף איפה שיש לך יותר כוח — לא בכל מקום'],
      end: ['להפעיל את המלך — להביא אותו למרכז', 'לדחוף רגלים חופשיים (שאין רגלי של היריב שעוצר אותם)', 'צריח מאחורי הרגלי החופשי', 'כשמובילים בחומר — להחליף כלים, לא רגלים']
    }[ph];
    if (ph === 'open') HOME_MINORS[you].forEach(sq => { const pc = pos.b[E.nameSq(sq)]; if (pc && (pc >> 3) === you && [2, 3].includes(pc & 7)) mk.push({ sq, color: 'gold' }); });
    if (ph === 'end') { mk.push({ sq: E.sqName(pos.ksq[you]), color: 'gold' }); passedPawns(pos, you).forEach(s => mk.push({ sq: E.sqName(s), color: 'green' })); }
    const L = { open: ['development', 'center', 'castling'], mid: ['checks-captures-threats', 'plans-which-side', 'piece-activity'], end: ['king-activity', 'passed-pawn', 'opposition'] }[ph];
    return {
      marks: mk, cap: `📍 ${Profile.PHASE_NAME[ph]}`,
      html: `<div class="phasebar sm">${['open', 'mid', 'end'].map(k => `<span class="${k === ph ? 'on' : ''}">${Profile.PHASE_NAME[k]}</span>`).join('')}</div>📍 <b>אנחנו ב${Profile.PHASE_NAME[ph]}</b> <span class="muted small">— ${phaseWhy(pos, n, ph)}</span><ol class="pr">${P.map(t => `<li>${t}</li>`).join('')}</ol>${ph === 'open' && mk.length ? '<span class="lg gold">◯</span> כלים שעוד לא יצאו. ' : ''}${ph === 'end' ? '<span class="lg gold">◯</span> המלך שלך — להפעיל! <span class="lg green">◯</span> רגלים חופשיים. ' : ''}<div class="chips">${L.map(k => `<button class="chip" data-l="${k}">${esc(LS[k].t)}</button>`).join('')}</div>`
    };
  }
  function passedPawns(pos, c) {
    const them = c ^ 1, out = [];
    for (const s of pos.pieces(c)) {
      if ((pos.b[s] & 7) !== 1) continue;
      const f = s & 7, r = s >> 4; let free = true;
      for (const t of pos.pieces(them)) { if ((pos.b[t] & 7) !== 1) continue; const tf = t & 7, tr = t >> 4; if (Math.abs(tf - f) <= 1 && (c === 0 ? tr > r : tr < r)) { free = false; break; } }
      if (free) out.push(s);
    }
    return out;
  }
  // ---- what is worth attacking (and what is not) ----
  function attackLens(n) {
    const pos = posAt(n), you = G.you, them = you ^ 1, mk = [], ar = [], yes = [], no = [];
    for (const s of pos.pieces(them)) {
      const t = pos.b[s] & 7; if (t === 6 || t === 1) continue;
      if (!pos.attackers(s, them).length) {
        const at = pos.attackers(s, you);
        mk.push({ sq: E.sqName(s), color: 'red' });
        if (at.length) ar.push({ from: E.sqName(at[0]), to: E.sqName(s), color: 'red' });
        yes.push(`${C.DEF[t]} שלו ב-<bdi>${E.sqName(s)}</bdi> <b>לא מוגן</b>${at.length ? ' — ואתה כבר תוקף אותו!' : ' — כלי לא מוגן הוא מטרה קלה'}`);
      }
    }
    const pawnsOn = (c, f) => pos.pieces(c).filter(x => (pos.b[x] & 7) === 1 && (x & 7) === f).length;
    for (const s of pos.pieces(them)) {
      if ((pos.b[s] & 7) !== 1) continue; const f = s & 7;
      if (!(f > 0 && pawnsOn(them, f - 1)) && !(f < 7 && pawnsOn(them, f + 1))) { mk.push({ sq: E.sqName(s), color: 'gold' }); yes.push(`רגלי מבודד ב-<bdi>${E.sqName(s)}</bdi> — אף רגלי לא יכול להגן עליו. מטרה קלאסית: תקוף אותו עם כלים`); if (yes.length > 4) break; }
    }
    const ks = pos.ksq[them], kf = ks & 7, castledThem = castledAt(them, n);
    if (!castledThem && [3, 4].includes(kf) && n >= 14) { mk.push({ sq: E.sqName(ks), color: 'red' }); yes.push('המלך שלו עדיין <b>במרכז</b> — פתח קווים במרכז (החלפת רגלים) והבא כלים'); }
    const devMine = 4 - minorsHome(pos, you);
    if (devMine < 3 && phaseOf(pos, n) !== 'end') no.push(`עוד לא כדאי לצאת להתקפה: רק ${devMine} מתוך 4 הפרשים והרצים שלך בחוץ. קודם לפתח`);
    if (!castledAt(you, n) && phaseOf(pos, n) !== 'end' && n >= 10) no.push('המלך שלך עוד לא הצריח — קודם להצריח, אחר כך לתקוף');
    no.push('לא לתקוף כלי שמוגן ע"י רגלי עם כלי יקר יותר — אתה תפסיד חומר');
    if (!yes.length) yes.push('אין כרגע חולשה ברורה אצל היריב. אז: שפר את הכלים שלך (🧭 תוכנית) וחכה להזדמנות');
    return { arrows: ar, marks: mk, cap: '🎯 מה שווה לתקוף', html: `🎯 <b>שווה לתקוף:</b><ul class="pts">${yes.slice(0, 4).map(t => `<li class="good">${t}</li>`).join('')}</ul>✋ <b>לא עכשיו:</b><ul class="pts">${no.slice(0, 2).map(t => `<li class="info">${t}</li>`).join('')}</ul><div class="chips"><button class="chip" data-l="hanging-pieces">כלים תלויים</button><button class="chip" data-l="attack-the-king">התקפה על המלך</button></div>` };
  }
  // ---- what you are not seeing (counts as a light hint) ----
  function blindLens() {
    if (!turn || !turn.ready) return { html: `<div class="thinking"><span class="spin"></span>המאמן בודק…</div>` };
    const I = turn.ideas, mk = [], ar = [], t = [];
    if (turn.threat) { ar.push(uciArrow(turn.threat.move, 'red')); t.push(`⚠ <b>המחשב מאיים:</b> ${turn.threat.pt.t.replace(/^⚠\s*איום:\s*/, '')}`); }
    (I.danger || []).forEach(d => { mk.push({ sq: d.sq, color: 'red' }); t.push(`🔴 ${d.name} שלך <b>בסכנה</b> — מותקף ולא מוגן מספיק`); });
    if (I.tactic) t.push(I.tactic.kind === 'mate' ? '⚡ <b>יש לך מט!</b> חפש בין השחים.' : '⚡ <b>יש לך הזדמנות לזכות בחומר!</b> חפש שחים, הכאות ואיומים.');
    const p = posAt(); const checks = p.legalMoves().filter(m => { const q = p.clone(); q.make(m); return q.inCheck(); }).length;
    if (checks && !I.tactic) t.push(`♟ יש לך ${plural(checks, 'שח אפשרי אחד', 'שחים אפשריים')} — שווה לבדוק אם אחד מהם עושה משהו.`);
    if (!t.length) t.push('✓ אין כרגע סכנה ואין טקטיקה. זה רגע לשפר את העמדה — 🧭 תוכנית.');
    return { arrows: ar, marks: mk, cap: '👀 מה אתה לא רואה', html: t.join('<br>') };
  }
  function goodLens(i) {
    const m = G.moves[i], n = G.moves[i].note;
    const pts = n.pts.concat((n.aware || []).filter(p => p.k === 'good'));
    return { pre: i, arrows: [uciArrow(m.uci, 'green')], cap: `✅ למה ${sanH(m.san)} טוב`, html: ptsHtml(pts) + (n.plan && n.plan.length ? `<div class="sub">ומה הלאה</div>${ptsHtml(n.plan.slice(0, 2))}` : '') };
  }

  // ---- the messages ----
  function msgBox(kind, html, own, qs) {
    let h = `<div class="msg cm ${kind}">${html}</div>`;
    for (const a of askLog.filter(a => a.own === own)) {
      const L = lensData(a.q); if (!L) continue;
      const label = (qs.find(x => x[0] === a.q) || [a.q, Q_LABEL[a.q] || ''])[1];
      h += `<div class="msg me">${label}</div><div class="msg cm ans ${lens === a.q ? 'on' : ''}" data-q="${a.q}">${L.html}${(L.arrows && L.arrows.length) || (L.marks && L.marks.length) ? `<button class="onboard" data-show="${a.q}">🎯 ${lens === a.q ? 'מוצג על הלוח' : 'הראה על הלוח'}</button>` : ''}</div>`;
    }
    const left = qs.filter(x => !asked(own, x[0]));
    if (left.length) h += `<div class="qs">${left.map(x => `<button class="q" data-ask="${own}|${x[0]}">${x[1]}</button>`).join('')}</div>`;
    return h;
  }
  const Q_LABEL = { hint: '💡 רמז', blind: '👀 מה אני לא רואה?', plan: '🧭 מה התוכנית?', attack: '🎯 מה שווה לתקוף?', phase: '📍 מה חשוב בשלב הזה?', open: '📖 אילו פתיחות יש לי?', cands: '🔍 מהלכים טובים' };
  function msgYou(i, review) {
    const m = G.moves[i], n = m.note, own = (review ? 'v' : 'm') + i;
    if (!n) return `<div class="msg cm"><div class="thinking"><span class="spin"></span>המאמן בודק את ${sanH(m.san)}…</div></div>`;
    const c = C.CLS[n.cls], bad = ['inaccuracy', 'mistake', 'blunder'].includes(n.cls);
    let h = `<div class="mh"><span class="bigbadge c-${n.cls}">${c.sym}</span><div class="rvt"><div><b>${sanH(moveNo(i) + m.san)}</b> <span class="lbl c-${n.cls}">${c.label}</span><span class="acc">דיוק <b>${n.acc}%</b></span></div>${meterHtml(n.cls)}</div></div>`;
    if (!review && G.pause === i) h += `<p class="small muted">⏸ עצרתי — ההסבר והאפשרויות בבועה שמעל הלוח ⬆</p>`;
    h += sayHtml(n);
    if (!bad && !['best', 'book'].includes(n.cls) && n.alts && n.alts[0]) h += `<p class="small" style="margin:2px 0">★ הכי מדויק היה <b>${sanH(n.alts[0].san)}</b></p>`;
    h += openingLine(i);
    const qs = [];
    if (bad) { if (n.why && n.why.length) qs.push(['why:' + i, '❌ למה זו טעות?']); qs.push(['best:' + i, '✅ מה עדיף ולמה?']); }
    else { qs.push(['good:' + i, '✅ למה זה טוב?']); if (!['best', 'book'].includes(n.cls) && n.alts && n.alts.length) qs.push(['best:' + i, '★ מה היה מדויק יותר?']); }
    if (n.flags && n.flags.tactic === 'missed' && n.flags.tacUci) qs.push(['miss:' + i, '💥 מה פספסתי?']);
    if (openingInfo(i)) qs.push(['op:' + i, '📖 מה המשמעות של הפתיחה?']);
    if (theoryOptions(i + 1).length) qs.push(['next:' + i, '📖 מה המחשב יכול לענות?']);
    if (!review) speakOnce('m' + i, `${c.label}. ${bad ? sayHtml(n) : (mainPoint(n) || {}).t || ''}`);
    return msgBox('you', h, own, qs);
  }
  function msgBot(i, review) {
    const m = G.moves[i], n = m.note, own = (review ? 'v' : 'm') + i;
    let h = `<div class="mh"><span class="bigbadge bot">🤖</span><div class="rvt"><b>${sanH(moveNo(i) + m.san)}</b> <span class="muted small">המהלך של המחשב</span></div></div>`;
    if (n && n.pts[0] && !(n.book && openingInfo(i))) h += `<p class="say">${n.pts[0].t}</p>`;
    if (n && n.hp != null) h += `<p class="hp">🧠 ${n.hp >= 50 ? 'המהלך הכי טבעי' : n.hp >= 15 ? 'מהלך נפוץ' : 'מהלך פחות צפוי'} לשחקן ברמה הזאת <span class="muted">(${n.hp}% מהשחקנים היו בוחרים בו)</span></p>`;
    h += openingLine(i);
    const qs = [['bot:' + i, '🤔 מה הוא מאיים?']];
    if (openingInfo(i)) qs.push(['op:' + i, isDefense(openingInfo(i).name) ? '🛡 מה המשמעות של ההגנה?' : '📖 מה המשמעות של הפתיחה?']);
    if (!review) speakOnce('b' + i, `המחשב שיחק ${sanSay(m.san)}. ${n && n.pts[0] ? n.pts[0].t : ''} ${openingLine(i)}`);
    return msgBox('bot', h, own, qs);
  }
  function msgTurn() {
    const ply = G.moves.length, own = 'now' + ply, p = posAt();
    if (botThinking) return `<div class="msg cm"><div class="thinking"><span class="spin"></span>המחשב חושב…</div></div>`;
    if (!turn) return '';
    let h = `<b>♟ תורך.</b> `;
    if (p.inCheck()) h += `<span style="color:var(--bad)">אתה בשח! הזז את המלך, חסום, או הכה את הכלי שנותן שח.</span>`;
    else if (turn.ready && (turn.threat || (turn.ideas.danger || []).length) && !asked(own, 'blind')) h += `<span style="color:var(--bad)">⚠️ <b>זהירות</b> — ${turn.threat ? 'המחשב מאיים על משהו' : 'יש לך כלי בסכנה'}. תמצא מה?</span>`;
    else h += `<span class="muted">חשוב לבד — ואם צריך, שאל אותי:</span>`;
    const qs = [['hint', '💡 רמז'], ['blind', '👀 מה אני לא רואה?'], ['plan', '🧭 מה התוכנית?'], ['attack', '🎯 מה שווה לתקוף?']];
    if (theoryOptions(ply).length) qs.push(['open', '📖 אילו פתיחות יש לי?']);
    qs.push(['phase', '📍 מה חשוב בשלב הזה?']);
    return msgBox('turn', h, own, qs) + (G.moves.filter(m => m.by === 'you').length >= 6 ? `<div class="resignrow"><button class="btn ghost sm" data-act="resign">🏳 כניעה</button></div>` : '');
  }
  function chatHead() {
    const v = S.settings.voice !== false && 'speechSynthesis' in window;
    return `<div class="chathead"><span class="av">👨‍🏫</span><b>המאמן</b><span class="spacer"></span>${'speechSynthesis' in window ? `<button class="hb" data-act="voice">${v ? '🔊 קול' : '🔇 קול'}</button>` : ''}<button class="hb" data-act="chat" aria-expanded="${chatOpen}">${chatOpen ? '✕ סגור את ההסבר המלא' : '📖 ההסבר המלא'}</button></div>`;
  }
  // Closed explanation: one line per move + the arrows on the board
  function compactLine(i) {
    const m = G.moves[i], n = m.note;
    if (m.by !== 'you' || !n) return `<div class="cline"><span class="bigbadge bot sm">🤖</span><b>${sanH(moveNo(i) + m.san)}</b></div>`;
    const c = C.CLS[n.cls];
    return `<div class="cline"><span class="bigbadge sm c-${n.cls}">${c.sym}</span><b>${sanH(moveNo(i) + m.san)}</b> <span class="lbl c-${n.cls}">${c.label}</span> · דיוק ${n.acc}%${n.alts && n.alts[0] && !['best', 'book'].includes(n.cls) ? ` · <span class="muted">עדיף:</span> <b>${sanH(n.alts[0].san)}</b>` : ''}</div>`;
  }
  function chatHtml() {
    const n = G.moves.length;
    let h = chatHead();
    const lastYou = [...G.moves.keys()].reverse().find(i => G.moves[i].by === 'you');
    const show = [];
    if (lastYou != null && lastYou >= n - 2) show.push(lastYou);
    if (n && G.moves[n - 1].by === 'it') show.push(n - 1);
    if (!chatOpen) {
      // the bubble above the board already reacts to the last move — here only a short log of the game so far
      if (!G.moves.some(m => m.by === 'you') && turn) return h + introHtml();
      const from = Math.max(0, n - 8), log = [];
      for (let i = from; i < n; i++) log.push(compactLine(i));
      h += `<div class="log" aria-label="המהלכים האחרונים">${from > 0 ? `<div class="cline muted small">… ${from} מהלכים קודמים — ◀ כדי לחזור אליהם</div>` : ''}${log.join('')}</div>`;
      h += `<div class="qs"><button class="q" data-act="chat">📖 ההסבר המלא על המהלך</button></div>`;
      return h + (G.moves.filter(m => m.by === 'you').length >= 6 ? `<div class="resignrow"><button class="btn ghost sm" data-act="resign">🏳 כניעה</button></div>` : '');
    }
    if (!G.moves.some(m => m.by === 'you') && turn) h += introHtml();
    for (const i of show) { h += phaseMsg(i); h += G.moves[i].by === 'you' ? msgYou(i) : msgBot(i); }
    if (G.pause == null) h += msgTurn();
    return h;
  }
  let tab = 'exp';
  function tabsHtml() {
    const lv = turn && !G.result && viewPly == null ? turn.hint : 0;
    const T = [['exp', '📝 הסבר'], ['hint', '💡 רמז' + (lv ? ` <small>${lv}/3</small>` : '')], ['open', '📖 פתיחה'], ['strat', '🧭 אסטרטגיה']];
    return `<div class="tabs">${T.map(([k, t]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  }
  function coachTop() {
    const c = $('coach'); c.scrollTop = 0;
    const y = c.getBoundingClientRect().top + window.scrollY - 6;
    if (window.scrollY > y) window.scrollTo(0, y);
  }
  function setTab(t) { if (t === 'hint') return setLens('hint'); if (t === 'open' || t === 'strat') return openSheetKey(t); }
  // the panel under the board and the bubble above it always change together
  function renderCoach() { renderCoachPanel(); renderTop(); }
  function renderCoachPanel() {
    const el = $('coach');
    if (!G) { el.innerHTML = ''; return; }
    if (drill) { el.innerHTML = drillCard(); bindCoach(); renderCoachMarks(); return; }
    let h = '';
    if (viewPly != null && !(rv && G.result)) {
      h += `<div class="status view">👀 ${viewPly < 0 ? 'עמדת הפתיחה' : `מהלך ${viewPly + 1} מתוך ${G.moves.length}`} · ◀ ▶<button class="btn pri" data-act="live">${G.result ? 'לסיכום' : 'חזרה למשחק'}</button></div>`;
      if (viewPly < 0) h += `<div class="msg cm">עמדת הפתיחה. לחץ <b>קדימה ▶</b> כדי לעבור על המשחק מהלך אחר מהלך.</div>`;
      else {
        h += `<div class="chat review">` + phaseMsg(viewPly) + (G.moves[viewPly].by === 'you' ? msgYou(viewPly, true) : msgBot(viewPly, true));
        h += msgBox('turn', '<span class="muted">על העמדה הזאת:</span>', 'vv' + viewPly, [['plan', '🧭 מה התוכנית?'], ['attack', '🎯 מה שווה לתקוף?'], ['phase', '📍 באיזה שלב אנחנו?']]) + `</div>`;
      }
      el.innerHTML = h + moreRow(); bindCoach(); return;
    }
    if (G.result) { el.innerHTML = G.result.eg ? egResultHtml(true) : endCard(); bindCoach(); return; }
    h += `<div class="chat">${chatHtml()}</div>`;
    el.innerHTML = h + moreRow(); bindCoach();
    renderCoachMarks();
  }
  function renderCoachMarks() { $('coach').querySelectorAll('[data-arrow]').forEach(b => b.classList.toggle('on', b.dataset.arrow === arrowKey)); }
  function bindCoach(root, inSheet) {
    const el = root || $('coach');
    const wrap = f => inSheet ? (...a) => { closeSheet(); f(...a); } : f;
    el.querySelectorAll('[data-lens]').forEach(b => b.onclick = () => setLens(b.dataset.lens));
    el.querySelectorAll('[data-lens-more]').forEach(b => b.onclick = () => setLens(b.dataset.lensMore, true));
    el.querySelectorAll('[data-sheet]').forEach(b => b.onclick = () => openSheetKey(b.dataset.sheet));
    el.querySelectorAll('[data-ask]').forEach(b => b.onclick = () => { const [own, q] = b.dataset.ask.split('|'); askQ(own, q); });
    el.querySelectorAll('[data-show]').forEach(b => b.onclick = () => { setLens(b.dataset.show, false, true); const bt0 = $('board').getBoundingClientRect().top; if (bt0 < 0) window.scrollTo({ top: 0, behavior: 'smooth' }); });
    el.querySelectorAll('[data-l]').forEach(b => b.onclick = e => { e.stopPropagation(); openLesson(b.dataset.l); });
    el.querySelectorAll('[data-arrow]').forEach(b => b.onclick = wrap(() => {
      const key = b.dataset.arrow;
      if (arrowKey === key) { arrows = []; arrowKey = null; if (key.startsWith('pre:')) preView = null; renderAll(); return; }
      if (key.startsWith('pre:')) {
        const i = +key.split(':')[1];
        preView = i; sel = -1;
        arrows = [uciArrow(G.moves[i].uci, 'red'), uciArrow(b.dataset.u, b.dataset.c)]; arrowKey = key;
        renderAll(); return;
      }
      if (preView != null) preView = null;
      arrows = [uciArrow(b.dataset.u, b.dataset.c)]; arrowKey = key;
      renderAll();
    }));
    el.querySelectorAll('[data-act]').forEach(b => b.onclick = b.dataset.act === 'guide' ? () => coachAction('guide') : wrap(() => coachAction(b.dataset.act)));
    el.querySelectorAll('[data-tab]').forEach(b => b.onclick = wrap(() => setTab(b.dataset.tab)));
    el.querySelectorAll('[data-nav]').forEach(b => b.onclick = wrap(() => navTo(+b.dataset.nav)));
    el.querySelectorAll('[data-fi]').forEach(b => b.onclick = () => openEcoFamily(+b.dataset.fi));
    el.querySelectorAll('[data-graph]').forEach(g => g.onclick = e => {
      if (e.target.closest('.rvd') || !G || !G.moves.length) return;
      const r = g.getBoundingClientRect(), f = clamp((e.clientX - r.left) / r.width, 0, 1);
      if (!rv) rvStart(false);
      rvGo(Math.round(f * G.moves.length) - 1);
    });
    el.querySelectorAll('details[data-k]').forEach(d => d.ontoggle = () => { openDet[d.dataset.k] = d.open; });
    el.querySelectorAll('[data-r]').forEach(b => b.onclick = () => {
      S.rating = +b.dataset.r; S.calibrated = true;
      if (!G.moves.some(m => m.by === 'you')) G.botRating = botRating();
      save(); renderHeader(); renderCoach(); toast(`מתחילים ב-${S.rating}`);
    });
    el.querySelectorAll('[data-depth]').forEach(b => b.onclick = () => { S.settings.noteDepth = +b.dataset.depth; save(); renderCoach(); });
  }
  function coachAction(a) {
    if (/^lab(try)?:\d+$/.test(a)) { const [k, v] = a.split(':'); openLab(+v); if (k === 'labtry' && lab) { lab.mode = 'free'; lab.step = 0; labSync(); renderAll(); } return; }
    if (a.startsWith('lab')) return labAction(a);
    if (a === 'plan') return openPlan();
    if (/^rv/.test(a)) return rv ? rvAction(a) : null;
    if (a === 'topbig') { topBig = !topBig; renderTop(); return; }
    if (a === 'lensx') { lens = null; arrows = []; marks = []; preView = null; renderAll(); return; }
    if (a[0] === 'd' && ['dexit', 'dhint', 'dshow', 'dnext'].includes(a)) return drillAction(a);
    if (a === 'voice') { S.settings.voice = S.settings.voice === false; if (!S.settings.voice && window.speechSynthesis) speechSynthesis.cancel(); else { unlockVoice(); speak('הקול פועל'); } save(); renderCoach(); return; }
    if (a === 'chat') {
      chatOpen = !chatOpen;
      if (!chatOpen) {
        if (window.speechSynthesis) speechSynthesis.cancel();
        renderAll(); window.scrollTo({ top: 0, behavior: 'smooth' });
      } else { renderCoach(); coachTop(); }
      return;
    }
    if (a === 'retry') { G.pause = null; undo(); return; }
    if (a === 'cont') { G.pause = null; clearView(); save(); renderAll(); botTurn(); return; }
    if (a === 'drill-game') return startDrill(gameDrills(), 'הטעויות מהמשחק הזה');
    if (a === 'puz') return startPuzzles();
    if (a === 'wp') return startWoodpecker();
    if (a === 'rep') return startRep(false);
    if (a === 'plansheet') return openCoachSheet('🗓 האימון של היום', () => planHtml() + '<p class="small muted" style="margin:6px 0 0">קצת מכל דבר, כל יום: המחקר מראה שתרגול קבוע ורציני מקדם יותר מכל דבר אחר.</p>');
    if (a === 'repall') return startRep(true);
    if (a === 'drill-warm') { startDrill(warmDrills(), '🔁 חזרה על טעויות'); if (drill) drill.review = true; return; }
    if (a === 'stats') return openStats();
    if (a === 'egmenu') return openEgMenu();
    if (a === 'bugs') return openBugs();
    if (a.startsWith('chk') && a !== 'chktoggle') return checkAction(a);
    if (a === 'chktoggle') { S.settings.blunderCheck = S.settings.blunderCheck === false; save(); toast(S.settings.blunderCheck ? '🛑 הבדיקה פעילה' : 'הבדיקה כבויה'); return; }
    if (a.startsWith('eg:')) return startEg(a.slice(3));
    if (a === 'egplan') { egShowPlan = !egShowPlan; return renderAll(); }
    if (a === 'hint') { if (turn) { turn.hint = Math.min(3, turn.hint + 1); renderCoach(); } }
    else if (a === 'peek') { if (turn) { turn.botPeek = true; tab = 'exp'; renderCoach(); } }
    else if (a === 'live') { clearView(); renderAll(); }
    else if (a === 'new') newGame(nextColor());
    else if (a === 'guide') openGuide();
    else if (a === 'resign') { if (G && !G.result && confirm('להיכנע במשחק הזה?')) finishGame('loss', 'כניעה'); }
    else if (a === 'report') openReport();
    else if (a === 'review') { if (G.result) rvStart(false); else { const i = G.moves.findIndex(m => m.by === 'you'); clearView(); viewPly = i >= 0 ? i : 0; renderAll(); } }
  }

  // ================= sheets =================
  const stack = [];
  function openSheet(view) { stack.push(view); renderSheet(); }
  function renderSheet() {
    const v = stack[stack.length - 1];
    $('sheet').classList.remove('hidden'); $('sheetBack').classList.remove('hidden');
    $('sheetTitle').innerHTML = bt(v.title);
    $('sheetBackBtn').style.visibility = stack.length > 1 ? 'visible' : 'hidden';
    const body = $('sheetBody'); body.innerHTML = ''; v.render(body); body.scrollTop = 0;
  }
  function closeSheet() { stack.length = 0; $('sheet').classList.add('hidden'); $('sheetBack').classList.add('hidden'); }
  $('sheetClose').onclick = closeSheet; $('sheetBack').onclick = closeSheet;
  $('sheetBackBtn').onclick = () => { stack.pop(); stack.length ? renderSheet() : closeSheet(); };

  function miniBoard(fen, arr) {
    const p = new E.Pos(fen);
    let h = '<div class="mini" dir="ltr">';
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const sq = (7 - r) * 16 + c;
      h += `<div class="sq ${(r + c) % 2 ? 'd' : 'l'}" style="left:${c * 12.5}%;top:${r * 12.5}%"></div>`;
      if (p.b[sq]) h += `<div class="pc" style="left:${c * 12.5}%;top:${r * 12.5}%;background-image:url('${PIECE_IMG[pieceKey(p.b[sq])]}')"></div>`;
    }
    h += `<svg class="arrows" viewBox="0 0 8 8">${arrowsSvg((arr || []).map(a => ({ from: a[0], to: a[1], color: 'green' })), false)}</svg></div>`;
    return h;
  }

  function openLesson(id) {
    const l = LS[id]; if (!l) return;
    S.read[id] = Date.now(); save();
    openSheet({ title: l.t, render: body => {
      let h = `<div class="lsum">${md(l.s)}</div>`;
      h += l.p.map(x => `<p>${md(x)}</p>`).join('');
      if (l.ex) h += miniBoard(l.ex.fen, l.ex.arrows) + `<div class="cap">${md(l.ex.cap)}</div>`;
      if (l.tips && l.tips.length) h += `<h3>טיפים</h3><ul>${l.tips.map(t => `<li>${md(t)}</li>`).join('')}</ul>`;
      const ops = Book.list.filter(o => o.f === id);
      if (ops.length) {
        const cur = G && G.moves.length ? Book.identify(sansTo(G.moves.length)) : null;
        h += `<h3>הווריאנטים (${ops.length}) — הקש כדי לפתוח</h3>` + ops.map(o => lineHtml(o, cur && cur.n === o.n)).join('');
      }
      const official = ECO.L.map((x, i) => i).filter(i => ECO.F[ECO.L[i][1]][2] === id);
      if (official.length) h += ecoListHtml(official, `📜 כל ${official.length} השמות הרשמיים במשפחה`);
      if (l.rel && l.rel.length) h += `<h3>להמשיך ללמוד</h3><div class="chips">${l.rel.filter(r => LS[r]).map(r => `<button class="chip ${S.read[r] ? 'done' : ''}" data-l="${r}">${S.read[r] ? '✓ ' : ''}${esc(LS[r].t)}</button>`).join('')}</div>`;
      h += `<p class="muted small" style="margin-top:14px">קטגוריה: ${esc(Lessons.CAT_LABEL[l.c] || l.c)}</p>`;
      body.innerHTML = h;
      body.querySelectorAll('[data-l]').forEach(b => b.onclick = () => openLesson(b.dataset.l));
      bindEcoList(body);
    } });
  }
  // A long list of official lines: each opens to a board (drawn only when opened), with a filter when the list is long.
  function ecoListHtml(ids, title) {
    const cur = G && G.moves.length ? sansTo(G.moves.length).join(' ') : '';
    const rows = ids.map(i => {
      const e = ecoInfo(i), mine = cur && (cur === e.m || cur.startsWith(e.m + ' '));
      return `<details class="line eco ${mine ? 'mine' : ''}" data-m="${esc(e.m)}" data-s="${esc((e.he + ' ' + e.enFam + ' ' + e.sub + ' ' + e.eco).toLowerCase())}"><summary><b>${e.sub ? `<bdi dir="ltr">${esc(e.sub)}</bdi>` : esc(e.he)}</b> <span class="muted small" dir="ltr">${e.eco}</span>${mine ? ' <span class="tagmine">במשחק שלך</span>' : ''}<br><span class="muted small" dir="ltr">${esc(sanNumbered(e.m))}</span></summary><div class="lz"></div></details>`;
    }).join('');
    return `<details class="prof ecolist"><summary>${title}</summary>${ids.length > 20 ? `<input class="search ecos" type="search" placeholder="סינון לפי שם או מהלכים — למשל Najdorf או Nf3">` : ''}<div class="ecorows">${rows}</div></details>`;
  }
  function bindEcoList(body) {
    body.querySelectorAll('details.eco').forEach(d => d.ontoggle = () => {
      if (!d.open || d.dataset.done) return; d.dataset.done = 1;
      const e = lineEnd(d.dataset.m);
      d.querySelector('.lz').innerHTML = miniBoard(e.fen, e.arr);
    });
    body.querySelectorAll('input.ecos').forEach(inp => inp.oninput = () => {
      const q = inp.value.trim().toLowerCase();
      inp.parentNode.querySelectorAll('details.eco').forEach(d => { d.style.display = !q || d.dataset.s.includes(q) || sanNumbered(d.dataset.m).toLowerCase().includes(q) ? '' : 'none'; });
    });
  }
  // A family that has no Hebrew lesson of its own: its official lines, by name
  function openEcoFamily(fi) {
    const f = ECO.F[fi], ids = ECO.L.map((x, i) => i).filter(i => ECO.L[i][1] === fi);
    const first = ecoInfo(ids.reduce((a, i) => (ECO.L[i][3].length < ECO.L[a][3].length ? i : a), ids[0]));
    const def = /Defen[cs]e/.test(f[0]);
    openSheet({ title: f[1], render: body => {
      let h = `<p class="muted small"><span dir="ltr">${esc(f[0])}</span> · <bdi dir="ltr">${esc(sanNumbered(first.m))}</bdi></p>`;
      h += `<p>${def ? 'הגנה' : 'פתיחה'} פחות נפוצה. היא לא מופיעה הרבה במשחקים ברמה שלך, אבל טוב להכיר את השם ואת הרעיון. ${def ? 'השחור בוחר מבנה לא שגרתי — מול זה, הלבן ממשיך לפי העקרונות: מרכז, פיתוח והצרחה.' : 'הלבן בוחר דרך לא שגרתית — מול זה, השחור ממשיך לפי העקרונות: מרכז, פיתוח והצרחה.'}</p>`;
      const e0 = lineEnd(first.m); h += miniBoard(e0.fen, e0.arr);
      h += ecoListHtml(ids, `📜 ${plural(ids.length, 'השם הרשמי', 'השמות הרשמיים')} (הקש לפתיחה)`);
      h += `<h3>עקרונות</h3><div class="chips">${['development', 'center', 'castling', 'opening-traps'].filter(k => LS[k]).map(k => `<button class="chip" data-l="${k}">${esc(LS[k].t)}</button>`).join('')}</div>`;
      body.innerHTML = h;
      body.querySelector('details.ecolist').open = ids.length <= 20;
      body.querySelectorAll('[data-l]').forEach(b => b.onclick = () => openLesson(b.dataset.l));
      bindEcoList(body);
    } });
  }
  function lineEnd(m) {
    const p = new E.Pos(E.START_FEN); let last = null;
    for (const s of m.split(' ')) { const mv = p.parseSan(s); if (!mv) break; last = p.uci(mv); p.make(mv); }
    return { fen: p.fen(), arr: last ? [[last.slice(0, 2), last.slice(2, 4)]] : [] };
  }
  function lineHtml(o, mine) {
    const e = lineEnd(o.m);
    return `<details class="line ${mine ? 'mine' : ''}"><summary><b>${bt(o.n)}</b>${mine ? ' <span class="tagmine">המשחק שלך</span>' : ''}<br><span class="muted small" dir="ltr">${esc(sanNumbered(o.m))}</span></summary>
      ${miniBoard(e.fen, e.arr)}<p class="muted small" style="text-align:center;margin:0" dir="ltr">${esc(o.en)}</p>
      <p>${bt(o.i)}</p><p><b>♔ התוכנית של הלבן:</b> ${bt(o.w)}</p><p><b>♚ התוכנית של השחור:</b> ${bt(o.b)}</p>${o.t ? `<p style="color:var(--warn)">⚠ <b>מלכודת / טיפ:</b> ${bt(o.t)}</p>` : ''}</details>`;
  }

  // ---- guide: every opening and defence by name ----
  const DEFENSES = new Set(['op-petrov', 'op-philidor', 'op-sicilian', 'op-french', 'op-carokann', 'op-scandi', 'op-pirc', 'op-alekhine', 'op-slav', 'op-kid', 'op-grunfeld', 'op-nimzo', 'op-benoni', 'op-dutch']);
  function famLines(k) { return Book.list.filter(o => o.f === k); }
  function rareHtml() {
    const fis = ECO.F.map((f, i) => i).filter(i => !ECO.F[i][2]);
    const rows = fis.map(fi => {
      const f = ECO.F[fi], ls = ECO.L.filter(x => x[1] === fi), m = ls.reduce((a, x) => (x[3].length < a.length ? x[3] : a), ls[0][3]);
      return { fi, f, n: ls.length, m, key: [f[0], f[1]].concat(ls.map(x => x[2])).join(' ').toLowerCase() };
    }).sort((a, b) => b.n - a.n);
    return `<h3>♟ עוד ${rows.length} פתיחות והגנות נדירות</h3><div class="list">${rows.map(r => `<button data-fi="${r.fi}" data-s="${esc(r.key)}" data-t="${esc((r.f[0] + ' ' + r.f[1]).toLowerCase())}"><span class="ic">${/Defen[cs]e/.test(r.f[0]) ? '♚' : '♔'}</span><span><b>${esc(r.f[1])}</b><small><bdi dir="ltr">${esc(sanNumbered(r.m))}</bdi></small><small class="en" dir="ltr">${esc(r.f[0])} · ${plural(r.n, 'שם אחד', 'שמות')}</small></span></button>`).join('')}</div>`;
  }
  function openGuide() {
    openSheet({ title: 'מדריך פתיחות והגנות', render: body => {
      const fams = Object.keys(LS).filter(k => LS[k].c === 'Openings' && famLines(k).length);
      const row = k => {
        const ls = famLines(k), o = ls[0];
        const key = [LS[k].t, LS[k].s].concat(ls.map(x => x.n + ' ' + x.en), ECO.L.filter(x => ECO.F[x[1]][2] === k).map(x => ECO.F[x[1]][0] + ' ' + ECO.F[x[1]][1] + ' ' + x[2])).join(' ').toLowerCase();
        const mv = sanNumbered(o.m);
        return `<button data-l="${k}" data-s="${esc(key)}" data-t="${esc((LS[k].t + ' ' + o.en).toLowerCase())}"><span class="ic">${DEFENSES.has(k) ? '♚' : '♔'}</span><span><b>${bt(LS[k].t)}</b><small>${LS[k].s.includes(mv) ? '' : `<bdi dir="ltr">${esc(mv)}</bdi> · `}${md(LS[k].s)}</small><small class="en" dir="ltr">${esc(o.en)} · ${plural(ls.length, 'וריאנט אחד', 'וריאנטים')}</small></span></button>`;
      };
      const first = k => famLines(k)[0].m.split(' ')[0];
      const grp = (title, list) => list.length ? `<h3>${title}</h3><div class="list">${list.map(row).join('')}</div>` : '';
      const W = fams.filter(k => !DEFENSES.has(k)), D = fams.filter(k => DEFENSES.has(k));
      let h = `<input class="search" type="search" placeholder="חיפוש לפי שם — למשל סיציליאנית, Scandinavian">`;
      h += `<p class="muted small">פתיחה = מה שהלבן בוחר. הגנה = איך השחור עונה. בכל אחת: הרעיון, התוכנית של כל צד, מלכודות, וכל הווריאנטים עם לוח. יש כאן ${ECO.L.length.toLocaleString('he-IL')} שמות רשמיים של קווים.</p>`;
      h += `<div class="sec">` + grp('♔ פתיחות של הלבן · <bdi dir="ltr">1.e4</bdi>', W.filter(k => first(k) === 'e4')) + grp('♔ פתיחות של הלבן · <bdi dir="ltr">1.d4</bdi>', W.filter(k => first(k) === 'd4')) + grp('♔ פתיחות אגף (<bdi dir="ltr">1.c4, 1.Nf3…</bdi>)', W.filter(k => !['e4', 'd4'].includes(first(k)))) +
        grp('♚ הגנות של השחור · מול <bdi dir="ltr">1.e4</bdi>', D.filter(k => first(k) === 'e4')) + grp('♚ הגנות של השחור · מול <bdi dir="ltr">1.d4</bdi>', D.filter(k => first(k) !== 'e4')) + rareHtml() + `</div><p class="muted small none hidden">לא נמצאה פתיחה בשם הזה.</p>`;
      body.innerHTML = repHtml() + h;
      body.querySelectorAll('[data-act="rep"],[data-act="repall"]').forEach(b => b.onclick = () => { closeSheet(); startRep(b.dataset.act === 'repall'); });
      body.querySelectorAll('[data-l]').forEach(b => b.onclick = () => openLesson(b.dataset.l));
      body.querySelectorAll('[data-fi]').forEach(b => b.onclick = () => openEcoFamily(+b.dataset.fi));
      const inp = body.querySelector('.search');
      inp.oninput = () => {
        const q = inp.value.trim().toLowerCase(); let any = 0;
        const rows = [...body.querySelectorAll('.list button')];
        const byName = q && rows.some(b => b.dataset.t.includes(q)); // a match on the name itself wins over a match inside a variation
        rows.forEach(b => { const ok = !q || (byName ? b.dataset.t.includes(q) : b.dataset.s.includes(q)); b.style.display = ok ? '' : 'none'; any += ok; });
        body.querySelectorAll('.sec h3').forEach(h3 => { const l = h3.nextElementSibling; h3.style.display = [...l.children].some(b => b.style.display !== 'none') ? '' : 'none'; });
        body.querySelector('.none').classList.toggle('hidden', !!any);
      };
    } });
  }
  function sanNumbered(m) { return m.split(' ').map((s, i) => (i % 2 === 0 ? (i / 2 + 1) + '.' : '') + s).join(' '); }

  function tierLesson() { const r = S.rating; return r < 1200 ? 'improve-1000' : r < 1400 ? 'improve-1200' : r < 1600 ? 'improve-1400' : 'improve-1600'; }

  // named lines that continue the current moves, grouped by the next move
  function ecoNext(sans) {
    const n = sans.length, pre = sans.join(' '), by = {};
    ECO.L.forEach((l, i) => {
      if (n && !l[3].startsWith(pre + ' ')) return;
      const t = l[3].split(' '); if (t.length <= n) return;
      const k = t[n]; const x = by[k] || (by[k] = { san: k, n: 0, best: i });
      x.n++; if (t.length < ECO.L[x.best][3].split(' ').length) x.best = i;
    });
    return Object.values(by).map(x => Object.assign(x, { e: ecoInfo(x.best) })).sort((a, b) => b.n - a.n);
  }
  function openOpening() {
    const sans = sansTo(shownPly()), op = Book.identify(sans);
    if (!sans.length) { openGuide(); return; }
    const eo0 = ecoIdentify(sans);
    openSheet({ title: op ? op.n : eo0 ? eo0.he : 'פתיחות', render: body => {
      let h = '';
      if (op) {
        const youW = G.you === 0;
        h += `<p class="muted small"><span dir="ltr">${esc(op.en)}</span> · ${bt(sanNumbered(op.m))}</p><p>${bt(op.i)}</p>`;
        h += `<h3>התוכנית של הלבן${youW ? ' (אתה)' : ''}</h3><p>${bt(op.w)}</p><h3>התוכנית של השחור${!youW ? ' (אתה)' : ''}</h3><p>${bt(op.b)}</p>`;
        if (op.t) h += `<h3>מלכודת / טיפ</h3><p style="color:var(--warn)">⚠ ${bt(op.t)}</p>`;
        h += `<div class="chips"><button class="chip" data-l="${op.f}">📖 כל הווריאנטים: ${esc(LS[op.f].t)}</button></div>`;
        if (!Book.inBook(sans)) h += `<p class="muted small" style="margin-top:10px">המשחק יצא מהתיאוריה המוכרת — מכאן זה עניין של עקרונות ותוכניות.</p>`;
      } else if (!eo0) h += `<p>עדיין אין פתיחה עם שם. למטה המהלכים הראשונים הנפוצים ולאן הם מובילים.</p>`;
      const eo = ecoIdentify(sans);
      if (eo) h += `<div class="alert book">📜 השם הרשמי של העמדה: <b>${ecoLabel(eo)}</b> <span class="muted small" dir="ltr">${eo.eco}</span>${eo.fam ? learnChip(eo.fam) : ` <button class="learn" data-fi="${eo.fi}">${esc(ECO.F[eo.fi][1])}</button>`}</div>`;
      const cont = Book.inBook(sans) ? Book.continuations(sans) : [];
      if (cont.length) h += `<h3>התיאוריה מכאן</h3>` + cont.slice(0, 8).map(c => `<p><b>${sanH(c.san)}</b> ← <b>${bt(c.best.n)}</b><br><span class="small">${bt(c.best.i)}</span></p>`).join('');
      else {
        const nx = ecoNext(sans);
        if (nx.length) h += `<h3>המהלכים המוכרים מכאן</h3>` + nx.slice(0, 8).map(x => `<p><b>${sanH(x.san)}</b> ← ${ecoLabel(x.e)} <span class="muted small">(${plural(x.n, 'קו אחד', 'קווים')})</span></p>`).join('');
      }
      h += `<div class="btnrow" style="margin-top:14px"><button class="btn pri" data-act="guide">📚 מדריך כל הפתיחות וההגנות</button></div>`;
      h += `<h3>עקרונות</h3><div class="chips">${['development', 'center', 'castling', 'early-queen', 'opening-traps', 'opening-repertoire'].map(k => `<button class="chip" data-l="${k}">${esc(LS[k].t)}</button>`).join('')}</div>`;
      body.innerHTML = h;
      body.querySelectorAll('[data-l]').forEach(b => b.onclick = () => openLesson(b.dataset.l));
      body.querySelector('[data-act="guide"]').onclick = openGuide;
      body.querySelectorAll('[data-fi]').forEach(b => b.onclick = () => openEcoFamily(+b.dataset.fi));
    } });
  }

  const openDet = {};
  function opRow(o) {
    const sc = o.score, col = sc >= 60 ? 'var(--acc)' : sc <= 35 ? 'var(--bad)' : 'var(--text)';
    return `<button class="oprow" ${o.f ? `data-l="${o.f}"` : ''}><span class="on">${bt(o.name)}</span><span class="small muted">${plural(o.n, 'משחק אחד', 'משחקים')}${o.acc != null ? ` · דיוק בפתיחה ${o.acc}%` : ''}${o.left ? ` · יצאת מהתיאוריה במהלך ${o.left}` : ''}</span><b style="color:${col}">${sc}%<small class="muted" style="display:block;font-size:10.5px;font-weight:400">מהנקודות</small></b></button>`;
  }
  function bar(v) { return `<span class="bar"><i style="width:${clamp(v || 0, 0, 100)}%"></i></span>`; }

  // Everything the teacher learned about you, folded inside the game (no separate screen).
  function profileDetails(key) {
    const P = profile(); if (!P.n) return '';
    return `<details class="prof" data-k="${key}" ${openDet[key] ? 'open' : ''}><summary>📊 התמונה המלאה שלך (${plural(P.n, 'משחק אחד', 'משחקים')})</summary>${profileHtml(P)}</details>`;
  }
  function profileHtml(P) {
    const gs = S.games;
    const w = gs.filter(g => g.r === 'win').length, d = gs.filter(g => g.r === 'draw').length, l = gs.filter(g => g.r === 'loss').length;
    let h = `<p class="small muted">${w} ניצחונות · ${d} תיקו · ${l} הפסדים</p>`;
    if (P.work.length) h += `<div class="sub">🎯 על מה לעבוד</div>` + P.work.map((x, k) => `<div class="work"><div><b>${k + 1}. ${esc(x.title)}</b></div><div class="small muted">${esc(x.why)}</div><div class="small">${esc(x.todo)}</div><div class="chips">${x.ls.filter(c => LS[c]).map(c => `<button class="chip" data-l="${c}">${esc(LS[c].t)}</button>`).join('')}</div></div>`).join('');
    if (P.strengths.length) h += `<div class="sub">💪 מה בא לך בטבעיות</div><ul class="pts">${P.strengths.map(x => `<li class="good">${x.t}${learnChip(x.c)}</li>`).join('')}</ul>`;
    if (P.weaknesses.length) h += `<div class="sub">🔧 מה עוד לא יושב</div><ul class="pts">${P.weaknesses.map(x => `<li class="warn">${x.t}${learnChip(x.c)}</li>`).join('')}</ul>`;
    h += `<div class="sub">⏱ שלבי המשחק — מה אתה עושה בדרך כלל</div>` + ['open', 'mid', 'end'].map(k => { const x = P.phases[k]; return `<div class="phrow"><span>${Profile.PHASE_NAME[k]}</span>${x.n ? `${bar(x.acc)}<span class="small">דיוק ${x.acc}% · ${x.err10} טעויות ל-10 מהלכים</span>` : '<span class="small muted">עוד אין מספיק מהלכים</span>'}</div>${phaseHabits(x)}`; }).join('');
    const thrT = P.thr[0] + P.thr[1], tacT = P.tac[0] + P.tac[1];
    h += `<div class="sub">👁 מה אתה מזהה לבד</div>`;
    h += `<div class="phrow"><span>איומים של המחשב</span>${thrT ? `${bar(100 * P.thr[0] / thrT)}<span class="small">זיהית ${P.thr[0]} מתוך ${thrT}</span>` : '<span class="small muted">עוד לא היו</span>'}</div>`;
    h += `<div class="phrow"><span>הזדמנויות טקטיות</span>${tacT ? `${bar(100 * P.tac[0] / tacT)}<span class="small">מצאת ${P.tac[0]} מתוך ${tacT}</span>` : '<span class="small muted">עוד לא היו</span>'}</div>`;
    h += `<p class="small muted">רמזים: ${P.hpm.toFixed(1)} לכל מהלך${P.firstErr ? ` · הטעות הראשונה מגיעה בממוצע במהלך ${P.firstErr}` : ''}</p>`;
    const wk = Object.keys(P.white), bk = Object.keys(P.black);
    h += `<div class="sub">♔ הפתיחות שלך כלבן</div>` + (wk.length ? wk.map(k => `<div class="small muted" style="margin:6px 0 2px">פתחת ב-<bdi>${esc(FIRST_NAMES[k] || '1.' + k)}</bdi></div>` + P.white[k].map(opRow).join('')).join('') : '<p class="small muted">עוד לא שיחקת כלבן.</p>');
    h += `<div class="sub">♚ ההגנות שלך כשחור</div>` + (bk.length ? bk.map(k => `<div class="small muted" style="margin:6px 0 2px">מול <bdi>${esc(FIRST_NAMES[k] || '1.' + k)}</bdi></div>` + P.black[k].map(opRow).join('')).join('') : '<p class="small muted">עוד לא שיחקת כשחור.</p>');
    const c0 = P.color[0], c1 = P.color[1];
    h += `<p class="small">לבן: ${c0.n ? Math.round(100 * c0.s / c0.n) + '% מהנקודות ב-' + plural(c0.n, 'משחק אחד', 'משחקים') : '—'} · שחור: ${c1.n ? Math.round(100 * c1.s / c1.n) + '% מהנקודות ב-' + plural(c1.n, 'משחק אחד', 'משחקים') : '—'}</p>`;
    return h;
  }

  // What this game taught the teacher about you
  function learnedHtml() {
    const g = S.games[S.games.length - 1];
    if (!g || !g.x || g.id !== G.id) return '';
    const x = g.x, P = profile(), out = [];
    const phAcc = k => (x.ph[k][0] ? Math.round(x.ph[k][1] / x.ph[k][0]) : null);
    const parts = ['open', 'mid', 'end'].filter(k => x.ph[k][0]).map(k => `${Profile.PHASE_NAME[k]} ${phAcc(k)}%`);
    if (parts.length) out.push(`דיוק לפי שלבים: ${parts.join(' · ')}.`);
    if (x.thr[0] + x.thr[1]) out.push(`איומים של המחשב: זיהית ${x.thr[0]} מתוך ${x.thr[0] + x.thr[1]}.`);
    if (x.tac[0] + x.tac[1]) out.push(`הזדמנויות טקטיות: מצאת ${x.tac[0]} מתוך ${x.tac[0] + x.tac[1]}.`);
    if (x.op) out.push(`הפתיחה במשחק: <b>${bt(x.op)}</b>${x.bookLeft ? `, ויצאת מהתיאוריה במהלך ${x.bookLeft}` : ''}.`);
    if (x.firstErr) out.push(`הטעות הראשונה: מהלך ${x.firstErr}.`);
    const w = P.work[0];
    return `<div class="sub">👨‍🏫 מה למדתי עליך מהמשחק</div><ul class="pts">${out.map(t => `<li>${t}</li>`).join('')}${w ? `<li class="warn">הדבר הכי חשוב לעבוד עליו עכשיו: <b>${esc(w.title)}</b> — ${esc(w.why)}</li>` : ''}</ul>`;
  }
  function tierLesson() { const r = S.rating; return r < 1200 ? 'improve-1000' : r < 1400 ? 'improve-1200' : r < 1600 ? 'improve-1400' : 'improve-1600'; }

  // The end of the game, right in the coach panel.
  const tagT = c => (LS[c] ? LS[c].t : c);
  function phaseHabits(x) {
    if (!x || !x.n) return '';
    const g = (x.good || []).map(o => `<button class="chip ok" data-l="${o.c}">💪 ${esc(tagT(o.c))}</button>`), b = (x.bad || []).map(o => `<button class="chip bad" data-l="${o.c}">🔧 ${esc(tagT(o.c))}</button>`);
    return g.length || b.length ? `<div class="chips phhab">${g.concat(b).join('')}</div>` : '';
  }
  // The game told in three acts: opening, middlegame, endgame — what happened in each and what to take from it.
  const PH_IDEA = { open: 'לפתח כלים, לתפוס את המרכז ולהצריח', mid: 'למצוא תוכנית, לחפש טקטיקות ולא להשאיר כלים תלויים', end: 'להפעיל את המלך ולקדם רגלים חופשיים' };
  function phaseStory() {
    const parts = { open: [], mid: [], end: [] };
    G.moves.forEach((m, i) => { if (m.note && m.note.phase && parts[m.note.phase]) parts[m.note.phase].push(i); else if (m.by === 'bot' && i) { const pr = G.moves[i - 1].note; if (pr && pr.phase) parts[pr.phase].push(i); } });
    let h = `<div class="sub">📚 המשחק בשלושה חלקים</div><div class="story3">`;
    for (const k of ['open', 'mid', 'end']) {
      const idx = parts[k];
      if (!idx.length) { h += `<div class="act none"><b>${Profile.PHASE_NAME[k]}</b><span class="small muted">${k === 'end' ? 'לא הגענו לשלב הסיום — השלב שבו נשארים מעט כלים והמלך יוצא להילחם.' : 'המשחק נגמר לפני השלב הזה.'}</span></div>`; continue; }
      const mine = idx.filter(i => G.moves[i].by === 'you' && G.moves[i].note).map(i => [i, G.moves[i].note]);
      const acc = mine.length ? Math.round(mine.reduce((a, [, n]) => a + (n.acc || 0), 0) / mine.length) : null;
      const bad = mine.filter(([, n]) => ['mistake', 'blunder'].includes(n.cls)), great = mine.filter(([, n]) => ['best', 'excellent'].includes(n.cls)).length;
      const tags = {};
      bad.forEach(([, n]) => (n.why || []).concat(n.pts.filter(p => p.k === 'bad')).forEach(p => { if (p.c && LS[p.c]) tags[p.c] = (tags[p.c] || 0) + 1; }));
      const tt = Object.keys(tags).sort((a, b) => tags[b] - tags[a]).slice(0, 2);
      const a = idx[0], z = idx[idx.length - 1];
      const verdict = acc == null ? '' : bad.length === 0 && acc >= 80 ? '✅ שלב טוב' : bad.length >= 2 || acc < 60 ? '⚠️ כאן הלך לאיבוד' : '🙂 בסדר';
      h += `<div class="act"><div class="acth"><b>${Profile.PHASE_NAME[k]}</b><span class="small muted">מהלכים <bdi dir="ltr">${moveNo(a).replace(/[.…]$/, '')}–${moveNo(z).replace(/[.…]$/, '')}</bdi></span><span class="spacer"></span><span class="small">${verdict}</span></div>`;
      h += `<div class="small">${acc != null ? `דיוק <b>${acc}%</b> · ` : ''}${great ? `★ ${great} מהלכים מצוינים · ` : ''}${bad.length ? `<b style="color:var(--bad)">${bad.length} טעויות</b>` : 'בלי טעויות'}</div>`;
      h += `<div class="small muted">המטרה בשלב הזה: ${PH_IDEA[k]}.</div>`;
      if (bad.length) h += `<div class="chips">${bad.slice(0, 3).map(([i]) => `<button class="chip bad" data-nav="${i}">${sanH(moveNo(i) + G.moves[i].san)}</button>`).join('')}${tt.map(c => `<button class="chip" data-l="${c}">📘 ${esc(tagT(c))}</button>`).join('')}</div>`;
      h += `</div>`;
    }
    return h + `</div>`;
  }

  function endCard() {
    const r = G.result;
    const youMoves = G.moves.filter(m => m.by === 'you' && m.note);
    const count = k => youMoves.filter(m => m.note.cls === k).length;
    const worst = youMoves.filter(m => ['blunder', 'mistake'].includes(m.note.cls));
    const tagCount = {};
    worst.forEach(m => (m.note.why || []).concat(m.note.pts.filter(p => p.k === 'bad'), (m.note.aware || []).filter(p => p.k !== 'good')).forEach(p => { if (p.c && LS[p.c]) tagCount[p.c] = (tagCount[p.c] || 0) + 1; }));
    const study = Object.entries(tagCount).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]);
    if (!study.length) study.push(tierLesson());
    const op = Book.identify(sansTo(G.moves.length));
    const lvlUp = Math.floor(r.now / 100) > Math.floor(r.old / 100);
    const found = youMoves.filter(m => (m.note.aware || []).some(p => p.k === 'good')).length;
    const title = r.result === 'win' ? '🏆 ניצחת!' : r.result === 'draw' ? '½ תיקו' : 'המשחק נגמר';
    let h = `<div class="card end"><div class="ch"><span class="who">${title}</span><span class="san">${esc(r.reason)}</span><span class="spacer"></span><span class="badge" dir="ltr" style="color:${r.delta >= 0 ? 'var(--acc)' : 'var(--bad)'}">${r.delta >= 0 ? '+' : ''}${r.delta}</span></div>`;
    h += `<p style="margin:2px 0 4px">הדירוג שלך: <bdi dir="ltr">${r.old} → <b>${r.now}</b></bdi>. ${lvlUp ? `<b style="color:var(--acc)">⬆ עלית רמה!</b> ` : ''}במשחק הבא המחשב ישחק ב-${botRating()}.</p>`;
    if (G.takebacks) h += `<p class="muted small" style="margin:0">השתמשת ב-${plural(G.takebacks, 'ביטול מהלך אחד', 'ביטולי מהלך')}, ולכן שינוי הדירוג חולק בחצי.</p>`;
    h += `<div class="btnrow" style="margin:8px 0 2px"><button class="btn pri" data-act="new">משחק חדש — הפעם ב${colorName(G.you ^ 1)}</button><button class="btn" data-act="review">🎬 סקירת המשחק</button><button class="btn" data-act="report">👨‍🏫 דוח המורה</button></div>`;
    const nd = gameDrills().length;
    if (nd) h += `<div class="alert teach" style="margin-top:8px">🎯 יש ${plural(nd, 'רגע אחד', 'רגעים')} שבהם היה מהלך טוב יותר. מצא אותם לבד — ככה משתפרים הכי מהר.<div class="btnrow"><button class="btn pri" data-act="drill-game">🎯 תרגל את הרגעים הקשים (${nd})</button></div></div>`;
    h += puzInvite();
    h += phaseStory();
    h += `<details class="more" data-k="endmore" ${openDet.endmore ? 'open' : ''}><summary>📊 הסיכום המלא: יעדים, מספרים ומה ללמוד</summary>`;
    h += goalsHtml(true);
    h += `<div class="sub">המהלכים שלך</div><p class="small" style="margin:0">${r.acc != null ? `דיוק <b>${r.acc}%</b> · ` : ''}★ ${count('best')} הכי טובים · 📖 ${count('book')} תיאוריה · ✓ ${count('excellent') + count('good')} טובים · <bdi>?!</bdi> ${count('inaccuracy')} · <bdi>?</bdi> ${count('mistake')} · <bdi>??</bdi> ${count('blunder')}<br>💡 רמזים: <b>${r.hints || 0}</b>${found ? ` · 🎯 סכנות/טקטיקות שזיהית לבד: <b>${found}</b>` : ''}</p>`;
    h += learnedHtml();
    if (op) h += `<p class="small">פתיחה: <b>${bt(op.n)}</b>${learnChip(op.f)}</p>`;
    h += `<div class="sub">מה ללמוד עכשיו</div><div class="chips">${study.map(k => `<button class="chip" data-l="${k}">${esc(LS[k].t)}</button>`).join('')}</div>`;
    h += profileDetails('pe');
    return h + `</details></div>`;
  }

  let toastT = 0;
  function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 1800); }

  // ================= layout =================
  function layout() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const app = $('app'), cs = getComputedStyle(app);
    const padT = parseFloat(cs.paddingTop) || 0, padB = parseFloat(cs.paddingBottom) || 0;
    const ev = $('evalbar'), evOn = ev && getComputedStyle(ev).display !== 'none';
    const ob = Math.max($('openingBar').getBoundingClientRect().bottom, document.querySelector('header.top').getBoundingClientRect().bottom, evOn ? ev.getBoundingClientRect().bottom : 0) + window.scrollY;
    const avail = vh - padB - (ob > 40 ? ob : padT + 82); // below the header + eval bar
    // what sits under the board (eval bar, move strip, ◀ ▶ בטל) must stay on screen without scrolling
    let below = 4; // the visible things under the board, by their own size (the sticky controls can't be trusted by position)
    for (let e = $('board').nextElementSibling; e; e = e.nextElementSibling) {
      const cs2 = getComputedStyle(e); if (cs2.display === 'none') continue;
      below += e.offsetHeight + (parseFloat(cs2.marginTop) || 0) + (parseFloat(cs2.marginBottom) || 0);
    }
    if (below < 40) below = 112;
    let bs;
    if (vw >= 820 && vw / vh >= 1.25) bs = Math.min(avail - below - 130, vw * 0.55); // room for the coach bubble too
    else bs = Math.min(vw, avail - below - 112); // like chess.com: the board goes edge to edge; the coach bubble gets what is left
    bs = bs >= vw ? vw : Math.max(240, Math.floor(bs / 8) * 8);
    document.documentElement.style.setProperty('--bs', bs + 'px');
    const tb = Math.max(108, avail - bs - below - 6);
    document.documentElement.style.setProperty('--tb', tb + 'px');
  }
  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', () => setTimeout(layout, 200));

  // ================= header buttons =================
  // New game at any moment: pick a colour; an unfinished game is simply left (no rating change)
  function openNewGame() {
    const live = G && !G.result && G.moves.some(m => m.by === 'you');
    openSheet({ title: 'משחק חדש', render: body => {
      body.innerHTML = `<p style="margin:4px 0 12px">באיזה צבע אתה רוצה לשחק?</p><div class="newpick"><button data-c="w"><span>♔</span>לבן<small>אתה מתחיל</small></button><button data-c="b"><span>♚</span>שחור<small>המחשב מתחיל</small></button><button data-c="r"><span>🎲</span>אקראי</button></div>` +
        `<p class="muted small" style="margin-top:12px">המחשב ישחק ברמה ${botRating()}.${live ? ' המשחק הנוכחי לא נגמר — הוא פשוט יינטש, בלי שינוי בדירוג.' : ''}</p>`;
      body.insertAdjacentHTML('beforeend', `<button class="egrow" data-act="egmenu" style="margin-top:10px"><span class="egi">🏁</span><span class="egt"><b>או: תרגול סיומים</b><small>מט עם מלכה, עם צריח, אופוזיציה, לוסנה ופילידור — לפי הרמה שלך</small></span></button>`);
      body.querySelector('[data-act="egmenu"]').onclick = () => openEgMenu();
      body.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { closeSheet(); if (drill) { drill = null; document.body.classList.remove('drilling'); } newGame(b.dataset.c); window.scrollTo(0, 0); });
    } });
  }
  $('newBtn').onclick = openNewGame;
  $('ratingBtn').onclick = openStats; $('ratingBtn').setAttribute('role', 'button'); $('ratingBtn').setAttribute('tabindex', '0'); $('ratingBtn').setAttribute('aria-label', 'ההתקדמות שלך'); $('ratingBtn').onkeydown = e => { if (e.key === 'Enter') openStats(); };
  $('openingBar').onclick = () => { if (G && G.eg) openEgMenu(); else if (G && G.moves.length) openSheetKey('open'); else openGuide(); };
  const toB = $('toBoard');
  toB.onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' });
  window.addEventListener('scroll', () => { toB.classList.toggle('hidden', $('board').getBoundingClientRect().bottom > 60); }, { passive: true });
  $('undoBtn').onclick = () => {
    if (!G || !G.moves.some(m => m.by === 'you')) { toast('אין מה לבטל'); return; }
    undo();
  };
  $('navFirst').onclick = () => navTo(-1);
  $('optBtn').onclick = openOptions;
  // the ☰ options sheet, like chess.com: one list of everything that is not on the board
  function openOptions() {
    openSheet({ title: 'אפשרויות', render: body => {
      const n = dueDrills(9).length, live = G && !G.result && !G.eg && G.moves.some(m => m.by === 'you');
      const row = (attr, ic, t, sub, cls) => `<button class="optrow${cls ? ' ' + cls : ''}" ${attr}><span class="oi">${ic}</span><span class="ot"><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</span><span class="oc">‹</span></button>`;
      body.innerHTML = `<div class="optlist">` +
        row('data-opt="new"', '＋', 'משחק חדש', 'בחר צבע — או תרגול סיומים', 'pri') +
        (n ? row('data-act="drill-warm"', '🔁', `חזרה על טעויות <span class="pln">${n}</span>`, 'הטעויות שלך ממשחקים קודמים') : '') +
        row('data-act="plansheet"', '🗓', 'האימון של היום', 'קצת מכל דבר, כל יום') +
        row('data-act="puz"', '🧩', 'פאזלים', 'טקטיקה יומית לפי הרמה שלך') +
        row('data-act="egmenu"', '🏁', 'סיומים', 'מט עם מלכה, צריח, אופוזיציה ועוד') +
        row('data-sheet="open"', '📖', 'הפתיחה במשחק', 'מה המטרה של הפתיחה הזאת') +
        row('data-act="guide"', '🗂', 'כל הפתיחות', 'הפתיחות שלך ומדריך הפתיחות') +
        row('data-sheet="strat"', '🧭', 'אסטרטגיה', 'מה קורה עכשיו על הלוח') +
        row('data-act="stats"', '📈', 'ההתקדמות שלך', 'דירוג, דיוק ומגמות') +
        row('data-opt="first"', '⏮', 'לתחילת המשחק', '') +
        (live ? row('data-act="resign"', '🏳', 'להיכנע', 'המשחק ייגמר בהפסד') : '') +
        row('data-act="bugs"', '🛠', 'דווח על בעיה', '') +
        `</div><p class="muted small" style="text-align:center;opacity:.6;margin:10px 0 0">גרסה 27</p>`;
      bindCoach(body, true);
      body.querySelectorAll('[data-opt]').forEach(b => b.onclick = () => { if (b.dataset.opt === 'new') return openNewGame(); closeSheet(); navTo(-1); });
    } });
  }
  $('navPrev').onclick = () => navStep(-1);
  $('navNext').onclick = () => navStep(1);
  $('navLast').onclick = () => navTo(null);
  document.addEventListener('keydown', e => {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName) || !$('sheet').classList.contains('hidden')) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); navStep(-1); } else if (e.key === 'ArrowRight') { e.preventDefault(); navStep(1); }
    else if (e.key === 'Home') navTo(-1); else if (e.key === 'End') navTo(null);
  });
  $('redoBtn').onclick = () => {
    if (!G || !G.redo || !G.redo.length) { toast('אין מהלך להחזיר'); return; }
    redo();
  };

  // ================= start =================
  buildBoard(); layout(); resetWorker(); requestAnimationFrame(layout);
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { }
  if (G && !G.goals && !G.moves.some(m => m.by === 'you')) G.goals = pickGoals();
  if (!G || !G.moves) newGame('w');
  else {
    if (G.botRating == null) G.botRating = botRating();
    // drop a move whose coaching never finished (app was closed mid-analysis)
    const lastM = G.moves[G.moves.length - 1];
    if (lastM && lastM.by === 'you' && !lastM.note && !G.result) G.moves.pop();
    renderAll(); warmMaia(); next();
  }
  if (!S.calibrated && S.games.length) { S.calibrated = true; save(); }
  // expose for debugging/tests
  window.__coach = { get S() { return S; }, profile: () => profile(), get G() { return G; }, get turn() { return turn; }, get viewPly() { return viewPly; }, get drill() { return drill; }, newGame, undo, redo, openGuide, openLesson, posAt,
    startEg, askFen, EG, loadFen(fen, you) { G = S.game = { id: Date.now(), you, start: fen, moves: [], result: null, takebacks: 0, botRating: botRating(), flipped: false, evalW: 0 }; epoch++; resetWorker(); turn = null; clearView(); renderAll(); next(); } };
})();
