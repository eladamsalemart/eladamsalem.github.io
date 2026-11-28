# אוהבי אמנות: the art lover's experience

What: sign-up (`#/welcome`: email code or Google; only a name is asked), the guide cards, Home (the daylight sky by hand:
recent near, the unmet far, Walk in now, your artists, their shows, On now near you), the art map, shows, artist pages,
following, shared links (open without an account).

Files: `studio/app/app.js` (`home()` / `mountHome()`, routes, `osVitals`), `sky.js` (Home's engine), `artmap.js`,
`auth.js`, `studio/app/index.html` (styles `.hs`, touch areas), `share_pages.py`. Data: `data/art/`, `data/virtual.json`.

Checks: `studio/app/check_home.cjs`, `health/health.cjs` (every page as an iPhone, Home's speed with 4x CPU slowdown,
taps each control as a finger), `check_app.py`. A stubbed outside service (map tiles, fonts) proves nothing about it.

Rules: **Home's look is final** (owner, 10.11): change nothing there he did not ask for in words. The pencil hand marks
only what is live now. Keep Studio Paper, the atlas map, the opening-night look. App text in English.
