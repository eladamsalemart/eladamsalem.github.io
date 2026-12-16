// Open calls and residencies on the art map, for artists only (10.12, direction A: studio/design/open-calls/DIRECTIONS.md).
// Loaded by artmap.js ONLY when the signed-in person is an artist: an art lover's phone never downloads this file or data/art/calls.json.
// 11.12 (owner, second word): a smaller second row under the kinds row, "For artists only", with two chips: Open calls (ink) and Residencies
// (umber), off by default, each its own colour, never mixed with the galleries. A chip on = its markers on the map in its colour (off-screen
// ones counted at the map's edge) and its list under the rows (deadline first, nearest first, past ones gone); a call card with Save
// (a calendar file with alerts 7 days and 1 day before). A call with no place is listed, never given a made-up pin.
// Data: data/art/calls.json, written daily by artmap/calls.py.

import { t as tr, isHe, loc } from './i18n/i18n.js';      // (English is the key; Hebrew from i18n/he.js)

const DAY = 864e5;
const KIND = {   // (shown through tr())
  solo: 'Solo show', group: 'Group show', project: 'Project', curatorial: 'Curatorial', residency: 'Residency', prize: 'Prize or grant' };
const WHAT = {
  solo: 'Open for proposals for solo exhibitions.', group: 'Open for proposals for a group show.', project: 'Open for project proposals.',
  curatorial: 'Open for curatorial proposals.', residency: 'A residency that is taking applications.', prize: 'A prize or grant that is taking applications.' };
