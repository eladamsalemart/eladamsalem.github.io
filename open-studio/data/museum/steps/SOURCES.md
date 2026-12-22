# Footstep samples (M6, 22.12)

No third-party audio. Every file here is original synthesis by `make_steps.py` (numpy: filtered noise bursts and decaying tones;
ffmpeg encodes mono MP3, 22.05 kHz, 40 kbit/s). Released CC0 (public domain) with the project. Re-run `python make_steps.py` to rebuild.

| file | floor under the feet | bytes |
|---|---|---|
| stone0/1.mp3 | terrazzo / stone (the hall) | 1402 each |
| oak0/1.mp3 | oak boards (wings with an oak floor) | 1533 each |
| concrete0/1.mp3 | concrete (wings with a concrete floor) | 1402 each |
| gravel0/1.mp3 | gravel and grass (anywhere outside the hall's floor) | 1925 each |

Total 12 524 bytes (budget 150 KB). Fetched only after the first user gesture (iOS audio unlock), never before the first frame.
Played at gain 0.16 with a little random pitch and level per step. The floor kind comes from `.foot` on the floor surfaces in `synth.js`.
