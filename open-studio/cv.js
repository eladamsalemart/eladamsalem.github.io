// The artist's CV: one structured shape, one document. The artist fills it in; visitors read the same document.
//   { details: {born, birthplace, lives, website, email}, sections: [{k, items: [{year, title, place, city}]}] }
// An old CV was a flat list of {year, title, venue, group}: cvNorm() reads both and loses nothing.

import { t as T } from './i18n/i18n.js';      // (English is the key; Hebrew from i18n/he.js)
export const CV_SECTIONS = [
  { k: 'education', t: T('Education'), hint: T('Degree or certificate, school, year.'), ph: { title: T('BFA, Painting'), place: T('Bezalel Academy of Arts and Design') } },
  { k: 'solo', t: T('Solo exhibitions'), hint: T('Shows that were only yours.'), ph: { title: T('Show title'), place: T('Gallery or museum') } },
  { k: 'group', t: T('Group exhibitions'), hint: T('Shows with other artists.'), ph: { title: T('Show title'), place: T('Gallery or museum') } },
  { k: 'residency', t: T('Residencies', null, 'cv'), hint: T('Time spent working somewhere else.'), ph: { title: T('Residency'), place: T('Programme or institution') } },
  { k: 'award', t: T('Awards & grants'), hint: T('Prizes, grants and scholarships.'), ph: { title: T('Name of the award'), place: T('Who gave it') } },
  { k: 'publication', t: T('Publications & press'), hint: T('Catalogues, reviews and articles about your work.'), ph: { title: T('Title of the piece'), place: T('Author or publication') } },
  { k: 'collection', t: T('Collections'), hint: T('Public and private collections that hold your work.'), ph: { title: T('Collection'), place: T('Institution') } },
  { k: 'other', t: T('Other'), hint: T('Anything else you would put on a CV.'), ph: { title: T('What'), place: T('Where') } },
];
const KEYS = CV_SECTIONS.map(s => s.k);
const clean = v => String(v == null ? '' : v).trim();
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// which section an old line belongs to, by the words of its group (then of its title)
export const guessKey = (group, title = '') => {
  const t = clean(group).toLowerCase() || '';
  const test = s => /solo|one[- ]?(man|person|woman)/.test(s) ? 'solo' : /group|collective|selected exhib|exhibitions?$|joint/.test(s) ? 'group'
    : /educat|school|stud(y|ies)|degree|academy|universit|training|bfa|mfa|b\.?a\b|m\.?a\b/.test(s) ? 'education' : /resid/.test(s) ? 'residency'
    : /award|prize|grant|scholar|fellow|honou?r|distinction/.test(s) ? 'award' : /publica|press|catalog|review|bibliograph|article|interview|writing/.test(s) ? 'publication'
    : /collection/.test(s) ? 'collection' : '';
  if (t) return test(t) || 'other';
  const g = test(clean(title).toLowerCase());   // no group: only the clear words in the title count, a show is never guessed
  return g === 'solo' || g === 'group' ? 'other' : g || 'other';
};

export const cvNorm = cv => {
  const out = { details: { born: '', birthplace: '', lives: '', website: '', email: '' }, sections: CV_SECTIONS.map(s => ({ k: s.k, items: [] })) };
  const by = k => out.sections[KEYS.indexOf(KEYS.includes(k) ? k : 'other')];
  if (Array.isArray(cv)) {
    for (const l of cv) {
      if (!l || (!clean(l.title) && !clean(l.year))) continue;
      const k = guessKey(l.group, l.title), it = { year: clean(l.year), title: clean(l.title), place: clean(l.venue || l.place), city: clean(l.city) };
      if (k === 'other' && clean(l.group)) it.group = clean(l.group);   // a label the guess could not place stays with its line
      by(k).items.push(it);
    }
  } else if (cv && typeof cv === 'object') {
    for (const d of Object.keys(out.details)) out.details[d] = clean((cv.details || {})[d]);
    for (const s of Array.isArray(cv.sections) ? cv.sections : []) {
      for (const l of Array.isArray(s && s.items) ? s.items : []) {
        if (!l || (!clean(l.title) && !clean(l.year))) continue;
        const it = { year: clean(l.year), title: clean(l.title), place: clean(l.place), city: clean(l.city) };
        if (l.group) it.group = clean(l.group);
        by(s.k).items.push(it);
      }
    }
  }
  return out;
};
// what is saved: details that are filled, and only the sections that have lines
export const cvStore = m => ({ details: Object.fromEntries(Object.entries(m.details).filter(([, v]) => clean(v))), sections: m.sections.filter(s => s.items.length).map(s => ({ k: s.k, items: s.items })) });
export const cvCount = cv => cvNorm(cv).sections.reduce((n, s) => n + s.items.length, 0);
export const cvHas = cv => cvCount(cv) > 0 || Object.values(cvNorm(cv).details).some(Boolean);
// the artist's CV after adding lines that came from an import (a website's CV): theirs stay, the new ones follow
export const cvMerge = (cv, more) => {
  const a = cvNorm(cv), b = cvNorm(more);
  for (const d of Object.keys(a.details)) if (!a.details[d]) a.details[d] = b.details[d];
  a.sections.forEach((s, i) => { for (const it of b.sections[i].items) if (!s.items.some(x => x.year === it.year && x.title === it.title)) s.items.push(it); });
  return cvStore(a);
};

