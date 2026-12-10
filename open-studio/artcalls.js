// Open calls and residencies on the art map, for artists only (10.12, direction A: studio/design/open-calls/DIRECTIONS.md).
// Loaded by artmap.js ONLY when the signed-in person is an artist: an art lover's phone never downloads this file or data/art/calls.json.
// What it adds to the map: a first chip "Open calls" (the sheet becomes a deadline list), black tags that hang on the organiser's place
// (date · organiser), off-screen ones counted at the map's edge, an "Abroad" world view for residencies, and a call card with Save
// (a calendar file with alerts 7 days and 1 day before). A call with no place is listed, never given a made-up pin.
// Data: data/art/calls.json, written daily by artmap/calls.py.

const DAY = 864e5;
const KIND = { solo: 'Solo show', group: 'Group show', project: 'Project', curatorial: 'Curatorial', residency: 'Residency', prize: 'Prize or grant' };
const WHAT = {
  solo: 'Open for proposals for solo exhibitions.', group: 'Open for proposals for a group show.', project: 'Open for project proposals.',
  curatorial: 'Open for curatorial proposals.', residency: 'A residency that is taking applications.', prize: 'A prize or grant that is taking applications.' };
const SRC = { 'erev-rav': 'Erev Rav', igud: 'The Artists’ Association', artport: 'Artport', resartis: 'Res Artis' };
const TAG = '<svg class="oc-glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h11.4c.5 0 1 .2 1.3.6L21.5 12l-4.3 6.4c-.3.4-.8.6-1.3.6H4.5A1.5 1.5 0 0 1 3 17.5z" fill="currentColor"/></svg>';
const MARK = on => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.5h10a1 1 0 0 1 1 1V20l-6-4.2L6 20V4.5a1 1 0 0 1 1-1z" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
const ARROWS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
const SAVED_KEY = 'os-saved-calls', GUIDE_KEY = 'os-calls-guide';
const GUIDE = { title: 'Calls, only for artists', text: 'Open calls for group and solo shows in Israel, and residencies around the world. They sit on the map beside the galleries, by their deadlines, and change every day. Art lovers never see them.' };

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const iso = d => d.toLocaleDateString('en-CA');
const at = s => new Date(s + 'T12:00:00');
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const mon = d => d.toLocaleDateString('en-GB', { month: 'short' }).toUpperCase().replace('.', '');
const wd = d => d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

let fetched = null;                                    // calls.json is asked for once, whatever the number of times the map is opened

