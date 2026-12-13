/* The teacher's memory: turns finished games into a picture of the player —
   openings by color, strong and weak phases, what you notice (threats, tactics),
   what comes naturally, recurring mistakes, and what to work on next. Pure functions (testable in node). */
(function (G) {
  'use strict';
  const GOOD = ['book', 'best', 'excellent', 'good'], BAD = ['mistake', 'blunder'];
  const PHASES = ['open', 'mid', 'end'];
  const PHASE_NAME = { open: 'פתיחה', mid: 'משחק אמצע', end: 'סיום' };
  const PHASE_LESSONS = { open: ['development', 'center', 'opening-repertoire'], mid: ['plans-which-side', 'piece-activity', 'checks-captures-threats'], end: ['king-activity', 'passed-pawn', 'opposition'] };
  // Good habits worth naming when they come up often
  const HABITS = { development: 'פיתוח כלים', castling: 'הצרחה בזמן', center: 'שליטה במרכז', fork: 'מזלגות', pin: 'ריתוקים', skewer: 'שיפודים', 'discovered-attack': 'התקפות מגולות', 'hanging-pieces': 'שמירה על הכלים ולקיחת חומר חופשי', 'open-files': 'צריחים בטורים פתוחים', outposts: 'נקודות משען לפרשים', 'passed-pawn': 'רגלים חופשיים', 'king-activity': 'הפעלת המלך בסיום', trades: 'החלפות בזמן הנכון', 'mate-patterns': 'לסגור מט', 'queen-harassment': 'רדיפה אחרי מלכת היריב', 'attack-the-king': 'התקפה על המלך', gambits: 'הקרבות נכונות' };

  // One finished game -> compact record. `game` = {you, moves:[{san, by, note}], result}, `Book` = opening book API.
  function record(game, Book, result) {
    const sans = game.moves.map(m => m.san);
    const op = Book.identify(sans);
    let bookLeft = null;
    for (let i = 1; i <= sans.length; i++) if (!Book.inBook(sans.slice(0, i))) { bookLeft = Math.floor((i - 1) / 2) + 1; break; }
    const ph = { open: [0, 0, 0], mid: [0, 0, 0], end: [0, 0, 0] }; // [moves, accuracy sum, mistakes]
    const thr = [0, 0], tac = [0, 0], bad = {}, good = {}, missedMotifs = {};
    const pt = { open: [{}, {}], mid: [{}, {}], end: [{}, {}] }; // per phase: [good tags, bad tags]
    let hints = 0, firstErr = null, nMoves = 0;
    game.moves.forEach((m, i) => {
      if (m.by !== 'you' || !m.note) return;
      const n = m.note; nMoves++;
      const p = PHASES.includes(n.phase) ? n.phase : 'mid';
      ph[p][0]++; ph[p][1] += n.acc || 0;
      if (BAD.includes(n.cls)) { ph[p][2]++; if (firstErr == null) firstErr = Math.floor(i / 2) + 1; }
      hints += n.hints || 0;
      const f = n.flags || {};
      if (f.threat === 'seen') thr[0]++; else if (f.threat === 'missed') thr[1]++;
      if (f.tactic === 'found') tac[0]++; else if (f.tactic === 'missed') { tac[1]++; if (f.motif) missedMotifs[f.motif] = (missedMotifs[f.motif] || 0) + 1; }
      if (BAD.includes(n.cls)) {
        const tags = new Set((n.why || []).concat((n.pts || []).filter(x => x.k === 'bad'), (n.aware || []).filter(x => x.k !== 'good')).map(x => x.c).filter(Boolean));
        tags.forEach(c => { bad[c] = (bad[c] || 0) + 1; pt[p][1][c] = (pt[p][1][c] || 0) + 1; });
      }
      if (GOOD.includes(n.cls)) {
        const tags = new Set((n.pts || []).concat(n.aware || []).filter(x => x.k === 'good' || x.k === 'tactic').map(x => x.c).filter(Boolean));
        tags.forEach(c => { good[c] = (good[c] || 0) + 1; pt[p][0][c] = (pt[p][0][c] || 0) + 1; });
      }
    });
    return { you: game.you, r: result, op: op ? op.n : null, f: op ? op.f : null, first: sans[0] || null, reply: sans[1] || null, n: nMoves, ph, thr, tac, hints, bad, good, missedMotifs, bookLeft, firstErr, pt };
  }

  const pct = (a, b) => (b ? Math.round(100 * a / b) : null);
  const scoreOf = r => (r === 'win' ? 1 : r === 'draw' ? 0.5 : 0);
  function addTo(map, k, v) { map[k] = (map[k] || 0) + v; }

  // All records -> profile. `L` = lessons map (for titles).
  function build(games, L) {
    const recs = games.filter(g => g.x).map(g => Object.assign({ r: g.r, d: g.d, acc: g.acc }, g.x));
    const P = { n: recs.length, color: [{ n: 0, s: 0 }, { n: 0, s: 0 }], white: [], black: {}, phases: {}, thr: [0, 0], tac: [0, 0], hints: 0, moves: 0, good: {}, bad: {}, motifs: {}, strengths: [], weaknesses: [], work: [] };
    const ph = { open: [0, 0, 0], mid: [0, 0, 0], end: [0, 0, 0] };
    const pt = { open: [{}, {}], mid: [{}, {}], end: [{}, {}] };
    const opsW = {}, opsB = {};
    let firstErrSum = 0, firstErrN = 0;
    for (const r of recs) {
      const s = scoreOf(r.r);
      P.color[r.you].n++; P.color[r.you].s += s;
      PHASES.forEach(p => { for (let k = 0; k < 3; k++) ph[p][k] += r.ph[p][k]; if (r.pt) for (let j = 0; j < 2; j++) for (const c in r.pt[p][j]) addTo(pt[p][j], c, r.pt[p][j][c]); });
      P.thr[0] += r.thr[0]; P.thr[1] += r.thr[1]; P.tac[0] += r.tac[0]; P.tac[1] += r.tac[1];
      P.hints += r.hints; P.moves += r.n;
      for (const k in r.good) addTo(P.good, k, r.good[k]);
      for (const k in r.bad) addTo(P.bad, k, r.bad[k]);
      for (const k in r.missedMotifs || {}) addTo(P.motifs, k, r.missedMotifs[k]);
      if (r.firstErr != null) { firstErrSum += r.firstErr; firstErrN++; }
      const openAcc = r.ph.open[0] ? r.ph.open[1] / r.ph.open[0] : null;
      const name = r.op || 'פתיחה ללא שם';
      const grp = r.you === 0 ? opsW : opsB;
      const bucket = grp[r.first || '?'] = grp[r.first || '?'] || {};
      const o = bucket[name] = bucket[name] || { name, f: r.f, n: 0, s: 0, acc: 0, accN: 0, left: 0, leftN: 0 };
      o.n++; o.s += s; if (openAcc != null) { o.acc += openAcc; o.accN++; } if (r.bookLeft) { o.left += r.bookLeft; o.leftN++; }
    }
    const finish = o => ({ name: o.name, f: o.f, n: o.n, score: pct(o.s, o.n), acc: o.accN ? Math.round(o.acc / o.accN) : null, left: o.leftN ? Math.round(o.left / o.leftN) : null });
    P.white = {};
    for (const k in opsW) P.white[k] = Object.values(opsW[k]).map(finish).sort((a, b) => b.n - a.n);
    for (const k in opsB) P.black[k] = Object.values(opsB[k]).map(finish).sort((a, b) => b.n - a.n);
    const topTags = m => Object.entries(m).filter(([k]) => L[k]).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, v]) => ({ c: k, n: v }));
    PHASES.forEach(p => { const [n, a, e] = ph[p]; P.phases[p] = { n, acc: n ? Math.round(a / n) : null, err10: n ? Math.round(100 * e / n) / 10 : null, good: topTags(pt[p][0]), bad: topTags(pt[p][1]) }; });
    P.hpm = P.moves ? P.hints / P.moves : 0;
    P.firstErr = firstErrN ? Math.round(firstErrSum / firstErrN) : null;
    const T = id => (L[id] ? L[id].t : id);
    const top = (map, min) => Object.entries(map).filter(([k, v]) => v >= min && L[k]).sort((a, b) => b[1] - a[1]);

    // ---- strengths ("what comes naturally") ----
    const S = P.strengths, W = P.weaknesses;
    const phs = PHASES.filter(p => P.phases[p].n >= 5);
    if (phs.length >= 2) {
      const best = phs.reduce((a, b) => (P.phases[b].acc > P.phases[a].acc ? b : a));
      const worst = phs.reduce((a, b) => (P.phases[b].acc < P.phases[a].acc ? b : a));
      if (P.phases[best].acc - P.phases[worst].acc >= 4) {
        S.push({ t: `השלב החזק שלך הוא ה<b>${PHASE_NAME[best]}</b> (דיוק ${P.phases[best].acc}%).`, c: PHASE_LESSONS[best][0] });
        W.push({ t: `השלב החלש יחסית: ה<b>${PHASE_NAME[worst]}</b> (דיוק ${P.phases[worst].acc}%, ${P.phases[worst].err10} טעויות לכל 10 מהלכים).`, c: PHASE_LESSONS[worst][0] });
      }
    }
    const thrT = P.thr[0] + P.thr[1], tacT = P.tac[0] + P.tac[1];
    const thrSeen = pct(P.thr[0], thrT), tacFound = pct(P.tac[0], tacT);
    if (thrT >= 4 && thrSeen >= 70) S.push({ t: `אתה מזהה טוב איומים של היריב: ${P.thr[0]} מתוך ${thrT} (${thrSeen}%).`, c: 'blunder-check' });
    if (thrT >= 3 && thrSeen < 60) W.push({ t: `איומים של היריב: זיהית ${P.thr[0]} מתוך ${thrT} (${thrSeen}%).`, c: 'blunder-check' });
    if (tacT >= 3 && tacFound >= 60) S.push({ t: `יש לך עין טקטית: מצאת ${P.tac[0]} מתוך ${tacT} הזדמנויות (${tacFound}%).`, c: 'checks-captures-threats' });
    if (tacT >= 3 && tacFound < 50) W.push({ t: `הזדמנויות טקטיות: מצאת ${P.tac[0]} מתוך ${tacT} (${tacFound}%).`, c: 'checks-captures-threats' });
    top(P.good, 3).filter(([k]) => HABITS[k]).slice(0, 3).forEach(([k, v]) => S.push({ t: `<b>${HABITS[k]}</b> — הופיע ב-${v} מהמהלכים הטובים שלך.`, c: k }));
    top(P.bad, 2).slice(0, 3).forEach(([k, v]) => W.push({ t: `<b>${T(k)}</b> — הופיע ב-${v} מהטעויות שלך.`, c: k }));
    const col = P.color.map(c => (c.n ? pct(c.s, c.n) : null));
    if (P.color[0].n >= 3 && P.color[1].n >= 3 && Math.abs(col[0] - col[1]) >= 20) {
      const bw = col[0] > col[1] ? 0 : 1;
      S.push({ t: `אתה מצליח יותר כ<b>${bw ? 'שחור' : 'לבן'}</b> (${col[bw]}% מהנקודות מול ${col[1 - bw]}%).`, c: bw ? 'op-e4' : 'opening-repertoire' });
    }
    const allOps = [].concat(...Object.values(P.white), ...Object.values(P.black)).filter(o => o.n >= 2 && o.name !== 'פתיחה ללא שם');
    const bestOp = allOps.filter(o => o.score >= 60).sort((a, b) => b.score - a.score)[0];
    const worstOp = allOps.filter(o => o.score <= 35).sort((a, b) => a.score - b.score)[0];
    if (bestOp) S.push({ t: `פתיחה שעובדת לך: <b>${bestOp.name}</b> (${bestOp.score}% מהנקודות ב-${bestOp.n} משחקים).`, c: bestOp.f });
    if (worstOp) W.push({ t: `פתיחה שלא הולכת לך: <b>${worstOp.name}</b> (${worstOp.score}% ב-${worstOp.n} משחקים).`, c: worstOp.f });

    // ---- what to work on (ranked) ----
    const work = [];
    if (thrT >= 3 && thrSeen < 70) work.push({ k: 'threats', w: (100 - thrSeen) + 20, title: 'לראות מה היריב מאיים', why: `פספסת ${P.thr[1]} מתוך ${thrT} איומים של המחשב.`, todo: 'לפני כל מהלך שאל: על מה המהלך האחרון שלו תוקף? מה הוא רוצה לעשות עכשיו?', ls: ['blunder-check', 'hanging-pieces'], tip: 'במשחקים שלך פספסת לא מעט איומים — לפני הכול: מה המחשב מאיים?' });
    if (tacT >= 3 && tacFound < 60) {
      const mot = top(P.motifs, 1)[0];
      work.push({ k: 'tactics', w: (100 - tacFound), title: 'למצוא את הטקטיקה', why: `החמצת ${P.tac[1]} מתוך ${tacT} הזדמנויות לזכות בחומר או לתת מט${mot ? ` (הכי הרבה: ${T(mot[0])})` : ''}.`, todo: 'בכל מהלך סרוק קודם את השחים, ההכאות והאיומים שלך — לפני מהלכים שקטים.', ls: ['checks-captures-threats'].concat(mot ? [mot[0]] : ['fork']), tip: 'אתה נוטה להחמיץ טקטיקות — חפש קודם שחים, הכאות ואיומים שלך.' });
    }
    const tb = top(P.bad, 2).find(([k]) => !['blunder-check', 'checks-captures-threats'].includes(k));
    if (tb && !['blunder-check', 'checks-captures-threats'].includes(tb[0])) work.push({ k: 'tag', w: 40 + tb[1] * 8, title: T(tb[0]), why: `הנושא הזה חוזר ב-${tb[1]} מהטעויות שלך.`, todo: 'קרא את השיעור, ובמשחק הבא שים לב במיוחד לרגעים כאלה.', ls: [tb[0]].concat((L[tb[0]] && L[tb[0]].rel || []).slice(0, 1)), tip: `שים לב לדפוס שחוזר אצלך: ${T(tb[0])}.` });
    if (phs.length >= 2) {
      const worst = phs.reduce((a, b) => (P.phases[b].acc < P.phases[a].acc ? b : a));
      const others = phs.filter(p => p !== worst).map(p => P.phases[p].acc);
      const gap = Math.max(...others) - P.phases[worst].acc;
      if (gap >= 5) work.push({ k: 'phase-' + worst, phase: worst, w: Math.min(70, 30 + gap * 1.5), title: `לשפר את ה${PHASE_NAME[worst]}`, why: `הדיוק שלך ב${PHASE_NAME[worst]} (${P.phases[worst].acc}%) נמוך מבשאר המשחק.`, todo: worst === 'open' ? 'פתח כלים מהר, הצרח מוקדם, ואל תזיז את אותו כלי פעמיים.' : worst === 'mid' ? 'כשאין טקטיקה: שפר את הכלי הכי גרוע ובנה תוכנית לפי מבנה הרגלים.' : 'בסיום: הבא את המלך למרכז ודחוף רגלים חופשיים.', ls: PHASE_LESSONS[worst], tip: worst === 'end' ? 'בסיום אתה פחות מדויק — הפעל את המלך וספור טמפו.' : worst === 'open' ? 'בפתיחה אתה פחות מדויק — פיתוח, מרכז, הצרחה.' : 'במשחק האמצע — חשוב על תוכנית: איזה כלי הכי פחות פעיל?' });
    }
    if (worstOp) work.push({ k: 'opening', w: 35, title: `להבין את ${worstOp.name}`, why: `השגת רק ${worstOp.score}% מהנקודות ב-${worstOp.n} משחקים בפתיחה הזאת.`, todo: 'קרא את הרעיונות והתוכניות של הפתיחה ונסה אותה שוב.', ls: [worstOp.f].filter(Boolean), tip: null });
    if (P.moves >= 20 && P.hpm > 0.7) work.push({ k: 'hints', w: 25 + P.hpm * 10, title: 'לחשוב לבד לפני רמז', why: `בממוצע ${P.hpm.toFixed(1)} רמזים לכל מהלך.`, todo: 'נסה לעבור על שלוש השאלות לפני שאתה מבקש רמז.', ls: ['thinking-process', 'candidate-moves'], tip: null });
    P.work = work.sort((a, b) => b.w - a.w).slice(0, 3);
    return P;
  }

  const API = { record, build, PHASE_NAME, PHASE_LESSONS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  G.Profile = API;
})(typeof self !== 'undefined' ? self : globalThis);
