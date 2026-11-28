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
