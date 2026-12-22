// Deep zoom of the work in focus (VISION-PLAN direction 2): a work with a tile pyramid (texopt/deepzoom.py, manifest `z`) is drawn,
// where the visitor looks, from 512 px tiles at the level the screen needs, up to the source's own pixels (the brushstrokes),
// while the rest of the work keeps its tier picture. Still one draw per work: the work's own shader samples one more texture,
// an atlas of the tiles in view (S x S, written in place with texSubImage2D, no mipmaps: the level is chosen so a texel is about
// a screen pixel), with the window it holds (dzRect, in the picture's 0..1, top left) and how much of the atlas that is (dzMap).
// Only the work in focus has it; leaving it, the layer goes off, and the atlas is freed a little later. ?nodz: off; ?dztint: drawn red.
//   const dz = deepLayer({ THREE, renderer });  dz.uniforms(material) -> its uniforms (into onBeforeCompile)
//   dz.update(f, camera, pxH, now)   f: the faced work's entry ({ front, centre, ax, wh, deep, cur }) or null; pxH: the still frame's height in px
const S = 3072;                                  // (6 x 6 tiles: a portrait phone's still frame, 1170 x 2532, with the tile grid's slack)
export const DZ_HEAD = 'uniform sampler2D dzTex;\nuniform vec4 dzRect;\nuniform vec4 dzMap;\n';
// after the emissive map: inside the window the tile replaces the tier's colour (the emissive colour is white: the picture is the colour)
export const DZ_BODY = `
        if (dzRect.z > 0.0) {
          vec2 dzq = (vec2(vEmissiveMapUv.x, 1.0 - vEmissiveMapUv.y) - dzRect.xy) / dzRect.zw;
          if (dzq.x >= 0.0 && dzq.y >= 0.0 && dzq.x <= 1.0 && dzq.y <= 1.0) {
            vec2 dza = clamp(dzq * dzMap.xy, vec2(0.5 / ${S}.0), dzMap.xy - vec2(0.5 / ${S}.0));
            totalEmissiveRadiance = dzMap.z > 0.5 ? vec3(0.9, 0.05, 0.05) : texture2D(dzTex, dza).rgb;
          }
        }`;

