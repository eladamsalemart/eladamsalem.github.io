/* Maia — a "human-like" move predictor (McIlroy-Young et al., KDD 2020; maiachess.com).
   A small lc0-style network trained on real Lichess games of players at one rating band:
   it predicts the move a human of that level would actually play, not the best move.
   Weights: CSSLab/maia-chess (GPL-3.0), exported to fp16 by tools/maia_export.py (policy head only).
   This file is a plain-JS forward pass (6 SE-residual blocks x 64 filters, ~0.6M weights) — no libraries.
   Needs Engine (engine.js). Works in a Web Worker or in Node. */
(function (G) {
  'use strict';
  const E = G.Engine || (typeof require !== 'undefined' ? require('./engine.js') : null);
  const C = 64, BLOCKS = 6, SE = 8, OUTP = 80;

  // ---- lc0 move vocabulary (1858): from-square order a1,b1..h8; queen-line and knight moves; then the
  //      underpromotions to q/r/b (a promotion to a knight is the plain move). Checked against the model's own table.
  const VOCAB = new Map();
  (function () {
    let i = 0;
    for (let fr = 0; fr < 64; fr++) for (let to = 0; to < 64; to++) {
      const dx = (to & 7) - (fr & 7), dy = (to >> 3) - (fr >> 3), ax = Math.abs(dx), ay = Math.abs(dy);
      if (to !== fr && (dx === 0 || dy === 0 || ax === ay || (ax === 1 && ay === 2) || (ax === 2 && ay === 1))) VOCAB.set(fr * 64 + to, i++);
    }
    for (let fx = 0; fx < 8; fx++) for (let tx = fx - 1; tx <= fx + 1; tx++) if (tx >= 0 && tx < 8)
      for (const p of 'qrb') VOCAB.set(`${48 + fx}:${56 + tx}${p}`, i++);
  })();

  function load(buf) {
    const u8 = new Uint8Array(buf);
    if (String.fromCharCode(...u8.slice(0, 5)) !== 'MAIA1') throw new Error('not a maia file');
    const n = (buf.byteLength - 8 - 1858 * 2) / 2;
    const h = new Uint16Array(buf, 8, n), f = new Float32Array(n);
    for (let i = 0; i < n; i++) f[i] = half(h[i]);
    const table = new Int16Array(buf.slice(8 + n * 2));
    let o = 0; const take = k => { const a = f.subarray(o, o + k); o += k; return a; };
    const net = { inW: take(C * 112 * 9), inB: take(C), blocks: [], table };
    for (let b = 0; b < BLOCKS; b++) net.blocks.push({ w1: take(C * C * 9), b1: take(C), w2: take(C * C * 9), b2: take(C), s1: take(C * SE), sb1: take(SE), s2: take(SE * 2 * C), sb2: take(2 * C) });
    net.pW1 = take(C * C * 9); net.pB1 = take(C); net.pW2 = take(OUTP * C * 9); net.pB2 = take(OUTP);
    if (o !== n) throw new Error('maia size mismatch');
    return net;
  }
  function half(x) {
    const s = x & 0x8000 ? -1 : 1, e = (x >> 10) & 31, m = x & 1023;
    if (e === 0) return s * m * 5.960464477539063e-8;
    if (e === 31) return m ? NaN : s * Infinity;
    return s * (1 + m / 1024) * Math.pow(2, e - 15);
  }

  // 3x3 convolution, padding 1, on 8x8 planes. inp: cin*64, out: cout*64
  const PAD = new Float32Array(112 * 100);
  function conv(inp, cin, w, b, cout, out) {
    PAD.fill(0, 0, cin * 100);
    for (let c = 0; c < cin; c++) for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) PAD[c * 100 + (y + 1) * 10 + x + 1] = inp[c * 64 + y * 8 + x];
    for (let o = 0; o < cout; o++) {
      const ob = o * 64, bv = b[o];
      for (let k = 0; k < 64; k++) out[ob + k] = bv;
      for (let c = 0; c < cin; c++) {
        const wb = (o * cin + c) * 9, pb = c * 100;
        const w0 = w[wb], w1 = w[wb + 1], w2 = w[wb + 2], w3 = w[wb + 3], w4 = w[wb + 4], w5 = w[wb + 5], w6 = w[wb + 6], w7 = w[wb + 7], w8 = w[wb + 8];
        if (w0 === 0 && w1 === 0 && w2 === 0 && w3 === 0 && w4 === 0 && w5 === 0 && w6 === 0 && w7 === 0 && w8 === 0) continue;
        for (let y = 0; y < 8; y++) {
          const r0 = pb + y * 10, r1 = r0 + 10, r2 = r0 + 20, oo = ob + y * 8;
          for (let x = 0; x < 8; x++) {
            out[oo + x] += w0 * PAD[r0 + x] + w1 * PAD[r0 + x + 1] + w2 * PAD[r0 + x + 2]
              + w3 * PAD[r1 + x] + w4 * PAD[r1 + x + 1] + w5 * PAD[r1 + x + 2]
              + w6 * PAD[r2 + x] + w7 * PAD[r2 + x + 1] + w8 * PAD[r2 + x + 2];
          }
        }
      }
    }
  }
  const relu = a => { for (let i = 0; i < a.length; i++) if (a[i] < 0) a[i] = 0; };

  function forward(net, planes) {
    let x = new Float32Array(C * 64), t = new Float32Array(C * 64), u = new Float32Array(C * 64);
    conv(planes, 112, net.inW, net.inB, C, x); relu(x);
    const v = new Float32Array(C), hdn = new Float32Array(SE), s = new Float32Array(2 * C);
    for (const B of net.blocks) {
      conv(x, C, B.w1, B.b1, C, t); relu(t);
      conv(t, C, B.w2, B.b2, C, u);
      for (let c = 0; c < C; c++) { let m = 0; for (let k = 0; k < 64; k++) m += u[c * 64 + k]; v[c] = m / 64; }
      for (let j = 0; j < SE; j++) { let a = B.sb1[j]; for (let i = 0; i < C; i++) a += v[i] * B.s1[i * SE + j]; hdn[j] = a > 0 ? a : 0; }
      for (let j = 0; j < 2 * C; j++) { let a = B.sb2[j]; for (let i = 0; i < SE; i++) a += hdn[i] * B.s2[i * 2 * C + j]; s[j] = a; }
      for (let c = 0; c < C; c++) {
        const g = 1 / (1 + Math.exp(-s[c])), be = s[C + c];
        for (let k = 0; k < 64; k++) { const val = g * u[c * 64 + k] + be + x[c * 64 + k]; u[c * 64 + k] = val > 0 ? val : 0; }
      }
      const sw = x; x = u; u = sw;
    }
    conv(x, C, net.pW1, net.pB1, C, t); relu(t);
    const out = new Float32Array(OUTP * 64);
    conv(t, C, net.pW2, net.pB2, OUTP, out);
    return out; // index plane*64 + square
  }

  // ---- input: 8 past positions x 13 planes (from the side to move's view) + 8 extra planes (lc0 "classical" format)
  function snap(p) { const b = new Int8Array(64); for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) b[r * 8 + f] = p.b[r * 16 + f]; return { b, key: p.hl + ':' + p.hh }; }
  function encode(start, ucis) {
    const p = new E.Pos(start), hist = [snap(p)];
    for (const u of ucis) { const m = p.parseUci(u); if (!m) throw new Error('bad move ' + u); p.make(m); hist.push(snap(p)); }
    const us = p.side, flip = us === 1, x = new Float32Array(112 * 64);
    const fromFen = start.split(' ').slice(0, 4).join(' ') !== E.START_FEN.split(' ').slice(0, 4).join(' ');
    for (let k = 0; k < 8; k++) {
      let idx = hist.length - 1 - k;
      if (idx < 0) { if (!fromFen) break; idx = 0; } // a game from the start: empty history stays empty, like in training
      const h = hist[idx], base = k * 13;
      for (let s = 0; s < 64; s++) {
        const pc = h.b[s]; if (!pc) continue;
        const type = pc & 7, col = pc >> 3, r = flip ? 7 - (s >> 3) : s >> 3;
        x[(base + type - 1 + (col === us ? 0 : 6)) * 64 + r * 8 + (s & 7)] = 1;
      }
      let rep = false; for (let j = 0; j < idx; j++) if (hist[j].key === h.key) { rep = true; break; }
      if (rep) x.fill(1, (base + 12) * 64, (base + 13) * 64);
    }
    const cs = p.castle, fill = (pl, on) => { if (on) x.fill(1, pl * 64, pl * 64 + 64); };
    if (us === 0) { fill(104, cs & 2); fill(105, cs & 1); fill(106, cs & 8); fill(107, cs & 4); }
    else { fill(104, cs & 8); fill(105, cs & 4); fill(106, cs & 2); fill(107, cs & 1); }
    fill(108, us === 1);
    x.fill(p.half, 109 * 64, 110 * 64);
    fill(111, true);
    return { x, pos: p };
  }

  // probabilities of the legal moves (sum 1), most likely first
  function predict(net, start, ucis) {
    const { x, pos } = encode(start, ucis), raw = forward(net, x), flip = pos.side === 1;
    const out = [];
    for (const m of pos.legalMoves()) {
      const u = pos.uci(m);
      let fr = (u.charCodeAt(1) - 49) * 8 + u.charCodeAt(0) - 97, to = (u.charCodeAt(3) - 49) * 8 + u.charCodeAt(2) - 97;
      if (flip) { fr = (7 - (fr >> 3)) * 8 + (fr & 7); to = (7 - (to >> 3)) * 8 + (to & 7); }
      const pr = u[4];
      const vi = pr && pr !== 'n' ? VOCAB.get(`${fr}:${to}${pr}`) : VOCAB.get(fr * 64 + to);
      out.push({ uci: u, logit: vi == null ? -1e9 : raw[net.table[vi]] });
    }
    const mx = Math.max(...out.map(o => o.logit));
    let tot = 0; for (const o of out) { o.p = Math.exp(o.logit - mx); tot += o.p; }
    for (const o of out) o.p /= tot;
    return out.sort((a, b) => b.p - a.p);
  }

  const API = { load, predict, encode, forward };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  G.Maia = API;
})(typeof self !== 'undefined' ? self : globalThis);
