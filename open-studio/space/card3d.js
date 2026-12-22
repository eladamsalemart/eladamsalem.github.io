// A work's card (20.12, the owner: "when I get close to a sculpture and tap it, the sculpture opens with all its information").
// Full screen, in the paper look of the work page: the sculpture itself, turning slowly (a finger turns it, two fingers zoom), and under it
// its title, artist, year, material, size, where the original stands, a short text and the scan's credit and licence.
// No second renderer and no second copy: the statue is a clone of the loaded level (same geometry, same material, same GPU buffers) drawn by the room's own
// renderer into the top part of its canvas while the room itself rests (no battery spent behind the card). Closing returns to the same spot: the walker never moved.
export function openCard({ THREE, renderer, scene, root, h, T, esc, onClose }) {
  const grp = scene.getObjectByName('public:' + h.m3d), lod = grp && grp.children.find(o => o.isLOD), lvl = lod && lod.levels.length ? lod.levels[0].object : null;
  if (!lvl) return null;
  const obj = lvl.clone(true); obj.visible = true;
  const sc = new THREE.Scene(); sc.background = new THREE.Color('#f3efe6');
  const holder = new THREE.Group(); holder.add(obj); sc.add(holder); holder.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3());
  if (!isFinite(size.y) || size.y <= 0) return null;
  const ctr = box.getCenter(new THREE.Vector3()); holder.position.set(-ctr.x, -box.min.y, -ctr.z);
  // it stands on soft ground (a contact shadow): nothing floats
  const sh = document.createElement('canvas'); sh.width = sh.height = 64; { const x = sh.getContext('2d'), g = x.createRadialGradient(32, 32, 3, 32, 32, 32); g.addColorStop(0, 'rgba(60,50,38,0.34)'); g.addColorStop(0.6, 'rgba(60,50,38,0.12)'); g.addColorStop(1, 'rgba(60,50,38,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }
  const shTex = new THREE.CanvasTexture(sh), rad = Math.max(size.x, size.z) * 0.75 + 0.15;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(rad * 2.6, rad * 2.6), new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false, toneMapped: false }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = 0.002; sc.add(ground);
  const cam = new THREE.PerspectiveCamera(32, 1, 0.05, 200), key = new THREE.DirectionalLight(0xfff4e6, 2.1); cam.add(key); key.position.set(1.2, 1.6, 1.4); sc.add(cam);
  sc.add(new THREE.HemisphereLight(0xffffff, 0xcdbfa6, 1.15));
  const rs = size.length() / 2, tgt = new THREE.Vector3(0, size.y * 0.41, 0), reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const D0 = rs / Math.sin(THREE.MathUtils.degToRad(32) / 2) * 1.32;
  let yaw = 0.55, pitch = 0.12, dist = D0, userAt = performance.now() + (reduce ? 1e12 : 0);

  const rtl = h.lang === 'he';
  if (!document.getElementById('svC3Css')) {
    const st = document.createElement('style'); st.id = 'svC3Css';
    st.textContent = `.sv-c3{position:absolute;inset:0;z-index:46;display:flex;flex-direction:column;color:#22201c}
.sv-c3-stage{position:relative;flex:0 0 38%;min-height:210px;touch-action:none;cursor:grab;-webkit-user-select:none;user-select:none}
.sv-c3-cv{position:absolute;inset:0;width:100%;height:100%;display:block}
.sv-c3-x{position:absolute;top:calc(10px + env(safe-area-inset-top));inset-inline-end:12px;min-width:44px;min-height:44px;border:0;border-radius:22px;background:rgba(246,243,236,.92);font-size:26px;line-height:1;color:#22201c}
.sv-c3-hint{position:absolute;left:0;right:0;bottom:26px;text-align:center;font:12px system-ui,sans-serif;color:#7a7365;pointer-events:none;transition:opacity .4s}
.sv-c3-panel{flex:1;overflow:auto;-webkit-overflow-scrolling:touch;background:#f6f3ec;border-radius:18px 18px 0 0;margin-top:-14px;padding:20px 22px calc(28px + env(safe-area-inset-bottom));box-shadow:0 -6px 18px rgba(60,50,38,.08)}
.sv-c3.fades::after{content:'';position:absolute;left:0;right:0;bottom:0;height:56px;background:linear-gradient(rgba(246,243,236,0),#f6f3ec 85%);pointer-events:none}   /* (more text below: the panel fades out instead of ending mid-sentence) */
.sv-c3-panel h2{font:600 26px/1.2 Georgia,serif;margin:0 0 4px;text-wrap:balance}.sv-c3-sub{font:italic 15px Georgia,serif;color:#6d675c;margin:0 0 14px;text-wrap:balance}
.sv-c3-panel dl{display:grid;grid-template-columns:max-content 1fr;gap:6px 14px;margin:0 0 16px;padding:12px 0;border-top:1px solid #d9d2c3;border-bottom:1px solid #d9d2c3}
.sv-c3-panel dt{font:600 12px system-ui,sans-serif;letter-spacing:.04em;text-transform:uppercase;color:#7a7365;padding-top:3px}.sv-c3-panel dd{margin:0;font:15px/1.45 Georgia,serif}
.sv-c3-panel p{font:17px/1.62 Georgia,serif;margin:0 0 14px}.sv-c3-panel p.sv-c3-cr{font:13px/1.5 system-ui,sans-serif;color:#7a7365;margin:18px 0 0}.sv-c3-cr a{color:inherit}
@media (orientation:landscape) and (min-width:700px){.sv-c3{flex-direction:row}.sv-c3-stage{flex:1 1 auto;min-height:0}.sv-c3-panel{flex:0 0 min(440px,46%);border-radius:18px 0 0 18px;margin:0}}`;
    document.head.appendChild(st);
  }
  const el = document.createElement('div'); el.className = 'sv-c3'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', h.title); el.dir = rtl ? 'rtl' : 'ltr';
  const rows = (h.facts || []).filter(r => r[1]).map(r => `<dt>${esc(r[0])}</dt><dd>${esc(r[1])}</dd>`).join('');
  el.innerHTML = `<div class="sv-c3-stage"><button type="button" class="sv-c3-x" aria-label="${T('Close')}">×</button><div class="sv-c3-hint">${T('Drag to turn it · pinch to zoom')}</div></div>` +
    `<div class="sv-c3-panel"><h2>${esc(h.title)}</h2>${h.sub ? `<p class="sv-c3-sub">${esc(h.sub)}</p>` : ''}${rows ? `<dl>${rows}</dl>` : ''}${(h.paras || h.text || []).map(t => `<p>${esc(t)}</p>`).join('')}` +
    `${h.credit ? `<p class="sv-c3-cr" dir="ltr">${esc(h.credit)}${h.source ? ` <a href="${esc(h.source)}" target="_blank" rel="noopener">${T('Source of the 3D scan')}</a>` : ''}</p>` : ''}</div>`;
  root.append(el);
  const stage = el.querySelector('.sv-c3-stage'), cv = document.createElement('canvas'), cx = cv.getContext('2d'), hint = el.querySelector('.sv-c3-hint');
  const panel = el.querySelector('.sv-c3-panel'), more = () => el.classList.toggle('fades', panel.scrollHeight - panel.scrollTop - panel.clientHeight > 8);   // (text below the fold: the panel fades, so it never looks cut off)
  panel.addEventListener('scroll', more, { passive: true }); if (window.ResizeObserver) { const ro = new ResizeObserver(more); ro.observe(panel); [...panel.children].forEach(c => ro.observe(c)); } more(); (document.fonts ? document.fonts.ready : Promise.resolve()).then(more);

  // a finger turns it, two fingers (or the wheel) zoom
  cv.className = 'sv-c3-cv'; stage.prepend(cv);
  const P = new Map(); let pinch0 = 0, dist1 = dist;
  const span = () => { const [a, b] = [...P.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  stage.addEventListener('pointerdown', e => { if (e.target.closest('.sv-c3-x')) return; stage.setPointerCapture(e.pointerId); P.set(e.pointerId, { x: e.clientX, y: e.clientY }); userAt = performance.now(); hint.style.opacity = 0; if (P.size === 2) { pinch0 = span(); dist1 = dist; } });
  stage.addEventListener('pointermove', e => {
    const q = P.get(e.pointerId); if (!q) return; userAt = performance.now();
    if (P.size === 1) { yaw -= (e.clientX - q.x) * 0.009; pitch = Math.max(-0.25, Math.min(1.15, pitch + (e.clientY - q.y) * 0.006)); }
    q.x = e.clientX; q.y = e.clientY;
    if (P.size === 2 && pinch0 > 0) dist = Math.max(rs * 1.15, Math.min(D0 * 1.9, dist1 * pinch0 / Math.max(20, span())));
  });
  const up = e => { P.delete(e.pointerId); userAt = performance.now(); };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('wheel', e => { e.preventDefault(); userAt = performance.now(); dist = Math.max(rs * 1.15, Math.min(D0 * 1.9, dist * Math.exp(e.deltaY * 0.0012))); }, { passive: false });
  stage.addEventListener('dblclick', () => { dist = D0; pitch = 0.12; });

  let open = true;
  function close() {
    if (!open) return; open = false; el.remove();
    const s = renderer.getSize(new THREE.Vector2()); renderer.setScissorTest(false); renderer.setViewport(0, 0, s.x, s.y);
    ground.geometry.dispose(); ground.material.dispose(); shTex.dispose(); onClose && onClose();
  }
  el.querySelector('.sv-c3-x').onclick = close;
  el.querySelector('.sv-c3-x').focus({ preventScroll: true });
  // drawn by the room's frame while the card is open
  let fr = 0;
  function frame(dt, now) {
    if (!open) return;
    if (++fr % 20 === 0) more();                      // (the text's height settles after fonts and the first frames: look again, cheap)
    if (now - userAt > 3000 && P.size === 0 && !reduce) yaw += dt * 0.38;
    const rr = root.getBoundingClientRect(), r = stage.getBoundingClientRect(), w = Math.max(1, r.width), hh = Math.max(1, r.height);
    // the whole canvas is drawn (the card covers it): the statue is framed for the stage by a view offset, so no scissor and no second viewport to get wrong
    cam.aspect = w / hh; cam.fov = 32; cam.setViewOffset(w, hh, -(r.left - rr.left), -(r.top - rr.top), rr.width, rr.height);
    const cp = Math.cos(pitch); cam.position.set(tgt.x + dist * Math.sin(yaw) * cp, tgt.y + dist * Math.sin(pitch), tgt.z + dist * Math.cos(yaw) * cp); cam.lookAt(tgt);
    renderer.setRenderTarget(null); renderer.setScissorTest(false); renderer.setViewport(0, 0, rr.width, rr.height);
    renderer.render(sc, cam);
    // the room's canvas lies under the card and a browser may not composite it through the overlay (seen: an empty grey stage): the statue is copied into the card's own canvas in the same task
    const pr = renderer.getPixelRatio(), cw = Math.round(w * pr), ch = Math.round(hh * pr);
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    cx.drawImage(renderer.domElement, Math.round((r.left - rr.left) * pr), Math.round((r.top - rr.top) * pr), cw, ch, 0, 0, cw, ch);
  }
  return { frame, close, el };
}