export function deepLayer({ THREE, renderer }) {
  const q = new URLSearchParams(location.search), off = q.has('nodz'), tint = q.has('dztint');
  const gl = renderer.getContext(), maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true;
  let atlas = null, cur = null, want = null, loading = false, lastFocus = 0, mat = null;
  const info = { why: '', on: false, title: '', level: -1, levelLong: 0, srcLong: 0, tiles: 0, uploads: 0, upBytes: 0, netTiles: 0, loading: false, mb: 0, ms: 0, maxTex };
  const all = new Set();
  function uniforms(m) { const u = { dzTex: { value: blank }, dzRect: { value: new THREE.Vector4(0, 0, 0, 0) }, dzMap: { value: new THREE.Vector4(0, 0, tint ? 1 : 0, 0) } }; m.userData.dz = u; all.add(u); return u; }
  function lay(m, on) { const u = m && m.userData.dz; if (!u) return; if (on && cur) { u.dzTex.value = atlas; u.dzRect.value.set(...cur.rect); u.dzMap.value.x = cur.map[0]; u.dzMap.value.y = cur.map[1]; } else { u.dzTex.value = blank; u.dzRect.value.set(0, 0, 0, 0); } }
  function make() {
    atlas = new THREE.DataTexture(new Uint8Array(S * S * 4), S, S);
    atlas.colorSpace = THREE.SRGBColorSpace; atlas.minFilter = atlas.magFilter = THREE.LinearFilter; atlas.generateMipmaps = false; atlas.flipY = false; atlas.needsUpdate = true;
    renderer.initTexture(atlas); atlas.image.data = null;      // (the GPU holds it now; the page keeps no copy)
    atlas.userData.bytes = S * S * 4; info.mb = +(S * S * 4 / 1048576).toFixed(1);
  }
  function free() { if (mat) lay(mat, false); mat = null; cur = null; if (atlas) { atlas.dispose(); atlas = null; } info.on = false; info.mb = 0; info.level = -1; info.title = ''; }
  // the part of the picture in view (0..1 from its top left), from the screen's corners onto the work's plane
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(), hit = new THREE.Vector3();
  function window_(f, camera) {
    const [X, Y] = f.ax, n = new THREE.Vector3().crossVectors(X, Y).normalize();
    plane.setFromNormalAndCoplanarPoint(n, f.centre);
    let u0 = 1, u1 = 0, v0 = 1, v1 = 0;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0], [0, -1], [0, 1], [-1, 0], [1, 0]]) {
      ndc.set(x, y); ray.setFromCamera(ndc, camera);
      if (!ray.ray.intersectPlane(plane, hit)) return [0, 0, 1, 1];      // (a corner off the work's plane: the whole picture)
      hit.sub(f.centre);
      const u = hit.dot(X) / f.wh[0] + 0.5, v = 0.5 - hit.dot(Y) / f.wh[1];
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    const pu = (u1 - u0) * 0.04, pv = (v1 - v0) * 0.04;
    return [Math.max(0, u0 - pu), Math.max(0, v0 - pv), Math.min(1, u1 + pu), Math.min(1, v1 + pv)];
  }
  async function load(job) {
    loading = info.loading = true; const t0 = performance.now();
    const list = []; for (let y = job.y0; y < job.y1; y++) for (let x = job.x0; x < job.x1; x++) list.push([x, y]);
    const got = new Array(list.length); let next = 0, bad = 0;
    await Promise.all(Array.from({ length: 6 }, async () => {
      while (next < list.length) {
        const i = next++, [x, y] = list[i];
        try { const r = await fetch(`${job.base}/${job.k}/${x}_${y}.jpg`); if (!r.ok) throw 0; const bl = await r.blob(), o = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }; let b = await createImageBitmap(bl, o);
          if (job.ts < job.t) { const w = x === job.x1 - 1 ? job.lastW : job.ts, h = y === job.y1 - 1 ? job.lastH : job.ts; const c = await createImageBitmap(b, { ...o, resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }); b.close(); b = c; }      // (between two levels: the tile at the screen's own density)
          got[i] = b; info.netTiles++; } catch (e) { bad++; }
      }
    }));
    loading = info.loading = false;
    if (bad || !want || want.key !== job.key) { got.forEach(b => b && b.close()); if (bad) job.failed = true; return; }      // (a missing tile: the tier stays; the window moved meanwhile: the next one)
    if (!atlas) make();
    const p = renderer.properties.get(atlas).__webglTexture;
    renderer.state.bindTexture(gl.TEXTURE_2D, p);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    list.forEach(([x, y], i) => { const b = got[i]; gl.texSubImage2D(gl.TEXTURE_2D, 0, (x - job.x0) * job.ts, (y - job.y0) * job.ts, gl.RGBA, gl.UNSIGNED_BYTE, b); info.uploads++; info.upBytes += b.width * b.height * 4; b.close(); });
    if (mat && mat !== job.f.front) lay(mat, false);
    cur = job; mat = job.f.front; lay(mat, true);
    Object.assign(info, { on: true, title: job.f.title, level: job.k, levelLong: job.long, srcLong: Math.max(job.f.deep.w, job.f.deep.h), tiles: list.length, ms: Math.round(performance.now() - t0) });
    job.done();
  }
  function update(f, camera, pxH, now, done) {
    if (off) return;
    info.why = !f ? 'no work in focus' : !f.deep ? 'no tiles for ' + f.title : !f.ax ? 'no axes' : '';
    if (!f || !f.deep || !f.ax) { if (cur && now - lastFocus > 2500) { lay(mat, false); info.on = false; cur = null; } if (atlas && now - lastFocus > 8000) free(); want = null; return; }
    lastFocus = now;
    const D = f.deep, n = new THREE.Vector3().crossVectors(f.ax[0], f.ax[1]).normalize(), d = Math.abs(camera.position.clone().sub(f.centre).dot(n));
    const ppm = pxH / (2 * Math.tan(camera.fov * Math.PI / 360) * Math.max(0.05, d)), need = ppm * f.wh[1] * 1.0;      // (texels the work's height needs on screen, the still frame's pixels)
    const W = D.w, H = D.h, top = Math.min(maxTex, S);
    let k = D.n - 1; while (k > (D.kmin || 0) && Math.ceil(H / 2 ** k) < need) k--;      // (never finer than the pyramid has finished: past that, the tier picture)
    const [a0, b0, a1, b1] = window_(f, camera);
    let job = null;
    for (; k < D.n; k++) {
      const lw = Math.ceil(W / 2 ** k), lh = Math.ceil(H / 2 ** k);
      if (Math.max(lw, lh) <= (f.cur || 0) * 1.15) break;      // (the tier picture is as sharp: no layer)
      const x0 = Math.floor(a0 * lw / D.t), x1 = Math.ceil(a1 * lw / D.t), y0 = Math.floor(b0 * lh / D.t), y1 = Math.ceil(b1 * lh / D.t);
      // a level finer than the screen needs is drawn at the screen's density (its tiles scaled on decode, by 0.5..1): the window then fits the atlas
      const sc = Math.max(0.5, Math.min(1, need * 1.1 / lh, top / ((x1 - x0) * D.t), top / ((y1 - y0) * D.t))), ts = Math.floor(D.t * sc),      // (and, when the view's tiles would not fit the atlas, as dense as they fit)
        bw = Math.min(x1 * D.t, lw) - (x1 - 1) * D.t, bh = Math.min(y1 * D.t, lh) - (y1 - 1) * D.t;
      const lastW = Math.max(1, Math.round(bw * ts / D.t)), lastH = Math.max(1, Math.round(bh * ts / D.t)), rx = (x1 - x0 - 1) * ts + lastW, ry = (y1 - y0 - 1) * ts + lastH;
      if (rx > top || ry > top) continue;      // (more than the atlas holds: one level coarser)
      const eff = Math.round(Math.max(lw, lh) * ts / D.t);
      if (eff <= (f.cur || 0) * 1.15) break;
      job = { f, base: D.base, k, t: D.t, ts, lastW, lastH, x0, x1, y0, y1, long: eff, key: [D.base, k, ts, x0, x1, y0, y1].join(':'),
        rect: [x0 * D.t / lw, y0 * D.t / lh, (Math.min(x1 * D.t, lw) - x0 * D.t) / lw, (Math.min(y1 * D.t, lh) - y0 * D.t) / lh], map: [rx / S, ry / S], done: done || (() => {}) };
      break;
    }
    if (!job) info.why = `no level fits (need ${Math.round(need)}, tier ${f.cur}, view ${[a0, b0, a1, b1].map(v => v.toFixed(2))})`;
    if (!job) { if (cur && cur.f === f) { lay(mat, false); info.on = false; cur = null; } want = null; return; }
    // the window in the atlas still covers the view at this level: nothing to load
    if (cur && cur.f === f && cur.k === job.k && cur.ts === job.ts && cur.x0 <= job.x0 && cur.x1 >= job.x1 && cur.y0 <= job.y0 && cur.y1 >= job.y1) { want = cur; return; }
    if (want && want.key === job.key && (loading || want.failed)) return;
    want = job;
    if (!loading) load(job);
  }
  return { uniforms, update, info: () => ({ ...info }), bytes: () => (atlas ? S * S * 4 : 0), free };
}
