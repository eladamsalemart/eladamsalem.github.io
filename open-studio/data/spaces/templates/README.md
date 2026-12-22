# Baked room templates (tours reset, direction B)

The three drawn rooms of `studio/app/space/synth.js` (White Cube, Long Hall, The Vault) built as real architecture in Blender,
lit by Cycles once, EMPTY, and baked. One folder per template, reused by every exhibition in that room. The artist never triggers a bake.

```
templates/<template>/            template = white-cube | long-hall | vault
  room.glb        the empty room, unlit (show it with MeshBasicMaterial, toneMapped:false, map colorSpace sRGB)
  stops.json      stop-and-look points
  slots.json      the hanging slots, with the light mask of each
  masks/slot-NN.png   64x64 light mask per slot
  preview.jpg     1080x1440 eye-level frame from the check viewer (not Cycles)
  check.jpg       390 px wide shots of three stops with real works on the slots
```

Made by `studio/app/space/bake/export_templates.mjs` (synth.js -> `bake/spec/<t>.json`) and
`blender -b -P studio/app/space/bake/bake_room.py -- --template white-cube --out studio/app/data/spaces/templates/white-cube`
(Blender 4.5, CPU, about 35-55 min a template). `bake/check/viewer.html` + `shoot.cjs` are the reference reader of this format.

## Coordinates
Metres, y up, floor at y=0, the same as `synth.js` rooms: the room box is x 0..w, z 0..d. The door is in the wall at x=w (`wall-x1`),
cut through a 0.32 m wall; outside it are a pale ground and a soft backdrop (no geometry that blocks the view). Walls follow synth's
definition: `u` runs along the wall left to right as the visitor faces it, `normal` points into the room.

## room.glb
Meshes: `walls_0..` (wall atlas pages), `rest_0` (floor, ceiling, skirting, door reveal, skylight wells), `fittings` (track rail and
cans, flat colour, white-cube and vault), `ground`, `backdrop`, `panels` (long-hall skylight diffusers). 5-8 draw calls, under 2k
triangles. Materials are one jpg atlas each (the baked light x albedo, already tonemapped), so the viewer needs NO lights. Wall atlases:
300 px/m up to 2.9 m (the hanging zone), 120 px/m above; floor 140, ceiling 100. Nothing in the GLB is a work, a frame or a plinth.

## slots.json
```
{ template, units: "m", hangCentre: 1.45, maskSize: 64,
  slots: [{ id: "slot-01", wall: "wall-z0", zone: "z0",
            centre: [x,y,z],   // centre of the work, on the wall surface, y = 1.45
            normal: [x,y,z],   // out of the wall, into the room
            u: [x,y,z],        // along the wall, the work's left-to-right
            maxW, maxH,        // largest work (m) the slot takes: scale a bigger work down to fit, keep a smaller one at real size
            mask: "masks/slot-01.png" }] }
```
Hang a work: plane `w x h` (m), x axis = `u`, y axis = up, z axis = `normal`, centred on `centre` (+ about 3 cm along `normal`).
Frames and plinths for sculpture stay in the viewer's work layer (props.js).

## The light mask
64x64 greyscale PNG covering the WHOLE slot rectangle (maxW x maxH), image x = along `u`, top row = up. It is the room's own light on a
white placeholder card at that slot (all track spots or skylights on, bounce included), divided by its own peak, raised to 0.6 (a gentler falloff) and clamped to 0.45..1.
Use: `colour = texture(work).rgb * texture(mask).r` in LINEAR light (decode the work's sRGB first, read the mask with NoColorSpace), then
output as sRGB. A work smaller than the slot samples the mask at its own share of the slot: `uv_mask = (1 - w/maxW)/2 + uv*(w/maxW)`
(same for v with h/maxH). Peak = 1 means the work is never brighter than the room's lit wall.

## stops.json
```
{ template, room: {w,d,h}, eye: 1.6, start: {pos, look}, door: {wall, from, to, height, x, thickness},
  bounds: {x0,x1,z0,z1,wallClear}, stops: [{ id, kind: "entry"|"wall", wall?, zone?, pos: [x,1.6,z], look: [x,y,z], slots: [ids] }] }
```
`entry` is just inside the door, looking down the room. Every other stop faces one slot square on, 3.0 m from the wall at eye height
1.6 m, at least 1.5 m from every wall (walls are the only obstacles; the walk area is `bounds`, which keeps 1.0 m off the walls). Stops are
listed in walking order (door wall first, then round the room). Glide between them; at a work, the sharp image takes over.

## Masks, as filled on 10.12 (baked-rooms)
The three `masks/` folders were filled from the bake itself, without a new Blender run: the walls are one plain plaster, so the wall atlas of
`room.glb` (baked light x albedo) read over a slot's rectangle IS the room's light there. Same recipe as `bake_room.py` do_masks (L / p99, ^0.6,
clamp .45..1), read straight from the atlas through the walls' UVs. `check.jpg` for long-hall and vault came from `bake/check/shoot.cjs`.
`space/baked.js` reads `maxW/maxH`, `room:{w,d,h}` and `bounds` as written here. A show with more works than the template has slots hangs the first N
(white-cube 11, long-hall 12, vault 10). The app's publish copy needs one line: `cp -r $src/data/spaces/templates open-studio/data/spaces/`.
Test: `studio/app/tests/baked_rooms.cjs` (phone, 4x slowdown, no ?inspect: first frame, every work, stop-and-look, deep zoom, shots).

## Round 2 (critic fixes, 10.12, no new Blender run)
- The atlases of the three `room.glb` were smoothed (edge-preserving bilateral, the lightmap noise) and the vault's lifted by a faint ambient (0.045 linear): the
  bake stays, only its pictures were cleaned. A sharper bake (more samples, 2 tiles) is still the better answer for white-cube's ceiling.
- `baked.js`: `fitSlots` re-spaces a wall's slots (never the door's wall, never closer than 1.8 m) so a show with more works than slots hangs whole;
  `bakedSpec(virtual, n)` picks the first template that can take all n works, else null (the app opens the synth room). `?bakedn=N` hangs the first N (room checks).
  Floor mirror 0.085 and blurrier; caption on a dark pill; Exit 44 px; outside the door is one haze-to-stone gradient; `stops.hide` hides a bake mesh (vault's rail-less cans).

## Round 3 (10.12): shells without baked pools
white-cube was re-baked (`bake_room.py`, style `wash`: one even ceiling area light, no spots; 39 min CPU, 0.61 MB glb); the viewer draws one warm pool per hung work
(`poolTex`), so pools follow the slots; `stops.wallGain` dims the walls a little so the pools read. Works are never lit over: the mask only multiplies (0.9..1).
vault still has its baked pools (`stops.pools: "baked"` = no runtime pool); its `wash` re-bake finished in the scratch dir and is to be checked and installed next time.
The room is drawn as soon as room.glb is in; each work arrives on its wall (`worksReady`, `frames.first`).