const SRC = { 'erev-rav': 'Erev Rav', igud: 'The Artists’ Association', artport: 'Artport', resartis: 'Res Artis', mail: 'Open-call newsletters' };
const TAG = '<svg class="oc-glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h11.4c.5 0 1 .2 1.3.6L21.5 12l-4.3 6.4c-.3.4-.8.6-1.3.6H4.5A1.5 1.5 0 0 1 3 17.5z" fill="currentColor"/></svg>';
const MARK = on => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.5h10a1 1 0 0 1 1 1V20l-6-4.2L6 20V4.5a1 1 0 0 1 1-1z" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
const ARROWS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
const CHIP = { call: { label: 'Open calls', c: '#1B1A17' }, res: { label: 'Residencies', c: '#8A4B14' } };
const SAVED_KEY = 'os-saved-calls', GUIDE_KEY = 'os-calls-guide';
const GUIDE = { title: 'Calls, only for artists', text: 'Open calls for group and solo shows in Israel, and residencies around the world. They sit under the kinds row as two chips, Open calls and Residencies, each in its own colour on the map, and change every day. Art lovers never see them.' };

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const iso = d => d.toLocaleDateString('en-CA');
const at = s => new Date(s + 'T12:00:00');
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const mon = d => d.toLocaleDateString(loc, { month: 'short' }).toUpperCase().replace('.', '');
const wd = d => d.toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: isHe ? 'long' : 'short' });
const dm = d => d.toLocaleDateString(loc, { day: 'numeric', month: isHe ? 'long' : 'short' });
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
  // residencies outside Israel sit on the map by country; worldwide open calls from newsletters (no place on the map) are in the Open calls list
  const isAbroad = c => c.source === 'resartis' || (c.kind === 'residency' && c.country && c.country !== 'Israel');
  const home = calls.filter(c => !isAbroad(c)), abroad = calls.filter(isAbroad);
  const readTxt = j.read === today() ? tr('read today') : j.read ? tr('read {date}', { date: dm(at(j.read)) }) : '';
  const saved = new Set(lsGet(SAVED_KEY, []));
  const st = { on: { call: false, res: false }, view: 'list', id: null, more: { call: 12, res: 12 } };
  let map = null, GL = null, layer = null, nodes = [], edges = [], raf = 0;
  const stage = root.querySelector('.am-stage');
  const LIST = { call: home, res: abroad };
  const anyOn = () => st.on.call || st.on.res;

  // --- words ---------------------------------------------------------------------------------------------------------
  const whenOf = c => {
    const n = left(c);
    if (n === null) return { block: ['·', tr('OPEN')], soon: false, line: tr('Check the call for its date') };
    const d = at(c.deadline), soon = n <= 7;
    return { block: [String(d.getDate()), mon(d)], soon, n, hand: soon ? (n <= 0 ? tr('closes today') : n === 1 ? tr('closes tomorrow') : tr('{n} days left', { n })) : '',
      line: n <= 0 ? tr('Closes {d} · today', { d: wd(d) }) : n === 1 ? tr('Closes {d} · 1 day', { d: wd(d) }) : tr('Closes {d} · {n} days', { d: wd(d), n }) };
  };
  const where = c => {
    if (c.place) return c.place.city || '';
    if (isAbroad(c)) return c.country === 'Online' ? tr('Online') : c.country || '';
    return c.country && c.country !== 'Israel' ? [c.city, c.country].filter(Boolean).join(', ') : c.city || '';
  };
  const orgOf = c => c.organiser || (c.place && c.place.name) || '';
  const meta = c => {
    const parts = [tr(KIND[c.kind] || 'Call'), orgOf(c) && !isAbroad(c) ? orgOf(c) : '', where(c)].filter(Boolean);
    if (!isAbroad(c) && !c.place && !orgOf(c) && !where(c)) parts.push(tr('no place named yet'));
    if (c.intakes) parts.push(tr('{n} intakes', { n: c.intakes.length }));
    if (isAbroad(c)) parts.push(tr('read on Res Artis'));
    return parts.join(' · ');
  };
  const row = c => {
    const w = whenOf(c), on = saved.has(c.id);
    return `<div class="oc-row"><button type="button" class="oc-open" data-call="${esc(c.id)}">
      <span class="am-date oc-d${w.soon ? ' soon' : ''}"><b>${esc(w.block[0])}</b>${esc(w.block[1])}</span>
      <span class="am-rt"><b dir="auto">${esc(c.title)}</b><span class="am-m" dir="auto">${esc(meta(c))}</span>${c.fee ? `<span class="am-m oc-fee">${c.fee === 'free' ? tr('Free to apply') : tr('Fee {fee}', { fee: esc(c.fee) })}</span>` : ''}${w.hand ? `<span class="oc-soon lh">${esc(w.hand)}</span>` : ''}</span></button>
      <a class="oc-go" href="${esc(c.link)}" target="_blank" rel="noopener" aria-label="${tr('Read the call')}: ${esc(c.title)}">&#8599;</a>
      <button type="button" class="oc-save" data-save="${esc(c.id)}" aria-pressed="${on}" aria-label="${on ? tr('Saved: remove') : tr('Save')}: ${esc(c.title)}">${MARK(on)}</button></div>`;
  };
  const sub = (n, one, many) => `<b>${n}</b> ${n === 1 ? one : many}`;

  // --- the artists' row, and what a chip on lists under the rows ------------------------------------------------------------
  const strip = () => `<div class="oc-strip" role="group" aria-label="${tr('For artists only')}"><span class="oc-lab">${tr('For artists only')}</span>${Object.entries(CHIP).map(([k, v]) =>
    `<button type="button" data-oc-chip="${k}" aria-pressed="${st.on[k]}" style="--c:${v.c}"><i></i>${tr(v.label)} <span>${LIST[k].length}</span></button>`).join('')}</div>`;

  function sheetHtml() {                              // only a call's own card replaces the sheet
    if (st.view === 'call') { const c = calls.find(x => x.id === st.id); if (c) return card(c); st.view = 'list'; }
    return null;
  }

  function section() {
    return ['call', 'res'].filter(k => st.on[k]).map(k => {
      const rows = LIST[k], n = st.more[k];
      return `<section class="am-sec oc-sec" style="--c:${CHIP[k].c}"><h2 class="oc-kh"><i></i>${tr(CHIP[k].label)}<span>${tr('{n} open', { n: rows.length })}${readTxt ? ' · ' + readTxt : ''}</span></h2>
        ${rows.length ? rows.slice(0, n).map(row).join('') + (rows.length > n ? `<button type="button" class="am-more" data-oc-more="${k}">${tr('Show more')}</button>` : '')
          : `<p class="am-empty">${k === 'call' ? tr('Nothing open in Israel right now.') : tr('No residencies open right now.')} ${tr('We read them every morning.')}</p>`}
        <p class="am-credit">${tr('Nearest deadline first.')} ${k === 'call' ? tr('Open calls from Erev Rav, the Artists’ Association, Artport and the open-call newsletters.') : tr('Residencies from Res Artis.')} ${tr('Only a link to each organiser’s page.')}</p></section>`;
    }).join('');
  }

  function card(c) {
    const w = whenOf(c), n = left(c), on = saved.has(c.id);
    const total = c.opens && c.deadline ? Math.max(1, Math.round((at(c.deadline) - at(c.opens)) / DAY)) : 0;
    const pct = total ? clamp(Math.round(((at(today()) - at(c.opens)) / DAY) / total * 100), 0, 100) : null;
    const others = c.place ? calls.filter(x => x.place === c.place && x !== c) : [];
    const sn = SRC[c.source] ? tr(SRC[c.source]) : c.source, src = (isHe ? `<bdi>${esc(sn)}</bdi>` : esc(sn)) + (c.seen ? `, ${esc(dm(at(c.seen)))}` : '') + (c.relay ? ' · ' + tr('the organiser’s own page') : '');
    const dist = c.place && me() ? ` · ${away(km(me().at, c.place.at))}` : '';
    return `<article class="am-card oc-card">
      <div class="am-card-top"><span class="am-kind oc-kind">${TAG}${tr('Open call')} · ${esc(tr(KIND[c.kind] || ''))}</span><button type="button" class="am-x" data-oc-close aria-label="${tr('Close')}">×</button></div>
      <h2 dir="auto">${esc(c.title)}</h2>
      <p class="am-m oc-org">${c.place ? `<button type="button" class="oc-link" data-oc-place="${esc(c.place.id)}"><bdi>${esc(orgOf(c))}</bdi></button>` : orgOf(c) ? `<bdi>${esc(orgOf(c))}</bdi>` : ''}${[where(c)].filter(Boolean).map(x => `${orgOf(c) ? ' · ' : ''}${esc(x)}`).join('')}${dist}${!c.place && !isAbroad(c) && !orgOf(c) && !where(c) ? tr('no place named yet') : ''}</p>
      ${pct !== null ? `<div class="oc-span" aria-hidden="true"><i class="oc-round" style="--p:${pct}%"></i></div><div class="oc-span-k"><span>${tr('Opened {date}', { date: esc(dm(at(c.opens))) })}</span><span>${esc(w.line.replace('Closes', 'Closes').toUpperCase())}</span></div>`
        : `<p class="oc-date">${esc(w.line)}</p>`}
      ${w.hand ? `<p class="oc-hand lh">${esc(w.hand)}</p>` : ''}
      <dl class="oc-dl"><div><dt>${tr('What')}</dt><dd>${esc(tr(WHAT[c.kind] || WHAT.project))}</dd></div>
        ${c.intakes ? `<div><dt>${tr('Intakes')}</dt><dd class="oc-int">${c.intakes.map(i => `<a href="${esc(i.link)}" target="_blank" rel="noopener">${/[a-z]/i.test(i.label) ? esc(i.label) + ' \u00b7 ' : ''}${i.deadline ? tr('closes {date}', { date: esc(dm(at(i.deadline))) }) : tr('closes see the call')}</a>`).join('')}</dd></div>` : ''}
        <div><dt>${tr('Fee')}</dt><dd>${c.fee ? (c.fee === 'free' ? tr('Free') : esc(c.fee)) : tr('Check the call')}</dd></div>
        <div><dt>${tr('Found on')}</dt><dd>${src}</dd></div></dl>
      <div class="oc-acts"><a class="oc-read" href="${esc(c.link)}" target="_blank" rel="noopener">${tr('Read the call ↗')}</a>
        <button type="button" class="oc-savebig" data-save="${esc(c.id)}" aria-pressed="${on}">${MARK(on)}<span>${on ? tr('Saved') : tr('Save')}</span></button></div>
      <p class="oc-note">${c.deadline ? (on ? tr('Saved. Your calendar file alerts you 7 days and 1 day before it closes.') : tr('Saved calls get a reminder a week before and the day before. Add to your calendar too.')) : tr('This call states no closing date we could read. Check it on the organiser’s page.')}
        ${c.deadline ? `<button type="button" class="oc-link" data-ics="${esc(c.id)}">${tr('Add to calendar')}</button>` : ''}</p>
      ${others.length ? `<h3 class="oc-cn">${tr('Also open at {place}', { place: isHe ? '<bdi>' + esc(c.place.name) + '</bdi>' : esc(c.place.name) })}</h3>${others.map(row).join('')}` : ''}
    </article>`;
  }

  // --- calendar file: the deadline, with alerts 7 days and 1 day before ---------------------------------------------------
  function icsOf(c) {
    const d = c.deadline.replaceAll('-', ''), stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
    const t = s => String(s || '').replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
    const fold = l => { const out = []; while (l.length > 74) { out.push(l.slice(0, 74)); l = ' ' + l.slice(74); } out.push(l); return out; };
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Open Studio//Open calls//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
      `UID:call-${c.id}@open-studio`, `DTSTAMP:${stamp}`, `DTSTART:${d}T090000`, `DTEND:${d}T093000`, `SUMMARY:${t(tr('Closes today: {title}', { title: c.title }))}`,
      `DESCRIPTION:${t([orgOf(c), where(c), c.link].filter(Boolean).join(' · '))}`, `URL:${c.link}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + t(tr('Closes in a week')), 'TRIGGER:-P7D', 'END:VALARM',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + t(tr('Closes tomorrow')), 'TRIGGER:-P1D', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'];
    return lines.flatMap(fold).join('\r\n') + '\r\n';
  }
  function download(c) {
    if (!c.deadline) return;
    const url = URL.createObjectURL(new Blob([icsOf(c)], { type: 'text/calendar;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `open-call-${c.id}.ics`; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  // --- the map: markers in each chip's colour; the ones out of the view counted at the edge ---------------------------------
  // items: {kind, key, at:[lat,lng], calls:[...], edge}
  const regionOf = (lat, lng) => lng < -30 ? 'Americas' : lng > 100 && lat < -10 ? 'Oceania' : lng > 55 ? 'Asia' : lat < 20 ? 'Africa' : lng < -9 || lat > 66 ? 'Far north' : 'Europe';
  const short = s => { const t = String(s || '').replace(/\b(gallery|museum|the)\b/ig, '').replace(/\s+/g, ' ').trim() || String(s || ''); return t.length > 16 ? t.slice(0, 15).trim() + '…' : t; };
  function items() {
    const out = [];
    if (st.on.call) {
      const g = new Map();
      home.filter(c => c.place).forEach(c => { (g.get(c.place.id) || g.set(c.place.id, { kind: 'call', key: 'call:' + c.place.id, at: c.place.at, place: c.place, calls: [], edge: c.place.city || 'Israel' }).get(c.place.id)).calls.push(c); });
      out.push(...g.values());
    }
    if (st.on.res) {
      const g = new Map();
      abroad.filter(c => c.lat != null && c.lng != null).forEach(c => { (g.get(c.country) || g.set(c.country, { kind: 'res', key: 'res:' + c.country, at: [c.lat, c.lng], calls: [], edge: regionOf(c.lat, c.lng), name: c.country }).get(c.country)).calls.push(c); });
      out.push(...g.values());
    }
    return out;
  }
  function tagText(it) {
    const first = it.calls[0], w = whenOf(first), more = it.calls.length > 1 ? ' +' + (it.calls.length - 1) : '';
    if (it.kind === 'res') return `${it.name}${it.calls.length > 1 ? ' ' + it.calls.length : ''}`;
    return `${first.deadline ? w.block[0] + ' ' + w.block[1] : tr('OPEN')} · ${short(orgOf(first) || it.place.name)}${more}`.toUpperCase();
  }
  function build() {
    if (!layer) return;
    layer.replaceChildren(); nodes = []; edges = [];
    if (!anyOn() || !map) { layer.hidden = true; return; }
    layer.hidden = false;
    const list = items();
    list.forEach((it, i) => {
      const el = document.createElement('div'), c = CHIP[it.kind].c, res = it.kind === 'res';
      el.className = res ? 'oc-g oc-ab' : 'oc-g';
      el.style.setProperty('--c', c);
      if (!reduced()) el.style.setProperty('--i', Math.min(i, 12));
      el.innerHTML = res
        ? `<i class="oc-pin dia" aria-hidden="true"></i><button type="button" class="oc-dia" data-oc-pin="${esc(it.key)}" aria-label="${tr('Residencies in {name}', { name: esc(it.name) })}: ${it.calls.length}"><span class="oc-t"><span class="oc-tt">${esc(tagText(it))}</span></span></button>`
        : `<i class="oc-pin oc-round" aria-hidden="true"></i><button type="button" class="oc-tag" data-oc-pin="${esc(it.key)}" aria-label="${tr('Open call')}: ${esc(it.calls[0].title)}"><span class="oc-t"><span class="oc-tt">${esc(tagText(it))}</span></span></button>`;
      layer.append(el); nodes.push({ it, el, btn: el.querySelector('button'), w: 0 });
    });
    [...new Set(list.map(i => i.kind + '|' + i.edge))].forEach(key => {
      const [kind, name] = key.split('|'), b = document.createElement('button');
      b.type = 'button'; b.className = 'oc-edge'; b.dataset.edge = name; b.dataset.kind = kind; b.hidden = true; b.style.setProperty('--c', CHIP[kind].c);
      layer.append(b); edges.push({ name, kind, el: b, pts: [], n: 0 });
    });
    place();
  }
  const label = e => e.names.size === 1 && e.kind === 'call' ? `${short([...e.names][0])}${e.n > 1 ? ' ' + e.n : ''}` : `${e.name} ${e.n}`;
  function place() {
    if (!layer || layer.hidden || !map) return;
    const W = stage.clientWidth, H = stage.clientHeight, L = 8, R = W - 8, T = 64, B = H - 66;
    edges.forEach(e => { e.pts = []; e.n = 0; e.names = new Set(); });
    nodes.forEach(n => {
      const raw = map.project([n.it.at[1], n.it.at[0]]);
      const inside = raw.x >= 0 && raw.x <= W && raw.y >= 0 && raw.y <= H - 28;
      const p = { x: clamp(raw.x, L + 10, R - 10), y: clamp(raw.y, T, B) };
      n.el.hidden = !inside;
      if (!inside) { const e = edges.find(e => e.name === n.it.edge && e.kind === n.it.kind); if (e) { e.pts.push(raw); e.n += n.it.calls.length; e.names.add(n.it.place ? n.it.place.name : n.it.name); } return; }
      if (!n.w) n.w = n.btn.offsetWidth || 150;
      n.pt = p;
      const flip = p.x + 14 + n.w > R, left = flip ? p.x - 14 - n.w : p.x + 14;
      n.el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`;
      n.el.style.setProperty('--sx', (clamp(left, L, R - n.w) - left).toFixed(1) + 'px');
      n.el.classList.toggle('flip', flip);
    });
    const cx = W / 2, cy = (T + B) / 2, used = [];
    nodes.forEach(n => { if (!n.el.hidden && n.pt) used.push({ l: n.el.classList.contains('flip') ? n.pt.x - n.w - 26 : n.pt.x - 24, t: n.pt.y - 14, w: n.w + 50 }); });
    [root.querySelector('#amLocate')].forEach(b => { if (b && !b.hidden) used.push({ l: b.offsetLeft, t: b.offsetTop, w: b.offsetWidth }); });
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
      if (t === undefined) { e.el.hidden = true; return; }
      t = clamp(t, T, B - h); used.push({ l, t, w });
      e.el.style.left = l.toFixed(0) + 'px'; e.el.style.top = t.toFixed(0) + 'px';
    });
  }
  const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; place(); }); };
  const fly = (o, quick) => map && (reduced() || quick ? map.jumpTo(o) : map.flyTo({ ...o, duration: 1200, essential: false }));

  function attach(m, gl) {
    map = m; GL = gl;
    layer = document.createElement('div'); layer.className = 'oc-layer'; layer.hidden = true;
    stage.append(layer);
    layer.addEventListener('click', e => {
      const edge = e.target.closest('.oc-edge'), pin = e.target.closest('[data-oc-pin]');
      if (pin) {
        const n = nodes.find(n => n.it.key === pin.dataset.ocPin);
        if (!n) return;
        if (n.it.kind === 'res') { st.on.res = true; root.querySelector('.am-sheet').scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' }); open(n.it.calls[0].id, false); }
        else open(n.it.calls[0].id, false);
      } else if (edge) {
        const its = nodes.filter(n => n.it.edge === edge.dataset.edge && n.it.kind === edge.dataset.kind);
        if (!its.length) return;
        if (edge.dataset.kind === 'res') {
          let w = 180, s = 90, ea = -180, n = -90; its.forEach(({ it }) => { w = Math.min(w, it.at[1]); ea = Math.max(ea, it.at[1]); s = Math.min(s, it.at[0]); n = Math.max(n, it.at[0]); });
          map.fitBounds([[w - 6, s - 6], [ea + 6, Math.max(n, s + 4) + 6]], { padding: { top: 80, bottom: 60, left: 20, right: 20 }, duration: reduced() ? 0 : 1200, maxZoom: 5 });
        } else {
          const lat = its.reduce((a, n) => a + n.it.at[0], 0) / its.length, lng = its.reduce((a, n) => a + n.it.at[1], 0) / its.length;
          fly({ center: [lng, lat], zoom: Math.max(map.getZoom(), 14.4) });
        }
      }
    });
    map.on('move', schedule); map.on('resize', schedule);
    new ResizeObserver(schedule).observe(stage);
    if (anyOn()) build();
  }

  // --- the chips, the card -------------------------------------------------------------------------------------------------------
  function setChip(k, v) { st.on[k] = v; st.view = 'list'; root.classList.toggle('oc-on', anyOn()); build(); }
  function open(id, flyTo = true) {
    const c = calls.find(x => x.id === id); if (!c) return;
    deselect();
    st.view = 'call'; st.id = id;
    if (flyTo && map && c.place && !isAbroad(c)) fly({ center: [c.place.at[1], c.place.at[0]], zoom: Math.max(map.getZoom(), 15.2) });
    repaint();
    root.querySelector('.am-sheet').scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' });
  }
  function backToList() { st.view = 'list'; repaint(); }

  function wire(sheet) {
    sheet.querySelectorAll('[data-oc-chip]').forEach(b => b.onclick = () => { setChip(b.dataset.ocChip, !st.on[b.dataset.ocChip]); repaint(); });
    sheet.querySelectorAll('[data-call]').forEach(b => b.onclick = () => open(b.dataset.call));
    sheet.querySelectorAll('[data-save]').forEach(b => b.onclick = e => {
      e.stopPropagation();
      const c = calls.find(x => x.id === b.dataset.save); if (!c) return;
      const was = saved.has(c.id);
      if (was) saved.delete(c.id); else saved.add(c.id);
      lsSet(SAVED_KEY, [...saved]);
      if (!was) download(c);
      repaint();
    });
    sheet.querySelectorAll('[data-ics]').forEach(b => b.onclick = () => { const c = calls.find(x => x.id === b.dataset.ics); if (c) download(c); });
    sheet.querySelectorAll('[data-oc-more]').forEach(b => b.onclick = () => { st.more[b.dataset.ocMore] += 12; repaint(); });
    sheet.querySelectorAll('[data-oc-close]').forEach(b => b.onclick = backToList);
    sheet.querySelectorAll('[data-oc-place]').forEach(b => b.onclick = () => { choose(b.dataset.ocPlace); });
  }

  // --- the guide card: the first time an artist opens the map ---------------------------------------------------------------
  function guide() {
    if (lsGet(GUIDE_KEY, false) || root.querySelector('.oc-guide') || document.querySelector('.tour')) return;
    const g = document.createElement('div');
    g.className = 'oc-guide'; g.setAttribute('role', 'dialog'); g.setAttribute('aria-modal', 'true'); g.setAttribute('aria-labelledby', 'ocgT');
    g.innerHTML = `<div class="oc-gc"><figure><img src="icons/guide/a6.jpg" alt="" width="480" height="677" decoding="async"></figure>
      <p class="am-k2">${tr('New · for artists')}</p><h2 id="ocgT">${tr(GUIDE.title)}</h2><p>${tr(GUIDE.text)}</p>
      <div class="oc-gb"><button type="button" class="oc-gno" data-g="later">${tr('Not now')}</button><button type="button" class="oc-gyes" data-g="show">${tr('Show me')}</button></div></div>`;
    const done = show => {
      lsSet(GUIDE_KEY, true);
      import('./auth.js').then(m => m.markSeen && m.markSeen('calls-guide')).catch(() => {});
      g.classList.add('out'); setTimeout(() => g.remove(), reduced() ? 0 : 200);
      if (show) { setChip('call', true); repaint(); }
    };
    g.querySelector('[data-g=later]').onclick = () => done(false);
    g.querySelector('[data-g=show]').onclick = () => done(true);
    g.addEventListener('keydown', e => { if (e.key === 'Escape') done(false); });
    root.append(g);
    requestAnimationFrame(() => { g.classList.add('in'); const c = g.querySelector('.oc-gc'); c.tabIndex = -1; c.focus({ preventScroll: true }); });
  }

  return { strip, section, html: sheetHtml, wire, attach, guide, on: anyOn, count: home.length, abroadCount: abroad.length, isOn: anyOn, items: () => nodes.length };
}
