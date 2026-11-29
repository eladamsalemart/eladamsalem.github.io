# The lead's night plan, 29.11 (owner asleep; resume here after a quota reset)

Owner's words (00:50): finish the Lab, then check yourself, upgrade and improve alone, draw conclusions, learn to be
your own quality control. He saw the Lab and wants it more professional, precise, efficient, advanced. Then the main
task: the museum. Resolution of the works, textures, realism of everything. The plants outside look odd and move a lot;
the pool looks odd. Keep raising quality toward realism and high, exact resolution.

Keep `studio/design/museum-sky/night-state.json` heartbeat fresh (run "lead-29.11") so night-shift runs exit.
One builder agent at a time (Sonnet). Tick items here as they finish, with the commit.

1. [x] Lab: critique (10 changes + 4 bugs), rebuilt by app-builder (ff113c2), checked by eye: rows, side peek, Ctrl+K, keys.
2. [x] QUALITY / GROWTH: the lessons of building the Lab.
3. [x] Museum: plants calmer (da7343d): motion 8.3 -> 2.3, trees swayed metres (card-unit bug), tests/outside_calm.cjs.
4. [x] Museum: pond mirrors trees + sky via a once-baked cube (4b03205); dark deep water, pad contact; fern stands up. Pond not visible from inside the glass.
5. [x] Museum: works sharp when faced or tapped (9c9f90b, Studio spaces passed): Venus 0.84 -> 2.03 texels/px at DPR 3 (tier flags never reset). Next: canvas ratio cap 2 on DPR-3 phones (still-frame boost), Venus 2400 px source.
6. [x] Museum realism: pass 1 (53d97faa: roof openings, wall-foot shade), pass 2 (65146198: soft floor reflection, light pools + shadows under works), pass 3 (6da1ea0c: wall de-tiling, lit pier edges). Checks pass on HEAD; two transient failures were the machine. Open: pier-base contact shade, skirting line.
7. [x] Morning summary given in the lead session (29.11 morning). Reflection made lighter on phones + pass 4 (eee06c49), Studio spaces checked.