const where = it => [it.place, it.city].filter(Boolean).join(', ');
const lineHtml = it => `<span class="y">${esc(it.year)}</span><span class="t"><b>${esc(it.title)}</b>${it.group ? `<em>${esc(it.group)}</em>` : ''}${where(it) ? `<i>${esc(where(it))}</i>` : ''}</span>`;
const detailsHtml = d => {
  const rows = [d.born || d.birthplace ? `<p>${T('Born {x}', { x: esc([d.born, d.birthplace].filter(Boolean).join(', ')) })}</p>` : '', d.lives ? `<p>${T('Lives and works in {x}', { x: esc(d.lives) })}</p>` : '',
    d.website ? `<p><a href="${esc(/^https?:/i.test(d.website) ? d.website : 'https://' + d.website)}" target="_blank" rel="noopener">${esc(d.website.replace(/^https?:\/\//i, ''))}</a></p>` : '', d.email ? `<p>${esc(d.email)}</p>` : ''].join('');
  return rows ? `<div class="cvd-d">${rows}</div>` : '';
};

// the document. edit: every line is a button, every section has an Add and a hint while empty; otherwise only sections with lines
export const cvDoc = (cv, edit) => {
  const m = cvNorm(cv);
  return `<div class="cvd${edit ? ' cvd-edit' : ''}">${edit ? '' : detailsHtml(m.details)}${CV_SECTIONS.map((def, si) => {
    const items = m.sections[si].items;
    if (!edit && !items.length) return '';
    return `<section class="cvd-s" data-k="${def.k}"><h3>${esc(def.t)}</h3>${items.length ? `<ol>${items.map((it, i) => `<li>${edit ? `<button type="button" class="cvd-l" data-k="${def.k}" data-i="${i}" aria-label="${T('Edit: {x}', { x: esc(it.title || it.year) })}">${lineHtml(it)}</button>` : `<div class="cvd-l">${lineHtml(it)}</div>`}</li>`).join('')}</ol>` : edit ? `<p class="cvd-hint">${esc(def.hint)}</p>` : ''}${edit ? `<button type="button" class="cvd-add" data-add="${def.k}" aria-label="${T('Add to {x}', { x: esc(def.t) })}">${T('+ Add')}</button>` : ''}</section>`;
  }).join('')}</div>`;
};

export const CV_CSS = `
.cvd{display:grid;gap:26px;font-size:15px;line-height:1.35}
.cvd-d{display:grid;gap:2px;color:var(--muted)}.cvd-d p{margin:0}.cvd-d a{color:inherit}
.cvd-s h3{margin:0 0 6px;padding-bottom:6px;border-bottom:1px solid var(--ink);font:700 12px var(--mono);letter-spacing:.1em;text-transform:uppercase}
:root[lang=he] .cvd-s h3{font:500 15px var(--sans);letter-spacing:0;text-transform:none}
.cvd ol{list-style:none;margin:0;padding:0}
.cvd-l{display:grid;grid-template-columns:76px minmax(0,1fr);gap:0 14px;padding:9px 0;width:100%;text-align:start;background:none;border:0;border-bottom:1px solid var(--line);color:inherit;font:inherit}
.cvd-l .y{font:13px var(--mono);color:var(--muted);font-variant-numeric:tabular-nums;padding-top:2px;overflow-wrap:anywhere}
.cvd-l .t{display:grid;gap:1px;min-width:0;overflow-wrap:anywhere}.cvd-l b{font-weight:600}.cvd-l i,.cvd-l em{font-style:normal;color:var(--muted);font-size:14px}
button.cvd-l{min-height:48px;cursor:pointer;align-items:start}
.cvd-hint{margin:8px 0 0;color:var(--muted);font-size:14px}
.cvd-add{min-height:44px;margin-top:2px;padding:0 4px;border:0;background:none;color:var(--dot);font:700 15px var(--sans);cursor:pointer}
.cvd-det{display:grid;gap:10px;margin-bottom:22px}.cvd-det label{display:grid;gap:4px;font:600 13px var(--sans);color:var(--muted)}
.cvd-det input,.cvf input{min-height:48px;padding:0 12px;border:1.5px solid var(--line);border-radius:10px;background:var(--paper);font:16px var(--sans);color:var(--ink);width:100%;box-sizing:border-box}
.cvd-det .two{display:grid;grid-template-columns:96px minmax(0,1fr);gap:10px}
.cvf{display:grid;gap:12px}.cvf label{display:grid;gap:4px;font:600 13px var(--sans);color:var(--muted)}.cvf .two{display:grid;grid-template-columns:110px minmax(0,1fr);gap:10px}
.cvf .btns{display:flex;gap:10px;flex-wrap:wrap}.cvf .btns button{min-height:48px}
.cvf .cvf-rm{margin-inline-start:auto;border:0;background:none;color:var(--dot);font:700 15px var(--sans);padding:0 12px;cursor:pointer}
`;
if (typeof document !== 'undefined' && !document.getElementById('cv-css')) { const s = document.createElement('style'); s.id = 'cv-css'; s.textContent = CV_CSS; document.head.append(s); }
