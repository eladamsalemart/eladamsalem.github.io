/* Search runs here so the page never freezes. Messages: {id, start, moves:[uci], nullMove, opts} */
importScripts('engine.js');
self.onmessage = function (e) {
  const d = e.data;
  try {
    const p = new Engine.Pos(d.start);
    for (const u of d.moves || []) { const m = p.parseUci(u); if (!m) throw new Error('bad move ' + u); p.make(m); }
    if (d.nullMove) p.makeNull();
    const opts = Object.assign({}, d.opts || {});
    if (opts.onlyUci) { opts.only = opts.onlyUci.map(u => p.parseUci(u)).filter(Boolean); delete opts.onlyUci; }
    const res = Engine.analyze(p, opts);
    // moves are ints; keep uci for the page
    res.lines = res.lines.map(l => ({ uci: l.uci, san: l.san, score: l.score, exact: l.exact, pv: l.pv, pvSan: l.pvSan }));
    self.postMessage({ id: d.id, ok: true, res });
  } catch (err) {
    self.postMessage({ id: d.id, ok: false, error: String(err && err.message || err) });
  }
};
