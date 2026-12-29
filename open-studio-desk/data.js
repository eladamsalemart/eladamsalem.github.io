// Open Studio Desk: the data layer. One interface, two bodies:
//   real  - Supabase (the same project, tables and rules as the phone app; an admin's session decides what is allowed)
//   mock  - ?guest : a small world in memory, made of the app's demo artists, so the screens can be tried and tested
//           without signing in. Nothing is sent anywhere and nothing is kept.
// The screens (desk.js) only talk to `api`.
const SUPABASE = 'https://hlpzqeosdavfuzjgpwhy.supabase.co';
const KEY = 'sb_publishable_VKboaeE8UE3iwVKhyr4FSA_faDO17fu';            // the publishable key: meant to be in the app
const REPO = 'eladamsalemart/eladamsalem.github.io';

// where the phone app lives next to this one (its rooms, its 3D viewer, its demo pictures)
export const APP = location.pathname.startsWith('/studio/') ? '/studio/app/' : '/open-studio/';
export const guest = new URLSearchParams(location.search).has('guest');
const abs = u => !u ? '' : /^(https?:|data:|blob:|\/)/.test(u) ? u : APP + u;
const gh = p => fetch(`https://api.github.com/repos/${REPO}/${p}`, { headers: { Accept: 'application/vnd.github+json' } }).then(r => r.ok ? r.json() : null).catch(() => null);

// --- real -------------------------------------------------------------------------------------------------------------
let cp = null;
const client = () => cp || (cp = new Promise((ok, no) => {
  if (window.supabase) return ok();
  const s = document.createElement('script');
  s.src = APP + 'vendor/supabase/supabase.js'; s.onload = ok; s.onerror = () => no(new Error('שירות ההתחברות לא נטען. בדוק חיבור.'));
  document.head.appendChild(s);
}).then(() => window.supabase.createClient(SUPABASE, KEY, { auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, storageKey: 'os-desk-auth' } })));   // its own storage key (9.12): a test sign-up in the phone app must not sign the owner out of the Desk (sharing one refresh token between two clients would revoke it)
const ok = ({ data, error }) => { if (error) throw error; return data; };

