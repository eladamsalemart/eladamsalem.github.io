# Material tiles (grey detail tiles for the viewer)

Fine surface of real materials as seamless grey tiles around mid grey (std 0.1). The colour and the light stay in the baked picture and in the museum shell's
lightmap (`data/museum/shell`); `space.js` (`enhance` / `hqGrain`) MULTIPLIES the tile in: `colour * (1 + (tile - 0.5) * k)`. Each tile is a 1024 px
`.jpg` (the fallback) with a `.ktx2` beside it (Basis ETC1S, linear, mip-mapped, ~0.23 MB; ~1.3 MB on the GPU instead of 5.6 MB decoded).
`?nomat` leaves the museum's new layer out (and reads the JPEGs), for comparing in one session.

Made by `studio/app/space/rooms/material_tiles.py` (the first five by `detail_tiles.py`, then `ktx2`'d by the same script).

| tile | source (Poly Haven, CC0 1.0) | used for | true scale (m per tile) |
|---|---|---|---|
| terrazzo | drawn by `material_tiles.py` `honed()` (no source picture) | the hall's honed floor | 4.8 (8 x 8 slabs of 0.6 m, faint joints; sparse speckle 6-26 mm) |
| concrete-pier | `concrete_floor_03` | the hall's concrete piers (brushed grain, pores) | 1.6 |
| concrete-floor | `smooth_concrete_floor` | the houses' concrete floors, thresholds, the wing's stone/slate/marble floors | 2.0 |
| oak | `oak_veneer_01` | the houses' and the wing's oak floors (grain over the painted boards) | 1.8 |
| plaster | `plastered_wall_04` | the pavilions' outer skin | 1.6 |
| rough | `white_plaster_rough_01` | skylit-hall tours | 2.0 |
| painted | `painted_plaster_wall` | gallery walls | 1.6 / 2.0 |
| clay | `clay_plaster` | japanese tour, pale plaster floors | 1.6 |
| concrete | `concrete_wall_008` | concrete tour, older house floors | 2.0 |

Licence: Poly Haven assets are CC0 (https://polyhaven.com/license): free for any use, no attribution needed (given here anyway).
Source pages: `https://polyhaven.com/a/<asset>`.
