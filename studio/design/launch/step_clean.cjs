module.exports = async (p) => {
  console.log(JSON.stringify(await p.evaluate(async () => { const a = await import('./auth.js'); const c = await a.client(); const l = await c.storage.from('feedback').list('e2f3aa34-7e26-487b-9366-8d235c09485e'); const names = (l.data || []).map(x => 'e2f3aa34-7e26-487b-9366-8d235c09485e/' + x.name); const r = await c.storage.from('feedback').remove(names); return { n: names.length, err: r.error && r.error.message, removed: (r.data || []).length }; })));
};