// --- the museum's draft -----------------------------------------------------------------------------------------------
// What the owner edits on the Desk's museum page (the building's plan, the slots, the art on coulisses and pedestals) is saved as a DRAFT
// while he works. Visitors read museum_plan ('main') and museum_slots only, so nothing reaches the app until "publish" copies the draft
// over them. One layer serves both bodies; `io` is the store (Supabase, or memory for ?guest).
// the row the draft and the live plan are kept under: 'main'. A test (?mukey=test-xyz; only an admin can write anyway) keeps its own, never the owner's.
const MUKEY = (/^test-[a-z0-9]{1,16}$/.exec(new URLSearchParams(location.search).get('mukey') || '') || ['main'])[0];
const SLOT_COLS = ['exhibition_id', 'app_slug', 'live', 'from_date', 'to_date', 'colour', 'content'];
const jclone = x => x == null ? x : JSON.parse(JSON.stringify(x));
const stable = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([p], [q]) => p < q ? -1 : p > q ? 1 : 0)) : x);
const slotSig = r => stable(SLOT_COLS.map(c => c === 'live' ? !!r[c] : (r[c] ?? null)));
const blankSlot = slot => ({ slot, exhibition_id: null, app_slug: null, live: false, from_date: null, to_date: null, colour: null, content: null, published_at: null });
function draftLayer(io) {
  let D = null, base = null, rev = 0, L = null, Lt = 0, err = null, hook = null;   // the draft row; rev counts the writes (the Desk asks for the state only when it changed); L the live side, kept 30 s (the bar must answer at once); err the last failed write, until one succeeds
  const draft = async () => { if (!D) { if (base === null) base = await io.stamp(); D = (await io.readDraft()) || { plan: null, slots: null, published_at: null }; } return D; };
  const note = () => { try { hook && hook(); } catch {} };
  const live = async force => (force || !L || Date.now() - Lt > 30000) ? (L = await io.readLive(), Lt = Date.now(), L) : L;
  const guard = async f => { try { const r = await f(); base = await io.stamp().catch(() => null); rev++; err = null; note(); return r; } catch (e) { D = null; err = (e && e.message) || String(e); note(); throw e; } };
  const slotsOfDraft = async d => d.slots || (d.slots = jclone((await live()).slots));
  return {
    on: f => { hook = f; }, err: () => err,
    rev: () => rev,
    async slots() { const d = await draft(); return d.slots ? jclone(d.slots) : jclone((await live()).slots); },
    async plan() { const d = await draft(); return d.plan ? jclone(d.plan) : (await live()).plan; },
    saveSlot: (slot, patch) => guard(async () => {
      const d = await draft(), rows = await slotsOfDraft(d); let s = rows.find(q => q.slot === slot);
      if (!s) rows.push(s = blankSlot(slot));
      Object.assign(s, jclone(patch)); s.updated_at = new Date().toISOString();
      await io.writeDraft({ slots: rows }); return jclone(s); }),
    clearSlot: slot => guard(async () => { const d = await draft(), rows = await slotsOfDraft(d); d.slots = rows.filter(q => q.slot !== slot); await io.writeDraft({ slots: d.slots }); }),
    // a page left open must not put an old plan back over a newer one (24.12): refused unless nothing was written since this page read it, or forced
    savePlan: async (plan, force) => {
      await draft(); if (!force && base !== null && await io.stamp() !== base) throw Object.assign(new Error('התוכנית השתנתה ממקום אחר מאז שהדף נטען'), { stale: true });
      return guard(async () => { const d = await draft(); d.plan = jclone(plan); await io.writeDraft({ plan: d.plan }); }); },
    // does the draft differ from what is live: which slots, and whether the building's plan
    async state() {
      const d = await draft(), l = await live(), out = { has: !!(d.plan || d.slots), planChanged: false, slots: [], published_at: d.published_at || l.at || null };
      if (d.plan) out.planChanged = stable(d.plan) !== stable(l.plan);
      if (d.slots) { const A = new Map(l.slots.map(r => [r.slot, slotSig(r)])), B = new Map(d.slots.map(r => [r.slot, slotSig(r)]));
        out.slots = [...new Set([...A.keys(), ...B.keys()])].filter(k => A.get(k) !== B.get(k)).sort((x, y) => x - y); }
      out.dirty = out.planChanged || out.slots.length > 0; return out; },
    // the draft over what is live. The draft row is cleared last, so a failure half way leaves it whole to publish again.
    publish: () => guard(async () => {
      const d = await draft(), l = await live(true); if (d.plan) await io.writeLivePlan(jclone(d.plan));
      if (d.slots) await io.writeLiveSlots(jclone(d.slots), l.slots.map(r => r.slot).filter(k => !d.slots.some(q => q.slot === k)));
      const v = await live(true);                                     // read it back: what visitors read must now be what was sent, or this says so
      if (d.plan && stable(v.plan) !== stable(d.plan)) throw new Error('המוזיאון שהמבקרים רואים לא התעדכן (תוכנית הבניין). הטיוטה נשמרה, נסה לפרסם שוב.');
      if (d.slots) { const A = d.slots.map(q => q.slot + ':' + !!q.live + ':' + (q.app_slug || '')).sort().join(), B = v.slots.map(q => q.slot + ':' + !!q.live + ':' + (q.app_slug || '')).sort().join(); if (A !== B) throw new Error('המוזיאון שהמבקרים רואים לא התעדכן (הביתנים). הטיוטה נשמרה, נסה לפרסם שוב.'); }
      const at = new Date().toISOString(); await io.writeDraft({ plan: null, slots: null, published_at: at }); D = { plan: null, slots: null, published_at: at }; if (L) L.at = at; return at; }),
    revert: () => guard(async () => { const d = await draft(); await live(true); await io.writeDraft({ plan: null, slots: null }); D = { plan: null, slots: null, published_at: d.published_at }; }),
  };
}
const realMu = draftLayer({
  async readDraft() { const c = await client(), { data, error } = await c.from('museum_draft').select('plan,slots,published_at').eq('key', MUKEY).maybeSingle(); if (error) throw error; return data; },
  async writeDraft(part) { const c = await client(); ok(await c.from('museum_draft').upsert({ key: MUKEY, ...part, updated_at: new Date().toISOString() })); },
  async stamp() { const c = await client(), [d, p] = await Promise.all([c.from('museum_draft').select('updated_at').eq('key', MUKEY).maybeSingle(), c.from('museum_plan').select('updated_at').eq('key', MUKEY).maybeSingle()]);
    return ((ok(d) || {}).updated_at || '') + '|' + ((ok(p) || {}).updated_at || ''); },
  async readLive() { const c = await client(), [s, p] = await Promise.all([c.from('museum_slots').select('*').order('slot'), c.from('museum_plan').select('plan,updated_at').eq('key', MUKEY).maybeSingle()]);
    return { slots: ok(s), plan: (ok(p) || {}).plan || null, at: (ok(p) || {}).updated_at || null }; },
  async writeLivePlan(plan) { const c = await client(); ok(await c.from('museum_plan').upsert({ key: MUKEY, plan, updated_at: new Date().toISOString() })); },
  async writeLiveSlots(rows, removed) {
    const c = await client(), ex = new Set(ok(await c.from('museum_exhibitions').select('id')).map(r => r.id)), now = new Date().toISOString();
    if (rows.length) ok(await c.from('museum_slots').upsert(rows.map(r => ({ ...r, exhibition_id: r.exhibition_id && ex.has(r.exhibition_id) ? r.exhibition_id : null, updated_at: now }))));
    if (removed.length) ok(await c.from('museum_slots').delete().in('slot', removed)); },
});

