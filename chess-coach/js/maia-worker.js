/* The human-like opponent: runs the Maia network (js/maia.js) off the page.
   Message {id, model: 1100|1500|1900, start, moves:[uci]} → {id, ok, res: [{uci, p}] most likely first}. */
importScripts('engine.js', 'maia.js');
const nets = {};
function net(model) {
  if (!nets[model]) nets[model] = fetch(`../models/maia-${model}.bin`).then(r => { if (!r.ok) throw new Error('model ' + r.status); return r.arrayBuffer(); }).then(b => Maia.load(b));
  nets[model].catch(() => { delete nets[model]; });
  return nets[model];
}
self.onmessage = async function (e) {
  const d = e.data;
  try {
    if (d.preload) { await net(d.model); self.postMessage({ id: d.id, ok: true, res: [] }); return; }
    const n = await net(d.model);
    const res = Maia.predict(n, d.start, d.moves || []).slice(0, 16).map(o => ({ uci: o.uci, p: o.p }));
    self.postMessage({ id: d.id, ok: true, res });
  } catch (err) {
    self.postMessage({ id: d.id, ok: false, error: String(err && err.message || err) });
  }
};
