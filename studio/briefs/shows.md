# תערוכות: virtual and real exhibitions, their spaces and tours

What: (1) virtual rooms drawn in the browser around the works (`space/synth.js`: White Cube, Long Hall, The Vault;
paints), an artist's or curated show (`virtual_shows`: draft -> pending -> published | changes; only an admin publishes);
(2) real exhibitions as 3D tours built by the pipeline from a walk-through (`studio/app/space/pipeline`, data in
`studio/app/data/spaces/<slug>/`, demo shows in `data/virtual.json`); (3) the art map's shows (`data/art/*.json`).

Files: `space/synth.js`, `space/space.js`, `space/hang-editor.js`, `space/preview.cjs` + `preview_film.py` (the room's
film: never record the live viewer), `space/artist_tours.py`, `artist.js` (artist side), `studio/desk/exedit.js`.
Drafts waiting for the owner: `studio/app/data/museum/drafts/` (Nature of Man: video or photos + sizes).

Checks: `PYTHONPATH=. python3 -m studio.app.space.pipeline --inspect <slug> --keep <dir>` must pass every check
(`phone`, `floor_seams`, `works_in_view`); look at its frames; then the server's "Studio spaces" run must pass.
Never loosen a rule to pass; fix the tour. `check_app.py` fails a film under 1000 px / 36 dB / flicker > 6 / > 5°/s.

Rules: real exhibitions first, never an endless grid; an artist's original stays theirs (the museum takes a copy).