const real = {
  mode: 'real',
  async session() { const c = await client(); const { data } = await c.auth.getSession(); return data.session ? { email: data.session.user.email } : null; },
  async returnFromLink() {                                         // an email link that came back here (works only if the address is in Supabase's list)
    const q = new URLSearchParams(location.search); if (!q.has('token_hash')) return;
    const c = await client(); await c.auth.verifyOtp({ token_hash: q.get('token_hash'), type: q.get('type') || 'email' });
    history.replaceState(null, '', location.pathname + location.hash);
  },
  async sendCode(email) { const c = await client(); const { error } = await c.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname } }); if (error) throw error; },
  async verify(email, token) { const c = await client(); const { error } = await c.auth.verifyOtp({ email, token, type: 'email' }); if (error) throw error; },
  async signOut() { const c = await client(); await c.auth.signOut({ scope: 'local' }); },
  async isAdmin() { const c = await client(); return !!ok(await c.rpc('is_admin')); },

  async workItems() { const c = await client(); return ok(await c.from('work_items').select('*').order('created_at', { ascending: false }).limit(500)); },
  async leadChat() { const c = await client(), r = ok(await c.from('lead_chat').select('*').order('created_at', { ascending: false }).limit(200)), s = ok(await c.from('lead_status').select('*').eq('id', 1).maybeSingle()); return { rows: r.reverse(), status: s }; },   // the one thread with the lead (the phone chat reads the same rows)
  async sb() { return client(); },
  async leadSend(section, body, item_id, attachments = []) { const c = await client(); ok(await c.from('lead_chat').insert({ author: 'owner', section, body, ...(item_id ? { item_id } : {}), ...(attachments.length ? { attachments } : {}) })); },
  async workNotes() { const c = await client(); return ok(await c.from('work_notes').select('*').order('created_at').limit(2000)); },
  async addWorkItem(row) { const c = await client(); return ok(await c.from('work_items').insert(row).select().single()); },
  async saveWorkItem(id, patch) { const c = await client(); return ok(await c.from('work_items').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id).select().single()); },
  async addWorkNote(item_id, body, author = 'owner') { const c = await client(); ok(await c.from('work_notes').insert({ item_id, author, body })); ok(await c.from('work_items').update({ updated_at: new Date().toISOString() }).eq('id', item_id)); },
  async queue() {
    const c = await client();
    const [waiting, fresh, withShows] = await Promise.all([
      c.from('artists').select('id, name, discipline, city, country, statement, note, instagram, link, created_at, sent_at').eq('status', 'pending').order('created_at').then(ok),
      c.from('works').select('*, artists(name, status)').is('reviewed_at', null).order('created_at', { ascending: false }).limit(300).then(ok),
      c.from('artists').select('id, name, exhibitions').then(ok)]);
    const ids = waiting.map(a => a.id);
    const aw = ids.length ? ok(await c.from('works').select('*').in('artist_id', ids).limit(400)) : [];
    const groups = [];
    for (const w of fresh) { if (!(w.artists && w.artists.status === 'approved')) continue;       // a page not yet approved is looked over with the artist
      let g = groups.find(x => x.id === w.artist_id); if (!g) groups.push(g = { id: w.artist_id, name: w.artists.name, works: [] }); g.works.push(w); }
    const tours = withShows.flatMap(a => (a.exhibitions || []).filter(e => e.tour === 'requested' || e.tour === 'building').map(e => ({ uid: a.id, name: a.name, title: e.title, building: e.tour === 'building',
      photos: (e.photos || []).length, extra: (e.tourFiles || []).length, video: !!(e.video || (e.tourFiles || []).some(f => f.kind === 'video')), at: e.tourRequested || Date.now() })));
    return { waiting: waiting.map(a => ({ ...a, works: aw.filter(w => w.artist_id === a.id) })), groups, tours };
  },
  async approveArtist(id) {                                         // approving a page also settles its works (they were looked at with it)
    const c = await client();
    const pend = ok(await c.from('works').select('id').eq('artist_id', id).is('reviewed_at', null)).map(w => w.id);
    ok(await c.from('artists').update({ status: 'approved', note: null }).eq('id', id));
    if (pend.length) ok(await c.from('works').update({ reviewed_at: new Date().toISOString() }).in('id', pend));
    return pend;
  },
  async setArtist(id, status, note) { const c = await client(); ok(await c.from('artists').update({ status, note: note || null }).eq('id', id)); },
  async undoApprove(id, ids, note) { const c = await client(); ok(await c.from('artists').update({ status: 'pending', note: note || null }).eq('id', id)); if (ids.length) ok(await c.from('works').update({ reviewed_at: null }).in('id', ids)); },
  async reviewWorks(okIds, hideIds) {
    const c = await client(), now = new Date().toISOString();
    if (okIds.length) ok(await c.from('works').update({ reviewed_at: now, hidden: false }).in('id', okIds));
    if (hideIds.length) ok(await c.from('works').update({ reviewed_at: now, hidden: true }).in('id', hideIds));
  },
  async undoReview(ids) { const c = await client(); ok(await c.from('works').update({ reviewed_at: null, hidden: false }).in('id', ids)); },

  async artists() {
    const c = await client();
    const [rows, works] = await Promise.all([c.from('artists').select('*').order('created_at', { ascending: false }).then(ok), c.from('works').select('id, artist_id, title, year, medium, width, height, depth, thumb, image, kind, hidden, position').order('position').then(ok)]);
    return rows.map(a => ({ ...a, works: works.filter(w => w.artist_id === a.id) }));
  },
  async people() { const c = await client(); return ok(await c.from('profiles').select('first_name, last_name, role, country, provider, created_at').order('created_at', { ascending: false }).limit(500)); },

  async hidden() { const c = await client(); return (ok(await c.from('app_hidden').select('key')) || []).map(r => r.key); },      // what the owner hid in the control room: the app drops those from every list, the museum's rooms too
  async setHidden(keys, on) { const c = await client(); ok(await (on ? c.from('app_hidden').upsert(keys.map(key => ({ key }))) : c.from('app_hidden').delete().in('key', keys))); },
  async shows() { const c = await client(); return ok(await c.from('virtual_shows').select('*').order('created_at', { ascending: false })); },
  async show(id) { const c = await client(); return ok(await c.from('virtual_shows').select('*').eq('id', id).maybeSingle()); },
  async saveShow(row, id) { const c = await client(); return ok(await (id ? c.from('virtual_shows').update(row).eq('id', id) : c.from('virtual_shows').insert(row)).select().single()); },
  async setShowStatus(id, status) { const c = await client(); ok(await c.from('virtual_shows').update({ status }).eq('id', id)); },
  async deleteShow(id) { const c = await client(); ok(await c.from('virtual_shows').delete().eq('id', id)); },
  // the museum: exhibitions (drafts; admin only) and the street's eight slots (a live slot carries a copy of its exhibition: what visitors see)
  async exhibitions() { const c = await client(); return ok(await c.from('museum_exhibitions').select('*').order('updated_at', { ascending: false })); },
  async saveExhibition(row, id) {
    const c = await client(), body = { ...row, updated_at: new Date().toISOString() };
    return ok(await (id ? c.from('museum_exhibitions').update(body).eq('id', id) : c.from('museum_exhibitions').insert(body)).select().single());
  },
  async deleteExhibition(id) { const c = await client(); ok(await c.from('museum_exhibitions').delete().eq('id', id)); },
  // the museum's slots and plan are a DRAFT (see draftLayer above): the Desk writes the draft, "publish" copies it to what visitors read
  slots: () => realMu.slots(), saveSlot: (slot, patch) => realMu.saveSlot(slot, patch), clearSlot: slot => realMu.clearSlot(slot),
  plan: () => realMu.plan(), savePlan: (plan, force) => realMu.savePlan(plan, force),
  draftState: () => realMu.state(), draftError: () => realMu.err(), onDraft: f => realMu.on(f), museumRev: () => realMu.rev(), publishMuseum: () => realMu.publish(), revertMuseum: () => realMu.revert(),
  // the curator's colour for each exhibition's threshold in the museum street (public read; only an admin writes: RLS)
  async streetColours() { const c = await client(); return Object.fromEntries(ok(await c.from('museum_colours').select('slug,colour')).map(r => [r.slug, r.colour])); },
  async setStreetColour(slug, colour) { const c = await client(); if (colour) ok(await c.from('museum_colours').upsert({ slug, colour, updated_at: new Date().toISOString() })); else ok(await c.from('museum_colours').delete().eq('slug', slug)); },

  // conversations: a user sees only their own (RLS), an admin sees all. Nothing here sends an email.
  async conversations() {
    const c = await client(), cs = ok(await c.from('conversations').select('*').order('updated_at', { ascending: false }).limit(100));
    if (!cs.length) return [];
    const [ps, ms] = await Promise.all([c.from('profiles').select('id, first_name, last_name, role').in('id', [...new Set(cs.map(x => x.user_id))]).then(ok),
      c.from('messages').select('conversation_id, body, from_admin, created_at').in('conversation_id', cs.map(x => x.id)).order('created_at', { ascending: false }).limit(400).then(ok)]);
    return cs.map(x => { const p = ps.find(y => y.id === x.user_id) || {}; return { ...x, name: [p.first_name, p.last_name].filter(Boolean).join(' '), role: p.role, last: (ms.find(m => m.conversation_id === x.id) || {}).body }; });
  },
  async messages(id) { const c = await client(); return ok(await c.from('messages').select('*').eq('conversation_id', id).order('created_at')); },
  async reply(id, body) {
    const c = await client(), { data } = await c.auth.getUser();
    ok(await c.from('messages').insert({ conversation_id: id, sender_id: data.user.id, from_admin: true, body }));
    ok(await c.from('conversations').update({ status: 'answered', updated_at: new Date().toISOString() }).eq('id', id));
  },
  async setConversation(id, status) { const c = await client(); ok(await c.from('conversations').update({ status, updated_at: new Date().toISOString() }).eq('id', id)); },

  async health() { const [issues, runs] = await Promise.all([gh('issues?labels=app-health&state=open'), gh('actions/runs?per_page=40')]); return { issues, runs: runs && runs.workflow_runs }; },
  async requests() { const c = await client(); return ok(await c.from('change_requests').select('*').order('created_at', { ascending: false }).limit(30)); },
  async addRequest(body) { const c = await client(); ok(await c.from('change_requests').insert({ body })); },
};

