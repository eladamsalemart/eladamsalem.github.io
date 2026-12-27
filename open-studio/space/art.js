// The artists' pictures as the site itself serves them (studio/app/art_mirror.py copies them there from Supabase's storage; the
// workflow "Artists' pictures"): Supabase's free plan gives 5 GB of downloads a month for everything, and on 26.12 the pictures
// used it up and closed sign-in for everyone. A picture not copied yet comes from Supabase as before.
//   const here = await artHere();  here(url) -> the site's own copy of a Supabase picture, or the same address
const FROM = 'https://hlpzqeosdavfuzjgpwhy.supabase.co/storage/v1/object/public/works/';
const HOME = new URL('/open-studio-art/', location.origin).href;
let list = null;
export function artHere() {
  return list || (list = fetch(HOME + 'index.json', { cache: 'no-cache', signal: AbortSignal.timeout ? AbortSignal.timeout(4000) : undefined }).then(r => r.ok ? r.json() : null).catch(() => null).then(j => {
    const has = new Set((j && j.files) || []);
    return u => { if (typeof u !== 'string' || !u.startsWith(FROM)) return u;
      let p = u.slice(FROM.length); try { p = decodeURIComponent(p); } catch {} return has.has(p) ? HOME + 'works/' + p.split('/').map(encodeURIComponent).join('/') : u; };
  }));
}
// every picture address in an answer of the database, wherever it stands in it
export const mapArt = (x, here) => typeof x === 'string' ? here(x) : Array.isArray(x) ? x.map(v => mapArt(v, here)) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, mapArt(v, here)])) : x;
// the artists, works and shows as last copied: for a first visit while the database doesn't answer
export const artSnapshot = () => fetch(HOME + 'community.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
