/* The coach: turns positions + engine lines into notes in Hebrew.
   Every point is {t: text (HTML allowed), c: lesson id, k: kind} — kind: good | warn | bad | info | tactic | threat. */
(function (G) {
  'use strict';
  const E = G.Engine;
  const { P, N, B, R, Q, K, VALUE, sqName } = E;
  const NAME = ['', 'רגלי', 'פרש', 'רץ', 'צריח', 'מלכה', 'מלך'];
  const DEF = ['', 'הרגלי', 'הפרש', 'הרץ', 'הצריח', 'המלכה', 'המלך'];
  const g = (t, m, f) => (t === Q ? f : m); // gendered verb: queen is feminine
  const sqh = s => '<bdi>' + s + '</bdi>';
  const sq = s => sqh(sqName(s));
  const B_D = [17, 15, -17, -15], R_D = [16, -16, 1, -1];
  const FILE_NAMES = 'abcdefgh';

  const typ = (p, s) => p.b[s] & 7;
  const col = (p, s) => p.b[s] >> 3;
  const pdesc = (p, s) => DEF[typ(p, s)] + ' ב-' + sq(s);
  const b = s => '<b><bdi>' + s + '</bdi></b>';
  const pt = (t, c, k) => ({ t, c: c || null, k: k || 'info' });

  // ---------- small position helpers ----------
  function isHanging(p, s) { // piece on s (not side to move) can be won by side to move
    return p.see(s) > 0;
  }
  function hangingSet(p, color) { // pieces of `color` that the other side could win now (assumes other side to move)
    const out = [];
    for (const s of p.pieces(color)) { if (typ(p, s) === K) continue; const g = p.see(s); if (g > 0) out.push({ s, g }); }
    return out;
  }
  function withNull(p, fn) { // let the side NOT to move "move again" (threat check)
    if (p.inCheck()) return null;
    const q = p.clone(); q.makeNull();
    return fn(q);
  }
  function undevelopedMinors(p, c) {
    const home = c === 0 ? [1, 6, 2, 5] : [113, 118, 114, 117];
    const want = c === 0 ? [N, N, B, B] : [N, N, B, B];
    const out = [];
    home.forEach((s, i) => { if (p.b[s] === (want[i] | (c << 3))) out.push(s); });
    return out;
  }
  function hasCastled(p, c, sans, colorOfMove) {
    return sans.some((s, i) => colorOfMove(i) === c && s.startsWith('O-O'));
  }
  function filePawns(p, f) {
    let w = 0, bl = 0;
    for (let r = 0; r < 8; r++) { const x = p.b[r * 16 + f]; if (x === P) w++; else if (x === (P | 8)) bl++; }
    return [w, bl];
  }
  function mateInOne(p) { // moves for side to move that mate
    const out = [];
    for (const m of p.legalMoves()) { p.make(m); const mate = p.inCheck() && p.legalMoves().length === 0; p.unmake(); if (mate) out.push(m); }
    return out;
  }
  function materialBalance(p, c) { return p.material(c) - p.material(c ^ 1); }
  function pawnAttackable(p, s, byColor) { // can an enemy pawn of byColor ever attack square s?
    const f = s & 7, r = s >> 4;
    for (const ff of [f - 1, f + 1]) {
      if (ff < 0 || ff > 7) continue;
      for (let rr = 0; rr < 8; rr++) {
        if (p.b[rr * 16 + ff] !== (P | (byColor << 3))) continue;
        if (byColor === 1 && rr > r) return true; // black pawns move down
        if (byColor === 0 && rr < r) return true;
      }
    }
    return false;
  }

  // ---------- describe a move ----------
  /* ctx: { who: 'you'|'it', sans: moves before this one, ply: index of this move } */
  function describeMove(pos, m, ctx) {
    ctx = ctx || {};
    const you = ctx.who !== 'it';
    const us = pos.side, them = us ^ 1;
    const from = E.mFrom(m), to = E.mTo(m), fl = E.mFlag(m), pr = E.mPromo(m);
    const t = typ(pos, from);
    const capT = (fl & E.F_EP) ? P : (pos.b[to] & 7);
    const after = pos.clone(); after.make(m);
    const pts = [];
    const fullmove = pos.full;
    const und = undevelopedMinors(pos, us);
    const isCheck = after.inCheck();
    const isMate = isCheck && after.legalMoves().length === 0;

    if (isMate) { pts.push(pt('מט! המשחק נגמר.', 'mate-patterns', 'tactic')); return { pts, after, isMate }; }

    // --- what kind of move ---
    if (fl & E.F_CASTLE) {
      const wing = (to & 7) === 6 ? 'המלך' : 'המלכה';
      pts.push(pt(you ? `הצרחת לאגף ${wing}: המלך מוגן יותר והצריח נכנס למשחק.` : `המחשב הצריח לאגף ${wing}: המלך שלו מוגן והצריח נכנס למשחק.`, 'castling', 'good'));
    } else if (capT) {
      const recap = after.see(to);
      const net = VALUE[capT] - recap;
      if (pr) { /* handled below */ }
      const PV = [0, 1, 3, 3, 5, 9, 0];
      if (net >= 150 && recap === 0) pts.push(pt(you ? `זכית ב${NAME[capT]} בחינם.` : `המחשב זכה ב${NAME[capT]} בחינם.`, 'hanging-pieces', 'good'));
      else if (net >= 150) pts.push(pt(`${you ? 'זכית' : 'המחשב זכה'} בחומר: ${NAME[capT]} (${PV[capT]}) תמורת ${NAME[t]} (${PV[t]}).`, 'piece-values', 'good'));
      else if (Math.abs(VALUE[capT] - VALUE[t]) <= 40 && recap > 0) pts.push(pt(`${you ? 'הצעת' : 'המחשב הציע'} החלפה: ${NAME[t]} תמורת ${NAME[capT]}.`, 'trades', 'info'));
      else if (net < -60) pts.push(pt(you ? `לקחת ${NAME[capT]}, אבל אפשר להכות בחזרה את ${DEF[t]} שלך — זה עולה חומר, אלא אם יש המשך.` : `המחשב לקח ${NAME[capT]}, אבל אפשר להכות בחזרה — בדוק אם זו מתנה או מלכודת.`, 'piece-values', 'warn'));
      else pts.push(pt(`${you ? 'הכית' : 'המחשב הכה'} ${NAME[capT]} ב-${sq(to)}.`, 'trades', 'info'));
    }
    if (pr) pts.push(pt(`הרגלי מוכתר ל${NAME[pr]}!`, 'promotion', 'good'));

    if (!(fl & E.F_CASTLE) && fullmove <= 15) {
      const homeRank = us === 0 ? 0 : 7;
      if ((t === N || t === B) && (from >> 4) === homeRank) {
        const txt = `מפתח את ${DEF[t]}`;
        if (t === N && ((to & 7) === 0 || (to & 7) === 7)) { pts.push(pt(`${txt}, אבל לשוליים — "פרש בשוליים, פרש עצוב": שם הוא שולט בפחות משבצות.`, 'knight-rim', you ? 'warn' : 'info')); }
        else if (t === B && ['g2', 'b2', 'g7', 'b7'].includes(sqName(to))) pts.push(pt(`${txt} לאלכסון הארוך (פיאנקטו).`, 'fianchetto', 'good'));
        else pts.push(pt(`${txt} לכיוון המרכז — משחק פתיחה טוב.`, 'development', 'good'));
      }
      if (t === P) {
        const sn = sqName(to), f = to & 7;
        if (['d4', 'e4', 'd5', 'e5'].includes(sn) && !capT) pts.push(pt(`תופס מרחב במרכז עם הרגלי.`, 'center', 'good'));
        else if (['c4', 'c5', 'f4', 'f5'].includes(sn) && !capT && fullmove <= 10) pts.push(pt(`נלחם על המרכז מהצד.`, 'center', 'info'));
        if (fullmove <= 8 && (sn === 'g3' || sn === 'b3' || sn === 'g6' || sn === 'b6')) pts.push(pt(`מכין פיאנקטו לרץ.`, 'fianchetto', 'info'));
        else if (fullmove <= 8 && ['a3', 'a6', 'h3', 'h6'].includes(sn) && !capT) {
          const purpose = { a3: `מונע מהכלים השחורים את ${sqh('b4')}`, a6: `מונע מהכלים הלבנים את ${sqh('b5')}`, h3: `מונע ריתוק או התקפה עם ${sqh('…Bg4 / …Ng4')}`, h6: `מונע ריתוק או התקפה עם ${sqh('Bg5 / Ng5')}` }[sn];
          pts.push(pt(`מהלך רגלי קטן ושימושי: ${purpose}. רק אל תיתן למהלכים כאלה לעכב את הפיתוח.`, 'flank-pawns', 'info'));
        } else if (fullmove <= 8 && (f === 0 || f === 7 || f === 1 || f === 6) && und.length >= 2 && !capT)
          pts.push(pt(`מהלך רגלי בשוליים כל כך מוקדם לא עוזר לפיתוח. בפתיחה עדיף להוציא כלים או להילחם על המרכז.`, 'flank-pawns', 'warn'));
        if (fullmove <= 8 && f === 5 && !capT && (sn === 'f3' || sn === 'f6')) pts.push(pt(`הזזת רגלי f מוקדם מחלישה את האלכסון של המלך (${sqh('e1–h4 / e8–h5')}).`, 'king-safety', 'warn'));
      }
      if (t === Q && fullmove <= 7 && und.length >= 2 && !capT) pts.push(pt(you ? `המלכה יצאה מוקדם. המחשב יכול לרדוף אחריה עם מהלכי פיתוח, ואתה מפסיד זמן.` : `המחשב הוציא את המלכה מוקדם. נצל את זה: פתח כלים תוך כדי התקפה על המלכה.`, you ? 'early-queen' : 'queen-harassment', you ? 'warn' : 'good'));
      if (t !== P && t !== K && fullmove <= 10 && !capT && und.length >= 2 && ctx.movedBefore && ctx.movedBefore(from))
        pts.push(pt(`מזיז את אותו כלי פעמיים, בזמן שכלים אחרים עדיין בבית.`, 'same-piece-twice', 'warn'));
    }
    if (t === K && !(fl & E.F_CASTLE) && (pos.castle & (us === 0 ? 3 : 12)) && !pos.inCheck() && pos.pieces().length > 20)
      pts.push(pt(you ? `המלך זז, ולכן כבר לא תוכל להצריח.` : `המלך של המחשב זז — הוא כבר לא יוכל להצריח.`, 'castling', 'warn'));
    if (t === R) {
      const [w, bl] = filePawns(after, to & 7);
      if (!w && !bl) pts.push(pt(`צריח לטור ${sqh(FILE_NAMES[to & 7])} הפתוח.`, 'open-files', 'good'));
      else if ((us === 0 && !w && bl) || (us === 1 && !bl && w)) pts.push(pt(`צריח לטור ${sqh(FILE_NAMES[to & 7])} החצי-פתוח.`, 'open-files', 'info'));
      const r7 = us === 0 ? 6 : 1;
      if ((to >> 4) === r7) pts.push(pt(`צריח בשורה השביעית — תוקף רגלים וכולא את המלך.`, 'seventh-rank', 'good'));
    }
    if (t === N) {
      const r = to >> 4, enemyHalf = us === 0 ? r >= 4 : r <= 3;
      const pawnDef = after.attackers(to, us).some(s => typ(after, s) === P);
      if (enemyHalf && pawnDef && !pawnAttackable(after, to, them)) pts.push(pt(`הפרש נוחת על מוצב ב-${sq(to)}: מוגן על ידי רגלי, ואף רגלי יריב לא יכול לגרש אותו.`, 'outposts', 'good'));
    }

    // --- tactics created by the move ---
    let tactic = null;
    if (isCheck) {
      // discovered / double check
      const checkers = after.attackers(after.ksq[them], us);
      const movedChecks = checkers.includes(to);
      if (checkers.length >= 2) { tactic = 'double-check'; pts.push(pt(`שח כפול! רק מהלך מלך יכול לענות עליו.`, 'double-check', 'tactic')); }
      else if (!movedChecks) { tactic = 'discovered-attack'; pts.push(pt(`שח מגולה: הזזת ${DEF[t]} פתחה שח מ${pdesc(after, checkers[0])}.`, 'discovered-attack', 'tactic')); }
    }
    // targets attacked by the moved piece
    const targets = [];
    const nullAfter = after.inCheck() ? null : (() => { const q = after.clone(); q.makeNull(); return q; })();
    for (const s of after.attacksFrom(to)) {
      const x = after.b[s]; if (!x || (x >> 3) !== them) continue;
      const tt = x & 7;
      if (tt === K) { targets.push({ s, tt, king: true }); continue; }
      const wasAttacked = pos.attackers(s, us).includes(from) && t !== P ? true : false;
      if (wasAttacked) continue;
      // threatened = we could win it if it were our move
      let threatened;
      if (nullAfter) threatened = nullAfter.see(s) > 0 && VALUE[tt] >= 100;
      else threatened = VALUE[tt] > VALUE[t] || after.attackers(s, them).length === 0;
      if (threatened && tt !== P) targets.push({ s, tt });
      else if (threatened && tt === P && VALUE[tt] >= VALUE[t]) targets.push({ s, tt, pawn: true });
    }
    const bigTargets = targets.filter(x => !x.pawn);
    if (!tactic && bigTargets.length >= 2 && !(fl & E.F_CASTLE)) {
      tactic = 'fork';
      const names = bigTargets.map(x => x.king ? 'המלך' : `${DEF[x.tt]} ב-${sq(x.s)}`);
      pts.push(pt(`מזלג! ${DEF[t]} ${g(t, 'תוקף', 'תוקפת')} בבת אחת את ${names.join(' ואת ')}.`, 'fork', 'tactic'));
    } else if (!tactic && !(isCheck && !bigTargets.some(x => !x.king))) {
      const nonKing = bigTargets.filter(x => !x.king);
      if (nonKing.length === 1) {
        const x = nonKing[0];
        if (x.tt === Q && fullmove <= 14) pts.push(pt(`תוקף את המלכה ב-${sq(x.s)} — היא חייבת לזוז שוב (מרוויחים זמן).`, 'queen-harassment', 'good'));
        else pts.push(pt(`מאיים על ${DEF[x.tt]} ב-${sq(x.s)}.`, 'checks-captures-threats', 'info'));
      } else if (nullAfter && !capT) {
        // a pawn that we now threaten to win (e.g. Ng5 hitting f7)
        for (const s of after.attacksFrom(to)) {
          const x = after.b[s];
          if (!x || (x >> 3) !== them || (x & 7) !== P) continue;
          if (pos.attacksFrom(from).includes(s)) continue;
          if (nullAfter.see(s) > 0) {
            const n = after.attackers(s, us).length;
            pts.push(pt(`לוחץ על הרגלי ב-${sq(s)}${n >= 2 ? ' (מותקף עכשיו ' + n + ' פעמים)' : ''} — ומאיים לזכות בו.`, (sqName(s) === 'f7' || sqName(s) === 'f2') ? 'attacking-f7' : 'checks-captures-threats', 'info'));
            break;
          }
        }
      }
    }
    // pins & skewers by a sliding piece
    if (!tactic && (t === B || t === R || t === Q || pr === Q)) {
      const tt2 = pr || t;
      const dirs = tt2 === B ? B_D : tt2 === R ? R_D : B_D.concat(R_D);
      for (const d of dirs) {
        let s = to + d, first = -1;
        while (!(s & 0x88)) {
          const x = after.b[s];
          if (x) {
            if (first < 0) { if ((x >> 3) !== them) break; first = s; }
            else {
              if ((x >> 3) === them) {
                const f1 = after.b[first] & 7, f2 = x & 7;
                if (f2 === K && f1 !== P) { tactic = 'pin'; pts.push(pt(`ריתוק! ${DEF[f1]} ב-${sq(first)} ${g(f1, 'לא יכול', 'לא יכולה')} לזוז — המלך מאחור.`, 'pin', 'tactic')); }
                else if (f2 !== K && f1 !== K && VALUE[f2] > VALUE[f1] && f1 !== P && VALUE[f2] > VALUE[tt2]) { tactic = 'pin'; pts.push(pt(`ריתוק: ${DEF[f1]} ב-${sq(first)} מרותק אל ${DEF[f2]} שמאחור.`, 'pin', 'tactic')); }
                else if ((f1 === K || VALUE[f1] > VALUE[f2]) && f2 !== P && f1 !== P) { tactic = 'skewer'; pts.push(pt(`שיפוד! ${DEF[f1]} ${g(f1, 'חייב', 'חייבת')} לזוז, ו${DEF[f2]} ב-${sq(s)} שמאחור נופל.`, 'skewer', 'tactic')); }
              }
              break;
            }
          }
          s += d;
        }
        if (tactic) break;
      }
    }
    // discovered attacks (non-check)
    if (!tactic && nullAfter) {
      for (const s of after.pieces(us)) {
        if (s === to) continue;
        const st = typ(after, s); if (st !== B && st !== R && st !== Q) continue;
        const now = after.attacksFrom(s), before = pos.attacksFrom(s);
        for (const x of now) {
          if (before.includes(x)) continue;
          const v = after.b[x]; if (!v || (v >> 3) !== them || (v & 7) === P) continue;
          if (nullAfter.see(x) > 0) { tactic = 'discovered-attack'; pts.push(pt(`התקפה מגולה: ${pdesc(after, s)} ${g(st, 'תוקף', 'תוקפת')} עכשיו את ${pdesc(after, x)}.`, 'discovered-attack', 'tactic')); break; }
        }
        if (tactic) break;
      }
    }
    // mate threat
    let mateThreat = null;
    if (nullAfter) {
      const mates = mateInOne(nullAfter);
      if (mates.length) { mateThreat = nullAfter.san(mates[0]); pts.push(pt(`מאיים במט עם ${b(mateThreat)}!`, 'mate-patterns', 'threat')); }
    }

    // --- safety ---
    const movedHangs = after.see(to);
    if (movedHangs > 0 && !(fl & E.F_CASTLE)) {
      const v = typ(after, to);
      const cheapAtt = after.attackers(to, them).map(s => typ(after, s)).filter(x => VALUE[x] < VALUE[v]);
      if (!you) pts.push(pt(`${DEF[v]} של המחשב ב-${sq(to)} ${g(v, 'נראה חשוף', 'נראית חשופה')} — בדוק אם אפשר לקחת בבטחה (או שזו מלכודת).`, 'hanging-pieces', 'tactic'));
      else if (after.attackers(to, us).length === 0) pts.push(pt(`זהירות: ${DEF[v]} ב-${sq(to)} ${g(v, 'לא מוגן', 'לא מוגנת')}, ואפשר לקחת ${g(v, 'אותו', 'אותה')}.`, 'hanging-pieces', 'bad'));
      else if (cheapAtt.length) pts.push(pt(`${DEF[v]} ב-${sq(to)} ${g(v, 'יכול', 'יכולה')} להילקח על ידי ${NAME[cheapAtt[0]]} זול יותר.`, 'hanging-pieces', 'bad'));
      else pts.push(pt(`${DEF[v]} ב-${sq(to)} ${g(v, 'מותקף', 'מותקפת')} יותר פעמים ממה ש${g(v, 'הוא מוגן', 'היא מוגנת')}.`, 'hanging-pieces', 'bad'));
    }
    const nullBefore = pos.clone(); nullBefore.makeNull();
    const hangBefore = new Map(hangingSet(nullBefore, us).map(x => [x.s, x.g]));
    const hangAfter = hangingSet(after, us).filter(x => x.s !== to);
    for (const h of hangAfter) {
      if (!hangBefore.has(h.s) && h.g >= 100) { pts.push(pt(you ? `המהלך משאיר בלי הגנה מספקת את ${pdesc(after, h.s)} — אפשר לזכות בו.` : `המהלך משאיר חשוף את ${pdesc(after, h.s)} של המחשב — אתה יכול לזכות בו?`, 'hanging-pieces', you ? 'bad' : 'tactic')); break; }
    }
    if (hangBefore.has(from) && movedHangs <= 0 && !capT) pts.push(pt(`מציל את ${DEF[t]} ${g(t, 'שהיה', 'שהייתה')} תחת התקפה.`, 'hanging-pieces', 'good'));
    else {
      for (const [s] of hangBefore) {
        if (s === from || !after.b[s] || (after.b[s] >> 3) !== us) continue;
        if (after.see(s) <= 0) { pts.push(pt(`מגן על ${pdesc(after, s)}, ${g(typ(after, s), 'שהיה חשוף', 'שהייתה חשופה')}.`, 'hanging-pieces', 'good')); break; }
      }
    }

    if (isCheck && !tactic && !pts.some(x => x.k === 'tactic')) pts.push(pt(`נותן שח.`, 'check', 'info'));
    if (!pts.length) pts.push(pt(`מהלך שקט שמשפר את העמדה.`, 'piece-activity', 'info'));
    return { pts, after, isMate, tactic, mateThreat, isCheck };
  }

  // ---------- engine helpers ----------
  function winPct(cp) { return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1); }
  function cpFromScore(sc) { // clamp mate scores
    if (sc > E.MATE - 300) return 10000 - (E.MATE - sc);
    if (sc < -E.MATE + 300) return -10000 + (E.MATE + sc);
    return sc;
  }
  function mateIn(sc) { // moves to mate (positive = side to move mates)
    if (sc > E.MATE - 300) return Math.ceil((E.MATE - sc) / 2);
    if (sc < -E.MATE + 300) return -Math.ceil((E.MATE + sc) / 2);
    return 0;
  }
  function fmtEval(cpWhite) {
    const mi = Math.abs(cpWhite) > 9000 ? (cpWhite > 0 ? 1 : -1) : 0;
    if (mi) return (cpWhite > 0 ? '+' : '−') + 'M' + Math.max(1, Math.round((10000 - Math.abs(cpWhite)) / 2) || 1);
    const v = Math.abs(cpWhite / 100).toFixed(1);
    if (v === '0.0') return '0.0';
    return (cpWhite >= 0 ? '+' : '−') + v;
  }
  function evalWords(cpYou) {
    const a = Math.abs(cpYou);
    if (a > 9000) return cpYou > 0 ? 'יש לך מט כפוי' : 'למחשב יש מט כפוי';
    if (a < 40) return 'העמדה בערך שווה';
    const who = cpYou > 0 ? 'אתה' : 'המחשב';
    if (a < 110) return who + ' קצת יותר טוב';
    if (a < 250) return who + ' עדיף';
    if (a < 600) return who + ' עדיף בבירור';
    return who + ' מנצח';
  }

  // Classify a move by the change in winning chances (Lichess-like)
  function classify(bestCp, moveCp, isBest, inBook) {
    const loss = Math.max(0, winPct(bestCp) - winPct(moveCp));
    const acc = Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
    let k;
    if (inBook && loss < 6) k = 'book';
    else if (isBest || loss < 2) k = 'best';
    else if (loss < 5) k = 'excellent';
    else if (loss < 10) k = 'good';
    else if (loss < 18) k = 'inaccuracy';
    else if (loss < 30) k = 'mistake';
    else k = 'blunder';
    // missing a mate is at least a mistake
    if (bestCp > 9000 && moveCp < 9000 && !['mistake', 'blunder'].includes(k)) k = moveCp > 600 ? 'inaccuracy' : 'mistake';
    return { k, loss, acc };
  }
  const CLS = {
    book: { label: 'תיאוריה', sym: '📖', color: 'book' },
    best: { label: 'המהלך הטוב ביותר', sym: '★', color: 'best' },
    excellent: { label: 'מצוין', sym: '!', color: 'good' },
    good: { label: 'טוב', sym: '✓', color: 'good' },
    inaccuracy: { label: 'לא מדויק', sym: '?!', color: 'inacc' },
    mistake: { label: 'טעות', sym: '?', color: 'mistake' },
    blunder: { label: 'טעות חמורה', sym: '??', color: 'blunder' }
  };

  // Material swing along a principal variation (from `color`'s view)
  function pvSwing(pos, uciList, color, plies) {
    const q = pos.clone();
    const start = materialBalance(q, color);
    let n = 0, worst = 0, end = start;
    for (const u of uciList) {
      if (n >= plies) break;
      const m = q.parseUci(u); if (!m) break;
      q.make(m); n++;
      // only count at quiet-ish points (after the opponent replied)
      end = materialBalance(q, color);
    }
    return { delta: end - start, pos: q };
  }

  function sanLine(pvSan, startPly, maxN) {
    const out = [];
    let ply = startPly;
    for (let i = 0; i < pvSan.length && i < maxN; i++, ply++) {
      const num = Math.floor(ply / 2) + 1;
      if (ply % 2 === 0) out.push(num + '.' + pvSan[i]);
      else out.push(i === 0 ? num + '…' + pvSan[i] : pvSan[i]);
    }
    return out.join(' ');
  }

  // Why was this move bad? Uses the line after the move (opponent's best reply) and the better alternative.
  function explainMistake(pos, move, moveLine, bestLine, plyIndex) {
    const pts = [];
    const us = pos.side;
    const after = pos.clone(); after.make(move);
    if (moveLine && moveLine.pv.length > 1) {
      const reply = after.parseUci(moveLine.pv[1]);
      const mScore = -moveLine.score; // from opponent's view after our move... moveLine.score is from our view
      const mi = mateIn(moveLine.score);
      if (mi < 0) {
        pts.push(pt(`זה מאפשר מט כפוי: ${b(sanLine(moveLine.pvSan.slice(1), plyIndex + 1, 7))}.`, 'mate-patterns', 'bad'));
      } else if (reply) {
        const d = describeMove(after, reply, { who: 'it' });
        const tac = d.pts.find(x => x.k === 'tactic' || x.k === 'threat');
        const sw = pvSwing(pos, moveLine.pv, us, 6);
        let txt = `המחשב יכול לענות ${b(after.san(reply))}`;
        const capT = after.b[E.mTo(reply)] & 7;
        if (tac) txt += ` — ${tac.t}`;
        else if (capT) txt += ` ולוקח לך את ${pdesc(after, E.mTo(reply))}.`;
        else txt += '.';
        pts.push(pt(txt, tac ? tac.c : 'blunder-check', 'bad'));
        if (sw.delta <= -150) {
          const lost = Math.round(-sw.delta / 100);
          pts.push(pt(`אחרי ${b(sanLine(moveLine.pvSan.slice(1), plyIndex + 1, 4))} אתה מפסיד בערך ${lost === 1 ? 'נקודה אחת' : lost + ' נקודות'} של חומר.`, 'piece-values', 'bad'));
        }
      }
    }
    const bm = bestLine ? (bestLine.move || pos.parseUci(bestLine.uci)) : 0;
    if (bm && bm !== move) {
      const d = describeMove(pos, bm, { who: 'you' });
      const main = d.pts.find(x => x.k === 'tactic' || x.k === 'threat') || d.pts.find(x => x.k === 'good') || d.pts[0];
      let txt = `עדיף היה ${b(bestLine.san)}`;
      if (main) txt += ': ' + main.t;
      const sw = pvSwing(pos, bestLine.pv, us, 5);
      if (sw.delta >= 150 && !/זכית|מזלג|ריתוק|שיפוד|מט/.test(txt)) txt += ` זה זוכה בחומר: ${b(sanLine(bestLine.pvSan, plyIndex, 5))}.`;
      pts.push(pt(txt, main ? main.c : 'candidate-moves', 'info'));
    }
    return pts;
  }

  // Threat after the computer's move: what would it do if you "passed"?
  function threatNote(pos, threatLine, baseCpForThem) {
    if (!threatLine) return null;
    const q = pos.clone(); q.makeNull();
    const m = q.parseUci(threatLine.uci); if (!m) return null;
    const sc = cpFromScore(threatLine.score);
    const gain = sc - baseCpForThem;
    if (gain < 120 && sc < 9000) return null;
    const d = describeMove(q, m, { who: 'it' });
    const tac = d.pts.find(x => x.k === 'tactic' || x.k === 'threat');
    const san = q.san(m);
    if (sc > 9000) {
      const what = mateIn(threatLine.score) === 1 ? 'וזה מט!' : 'וזה מוביל למט!';
      return { pt: pt(`⚠ איום: המחשב מאיים ב-${b(san)} — ${what}`, 'mate-patterns', 'threat'), move: threatLine.uci, san, desc: what, c: 'mate-patterns' };
    }
    const capT = q.b[E.mTo(m)] & 7;
    let desc = '';
    if (tac) desc = tac.t.replace(/[.!]$/, '');
    else if (capT) desc = `לזכות ב${DEF[capT]} שלך ב-${sq(E.mTo(m))}`;
    const txt = `⚠ איום: המחשב רוצה לשחק ${b(san)}${desc ? ' (' + desc + ')' : ''}.`;
    return { pt: pt(txt, tac ? tac.c : 'blunder-check', 'threat'), move: threatLine.uci, san, desc, c: tac ? tac.c : 'blunder-check' };
  }

  // Which of your pieces are in danger right now (side to move = you)
  function dangerNow(pos) {
    const q = pos.clone();
    if (q.inCheck()) return [];
    q.makeNull();
    return hangingSet(q, pos.side).filter(h => h.g >= 100).map(h => ({ s: h.s, g: h.g, name: pdesc(pos, h.s) }));
  }
  // Free stuff for the side to move
  function freeTargets(pos) {
    return hangingSet(pos, pos.side ^ 1).filter(h => h.g >= 100).map(h => ({ s: h.s, g: h.g, name: pdesc(pos, h.s) }));
  }

  // ---------- plans & strategy ----------
  function planAdvice(pos, ctx) {
    const us = pos.side, them = us ^ 1;
    const out = [];
    const full = pos.full;
    const nonPawn = c => pos.pieces(c).filter(s => { const t = typ(pos, s); return t !== P && t !== K; }).reduce((a, s) => a + VALUE[typ(pos, s)], 0);
    const npUs = nonPawn(us), npThem = nonPawn(them);
    const queens = pos.pieces().filter(s => typ(pos, s) === Q).length;
    const endgame = (queens === 0 && npUs + npThem <= 2600) || npUs + npThem <= 1800;
    const und = undevelopedMinors(pos, us);
    const castledUs = ctx.castled(us), castledThem = ctx.castled(them);
    const ourK = pos.ksq[us], theirK = pos.ksq[them];
    const bal = materialBalance(pos, us);
    const goodMoves = (ctx.lines || []).filter(l => l.exact && l.score >= (ctx.lines[0].score - 40)).map(l => l.move || pos.parseUci(l.uci));

    if (!endgame && (und.length >= 1 || (!castledUs && full <= 12) || full <= 6)) {
      if (und.length) {
        const names = und.map(s => DEF[typ(pos, s)] + ' ב-' + sq(s));
        out.push(pt(`מטרת הפתיחה: לפתח את ${names.length > 2 ? names.slice(0, 2).join(' ואת ') + ' (ואת השאר)' : names.join(' ואת ')}.`, 'development', 'info'));
      }
      if (!castledUs && (pos.castle & (us === 0 ? 3 : 12))) {
        const canNow = pos.legalMoves().some(m => E.mFlag(m) & E.F_CASTLE);
        out.push(pt(canNow ? `אפשר להצריח עכשיו — המלך יהיה מוגן וצריח ייכנס למשחק.` : `התכונן להצריח בקרוב: פנה את הכלים שבין המלך לצריח.`, 'castling', 'info'));
      }
      // chase the early queen with tempo (only engine-approved moves)
      const qs = pos.pieces(them).filter(s => typ(pos, s) === Q);
      if (qs.length && full <= 12) {
        const qsq = qs[0];
        const hits = pos.legalMoves().filter(m => {
          const tp = typ(pos, E.mFrom(m)); if (tp === Q || tp === K || tp === P) return false;
          const a = pos.clone(); a.make(m);
          return a.attacksFrom(E.mTo(m)).includes(qsq) && a.see(E.mTo(m)) <= 0 && goodMoves.includes(m);
        });
        if (hits.length) out.push(pt(`המלכה של היריב ב-${sq(qsq)} חשופה. פתח כלים תוך כדי התקפה עליה — למשל ${b(pos.san(hits[0]))}.`, 'queen-harassment', 'good'));
      }
      const center = ['d4', 'e4', 'd5', 'e5'].map(E.nameSq).filter(s => pos.b[s] === (P | (us << 3)));
      if (!center.length && full <= 6) out.push(pt(`תפוס את המרכז עם רגלי (${sqh('d')} או ${sqh('e')}) או עם כלים שמכוונים אליו.`, 'center', 'info'));
      if (out.length) return out.slice(0, 3);
    }

    if (endgame) {
      const kr = ourK >> 4, kf = ourK & 7;
      const backish = us === 0 ? kr <= 1 : kr >= 6;
      if (backish && queens === 0) out.push(pt(`סיום: הפעל את המלך — הבא אותו למרכז ולרגלים.`, 'king-activity', 'info'));
      const passers = passedPawns(pos, us), theirs = passedPawns(pos, them);
      if (passers.length) {
        const adv = passers.sort((a, c) => (us === 0 ? (c >> 4) - (a >> 4) : (a >> 4) - (c >> 4)))[0];
        out.push(pt(`יש לך רגלי חופשי ב-${sq(adv)}. "רגלי חופשי צריך לדחוף" — תמוך בו עם המלך והצריח (צריח מאחוריו).`, 'passed-pawn', 'good'));
      }
      if (theirs.length) out.push(pt(`שים לב לרגלי החופשי של היריב ב-${sq(theirs[0])}: חסום את המשבצת שלפניו.`, 'passed-pawn', 'warn'));
      if (npThem === 0 && pos.pieces(them).length === 1) {
        if (pos.pieces(us).some(s => typ(pos, s) === Q)) out.push(pt(`טכניקת מט: דחוף עם המלכה את המלך לשוליים, ואז הבא את המלך שלך. היזהר מפט!`, 'kq-vs-k', 'info'));
        else if (pos.pieces(us).some(s => typ(pos, s) === R)) out.push(pt(`טכניקת מט: מלך וצריח ביחד דוחפים את מלך היריב לשוליים.`, 'kr-vs-k', 'info'));
      }
      if (bal >= 200) out.push(pt(`אתה מוביל בחומר: החלף כלים ודחוף את הרגלים העודפים.`, 'when-ahead', 'good'));
      return out.slice(0, 3);
    }

    // ---- middlegame ----
    if (bal >= 250) out.push(pt(`אתה מוביל בכ-${Math.round(bal / 100)} נקודות. פשט את העמדה: החלף כלים (לא רגלים) ושמור על המלך.`, 'when-ahead', 'good'));
    else if (bal <= -250) out.push(pt(`אתה בפיגור בחומר. הימנע מהחלפות, שמור כלים על הלוח וחפש משחק נגדי פעיל נגד המלך של היריב.`, 'when-behind', 'warn'));

    const ourWing = (ourK & 7) <= 2 ? 'q' : (ourK & 7) >= 5 ? 'k' : 'c';
    const theirWing = (theirK & 7) <= 2 ? 'q' : (theirK & 7) >= 5 ? 'k' : 'c';
    if (castledUs && castledThem && ourWing !== theirWing && ourWing !== 'c' && theirWing !== 'c') {
      const files = theirWing === 'k' ? sqh('f, g, h') : sqh('a, b, c');
      out.push(pt(`המלכים הצריחו לצדדים מנוגדים — זה מרוץ! זרוק את הרגלים ${files} לכיוון המלך של היריב כדי לפתוח קווים.`, 'opposite-castling', 'info'));
    }
    if (!castledThem && (theirK & 7) >= 3 && (theirK & 7) <= 4 && full >= 9) {
      out.push(pt(`המלך של היריב עדיין במרכז. פתח את העמדה (פריצת רגלי במרכז או טור פתוח) ותקוף אותו לפני שהוא בורח.`, 'attack-the-king', 'good'));
    }
    // pawn chain direction
    const chain = (castledUs && castledThem && ourWing !== theirWing) ? null : chainDirection(pos, us);
    if (chain) { const w = chain.wing === 'kingside' ? 'המלך' : 'המלכה'; out.push(pt(`שרשרת הרגלים שלך (${sqh(chain.desc)}) מצביעה לאגף ${w}. כמקובל במבנה הזה, שחק באגף ${w}${chain.wing === 'kingside' ? ` (דחיפת רגלי ${sqh('f')}, כלים לכיוון המלך של היריב)` : ` (פריצה עם ${sqh('c4–c5 / …c5')}, צריחים לטור ${sqh('c')})`}.`, 'pawn-chains', 'info')); }
    // open files without our rooks
    const ourRooks = pos.pieces(us).filter(s => typ(pos, s) === R);
    for (let f = 0; f < 8 && ourRooks.length; f++) {
      const [w, bl] = filePawns(pos, f);
      if (!w && !bl && !ourRooks.some(s => (s & 7) === f)) { out.push(pt(`טור ${sqh(FILE_NAMES[f])} פתוח. שים עליו צריח.`, 'open-files', 'info')); break; }
    }
    // weak enemy pawns
    const weak = isolatedPawns(pos, them);
    if (weak.length && out.length < 3) out.push(pt(`הרגלי של היריב ב-${sq(weak[0])} מבודד — מטרה לטווח ארוך. חסום את המשבצת שלפניו ותקוף אותו.`, 'isolated-pawn', 'info'));
    // outposts
    const op = outpostSquare(pos, us);
    if (op && out.length < 3) out.push(pt(`${sq(op)} הוא מוצב מצוין לפרש: מוגן על ידי הרגלי שלך, ואף רגלי יריב לא יכול לתקוף אותו.`, 'outposts', 'info'));
    // king safety of our own king
    if (!castledUs && (ourK & 7) >= 3 && (ourK & 7) <= 4 && full >= 10) out.unshift(pt(`המלך שלך עדיין במרכז. הצרח או הסתר אותו לפני שהמרכז נפתח.`, 'king-safety', 'warn'));
    if (!out.length) out.push(pt(`אין טקטיקה דחופה. מצא את הכלי הכי פחות פעיל שלך ושפר אותו, ובדוק שחים, הכאות ואיומים לשני הצדדים.`, 'piece-activity', 'info'));
    return out.slice(0, 3);
  }

  function passedPawns(pos, c) {
    const out = [];
    for (const s of pos.pieces(c)) {
      if (typ(pos, s) !== P) continue;
      const f = s & 7, r = s >> 4;
      let passed = true;
      for (let ff = Math.max(0, f - 1); ff <= Math.min(7, f + 1) && passed; ff++) {
        for (let rr = 0; rr < 8; rr++) {
          if (pos.b[rr * 16 + ff] !== (P | ((c ^ 1) << 3))) continue;
          if (c === 0 ? rr > r : rr < r) { passed = false; break; }
        }
      }
      if (passed) out.push(s);
    }
    return out;
  }
  function isolatedPawns(pos, c) {
    const files = new Array(8).fill(0);
    for (const s of pos.pieces(c)) if (typ(pos, s) === P) files[s & 7]++;
    const out = [];
    for (const s of pos.pieces(c)) {
      if (typ(pos, s) !== P) continue;
      const f = s & 7;
      if ((f === 0 || !files[f - 1]) && (f === 7 || !files[f + 1]) && f >= 2 && f <= 5) out.push(s);
    }
    return out;
  }
  function chainDirection(pos, c) {
    // pawn chains blocked by an enemy pawn: head = the advanced pawn, base = the pawn protecting it
    const dir = c === 0 ? 16 : -16;
    let best = null, bestScore = -1;
    for (const s of pos.pieces(c)) {
      if (typ(pos, s) !== P) continue;
      const f = s & 7; if (f < 2 || f > 5) continue;
      const r = s >> 4, adv = c === 0 ? r : 7 - r;
      if (adv < 3) continue;
      const front = s + dir;
      if ((front & 0x88) || pos.b[front] !== (P | ((c ^ 1) << 3))) continue;
      for (const k of [-1, 1]) {
        const base = s - dir + k;
        if ((base & 0x88) || pos.b[base] !== (P | (c << 3))) continue;
        const score = adv * 10 + (((base & 7) === 3 || (base & 7) === 4) ? 5 : 0);
        if (score > bestScore) { bestScore = score; best = { wing: (s & 7) > (base & 7) ? 'kingside' : 'queenside', desc: sqName(base) + '–' + sqName(s) }; }
      }
    }
    return best;
  }
  function outpostSquare(pos, c) {
    const them = c ^ 1;
    const cand = c === 0 ? ['c5', 'd5', 'e5', 'f5', 'd6', 'e6'] : ['c4', 'd4', 'e4', 'f4', 'd3', 'e3'];
    for (const n of cand) {
      const s = E.nameSq(n);
      if (pos.b[s] && (pos.b[s] >> 3) === c && typ(pos, s) === N) return null; // already occupied by our knight
      if (pos.b[s]) continue;
      const pawnDef = pos.attackers(s, c).some(x => typ(pos, x) === P);
      if (!pawnDef) continue;
      if (pawnAttackable(pos, s, them)) continue;
      if (!pos.pieces(c).some(x => typ(pos, x) === N)) return null;
      return s;
    }
    return null;
  }

  // ---------- strategy: what is going on in the position (for the "אסטרטגיה" tab) ----------
  /* ctx: { you, phase: 'open'|'mid'|'end', castled(c) } -> { phase, intro, material, you:[pt], them:[pt], plan:[pt] } */
  const PL = ['', 'רגלים', 'פרשים', 'רצים', 'צריחים', 'מלכות'];
  const ONE = ['', 'רגלי', 'פרש', 'רץ', 'צריח', 'מלכה'];
  function count(pos, c, t) { return pos.pieces(c).filter(s => typ(pos, s) === t).length; }
  function materialText(pos, you) {
    const bal = materialBalance(pos, you), items = [];
    for (const t of [Q, R, B, N, P]) {
      const d = count(pos, you, t) - count(pos, you ^ 1, t);
      if (d) items.push((Math.abs(d) === 1 ? (t === Q ? 'מלכה אחת' : ONE[t] + ' אחד') : Math.abs(d) + ' ' + PL[t]) + (d > 0 ? ' יותר' : ' פחות'));
    }
    if (!items.length) return pt('⚖ החומר שווה — לשניכם אותם כלים.', 'piece-values', 'info');
    const pts = Math.abs(Math.round(bal / 100));
    if (Math.abs(bal) < 60) return pt(`⚖ החומר בערך שווה (${items.join(', ')}).`, 'piece-values', 'info');
    return bal > 0 ? pt(`⚖ אתה מוביל בכ-${pts} ${pts === 1 ? 'נקודה' : 'נקודות'} חומר (${items.join(', ')}).`, 'when-ahead', 'good')
      : pt(`⚖ אתה בפיגור של כ-${pts} ${pts === 1 ? 'נקודה' : 'נקודות'} חומר (${items.join(', ')}).`, 'when-behind', 'warn');
  }
  function shieldMissing(pos, c) {
    const k = pos.ksq[c], kf = k & 7, kr = k >> 4, dir = c === 0 ? 1 : -1;
    let miss = 0;
    for (let f = Math.max(0, kf - 1); f <= Math.min(7, kf + 1); f++) {
      let ok = false;
      for (const dr of [1, 2]) { const r = kr + dir * dr; if (r >= 0 && r <= 7 && pos.b[r * 16 + f] === (P | (c << 3))) ok = true; }
      if (!ok) miss++;
    }
    return miss;
  }
  function mobility(pos, s) { const c = col(pos, s); return pos.attacksFrom(s).filter(x => !pos.b[x] || col(pos, x) !== c).length; }
  function doubledFiles(pos, c) { const out = []; for (let f = 0; f < 8; f++) { const [w, bl] = filePawns(pos, f); if ((c === 0 ? w : bl) >= 2) out.push(f); } return out; }
  const centerDist = s => { const f = s & 7, r = s >> 4; return Math.max(Math.abs(f - 3.5), Math.abs(r - 3.5)) - 0.5; };
  function sideFacts(pos, c, ctx, me) {
    const out = [], ph = ctx.phase, them = c ^ 1;
    const who = me ? '' : 'אצל היריב: ';
    const castled = ctx.castled(c), k = pos.ksq[c], kCenter = (k & 7) >= 3 && (k & 7) <= 4;
    const canCastle = !!(pos.castle & (c === 0 ? 3 : 12));
    const queensOn = count(pos, them, Q) > 0;
    if (ph === 'open') {
      const und = undevelopedMinors(pos, c).length;
      out.push(pt(`${who}${4 - und} מתוך 4 הפרשים והרצים ${me ? 'שלך ' : ''}כבר בחוץ${und ? ` — עוד ${und} בבית` : ' — פיתוח מלא'}.`, 'development', und === 0 ? 'good' : und >= 3 && pos.full >= 6 ? 'warn' : 'info'));
      if (castled) out.push(pt(`${who}המלך כבר הצריח ומוגן.`, 'castling', 'good'));
      else if (canCastle) out.push(pt(`${who}המלך עוד לא הצריח${me ? ' — כדאי לתכנן את ההצרחה בקרוב' : ''}.`, 'castling', me && pos.full >= 8 ? 'warn' : 'info'));
      else if (kCenter) out.push(pt(`${who}המלך איבד את זכות ההצרחה ונשאר במרכז — ${me ? 'שמור עליו' : 'זו הזדמנות לפתוח קווים אליו'}.`, 'king-safety', me ? 'warn' : 'good'));
      const center = ['d4', 'e4', 'd5', 'e5'].map(E.nameSq).filter(x => pos.b[x] === (P | (c << 3)));
      out.push(pt(center.length ? `${who}רגלי במרכז: ${center.map(x => sq(x)).join(', ')}.` : `${who}אין רגלי במרכז (${sqh('d4/e4/d5/e5')}).`, 'center', center.length ? 'info' : me ? 'warn' : 'info'));
      const qs = pos.pieces(c).filter(x => typ(pos, x) === Q), home = c === 0 ? E.nameSq('d1') : E.nameSq('d8');
      if (qs.length && qs[0] !== home && und >= 2 && pos.full <= 10) out.push(pt(`${who}המלכה יצאה מוקדם, לפני הפרשים והרצים — אפשר לתקוף אותה ולהרוויח זמן.`, 'early-queen', me ? 'warn' : 'good'));
      return out;
    }
    if (ph === 'mid') {
      const miss = shieldMissing(pos, c);
      if (!castled && kCenter) out.push(pt(`${who}המלך עדיין במרכז${me ? ' — זה מסוכן באמצע המשחק' : ' — מטרה להתקפה'}.`, 'king-safety', me ? 'warn' : 'good'));
      else if (miss >= 2 && queensOn) out.push(pt(`${who}מגן הרגלים לפני המלך נחלש (חסרים ${miss} רגלים) — המלך חשוף יותר.`, 'king-safety', me ? 'warn' : 'good'));
      else out.push(pt(`${who}המלך מוגן היטב מאחורי הרגלים.`, 'king-safety', me ? 'good' : 'info'));
      const iso = isolatedPawns(pos, c), dbl = doubledFiles(pos, c), pass = passedPawns(pos, c);
      if (pass.length) out.push(pt(`${who}רגלי חופשי ב-${pass.map(x => sq(x)).join(', ')} — אין רגלי יריב שיכול לעצור אותו.`, 'passed-pawn', me ? 'good' : 'warn'));
      if (iso.length) out.push(pt(`${who}רגלי מבודד ב-${sq(iso[0])} — חולשה לטווח ארוך.`, 'isolated-pawn', me ? 'warn' : 'good'));
      if (dbl.length) out.push(pt(`${who}רגלים כפולים בטור ${sqh(FILE_NAMES[dbl[0]])}.`, 'doubled-pawns', me ? 'warn' : 'info'));
      if (count(pos, c, B) === 2 && count(pos, them, B) < 2) out.push(pt(`${who}זוג הרצים — יתרון קטן בעמדות פתוחות.`, 'bishop-pair', me ? 'good' : 'info'));
      const rooks = pos.pieces(c).filter(x => typ(pos, x) === R);
      const open = []; for (let f = 0; f < 8; f++) { const [w, bl] = filePawns(pos, f); if (!w && !bl) open.push(f); }
      const onOpen = rooks.filter(x => open.includes(x & 7));
      if (onOpen.length) out.push(pt(`${who}צריח בטור פתוח (${sqh(FILE_NAMES[onOpen[0] & 7])}) — פעיל מאוד.`, 'open-files', me ? 'good' : 'warn'));
      else if (open.length && rooks.length && me) out.push(pt(`טור ${sqh(FILE_NAMES[open[0]])} פתוח ואין עליו צריח שלך עדיין.`, 'open-files', 'info'));
      if (me) {
        const pcs = pos.pieces(c).filter(x => [N, B, R].includes(typ(pos, x)));
        if (pcs.length >= 2) {
          const mob = pcs.map(x => ({ x, m: mobility(pos, x) })).sort((a, b2) => a.m - b2.m);
          if (mob[0].m <= 3) out.push(pt(`הכלי הכי פחות פעיל שלך: ${pdesc(pos, mob[0].x)} (${mob[0].m === 0 ? 'אין לו לאן לזוז' : mob[0].m === 1 ? 'רק משבצת אחת' : 'רק ' + mob[0].m + ' משבצות'}). מצא לו משבצת טובה יותר.`, 'piece-activity', 'warn'));
          const best = mob[mob.length - 1]; if (best.m >= 8) out.push(pt(`הכלי הכי פעיל שלך: ${pdesc(pos, best.x)} (${best.m} משבצות).`, 'piece-activity', 'good'));
        }
      }
      return out;
    }
    // endgame
    const kd = centerDist(k), kdT = centerDist(pos.ksq[them]);
    out.push(pt(kd <= 1 ? `${who}המלך פעיל, קרוב למרכז.` : `${who}המלך רחוק מהמרכז${me ? ' — בסיום המלך הוא כלי תוקף: הבא אותו קדימה' : ''}.`, 'king-activity', kd <= 1 ? (me ? 'good' : 'info') : me ? 'warn' : 'good'));
    const pass = passedPawns(pos, c);
    if (pass.length) {
      const rookBehind = pass.some(x => pos.pieces(c).some(r => typ(pos, r) === R && (r & 7) === (x & 7) && (c === 0 ? (r >> 4) < (x >> 4) : (r >> 4) > (x >> 4))));
      out.push(pt(`${who}רגלי חופשי ב-${pass.map(x => sq(x)).join(', ')}${rookBehind ? ', והצריח תומך בו מאחור' : ''}.`, rookBehind ? 'rook-behind-passer' : 'passed-pawn', me ? 'good' : 'warn'));
    }
    const wing = (lo, hi, cc) => pos.pieces(cc).filter(x => typ(pos, x) === P && (x & 7) >= lo && (x & 7) <= hi).length;
    for (const [lo, hi, nm] of [[0, 2, 'המלכה'], [5, 7, 'המלך']]) {
      if (wing(lo, hi, c) > wing(lo, hi, them)) { out.push(pt(`${who}רוב רגלים באגף ${nm} (${wing(lo, hi, c)} מול ${wing(lo, hi, them)}) — אפשר ליצור שם רגלי חופשי.`, 'pawn-majority', me ? 'good' : 'warn')); break; }
    }
    if (me && kdT + 1 < kd) out.push(pt(`המלך של היריב פעיל יותר משלך — זה חשוב מאוד בסיום.`, 'king-activity', 'warn'));
    return out;
  }
  // ---------- imbalances (after Silman): what is different between the two sides ----------
  function sideScores(pos, c, ctx) {
    const them = c ^ 1, k = pos.ksq[c], kCenter = (k & 7) >= 3 && (k & 7) <= 4;
    const castled = ctx.castled(c), queens = count(pos, them, Q) > 0;
    const dev = (4 - undevelopedMinors(pos, c).length) + (castled ? 1 : 0);
    const kingRisk = (queens ? 1 : 0.5) * ((!castled && kCenter && pos.full >= 8 ? 2 : 0) + shieldMissing(pos, c));
    const weak = isolatedPawns(pos, c).length + doubledFiles(pos, c).length, pass = passedPawns(pos, c).length;
    let space = 0; for (const s of pos.pieces(c)) if (typ(pos, s) === P) { const r = s >> 4, f = s & 7; if ((c === 0 ? r >= 4 : r <= 3) && f >= 1 && f <= 6) space++; }
    let minor = count(pos, c, B) === 2 ? 1 : 0;
    for (const s of pos.pieces(c)) if (typ(pos, s) === B) {
      const sc = ((s & 7) + (s >> 4)) & 1; let own = 0;
      for (const x of pos.pieces(c)) if (typ(pos, x) === P && (((x & 7) + (x >> 4)) & 1) === sc && (x & 7) >= 2 && (x & 7) <= 5 && (x >> 4) >= 2 && (x >> 4) <= 5) own++;
      if (own >= 3) minor -= 1;
    }
    let lines = 0;
    for (const s of pos.pieces(c)) if (typ(pos, s) === R || typ(pos, s) === Q) { const [w, bl] = filePawns(pos, s & 7); if (!(c === 0 ? w : bl)) lines += (w || bl) ? 1 : 2; }
    let act = 0; for (const s of pos.pieces(c)) if ([N, B, R, Q].includes(typ(pos, s))) act += mobility(pos, s);
    return { dev, kingRisk, weak, pass, space, minor, lines, act };
  }
  function imbalances(pos, ctx) {
    const you = ctx.you, A = sideScores(pos, you, ctx), Bs = sideScores(pos, you ^ 1, ctx), rows = [];
    const row = (label, who, t, c) => rows.push({ label, who, t, c });
    const bal = materialBalance(pos, you);
    row('חומר', Math.abs(bal) < 60 ? 0 : Math.sign(bal), Math.abs(bal) < 60 ? 'שווה' : `${bal > 0 ? 'לך' : 'ליריב'} יש בערך ${Math.abs(Math.round(bal / 100))} ${Math.abs(Math.round(bal / 100)) === 1 ? 'נקודה' : 'נקודות'} יותר`, bal > 0 ? 'when-ahead' : 'when-behind');
    if (ctx.phase !== 'end') {
      const d = A.dev - Bs.dev;
      row('פיתוח', Math.abs(d) < 1 ? 0 : Math.sign(d), `פיתחת ${A.dev - (ctx.castled(you) ? 1 : 0)}/4 כלים${ctx.castled(you) ? ' והצרחת' : ''} · היריב ${Bs.dev - (ctx.castled(you ^ 1) ? 1 : 0)}/4${ctx.castled(you ^ 1) ? ' והצריח' : ''}`, 'development');
      const kr = Bs.kingRisk - A.kingRisk;
      row('בטיחות המלך', Math.abs(kr) < 1 ? 0 : Math.sign(kr), Math.abs(kr) < 1 ? 'שני המלכים מוגנים בערך באותה מידה' : kr > 0 ? 'המלך של היריב חשוף יותר' : 'המלך שלך חשוף יותר', 'king-safety');
    } else {
      const kd = centerDist(pos.ksq[you ^ 1]) - centerDist(pos.ksq[you]);
      row('המלך בסיום', Math.abs(kd) < 1 ? 0 : Math.sign(kd), Math.abs(kd) < 1 ? 'שני המלכים פעילים בערך באותה מידה' : kd > 0 ? 'המלך שלך פעיל יותר' : 'המלך של היריב פעיל יותר', 'king-activity');
    }
    const ps = (A.pass * 2 - A.weak) - (Bs.pass * 2 - Bs.weak);
    row('מבנה הרגלים', Math.abs(ps) < 1 ? 0 : Math.sign(ps), [A.pass ? `לך ${A.pass === 1 ? 'רגלי חופשי' : A.pass + ' רגלים חופשיים'}` : '', Bs.pass ? `ליריב ${Bs.pass === 1 ? 'רגלי חופשי' : Bs.pass + ' רגלים חופשיים'}` : '', A.weak ? `לך ${A.weak === 1 ? 'חולשה אחת' : A.weak + ' חולשות'} (מבודד/כפול)` : '', Bs.weak ? `ליריב ${Bs.weak === 1 ? 'חולשה אחת' : Bs.weak + ' חולשות'}` : ''].filter(Boolean).join(' · ') || 'בריא אצל שניכם', 'passed-pawn');
    const sp = A.space - Bs.space;
    row('מרחב', Math.abs(sp) < 2 ? 0 : Math.sign(sp), Math.abs(sp) < 2 ? 'בערך שווה' : sp > 0 ? 'הרגלים שלך תופסים יותר שטח — יותר מקום לכלים שלך' : 'ליריב יותר שטח — הכלים שלך צפופים יותר', 'space');
    const mn = A.minor - Bs.minor;
    row('רצים ופרשים', mn === 0 ? 0 : Math.sign(mn), mn === 0 ? 'אין הבדל משמעותי' : (A.minor > Bs.minor ? (count(pos, you, B) === 2 && count(pos, you ^ 1, B) < 2 ? 'יש לך את זוג הרצים' : 'לרץ של היריב חסום מאחורי הרגלים שלו') : (count(pos, you ^ 1, B) === 2 && count(pos, you, B) < 2 ? 'ליריב זוג הרצים' : 'אחד הרצים שלך "רע" — חסום מאחורי הרגלים שלך')), 'good-bad-bishop');
    const ln = A.lines - Bs.lines;
    row('טורים פתוחים', Math.abs(ln) < 1 ? 0 : Math.sign(ln), Math.abs(ln) < 1 ? 'אין הבדל' : ln > 0 ? 'הצריחים/המלכה שלך על טורים פתוחים' : 'הצריחים של היריב תפסו טורים פתוחים', 'open-files');
    const ac = A.act - Bs.act, rel = ac / Math.max(10, A.act + Bs.act);
    if (A.act + Bs.act >= 8) row('פעילות הכלים', Math.abs(rel) < 0.08 ? 0 : Math.sign(ac), `לכלים שלך ${A.act} משבצות זמינות · ליריב ${Bs.act}`, 'piece-activity');
    return { rows, A, B: Bs };
  }
  // pawn moves that touch an enemy pawn: the usual ways to open the position
  function pawnBreaks(pos) {
    const us = pos.side, out = [];
    for (const m of pos.legalMoves()) {
      if (typ(pos, E.mFrom(m)) !== P || (E.mFlag(m) & E.F_CAP)) continue;
      const to = E.mTo(m), dir = us === 0 ? 16 : -16;
      if ([dir - 1, dir + 1].some(d => { const x = to + d; return !(x & 0x88) && pos.b[x] === (P | ((us ^ 1) << 3)); })) out.push(pos.san(m));
    }
    return out.slice(0, 3);
  }
  function oneLinePlan(I, ctx, plan) {
    const r = k => I.rows.find(x => x.label === k) || { who: 0 };
    if (r('חומר').who > 0 && I.A && materialGap(I) >= 2) return 'אתה מוביל בחומר — החלף כלים (לא רגלים), פשט את העמדה והגע לסיום.';
    if (r('חומר').who < 0 && materialGap(I) >= 2) return 'אתה בפיגור בחומר — הימנע מהחלפות וחפש התקפה או משחק פעיל.';
    if (r('בטיחות המלך').who < 0) return 'קודם כל בטיחות: שמור על המלך שלך (הצרחה, רגלים לפניו) לפני שאתה תוקף.';
    if (r('פיתוח').who < 0 && ctx.phase === 'open') return 'אתה בפיגור בפיתוח — הוצא את הכלים והצרח לפני כל דבר אחר.';
    if (r('בטיחות המלך').who > 0) return 'המלך של היריב חשוף יותר — הבא כלים לכיוונו ופתח אליו קווים.';
    if (ctx.phase === 'end') return r('מבנה הרגלים').who > 0 ? 'דחוף את הרגלי החופשי ותמוך בו עם המלך (וצריח מאחוריו, אם יש).' : 'הפעל את המלך וצור רגלי חופשי — בסיום זה מה שמכריע.';
    if (r('מבנה הרגלים').who > 0) return 'למבנה הרגלים שלך יתרון — תקוף את החולשות של היריב או דחוף את הרגלי החופשי.';
    if (r('מרחב').who > 0) return 'יש לך יותר מרחב — הגבל את הכלים של היריב והכן פריצת רגלי.';
    if (r('פעילות הכלים').who < 0) return 'הכלים של היריב פעילים יותר — שפר את הכלי הכי פחות פעיל שלך.';
    return plan && plan[0] ? plan[0].t.replace(/<[^>]+>/g, '') : 'העמדה מאוזנת — שפר את הכלי הכי פחות פעיל ובדוק בכל מהלך שחים, הכאות ואיומים.';
  }
  function materialGap(I) { const t = I.rows[0].t.match(/(\d+)/); return t ? +t[1] : 0; }

  function strategy(pos, ctx) {
    const you = ctx.you;
    const INTRO = {
      open: pt('📍 <b>שלב הפתיחה.</b> המטרות: לפתח פרשים ורצים, לשלוט במרכז ולהצריח. לא להוציא את המלכה מוקדם ולא להזיז את אותו כלי פעמיים בלי סיבה.', 'development', 'info'),
      mid: pt('📍 <b>אמצע המשחק.</b> עכשיו צריך תוכנית: איפה לשחק (לפי מבנה הרגלים ואיפה המלכים), איזה כלי לשפר, ואיזו חולשה של היריב לתקוף. ובכל מהלך — לבדוק טקטיקה.', 'plans-which-side', 'info'),
      end: pt('📍 <b>שלב הסיום.</b> המלך הופך לכלי תוקף, רגלי חופשי שווה זהב, ופחות כלים = כל מהלך של רגלי חשוב. מחשבים יותר, ממהרים פחות.', 'king-activity', 'info')
    };
    let mine = pos;
    if (pos.side !== you) { if (pos.inCheck()) mine = null; else { mine = pos.clone(); mine.makeNull(); } }
    const plan = mine ? planAdvice(mine, { castled: ctx.castled, lines: [] }) : [];
    const imb = imbalances(pos, ctx);
    const breaks = mine && ctx.phase !== 'end' ? pawnBreaks(mine) : [];
    return { phase: ctx.phase, intro: INTRO[ctx.phase], material: materialText(pos, you), you: sideFacts(pos, you, ctx, true), them: sideFacts(pos, you ^ 1, ctx, false), plan, imb: imb.rows, breaks, line: oneLinePlan(imb, ctx, plan) };
  }

  const API = { strategy, describeMove, explainMistake, threatNote, planAdvice, classify, CLS, winPct, cpFromScore, mateIn, fmtEval, evalWords, dangerNow, freeTargets, pvSwing, sanLine, NAME, DEF, pdesc, materialBalance, sqh };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  G.Coach = API;
})(typeof self !== 'undefined' ? self : globalThis);