// --- mock (?guest) ----------------------------------------------------------------------------------------------------
const MOCKHID = new Set();
let W = null;                                                       // the mock world, built once from the app's demo data
const wait = (ms = 60) => new Promise(r => setTimeout(r, ms));
async function world() {
  if (W) return W;
  const d = await fetch(APP + 'data/demo/world.json').then(r => r.json());
  const day = n => new Date(Date.now() - n * 864e5).toISOString();
  const pick = d.artists.filter(a => d.works.some(w => w.artist === a.slug)).slice(0, 26);
  const artists = pick.map((a, i) => {
    const ws = d.works.filter(w => w.artist === a.slug).slice(0, 9);
    const status = i < 3 ? 'pending' : i === 3 ? 'changes' : i === 4 ? 'hidden' : 'approved';
    const id = 'a' + i;
    return { id, name: a.name, discipline: a.discipline, city: a.city, country: a.country, statement: a.statement, note: i === 3 ? 'Add sizes to your works, then we will put you live.' : null,
      instagram: i % 3 === 0 ? '@' + a.slug.replace(/-/g, '') : '', link: '', status, created_at: day(i < 3 ? 1 + i : 3 + i * 4), sent_at: status === 'pending' ? day(i + 1) : null,
      works: ws.map((w, j) => ({ id: `w${i}_${j}`, artist_id: id, title: w.title, year: w.year, medium: w.medium, width: w.size ? w.size[1] : null, height: w.size ? w.size[0] : null, depth: null, kind: i === 8 && j < 2 ? 'object' : 'work',
        image: abs(w.image), thumb: abs(w.image.replace(/\.jpg$/, '-s.jpg')), hidden: false, reviewed_at: status === 'approved' && j >= ws.length - 3 && i % 5 === 0 ? null : 'x', created_at: day(j) })) };
  });
  const msg = (n, from_admin, body) => ({ from_admin, body, created_at: day(n) });
  const convs = [
    { id: 'c1', name: 'Noa Levi', role: 'artist', subject: 'How do I add sizes to my works?', status: 'open', created_at: day(1), updated_at: day(0.2), msgs: [msg(1, false, 'Hi, I uploaded my works but I cannot find where to put the sizes. Can you point me?'), msg(0.2, false, 'Never mind the first part, I found the edit button. Is there a limit on the number of works?')] },
    { id: 'c2', name: 'Omer Katz', role: 'lover', subject: 'Following artists', status: 'answered', created_at: day(5), updated_at: day(4), msgs: [msg(5, false, 'Can I get a note when an artist I follow opens a show?'), msg(4, true, 'Not yet, but it is on our list. Thank you for asking.')] },
    { id: 'c3', name: 'Dana Mor', role: 'artist', subject: 'Request to remove a work', status: 'closed', created_at: day(12), updated_at: day(10), msgs: [msg(12, false, 'Please hide the blue triptych, it was sold.'), msg(10, true, 'Done, it is hidden.')] }];
  W = { convs, artists, requests: [{ id: 1, body: 'Add a way to see who followed which artist.', status: 'open', created_at: day(2) }],
    shows: [
      { id: 's1', kind: 'curated', title: 'Quiet Rooms', curator: 'Elad Amsalem', room: 'long-hall', paint: 'bone', centre: 148, status: 'published', created_at: day(6), plinths: [],
        text: 'Interiors where nobody is home.\n\nA short walk through rooms that hold their breath.', works: artists[5].works.slice(0, 4).map(w => ({ id: w.id, title: w.title, image: w.image, thumb: w.thumb, width: w.width, height: w.height, artist: artists[5].name })) },
      { id: 's3', kind: 'artist', owner_id: artists[6].id, title: 'Small Weather', status: 'published', created_at: day(9), room: 'white-cube', paint: '', centre: 150, plinths: [], text: '', works: artists[6].works.slice(0, 3).map(w => ({ id: w.id, title: w.title, image: w.image, thumb: w.thumb })) },
      { id: 's4', kind: 'artist', owner_id: artists[7].id, title: 'Before the Rain', status: 'draft', created_at: day(1), room: 'long-hall', paint: '', centre: 150, plinths: [], text: '', works: artists[7].works.slice(0, 5).map(w => ({ id: w.id, title: w.title, image: w.image, thumb: w.thumb })) },
      { id: 's2', kind: 'curated', title: 'Night Studies', curator: 'Elad Amsalem', room: 'black-box', paint: '', centre: 148, status: 'draft', created_at: day(2), plinths: [], text: '', works: [] }],
    profiles: Array.from({ length: 42 }, (_, i) => ({ first_name: ['Noa', 'Dana', 'Omer', 'Lior', 'Maya', 'Yoav'][i % 6], last_name: ['Levi', 'Cohen', 'Katz', 'Mor'][i % 4], role: i % 4 === 0 ? 'artist' : i % 7 === 0 ? '' : 'lover',
      country: ['Israel', 'Israel', 'USA', 'Germany', 'France'][i % 5], provider: i % 3 ? 'email' : 'google', created_at: day(i * 0.7) })) };
  return W;
}
const strip = a => { const { works, ...r } = a; return r; };
// the mock museum: three exhibitions made of the demo artists' works, two of them hung and in slots
let MU = null;
async function museum() {
  if (MU) return MU;
  const w = await world(), now = Date.now(), iso = n => new Date(now + n * 864e5).toISOString().slice(0, 10);
  const hang = (ws, start) => { let s = start; return ws.map((x, i) => { const wd = Math.max(30, Math.min(150, +x.width || 70)); const o = { id: x.id, title: x.title, artist: x.artist_name || '', year: x.year, medium: x.medium, kind: 'work', image: x.image, thumb: x.thumb, width: +x.width || 70, height: +x.height || 90, s: s + wd / 200, y: 1.5 }; s += wd / 100 + 0.7; return o; }); };
  const A = w.artists, nm = a => a.works.map(x => ({ ...x, artist_name: a.name }));
  const e1 = { id: 'x1', title: 'Quiet Rooms', curator: 'Elad Amsalem', text: 'Interiors where nobody is home.\n\nA short walk through rooms that hold their breath.', works: hang(nm(A[5]).slice(0, 5), 0.8), plinths: [] };
  const e2 = { id: 'x2', title: 'Small Weather', curator: 'Elad Amsalem', text: '', works: hang(nm(A[6]).slice(0, 4), 7), plinths: [] };
  const e3 = { id: 'x3', title: 'Night Studies', curator: 'Elad Amsalem', text: '', works: [], plinths: [] };
  for (const e of [e1, e2, e3]) { e.created_at = e.updated_at = new Date(now - 3 * 864e5).toISOString(); }
  const snap = e => ({ title: e.title, curator: e.curator, text: e.text, works: e.works, plinths: e.plinths, objects: {} });
  MU = { ex: [e1, e2, e3], slots: [
    { slot: 1, exhibition_id: 'x1', app_slug: null, live: true, from_date: null, to_date: null, colour: '#e3981c', content: snap(e1), published_at: new Date(now - 864e5).toISOString() },
    { slot: 2, exhibition_id: 'x2', app_slug: null, live: true, from_date: iso(20), to_date: iso(60), colour: null, content: snap(e2), published_at: new Date(now - 864e5).toISOString() },
    { slot: 3, exhibition_id: null, app_slug: 'celebration-virtual', live: true, from_date: null, to_date: null, colour: null, content: null, published_at: null }] };
  return MU;
}
let mockStreet = null, mockPlan = null, mockW = null;
const mockWork = () => mockW || (mockW = (() => { const t = n => new Date(Date.now() - n * 36e5).toISOString();
  return { items: [
    { id: 'w1', title: 'לאחד את חלון העריכה של התערוכות', details: 'היום יש שני מסכים לאותו דבר.', priority: 1, status: 'in_progress', area: 'museum', created_at: t(30), updated_at: t(2), created_by: 'owner', seen_by_lead_at: t(20) },
    { id: 'w2', title: 'סיור תלת-ממד לתערוכה החדשה', details: '', priority: 2, status: 'planned', area: 'tours', created_at: t(50), updated_at: t(40), created_by: 'owner', seen_by_lead_at: null }],
    notes: [{ id: 'n1', item_id: 'w1', author: 'owner', body: 'חשוב שזה יעבוד גם בטלפון.', created_at: t(29) }, { id: 'n2', item_id: 'w1', author: 'lead', body: 'ראיתי. מתחיל מהמסך המשותף ואבדוק בטלפון לפני שאסגור.', created_at: t(20) }] }; })());
