/* Chess Coach — the page: board, game flow, coach cards, lessons, rating. */
(function () {
  'use strict';
  const E = Engine, C = Coach, LS = Lessons.L;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const md = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

  // ================= state =================
  const KEY = 'chessCoach.v1';
  function defaults() { return { rating: 1000, games: [], settings: { autoIdeas: true, sound: true, offset: 0, coords: true }, read: {}, issues: {}, game: null }; }
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && typeof s.rating === 'number') { const d = defaults(); return Object.assign(d, s, { settings: Object.assign(d.settings, s.settings || {}) }); }
    } catch (e) { }
    return defaults();
  }
  let S = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } }
  let G = S.game;

  let epoch = 0, busy = false, botThinking = false, viewPly = null, turn = null, sel = -1, arrows = [], arrowKey = null;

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
    epoch++; resetWorker(); viewPly = null; turn = null; sel = -1; arrows = []; busy = false; botThinking = false;
    save(); closeSheet(); renderAll(); next();
  }
  function next() {
    if (!G || G.result) { renderAll(); return; }
    const p = posAt();
    if (p.side === G.you) startUserTurn(); else botTurn();
  }
  function coachTime() { return 900; }

  async function startUserTurn() {
    const ep = epoch, ply = G.moves.length, pos = posAt();
    turn = { ply, ready: false, hint: 0, showCands: !!S.settings.autoIdeas };
    const myTurn = turn;
    turn.promise = ask(ply, { timeMs: coachTime(), maxDepth: 14, multiPV: 3 });
    renderCoach();
    try {
      const res = await myTurn.promise;
      if (ep !== epoch || turn !== myTurn) return;
      myTurn.res = res;
      const bestCp = C.cpFromScore(res.lines[0].score);
      G.evalW = scoreWhite(bestCp, pos.side); renderEval();
      let threat = null;
      if (ply > 0 && !pos.inCheck() && G.moves[ply - 1].by === 'it') {
        const tr = await ask(ply, { timeMs: 380, maxDepth: 7, multiPV: 1 }, true);
        if (ep !== epoch || turn !== myTurn) return;
        threat = C.threatNote(pos, tr.lines[0], -bestCp);
        const last = G.moves[ply - 1];
        if (last.note) { last.note.threat = threat ? threat.pt : null; last.note.threatUci = threat ? threat.move : null; }
      }
      myTurn.threat = threat;
      myTurn.ideas = buildIdeas(pos, res, threat);
      if (myTurn.ideas.tactic) myTurn.showCands = false; // let the player find the tactic first
      myTurn.ready = true;
      save(); renderCoach(); renderBoard();
    } catch (e) { if (e !== 'reset') console.warn(e); }
  }

  async function userMove(m) {
    const ep = epoch, pos = posAt(), ply = G.moves.length;
    const san = pos.san(m), uci = pos.uci(m);
    const tp = turn;
    G.moves.push({ uci, san, by: 'you', note: null });
    busy = true; sel = -1; arrows = []; arrowKey = null; viewPly = null;
    playSound(pos, m);
    renderAll(true);
    try {
      const res = (tp && tp.ply === ply) ? await tp.promise : await ask(ply, { timeMs: coachTime(), maxDepth: 14, multiPV: 3 });
      if (ep !== epoch) return;
      let line = res.lines.find(l => l.uci === uci && l.exact);
      if (!line) {
        const r = await ask(ply, { onlyUci: [uci], maxDepth: Math.max(3, res.depth), timeMs: 1000 });
        if (ep !== epoch) return;
        line = r.lines[0];
      }
      G.moves[ply].note = buildUserNote(pos, m, line, res, ply);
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
      playSound(pos, m);
      save(); renderAll(true);
      if (checkEnd()) return;
      startUserTurn();
    } catch (e) { if (e !== 'reset') { console.warn(e); botThinking = false; busy = false; renderCoach(); } }
  }

  function checkEnd() {
    const p = posAt(), st = p.status();
    if (st === 'playing') return false;
    let result, reason;
    if (st === 'checkmate') { result = p.side === G.you ? 'loss' : 'win'; reason = 'checkmate'; }
    else { result = 'draw'; reason = { stalemate: 'stalemate', fifty: '50-move rule', repetition: 'threefold repetition', insufficient: 'insufficient material' }[st]; }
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
    const accs = G.moves.filter(m => m.by === 'you' && m.note && m.note.acc != null).map(m => m.note.acc);
    const acc = accs.length ? Math.round(accs.reduce((a, x) => a + x, 0) / accs.length) : null;
    const op = Book.identify(sansTo(G.moves.length));
    G.result = { result, reason, delta, acc, old, now: S.rating };
    S.games.push({ d: Date.now(), r: result, reason, you: G.you, bot: Rb, delta, rating: S.rating, acc, n: G.moves.length, op: op ? op.n : null, tb: G.takebacks });
    epoch++; busy = false; botThinking = false; turn = null;
    save(); renderAll();
    setTimeout(() => showGameOver(), 700);
  }

  function undo() {
    if (!G || !G.moves.length) return;
    epoch++; resetWorker();
    let popped = false;
    while (G.moves.length) {
      const m = G.moves.pop();
      if (m.by === 'you') { popped = true; break; }
    }
    if (!popped && !G.moves.length && G.you !== startSide()) { /* computer moved first: keep it */ }
    if (G.result) { G.result = null; S.games.pop(); }
    G.takebacks++;
    busy = false; botThinking = false; turn = null; viewPly = null; sel = -1; arrows = []; arrowKey = null;
    save(); renderAll(); toast('Move taken back');
    next();
  }

  // ================= notes =================
  function buildUserNote(pos, m, line, res, ply) {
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
    const d = C.describeMove(pos, m, { who: 'you', movedBefore: s => movedBefore(ply, us, s) });
    let pts = d.pts;
    const good = ['book', 'best', 'excellent', 'good'].includes(cls.k);
    if (good) {
      const looksLoose = pts.some(p => (p.c === 'hanging-pieces' && p.k === 'bad') || (p.c === 'piece-values' && p.k === 'warn'));
      if (looksLoose) {
        pts = pts.filter(p => !(p.c === 'hanging-pieces' && p.k === 'bad') && !(p.c === 'piece-values' && p.k === 'warn'));
        const sw = C.pvSwing(pos, line.pv, us, 4).delta;
        if (sw <= -150) pts.push({ t: 'A real sacrifice! You give material, but the follow-up makes it worth it.', c: 'gambits', k: 'good' });
        else pts.push({ t: 'It looks loose, but taking it would cost the computer — there is a tactical point.', c: 'hanging-pieces', k: 'good' });
      }
    }
    if (['mistake', 'blunder'].includes(cls.k)) pts = pts.filter(p => !(p.k === 'good' && ['development', 'center', 'fianchetto', 'outposts', 'open-files'].includes(p.c)));
    if (pos.legalMoves().length === 1) pts.unshift({ t: 'Forced — this was your only legal move.', c: null, k: 'info' });
    else if (good && C.mateIn(line.score) < 0) pts.push({ t: 'The position is lost (mate is coming) — but this was the most stubborn defense.', c: 'when-behind', k: 'info' });
    let why = [];
    if (!good) why = C.explainMistake(pos, m, line, best, ply + (startSide() === 1 ? 1 : 0));
    if (['mistake', 'blunder'].includes(cls.k)) {
      const tags = new Set(why.concat(pts.filter(p => p.k === 'bad')).map(p => p.c).filter(Boolean));
      tags.forEach(c => { S.issues[c] = (S.issues[c] || 0) + 1; });
    }
    const ex = Book.exact(sansAfter);
    const userCp = mvCp;
    return {
      cls: cls.k, acc: Math.round(cls.acc), pts, why,
      best: best.uci !== uci && !['book', 'best', 'excellent'].includes(cls.k) ? { san: best.san, uci: best.uci, pv: best.pvSan.slice(0, 5) } : null,
      evalW: scoreWhite(userCp, us), evalYou: userCp,
      opening: ex ? ex.n : null, book: inBook
    };
  }

  function buildBotNote(pos, m, ply, fromBook) {
    const d = C.describeMove(pos, m, { who: 'it', movedBefore: s => movedBefore(ply, pos.side, s) });
    const sansAfter = sansTo(ply).concat(pos.san(m));
    const inBook = Book.inBook(sansAfter), ex = Book.exact(sansAfter);
    const pts = d.pts.slice();
    if (inBook) pts.unshift({ t: ex ? `Book move: this is the <b>${esc(ex.n)}</b>.` : 'A standard opening (book) move.', c: ex ? ex.f : 'opening-repertoire', k: 'info' });
    return { pts, opening: ex ? ex.n : null, book: inBook };
  }

  function buildIdeas(pos, res, threat) {
    const us = pos.side, ply = G.moves.length, sans = sansTo(ply);
    const lines = res.lines.filter(l => l.exact).slice(0, 3);
    const best = lines[0] || res.lines[0];
    const I = { alerts: [], book: [], plan: [], cands: [], tactic: null };
    if (pos.inCheck()) I.alerts.push({ t: 'You are in check! Move the king, block the check, or capture the checking piece.', c: 'check', k: 'threat' });
    if (threat) I.alerts.push(threat.pt);
    const threatTo = threat ? threat.move.slice(2, 4) : null;
    const danger = C.dangerNow(pos).filter(x => E.sqName(x.s) !== threatTo);
    if (danger.length) I.alerts.push({ t: `Your ${danger[0].name} is under attack and can be lost — protect it or move it (or create a bigger threat).`, c: 'hanging-pieces', k: 'threat', sq: E.sqName(danger[0].s) });
    const mi = C.mateIn(best.score);
    if (mi > 0) I.tactic = { kind: 'mate', n: mi, line: best, motif: 'mate-patterns', text: mi === 1 ? 'You have <b>checkmate in one</b>! Can you find it?' : `You have a <b>forced mate in ${mi}</b>! Start with checks.` };
    else {
      const sw = C.pvSwing(pos, best.pv, us, 5).delta;
      if (sw >= 180 && C.cpFromScore(best.score) > 120) {
        const d = C.describeMove(pos, pos.parseUci(best.uci), { who: 'you' });
        const tac = d.pts.find(p => p.k === 'tactic' || p.k === 'threat');
        const free = d.pts.find(p => /free/.test(p.t));
        const motif = tac ? tac.c : free ? 'hanging-pieces' : 'checks-captures-threats';
        const what = tac ? lessonTitle(tac.c).toLowerCase() : free ? 'a free piece' : 'a forcing sequence';
        I.tactic = { kind: 'win', gain: sw, line: best, motif, text: `<b>Tactic alert!</b> You can win about ${Math.round(sw / 100)} point${sw >= 150 ? 's' : ''} of material — look for <b>${esc(what)}</b>.` };
      }
    }
    if (G.start === E.START_FEN && sans.length < 20 && Book.inBook(sans)) {
      I.book = Book.continuations(sans).slice(0, 4).map(c => { const m = pos.parseSan(c.san); return m ? { san: c.san, uci: pos.uci(m), name: c.best.n, idea: c.best.i } : null; }).filter(Boolean);
    }
    I.plan = C.planAdvice(pos, { castled, lines });
    I.cands = lines.map(l => {
      const m = pos.parseUci(l.uci);
      const d = C.describeMove(pos, m, { who: 'you', movedBefore: s => movedBefore(ply, us, s) });
      const ok = d.pts.filter(p => !(p.c === 'hanging-pieces' && p.k === 'bad') && !(p.c === 'piece-values' && p.k === 'warn'));
      const top = ok.find(p => p.k === 'tactic' || p.k === 'threat') || ok.find(p => p.k === 'good') || ok.find(p => p.k === 'info') || ok[0] || { t: 'Keeps the balance — the engine likes it.', c: null };
      return { san: l.san, uci: l.uci, cp: C.cpFromScore(l.score), t: top ? top.t : '', c: top ? top.c : null, pv: l.pvSan.slice(0, 5) };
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
    if (viewPly == null) return G.moves.length;
    return arrowKey && arrowKey.startsWith('best') ? viewPly : viewPly + 1; // "better move" is shown on the position before the move
  }
  function canMove() { return G && !G.result && viewPly == null && !busy && posAt().side === G.you; }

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
  function setArrows(key, list) {
    if (arrowKey === key) { arrows = []; arrowKey = null; } else { arrows = list; arrowKey = key; }
    drawArrows(); renderCoachMarks();
  }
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
    if (viewPly != null) { viewPly = null; renderAll(); return; }
    if (!canMove()) { if (G && !G.result && busy) toast(botThinking ? 'The computer is thinking…' : 'The coach is analyzing…'); return; }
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
    if (sq >= 0 && sq !== d.sq) { const p = posAt(); if (tryMove(p, d.sq, sq, true)) return; }
  }
  boardEl.addEventListener('pointerup', endDrag);
  boardEl.addEventListener('pointercancel', e => { if (drag) { drag.el.classList.remove('drag'); drag.el.style.transform = ''; drag = null; } });

  function tryMove(p, from, to, dragged) {
    const ms = p.legalMoves().filter(m => E.mFrom(m) === from && E.mTo(m) === to);
    if (!ms.length) return false;
    if (ms.length > 1) { choosePromotion(p, ms); return true; }
    userMove(ms[0]);
    return true;
  }
  function choosePromotion(p, ms) {
    const col = p.side ? 'b' : 'w';
    openSheet({ title: 'Promote to…', render: body => {
      body.innerHTML = `<div class="promo">${[5, 4, 3, 2].map(t => `<button data-t="${t}" style="background-image:url('${PIECE_IMG[col + ' pnbrqk'[t]]}')" aria-label="${C.NAME[t]}"></button>`).join('')}</div><p class="muted small" style="text-align:center">Almost always choose the queen.</p>`;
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
    $('rBot').textContent = 'vs computer ' + (G ? G.botRating : botRating());
  }
  function renderOpening() {
    const n = shownPly(), sans = sansTo(n);
    const op = Book.identify(sans);
    const inb = Book.inBook(sans);
    $('openingName').innerHTML = op ? `📖 ${esc(op.n)}${inb ? '' : ' <span class="muted">· out of book</span>'}` : (n ? '<span class="muted">No named opening</span>' : '📖 Starting position — tap to learn the openings');
  }
  function renderEval() {
    if (!G) return;
    let ew = G.evalW || 0;
    if (viewPly != null) { const nt = findEvalAt(viewPly); if (nt != null) ew = nt; }
    const youW = G.you === 0;
    const pctW = C.winPct(clamp(ew, -2000, 2000));
    $('evalFill').style.width = (youW ? pctW : 100 - pctW) + '%';
    $('evalbar').classList.toggle('flip', false);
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
    el.querySelectorAll('.mv').forEach(b => b.onclick = () => { const i = +b.dataset.i; viewPly = (viewPly === i || (viewPly == null && i === G.moves.length - 1)) ? null : i; sel = -1; arrows = []; arrowKey = null; renderAll(); });
    const on = el.querySelector('.on');
    if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' }); else el.scrollLeft = el.scrollWidth;
  }

  function learnChip(c) { return c && LS[c] ? ` <button class="learn" data-l="${c}">${esc(LS[c].t)}</button>` : ''; }
  function ptsHtml(pts) { return `<ul class="pts">${pts.map(p => `<li class="${p.k}">${p.t}${learnChip(p.c)}</li>`).join('')}</ul>`; }
  function evalBadge(cpYou) { return `<span class="badge ev">${C.fmtEval(cpYou)}</span>`; }

  function openingBlurb(name, compact) {
    const o = Book.list.find(x => x.n === name); if (!o) return '';
    const youW = G.you === 0;
    return `<div class="alert book"><b>📖 ${esc(o.n)}</b><br>${esc(o.i)}${compact ? '' : `<br><span class="muted small">Your plan (${youW ? 'White' : 'Black'}):</span> ${esc(youW ? o.w : o.b)}`}${learnChip(o.f)}</div>`;
  }

  function moveCard(i, full) {
    const m = G.moves[i], n = m.note;
    const you = m.by === 'you';
    let h = `<div class="card ${viewPly === i ? 'review' : ''}"><div class="ch"><span class="who">${you ? 'Your move' : 'Computer'}</span><span class="san">${moveNo(i)}${esc(m.san)}</span><span class="spacer"></span>`;
    if (!n) return h + `</div><div class="thinking"><span class="spin"></span>Coach is checking your move…</div></div>`;
    if (you && n.cls) { const c = C.CLS[n.cls]; h += `<span class="badge ${c.color}">${c.sym} ${c.label}</span>`; }
    if (you && n.evalYou != null) h += evalBadge(n.evalYou);
    h += `</div>`;
    h += ptsHtml(n.pts);
    if (n.why && n.why.length) h += `<div class="why"><div class="sub">Why ${n.cls === 'inaccuracy' ? 'it\'s imprecise' : 'it\'s a ' + n.cls}</div>${ptsHtml(n.why)}</div>`;
    if (!you && n.threat) h += ptsHtml([n.threat]);
    if (n.opening && (full || i >= G.moves.length - 2)) h += openingBlurb(n.opening, !full && !you);
    const btns = [];
    if (you && n.best) btns.push(`<button class="btn blue" data-arrow="best${i}" data-u="${n.best.uci}" data-c="blue">${n.cls === 'good' ? 'Engine\'s first choice' : 'Show better move'} (${esc(n.best.san)})</button>`);
    if (!you && n.threatUci) btns.push(`<button class="btn" data-arrow="thr${i}" data-u="${n.threatUci}" data-c="red">Show the threat</button>`);
    if (btns.length) h += `<div class="btnrow">${btns.join('')}</div>`;
    if (you && n.best && arrowKey === 'best' + i) h += `<p class="muted small" style="margin:6px 0 0">Board shows the position before your move: <span style="color:var(--bad)">red</span> = what you played, <span style="color:var(--blue)">blue</span> = better.</p>`;
    if (you && n.best && full && n.best.pv) h += `<p class="muted small" style="margin:6px 0 0">Engine line: ${esc(n.best.pv.join(' '))}</p>`;
    return h + `</div>`;
  }

  function turnCard() {
    if (!turn) return '';
    let h = `<div class="card turn ideas"><div class="ch"><span class="who">Your turn</span><span class="san">${G.moves.length ? '' : 'You play ' + (G.you === 0 ? 'White' : 'Black')}</span><span class="spacer"></span></div>`;
    if (!G.moves.length && G.you === 0 && G.start === E.START_FEN) h += `<p style="margin:2px 0 6px">Welcome! You're playing against a computer rated <b>${G.botRating}</b>. After every move I'll tell you what it does, name the opening, warn you about threats and show you ideas. Tap any blue tag to learn more.</p>`;
    if (!turn.ready) return h + `<div class="thinking"><span class="spin"></span>Coach is looking at the position…</div></div>`;
    const I = turn.ideas;
    for (const a of I.alerts) {
      const isThreat = threatArrowFor(a);
      h += `<div class="alert dang">${a.t}${learnChip(a.c)}${isThreat ? `<div class="btnrow"><button class="btn" data-arrow="thr-now" data-u="${isThreat}" data-c="red">Show on board</button></div>` : ''}</div>`;
    }
    if (I.tactic) {
      const t = I.tactic, lv = turn.hint;
      h += `<div class="alert tac">${t.text}${learnChip(t.motif)}`;
      if (lv >= 1) { const fr = t.line.uci.slice(0, 2); const pc = posAt().b[E.nameSq(fr)] & 7; h += `<br><span class="muted">Hint:</span> use your <b>${C.NAME[pc]}</b> on ${fr}.`; }
      if (lv >= 2) h += `<br><span class="muted">Answer:</span> <b>${esc(t.line.san)}</b>${t.line.pvSan.length > 1 ? ` <span class="muted small">(${esc(t.line.pvSan.slice(0, 5).join(' '))})</span>` : ''}`;
      h += `<div class="btnrow">${lv < 2 ? `<button class="btn" data-act="hint">${lv === 0 ? 'Give me a hint' : 'Show the answer'}</button>` : `<button class="btn blue" data-arrow="tac" data-u="${t.line.uci}" data-c="purple">Show on board</button>`}</div></div>`;
    }
    if (I.book.length) {
      h += `<div class="sub">Opening theory here</div>`;
      h += I.book.map(b => `<button class="cand" data-arrow="book-${b.uci}" data-u="${b.uci}" data-c="gold"><span class="cs">${esc(b.san)}</span><span class="ct"><b>${esc(b.name)}</b> <span class="muted">— ${esc(b.idea)}</span></span></button>`).join('');
    }
    if (I.plan.length) h += `<div class="sub">Plan</div>${ptsHtml(I.plan)}`;
    if (I.cands.length) {
      h += `<div class="sub">Candidate moves</div>`;
      if (!turn.showCands) h += `<div class="btnrow"><button class="btn" data-act="cands">Show the coach's top moves</button></div><p class="muted small" style="margin:6px 0 0">${I.tactic ? 'Hidden so you can find the tactic yourself first.' : 'Try to find your own move first — checks, captures, threats.'}</p>`;
      else h += I.cands.map((c, k) => `<button class="cand" data-arrow="cand-${c.uci}" data-u="${c.uci}" data-c="${k === 0 ? 'green' : 'blue'}"><span class="cs">${k + 1}. ${esc(c.san)}</span><span class="ct">${c.t}</span><span class="ce">${C.fmtEval(c.cp)}</span></button>`).join('');
    }
    return h + `</div>`;
  }
  function threatArrowFor(a) { return turn && turn.threat && a === turn.threat.pt ? turn.threat.move : null; }

  function renderCoach() {
    const el = $('coach');
    if (!G) { el.innerHTML = ''; return; }
    let h = '';
    if (viewPly != null) {
      h += `<div class="btnrow" style="margin:0 0 8px"><button class="btn pri" data-act="live">← Back to the game</button><button class="btn" data-act="prev">‹ Prev</button><button class="btn" data-act="next">Next ›</button></div>`;
      h += moveCard(viewPly, true);
      el.innerHTML = h; bindCoach(); el.scrollTop = 0; return;
    }
    if (G.result) {
      const r = G.result, txt = r.result === 'win' ? '🏆 You won' : r.result === 'loss' ? 'You lost' : '½ Draw';
      h += `<div class="status">${txt} — ${esc(r.reason)} · rating ${r.delta >= 0 ? '+' : ''}${r.delta}</div><div class="btnrow" style="margin:-2px 0 10px"><button class="btn pri" data-act="new">New game</button><button class="btn" data-act="summary">Game summary</button><button class="btn" data-act="review">Review moves</button></div>`;
    }
    const n = G.moves.length;
    const lastYou = [...G.moves.keys()].reverse().find(i => G.moves[i].by === 'you');
    if (lastYou != null && lastYou >= n - 2) h += moveCard(lastYou);
    if (n && G.moves[n - 1].by === 'it') h += moveCard(n - 1);
    if (botThinking) h += `<div class="card"><div class="thinking"><span class="spin"></span>The computer is thinking…</div></div>`;
    if (!G.result) h += turnCard();
    el.innerHTML = h; bindCoach();
    renderCoachMarks();
  }
  function renderCoachMarks() { $('coach').querySelectorAll('[data-arrow]').forEach(b => b.classList.toggle('on', b.dataset.arrow === arrowKey)); }
  function bindCoach() {
    const el = $('coach');
    el.querySelectorAll('[data-l]').forEach(b => b.onclick = e => { e.stopPropagation(); openLesson(b.dataset.l); });
    el.querySelectorAll('[data-arrow]').forEach(b => b.onclick = () => {
      const key = b.dataset.arrow;
      if (key.startsWith('best')) {
        const i = +key.slice(4);
        if (arrowKey === key) { arrows = []; arrowKey = null; }
        else { viewPly = i; arrows = [uciArrow(G.moves[i].uci, 'red'), uciArrow(b.dataset.u, 'blue')]; arrowKey = key; }
        renderAll(); return;
      }
      setArrows(key, [uciArrow(b.dataset.u, b.dataset.c)]);
    });
    el.querySelectorAll('[data-act]').forEach(b => b.onclick = () => coachAction(b.dataset.act));
  }
  function coachAction(a) {
    if (a === 'hint') { turn.hint++; if (turn.hint >= 2 && S.settings.autoIdeas) turn.showCands = true; renderCoach(); }
    else if (a === 'cands') { turn.showCands = true; renderCoach(); }
    else if (a === 'live') { viewPly = null; arrows = []; arrowKey = null; renderAll(); }
    else if (a === 'prev') { viewPly = Math.max(0, viewPly - 1); arrows = []; arrowKey = null; renderAll(); }
    else if (a === 'next') { viewPly = viewPly + 1 >= G.moves.length ? null : viewPly + 1; arrows = []; arrowKey = null; renderAll(); }
    else if (a === 'new') openNewGame();
    else if (a === 'summary') showGameOver();
    else if (a === 'review') { const i = G.moves.findIndex(m => m.by === 'you'); viewPly = i >= 0 ? i : 0; renderAll(); }
  }

  // ================= sheets =================
  const stack = [];
  function openSheet(view) { stack.push(view); renderSheet(); }
  function renderSheet() {
    const v = stack[stack.length - 1];
    $('sheet').classList.remove('hidden'); $('sheetBack').classList.remove('hidden');
    $('sheetTitle').textContent = v.title;
    $('sheetBackBtn').style.visibility = stack.length > 1 ? 'visible' : 'hidden';
    const body = $('sheetBody'); body.innerHTML = ''; v.render(body); body.scrollTop = 0;
  }
  function closeSheet() { stack.length = 0; $('sheet').classList.add('hidden'); $('sheetBack').classList.add('hidden'); }
  $('sheetClose').onclick = closeSheet; $('sheetBack').onclick = closeSheet;
  $('sheetBackBtn').onclick = () => { stack.pop(); stack.length ? renderSheet() : closeSheet(); };

  function miniBoard(fen, arr) {
    const p = new E.Pos(fen);
    let h = '<div class="mini">';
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
      if (l.tips && l.tips.length) h += `<h3>Tips</h3><ul>${l.tips.map(t => `<li>${md(t)}</li>`).join('')}</ul>`;
      const ops = Book.list.filter(o => o.f === id);
      if (ops.length) h += `<h3>Lines in this family</h3>` + ops.map(o => `<p><b>${esc(o.n)}</b> <span class="muted small">${esc(sanNumbered(o.m))}</span><br><span class="small">${esc(o.i)}</span>${o.t ? `<br><span class="small" style="color:var(--warn)">⚠ ${esc(o.t)}</span>` : ''}</p>`).join('');
      if (l.rel && l.rel.length) h += `<h3>Keep learning</h3><div class="chips">${l.rel.filter(r => LS[r]).map(r => `<button class="chip ${S.read[r] ? 'done' : ''}" data-l="${r}">${S.read[r] ? '✓ ' : ''}${esc(LS[r].t)}</button>`).join('')}</div>`;
      h += `<p class="muted small" style="margin-top:14px">Category: ${esc(l.c)} · <button class="learn" data-act="lib">All lessons</button></p>`;
      body.innerHTML = h;
      body.querySelectorAll('[data-l]').forEach(b => b.onclick = () => openLesson(b.dataset.l));
      body.querySelectorAll('[data-act="lib"]').forEach(b => b.onclick = openLibrary);
    } });
  }
  function sanNumbered(m) { return m.split(' ').map((s, i) => (i % 2 === 0 ? (i / 2 + 1) + '.' : '') + s).join(' '); }

  function openLibrary() {
    openSheet({ title: 'Lessons', render: body => {
      const all = Object.keys(LS), read = all.filter(k => S.read[k]).length;
      let h = `<p class="muted">${read} of ${all.length} lessons read. Your current focus: <button class="learn" data-l="${tierLesson()}">${esc(LS[tierLesson()].t)}</button></p>`;
      for (const cat of Lessons.CATS) {
        const ids = all.filter(k => LS[k].c === cat);
        h += `<h3>${esc(cat)}</h3><div class="list">${ids.map(k => `<button data-l="${k}"><span class="ic">${catIcon(cat)}</span><span><b>${esc(LS[k].t)}</b><small>${md(LS[k].s)}</small></span>${S.read[k] ? '<span class="rd">✓</span>' : ''}</button>`).join('')}</div>`;
      }
      body.innerHTML = h;
      body.querySelectorAll('[data-l]').forEach(b => b.onclick = () => openLesson(b.dataset.l));
    } });
  }
  const catIcon = c => ({ Improvement: '📈', Thinking: '🧠', Basics: '♙', Opening: '🚀', Tactics: '⚡', Strategy: '🧭', Endgame: '🏁', Openings: '📖' }[c] || '•');
  function tierLesson() { const r = S.rating; return r < 1200 ? 'improve-1000' : r < 1400 ? 'improve-1200' : r < 1600 ? 'improve-1400' : 'improve-1600'; }

  function openOpening() {
    const sans = sansTo(shownPly()), op = Book.identify(sans);
    openSheet({ title: op ? op.n : 'Openings', render: body => {
      let h = '';
      if (op) {
        const youW = G.you === 0;
        h += `<p class="muted small">${esc(sanNumbered(op.m))}</p><p>${esc(op.i)}</p>`;
        h += `<h3>Plan for White${youW ? ' (you)' : ''}</h3><p>${esc(op.w)}</p><h3>Plan for Black${!youW ? ' (you)' : ''}</h3><p>${esc(op.b)}</p>`;
        if (op.t) h += `<h3>Trap / tip</h3><p style="color:var(--warn)">⚠ ${esc(op.t)}</p>`;
        h += `<div class="chips"><button class="chip" data-l="${op.f}">Learn more: ${esc(LS[op.f].t)}</button></div>`;
        if (!Book.inBook(sans)) h += `<p class="muted small" style="margin-top:10px">The game has left the known theory — from here it's about principles and plans.</p>`;
      } else h += `<p>No named opening yet. Below are the most common first moves and what they lead to.</p>`;
      const cont = Book.inBook(sans) ? Book.continuations(sans) : [];
      if (cont.length) h += `<h3>Theory from here</h3>` + cont.slice(0, 8).map(c => `<p><b>${esc(c.san)}</b> → <b>${esc(c.best.n)}</b><br><span class="small">${esc(c.best.i)}</span></p>`).join('');
      h += `<h3>Opening families</h3><div class="chips">${Object.keys(LS).filter(k => LS[k].c === 'Openings').map(k => `<button class="chip" data-l="${k}">${esc(LS[k].t)}</button>`).join('')}</div>`;
      h += `<h3>Principles</h3><div class="chips">${['development', 'center', 'castling', 'early-queen', 'opening-traps', 'opening-repertoire'].map(k => `<button class="chip" data-l="${k}">${esc(LS[k].t)}</button>`).join('')}</div>`;
      body.innerHTML = h;
      body.querySelectorAll('[data-l]').forEach(b => b.onclick = () => openLesson(b.dataset.l));
    } });
  }

  function openNewGame() {
    openSheet({ title: 'New game', render: body => {
      body.innerHTML = `<p>The computer plays at <b>${botRating()}</b> — matched to your rating (<b>${S.rating}</b>). Win and both go up; the coach's tips grow with you.</p>
        <h3>Play as</h3><div class="seg"><button data-c="w">♔ White</button><button data-c="b">♚ Black</button><button data-c="r">🎲 Random</button></div>
        <p class="muted small">Tip: playing both colors teaches you both sides of each opening.</p>`;
      body.querySelectorAll('[data-c]').forEach(b => b.onclick = () => newGame(b.dataset.c));
    } });
  }

  function sparkline(vals) {
    if (vals.length < 2) return '';
    const mn = Math.min(...vals) - 10, mx = Math.max(...vals) + 10, w = 300, h = 70;
    const pts = vals.map((v, i) => `${(i / (vals.length - 1) * w).toFixed(1)},${(h - (v - mn) / (mx - mn) * h).toFixed(1)}`).join(' ');
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="#86cf8f" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>`;
  }
  function openProgress() {
    openSheet({ title: 'Your progress', render: body => {
      const gs = S.games, w = gs.filter(g => g.r === 'win').length, d = gs.filter(g => g.r === 'draw').length, l = gs.filter(g => g.r === 'loss').length;
      const last10 = gs.slice(-10).map(g => g.acc).filter(x => x != null);
      const avg = last10.length ? Math.round(last10.reduce((a, x) => a + x, 0) / last10.length) : null;
      const ratings = [1000].concat(gs.map(g => g.rating));
      const issues = Object.entries(S.issues).filter(([k]) => LS[k]).sort((a, b) => b[1] - a[1]).slice(0, 5);
      let h = `<div class="big">${S.rating}</div><p class="muted">Your coach rating · started at 1000 · computer plays at ${botRating()}</p>${sparkline(ratings)}`;
      h += `<h3>Games</h3><p>${gs.length} played · <b style="color:var(--acc)">${w} won</b> · ${d} drawn · ${l} lost${avg != null ? ` · average accuracy (last 10): <b>${avg}%</b>` : ''}</p>`;
      h += `<h3>Your focus for this level</h3><div class="chips"><button class="chip" data-l="${tierLesson()}">${esc(LS[tierLesson()].t)}</button>${(LS[tierLesson()].rel || []).map(k => `<button class="chip ${S.read[k] ? 'done' : ''}" data-l="${k}">${esc(LS[k].t)}</button>`).join('')}</div>`;
      if (issues.length) h += `<h3>What costs you the most</h3><p class="small muted">Based on your mistakes so far — study these first:</p><div class="chips">${issues.map(([k, n]) => `<button class="chip" data-l="${k}">${esc(LS[k].t)} · ${n}</button>`).join('')}</div>`;
      if (gs.length) h += `<h3>Recent games</h3>` + gs.slice(-8).reverse().map(g => `<p class="small">${g.r === 'win' ? '🏆' : g.r === 'draw' ? '½' : '✗'} ${g.you === 0 ? 'White' : 'Black'} vs ${g.bot} · ${esc(g.reason)}${g.op ? ' · ' + esc(g.op) : ''}${g.acc != null ? ' · ' + g.acc + '%' : ''} · <b>${g.delta >= 0 ? '+' : ''}${g.delta}</b></p>`).join('');
      body.innerHTML = h;
      body.querySelectorAll('[data-l]').forEach(b => b.onclick = () => openLesson(b.dataset.l));
    } });
  }

  function openSettings() {
    openSheet({ title: 'Settings', render: body => {
      const sw = (k, label, sub) => `<div class="row"><div>${label}<div class="muted small">${sub}</div></div><button class="switch ${S.settings[k] ? 'on' : ''}" data-k="${k}"></button></div>`;
      const off = S.settings.offset || 0;
      body.innerHTML = sw('autoIdeas', 'Show candidate moves automatically', 'Off = the coach waits until you ask, so you think first.') + sw('sound', 'Sounds', 'Move, capture and check sounds.') + sw('coords', 'Board coordinates', 'a–h and 1–8 on the board edges.') +
        `<h3>Computer strength</h3><div class="seg"><button data-o="-150" class="${off === -150 ? 'on' : ''}">Easier</button><button data-o="0" class="${off === 0 ? 'on' : ''}">Matched</button><button data-o="150" class="${off === 150 ? 'on' : ''}">Harder</button></div>
        <p class="muted small">Applies from the next game. The computer always follows your rating up (or down).</p>
        <h3>Reset</h3><div class="btnrow"><button class="btn" data-act="reset">Reset rating & history</button></div>
        <p class="credit">Piece set "cburnett" by Colin M.L. Burnett (CC BY-SA 3.0 / GPL). Engine, coach and lessons built for this app.</p>`;
      body.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const k = b.dataset.k; S.settings[k] = !S.settings[k]; save(); b.classList.toggle('on', S.settings[k]); if (k === 'coords') renderBoard(); if (k === 'autoIdeas' && turn) { turn.showCands = S.settings.autoIdeas; renderCoach(); } });
      body.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { S.settings.offset = +b.dataset.o; save(); body.querySelectorAll('[data-o]').forEach(x => x.classList.toggle('on', x === b)); renderHeader(); });
      body.querySelector('[data-act="reset"]').onclick = () => { if (confirm('Reset your rating to 1000 and clear your history?')) { const st = S.settings; S = defaults(); S.settings = st; save(); newGame('w'); } };
    } });
  }

  function openMenu() {
    openSheet({ title: 'Menu', render: body => {
      const items = [
        ['new', '♟', 'New game', 'Choose White, Black or random'],
        ['lib', '📚', 'Lessons', `${Object.keys(S.read).length} of ${Object.keys(LS).length} read — tactics, openings, strategy, endgames`],
        ['open', '📖', 'Openings', 'The opening you are playing, and all families'],
        ['prog', '📈', 'Your progress', `Rating ${S.rating}, games, what to study next`],
        ['set', '⚙️', 'Settings', 'Hints, sound, computer strength']
      ];
      if (G && !G.result && G.moves.length) items.push(['resign', '🏳', 'Resign', 'Ends the game as a loss']);
      body.innerHTML = `<div class="list">${items.map(([k, ic, t, s]) => `<button data-m="${k}"><span class="ic">${ic}</span><span><b>${t}</b><small>${esc(s)}</small></span></button>`).join('')}</div>`;
      body.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
        const k = b.dataset.m;
        if (k === 'new') openNewGame(); else if (k === 'lib') openLibrary(); else if (k === 'open') openOpening(); else if (k === 'prog') openProgress(); else if (k === 'set') openSettings();
        else if (k === 'resign') { if (confirm('Resign this game?')) { closeSheet(); finishGame('loss', 'resignation'); } }
      });
    } });
  }

  function showGameOver() {
    if (!G || !G.result) return;
    const r = G.result;
    const youMoves = G.moves.filter(m => m.by === 'you' && m.note);
    const count = k => youMoves.filter(m => m.note.cls === k).length;
    const worst = youMoves.map((m, i) => m).filter(m => ['blunder', 'mistake'].includes(m.note.cls));
    const tagCount = {};
    worst.forEach(m => (m.note.why || []).concat(m.note.pts.filter(p => p.k === 'bad')).forEach(p => { if (p.c && LS[p.c]) tagCount[p.c] = (tagCount[p.c] || 0) + 1; }));
    const study = Object.entries(tagCount).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]);
    if (!study.length) study.push(tierLesson());
    const op = Book.identify(sansTo(G.moves.length));
    const lvlUp = Math.floor(r.now / 100) > Math.floor(r.old / 100);
    openSheet({ title: r.result === 'win' ? 'You won! 🏆' : r.result === 'draw' ? 'Draw' : 'Game over', render: body => {
      body.innerHTML = `<p>${r.result === 'win' ? 'Well played' : r.result === 'draw' ? 'A hard-fought draw' : 'The computer won this time'} — by ${esc(r.reason)}.</p>
        <div class="big">${r.old} → ${r.now} <span style="font-size:18px;color:${r.delta >= 0 ? 'var(--acc)' : 'var(--bad)'}">${r.delta >= 0 ? '+' : ''}${r.delta}</span></div>
        ${lvlUp ? `<p style="color:var(--acc);font-weight:800">⬆ Level up! The computer now plays at ${botRating()}.</p>` : `<p class="muted">Next game the computer plays at ${botRating()}.</p>`}
        ${G.takebacks ? `<p class="muted small">You used ${G.takebacks} takeback${G.takebacks > 1 ? 's' : ''}, so the rating change was halved.</p>` : ''}
        <h3>Your moves</h3><p>${r.acc != null ? `Accuracy <b>${r.acc}%</b> · ` : ''}★ ${count('best')} best · 📖 ${count('book')} book · ✓ ${count('excellent') + count('good')} good · ?! ${count('inaccuracy')} · ? ${count('mistake')} · ?? ${count('blunder')}</p>
        ${op ? `<p>Opening: <b>${esc(op.n)}</b> <button class="learn" data-l="${op.f}">${esc(LS[op.f].t)}</button></p>` : ''}
        <h3>Study next</h3><div class="chips">${study.map(k => `<button class="chip" data-l="${k}">${esc(LS[k].t)}</button>`).join('')}</div>
        <div class="btnrow" style="margin-top:16px"><button class="btn pri" data-a="new">New game</button><button class="btn" data-a="review">Review my moves</button></div>`;
      body.querySelectorAll('[data-l]').forEach(b => b.onclick = () => openLesson(b.dataset.l));
      body.querySelector('[data-a="new"]').onclick = openNewGame;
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
  $('ratingBtn').onclick = openProgress;
  $('openingBar').onclick = openOpening;
  $('flipBtn').onclick = () => { if (!G) return; G.flipped = !G.flipped; save(); sel = -1; renderBoard(); };
  $('undoBtn').onclick = () => {
    if (!G || !G.moves.some(m => m.by === 'you')) { toast('Nothing to take back'); return; }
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
  // expose for debugging/tests
  window.__coach = { get S() { return S; }, get G() { return G; }, newGame, undo, posAt,
    loadFen(fen, you) { G = S.game = { id: Date.now(), you, start: fen, moves: [], result: null, takebacks: 0, botRating: botRating(), flipped: false, evalW: 0 }; epoch++; resetWorker(); turn = null; renderAll(); next(); } };
})();
