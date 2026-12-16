// Open Studio's language layer (13.12, Hebrew stage 1). English is the key: t('Near me') is 'Near me' in English, so the
// English app stays exactly as written in the code; Hebrew comes from the table in he.js, loaded only when Hebrew is on.
// A string may hold {name} slots (t('Step {i} of {n}', { i, n })). Values for HTML slots are escaped by the caller; a
// Hebrew value may hold <bdi> around Latin names. The language is chosen at #/welcome, kept on this phone (os-lang) and,
// signed in, on the profile (profiles.lang); changing it saves and reloads, so the fonts, direction and every screen agree.
// index.html reads os-lang before the first paint to set <html lang dir> and to load he.css (fonts and RTL), Hebrew only.
const KEY = 'os-lang';
const read = () => { try { const v = localStorage.getItem(KEY); return v === 'he' || v === 'en' ? v : ''; } catch { return ''; } };
export const chosen = read;                         // '' until the person has chosen
export const lang = read() || 'en';
export const isHe = lang === 'he';
export const dir = isHe ? 'rtl' : 'ltr';
export const loc = isHe ? 'he-IL' : 'en-GB';       // for toLocale*String
let HE = null;
if (isHe) { try { HE = (await import('./he.js')).default; } catch (e) { console.warn('Hebrew strings did not load', e); } }

export function t(en, vars, ctx) {      // ctx: where one English phrase says two things in Hebrew (he.js holds "ctx|phrase")
  let s = en;
  if (HE) { const c = ctx && HE[ctx + '|' + en], h = c !== undefined ? c : HE[en]; if (h !== undefined) s = h; }
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => k in vars ? vars[k] : m);
  return s;
}
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// a Latin (or mixed) name inside a Hebrew line: isolated, so it never reorders the words round it
export const bdi = s => `<bdi>${esc(s)}</bdi>`;
// the arrow that points "back" / "on" in this direction
export const arrow = { back: isHe ? '→' : '←', next: isHe ? '←' : '→' };

export function applyDocument(l = lang) {
  const d = document.documentElement;
  d.lang = l; d.dir = l === 'he' ? 'rtl' : 'ltr';
}
// choose a language: kept on this phone, then the page starts again in it (fonts, direction and strings together)
export function setLang(l, then) {
  try { localStorage.setItem(KEY, l === 'he' ? 'he' : 'en'); } catch {}
  if (then) { Promise.resolve(then()).catch(() => {}).finally(() => location.reload()); } else location.reload();
}
// An artwork's medium, as an artist typed it in English ("Oil and ink on canvas"), read in Hebrew: only when every word is a
// known art word (the material, "on", the support); anything else stays exactly as the artist wrote it. English: unchanged.
const MAT = { oil: 'שמן', oils: 'שמן', acrylic: 'אקריליק', acrylics: 'אקריליק', ink: 'דיו', watercolour: 'צבעי מים', watercolor: 'צבעי מים', pastel: 'פסטל', 'oil pastel': 'פסטל שמן',
  charcoal: 'פחם', pencil: 'עיפרון', graphite: 'גרפיט', gouache: 'גואש', tempera: 'טמפרה', 'mixed media': 'טכניקה מעורבת', ceramic: 'קרמיקה', ceramics: 'קרמיקה',
  bronze: 'ברונזה', collage: 'קולאז׳', photograph: 'צילום', photography: 'צילום', print: 'הדפס', etching: 'תחריט', lithograph: 'ליתוגרפיה', woodcut: 'חיתוך עץ',
  linocut: 'חיתוך לינולאום', 'spray paint': 'צבע ספריי', marker: 'טוש', wax: 'שעווה', encaustic: 'אנקאוסטיקה', clay: 'חימר', plaster: 'גבס', marble: 'שיש', stone: 'אבן', wood: 'עץ', resin: 'שרף', 'gold leaf': 'עלי זהב' };
const SUP = { canvas: 'בד', linen: 'פשתן', paper: 'נייר', board: 'לוח', panel: 'לוח עץ', wood: 'עץ', cardboard: 'קרטון', 'three canvases': 'שלושה בדים', 'two canvases': 'שני בדים', 'four canvases': 'ארבעה בדים' };
export function medium(s) {
  if (!HE || !s) return s;
  const x = String(s).trim(), own = HE['medium|' + x]; if (own) return own;
  const parts = x.split(/\s*\+\s*/), out = [];
  for (const p of parts) {
    const [m, sup] = p.toLowerCase().split(/\s+on\s+/), mats = m.split(/\s*(?:,|\band\b|&)\s*/).filter(Boolean);
    const [s1, ...more] = sup ? sup.split(/\s+and\s+/) : [];          // ("on canvas and ceramics": the support, then more materials)
    if (!mats.length || mats.some(w => !MAT[w]) || (sup && (!SUP[s1] || more.some(w => !MAT[w])))) return s;
    const he = mats.map(w => MAT[w]); let line = he.length > 1 ? he.slice(0, -1).join(', ') + ' ו' + he[he.length - 1] : he[0];
    if (sup) line += ' על ' + SUP[s1] + more.map(w => ' ו' + MAT[w]).join('');
    out.push(line);
  }
  return out.join(' + ');
}
// a size as recorded ("120 × 90 cm"), with the Hebrew unit
export const cmText = s => isHe ? String(s ?? '').replace(/\bcm\b/g, 'ס״מ') : s;