let mockDraft = null, mockLiveAt = null, mockN = 0;
const mockMu = draftLayer({
  async readDraft() { await wait(); return jclone(mockDraft); },
  async stamp() { return String(mockN) + '|' + (window.__deskElsewhere || 0); },      // (__deskElsewhere: a test's "saved somewhere else")
  async writeDraft(part) { await wait(60); mockN++; mockDraft = { plan: null, slots: null, published_at: null, ...(mockDraft || {}), ...jclone(part) }; },
  async readLive() { await wait(); return { slots: jclone((await museum()).slots), plan: jclone(mockPlan), at: mockLiveAt }; },
  async writeLivePlan(plan) { mockPlan = jclone(plan); mockLiveAt = new Date().toISOString(); },
  async writeLiveSlots(rows) { (await museum()).slots = jclone(rows); },
});
const mock = {
  mode: 'mock',
  async session() { return { email: 'guest@demo' }; }, async returnFromLink() {}, async sendCode() {}, async verify() {}, async signOut() { location.search = ''; }, async isAdmin() { return true; },
  async workItems() { await wait(); return mockWork().items.map(x => ({ ...x })); },
  async workNotes() { return mockWork().notes.map(x => ({ ...x })); },
  async addWorkItem(row) { const x = { id: 'w' + Date.now(), created_at: new Date().toISOString(), updated_at: new Date().toISOString(), created_by: 'owner', seen_by_lead_at: null, ...row }; mockWork().items.unshift(x); return { ...x }; },
  async saveWorkItem(id, patch) { const x = mockWork().items.find(q => q.id === id); Object.assign(x, patch, { updated_at: new Date().toISOString() }); return { ...x }; },
  async addWorkNote(item_id, body, author = 'owner') { const m = mockWork(); m.notes.push({ id: 'n' + Date.now() + Math.random(), item_id, author, body, created_at: new Date().toISOString() }); m.items.find(q => q.id === item_id).updated_at = new Date().toISOString(); },
  async queue() {
    const w = await world(); await wait();
    const waiting = w.artists.filter(a => a.status === 'pending').map(a => ({ ...strip(a), works: a.works }));
    const groups = [];
    for (const a of w.artists.filter(a => a.status === 'approved')) { const fresh = a.works.filter(x => x.reviewed_at === null); if (fresh.length) groups.push({ id: a.id, name: a.name, works: fresh }); }
    return { waiting, groups, tours: [{ uid: 'a9', name: w.artists[9].name, title: 'Studio Walk', building: false, photos: 12, extra: 2, video: true, at: Date.now() - 2 * 864e5 }] };
  },
  async approveArtist(id) { const w = await world(), a = w.artists.find(x => x.id === id); a.status = 'approved'; a.note = null; const ids = a.works.filter(x => x.reviewed_at === null).map(x => x.id); a.works.forEach(x => { if (x.reviewed_at === null) x.reviewed_at = 'x'; }); return ids; },
  async setArtist(id, status, note) { const a = (await world()).artists.find(x => x.id === id); a.status = status; a.note = note || null; },
  async undoApprove(id, ids, note) { const a = (await world()).artists.find(x => x.id === id); a.status = 'pending'; a.note = note || null; a.works.forEach(x => { if (ids.includes(x.id)) x.reviewed_at = null; }); },
  async reviewWorks(okIds, hideIds) { (await world()).artists.forEach(a => a.works.forEach(x => { if (okIds.includes(x.id)) { x.reviewed_at = 'x'; x.hidden = false; } if (hideIds.includes(x.id)) { x.reviewed_at = 'x'; x.hidden = true; } })); },
  async undoReview(ids) { (await world()).artists.forEach(a => a.works.forEach(x => { if (ids.includes(x.id)) { x.reviewed_at = null; x.hidden = false; } })); },
  async artists() { await wait(); return (await world()).artists; },
  async people() { await wait(); return (await world()).profiles; },
  async hidden() { return [...MOCKHID]; },
  async setHidden(keys, on) { for (const k of keys) on ? MOCKHID.add(k) : MOCKHID.delete(k); },
  async shows() { await wait(); return [...(await world()).shows]; },
  async show(id) { return (await world()).shows.find(s => s.id === id) || null; },
  async saveShow(row, id) {
    const w = await world(); await wait(120);
    if (id) { const s = w.shows.find(x => x.id === id); Object.assign(s, row); return s; }
    const s = { id: 's' + Date.now(), kind: 'curated', created_at: new Date().toISOString(), ...row }; w.shows.unshift(s); return s;
  },
  async setShowStatus(id, status) { (await world()).shows.find(x => x.id === id).status = status; },
  async deleteShow(id) { const w = await world(); w.shows = w.shows.filter(x => x.id !== id); },
  async exhibitions() { await wait(); return (await museum()).ex.map(x => ({ ...x })); },
  async saveExhibition(row, id) {
    const m = await museum(); await wait(120);
    if (id) { const x = m.ex.find(q => q.id === id); Object.assign(x, row, { updated_at: new Date().toISOString() }); return { ...x }; }
    const x = { id: 'x' + Date.now(), created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...row }; m.ex.unshift(x); return { ...x };
  },
  async deleteExhibition(id) { const m = await museum(); m.ex = m.ex.filter(x => x.id !== id); m.slots.forEach(s => { if (s.exhibition_id === id) s.exhibition_id = null; }); },
  slots: () => mockMu.slots(), saveSlot: (slot, patch) => mockMu.saveSlot(slot, patch), clearSlot: slot => mockMu.clearSlot(slot),
  plan: () => mockMu.plan(), savePlan: (plan, force) => mockMu.savePlan(plan, force),
  draftState: () => mockMu.state(), draftError: () => mockMu.err(), onDraft: f => mockMu.on(f), museumRev: () => mockMu.rev(), publishMuseum: () => mockMu.publish(), revertMuseum: () => mockMu.revert(),
  async streetColours() { await wait(); return { ...(mockStreet || (mockStreet = {})) }; },
  async setStreetColour(slug, colour) { await wait(); mockStreet = mockStreet || {}; if (colour) mockStreet[slug] = colour; else delete mockStreet[slug]; },
  async conversations() { const w = await world(); await wait(); return w.convs.map(c => ({ ...c, last: c.msgs[c.msgs.length - 1].body })).sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at)); },
  async messages(id) { return [...(await world()).convs.find(c => c.id === id).msgs]; },
  async reply(id, body) { const c = (await world()).convs.find(x => x.id === id); c.msgs.push({ from_admin: true, body, created_at: new Date().toISOString() }); c.status = 'answered'; c.updated_at = new Date().toISOString(); },
  async setConversation(id, status) { (await world()).convs.find(c => c.id === id).status = status; },
  async health() {
    const t = n => new Date(Date.now() - n * 36e5).toISOString();
    return { issues: [], runs: [{ name: 'Open Studio app', status: 'completed', conclusion: 'success', created_at: t(3), html_url: '#' }, { name: 'Studio rooms', status: 'completed', conclusion: 'success', created_at: t(30), html_url: '#' },
      { name: 'Art map: exhibitions', status: 'completed', conclusion: 'failure', created_at: t(9), html_url: '#' }, { name: 'Supabase functions', status: 'completed', conclusion: 'success', created_at: t(70), html_url: '#' }] };
  },
  async requests() { return (await world()).requests; },
  async addRequest(body) { (await world()).requests.unshift({ id: Date.now(), body, status: 'open', created_at: new Date().toISOString() }); },
};

export const api = guest ? mock : real;
export const db = client;      // the Supabase client itself, for a tab that reads a table of its own (phones.js: phone_vitals)
export { abs };
