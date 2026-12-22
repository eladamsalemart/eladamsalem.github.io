# Generates the museum's footstep samples (original synthesis, no third-party audio): python make_steps.py  (needs numpy + ffmpeg)
import numpy as np, subprocess, wave, os, sys
SR = 22050
out = os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(7)
def lp(x, fc):                    # one-pole low-pass
    a = np.exp(-2 * np.pi * fc / SR); y = np.zeros_like(x); s = 0.0
    for i, v in enumerate(x): s = (1 - a) * v + a * s; y[i] = s
    return y
def hp(x, fc): return x - lp(x, fc)
def env(n, att, dec): t = np.arange(n) / SR; return np.minimum(t / att, 1) * np.exp(-t / dec)
def tone(n, f, dec): t = np.arange(n) / SR; return np.sin(2 * np.pi * f * t) * np.exp(-t / dec)
def step(kind, v):
    n = int(SR * {'stone': .16, 'oak': .2, 'concrete': .16, 'gravel': .28}[kind]); w = rng.standard_normal(n)
    if kind == 'stone':    # a soft leather heel on terrazzo: a dry tick and a short ring
        x = hp(lp(w, 3200), 500) * env(n, .001, .012) * 1.0 + tone(n, 900 + 60 * v, .02) * .35
    elif kind == 'oak':    # a board: low thud with a hollow body
        x = lp(w, 700) * env(n, .002, .03) + tone(n, 150 + 12 * v, .06) * .9 + tone(n, 310 + 20 * v, .035) * .3
    elif kind == 'concrete':   # a muted scuff-tap
        x = lp(w, 1800) * env(n, .002, .02) * .9 + tone(n, 260 + 25 * v, .025) * .3
    else:                  # gravel and grass: a few grains rolling
        x = np.zeros(n)
        for k in range(26):
            at = int(abs(rng.normal(.05, .06)) * SR) % (n - 400); g = lp(rng.standard_normal(400), 4500) * env(400, .0005, .01) * rng.uniform(.3, 1)
            x[at:at + 400] += g
        x = hp(x, 400) * 1.6 + lp(w, 500) * env(n, .01, .05) * .3
    x = x / (np.max(np.abs(x)) + 1e-9) * .9; x[-200:] *= np.linspace(1, 0, 200); return x
for kind in ['stone', 'oak', 'concrete', 'gravel']:
    for v in (0, 1):
        x = step(kind, v); p = os.path.join(out, f'{kind}{v}.wav')
        with wave.open(p, 'wb') as f: f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR); f.writeframes((x * 32000).astype('<i2').tobytes())
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', p, '-ac', '1', '-b:a', '40k', os.path.join(out, f'{kind}{v}.mp3')], check=True); os.remove(p)
tot = sum(os.path.getsize(os.path.join(out, f)) for f in os.listdir(out) if f.endswith('.mp3')); print('total bytes', tot)
