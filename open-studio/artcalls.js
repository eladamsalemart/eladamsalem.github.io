// Open calls and residencies on the art map, for artists only (10.12, direction A: studio/design/open-calls/DIRECTIONS.md).
// Loaded by artmap.js ONLY when the signed-in person is an artist: an art lover's phone never downloads this file or data/art/calls.json.
// 11.12 (owner: "separate them, it gets swallowed"): the map shows only galleries and art institutions. Calls and residencies are NOT on
// the map any more (no tags, no pins, no world view): they have their own tab under it, "For artists", designed for artists: deadline first,
// what it offers, where, a link; nearest deadline first, past ones gone; Israel / Abroad as two lists; a call card with Save
// (a calendar file with alerts 7 days and 1 day before). A call with no place is simply listed.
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
const GUIDE = { title: 'Calls, only for artists', text: 'Open calls for group and solo shows in Israel, and residencies around the world. They have their own tab under the map, by deadline, and change every day. Art lovers never see them.' };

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
      <span class="am-rt"><b dir="auto">${esc(c.title)}</b><span class="am-m">${esc(meta(c))}</span>${c.fee ? `<span class="am-m oc-fee">${c.fee === 'free' ? 'Free to apply' : 'Fee ' + esc(c.fee)}</span>` : ''}${w.hand ? `<span class="oc-soon lh">${esc(w.hand)}</span>` : ''}</span></button>
      <a class="oc-go" href="${esc(c.link)}" target="_blank" rel="noopener" aria-label="Read the call: ${esc(c.title)}">&#8599;</a>
      <button type="button" class="oc-save" data-save="${esc(c.id)}" aria-pressed="${on}" aria-label="${on ? 'Saved: remove' : 'Save'}: ${esc(c.title)}">${MARK(on)}</button></div>`;
  };
  const sub = (n, one, many) => `<b>${n}</b> ${n === 1 ? one : many}`;

  // --- the tabs under the map, the artists' section ------------------------------------------------------------------------------
  const tabs = () => `<div class="oc-tabs" role="group" aria-label="Under the map"><button type="button" data-oc-tab="places" aria-pressed="${!st.on}">Near you</button><button type="button" data-oc-tab="calls" aria-pressed="${st.on}">${TAG}For artists only <span>${home.length + abroad.length}</span></button></div>`;

  function sheetHtml() {
    if (!st.on) return null;
    if (st.view === 'call') { const c = calls.find(x => x.id === st.id); if (c) return card(c); st.view = 'list'; }
    return board();
  }

  // one section, two lists: in Israel and abroad, each by the nearest deadline
  function board() {
    const ab = st.view === 'abroad';
    let rows = ab ? abroad : home, body;
    if (ab) {
      const online = abroad.filter(c => c.country === 'Online');
      rows = st.seg === 'online' ? online : abroad;
      if (st.country) rows = rows.filter(c => st.country.includes(c.country));
      if (st.seg === 'country') {
        const g = new Map(); rows.forEach(c => { const k = c.country || 'Elsewhere'; g.set(k, [...(g.get(k) || []), c]); });
        body = [...g.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => `<h3 class="oc-cn">${esc(k)} <span>${v.length}</span></h3>${v.map(row).join('')}`).join('');
      } else body = rows.slice(0, st.more).map(row).join('') + (rows.length > st.more ? `<button type="button" class="am-more" data-oc-more>Show more</button>` : '');
    } else body = rows.map(row).join('');
    return `${tabs()}<div class="oc-board">
      <header class="oc-head"><p class="am-k2">Only artists see this</p><h1 class="am-title">Open calls &amp; residencies</h1>
        <p class="am-sum">Nearest deadline first${readTxt ? ` <span>·</span> ${readTxt}` : ''}</p></header>
      <div class="oc-seg oc-where" role="group" aria-label="Where">
        <button type="button" data-abroad="off" aria-pressed="${!ab}">In Israel <span>${home.length}</span></button>
        <button type="button" data-abroad="on" aria-pressed="${ab}">Abroad <span>${abroad.length}</span></button></div>
      ${ab ? `<div class="oc-seg" role="group" aria-label="Order">${[['closing', 'Closing first'], ['country', 'By country'], ['online', 'Online']].map(([k, t]) => `<button type="button" data-seg="${k}" aria-pressed="${st.seg === k}">${t}</button>`).join('')}</div>` : ''}
      ${st.country ? `<p class="oc-filter">Showing ${esc(st.country.join(', '))} <button type="button" data-country="">Show all</button></p>` : ''}
      <section class="am-sec">${body || `<p class="am-empty">${ab ? 'Nothing here right now.' : 'Nothing open in Israel right now. We read the calls every morning.'}</p>`}</section>
      <p class="am-credit">Read each morning from Erev Rav, the Artists’ Association, Artport and Res Artis. Facts and a link only; every call is read on its organiser’s page.</p></div>`;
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

  // --- opening and closing the section ---------------------------------------------------------------------------------------
  function setOn(v) {
    if (st.on === v) return;
    st.on = v; root.classList.toggle('oc-on', v);
    st.view = 'list';
  }
  function open(id) {
    const c = calls.find(x => x.id === id); if (!c) return;
    deselect();
    st.on = true; st.view = 'call'; st.id = id; root.classList.add('oc-on');
    repaint();
    root.querySelector('.am-sheet').scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' });
  }
  function backToList() { st.view = isAbroad(calls.find(x => x.id === st.id) || {}) ? 'abroad' : 'list'; repaint(); }

  // --- the sheet's controls ------------------------------------------------------------------------------------------------
  function wire(sheet) {
    sheet.querySelectorAll('[data-oc-tab]').forEach(b => b.onclick = () => { setOn(b.dataset.ocTab === 'calls'); repaint(); });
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
    sheet.querySelectorAll('[data-abroad]').forEach(b => b.onclick = () => { st.view = b.dataset.abroad === 'off' ? 'list' : 'abroad'; st.seg = 'closing'; st.country = null; st.more = 20; repaint(); });
    sheet.querySelectorAll('[data-seg]').forEach(b => b.onclick = () => { st.seg = b.dataset.seg; st.more = 20; repaint(); });
    sheet.querySelectorAll('[data-country]').forEach(b => b.onclick = () => { st.country = b.dataset.country || null; repaint(); });
    sheet.querySelectorAll('[data-oc-more]').forEach(b => b.onclick = () => { st.more += 20; repaint(); });
    sheet.querySelectorAll('[data-oc-close]').forEach(b => b.onclick = backToList);
    sheet.querySelectorAll('[data-oc-place]').forEach(b => b.onclick = () => { setOn(false); choose(b.dataset.ocPlace); });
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

  return { tabs, html: sheetHtml, wire, guide, on: () => st.on, off: () => setOn(false), open, count: home.length, abroadCount: abroad.length, isOn: () => st.on };
}
