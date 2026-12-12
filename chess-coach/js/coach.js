/* The coach: turns positions + engine lines into plain-English notes.
   Every point is {t: text (HTML allowed), c: lesson id, k: kind} — kind: good | warn | bad | info | tactic | threat. */
(function (G) {
  'use strict';
  const E = G.Engine;
  const { P, N, B, R, Q, K, VALUE, sqName } = E;
  const NAME = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
  const B_D = [17, 15, -17, -15], R_D = [16, -16, 1, -1];
  const FILE_NAMES = 'abcdefgh';

  const typ = (p, s) => p.b[s] & 7;
  const col = (p, s) => p.b[s] >> 3;
  const pdesc = (p, s) => NAME[typ(p, s)] + ' on ' + sqName(s);
  const b = s => '<b>' + s + '</b>';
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
    const Sub = you ? 'You' : 'The computer', sub = you ? 'you' : 'it';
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

    if (isMate) { pts.push(pt('Checkmate! The game is over.', 'mate-patterns', 'tactic')); return { pts, after, isMate }; }

    // --- what kind of move ---
    if (fl & E.F_CASTLE) {
      pts.push(pt(`${Sub} castled ${(to & 7) === 6 ? 'kingside' : 'queenside'}: the king is tucked away and the rook joins the game.`, 'castling', 'good'));
    } else if (capT) {
      const recap = after.see(to);
      const net = VALUE[capT] - recap;
      if (pr) { /* handled below */ }
      if (net >= 150 && recap === 0) pts.push(pt(`${Sub} won a free ${NAME[capT]}.`, 'hanging-pieces', 'good'));
      else if (net >= 150) pts.push(pt(`${Sub} won material: the ${NAME[capT]} is worth more than the ${NAME[t]} that took it.`, 'piece-values', 'good'));
      else if (Math.abs(VALUE[capT] - VALUE[t]) <= 40 && recap > 0) pts.push(pt(`${Sub} offered a trade: ${NAME[t]} for ${NAME[capT]}.`, 'trades', 'info'));
      else if (net < -60) pts.push(pt(`${Sub} took the ${NAME[capT]}, but the ${NAME[t]} can be taken back — that costs material unless there's a follow-up.`, 'piece-values', 'warn'));
      else pts.push(pt(`${Sub} captured the ${NAME[capT]} on ${sqName(to)}.`, 'trades', 'info'));
    }
    if (pr) pts.push(pt(`The pawn promotes to a ${NAME[pr]}!`, 'promotion', 'good'));

    if (!(fl & E.F_CASTLE) && fullmove <= 15) {
      const homeRank = us === 0 ? 0 : 7;
      if ((t === N || t === B) && (from >> 4) === homeRank) {
        let txt = `Develops the ${NAME[t]}`;
        if (t === N && ((to & 7) === 0 || (to & 7) === 7)) { pts.push(pt(`${txt}, but to the edge — "a knight on the rim is dim": it controls fewer squares there.`, 'knight-rim', you ? 'warn' : 'info')); }
        else if (t === B && [sqName(to)].some(x => ['g2', 'b2', 'g7', 'b7'].includes(x))) pts.push(pt(`${txt} on the long diagonal (fianchetto).`, 'fianchetto', 'good'));
        else pts.push(pt(`${txt} toward the center — good opening play.`, 'development', 'good'));
      }
      if (t === P) {
        const sn = sqName(to), f = to & 7;
        if (['d4', 'e4', 'd5', 'e5'].includes(sn) && !capT) pts.push(pt(`Grabs space in the center with the pawn.`, 'center', 'good'));
        else if (['c4', 'c5', 'f4', 'f5'].includes(sn) && !capT && fullmove <= 10) pts.push(pt(`Fights for the center from the side.`, 'center', 'info'));
        if (fullmove <= 8 && (sn === 'g3' || sn === 'b3' || sn === 'g6' || sn === 'b6')) pts.push(pt(`Prepares a fianchetto for the bishop.`, 'fianchetto', 'info'));
        else if (fullmove <= 8 && ['a3', 'a6', 'h3', 'h6'].includes(sn) && !capT) {
          const purpose = { a3: 'keeps Black pieces off b4', a6: 'keeps White pieces off b5', h3: 'stops a pin or attack with …Bg4 / …Ng4', h6: 'stops a pin or attack with Bg5 / Ng5' }[sn];
          pts.push(pt(`A small useful pawn move: it ${purpose}. Just don't let such moves delay your development.`, 'flank-pawns', 'info'));
        } else if (fullmove <= 8 && (f === 0 || f === 7 || f === 1 || f === 6) && und.length >= 2 && !capT)
          pts.push(pt(`An edge-pawn move this early doesn't help development. In the opening, prefer moves that bring out pieces or fight for the center.`, 'flank-pawns', 'warn'));
        if (fullmove <= 8 && f === 5 && !capT && (sn === 'f3' || sn === 'f6')) pts.push(pt(`Moving the f-pawn early weakens the king's diagonal (e1–h4 / e8–h5).`, 'king-safety', 'warn'));
      }
      if (t === Q && fullmove <= 7 && und.length >= 2 && !capT) pts.push(pt(you ? `The queen came out early. The computer can chase it with developing moves, and you lose time.` : `The computer brought its queen out early. Punish it: develop your pieces with tempo by attacking the queen.`, you ? 'early-queen' : 'queen-harassment', you ? 'warn' : 'good'));
      if (t !== P && t !== K && fullmove <= 10 && !capT && und.length >= 2 && ctx.movedBefore && ctx.movedBefore(from))
        pts.push(pt(`Moves the same piece twice while other pieces are still at home.`, 'same-piece-twice', 'warn'));
    }
    if (t === K && !(fl & E.F_CASTLE) && (pos.castle & (us === 0 ? 3 : 12)) && !pos.inCheck() && pos.pieces().length > 20)
      pts.push(pt(`The king moved, so ${sub} can no longer castle.`, 'castling', 'warn'));
    if (t === R) {
      const [w, bl] = filePawns(after, to & 7);
      if (!w && !bl) pts.push(pt(`Rook to the open ${FILE_NAMES[to & 7]}-file.`, 'open-files', 'good'));
      else if ((us === 0 && !w && bl) || (us === 1 && !bl && w)) pts.push(pt(`Rook to the half-open ${FILE_NAMES[to & 7]}-file.`, 'open-files', 'info'));
      const r7 = us === 0 ? 6 : 1;
      if ((to >> 4) === r7) pts.push(pt(`Rook on the 7th rank — it attacks pawns and boxes in the king.`, 'seventh-rank', 'good'));
    }
    if (t === N) {
      const r = to >> 4, enemyHalf = us === 0 ? r >= 4 : r <= 3;
      const pawnDef = after.attackers(to, us).some(s => typ(after, s) === P);
      if (enemyHalf && pawnDef && !pawnAttackable(after, to, them)) pts.push(pt(`The knight lands on an outpost on ${sqName(to)}: protected by a pawn and no enemy pawn can kick it.`, 'outposts', 'good'));
    }

    // --- tactics created by the move ---
    let tactic = null;
    if (isCheck) {
      // discovered / double check
      const checkers = after.attackers(after.ksq[them], us);
      const movedChecks = checkers.includes(to);
      if (checkers.length >= 2) { tactic = 'double-check'; pts.push(pt(`Double check! Only a king move can answer it.`, 'double-check', 'tactic')); }
      else if (!movedChecks) { tactic = 'discovered-attack'; pts.push(pt(`Discovered check: moving the ${NAME[t]} uncovered a check from the ${pdesc(after, checkers[0])}.`, 'discovered-attack', 'tactic')); }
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
      const names = bigTargets.map(x => x.king ? 'the king' : `the ${NAME[x.tt]} on ${sqName(x.s)}`);
      pts.push(pt(`Fork! The ${NAME[t]} attacks ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} at the same time.`, 'fork', 'tactic'));
    } else if (!tactic && !(isCheck && !bigTargets.some(x => !x.king))) {
      const nonKing = bigTargets.filter(x => !x.king);
      if (nonKing.length === 1) {
        const x = nonKing[0];
        if (x.tt === Q && fullmove <= 14) pts.push(pt(`Attacks the queen on ${sqName(x.s)} — the queen must move again (gaining time).`, 'queen-harassment', 'good'));
        else pts.push(pt(`Threatens the ${NAME[x.tt]} on ${sqName(x.s)}.`, 'checks-captures-threats', 'info'));
      } else if (nullAfter && !capT) {
        // a pawn that we now threaten to win (e.g. Ng5 hitting f7)
        for (const s of after.attacksFrom(to)) {
          const x = after.b[s];
          if (!x || (x >> 3) !== them || (x & 7) !== P) continue;
          if (pos.attacksFrom(from).includes(s)) continue;
          if (nullAfter.see(s) > 0) {
            const n = after.attackers(s, us).length;
            pts.push(pt(`Puts pressure on the pawn on ${sqName(s)}${n >= 2 ? ' (now attacked ' + n + ' times)' : ''} — threatening to win it.`, (sqName(s) === 'f7' || sqName(s) === 'f2') ? 'attacking-f7' : 'checks-captures-threats', 'info'));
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
                if (f2 === K && f1 !== P) { tactic = 'pin'; pts.push(pt(`Pin! The ${NAME[f1]} on ${sqName(first)} can't move — the king is behind it.`, 'pin', 'tactic')); }
                else if (f2 !== K && f1 !== K && VALUE[f2] > VALUE[f1] && f1 !== P && VALUE[f2] > VALUE[tt2]) { tactic = 'pin'; pts.push(pt(`Pins the ${NAME[f1]} on ${sqName(first)} to the ${NAME[f2]} behind it.`, 'pin', 'tactic')); }
                else if ((f1 === K || VALUE[f1] > VALUE[f2]) && f2 !== P && f1 !== P) { tactic = 'skewer'; pts.push(pt(`Skewer! The ${NAME[f1]} must move and the ${NAME[f2]} on ${sqName(s)} behind it falls.`, 'skewer', 'tactic')); }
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
          if (nullAfter.see(x) > 0) { tactic = 'discovered-attack'; pts.push(pt(`Discovered attack: the ${pdesc(after, s)} now hits the ${pdesc(after, x)}.`, 'discovered-attack', 'tactic')); break; }
        }
        if (tactic) break;
      }
    }
    // mate threat
    let mateThreat = null;
    if (nullAfter) {
      const mates = mateInOne(nullAfter);
      if (mates.length) { mateThreat = nullAfter.san(mates[0]); pts.push(pt(`Threatens mate with ${b(mateThreat)}!`, 'mate-patterns', 'threat')); }
    }

    // --- safety ---
    const movedHangs = after.see(to);
    if (movedHangs > 0 && !(fl & E.F_CASTLE)) {
      const v = typ(after, to);
      const cheapAtt = after.attackers(to, them).map(s => typ(after, s)).filter(x => VALUE[x] < VALUE[v]);
      if (!you) pts.push(pt(`Its ${NAME[v]} on ${sqName(to)} looks loose — check whether you can take it safely (or whether it's a trap).`, 'hanging-pieces', 'tactic'));
      else if (after.attackers(to, us).length === 0) pts.push(pt(`Careful: the ${NAME[v]} on ${sqName(to)} is undefended and can be taken.`, 'hanging-pieces', 'bad'));
      else if (cheapAtt.length) pts.push(pt(`The ${NAME[v]} on ${sqName(to)} can be taken by a cheaper ${NAME[cheapAtt[0]]}.`, 'hanging-pieces', 'bad'));
      else pts.push(pt(`The ${NAME[v]} on ${sqName(to)} is attacked more times than it's defended.`, 'hanging-pieces', 'bad'));
    }
    const nullBefore = pos.clone(); nullBefore.makeNull();
    const hangBefore = new Map(hangingSet(nullBefore, us).map(x => [x.s, x.g]));
    const hangAfter = hangingSet(after, us).filter(x => x.s !== to);
    for (const h of hangAfter) {
      if (!hangBefore.has(h.s) && h.g >= 100) { pts.push(pt(you ? `This leaves your ${pdesc(after, h.s)} en prise (it can be taken).` : `This leaves its ${pdesc(after, h.s)} loose — can you win it?`, 'hanging-pieces', you ? 'bad' : 'tactic')); break; }
    }
    if (hangBefore.has(from) && movedHangs <= 0 && !capT) pts.push(pt(`Rescues the ${NAME[t]} that was under attack.`, 'hanging-pieces', 'good'));
    else {
      for (const [s] of hangBefore) {
        if (s === from || !after.b[s] || (after.b[s] >> 3) !== us) continue;
        if (after.see(s) <= 0) { pts.push(pt(`Defends the ${pdesc(after, s)}, which was hanging.`, 'hanging-pieces', 'good')); break; }
      }
    }

    if (isCheck && !tactic && !pts.some(x => x.k === 'tactic')) pts.push(pt(`Gives check.`, 'check', 'info'));
    if (!pts.length) pts.push(pt(`A quiet move that improves the position.`, 'piece-activity', 'info'));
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
    const v = (cpWhite / 100).toFixed(1);
    return (cpWhite >= 0 ? '+' : '−') + Math.abs(v).toFixed(1);
  }
  function evalWords(cpYou) {
    const a = Math.abs(cpYou);
    if (a > 9000) return cpYou > 0 ? 'you have a forced mate' : 'the computer has a forced mate';
    if (a < 40) return 'the position is about equal';
    const who = cpYou > 0 ? 'you are' : 'the computer is';
    if (a < 110) return who + ' slightly better';
    if (a < 250) return who + ' better';
    if (a < 600) return who + ' clearly better';
    return who + ' winning';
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
    book: { label: 'Book move', sym: '📖', color: 'book' },
    best: { label: 'Best move', sym: '★', color: 'best' },
    excellent: { label: 'Excellent', sym: '!', color: 'good' },
    good: { label: 'Good', sym: '✓', color: 'good' },
    inaccuracy: { label: 'Inaccuracy', sym: '?!', color: 'inacc' },
    mistake: { label: 'Mistake', sym: '?', color: 'mistake' },
    blunder: { label: 'Blunder', sym: '??', color: 'blunder' }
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
        pts.push(pt(`This allows a forced mate: ${b(sanLine(moveLine.pvSan.slice(1), plyIndex + 1, 7))}.`, 'mate-patterns', 'bad'));
      } else if (reply) {
        const d = describeMove(after, reply, { who: 'it' });
        const tac = d.pts.find(x => x.k === 'tactic' || x.k === 'threat');
        const sw = pvSwing(pos, moveLine.pv, us, 6);
        let txt = `The computer can answer ${b(after.san(reply))}`;
        if (tac) txt += ` — ${tac.t.charAt(0).toLowerCase() + tac.t.slice(1)}`;
        else txt += '.';
        pts.push(pt(txt, tac ? tac.c : 'blunder-check', 'bad'));
        if (sw.delta <= -150) {
          const lost = Math.round(-sw.delta / 100);
          pts.push(pt(`After ${b(sanLine(moveLine.pvSan.slice(1), plyIndex + 1, 4))} you lose about ${lost} point${lost > 1 ? 's' : ''} of material.`, 'piece-values', 'bad'));
        }
      }
    }
    const bm = bestLine ? (bestLine.move || pos.parseUci(bestLine.uci)) : 0;
    if (bm && bm !== move) {
      const d = describeMove(pos, bm, { who: 'you' });
      const main = d.pts.find(x => x.k === 'tactic' || x.k === 'threat') || d.pts.find(x => x.k === 'good') || d.pts[0];
      let txt = `Better was ${b(bestLine.san)}`;
      if (main) txt += ': ' + main.t.charAt(0).toLowerCase() + main.t.slice(1);
      const sw = pvSwing(pos, bestLine.pv, us, 5);
      if (sw.delta >= 150 && !/won|Fork|Pin|Skewer|mate/i.test(txt)) txt += ` It wins material: ${b(sanLine(bestLine.pvSan, plyIndex, 5))}.`;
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
    if (sc > 9000) return { pt: pt(`⚠ Threat: the computer threatens ${b(san)} — ${mateIn(threatLine.score) === 1 ? 'that would be mate!' : 'leading to mate!'} Defend it.`, 'mate-patterns', 'threat'), move: threatLine.uci };
    let txt = `⚠ Threat: the computer wants to play ${b(san)}`;
    const capT = q.b[E.mTo(m)] & 7;
    if (tac) txt += ` (${tac.t.replace(/[.!]$/, '').toLowerCase()})`;
    else if (capT) txt += `, winning your ${NAME[capT]} on ${sqName(E.mTo(m))}`;
    txt += '. Deal with it before anything else.';
    return { pt: pt(txt, tac ? tac.c : 'blunder-check', 'threat'), move: threatLine.uci };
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
    const goodMoves = (ctx.lines || []).filter(l => l.exact && l.score >= (ctx.lines[0].score - 40)).map(l => l.move);

    if (!endgame && (und.length >= 1 || (!castledUs && full <= 12) || full <= 6)) {
      if (und.length) {
        const names = und.map(s => NAME[typ(pos, s)] + ' on ' + sqName(s));
        out.push(pt(`Opening goal: develop your ${names.length > 2 ? names.slice(0, 2).join(' and ') + ' (and the rest)' : names.join(' and ')}.`, 'development', 'info'));
      }
      if (!castledUs && (pos.castle & (us === 0 ? 3 : 12))) {
        const canNow = pos.legalMoves().some(m => E.mFlag(m) & E.F_CASTLE);
        out.push(pt(canNow ? `You can castle now — it makes your king safe and activates a rook.` : `Prepare to castle soon: clear the pieces between king and rook.`, 'castling', 'info'));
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
        if (hits.length) out.push(pt(`Their queen on ${sqName(qsq)} is exposed. Develop with tempo by attacking it — for example ${b(pos.san(hits[0]))}.`, 'queen-harassment', 'good'));
      }
      const center = ['d4', 'e4', 'd5', 'e5'].map(E.nameSq).filter(s => pos.b[s] === (P | (us << 3)));
      if (!center.length && full <= 6) out.push(pt(`Claim the center with a pawn (d- or e-pawn) or with pieces aimed at it.`, 'center', 'info'));
      if (out.length) return out.slice(0, 3);
    }

    if (endgame) {
      const kr = ourK >> 4, kf = ourK & 7;
      const backish = us === 0 ? kr <= 1 : kr >= 6;
      if (backish && queens === 0) out.push(pt(`Endgame: activate your king — march it toward the center and the pawns.`, 'king-activity', 'info'));
      const passers = passedPawns(pos, us), theirs = passedPawns(pos, them);
      if (passers.length) {
        const adv = passers.sort((a, c) => (us === 0 ? (c >> 4) - (a >> 4) : (a >> 4) - (c >> 4)))[0];
        out.push(pt(`You have a passed pawn on ${sqName(adv)}. Passed pawns must be pushed — support it with your king and rook (rook behind it).`, 'passed-pawn', 'good'));
      }
      if (theirs.length) out.push(pt(`Watch their passed pawn on ${sqName(theirs[0])}: blockade the square in front of it.`, 'passed-pawn', 'warn'));
      if (npThem === 0 && pos.pieces(them).length === 1) {
        if (pos.pieces(us).some(s => typ(pos, s) === Q)) out.push(pt(`Mate technique: use the queen to push the king to the edge, then bring your king. Avoid stalemate!`, 'kq-vs-k', 'info'));
        else if (pos.pieces(us).some(s => typ(pos, s) === R)) out.push(pt(`Mate technique: king and rook together push the enemy king to the edge.`, 'kr-vs-k', 'info'));
      }
      if (bal >= 200) out.push(pt(`You're ahead in material: trade pieces and push your extra pawns.`, 'when-ahead', 'good'));
      return out.slice(0, 3);
    }

    // ---- middlegame ----
    if (bal >= 250) out.push(pt(`You're ahead by about ${Math.round(bal / 100)} points. Simplify: trade pieces (not pawns) and keep your king safe.`, 'when-ahead', 'good'));
    else if (bal <= -250) out.push(pt(`You're behind in material. Avoid trades, keep pieces on and look for active counterplay against their king.`, 'when-behind', 'warn'));

    const ourWing = (ourK & 7) <= 2 ? 'q' : (ourK & 7) >= 5 ? 'k' : 'c';
    const theirWing = (theirK & 7) <= 2 ? 'q' : (theirK & 7) >= 5 ? 'k' : 'c';
    if (castledUs && castledThem && ourWing !== theirWing && ourWing !== 'c' && theirWing !== 'c') {
      const files = theirWing === 'k' ? 'f-, g- and h-pawns' : 'a-, b- and c-pawns';
      out.push(pt(`The kings are castled on opposite sides — it's a race! Throw your ${files} at their king to open lines.`, 'opposite-castling', 'info'));
    }
    if (!castledThem && (theirK & 7) >= 3 && (theirK & 7) <= 4 && full >= 9) {
      out.push(pt(`Their king is still in the center. Open the position (a central pawn break or an open file) and attack it before it escapes.`, 'attack-the-king', 'good'));
    }
    // pawn chain direction
    const chain = (castledUs && castledThem && ourWing !== theirWing) ? null : chainDirection(pos, us);
    if (chain) out.push(pt(`Your pawn chain (${chain.desc}) points to the ${chain.wing}. As is customary in this structure, play on the ${chain.wing}${chain.wing === 'kingside' ? ' (e.g. f-pawn push, pieces toward their king)' : ' (pawn break c4–c5 / …c5, rooks on the c-file)'}.`, 'pawn-chains', 'info'));
    // open files without our rooks
    const ourRooks = pos.pieces(us).filter(s => typ(pos, s) === R);
    for (let f = 0; f < 8 && ourRooks.length; f++) {
      const [w, bl] = filePawns(pos, f);
      if (!w && !bl && !ourRooks.some(s => (s & 7) === f)) { out.push(pt(`The ${FILE_NAMES[f]}-file is open. Put a rook on it.`, 'open-files', 'info')); break; }
    }
    // weak enemy pawns
    const weak = isolatedPawns(pos, them);
    if (weak.length && out.length < 3) out.push(pt(`Their pawn on ${sqName(weak[0])} is isolated — a long-term target. Blockade the square in front and attack it.`, 'isolated-pawn', 'info'));
    // outposts
    const op = outpostSquare(pos, us);
    if (op && out.length < 3) out.push(pt(`${sqName(op)} is a great outpost for a knight: protected by your pawn and no enemy pawn can attack it.`, 'outposts', 'info'));
    // king safety of our own king
    if (!castledUs && (ourK & 7) >= 3 && (ourK & 7) <= 4 && full >= 10) out.unshift(pt(`Your own king is still in the center. Castle or tuck it away before the center opens.`, 'king-safety', 'warn'));
    if (!out.length) out.push(pt(`No urgent tactics. Find your worst-placed piece and improve it, and look at checks, captures and threats for both sides.`, 'piece-activity', 'info'));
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

  const API = { describeMove, explainMistake, threatNote, planAdvice, classify, CLS, winPct, cpFromScore, mateIn, fmtEval, evalWords, dangerNow, freeTargets, pvSwing, sanLine, NAME, pdesc, materialBalance };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  G.Coach = API;
})(typeof self !== 'undefined' ? self : globalThis);
