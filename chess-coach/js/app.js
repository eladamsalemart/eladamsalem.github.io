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

  // Archive of finished games (full moves + notes), kept apart so routine saves stay small.
  const ARCH_KEY = 'chessCoach.archive';
  function loadArchive() { try { return JSON.parse(localStorage.getItem(ARCH_KEY)) || []; } catch (e) { return []; } }
  function saveArchive(a) {
    while (a.length) { try { localStorage.setItem(ARCH_KEY, JSON.stringify(a)); return; } catch (e) { a.shift(); } }
    try { localStorage.removeItem(ARCH_KEY); } catch (e) { }
  }
  function archiveGame(g) { const a = loadArchive().filter(x => x.id !== g.id); a.push({ id: g.id, g: JSON.parse(JSON.stringify(g)) }); while (a.length > 40) a.shift(); saveArchive(a); }
  function unarchive(id) { saveArchive(loadArchive().filter(x => x.id !== id)); }
  let PROF = null; // cached profile
  const profile = () => (PROF || (PROF = Profile.build(S.games, LS)));

  // viewPly: reviewing an old move; preView: showing the position before move i (to compare alternatives)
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
      depth: R < 800 ? 2 : R < 1300 ? 3 : R < 1700 ? 4 : R < 2100 ? 5 : 6,
      time: R < 1300 ? 900 : 1600,
      window: clamp((2000 - R) * 0.12, 0, 160),
      temp: clamp((2000 - R) * 0.06, 5, 80),
      blunder: clamp((1600 - R) / 6000, 0, 0.12),
      book: R < 900 ? 0.8 : 0.95
    };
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
    if (Math.random() < P.blunder) {
      const pool = lines.filter(l => best - l.score > 110 && best - l.score < 420 && l.score > -E.MATE + 300);
      if (pool.length) { pool.sort((a, b) => b.score - a.score); return pool[Math.floor(Math.random() * Math.min(3, pool.length))].uci; }
    }
    const cand = lines.filter(l => best - l.score <= P.window);
    const w = cand.map(l => Math.exp(-(best - l.score) / P.temp)), tot = w.reduce((a, x) => a + x, 0);
    let r = Math.random() * tot;
    for (let i = 0; i < cand.length; i++) { r -= w[i]; if (r <= 0) return cand[i].uci; }
    return cand[0].uci;
  }

  // ================= game flow =================
  function newGame(color) {
    if (color === 'r') color = Math.random() < 0.5 ? 'w' : 'b';
    G = S.game = { id: Date.now(), you: color === 'b' ? 1 : 0, start: E.START_FEN, moves: [], result: null, takebacks: 0, botRating: botRating(), flipped: false, evalW: 20 };
    epoch++; resetWorker(); clearView(); turn = null; busy = false; botThinking = false;
    save(); closeSheet(); renderAll(); next();
  }
  function clearView() { viewPly = null; preView = null; sel = -1; arrows = []; arrowKey = null; }
  function next() {
    if (!G || G.result || G.readOnly) { renderAll(); return; }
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
      if (!myTurn.moved) { renderCoach(); renderBoard(); }
    }).catch(e => { if (e !== 'reset') console.warn(e); });
  }

  async function userMove(m) {
    const ep = epoch, pos = posAt(), ply = G.moves.length;
    const san = pos.san(m), uci = pos.uci(m);
    const tp = (turn && turn.ply === ply) ? turn : null;
    if (tp) tp.moved = true;
    G.moves.push({ uci, san, by: 'you', note: null });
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
      await botTurn();
    } catch (e) { if (e !== 'reset') { console.warn(e); busy = false; } }
  }

  async function botTurn() {
    const ep = epoch, pos = posAt(), ply = G.moves.length;
    busy = true; botThinking = true; renderCoach();
    const t0 = Date.now();
    try {
      let uci = bookMove(); const fromBook = !!uci;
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
      const note = buildBotNote(pos, m, ply, fromBook);
      G.moves.push({ uci, san, by: 'it', note });
      botThinking = false; busy = false;
      if (preView != null || viewPly != null) clearView();
      playSound(pos, m);
      save();
      if (posAt().status() === 'playing') { startUserTurn(); renderAll(true); } // turn first, so the bot card opens hidden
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
    S.games.push({ id: G.id, d: Date.now(), r: result, reason, you: G.you, bot: Rb, delta, rating: S.rating, acc, n: G.moves.length, op: op ? op.n : null, tb: G.takebacks, hints, x });
    PROF = null;
    archiveGame(G);
    epoch++; busy = false; botThinking = false; turn = null;
    save(); renderAll();
    setTimeout(() => showGameOver(), 700);
  }

  function undo() {
    if (!G || !G.moves.length || G.readOnly) return;
    epoch++; resetWorker();
    while (G.moves.length) { const m = G.moves.pop(); if (m.by === 'you') break; }
    if (G.result) { G.result = null; S.games.pop(); unarchive(G.id); PROF = null; }
    G.takebacks++;
    busy = false; botThinking = false; turn = null; clearView();
    save(); renderAll(); toast('המהלך בוטל');
    next();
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
      flags.tactic = found ? 'found' : 'missed'; flags.motif = t.motif;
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
      evalW: scoreWhite(mvCp, us), evalYou: mvCp,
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
    for (let i = 0; i < 64; i++) { const d = document.createElement('div'); d.className = 'sq'; d.style.left = (i % 8) * 12.5 + '%'; d.style.top = Math.floor(i / 8) * 12.5 + '%'; boardEl.appendChild(d); sqEls.push(d); }
    piecesLayer = document.createElement('div'); piecesLayer.style.cssText = 'position:absolute;inset:0'; boardEl.appendChild(piecesLayer);
    svgLayer = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svgLayer.setAttribute('class', 'arrows'); svgLayer.setAttribute('viewBox', '0 0 8 8'); boardEl.appendChild(svgLayer);
  }
  const isFlipped = () => (G ? (G.you === 1) !== !!G.flipped : false);
  function disp(sq) { const f = sq & 7, r = sq >> 4; const fl = isFlipped(); return { c: fl ? 7 - f : f, r: fl ? r : 7 - r }; }
  function sqAt(c, r) { const fl = isFlipped(); const f = fl ? 7 - c : c, rk = fl ? r : 7 - r; return rk * 16 + f; }
  const pieceKey = p => ((p >> 3) ? 'b' : 'w') + ' pnbrqk'[p & 7];

  function shownPly() {
    if (preView != null) return preView;
    if (viewPly == null) return G.moves.length;
    return viewPly + 1;
  }
  function canMove() { return G && !G.result && !G.readOnly && viewPly == null && preView == null && !busy && posAt().side === G.you; }

  function renderBoard(animate) {
    const n = shownPly(), p = posAt(n);
    const last = n > 0 ? G.moves[n - 1].uci : null;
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
      let lab = '';
      if (S.settings.coords) {
        if (r === 7) lab += `<span class="coord f">${'abcdefgh'[sq & 7]}</span>`;
        if (c === 0) lab += `<span class="coord r">${(sq >> 4) + 1}</span>`;
      }
      if (el._lab !== lab) { el.innerHTML = lab; el._lab = lab; }
    }
    piecesLayer.innerHTML = '';
    for (const sq of p.pieces()) {
      const d = disp(sq), el = document.createElement('div');
      el.className = 'pc'; el.dataset.sq = sq;
      el.style.left = d.c * 12.5 + '%'; el.style.top = d.r * 12.5 + '%';
      el.style.backgroundImage = `url("${PIECE_IMG[pieceKey(p.b[sq])]}")`;
      if (animate && sq === lt && lf >= 0) {
        const f = disp(lf);
        el.style.transform = `translate(${(f.c - d.c) * 100}%,${(f.r - d.r) * 100}%)`;
        requestAnimationFrame(() => requestAnimationFrame(() => { el.classList.add('anim'); el.style.transform = ''; }));
      }
      piecesLayer.appendChild(el);
    }
    boardEl.classList.toggle('past', preView != null);
    drawArrows();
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
      return `<polygon points="${arrowPath(x1, y1, x2, y2)}" fill="${ARROW_COL[a.color] || ARROW_COL.green}"/>`;
    }).join('');
  }
  function drawArrows() { if (svgLayer) svgLayer.innerHTML = arrowsSvg(arrows, isFlipped()); }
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
    if (viewPly != null || preView != null) { clearView(); renderAll(); return; }
    if (!canMove()) { if (G && !G.result && busy) toast(botThinking ? 'המחשב חושב…' : 'המאמן בודק…'); return; }
    const sq = sqFromPoint(e.clientX, e.clientY); if (sq < 0) return;
    const p = posAt();
    if (sel >= 0 && sel !== sq && tryMove(p, sel, sq)) return;
    const pc = p.b[sq];
    if (pc && (pc >> 3) === p.side) {
      sel = sq; renderBoard();
      const el = piecesLayer.querySelector(`.pc[data-sq="${sq}"]`);
      if (el) { drag = { sq, x0: e.clientX, y0: e.clientY, el, moved: false }; boardEl.setPointerCapture(e.pointerId); }
    } else { sel = -1; renderBoard(); }
  });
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
    if (sq >= 0 && sq !== d.sq) { const p = posAt(); tryMove(p, d.sq, sq); }
  }
  boardEl.addEventListener('pointerup', endDrag);
  boardEl.addEventListener('pointercancel', () => { if (drag) { drag.el.classList.remove('drag'); drag.el.style.transform = ''; drag = null; } });

  function tryMove(p, from, to) {
    const ms = p.legalMoves().filter(m => E.mFrom(m) === from && E.mTo(m) === to);
    if (!ms.length) return false;
    if (ms.length > 1) { choosePromotion(p, ms); return true; }
    userMove(ms[0]);
    return true;
  }
  function choosePromotion(p, ms) {
    const col = p.side ? 'b' : 'w';
    openSheet({ title: 'הכתרה ל…', render: body => {
      body.innerHTML = `<div class="promo">${[5, 4, 3, 2].map(t => `<button data-t="${t}" style="background-image:url('${PIECE_IMG[col + ' pnbrqk'[t]]}')" aria-label="${C.NAME[t]}"></button>`).join('')}</div><p class="muted small" style="text-align:center">כמעט תמיד בוחרים מלכה.</p>`;
      body.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { const t = +b.dataset.t; closeSheet(); userMove(ms.find(m => E.mPromo(m) === t)); });
    } });
  }

  // ================= sound =================
  let actx = null;
  function ensureAudio() { if (!actx && S.settings.sound) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } } }
  function beep(f, d, v) {
    if (!actx || !S.settings.sound) return;
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = 'triangle'; o.frequency.value = f; g.gain.value = v || 0.06;
    g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + d);
    o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + d);
  }
  function playSound(pos, m) {
    const q = pos.clone(); q.make(m);
    if (q.inCheck()) { beep(740, 0.12, 0.07); setTimeout(() => beep(980, 0.12, 0.06), 90); }
    else if (E.mFlag(m) & E.F_CAP) beep(330, 0.12, 0.09);
    else beep(520, 0.07, 0.06);
  }

  // ================= rendering =================
  function renderAll(animate) { renderHeader(); renderOpening(); renderBoard(animate); renderEval(); renderStrip(); renderCoach(); }
  function renderHeader() {
    $('rYou').textContent = S.rating;
    $('rBot').textContent = 'מחשב ' + (G ? G.botRating : botRating());
  }
  function renderOpening() {
    const n = shownPly(), sans = sansTo(n);
    const op = Book.identify(sans);
    const inb = Book.inBook(sans);
    $('openingName').innerHTML = op ? `📖 ${bt(op.n)}${inb ? '' : ' <span class="muted">· מחוץ לתיאוריה</span>'}` : (n ? '<span class="muted">פתיחה ללא שם</span>' : '📖 עמדת הפתיחה — הקש כדי ללמוד על הפתיחות');
  }
  function renderEval() {
    if (!G) return;
    let ew = G.evalW || 0;
    const at = viewPly != null ? viewPly : preView != null ? preView - 1 : null;
    if (at != null) { const nt = findEvalAt(at); ew = nt != null ? nt : 20; }
    const youW = G.you === 0;
    const pctW = C.winPct(clamp(ew, -2000, 2000));
    $('evalFill').style.width = (youW ? pctW : 100 - pctW) + '%';
    $('evalTxt').textContent = C.fmtEval(youW ? ew : -ew);
  }
  function findEvalAt(i) { for (let j = i; j >= 0; j--) { const n = G.moves[j].note; if (n && n.evalW != null) return n.evalW; } return null; }

  const CLS_COLOR = { book: 'var(--book)', best: 'var(--acc)', excellent: 'var(--acc)', good: '#a9dcb0', inaccuracy: 'var(--warn)', mistake: '#f39a5a', blunder: 'var(--bad)' };
  function renderStrip() {
    const el = $('strip');
    el.innerHTML = G.moves.map((m, i) => {
      const n = m.note, cls = n && n.cls ? C.CLS[n.cls] : null;
      const sym = cls && !['good', 'excellent'].includes(n.cls) ? `<i style="color:${CLS_COLOR[n.cls]}">${cls.sym}</i>` : '';
      return `<button class="mv ${m.by === 'you' ? 'you' : ''} ${viewPly === i ? 'on' : ''}" data-i="${i}"><span class="n">${moveNo(i)}</span>${esc(m.san)}${sym}</button>`;
    }).join('');
    el.querySelectorAll('.mv').forEach(b => b.onclick = () => { const i = +b.dataset.i; const v = (viewPly === i || (viewPly == null && i === G.moves.length - 1 && !G.result)) ? null : i; clearView(); viewPly = v; renderAll(); });
    const on = el.querySelector('.on');
    if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' }); else el.scrollLeft = el.scrollWidth;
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

  function candBtn(key, c, color, k) {
    return `<button class="cand" data-arrow="${key}" data-u="${c.uci}" data-c="${color}"><span class="cs">${k != null ? k + '. ' : ''}${sanH(c.san)}</span><span class="ct">${c.t || ''}</span>${c.cp != null ? fmtYou(c.cp) : ''}</button>`;
  }

  // Card for your move: the main lesson, shown only after you moved.
  function yourCard(i, review) {
    const m = G.moves[i], n = m.note;
    let h = `<div class="card mine ${review ? 'review' : ''}"><div class="ch"><span class="who">המהלך שלך</span><span class="san">${sanH(moveNo(i) + m.san)}</span><span class="spacer"></span>`;
    if (!n) return h + `</div><div class="thinking"><span class="spin"></span>המאמן בודק את המהלך שלך…</div></div>`;
    if (n.cls) { const c = C.CLS[n.cls]; h += `<span class="badge ${c.color}">${c.sym} ${c.label}</span>`; }
    if (n.evalYou != null) h += evalBadge(n.evalYou);
    h += `</div>`;
    const depth = clamp(S.settings.noteDepth || 2, 1, 3);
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
    h += `<div class="levels"><span class="muted small">רמת הסבר:</span>${['תקציר', 'הסבר', 'להעמיק'].map((t, k) => `<button class="lv ${depth === k + 1 ? 'on' : ''}" data-depth="${k + 1}">${t}</button>`).join('')}</div>`;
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
      return h + `<div class="btnrow"><button class="btn" data-act="peek">🤔 מה המחשב עשה? (רמז)</button></div><p class="muted small" style="margin:6px 0 0">נסה קודם לבד: על מה המהלך הזה תוקף? מה הוא מכין?</p></div>`;
    }
    h += ptsHtml(n.pts);
    if (n.threat && (full || G.result)) h += ptsHtml([n.threat]);
    if (n.opening && full) h += openingBlurb(n.opening, true);
    if (n.threatUci && (full || G.result)) h += `<div class="btnrow"><button class="btn" data-arrow="thr${i}" data-u="${n.threatUci}" data-c="red">הראה את האיום</button></div>`;
    return h + `</div>`;
  }

  const HINT_BTN = ['💡 רמז', '💡 רמז נוסף', '👀 הראה מהלכים טובים'];
  function turnCard() {
    if (!turn) return '';
    let h = `<div class="card turn ideas"><div class="ch"><span class="who">תורך</span><span class="san">${G.moves.length ? '' : 'אתה משחק ב' + colorName(G.you)}</span><span class="spacer"></span></div>`;
    if (!G.moves.length && G.you === 0 && G.start === E.START_FEN) h += `<p style="margin:2px 0 6px">ברוך הבא! אתה משחק נגד מחשב בדירוג <b>${G.botRating}</b>. חשוב לבד ושחק — <b>אחרי כל מהלך</b> אסביר מה עשית, מה עוד היה אפשר ומה התוכנית. צריך עזרה? בקש רמז.</p>`;
    const p = posAt();
    if (p.inCheck()) h += `<div class="alert dang">אתה בשח! הזז את המלך, חסום את השח, או הכה את הכלי שנותן שח.${learnChip('check')}</div>`;
    const lv = turn.hint;
    if (lv === 0) {
      const tip = teacherTip(p);
      if (tip) h += `<div class="alert teach">👨‍🏫 ${esc(tip.tip)}${learnChip(tip.ls[0])}</div>`;
      h += `<div class="think"><b>🧠 לפני שאתה משחק:</b><ol><li>על מה המהלך האחרון של המחשב תוקף?</li><li>יש לי שח, הכאה או איום?</li><li>אחרי המהלך שלי — כל הכלים שלי מוגנים?</li></ol>${learnChip('thinking-process')}</div>`;
    }
    if (lv >= 1) {
      if (!turn.ready) h += `<div class="thinking"><span class="spin"></span>המאמן מכין רמז…</div>`;
      else h += hintHtml(turn.ideas, lv);
    }
    if (lv < 3) h += `<div class="btnrow"><button class="btn hint" data-act="hint">${HINT_BTN[lv]}</button></div>`;
    return h + `</div>`;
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

  function renderCoach() {
    const el = $('coach');
    if (!G) { el.innerHTML = ''; return; }
    let h = '';
    if (G.readOnly) h += `<div class="status arch">📜 משחק מ-${new Date(G.id).toLocaleDateString('he-IL')} · ${colorName(G.you)}${G.result ? ' · ' + esc(G.result.reason) : ''}<button class="btn pri" data-act="exitarch">חזרה למשחק הנוכחי</button></div>`;
    if (viewPly != null) {
      h += `<div class="btnrow" style="margin:0 0 8px"><button class="btn ${G.readOnly ? '' : 'pri'}" data-act="live">${G.readOnly ? 'סוף המשחק' : 'חזרה למשחק'}</button><button class="btn" data-act="prev">‹ הקודם</button><button class="btn" data-act="next">הבא ›</button></div>`;
      h += G.moves[viewPly].by === 'you' ? yourCard(viewPly, true) : botCard(viewPly, true);
      el.innerHTML = h; bindCoach(); el.scrollTop = 0; return;
    }
    if (G.result) {
      const r = G.result, txt = r.result === 'win' ? '🏆 ניצחת' : r.result === 'loss' ? 'הפסדת' : '½ תיקו';
      h += `<div class="status">${txt} — ${esc(r.reason)} · דירוג <bdi>${r.delta >= 0 ? '+' : ''}${r.delta}</bdi></div><div class="btnrow" style="margin:-2px 0 10px"><button class="btn pri" data-act="new">משחק חדש</button><button class="btn" data-act="summary">סיכום המשחק</button><button class="btn" data-act="review">עבור על המהלכים</button></div>`;
    }
    const n = G.moves.length;
    const lastYou = [...G.moves.keys()].reverse().find(i => G.moves[i].by === 'you');
    if (lastYou != null && lastYou >= n - 2) h += yourCard(lastYou, false);
    if (n && G.moves[n - 1].by === 'it') h += botCard(n - 1, false);
    if (botThinking) h += `<div class="card"><div class="thinking"><span class="spin"></span>המחשב חושב…</div></div>`;
    if (!G.result && !busy) h += turnCard();
    el.innerHTML = h; bindCoach();
    renderCoachMarks();
  }
  function renderCoachMarks() { $('coach').querySelectorAll('[data-arrow]').forEach(b => b.classList.toggle('on', b.dataset.arrow === arrowKey)); }
  function bindCoach() {
    const el = $('coach');
    el.querySelectorAll('[data-l]').forEach(b => b.onclick = e => { e.stopPropagation(); openLesson(b.dataset.l); });
    el.querySelectorAll('[data-arrow]').forEach(b => b.onclick = () => {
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
    });
    el.querySelectorAll('[data-act]').forEach(b => b.onclick = () => coachAction(b.dataset.act));
    el.querySelectorAll('[data-depth]').forEach(b => b.onclick = () => { S.settings.noteDepth = +b.dataset.depth; save(); renderCoach(); });
  }
  function coachAction(a) {
    if (a === 'hint') { if (turn) { turn.hint = Math.min(3, turn.hint + 1); renderCoach(); } }
    else if (a === 'peek') { if (turn) { turn.botPeek = true; renderCoach(); } }
    else if (a === 'live') { clearView(); renderAll(); }
    else if (a === 'exitarch') exitArchived();
    else if (a === 'prev') { const v = Math.max(0, viewPly - 1); clearView(); viewPly = v; renderAll(); }
    else if (a === 'next') { const v = viewPly + 1 >= G.moves.length ? null : viewPly + 1; clearView(); viewPly = v; renderAll(); }
    else if (a === 'new') openNewGame();
    else if (a === 'summary') showGameOver();
    else if (a === 'review') { const i = G.moves.findIndex(m => m.by === 'you'); clearView(); viewPly = i >= 0 ? i : 0; renderAll(); }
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
      if (ops.length) h += `<h3>קווים במשפחה הזאת</h3>` + ops.map(o => `<p><b>${bt(o.n)}</b> <span class="muted small">${bt(sanNumbered(o.m))}</span><br><span class="small">${bt(o.i)}</span>${o.t ? `<br><span class="small" style="color:var(--warn)">⚠ ${bt(o.t)}</span>` : ''}</p>`).join('');
      if (l.rel && l.rel.length) h += `<h3>להמשיך ללמוד</h3><div class="chips">${l.rel.filter(r => LS[r]).map(r => `<button class="chip ${S.read[r] ? 'done' : ''}" data-l="${r}">${S.read[r] ? '✓ ' : ''}${esc(LS[r].t)}</button>`).join('')}</div>`;
      h += `<p class="muted small" style="margin-top:14px">קטגוריה: ${esc(Lessons.CAT_LABEL[l.c] || l.c)} · <button class="learn" data-act="lib">כל השיעורים</button></p>`;
      body.innerHTML = h;
      body.querySelectorAll('[data-l]').forEach(b => b.onclick = () => openLesson(b.dataset.l));
      body.querySelectorAll('[data-act="lib"]').forEach(b => b.onclick = openLibrary);
    } });
  }
  function sanNumbered(m) { return m.split(' ').map((s, i) => (i % 2 === 0 ? (i / 2 + 1) + '.' : '') + s).join(' '); }

  function openLibrary() {
    openSheet({ title: 'שיעורים', render: body => {
      const all = Object.keys(LS), read = all.filter(k => S.read[k]).length;
      let h = `<p class="muted">קראת ${read} מתוך ${all.length} שיעורים. המיקוד שלך עכשיו: <button class="learn" data-l="${tierLesson()}">${esc(LS[tierLesson()].t)}</button></p>`;
      for (const cat of Lessons.CATS) {
        const ids = all.filter(k => LS[k].c === cat);
        h += `<h3>${esc(Lessons.CAT_LABEL[cat] || cat)}</h3><div class="list">${ids.map(k => `<button data-l="${k}"><span class="ic">${catIcon(cat)}</span><span><b>${esc(LS[k].t)}</b><small>${md(LS[k].s)}</small></span>${S.read[k] ? '<span class="rd">✓</span>' : ''}</button>`).join('')}</div>`;
      }
      body.innerHTML = h;
      body.querySelectorAll('[data-l]').forEach(b => b.onclick = () => openLesson(b.dataset.l));
    } });
  }
  const catIcon = c => ({ Improvement: '📈', Thinking: '🧠', Basics: '♙', Opening: '🚀', Tactics: '⚡', Strategy: '🧭', Endgame: '🏁', Openings: '📖' }[c] || '•');
  function tierLesson() { const r = S.rating; return r < 1200 ? 'improve-1000' : r < 1400 ? 'improve-1200' : r < 1600 ? 'improve-1400' : 'improve-1600'; }

  function openOpening() {
    const sans = sansTo(shownPly()), op = Book.identify(sans);
    openSheet({ title: op ? op.n : 'פתיחות', render: body => {
      let h = '';
      if (op) {
        const youW = G.you === 0;
        h += `<p class="muted small"><span dir="ltr">${esc(op.en)}</span> · ${bt(sanNumbered(op.m))}</p><p>${bt(op.i)}</p>`;
        h += `<h3>התוכנית של הלבן${youW ? ' (אתה)' : ''}</h3><p>${bt(op.w)}</p><h3>התוכנית של השחור${!youW ? ' (אתה)' : ''}</h3><p>${bt(op.b)}</p>`;
        if (op.t) h += `<h3>מלכודת / טיפ</h3><p style="color:var(--warn)">⚠ ${bt(op.t)}</p>`;
        h += `<div class="chips"><button class="chip" data-l="${op.f}">למד עוד: ${esc(LS[op.f].t)}</button></div>`;
        if (!Book.inBook(sans)) h += `<p class="muted small" style="margin-top:10px">המשחק יצא מהתיאוריה המוכרת — מכאן זה עניין של עקרונות ותוכניות.</p>`;
      } else h += `<p>עדיין אין פתיחה עם שם. למטה המהלכים הראשונים הנפוצים ולאן הם מובילים.</p>`;
      const cont = Book.inBook(sans) ? Book.continuations(sans) : [];
      if (cont.length) h += `<h3>התיאוריה מכאן</h3>` + cont.slice(0, 8).map(c => `<p><b>${sanH(c.san)}</b> ← <b>${bt(c.best.n)}</b><br><span class="small">${bt(c.best.i)}</span></p>`).join('');
      h += `<h3>משפחות פתיחות</h3><div class="chips">${Object.keys(LS).filter(k => LS[k].c === 'Openings').map(k => `<button class="chip" data-l="${k}">${bt(LS[k].t)}</button>`).join('')}</div>`;
      h += `<h3>עקרונות</h3><div class="chips">${['development', 'center', 'castling', 'early-queen', 'opening-traps', 'opening-repertoire'].map(k => `<button class="chip" data-l="${k}">${esc(LS[k].t)}</button>`).join('')}</div>`;
      body.innerHTML = h;
      body.querySelectorAll('[data-l]').forEach(b => b.onclick = () => openLesson(b.dataset.l));
    } });
  }

  function openNewGame() {
    openSheet({ title: 'משחק חדש', render: body => {
      body.innerHTML = `<p>המחשב משחק ברמה <b>${botRating()}</b> — מותאם לדירוג שלך (<b>${S.rating}</b>). כשאתה מנצח, שניכם עולים; ההסברים גדלים איתך.</p>
        <h3>לשחק ב</h3><div class="seg"><button data-c="w">♔ לבן</button><button data-c="b">♚ שחור</button><button data-c="r">🎲 אקראי</button></div>
        <p class="muted small">טיפ: לשחק בשני הצבעים מלמד אותך את שני הצדדים של כל פתיחה.</p>`;
      body.querySelectorAll('[data-c]').forEach(b => b.onclick = () => newGame(b.dataset.c));
    } });
  }

  function sparkline(vals) {
    if (vals.length < 2) return '';
    const mn = Math.min(...vals) - 10, mx = Math.max(...vals) + 10, w = 300, h = 70;
    const pts = vals.map((v, i) => `${(i / (vals.length - 1) * w).toFixed(1)},${(h - (v - mn) / (mx - mn) * h).toFixed(1)}`).join(' ');
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="#86cf8f" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>`;
  }
  const FIRST_NAMES = { e4: '1.e4', d4: '1.d4', c4: '1.c4', Nf3: '1.Nf3' };
  function opRow(o) {
    const sc = o.score, col = sc >= 60 ? 'var(--acc)' : sc <= 35 ? 'var(--bad)' : 'var(--text)';
    return `<button class="oprow" ${o.f ? `data-l="${o.f}"` : ''}><span class="on">${bt(o.name)}</span><span class="small muted">${plural(o.n, 'משחק אחד', 'משחקים')}${o.acc != null ? ` · דיוק בפתיחה ${o.acc}%` : ''}${o.left ? ` · יצאת מהתיאוריה במהלך ${o.left}` : ''}</span><b style="color:${col}">${sc}%<small class="muted" style="display:block;font-size:10.5px;font-weight:400">מהנקודות</small></b></button>`;
  }
  function bar(v) { return `<span class="bar"><i style="width:${clamp(v || 0, 0, 100)}%"></i></span>`; }

  function openProfile() {
    openSheet({ title: 'הפרופיל שלי', render: body => {
      const P = profile(), gs = S.games;
      const w = gs.filter(g => g.r === 'win').length, d = gs.filter(g => g.r === 'draw').length, l = gs.filter(g => g.r === 'loss').length;
      const ratings = [gs.length ? gs[0].rating - gs[0].delta : S.rating].concat(gs.map(g => g.rating));
      let h = `<div class="big">${S.rating}</div><p class="muted">הדירוג שלך אצל המורה · המחשב משחק ב-${botRating()} · ${gs.length} משחקים: <b style="color:var(--acc)">${w}</b> ניצחונות, ${d} תיקו, ${l} הפסדים</p><div dir="ltr">${sparkline(ratings)}</div>`;
      if (P.n < 3) h += `<div class="alert hintbox">👨‍🏫 אני לומד אותך מכל משחק שנגמר: אילו פתיחות אתה משחק, באיזה שלב אתה חזק, מה אתה מזהה לבד ומה פחות. ${P.n ? `כרגע יש לי ${plural(P.n, 'משחק אחד', 'משחקים')} — ` : ''}אחרי 3–5 משחקים התמונה תהיה ברורה.</div>`;
      if (P.work.length) {
        h += `<h3>🎯 על מה לעבוד עכשיו</h3>` + P.work.map((x, k) => `<div class="work"><div><b>${k + 1}. ${esc(x.title)}</b></div><div class="small muted">${esc(x.why)}</div><div class="small">${esc(x.todo)}</div><div class="chips">${x.ls.filter(c => LS[c]).map(c => `<button class="chip" data-l="${c}">${esc(LS[c].t)}</button>`).join('')}</div></div>`).join('');
      } else h += `<h3>🎯 על מה לעבוד עכשיו</h3><p>לפי הרמה שלך: <button class="learn" data-l="${tierLesson()}">${esc(LS[tierLesson()].t)}</button></p>`;
      if (P.strengths.length) h += `<h3>💪 מה בא לך בטבעיות</h3><ul class="pts">${P.strengths.map(x => `<li class="good">${x.t}${learnChip(x.c)}</li>`).join('')}</ul>`;
      if (P.weaknesses.length) h += `<h3>🔧 מה עוד לא יושב</h3><ul class="pts">${P.weaknesses.map(x => `<li class="warn">${x.t}${learnChip(x.c)}</li>`).join('')}</ul>`;
      if (P.n) {
        h += `<h3>⏱ שלבי המשחק</h3>` + ['open', 'mid', 'end'].map(k => { const x = P.phases[k]; return `<div class="phrow"><span>${Profile.PHASE_NAME[k]}</span>${x.n ? `${bar(x.acc)}<span class="small">דיוק ${x.acc}% · ${x.err10} טעויות ל-10 מהלכים</span>` : '<span class="small muted">עוד אין מספיק מהלכים</span>'}</div>`; }).join('');
        const thrT = P.thr[0] + P.thr[1], tacT = P.tac[0] + P.tac[1];
        h += `<h3>👁 מה אתה מזהה לבד</h3>`;
        h += `<div class="phrow"><span>איומים של המחשב</span>${thrT ? `${bar(100 * P.thr[0] / thrT)}<span class="small">זיהית ${P.thr[0]} מתוך ${thrT}</span>` : '<span class="small muted">עוד לא היו</span>'}</div>`;
        h += `<div class="phrow"><span>הזדמנויות טקטיות</span>${tacT ? `${bar(100 * P.tac[0] / tacT)}<span class="small">מצאת ${P.tac[0]} מתוך ${tacT}</span>` : '<span class="small muted">עוד לא היו</span>'}</div>`;
        h += `<p class="small muted">רמזים: ${P.hpm.toFixed(1)} לכל מהלך${P.firstErr ? ` · הטעות הראשונה מגיעה בממוצע במהלך ${P.firstErr}` : ''}</p>`;
        const wk = Object.keys(P.white);
        h += `<h3>♔ הפתיחות שלך כלבן</h3>` + (wk.length ? wk.map(k => `<div class="small muted" style="margin:6px 0 2px">פתחת ב-<bdi>${esc(FIRST_NAMES[k] || '1.' + k)}</bdi></div>` + P.white[k].map(opRow).join('')).join('') : '<p class="small muted">עוד לא שיחקת כלבן.</p>');
        const bk = Object.keys(P.black);
        h += `<h3>♚ ההגנות שלך כשחור</h3>` + (bk.length ? bk.map(k => `<div class="small muted" style="margin:6px 0 2px">מול <bdi>${esc(FIRST_NAMES[k] || '1.' + k)}</bdi></div>` + P.black[k].map(opRow).join('')).join('') : '<p class="small muted">עוד לא שיחקת כשחור.</p>');
        const c0 = P.color[0], c1 = P.color[1];
        h += `<p class="small">לבן: ${c0.n ? Math.round(100 * c0.s / c0.n) + '% מהנקודות ב-' + c0.n + ' משחקים' : '—'} · שחור: ${c1.n ? Math.round(100 * c1.s / c1.n) + '% מהנקודות ב-' + c1.n + ' משחקים' : '—'}</p>`;
      }
      const arch = new Set(loadArchive().map(x => x.id));
      if (gs.length) h += `<h3>📜 המשחקים שלי</h3><p class="small muted">הקש על משחק כדי לעבור עליו מהלך אחר מהלך עם ההערות.</p><div class="list">` + gs.slice(-15).reverse().map(g => `<button ${g.id && arch.has(g.id) ? `data-g="${g.id}"` : 'disabled'}><span class="ic">${g.r === 'win' ? '🏆' : g.r === 'draw' ? '½' : '✗'}</span><span><b>${colorName(g.you)} מול ${g.bot}${g.op ? ' · ' + bt(g.op) : ''}</b><small>${new Date(g.d).toLocaleDateString('he-IL')} · ${esc(g.reason)}${g.acc != null ? ' · דיוק ' + g.acc + '%' : ''}${g.hints != null ? ' · ' + g.hints + ' רמזים' : ''} · <bdi>${g.delta >= 0 ? '+' : ''}${g.delta}</bdi></small></span></button>`).join('') + `</div>`;
      body.innerHTML = h;
      body.querySelectorAll('[data-l]').forEach(b => b.onclick = () => openLesson(b.dataset.l));
      body.querySelectorAll('[data-g]').forEach(b => b.onclick = () => openArchived(+b.dataset.g));
    } });
  }

  // ---- reviewing a past game (read-only) ----
  function openArchived(id) {
    const a = loadArchive().find(x => x.id === id); if (!a) return;
    epoch++; resetWorker(); turn = null; busy = false; botThinking = false;
    G = Object.assign(a.g, { readOnly: true });
    clearView();
    const i = G.moves.findIndex(m => m.by === 'you'); viewPly = i >= 0 ? i : null;
    closeSheet(); renderAll();
  }
  function exitArchived() { G = S.game; clearView(); renderAll(); next(); }

  // ---- first launch: start at the player's level ----
  function openCalibrate(fromSettings) {
    openSheet({ title: 'מתחילים ברמה שלך', render: body => {
      const opts = [[600, 'מתחיל'], [800, ''], [1000, ''], [1200, ''], [1400, ''], [1600, ''], [1800, 'מתקדם']];
      body.innerHTML = `<p>מה הדירוג שלך בערך (למשל ב-chess.com, ברפיד)? המחשב יתחיל ברמה הזאת, ומשם יעלה או ירד יחד איתך.</p>
        <div class="seg wrap">${opts.map(([r, t]) => `<button data-r="${r}" class="${S.rating === r ? 'on' : ''}">${r}${t ? `<small>${t}</small>` : ''}</button>`).join('')}</div>
        <p class="muted small">לא בטוח? בחר 1000. ${fromSettings ? 'שינוי כאן מעדכן את הדירוג שלך, וחל מהמשחק הבא.' : 'אפשר לשנות אחר כך בהגדרות.'}</p>`;
      body.querySelectorAll('[data-r]').forEach(b => b.onclick = () => {
        S.rating = +b.dataset.r; S.calibrated = true; save(); renderHeader();
        if (!fromSettings && G && !G.moves.length) { G.botRating = botRating(); save(); }
        closeSheet(); renderAll(); toast(`מתחילים ב-${S.rating}`);
      });
    } });
  }

  function openSettings() {
    openSheet({ title: 'הגדרות', render: body => {
      const sw = (k, label, sub) => `<div class="row"><div>${label}<div class="muted small">${sub}</div></div><button class="switch ${S.settings[k] ? 'on' : ''}" data-k="${k}"></button></div>`;
      const off = S.settings.offset || 0;
      body.innerHTML = sw('autoHints', 'להציג רמזים אוטומטית', 'כבוי (מומלץ) = המאמן שותק עד שתבקש רמז, כדי שתלמד לזהות לבד.') + sw('sound', 'צלילים', 'צלילי מהלך, הכאה ושח.') + sw('coords', 'קואורדינטות', 'a–h ו-1–8 בשולי הלוח.') +
        `<h3>חוזק המחשב</h3><div class="seg"><button data-o="-150" class="${off === -150 ? 'on' : ''}">קל יותר</button><button data-o="0" class="${off === 0 ? 'on' : ''}">מותאם</button><button data-o="150" class="${off === 150 ? 'on' : ''}">קשה יותר</button></div>
        <p class="muted small">חל מהמשחק הבא. המחשב תמיד עולה (או יורד) יחד עם הדירוג שלך.</p>
        <h3>הרמה שלי</h3><div class="btnrow"><button class="btn" data-act="calib">קביעת דירוג התחלתי (${S.rating})</button></div>
        <h3>איפוס</h3><div class="btnrow"><button class="btn" data-act="reset">איפוס דירוג והיסטוריה</button></div>
        <p class="credit" dir="ltr">Piece set "cburnett" by Colin M.L. Burnett (CC BY-SA 3.0 / GPL). Engine, coach and lessons built for this app.</p>`;
      body.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
        const k = b.dataset.k; S.settings[k] = !S.settings[k]; save(); b.classList.toggle('on', S.settings[k]);
        if (k === 'coords') renderBoard();
        if (k === 'autoHints' && turn) { turn.hint = S.settings.autoHints ? 3 : turn.hint; renderCoach(); }
      });
      body.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { S.settings.offset = +b.dataset.o; save(); body.querySelectorAll('[data-o]').forEach(x => x.classList.toggle('on', x === b)); renderHeader(); });
      body.querySelector('[data-act="calib"]').onclick = () => openCalibrate(true);
      body.querySelector('[data-act="reset"]').onclick = () => { if (confirm('לאפס את הדירוג ל-1000 ולמחוק את ההיסטוריה?')) { const st = S.settings; S = defaults(); S.settings = st; S.calibrated = true; save(); saveArchive([]); PROF = null; newGame('w'); } };
    } });
  }

  function openMenu() {
    openSheet({ title: 'תפריט', render: body => {
      const items = [
        ['new', '♟', 'משחק חדש', 'לבן, שחור או אקראי'],
        ['lib', '📚', 'שיעורים', `קראת ${Object.keys(S.read).filter(k => LS[k]).length} מתוך ${Object.keys(LS).length} — טקטיקה, פתיחות, אסטרטגיה, סיומים`],
        ['open', '📖', 'פתיחות', 'הפתיחה שאתה משחק עכשיו, וכל המשפחות'],
        ['prog', '👨‍🏫', 'הפרופיל שלי', `מה המורה למד עליך: פתיחות, חוזקות, על מה לעבוד · דירוג ${S.rating}`],
        ['set', '⚙️', 'הגדרות', 'רמזים, צלילים, חוזק המחשב']
      ];
      if (G && !G.result && G.moves.length) items.push(['resign', '🏳', 'כניעה', 'מסיים את המשחק כהפסד']);
      body.innerHTML = `<div class="list">${items.map(([k, ic, t, s]) => `<button data-m="${k}"><span class="ic">${ic}</span><span><b>${t}</b><small>${esc(s)}</small></span></button>`).join('')}</div>`;
      body.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
        const k = b.dataset.m;
        if (k === 'new') openNewGame(); else if (k === 'lib') openLibrary(); else if (k === 'open') openOpening(); else if (k === 'prog') openProfile(); else if (k === 'set') openSettings();
        else if (k === 'resign') { if (confirm('להיכנע במשחק הזה?')) { closeSheet(); finishGame('loss', 'כניעה'); } }
      });
    } });
  }

  // What this game taught the teacher about you (compared with your average)
  function learnedHtml() {
    const g = S.games[S.games.length - 1];
    if (!g || !g.x || g.id !== G.id) return '';
    const x = g.x, P = profile(), out = [];
    const phAcc = k => (x.ph[k][0] ? Math.round(x.ph[k][1] / x.ph[k][0]) : null);
    const parts = ['open', 'mid', 'end'].filter(k => x.ph[k][0]).map(k => `${Profile.PHASE_NAME[k]} ${phAcc(k)}%`);
    if (parts.length) out.push(`דיוק לפי שלבים: ${parts.join(' · ')}.`);
    if (x.thr[0] + x.thr[1]) out.push(`איומים של המחשב: זיהית ${x.thr[0]} מתוך ${x.thr[0] + x.thr[1]}.`);
    if (x.tac[0] + x.tac[1]) out.push(`הזדמנויות טקטיות: מצאת ${x.tac[0]} מתוך ${x.tac[0] + x.tac[1]}.`);
    if (x.op) out.push(`${x.you === 0 ? 'שיחקת' : 'הגנת עם'} <b>${bt(x.op)}</b>${x.bookLeft ? `, ויצאת מהתיאוריה במהלך ${x.bookLeft}` : ''}.`);
    if (x.firstErr) out.push(`הטעות הראשונה: מהלך ${x.firstErr}.`);
    const w = P.work[0];
    return `<h3>👨‍🏫 מה למדתי עליך מהמשחק</h3><ul class="pts">${out.map(t => `<li>${t}</li>`).join('')}${w ? `<li class="warn">הדבר הכי חשוב לעבוד עליו עכשיו: <b>${esc(w.title)}</b> — ${esc(w.why)}</li>` : ''}</ul><div class="btnrow"><button class="btn" data-a="profile">לפרופיל המלא</button></div>`;
  }

  function showGameOver() {
    if (!G || !G.result) return;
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
    openSheet({ title: r.result === 'win' ? 'ניצחת! 🏆' : r.result === 'draw' ? 'תיקו' : 'המשחק נגמר', render: body => {
      body.innerHTML = `<p>${r.result === 'win' ? 'כל הכבוד' : r.result === 'draw' ? 'תיקו קשה' : 'הפעם המחשב ניצח'} — ${esc(r.reason)}.</p>
        <div class="big" dir="ltr">${r.old} → ${r.now} <span style="font-size:18px;color:${r.delta >= 0 ? 'var(--acc)' : 'var(--bad)'}">${r.delta >= 0 ? '+' : ''}${r.delta}</span></div>
        ${lvlUp ? `<p style="color:var(--acc);font-weight:800">⬆ עלית רמה! המחשב משחק עכשיו ב-${botRating()}.</p>` : `<p class="muted">במשחק הבא המחשב ישחק ב-${botRating()}.</p>`}
        ${G.takebacks ? `<p class="muted small">השתמשת ב-${plural(G.takebacks, 'ביטול מהלך אחד', 'ביטולי מהלך')}, ולכן שינוי הדירוג חולק בחצי.</p>` : ''}
        <h3>המהלכים שלך</h3><p>${r.acc != null ? `דיוק <b>${r.acc}%</b> · ` : ''}★ ${count('best')} הכי טובים · 📖 ${count('book')} תיאוריה · ✓ ${count('excellent') + count('good')} טובים · <bdi>?!</bdi> ${count('inaccuracy')} · <bdi>?</bdi> ${count('mistake')} · <bdi>??</bdi> ${count('blunder')}</p>
        <p>💡 רמזים: <b>${r.hints || 0}</b>${found ? ` · 🎯 סכנות/טקטיקות שזיהית לבד: <b>${found}</b>` : ''}</p>
        ${learnedHtml()}
        ${op ? `<p>פתיחה: <b>${bt(op.n)}</b> <button class="learn" data-l="${op.f}">${LS[op.f].t === op.n ? 'למד עוד' : esc(LS[op.f].t)}</button></p>` : ''}
        <h3>מה ללמוד עכשיו</h3><div class="chips">${study.map(k => `<button class="chip" data-l="${k}">${esc(LS[k].t)}</button>`).join('')}</div>
        <div class="btnrow" style="margin-top:16px"><button class="btn pri" data-a="new">משחק חדש</button><button class="btn" data-a="review">עבור על המהלכים שלי</button></div>`;
      body.querySelectorAll('[data-l]').forEach(b => b.onclick = () => openLesson(b.dataset.l));
      body.querySelector('[data-a="new"]').onclick = openNewGame;
      const pb = body.querySelector('[data-a="profile"]'); if (pb) pb.onclick = openProfile;
      body.querySelector('[data-a="review"]').onclick = () => { closeSheet(); coachAction('review'); };
    } });
  }

  let toastT = 0;
  function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 1800); }

  // ================= layout =================
  function layout() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const app = $('app'), cs = getComputedStyle(app);
    const padT = parseFloat(cs.paddingTop) || 0, padB = parseFloat(cs.paddingBottom) || 0;
    const avail = vh - padT - padB - 46 - 36; // header + opening bar
    let bs;
    if (vw >= 820 && vw / vh >= 1.25) bs = Math.min(avail - 60, vw * 0.55);
    else bs = Math.min(vw - 16, avail - 52 - 210);
    bs = Math.max(240, Math.floor(bs / 8) * 8);
    document.documentElement.style.setProperty('--bs', bs + 'px');
  }
  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', () => setTimeout(layout, 200));

  // ================= header buttons =================
  $('menuBtn').onclick = openMenu;
  $('libBtn').onclick = openLibrary;
  $('ratingBtn').onclick = openProfile;
  $('openingBar').onclick = openOpening;
  $('flipBtn').onclick = () => { if (!G) return; G.flipped = !G.flipped; save(); sel = -1; renderBoard(); };
  $('undoBtn').onclick = () => {
    if (G && G.readOnly) { toast('זה משחק ישן — חזור למשחק הנוכחי'); return; }
    if (!G || !G.moves.some(m => m.by === 'you')) { toast('אין מה לבטל'); return; }
    undo();
  };

  // ================= start =================
  buildBoard(); layout(); resetWorker();
  if (!G || !G.moves) newGame('w');
  else {
    if (G.botRating == null) G.botRating = botRating();
    // drop a move whose coaching never finished (app was closed mid-analysis)
    const lastM = G.moves[G.moves.length - 1];
    if (lastM && lastM.by === 'you' && !lastM.note && !G.result) G.moves.pop();
    renderAll(); next();
  }
  if (!S.calibrated && !S.games.length) setTimeout(() => openCalibrate(false), 400);
  else if (!S.calibrated) { S.calibrated = true; save(); }
  // expose for debugging/tests
  window.__coach = { get S() { return S; }, profile: () => profile(), openProfile, openArchived, loadArchive, get G() { return G; }, get turn() { return turn; }, newGame, undo, posAt,
    loadFen(fen, you) { G = S.game = { id: Date.now(), you, start: fen, moves: [], result: null, takebacks: 0, botRating: botRating(), flipped: false, evalW: 0 }; epoch++; resetWorker(); turn = null; clearView(); renderAll(); next(); } };
})();
