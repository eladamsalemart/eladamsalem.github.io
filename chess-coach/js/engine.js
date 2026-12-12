/* Chess Coach engine — rules (0x88 board) + alpha-beta search.
   Runs both on the page (rules, SAN, helpers for the coach) and in a Web Worker (search).
   Square index: rank*16 + file, rank 0 = rank 1, file 0 = a. Piece = type | color<<3. */
(function (G) {
  'use strict';
  const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
  const FILES = 'abcdefgh';
  const TYPE_CH = ' pnbrqk';
  const VALUE = [0, 100, 320, 330, 500, 900, 0];
  const N_D = [33, 31, 18, 14, -33, -31, -18, -14];
  const B_D = [17, 15, -17, -15];
  const R_D = [16, -16, 1, -1];
  const K_D = [17, 15, -17, -15, 16, -16, 1, -1];

  const sqName = s => FILES[s & 7] + ((s >> 4) + 1);
  const nameSq = n => (parseInt(n[1], 10) - 1) * 16 + FILES.indexOf(n[0]);
  const fileOf = s => s & 7, rankOf = s => s >> 4;

  const mv = (from, to, promo, flag) => from | (to << 7) | (promo << 14) | (flag << 17);
  const mFrom = m => m & 127, mTo = m => (m >> 7) & 127, mPromo = m => (m >> 14) & 7, mFlag = m => m >> 17;
  const F_CAP = 1, F_EP = 2, F_CASTLE = 4, F_DOUBLE = 8;

  // ---- Zobrist (deterministic xorshift) ----
  let seed = 0x2545F491;
  function rnd() { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; }
  const ZL = new Int32Array(16 * 128), ZH = new Int32Array(16 * 128);
  for (let i = 0; i < 16 * 128; i++) { ZL[i] = rnd(); ZH[i] = rnd(); }
  const ZCL = new Int32Array(16), ZCH = new Int32Array(16);
  for (let i = 0; i < 16; i++) { ZCL[i] = rnd(); ZCH[i] = rnd(); }
  const ZEL = new Int32Array(128), ZEH = new Int32Array(128);
  for (let i = 0; i < 128; i++) { ZEL[i] = rnd(); ZEH[i] = rnd(); }
  const ZSL = rnd(), ZSH = rnd();

  const CASTLE_MASK = new Int8Array(128).fill(15);
  CASTLE_MASK[0] = 15 & ~2; CASTLE_MASK[7] = 15 & ~1; CASTLE_MASK[4] = 15 & ~3;
  CASTLE_MASK[112] = 15 & ~8; CASTLE_MASK[119] = 15 & ~4; CASTLE_MASK[116] = 15 & ~12;

  const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  function Pos(fen) {
    this.b = new Int8Array(128);
    this.side = 0; this.castle = 0; this.ep = -1; this.half = 0; this.full = 1;
    this.ksq = [4, 116]; this.hl = 0; this.hh = 0;
    this.stack = []; this.hist = [];
    this.setFen(fen || START_FEN);
  }
  const PP = Pos.prototype;

  PP.setFen = function (fen) {
    const parts = fen.trim().split(/\s+/);
    this.b.fill(0);
    let r = 7, f = 0;
    for (const ch of parts[0]) {
      if (ch === '/') { r--; f = 0; continue; }
      if (ch >= '1' && ch <= '8') { f += +ch; continue; }
      const lower = ch.toLowerCase();
      const t = TYPE_CH.indexOf(lower);
      const c = ch === lower ? 1 : 0;
      const sq = r * 16 + f;
      this.b[sq] = t | (c << 3);
      if (t === K) this.ksq[c] = sq;
      f++;
    }
    this.side = parts[1] === 'b' ? 1 : 0;
    const cs = parts[2] || '-';
    this.castle = (cs.includes('K') ? 1 : 0) | (cs.includes('Q') ? 2 : 0) | (cs.includes('k') ? 4 : 0) | (cs.includes('q') ? 8 : 0);
    this.ep = parts[3] && parts[3] !== '-' ? nameSq(parts[3]) : -1;
    this.half = parseInt(parts[4] || '0', 10) || 0;
    this.full = parseInt(parts[5] || '1', 10) || 1;
    this.stack = []; this.computeHash(); this.hist = [this.hl];
  };

  PP.computeHash = function () {
    let l = 0, h = 0;
    for (let s = 0; s < 128; s++) { if (s & 0x88) { s += 7; continue; } const p = this.b[s]; if (p) { l ^= ZL[p * 128 + s]; h ^= ZH[p * 128 + s]; } }
    l ^= ZCL[this.castle]; h ^= ZCH[this.castle];
    if (this.ep >= 0) { l ^= ZEL[this.ep]; h ^= ZEH[this.ep]; }
    if (this.side) { l ^= ZSL; h ^= ZSH; }
    this.hl = l; this.hh = h;
  };

  PP.fen = function () {
    let out = '';
    for (let r = 7; r >= 0; r--) {
      let e = 0;
      for (let f = 0; f < 8; f++) {
        const p = this.b[r * 16 + f];
        if (!p) { e++; continue; }
        if (e) { out += e; e = 0; }
        const ch = TYPE_CH[p & 7];
        out += (p >> 3) ? ch : ch.toUpperCase();
      }
      if (e) out += e;
      if (r) out += '/';
    }
    let cs = (this.castle & 1 ? 'K' : '') + (this.castle & 2 ? 'Q' : '') + (this.castle & 4 ? 'k' : '') + (this.castle & 8 ? 'q' : '');
    return out + ' ' + (this.side ? 'b' : 'w') + ' ' + (cs || '-') + ' ' + (this.ep >= 0 ? sqName(this.ep) : '-') + ' ' + this.half + ' ' + this.full;
  };

  PP.clone = function () {
    const p = Object.create(PP);
    p.b = new Int8Array(this.b); p.side = this.side; p.castle = this.castle; p.ep = this.ep;
    p.half = this.half; p.full = this.full; p.ksq = this.ksq.slice(); p.hl = this.hl; p.hh = this.hh;
    p.stack = []; p.hist = this.hist.slice();
    return p;
  };

  PP.attacked = function (sq, by) {
    const b = this.b; let s;
    if (by === 0) {
      s = sq - 15; if (!(s & 0x88) && b[s] === 1) return true;
      s = sq - 17; if (!(s & 0x88) && b[s] === 1) return true;
    } else {
      s = sq + 15; if (!(s & 0x88) && b[s] === 9) return true;
      s = sq + 17; if (!(s & 0x88) && b[s] === 9) return true;
    }
    const kn = N | (by << 3), kg = K | (by << 3), bi = B | (by << 3), ro = R | (by << 3), qu = Q | (by << 3);
    for (let i = 0; i < 8; i++) { s = sq + N_D[i]; if (!(s & 0x88) && b[s] === kn) return true; }
    for (let i = 0; i < 8; i++) { s = sq + K_D[i]; if (!(s & 0x88) && b[s] === kg) return true; }
    for (let i = 0; i < 4; i++) {
      const d = B_D[i]; s = sq + d;
      while (!(s & 0x88)) { const p = b[s]; if (p) { if (p === bi || p === qu) return true; break; } s += d; }
    }
    for (let i = 0; i < 4; i++) {
      const d = R_D[i]; s = sq + d;
      while (!(s & 0x88)) { const p = b[s]; if (p) { if (p === ro || p === qu) return true; break; } s += d; }
    }
    return false;
  };

  PP.inCheck = function (side) { if (side === undefined) side = this.side; return this.attacked(this.ksq[side], side ^ 1); };

  PP.gen = function (out, capsOnly) {
    const b = this.b, us = this.side, them = us ^ 1;
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      const pc = b[sq];
      if (!pc || (pc >> 3) !== us) continue;
      const t = pc & 7;
      if (t === P) {
        const dir = us === 0 ? 16 : -16, r = sq >> 4;
        const startR = us === 0 ? 1 : 6, promoR = us === 0 ? 6 : 1;
        for (let k = -1; k <= 1; k += 2) {
          const c = sq + dir + k;
          if (c & 0x88) continue;
          const tp = b[c];
          if (tp && (tp >> 3) === them) {
            if (r === promoR) { out.push(mv(sq, c, Q, F_CAP), mv(sq, c, N, F_CAP)); if (!capsOnly) out.push(mv(sq, c, R, F_CAP), mv(sq, c, B, F_CAP)); }
            else out.push(mv(sq, c, 0, F_CAP));
          } else if (c === this.ep) out.push(mv(sq, c, 0, F_CAP | F_EP));
        }
        const to = sq + dir;
        if (!b[to]) {
          if (r === promoR) { out.push(mv(sq, to, Q, 0)); if (!capsOnly) out.push(mv(sq, to, N, 0), mv(sq, to, R, 0), mv(sq, to, B, 0)); }
          else if (!capsOnly) {
            out.push(mv(sq, to, 0, 0));
            if (r === startR && !b[to + dir]) out.push(mv(sq, to + dir, 0, F_DOUBLE));
          }
        }
      } else if (t === N || t === K) {
        const D = t === N ? N_D : K_D;
        for (let i = 0; i < 8; i++) {
          const to = sq + D[i]; if (to & 0x88) continue;
          const tp = b[to];
          if (!tp) { if (!capsOnly) out.push(mv(sq, to, 0, 0)); }
          else if ((tp >> 3) === them) out.push(mv(sq, to, 0, F_CAP));
        }
      } else {
        const D = t === B ? B_D : t === R ? R_D : K_D;
        for (let i = 0; i < D.length; i++) {
          const d = D[i]; let to = sq + d;
          while (!(to & 0x88)) {
            const tp = b[to];
            if (!tp) { if (!capsOnly) out.push(mv(sq, to, 0, 0)); }
            else { if ((tp >> 3) === them) out.push(mv(sq, to, 0, F_CAP)); break; }
            to += d;
          }
        }
      }
    }
    if (!capsOnly) {
      const c = this.castle;
      if (us === 0) {
        if ((c & 1) && b[4] === 6 && b[7] === 4 && !b[5] && !b[6] && !this.attacked(4, 1) && !this.attacked(5, 1) && !this.attacked(6, 1)) out.push(mv(4, 6, 0, F_CASTLE));
        if ((c & 2) && b[4] === 6 && b[0] === 4 && !b[3] && !b[2] && !b[1] && !this.attacked(4, 1) && !this.attacked(3, 1) && !this.attacked(2, 1)) out.push(mv(4, 2, 0, F_CASTLE));
      } else {
        if ((c & 4) && b[116] === 14 && b[119] === 12 && !b[117] && !b[118] && !this.attacked(116, 0) && !this.attacked(117, 0) && !this.attacked(118, 0)) out.push(mv(116, 118, 0, F_CASTLE));
        if ((c & 8) && b[116] === 14 && b[112] === 12 && !b[115] && !b[114] && !b[113] && !this.attacked(116, 0) && !this.attacked(115, 0) && !this.attacked(114, 0)) out.push(mv(116, 114, 0, F_CASTLE));
      }
    }
    return out;
  };

  function zx(p, pc, sq) { p.hl ^= ZL[pc * 128 + sq]; p.hh ^= ZH[pc * 128 + sq]; }

  PP.make = function (m) {
    const b = this.b, from = mFrom(m), to = mTo(m), pr = mPromo(m), fl = mFlag(m);
    const us = this.side, pc = b[from];
    let capSq = to;
    if (fl & F_EP) capSq = us === 0 ? to - 16 : to + 16;
    const cap = b[capSq];
    this.stack.push(m, cap, this.castle, this.ep, this.half, this.hl, this.hh);
    zx(this, pc, from);
    if (cap) { zx(this, cap, capSq); b[capSq] = 0; }
    b[from] = 0;
    const np = pr ? (pr | (us << 3)) : pc;
    b[to] = np; zx(this, np, to);
    if (fl & F_CASTLE) {
      let rf, rt;
      if (to === 6) { rf = 7; rt = 5; } else if (to === 2) { rf = 0; rt = 3; } else if (to === 118) { rf = 119; rt = 117; } else { rf = 112; rt = 115; }
      const rk = b[rf]; b[rf] = 0; b[rt] = rk; zx(this, rk, rf); zx(this, rk, rt);
    }
    if ((pc & 7) === K) this.ksq[us] = to;
    if (this.ep >= 0) { this.hl ^= ZEL[this.ep]; this.hh ^= ZEH[this.ep]; }
    this.ep = (fl & F_DOUBLE) ? (from + to) >> 1 : -1;
    if (this.ep >= 0) { this.hl ^= ZEL[this.ep]; this.hh ^= ZEH[this.ep]; }
    this.hl ^= ZCL[this.castle]; this.hh ^= ZCH[this.castle];
    this.castle &= CASTLE_MASK[from] & CASTLE_MASK[to];
    this.hl ^= ZCL[this.castle]; this.hh ^= ZCH[this.castle];
    this.half = ((pc & 7) === P || cap) ? 0 : this.half + 1;
    if (us === 1) this.full++;
    this.side ^= 1; this.hl ^= ZSL; this.hh ^= ZSH;
    this.hist.push(this.hl);
  };

  PP.unmake = function () {
    const st = this.stack, b = this.b;
    const hh = st.pop(), hl = st.pop(), half = st.pop(), ep = st.pop(), castle = st.pop(), cap = st.pop(), m = st.pop();
    this.hist.pop();
    this.side ^= 1;
    const us = this.side, from = mFrom(m), to = mTo(m), pr = mPromo(m), fl = mFlag(m);
    const moved = b[to];
    const orig = pr ? (P | (us << 3)) : moved;
    b[from] = orig; b[to] = 0;
    if (fl & F_EP) b[us === 0 ? to - 16 : to + 16] = cap; else b[to] = cap;
    if (fl & F_CASTLE) {
      let rf, rt;
      if (to === 6) { rf = 7; rt = 5; } else if (to === 2) { rf = 0; rt = 3; } else if (to === 118) { rf = 119; rt = 117; } else { rf = 112; rt = 115; }
      b[rf] = b[rt]; b[rt] = 0;
    }
    if ((orig & 7) === K) this.ksq[us] = from;
    this.castle = castle; this.ep = ep; this.half = half; this.hl = hl; this.hh = hh;
    if (us === 1) this.full--;
  };

  PP.makeLegal = function (m) {
    this.make(m);
    if (this.attacked(this.ksq[this.side ^ 1], this.side)) { this.unmake(); return false; }
    return true;
  };

  PP.makeNull = function () {
    this.stack.push(0, 0, this.castle, this.ep, this.half, this.hl, this.hh);
    if (this.ep >= 0) { this.hl ^= ZEL[this.ep]; this.hh ^= ZEH[this.ep]; this.ep = -1; }
    this.side ^= 1; this.hl ^= ZSL; this.hh ^= ZSH; this.half++;
    this.hist.push(this.hl);
  };
  PP.unmakeNull = function () {
    const st = this.stack;
    this.hh = st.pop(); this.hl = st.pop(); this.half = st.pop(); this.ep = st.pop(); this.castle = st.pop(); st.pop(); st.pop();
    this.hist.pop(); this.side ^= 1;
  };

  PP.legalMoves = function () {
    const out = [], ps = this.gen([], false);
    for (const m of ps) if (this.makeLegal(m)) { this.unmake(); out.push(m); }
    return out;
  };

  PP.isRepetition = function (times) { // current position occurred before (times-1 more)
    const h = this.hist, n = h.length - 1, cur = this.hl;
    let count = 0;
    for (let i = n - 2; i >= 0 && i >= n - this.half; i -= 2) if (h[i] === cur) { count++; if (count >= (times || 1)) return true; }
    return false;
  };

  PP.insufficient = function () {
    let minors = 0, bishopsColor = [];
    for (let s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      const p = this.b[s]; if (!p) continue;
      const t = p & 7;
      if (t === P || t === R || t === Q) return false;
      if (t === N || t === B) { minors++; if (t === B) bishopsColor.push(((s >> 4) + (s & 7)) & 1); }
    }
    if (minors <= 1) return true;
    if (minors === bishopsColor.length && bishopsColor.every(c => c === bishopsColor[0])) return true;
    return false;
  };

  // ---- SAN ----
  PP.san = function (m) {
    const b = this.b, from = mFrom(m), to = mTo(m), fl = mFlag(m), pc = b[from], t = pc & 7;
    let s;
    if (fl & F_CASTLE) s = (to & 7) === 6 ? 'O-O' : 'O-O-O';
    else {
      const cap = fl & F_CAP;
      if (t === P) {
        s = cap ? FILES[from & 7] + 'x' + sqName(to) : sqName(to);
        if (mPromo(m)) s += '=' + TYPE_CH[mPromo(m)].toUpperCase();
      } else {
        s = TYPE_CH[t].toUpperCase();
        const others = this.legalMoves().filter(o => o !== m && mTo(o) === to && b[mFrom(o)] === pc);
        if (others.length) {
          const sameFile = others.some(o => (mFrom(o) & 7) === (from & 7));
          const sameRank = others.some(o => (mFrom(o) >> 4) === (from >> 4));
          if (!sameFile) s += FILES[from & 7];
          else if (!sameRank) s += ((from >> 4) + 1);
          else s += sqName(from);
        }
        if (cap) s += 'x';
        s += sqName(to);
      }
    }
    this.make(m);
    if (this.inCheck()) s += this.legalMoves().length ? '+' : '#';
    this.unmake();
    return s;
  };

  PP.parseSan = function (san) {
    const clean = x => x.replace(/[+#!?]/g, '').replace(/0/g, 'O');
    const want = clean(san.trim());
    for (const m of this.legalMoves()) if (clean(this.san(m)) === want) return m;
    return 0;
  };
  PP.uci = function (m) { return sqName(mFrom(m)) + sqName(mTo(m)) + (mPromo(m) ? TYPE_CH[mPromo(m)] : ''); };
  PP.parseUci = function (u) {
    const from = nameSq(u.slice(0, 2)), to = nameSq(u.slice(2, 4)), pr = u[4] ? TYPE_CH.indexOf(u[4]) : 0;
    for (const m of this.legalMoves()) if (mFrom(m) === from && mTo(m) === to && mPromo(m) === pr) return m;
    return 0;
  };

  PP.status = function () {
    const moves = this.legalMoves();
    if (!moves.length) return this.inCheck() ? 'checkmate' : 'stalemate';
    if (this.half >= 100) return 'fifty';
    if (this.isRepetition(2)) return 'repetition';
    if (this.insufficient()) return 'insufficient';
    return 'playing';
  };

  // ---- helpers for the coach ----
  PP.attacksFrom = function (sq) { // squares the piece on sq attacks (ignores pins)
    const b = this.b, pc = b[sq]; if (!pc) return [];
    const t = pc & 7, c = pc >> 3, out = [];
    if (t === P) { const d = c === 0 ? 16 : -16; for (const k of [-1, 1]) { const s = sq + d + k; if (!(s & 0x88)) out.push(s); } return out; }
    if (t === N || t === K) { for (const d of (t === N ? N_D : K_D)) { const s = sq + d; if (!(s & 0x88)) out.push(s); } return out; }
    for (const d of (t === B ? B_D : t === R ? R_D : K_D)) { let s = sq + d; while (!(s & 0x88)) { out.push(s); if (b[s]) break; s += d; } }
    return out;
  };
  PP.attackers = function (sq, by) { // squares of pieces of color `by` attacking sq
    const out = [];
    for (let s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      const p = this.b[s]; if (!p || (p >> 3) !== by || s === sq) continue;
      if (this.attacksFrom(s).includes(sq)) out.push(s);
    }
    return out;
  };
  PP.pieces = function (color) {
    const out = [];
    for (let s = 0; s < 128; s++) { if (s & 0x88) { s += 7; continue; } const p = this.b[s]; if (p && (color === undefined || (p >> 3) === color)) out.push(s); }
    return out;
  };
  PP.material = function (color) { let v = 0; for (const s of this.pieces(color)) v += VALUE[this.b[s] & 7]; return v; };

  // Static exchange: best material the side to move can win by capturing on sq (>=0)
  PP.see = function (sq) {
    const target = this.b[sq]; if (!target) return 0;
    let best = 0, bestM = 0, bestV = 99999;
    for (const m of this.legalMoves()) {
      if (mTo(m) !== sq || !(mFlag(m) & F_CAP)) continue;
      const v = VALUE[this.b[mFrom(m)] & 7] || 10000;
      if (v < bestV) { bestV = v; bestM = m; }
    }
    if (!bestM) return 0;
    this.make(bestM);
    const gain = VALUE[target & 7] - this.see(sq);
    this.unmake();
    return gain > best ? gain : best;
  };

  // =================== EVALUATION ===================
  // Tables from White's view, a8..h8 first row.
  const PST_MG = {
    1: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
    2: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
    3: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
    4: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
    5: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
    6: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20]
  };
  const PST_EG = Object.assign({}, PST_MG, {
    1: [0, 0, 0, 0, 0, 0, 0, 0, 80, 80, 80, 80, 80, 80, 80, 80, 50, 50, 50, 50, 50, 50, 50, 50, 30, 30, 30, 30, 30, 30, 30, 30, 15, 15, 15, 15, 15, 15, 15, 15, 5, 5, 5, 5, 5, 5, 5, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    6: [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50]
  });
  const MG_VAL = [0, 100, 320, 330, 500, 900, 0], EG_VAL = [0, 120, 300, 320, 530, 930, 0];
  const PHASE = [0, 0, 1, 1, 2, 4, 0];
  // Pre-build per-color 0x88 tables: TBL[color][type][sq]
  function buildTbl(src, vals) {
    const out = [[], []];
    for (let c = 0; c < 2; c++) for (let t = 1; t <= 6; t++) {
      const a = new Int16Array(128);
      for (let s = 0; s < 128; s++) {
        if (s & 0x88) continue;
        const r = s >> 4, f = s & 7;
        const idx = c === 0 ? (7 - r) * 8 + f : r * 8 + f;
        a[s] = vals[t] + src[t][idx];
      }
      out[c][t] = a;
    }
    return out;
  }
  const TMG = buildTbl(PST_MG, MG_VAL), TEG = buildTbl(PST_EG, EG_VAL);
  const PASSED_EG = [0, 10, 15, 25, 45, 75, 120, 0], PASSED_MG = [0, 5, 5, 10, 20, 35, 60, 0];

  const pawnFiles = [new Int8Array(8), new Int8Array(8)];
  const pawnMinR = [new Int8Array(8), new Int8Array(8)], pawnMaxR = [new Int8Array(8), new Int8Array(8)];

  function evaluate(p) {
    const b = p.b;
    let mg0 = 0, mg1 = 0, eg0 = 0, eg1 = 0, phase = 0, bish0 = 0, bish1 = 0;
    for (let c = 0; c < 2; c++) { pawnFiles[c].fill(0); pawnMinR[c].fill(9); pawnMaxR[c].fill(-1); }
    for (let s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      const pc = b[s]; if (!pc) continue;
      const t = pc & 7, c = pc >> 3;
      if (c === 0) { mg0 += TMG[0][t][s]; eg0 += TEG[0][t][s]; if (t === B) bish0++; }
      else { mg1 += TMG[1][t][s]; eg1 += TEG[1][t][s]; if (t === B) bish1++; }
      phase += PHASE[t];
      if (t === P) { const f = s & 7, r = s >> 4; pawnFiles[c][f]++; if (r < pawnMinR[c][f]) pawnMinR[c][f] = r; if (r > pawnMaxR[c][f]) pawnMaxR[c][f] = r; }
    }
    if (bish0 >= 2) { mg0 += 30; eg0 += 45; }
    if (bish1 >= 2) { mg1 += 30; eg1 += 45; }
    // pawn structure
    for (let c = 0; c < 2; c++) {
      const pf = pawnFiles[c], of = pawnFiles[c ^ 1];
      let mg = 0, eg = 0;
      for (let f = 0; f < 8; f++) {
        if (!pf[f]) continue;
        if (pf[f] > 1) { mg -= 10 * (pf[f] - 1); eg -= 20 * (pf[f] - 1); }
        const iso = (f === 0 || !pf[f - 1]) && (f === 7 || !pf[f + 1]);
        if (iso) { mg -= 10; eg -= 15; }
        // passed: front-most pawn on file
        const r = c === 0 ? pawnMaxR[0][f] : pawnMinR[1][f];
        let passed = true;
        for (let ff = Math.max(0, f - 1); ff <= Math.min(7, f + 1) && passed; ff++) {
          if (!of[ff]) continue;
          if (c === 0) { if (pawnMaxR[1][ff] > r) passed = false; } else { if (pawnMinR[0][ff] < r) passed = false; }
        }
        if (passed) { const rr = c === 0 ? r : 7 - r; mg += PASSED_MG[rr]; eg += PASSED_EG[rr]; }
      }
      if (c === 0) { mg0 += mg; eg0 += eg; } else { mg1 += mg; eg1 += eg; }
    }
    // rooks on open files & king shelter
    for (let s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      const pc = b[s]; if ((pc & 7) !== R) continue;
      const c = pc >> 3, f = s & 7;
      let bonus = 0;
      if (!pawnFiles[c][f]) bonus = pawnFiles[c ^ 1][f] ? 10 : 22;
      if (c === 0) mg0 += bonus; else mg1 += bonus;
    }
    for (let c = 0; c < 2; c++) {
      const k = p.ksq[c], kf = k & 7, kr = k >> 4;
      if ((c === 0 && kr > 1) || (c === 1 && kr < 6)) continue;
      let shield = 0;
      const dir = c === 0 ? 16 : -16;
      for (let f = Math.max(0, kf - 1); f <= Math.min(7, kf + 1); f++) {
        const s1 = (kr << 4) + f + dir, s2 = s1 + dir;
        if (b[s1] === (P | (c << 3))) shield += 12; else if (!(s2 & 0x88) && b[s2] === (P | (c << 3))) shield += 6;
        if (!pawnFiles[c][f]) shield -= 10;
      }
      if (c === 0) mg0 += shield; else mg1 += shield;
    }
    if (phase > 24) phase = 24;
    const mg = mg0 - mg1, eg = eg0 - eg1;
    let score = ((mg * phase) + (eg * (24 - phase))) / 24;
    score = score | 0;
    // drawish: no pawns and small material edge
    return (p.side === 0 ? score : -score) + 10;
  }

  // =================== SEARCH ===================
  const INF = 32000, MATE = 31000;
  const TT_BITS = 19, TT_SIZE = 1 << TT_BITS, TT_MASK = TT_SIZE - 1;
  let ttKey = null, ttMove, ttScore, ttDepth, ttFlag;
  function ttInit() {
    if (ttKey) return;
    ttKey = new Int32Array(TT_SIZE); ttMove = new Int32Array(TT_SIZE); ttScore = new Int16Array(TT_SIZE);
    ttDepth = new Int8Array(TT_SIZE); ttFlag = new Int8Array(TT_SIZE);
  }
  const MAXPLY = 64;
  const killers = [new Int32Array(MAXPLY + 2), new Int32Array(MAXPLY + 2)];
  const history = new Int32Array(16 * 128);
  const pvTab = []; const pvLen = new Int32Array(MAXPLY + 2);
  for (let i = 0; i < MAXPLY + 2; i++) pvTab.push(new Int32Array(MAXPLY + 2));

  let nodes = 0, stopAt = 0, stopped = false, nodeLimit = 0;

  function hasNonPawn(p, c) {
    for (let s = 0; s < 128; s++) { if (s & 0x88) { s += 7; continue; } const pc = p.b[s]; if (pc && (pc >> 3) === c) { const t = pc & 7; if (t !== P && t !== K) return true; } }
    return false;
  }
  function checkTime() {
    if ((nodes & 1023) === 0) {
      if ((stopAt && Date.now() > stopAt) || (nodeLimit && nodes > nodeLimit)) stopped = true;
    }
  }
  function scoreMoves(p, moves, ttm, ply) {
    const sc = new Int32Array(moves.length), b = p.b;
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      if (m === ttm) { sc[i] = 1e7; continue; }
      const fl = mFlag(m);
      if (fl & F_CAP) { const v = (fl & F_EP) ? 100 : VALUE[b[mTo(m)] & 7]; sc[i] = 1e6 + v * 10 - (VALUE[b[mFrom(m)] & 7] || 1000) / 10; }
      else if (mPromo(m)) sc[i] = 9e5 + mPromo(m);
      else if (m === killers[0][ply]) sc[i] = 8e5;
      else if (m === killers[1][ply]) sc[i] = 7e5;
      else sc[i] = history[b[mFrom(m)] * 128 + mTo(m)];
    }
    return sc;
  }
  function pick(moves, sc, i) {
    let bi = i;
    for (let j = i + 1; j < moves.length; j++) if (sc[j] > sc[bi]) bi = j;
    if (bi !== i) { const tm = moves[i]; moves[i] = moves[bi]; moves[bi] = tm; const ts = sc[i]; sc[i] = sc[bi]; sc[bi] = ts; }
    return moves[i];
  }

  function qs(p, alpha, beta, ply) {
    nodes++; checkTime(); if (stopped) return 0;
    pvLen[ply] = ply;
    const stand = evaluate(p);
    if (ply >= MAXPLY) return stand;
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    const moves = p.gen([], true);
    const sc = scoreMoves(p, moves, 0, ply);
    for (let i = 0; i < moves.length; i++) {
      const m = pick(moves, sc, i);
      // delta pruning
      const fl = mFlag(m);
      const gain = (fl & F_EP) ? 100 : VALUE[p.b[mTo(m)] & 7] + (mPromo(m) ? 800 : 0);
      if (stand + gain + 200 < alpha) continue;
      if (!p.makeLegal(m)) continue;
      const s = -qs(p, -beta, -alpha, ply + 1);
      p.unmake();
      if (stopped) return 0;
      if (s >= beta) return s;
      if (s > alpha) alpha = s;
    }
    return alpha;
  }

  function ab(p, depth, alpha, beta, ply, allowNull) {
    pvLen[ply] = ply;
    if (ply >= MAXPLY) return evaluate(p);
    if (ply > 0 && (p.half >= 100 || p.isRepetition(1))) return 0;
    const inChk = p.attacked(p.ksq[p.side], p.side ^ 1);
    if (inChk) depth++;
    if (depth <= 0) return qs(p, alpha, beta, ply);
    nodes++; checkTime(); if (stopped) return 0;

    // mate distance pruning
    const mAlpha = Math.max(alpha, -MATE + ply), mBeta = Math.min(beta, MATE - ply - 1);
    if (mAlpha >= mBeta) return mAlpha;

    const idx = p.hl & TT_MASK;
    let ttm = 0;
    const isPV = beta - alpha > 1;
    if (ttKey[idx] === p.hh) {
      ttm = ttMove[idx];
      if (!isPV && ttDepth[idx] >= depth && ply > 0) {
        let s = ttScore[idx];
        if (s > MATE - 200) s -= ply; else if (s < -MATE + 200) s += ply;
        const f = ttFlag[idx];
        if (f === 0 || (f === 1 && s >= beta) || (f === 2 && s <= alpha)) return s;
      }
    }

    if (allowNull && !inChk && !isPV && depth >= 3 && beta < MATE - 200 && hasNonPawn(p, p.side) && evaluate(p) >= beta) {
      p.makeNull();
      const s = -ab(p, depth - 3, -beta, -beta + 1, ply + 1, false);
      p.unmakeNull();
      if (stopped) return 0;
      if (s >= beta) return beta;
    }

    const moves = p.gen([], false);
    const sc = scoreMoves(p, moves, ttm, ply);
    let best = -INF, bestM = 0, legal = 0;
    const a0 = alpha;
    for (let i = 0; i < moves.length; i++) {
      const m = pick(moves, sc, i);
      if (!p.makeLegal(m)) continue;
      legal++;
      const quiet = !(mFlag(m) & F_CAP) && !mPromo(m);
      let s;
      if (legal === 1) s = -ab(p, depth - 1, -beta, -alpha, ply + 1, true);
      else {
        let red = 0;
        if (quiet && !inChk && depth >= 3 && legal > 4 && m !== killers[0][ply] && m !== killers[1][ply] && !p.attacked(p.ksq[p.side], p.side ^ 1)) red = legal > 10 ? 2 : 1;
        s = -ab(p, depth - 1 - red, -alpha - 1, -alpha, ply + 1, true);
        if (s > alpha && red) s = -ab(p, depth - 1, -alpha - 1, -alpha, ply + 1, true);
        if (s > alpha && s < beta) s = -ab(p, depth - 1, -beta, -alpha, ply + 1, true);
      }
      p.unmake();
      if (stopped) return 0;
      if (s > best) {
        best = s; bestM = m;
        if (s > alpha) {
          alpha = s;
          const row = pvTab[ply], nxt = pvTab[ply + 1];
          row[ply] = m;
          for (let j = ply + 1; j < pvLen[ply + 1]; j++) row[j] = nxt[j];
          pvLen[ply] = pvLen[ply + 1] > ply + 1 ? pvLen[ply + 1] : ply + 1;
          if (s >= beta) {
            if (quiet) {
              if (killers[0][ply] !== m) { killers[1][ply] = killers[0][ply]; killers[0][ply] = m; }
              const hi = p.b[mFrom(m)] * 128 + mTo(m);
              history[hi] += depth * depth; if (history[hi] > 5e5) history.fill(0);
            }
            break;
          }
        }
      }
    }
    if (!legal) return inChk ? -MATE + ply : 0;
    let ss = best;
    if (ss > MATE - 200) ss += ply; else if (ss < -MATE + 200) ss -= ply;
    ttKey[idx] = p.hh; ttMove[idx] = bestM; ttScore[idx] = ss; ttDepth[idx] = depth;
    ttFlag[idx] = best >= beta ? 1 : (best > a0 ? 0 : 2);
    return best;
  }

  /* analyze(pos, opts) -> { depth, nodes, lines:[{move, uci, san, score, exact, pv:[uci]}] } sorted best first.
     opts: maxDepth, timeMs, nodes, multiPV (number of exact lines), only (array of moves to restrict root). */
  function analyze(pos, opts) {
    ttInit();
    opts = opts || {};
    const p = pos.clone();
    const maxDepth = opts.maxDepth || 6, multiPV = Math.max(1, opts.multiPV || 1);
    nodes = 0; stopped = false; nodeLimit = opts.nodes || 0;
    stopAt = opts.timeMs ? Date.now() + opts.timeMs : 0;
    killers[0].fill(0); killers[1].fill(0); history.fill(0);
    let root = (opts.only && opts.only.length ? opts.only : p.legalMoves()).map(m => ({ move: m, score: -INF, exact: false, pv: [m] }));
    if (!root.length) return { depth: 0, nodes: 0, lines: [] };
    let done = root.map(r => Object.assign({}, r)), doneDepth = 0;
    for (let d = 1; d <= maxDepth; d++) {
      const res = [];
      for (let i = 0; i < root.length; i++) {
        const rm = root[i];
        const exactCount = res.filter(x => x.exact).length;
        let alpha = -INF;
        if (exactCount >= multiPV) {
          const ex = res.filter(x => x.exact).map(x => x.score).sort((a, b) => b - a);
          alpha = ex[multiPV - 1];
        }
        p.make(rm.move);
        let s;
        if (alpha === -INF) s = -ab(p, d - 1, -INF, INF, 1, true);
        else {
          s = -ab(p, d - 1, -alpha - 1, -alpha, 1, true);
          if (s > alpha && !stopped) s = -ab(p, d - 1, -INF, -alpha, 1, true);
        }
        const pv = [rm.move];
        for (let j = 1; j < pvLen[1]; j++) pv.push(pvTab[1][j]);
        p.unmake();
        if (stopped && d > 1) break;
        res.push({ move: rm.move, score: s, exact: s > alpha, pv: s > alpha ? pv : [rm.move] });
      }
      if (stopped && d > 1) break;
      res.sort((a, b) => (b.exact - a.exact) || (b.score - a.score));
      // keep exact-first ordering but sort everything by score for next iteration ordering
      root = res.slice().sort((a, b) => b.score - a.score);
      done = res; doneDepth = d;
      if (Math.abs(res[0].score) > MATE - 100 && d >= 3) break;
      if (stopped) break;
    }
    const lines = done.map(r => {
      const q = p.clone(); const san = []; const uci = [];
      for (const m of r.pv) { if (!q.legalMoves().includes(m)) break; san.push(q.san(m)); uci.push(q.uci(m)); q.make(m); }
      return { move: r.move, uci: p.uci(r.move), san: p.san(r.move), score: r.score, exact: r.exact, pv: uci, pvSan: san };
    });
    lines.sort((a, b) => (b.exact - a.exact) || (b.score - a.score));
    return { depth: doneDepth, nodes, lines };
  }

  const API = {
    Pos, START_FEN, P, N, B, R, Q, K, VALUE, TYPE_CH, FILES,
    sqName, nameSq, fileOf, rankOf, mFrom, mTo, mPromo, mFlag, F_CAP, F_EP, F_CASTLE, F_DOUBLE,
    evaluate, analyze, MATE, INF
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  G.Engine = API;
})(typeof self !== 'undefined' ? self : globalThis);
