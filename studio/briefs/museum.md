# מוזיאון: the museum building ("Under One Sky")

What: one generated building (96 x 72 m, one roof with round openings, glass all round), its houses (Desk slots) and
history wings. The owner's open goals: resolution, design, textures, light and realism (ROADMAP item by item).

Files: `studio/app/space/synth.js` (SKY_PLAN / planOf: the building from a description), `space.js` (the viewer,
textures, mirror floor, LOD), `props.js` (plinths, paintings on walls only, sculpture indoors), `texopt.js` (KTX2 and
texture sizes), `outdoors.js` (garden, sky, trees through the glass). Plan format: `studio/design/museum-sky/README.md`.
State and queue: `studio/design/museum-sky/ROADMAP.md` (item 23 open threads), `NIGHT.md` (night shift playbook),
`studio/design/art-view/AGENT.md` (art-view agent: queue + learnings; top: first frame on 4G 14 s -> under 5 s).

Checks (all as a phone, 390x844, DPR 1, isMobile): `studio/app/tests/museum_live.cjs`, `pad_mirror.cjs`,
`tex_memory.cjs` (460 MB budget), `tex_speed.cjs`, `museum_plates.cjs`; `space/check_outside.cjs`.
Prove by mechanism (pixel read, GPU upload hook, numbers), then one 390-wide shot.

Rules: nothing floats, no opening blocked; paintings never cropped; the Desk edits the museum's content, never the code.
A `space.js` change triggers "Studio spaces": follow the run to the end.
- Calm outdoors (29.11, owner: plants move a lot, pool strange): tropics.js tree cards had aBend 0.5 in card units x a 25-50 m scale = metres of crown sway; wind is now tips-only, ~0.15-0.3 Hz, phase from a position hash, 1/3 amplitude; pond ripples amp 0.01, deep colour, 3 pad groups. Measure with tests/outside_calm.cjs (a still room draws no frame: it keeps one running; p25 per-frame diff plants 8.3 -> 2.3, pond 6.8 -> 1.5).
- Pond mirror (29.11): ONE half-float CubeCamera (256 phone / 512 desktop) from 1.2 m over the pond at load, ~150-450 ms once; hide every non-'outside' top-level object while drawing it, else the rooms' pictures all upload (textures 58 -> 166). From inside the glass the pond is not visible at eye height or raised to 6.5 m.
- Sharp works (29.11, owner: works not sharp enough): the sharp tier was stuck for good once reached (`top`/`usedMid`/`tries` never reset after the tier was freed on walking away: Venus stayed 768 px on return, tpp 0.84 at DPR3 close view) and the tapped/faced work waited behind LOADS. Fixed in serveTiers: flags reset on free, faced/tapped work first and past LOADS and never freed, tier sized for 0.8x distance, retry x3, 6 s hold + budget check so freeing and reloading cannot thrash. Measure with inspect.screenPx/tapWork/pinRatio (pin the ratio: swiftshader drops it to 1) and `?tierlog`; canvas ratio is capped at 2, so DPR3 phones show tpp_device = tpp_canvas / 1.5.
- Still-frame boost (29.11): after ~250 ms of a still camera (walk stopped / tapped view) space.js draws ONE frame at ratio min(DPR,3) (canvas 786x1704 -> 1179x2556 on a DPR-3 phone), holds it (still room draws nothing), and the first move drops back to the adaptive ratio in the same frame (same camera/aspect, no jump). The browser's MSAA buffer comes with the canvas (~36 B/px: 103 MB at 1179x2556 vs 46 MB at ratio 2, +57 MB); skipped when texMB()+that buffer > 460 MB (inspect.boostInfo().skipped). pinRatio and `?noboost` / inspect.stillBoost(false) switch it off: sharpness tests that read canvas size must pin. Headless swiftshader needs reducedMotion to ever reach "still" (the lerp takes ~15 frames of 3 s). Venus crop Laplacian variance 140 -> 453.
- Realism pass 1 (29.11): wall-foot AO lives in the shader (`enhance`, hqY from the world height, skipped for horizontal surfaces by their normal: several 'wall'-kind planes are actually floors, an unguarded gradient darkened a house floor 14%); the roof openings by day are drawn near-white with a rim and bounce glow at 16 px/m (saturation 0.22 -> 0.12). Shots: design/museum-sky/realism-shots (shots.cjs: put the view that must keep the start camera FIRST, `null` does not reset it). Remaining gaps are under ROADMAP 18.