export async function init(ctx) {
  const { root, places, km, away, repaint, choose, deselect, me } = ctx;
  const j = await (fetched = fetched || fetch('data/art/calls.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null));
  if (!j || !Array.isArray(j.calls)) return null;
  const byPlace = new Map(places.map(p => [p.id, p]));
  const today = () => iso(new Date());
  const left = c => c.deadline ? Math.round((at(c.deadline) - at(today())) / DAY) : null;
  const byDate = (a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999') || a.title.localeCompare(b.title);
  const calls = j.calls.filter(c => !c.deadline || c.deadline >= today()).map(c => ({ ...c, place: c.place_id ? byPlace.get(c.place_id) || null : null })).sort(byDate);
  const isAbroad = c => c.source === 'resartis' || (c.country && c.country !== 'Israel');
  const home = calls.filter(c => !isAbroad(c)), abroad = calls.filter(isAbroad);
  const readTxt = j.read === today() ? 'read today' : j.read ? `read ${at(j.read).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : '';
  const saved = new Set(lsGet(SAVED_KEY, []));
  const st = { on: false, view: 'list', id: null, seg: 'closing', country: null, more: 20 };
  let map = null, GL = null, layer = null, abBtn = null, nodes = [], edges = [], mode = 'home', saved$ = null, raf = 0;
  const stage = root.querySelector('.am-stage');
  const hidden = ['art-wash', 'art-glow', 'art-dot', 'art-3d', 'art-ring', 'art-label'];

  // --- words ---------------------------------------------------------------------------------------------------------
  const whenOf = c => {
    const n = left(c);
    if (n === null) return { block: ['·', 'OPEN'], soon: false, line: 'Check the call for its date' };
    const d = at(c.deadline), soon = n <= 7;
    return { block: [String(d.getDate()), mon(d)], soon, n, hand: soon ? (n <= 0 ? 'closes today' : n === 1 ? 'closes tomorrow' : `${n} days left`) : '',
      line: `Closes ${wd(d)} · ${n <= 0 ? 'today' : n === 1 ? '1 day' : n + ' days'}` };
  };
  const where = c => {
    if (c.place) return c.place.city || '';
    if (isAbroad(c)) return c.country === 'Online' ? 'Online' : c.country || '';
    return c.city || '';
  };
  const orgOf = c => c.organiser || (c.place && c.place.name) || '';
  const meta = c => {
    const parts = [KIND[c.kind] || 'Call', orgOf(c) && !isAbroad(c) ? orgOf(c) : '', where(c)].filter(Boolean);
    if (!isAbroad(c) && !c.place && !orgOf(c) && !where(c)) parts.push('no place named yet');
    if (c.intakes) parts.push(`${c.intakes.length} intakes`);
    if (isAbroad(c)) parts.push('read on Res Artis');
    return parts.join(' · ');
  };
  const row = c => {
    const w = whenOf(c), on = saved.has(c.id);
    return `<div class="oc-row"><button type="button" class="oc-open" data-call="${esc(c.id)}">
      <span class="am-date oc-d${w.soon ? ' soon' : ''}"><b>${esc(w.block[0])}</b>${esc(w.block[1])}</span>
      <span class="am-rt"><b dir="auto">${esc(c.title)}</b><span class="am-m">${esc(meta(c))}</span>${w.hand ? `<span class="oc-soon lh">${esc(w.hand)}</span>` : ''}</span></button>
      <button type="button" class="oc-save" data-save="${esc(c.id)}" aria-pressed="${on}" aria-label="${on ? 'Saved: remove' : 'Save'}: ${esc(c.title)}">${MARK(on)}</button></div>`;
  };
  const sub = (n, one, many) => `<b>${n}</b> ${n === 1 ? one : many}`;

  // --- the chip, the sheet ---------------------------------------------------------------------------------------------------
  const chip = () => `<button type="button" class="oc-chip" data-calls aria-pressed="${st.on}">${TAG}Open calls <span>${home.length}</span></button>`;

  function sheetHtml() {
    if (!st.on) return null;
    if (st.view === 'call') { const c = calls.find(x => x.id === st.id); if (c) return card(c); st.view = 'list'; }
    return st.view === 'abroad' ? abroadView() : listView();
  }

  function listView() {
    return `<header class="am-head oc-head"><p class="am-k2">For artists · only you see this</p><h1 class="am-title">Open calls</h1>
        <p class="am-sum">${sub(home.length, 'open in Israel', 'open in Israel')} <span>·</span> ${sub(abroad.length, 'residency abroad', 'residencies abroad')}${readTxt ? ` <span>·</span> ${readTxt}` : ''}</p></header>
      ${ctx.kindsRow()}
      <section class="am-sec"><h2>Closing first</h2>${home.length ? home.map(row).join('') : '<p class="am-empty">Nothing open in Israel right now. We read the calls every morning.</p>'}</section>
      <button type="button" class="am-more oc-world" data-abroad>${abroad.length} residencies abroad →</button>
      <p class="am-credit">Calls are read each morning from Erev Rav, the Artists’ Association, Artport and Res Artis. Facts and a link only; every call is read on its organiser’s page.</p>`;
  }

  function abroadView() {
    const online = abroad.filter(c => c.country === 'Online');
    let rows = st.seg === 'online' ? online : abroad;
    if (st.country) rows = rows.filter(c => st.country.includes(c.country));
    let body;
    if (st.seg === 'country') {
      const g = new Map(); rows.forEach(c => { const k = c.country || 'Elsewhere'; g.set(k, [...(g.get(k) || []), c]); });
      body = [...g.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => `<h3 class="oc-cn">${esc(k)} <span>${v.length}</span></h3>${v.map(row).join('')}`).join('');
    } else {
      body = rows.slice(0, st.more).map(row).join('') + (rows.length > st.more ? `<button type="button" class="am-more" data-oc-more>Show more</button>` : '');
    }
    return `<header class="am-head oc-head"><p class="am-k2">Residencies · from Res Artis</p><h1 class="am-title">Abroad</h1>
        <p class="am-sum">${sub(abroad.length, 'call open', 'calls open')}${readTxt ? ` <span>·</span> ${readTxt}` : ''}</p></header>
      <div class="oc-seg" role="group" aria-label="Order">${[['closing', 'Closing first'], ['country', 'By country'], ['online', `Online`]].map(([k, t]) => `<button type="button" data-seg="${k}" aria-pressed="${st.seg === k}">${t}</button>`).join('')}</div>
      ${st.country ? `<p class="oc-filter">Showing ${esc(st.country.join(', '))} <button type="button" data-country="">Show all</button></p>` : ''}
      <section class="am-sec">${body || '<p class="am-empty">Nothing here right now.</p>'}</section>
      <button type="button" class="am-more oc-world" data-abroad="off">← Back to Israel</button>`;
  }

  function card(c) {
    const w = whenOf(c), n = left(c), on = saved.has(c.id);
    const total = c.opens && c.deadline ? Math.max(1, Math.round((at(c.deadline) - at(c.opens)) / DAY)) : 0;
    const pct = total ? clamp(Math.round(((at(today()) - at(c.opens)) / DAY) / total * 100), 0, 100) : null;
    const others = c.place ? calls.filter(x => x.place === c.place && x !== c) : [];
    const src = (SRC[c.source] || c.source) + (c.seen ? `, ${at(c.seen).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : '') + (c.relay ? ' · the organiser’s own page' : '');
    const dist = c.place && me() ? ` · ${away(km(me().at, c.place.at))}` : '';
    return `<article class="am-card oc-card">
      <div class="am-card-top"><span class="am-kind oc-kind">${TAG}Open call · ${esc(KIND[c.kind] || '')}</span><button type="button" class="am-x" data-oc-close aria-label="Close">×</button></div>
      <h2 dir="auto">${esc(c.title)}</h2>
      <p class="am-m oc-org">${c.place ? `<button type="button" class="oc-link" data-oc-place="${esc(c.place.id)}"><bdi>${esc(orgOf(c))}</bdi></button>` : orgOf(c) ? `<bdi>${esc(orgOf(c))}</bdi>` : ''}${[where(c)].filter(Boolean).map(x => `${orgOf(c) ? ' · ' : ''}${esc(x)}`).join('')}${dist}${!c.place && !isAbroad(c) && !orgOf(c) && !where(c) ? 'no place named yet' : ''}</p>
      ${pct !== null ? `<div class="oc-span" aria-hidden="true"><i class="oc-round" style="--p:${pct}%"></i></div><div class="oc-span-k"><span>Opened ${esc(at(c.opens).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }))}</span><span>${esc(w.line.replace('Closes', 'Closes').toUpperCase())}</span></div>`
        : `<p class="oc-date">${esc(w.line)}</p>`}
      ${w.hand ? `<p class="oc-hand lh">${esc(w.hand)}</p>` : ''}
      <dl class="oc-dl"><div><dt>What</dt><dd>${esc(WHAT[c.kind] || WHAT.project)}</dd></div>
        ${c.intakes ? `<div><dt>Intakes</dt><dd class="oc-int">${c.intakes.map(i => `<a href="${esc(i.link)}" target="_blank" rel="noopener">${/[a-z]/i.test(i.label) ? esc(i.label) + ' \u00b7 ' : ''}closes ${i.deadline ? esc(at(i.deadline).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })) : 'see the call'}</a>`).join('')}</dd></div>` : ''}
        <div><dt>Fee</dt><dd>${c.fee ? (c.fee === 'free' ? 'Free' : esc(c.fee)) : 'Check the call'}</dd></div>
        <div><dt>Found on</dt><dd>${esc(src)}</dd></div></dl>
      <div class="oc-acts"><a class="oc-read" href="${esc(c.link)}" target="_blank" rel="noopener">Read the call ↗</a>
        <button type="button" class="oc-savebig" data-save="${esc(c.id)}" aria-pressed="${on}">${MARK(on)}<span>${on ? 'Saved' : 'Save'}</span></button></div>
      <p class="oc-note">${c.deadline ? (on ? 'Saved. Your calendar file alerts you 7 days and 1 day before it closes.' : 'Saved calls get a reminder a week before and the day before. Add to your calendar too.') : 'This call states no closing date we could read. Check it on the organiser’s page.'}
        ${c.deadline ? `<button type="button" class="oc-link" data-ics="${esc(c.id)}">Add to calendar</button>` : ''}</p>
      ${others.length ? `<h3 class="oc-cn">Also open at ${esc(c.place.name)}</h3>${others.map(row).join('')}` : ''}
    </article>`;
  }

  // --- calendar file: the deadline, with alerts 7 days and 1 day before ---------------------------------------------------
  function icsOf(c) {
    const d = c.deadline.replaceAll('-', ''), stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
    const t = s => String(s || '').replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
    const fold = l => { const out = []; while (l.length > 74) { out.push(l.slice(0, 74)); l = ' ' + l.slice(74); } out.push(l); return out; };
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Open Studio//Open calls//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
      `UID:call-${c.id}@open-studio`, `DTSTAMP:${stamp}`, `DTSTART:${d}T090000`, `DTEND:${d}T093000`, `SUMMARY:${t('Closes today: ' + c.title)}`,
      `DESCRIPTION:${t([orgOf(c), where(c), c.link].filter(Boolean).join(' · '))}`, `URL:${c.link}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Closes in a week', 'TRIGGER:-P7D', 'END:VALARM',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Closes tomorrow', 'TRIGGER:-P1D', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'];
    return lines.flatMap(fold).join('\r\n') + '\r\n';
  }
  function download(c) {
    if (!c.deadline) return;
    const url = URL.createObjectURL(new Blob([icsOf(c)], { type: 'text/calendar;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `open-call-${c.id}.ics`; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  // --- the map: tags on the organisers' places, counts at the edge, the world view ---------------------------------------
  // items: {key, at:[lat,lng], calls:[...], edge: group name}
  function items() {
    if (mode === 'abroad') {
      // by country first, then countries that would sit under one finger on the world view (Spain and Portugal) share a diamond
      const g = new Map();
      abroad.filter(c => c.lat != null && c.lng != null).forEach(c => { (g.get(c.country) || g.set(c.country, { key: c.country, keys: [c.country], at: [c.lat, c.lng], calls: [], edge: regionOf(c.lat, c.lng) }).get(c.country)).calls.push(c); });
      const out = [];
      [...g.values()].sort((a, b) => b.calls.length - a.calls.length).forEach(it => {
        const near = out.find(o => Math.abs(o.at[0] - it.at[0]) < 6 && Math.abs(o.at[1] - it.at[1]) < 16);
        if (near) { near.calls.push(...it.calls); near.keys.push(it.key); } else out.push(it);
      });
      return out;
    }
    const g = new Map();
    home.filter(c => c.place).forEach(c => { (g.get(c.place.id) || g.set(c.place.id, { key: c.place.id, at: c.place.at, place: c.place, calls: [], edge: c.place.city || 'Elsewhere' }).get(c.place.id)).calls.push(c); });
    return [...g.values()];
  }
  const regionOf = (lat, lng) => lng < -30 ? 'Americas' : lng > 100 && lat < -10 ? 'Oceania' : lng > 55 ? 'Asia' : lat < 20 ? 'Africa' : lng < -9 || lat > 66 ? 'Far north' : 'Europe';
  const short = s => { const t = String(s || '').replace(/\b(gallery|museum|the)\b/ig, '').replace(/\s+/g, ' ').trim() || String(s || ''); return t.length > 16 ? t.slice(0, 15).trim() + '…' : t; };

  function tagText(it) {
    const first = it.calls[0], w = whenOf(first);
    if (mode === 'abroad') return `${it.key}${it.calls.length > 1 ? ' ' + it.calls.length : ''}`;
    return `${first.deadline ? w.block[0] + ' ' + w.block[1] : 'OPEN'} · ${short(orgOf(first) || it.place.name)}${it.calls.length > 1 ? ' +' + (it.calls.length - 1) : ''}`.toUpperCase();
  }

  function build() {
    if (!layer) return;
    layer.replaceChildren(); nodes = []; edges = [];
    if (!st.on || !map) { layer.hidden = true; return; }
    layer.hidden = false;
    const list = items(), groups = [...new Set(list.map(i => i.edge))];
    list.forEach((it, i) => {
      const el = document.createElement('div');
      el.className = mode === 'abroad' ? 'oc-g oc-ab' : 'oc-g';
      if (!reduced()) el.style.setProperty('--i', Math.min(i, 12));
      el.innerHTML = mode === 'abroad'
        ? `<i class="oc-pin dia" aria-hidden="true"></i><button type="button" class="oc-dia" data-oc-pin="${esc(it.key)}" aria-label="${esc(it.keys.join(', '))}: ${it.calls.length} residenc${it.calls.length > 1 ? 'ies' : 'y'}"><span class="oc-t"><span class="oc-tt">${esc(tagText(it))}</span></span></button>`
        : `<i class="oc-pin oc-round" aria-hidden="true" style="--c:${esc(ctx.colour(it.place))}"></i><button type="button" class="oc-tag" data-oc-pin="${esc(it.key)}" aria-label="Open call: ${esc(it.calls[0].title)}"><span class="oc-t"><span class="oc-tt">${esc(tagText(it))}</span></span></button>`;
      layer.append(el); nodes.push({ it, el, btn: el.querySelector('button'), w: 0, seen: false });
    });
    groups.forEach(name => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'oc-edge'; b.dataset.edge = name; b.hidden = true;
      layer.append(b); edges.push({ name, el: b, pts: [], n: 0 });
    });
    place();
  }

  // what an edge count is called: the place itself when it is one place, else the town (or the region, abroad)
  const label = e => e.names.size === 1 && mode !== 'abroad' ? `${short([...e.names][0])}${e.n > 1 ? ' ' + e.n : ''}` : `${e.name} ${e.n}`;

  function place() {
    if (!layer || layer.hidden || !map) return;
    const W = stage.clientWidth, H = stage.clientHeight, L = 8, R = W - 8, T = 64, B = H - 66;
    edges.forEach(e => { e.pts = []; e.n = 0; e.names = new Set(); });
    nodes.forEach(n => {
      const raw = map.project([n.it.at[1], n.it.at[0]]);
      // counted at the edge only when truly out of the view; a place just under a button or the sheet keeps its tag, nudged inside
      const inside = raw.x >= 0 && raw.x <= W && raw.y >= 0 && raw.y <= H - 28;
      const p = { x: clamp(raw.x, L + 10, R - 10), y: clamp(raw.y, T, B) };
      n.el.hidden = !inside;
      if (!inside) { const e = edges.find(e => e.name === n.it.edge); if (e) { e.pts.push(raw); e.n += n.it.calls.length; e.names.add(n.it.place ? n.it.place.name : n.it.key); } return; }
      if (!n.w) n.w = n.btn.offsetWidth || 150;
      n.pt = p;
      const flip = p.x + 14 + n.w > R, left = flip ? p.x - 14 - n.w : p.x + 14;
      const shift = clamp(left, L, R - n.w) - left;
      n.el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`;
      n.el.style.setProperty('--sx', shift.toFixed(1) + 'px');
      n.el.classList.toggle('flip', flip);
    });
    // the counts at the edge: where the rest of the calls are, one marker per town (or region), pointing the way
    const cx = W / 2, cy = (T + B) / 2, used = [];
    nodes.forEach(n => { if (!n.el.hidden && n.pt) used.push({ l: n.el.classList.contains('flip') ? n.pt.x - n.w - 26 : n.pt.x - 24, t: n.pt.y - 14, w: n.w + 50 }); });                 // (nor over a tag or a diamond)
    [abBtn, root.querySelector('#amLocate')].forEach(b => { if (b && !b.hidden) used.push({ l: b.offsetLeft, t: b.offsetTop, w: b.offsetWidth }); });   // (not over the map's own buttons)
    edges.forEach(e => {
      if (!e.n) { e.el.hidden = true; return; }
      const avg = e.pts.reduce((s, p) => ({ x: s.x + p.x / e.pts.length, y: s.y + p.y / e.pts.length }), { x: 0, y: 0 });
      const dx = avg.x - cx, dy = avg.y - cy;
      const s = Math.min(dx ? ((dx > 0 ? R : L) - cx) / dx : 9e9, dy ? ((dy > 0 ? B : T) - cy) / dy : 9e9);
      const x = cx + dx * s, y = cy + dy * s;
      const ang = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360, arrow = ARROWS[Math.round(ang / 45) % 8];
      e.el.innerHTML = `<span>${esc(label(e).toUpperCase())}</span> <i aria-hidden="true">${arrow}</i>`;
      e.el.hidden = false;
      const w = e.el.offsetWidth || 120, h = e.el.offsetHeight || 30;
      let l = clamp(x - w / 2, L, R - w), t = clamp(y - h / 2, T, B - h);
      const free = tt => used.every(u => Math.abs(u.t - tt) >= 46 || l >= u.l + u.w + 8 || l + w + 8 <= u.l);
      t = Array.from({ length: Math.max(1, Math.floor((B - h - T) / 6) + 1) }, (_, i) => T + i * 6).sort((a, b) => Math.abs(a - t) - Math.abs(b - t)).find(free);
      if (t === undefined) { e.el.hidden = true; return; }                            // no free place for it: better unsaid than over a finger's target
      t = clamp(t, T, B - h); used.push({ l, t, w });
      e.el.style.left = l.toFixed(0) + 'px'; e.el.style.top = t.toFixed(0) + 'px';
    });
  }
  const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; place(); }); };

  function dim(on) {
    if (!map) return;
    const set = (l, p, v) => { if (map.getLayer(l)) map.setPaintProperty(l, p, v); };
    set('art-wash', 'circle-opacity', on ? ['case', ['get', 'on'], 0.08, 0.04] : ['case', ['get', 'on'], 0.2, 0.09]);
    set('art-glow', 'circle-opacity', on ? ['case', ['get', 'on'], 0.17, 0.07] : ['case', ['get', 'on'], 0.42, 0.18]);
    set('art-dot', 'circle-opacity', on ? 0.4 : ['case', ['==', ['get', 'tier'], 'listed'], 0.7, 1]);
    set('art-dot', 'circle-stroke-opacity', on ? 0.4 : ['case', ['==', ['get', 'tier'], 'listed'], 0.7, 1]);
    set('art-3d', 'fill-extrusion-opacity', ['interpolate', ['linear'], ['zoom'], 13.2, 0, 14, on ? 0.4 : 0.97]);
    set('art-label', 'text-opacity', on ? 0.45 : 1);
  }
  const showArt = on => { if (map) hidden.forEach(l => map.getLayer(l) && map.setLayoutProperty(l, 'visibility', on ? 'visible' : 'none')); root.classList.toggle('oc-world-on', !on); };
  const fly = (o, quick) => map && (reduced() || quick ? map.jumpTo(o) : map.flyTo({ ...o, duration: 1200, essential: false }));

  let before = null;
  function goAbroad() {
    if (mode === 'abroad' || !map) { st.view = 'abroad'; st.seg = 'closing'; st.country = null; repaint(); return; }
    before = { center: map.getCenter(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() };
    mode = 'abroad'; st.view = 'abroad'; st.seg = 'closing'; st.country = null;
    deselect(); showArt(false);
    const o = { center: [14, 44], zoom: 2.4, pitch: 0, bearing: 0 };
    try { const cam = map.cameraForBounds([[-14, 28], [42, 62]], { padding: { top: 70, bottom: 50, left: 14, right: 14 } }); if (cam) { o.center = cam.center; o.zoom = cam.zoom; } } catch {}
    fly(o);
    drawMe(true); abBtn.textContent = 'Israel'; abBtn.setAttribute('aria-pressed', 'true');
    build(); repaint();
  }
  function goHome(keepView) {
    if (mode !== 'abroad') { if (!keepView) { st.view = 'list'; repaint(); } return; }
    mode = 'home'; st.view = 'list'; st.country = null; showArt(true); drawMe(false);
    if (before) fly(before);
    if (abBtn) { abBtn.textContent = 'Abroad'; abBtn.setAttribute('aria-pressed', 'false'); }
    build(); repaint();
  }
  let dot = null;
  function drawMe(on) {                            // your own blue dot, so the distance to Europe can be felt
    if (dot) { dot.remove(); dot = null; }
    if (!on || !GL || !map || !me()) return;
    const e = document.createElement('div'); e.className = 'oc-me oc-round'; e.setAttribute('aria-hidden', 'true');
    dot = new GL.Marker({ element: e }).setLngLat([me().at[1], me().at[0]]).addTo(map);
  }

  // --- opening and closing the layer ----------------------------------------------------------------------------------------
  function setOn(v) {
    if (st.on === v) return;
    st.on = v; root.classList.toggle('oc-on', v);
    if (v) { st.view = 'list'; mode = 'home'; if (abBtn) abBtn.hidden = false; dim(true); }
    else { if (mode === 'abroad') goHome(true); st.view = 'list'; if (abBtn) abBtn.hidden = true; dim(false); drawMe(false); }
    build();
  }
  function open(id, flyTo = true) {
    const c = calls.find(x => x.id === id); if (!c) return;
    deselect();
    st.on = true; st.view = 'call'; st.id = id; root.classList.add('oc-on');
    if (abBtn) abBtn.hidden = false;
    if (flyTo && map && c.place && mode !== 'abroad') { fly({ center: [c.place.at[1], c.place.at[0]], zoom: Math.max(map.getZoom(), 15.2) }); }
    if (flyTo && map && mode === 'abroad' && c.lat != null) { /* the world view stays: the pin is already in it */ }
    repaint();
    root.querySelector('.am-sheet').scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' });
  }
  function backToList() { st.view = mode === 'abroad' ? 'abroad' : 'list'; repaint(); }

  // --- the sheet's controls ------------------------------------------------------------------------------------------------
  function wire(sheet) {
    sheet.querySelectorAll('[data-calls]').forEach(b => b.onclick = () => { setOn(!st.on); repaint(); });
    sheet.querySelectorAll('[data-call]').forEach(b => b.onclick = () => open(b.dataset.call));
    sheet.querySelectorAll('[data-save]').forEach(b => b.onclick = e => {
      e.stopPropagation();
      const c = calls.find(x => x.id === b.dataset.save); if (!c) return;
      const was = saved.has(c.id);
      if (was) saved.delete(c.id); else saved.add(c.id);
      lsSet(SAVED_KEY, [...saved]);
      if (!was) download(c);                       // Save also hands over the calendar file: the alerts live there
      repaint();
    });
    sheet.querySelectorAll('[data-ics]').forEach(b => b.onclick = () => { const c = calls.find(x => x.id === b.dataset.ics); if (c) download(c); });
    sheet.querySelectorAll('[data-abroad]').forEach(b => b.onclick = () => b.dataset.abroad === 'off' ? goHome() : goAbroad());
    sheet.querySelectorAll('[data-seg]').forEach(b => b.onclick = () => { st.seg = b.dataset.seg; st.more = 20; repaint(); });
    sheet.querySelectorAll('[data-country]').forEach(b => b.onclick = () => { st.country = b.dataset.country || null; repaint(); });
    sheet.querySelectorAll('[data-oc-more]').forEach(b => b.onclick = () => { st.more += 20; repaint(); });
    sheet.querySelectorAll('[data-oc-close]').forEach(b => b.onclick = backToList);
    sheet.querySelectorAll('[data-oc-place]').forEach(b => b.onclick = () => { choose(b.dataset.ocPlace); });
  }

  function attach(m, gl) {
    map = m; GL = gl;
    layer = document.createElement('div'); layer.className = 'oc-layer'; layer.hidden = true;
    stage.append(layer);
    abBtn = document.createElement('button'); abBtn.type = 'button'; abBtn.className = 'oc-abroad'; abBtn.textContent = 'Abroad'; abBtn.hidden = !st.on;
    abBtn.setAttribute('aria-pressed', 'false');
    abBtn.onclick = () => mode === 'abroad' ? goHome() : goAbroad();
    stage.append(abBtn);
    layer.addEventListener('click', e => {
      const edge = e.target.closest('.oc-edge'), pin = e.target.closest('[data-oc-pin]');
      if (pin) {
        const it = nodes.find(n => n.it.key === pin.dataset.ocPin);
        if (!it) return;
        if (mode === 'abroad') { st.view = 'abroad'; st.seg = 'country'; st.country = it.it.keys; st.more = 20; repaint(); root.querySelector('.am-sheet').scrollIntoView({ block: 'start', behavior: 'smooth' }); }
        else open(it.it.calls[0].id, false);
      } else if (edge) {
        const e2 = edges.find(x => x.el === edge), its = nodes.filter(n => n.it.edge === e2.name);
        if (!its.length) return;
        if (mode === 'abroad') {
          let w = 180, s = 90, ea = -180, n = 90; its.forEach(({ it }) => { w = Math.min(w, it.at[1]); ea = Math.max(ea, it.at[1]); s = Math.min(s, it.at[0]); n = Math.max(n, 0, it.at[0]); });
          map.fitBounds([[w - 6, s - 6], [ea + 6, Math.max(n, s + 4) + 6]], { padding: { top: 80, bottom: 60, left: 20, right: 20 }, duration: reduced() ? 0 : 1200, maxZoom: 5 });
        } else {
          const lat = its.reduce((a, n) => a + n.it.at[0], 0) / its.length, lng = its.reduce((a, n) => a + n.it.at[1], 0) / its.length;
          fly({ center: [lng, lat], zoom: Math.max(map.getZoom(), 14.4) });
        }
      }
    });
    map.on('move', schedule); map.on('resize', schedule);
    new ResizeObserver(schedule).observe(stage);
    if (st.on) { dim(true); build(); }
  }

  // --- the guide card: the first time an artist opens the map ---------------------------------------------------------------
  function guide() {
    if (lsGet(GUIDE_KEY, false) || root.querySelector('.oc-guide') || document.querySelector('.tour')) return;
    const g = document.createElement('div');
    g.className = 'oc-guide'; g.setAttribute('role', 'dialog'); g.setAttribute('aria-modal', 'true'); g.setAttribute('aria-labelledby', 'ocgT');
    g.innerHTML = `<div class="oc-gc"><figure><img src="icons/guide/a6.jpg" alt="" width="480" height="677" decoding="async"></figure>
      <p class="am-k2">New · for artists</p><h2 id="ocgT">${GUIDE.title}</h2><p>${GUIDE.text}</p>
      <div class="oc-gb"><button type="button" class="oc-gno" data-g="later">Not now</button><button type="button" class="oc-gyes" data-g="show">Show me</button></div></div>`;
    const done = show => {
      lsSet(GUIDE_KEY, true);
      import('./auth.js').then(m => m.markSeen && m.markSeen('calls-guide')).catch(() => {});
      g.classList.add('out'); setTimeout(() => g.remove(), reduced() ? 0 : 200);
      if (show) { setOn(true); repaint(); }
    };
    g.querySelector('[data-g=later]').onclick = () => done(false);
    g.querySelector('[data-g=show]').onclick = () => done(true);
    g.addEventListener('keydown', e => { if (e.key === 'Escape') done(false); });
    root.append(g);
    requestAnimationFrame(() => { g.classList.add('in'); const c = g.querySelector('.oc-gc'); c.tabIndex = -1; c.focus({ preventScroll: true }); });
  }

  return { chip, html: sheetHtml, wire, attach, guide, on: () => st.on, off: () => setOn(false), open, count: home.length, abroadCount: abroad.length,
    isOn: () => st.on, mode: () => mode, items: () => nodes.length };
}
