// The lens a phone wrote in its photo (EXIF: the focal length, and the same as on a 35 mm camera), kept when the app makes the photo
// smaller. A canvas drops all of a photo's EXIF; the 3D builder starts from the lens when it knows it. Only these two numbers are
// written back: never the place, the time or the phone. No imports (tests/lens_test.py runs it in node). In space/ because the publish copies space/*.js.
const EXIF = [0x45, 0x78, 0x69, 0x66, 0, 0];
const find = (b, from) => { for (let i = b.indexOf(0x45, from); i >= 0 && i < b.length - 14; i = b.indexOf(0x45, i + 1)) if (EXIF.every((c, k) => b[i + k] === c)) return i + 6; return -1; };

// { f35, f } from the bytes of a JPEG or a HEIC; {} when there is nothing sure
export function lensOf(b) {
  for (let at = find(b, 0); at >= 0; at = find(b, at)) {
    try {
      const v = new DataView(b.buffer, b.byteOffset + at, b.length - at), le = v.getUint16(0) === 0x4949; if (!le && v.getUint16(0) !== 0x4d4d) continue; if (v.getUint16(2, le) !== 42) continue;
      const ifd = off => { const m = new Map(), n = v.getUint16(off, le); if (n > 500) throw 0; for (let i = 0; i < n; i++) { const p = off + 2 + i * 12; m.set(v.getUint16(p, le), { type: v.getUint16(p + 2, le), p: p + 8 }); } return m; };
      const sub = ifd(v.getUint32(4, le)).get(0x8769); if (!sub) continue;
      const e = ifd(v.getUint32(sub.p, le)), out = {}, a = e.get(0xa405), c = e.get(0x920a);
      if (a) { const x = a.type === 4 ? v.getUint32(a.p, le) : v.getUint16(a.p, le); if (x >= 8 && x <= 1200) out.f35 = x; }
      if (c && c.type === 5) { const o = v.getUint32(c.p, le), x = v.getUint32(o, le) / v.getUint32(o + 4, le); if (x > 0.5 && x < 1200) out.f = x; }
      if (out.f35 || out.f) return out;
    } catch { /* (not an EXIF block after all: the next one) */ }
  }
  return {};
}

// the EXIF block (a JPEG's APP1) that says only that
export function lensBlock({ f35, f }) {
  const tags = []; if (f) tags.push([0x920a, 5, 1, 0]); if (f35) tags.push([0xa405, 3, 1, f35]); if (!tags.length) return null;
  const at = 26, end = at + 2 + tags.length * 12 + 4, tiff = new Uint8Array(end + (f ? 8 : 0)), v = new DataView(tiff.buffer);      // (big-endian)
  v.setUint16(0, 0x4d4d); v.setUint16(2, 42); v.setUint32(4, 8); v.setUint16(8, 1); v.setUint16(10, 0x8769); v.setUint16(12, 4); v.setUint32(14, 1); v.setUint32(18, at);
  v.setUint16(at, tags.length); tags.forEach(([t, ty, n, x], i) => { const p = at + 2 + i * 12; v.setUint16(p, t); v.setUint16(p + 2, ty); v.setUint32(p + 4, n); if (ty === 3) v.setUint16(p + 8, x); else v.setUint32(p + 8, end); });
  if (f) { v.setUint32(end, Math.round(f * 1000)); v.setUint32(end + 4, 1000); }
  const out = new Uint8Array(4 + 6 + tiff.length); out.set([0xff, 0xe1, (tiff.length + 8) >> 8, (tiff.length + 8) & 255, ...EXIF]); out.set(tiff, 10); return out;
}

// a JPEG made from `from` (the photo as it was taken), with its lens; as it is when the lens isn't known
export async function keepLens(jpeg, from) {
  try {
    const lens = lensOf(new Uint8Array(await from.arrayBuffer())), block = lensBlock(lens); if (!block) return jpeg;
    const b = new Uint8Array(await jpeg.arrayBuffer()); if (b[0] !== 0xff || b[1] !== 0xd8) return jpeg;
    const skip = b[2] === 0xff && b[3] === 0xe0 ? 4 + ((b[4] << 8) | b[5]) : 2;      // (after the JFIF header, when there is one)
    return new Blob([b.subarray(0, skip), block, b.subarray(skip)], { type: 'image/jpeg' });
  } catch { return jpeg; }
}
