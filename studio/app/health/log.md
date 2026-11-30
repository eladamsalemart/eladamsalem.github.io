# App health log

Each run of the scheduled session adds an entry (newest first). See PLAYBOOK.md.

## 2026-11-30: Map "workers were terminated" was maplibre's own teardown notice

- Issue #8 (standing report) / my run: Map: "script errors: The workers were terminated while a message was in flight". It came on about half of the runs, so I measured instead of guessing: live with 6.20.0, 4 of 8 pages; the same live site with 6.19.0 swapped in through the browser, 4 of 8. Not the update. The stack is `handleWorkersTerminated`: maplibre announces it when the map is taken down (the visitor leaves the Map page) while a tile is still being read. Nothing for a visitor to see.
- Fix, narrow, in health.cjs only: that exact message with that exact stack is not counted as a script error (`mapTeardown`). The same text from any other place, and every other error, still fails (three cases proved in a small test; 0 of 6 live Map runs flag it now, 4 of 8 did).
- Not changed: the museum, still the owner's: 4 of the Desk's live slots name exhibitions the app no longer has (Home shows 1 of 5 now). No improvement tonight (maplibre 6.20 was yesterday). Still available: three 0.187, supabase-js 2.119.2, playwright 1.65.1.

## 2026-11-29: maplibre-gl 6.20.0; the robot's old red flag is already fixed

- Four nights queued (26-29.11), one run covers them. Read QUALITY.md and GROWTH.md first, as CLAUDE.md now asks. No owner requests. Pages, Home's check, check_app and deps pass on the live site (Home 17 ms frames).
- The Visitor robot's last report in the repo (24.11) has `request failed: 404 space/tropics.js` (red): live now answers 200 and the publish copies every `space/*.js`, so it is the fixed one. Its other red, "text not flush, 40 mm off the wall" in the museum, belongs to the museum work (not touched). The robot's later nightly runs succeed but the repo's `latest.json` still says 24.11.
- Still the owner's, unchanged: 4 of the Desk's 6 live museum slots name exhibitions the app no longer has (Home shows 2).
- Improvement (last one 11-22): maplibre-gl 6.19.0 -> 6.20.0, vendored (module and worker; CSS identical). Local: map pages, tiles, Latin and Hebrew letters pass. Live after publish: serves 6.20.0; health.cjs, check_home and check_app pass.
- Still available: three 0.187, supabase-js 2.119.2, playwright 1.65.1.

## 2026-11-24: nothing new

- No owner requests; the pages, Home's check, check_app and deps pass on the live site. The one open item is the same as 11-22/23, the owner's: 4 of the Desk's 6 live museum slots name exhibitions the app no longer has (Home shows 2). The last improvement was 11-22: none tonight. Still available: three 0.187, supabase-js 2.119.2, playwright 1.65.1.

## 2026-11-23: a new control under 44 px; Show on now more patient

- Issue #8 (standing report): Artist (Elad): "Step through" (`.sec.mos .mos-go`, the artist page's virtual-exhibition card, new) was 101x30, missed by a finger. Added to the invisible touch-area lists in index.html. Proved: with the fix health.cjs passes on that page locally, without it fails with the same message.
- Show on now: the first run after yesterday's change could not find a show on the Shows page in 5 s and fell back to the removed demo show. health.cjs now waits up to 25 s for a real exhibition and, if there is none, leaves the page out and says so (it never tests a page that cannot exist).
- Museum, still the owner's: the Desk now has 6 live slots, Home shows 2 (ritual and show-805a6c3b exist in the app); the other four (paintings-for-the-future, seen-from-within, a-room-of-her-own, colour-without-a-subject) name exhibitions the app no longer has. Left as it is: the slots are his.
- maplibre-gl 6.19.0 is live (checked). No improvement tonight (one was made yesterday). Still available: three 0.187, supabase-js 2.119.2, playwright 1.65.1.

## 2026-11-22: Home's museum has disappeared (needs the owner); two checks follow the app; maplibre-gl 6.19.0

- Four nights queued (19-22.11), one run covers them. Issue #8 (standing report) says: Show on now "does not exist", and the museum check cannot find Home's museum.
- **Needs the owner:** on the live Home the museum section is hidden. The Desk has 4 live slots (paintings-for-the-future, seen-from-within, a-room-of-her-own, colour-without-a-subject; green-hour is hidden by him), but none of these exhibitions exists in the app any more (the invented ones were removed from Shows on 16.11, "only real exhibitions"), and a Desk slot shows only if the exhibition it names exists. So `drawMuseum` has nothing and hides the whole tile. The museum itself still opens (`#/museum`, 35 works). A data matter on the Desk (not touched: slots are his): point the slots at real exhibitions, or the museum's own (a slot with its own content), and the tile returns. check_museum.cjs says this plainly now (it caught it, the old message only said "did not appear").
- Show on now: the page pointed at `orchards-in-bloom`, one of the invented demo shows now gone. health.cjs takes the first real exhibition from the Shows page instead (as a visitor would), so it never points at one that closed. Proved: the page check had caught the missing page; now green.
- Improvement (last one 11-15): maplibre-gl 6.18.0 -> 6.19.0, vendored (module and worker; CSS identical). Local: map pages, tiles, Latin and Hebrew letters pass.
- Home's room film reads "nullxnull" in check_home (another session replaced the room film with the museum's): it passes; worth a look when that work settles. Still available: three 0.187, supabase-js 2.119.2, playwright 1.65.1.

## 2026-11-17: two checks counted exhibitions the owner hid on purpose

- Issue #8: Virtual show (celebration-virtual) and Curated show (green-hour) "do not exist", and the museum check saw 5 live slots on the Desk against 4 on Home. Not bugs: the owner hid both exhibitions from the app on 16.11 in the control room (`app_hidden`: `ex:celebration-virtual`, `ex:green-hour`), so they answer "not found" to every visitor, and a Desk slot that points at a hidden show is not shown. The checks did not know about hiding. Fixed narrowly, in both: health.cjs does not test a page the owner hid (it says so in the report), check_museum.cjs leaves a hidden show out of the count (it says so). A hidden show that still opened, or a published one that did not reach Home, still fails: proved with MUSEUM_FAKE=1 (fails) and the live site (now 4 = 4, Home and the other pages green). No improvement tonight (the owner's work of the last days is still settling). Still available: three 0.187, supabase-js 2.119, playwright 1.65.1.

## 2026-11-16: nothing to do

- No open issues or owner requests. health.cjs, check_home, check_museum (new: Desk's 6 live = Home's 6), check_app, deps.py pass on the live site (Home 17 ms frames). No improvement tonight (maplibre was 11-15; the day's other changes were the owner's: the museum gate on Home, tours sideways, the artist's order of exhibitions). Still available: three 0.187, supabase-js 2.119, playwright 1.65.1.

## 2026-11-15: maplibre-gl 6.17.0 → 6.18.0

- Looked: no open issues or owner requests; health.cjs, check_home, check_app, deps.py pass on the live site (Home 1.9 s, 17 ms frames).
- Improvement (last one was 11-08): maplibre-gl patch update, vendored (maplibre-gl.mjs and its worker; the CSS is identical). Local health.cjs passes; after publish the live site serves 6.18.0 and health.cjs, check_home and check_app pass there.
- Still available: three 0.187, supabase-js 2.119, playwright 1.65.1.

## 2026-11-14: nothing to do

- No open issues or owner requests (issue #8 closed itself after the 11-13 fix). health.cjs, check_home, check_app, deps.py pass on the live site (Home 17 ms frames). No improvement tonight: the last two days changed the artists' editor and the glass rooms, enough to let settle. Still available: three 0.187, maplibre-gl 6.18, supabase-js 2.119, playwright 1.65.1.

## 2026-11-13: share links asked for pages that were not there

- Issue #8 again (since 03:33): three kinds of show page failed a request, `s/<slug>/index.html` (404 for Ritual, aborted for the others). Cause: the new Share links (43f67fb) asked the site, with a HEAD request, whether each show has a share page; a show without one was a failed request on every visit. Fixed: share_pages.py writes `share.json` (the pages that exist) and also a page for each real room (Ritual); app.js reads that list once and asks for nothing else. `studio/app/share.json` is an empty list for local runs. Checked on the live site after publish. No improvement tonight (the day's work was the artists' editor and the glass rooms).

## 2026-11-12: issue #8, a room's poster asked for under the wrong folder

- Issue #8 (since 11-10): Home asked for `data/spaces/ritual-elad-amsalem-2/preview.jpg`, 404. Cause: a second show with the same title gets the slug `…-2` and shares the room, but the walk row built the film/poster path from the show's slug, not the room's folder. Fixed in app.js `walkRow` (the room's own key, `data-space`). Local health.cjs passes with the fix; the run without the fix hung locally and was not completed, so the proof is the live site: failing before, checked again after publish. No improvement tonight.

## 2026-11-10: nothing to do

- Issue #7 closed itself (clean run after the 11-09 fix); no open issues or owner requests. health.cjs, check_home, check_app, deps.py pass on the live site (Home 17 ms frames). Last improvement 11-08, under 3 days ago: none tonight.

## 2026-11-09: issue #7, a tap target on Shows

- Issue #7 (opened 11-08 19:37): Shows' "On the map" link (`.nx-sh a.more`, new section header) was 82x18, missed by a finger at 44 px. Cause: the invisible touch-area list in index.html named `.sec-h a.more` but not `.nx-sh a.more`. Added it to both lists. Proof: with the fix health.cjs (local, phone) passes; without it, fails with the same message. Everything else passes on the live site; no improvement tonight (maplibre was 11-08).

## 2026-11-08: maplibre-gl 6.16.0 → 6.17.0

- Looked: no open issues or owner requests; App health green on every run since 11-04; health.cjs, check_home, check_app, deps.py pass on the live site (Home 2.2s, 17 ms frames). Four nightly runs had queued (11-05 to 11-08); this one run covers them.
- Improvement (last one was 11-02): maplibre-gl patch update, vendored (maplibre-gl.mjs, worker; CSS identical). Local health.cjs and check_app pass. Published (Open Studio app green); the live site serves 6.17.0 (after the 10-min cache) and health.cjs, check_home, check_app pass.
- Still available: three 0.187, supabase-js 2.119, playwright 1.65.

## 2026-11-04: nothing to do

- No open issues or owner requests; latest App health run green (earlier red ones on 11-03/04 were mid-publish, no issue left open). health.cjs, check_home, check_app, deps.py all pass on the live site (Home 2.4s, 17 ms frames). Last improvement under 3 days ago: none made. Notes: three, supabase-js, playwright updates still available.

## 2026-11-03: issue #5, the room's film "never played" once; check_home now says why

- Looked: issue #5 open (App health #11, 20:47: Home's check said the room's film never played; everything else
  passed). The other runs are green, and the newest publishes are checked. No owner requests.
- Measured, could not reproduce: on the live site the film plays every time (6 runs). It isn't a one-off server
  error: a 503 on the webm's first request falls back to the mp4, which plays, and a 503 mid-stream (the 2nd or 3rd
  range request) recovers. It isn't speed either: at 300 kbps it plays. The films are sound. Home's room is now
  Celebration (the virtual show, on now), not Ritual: 1080x1440, 38.8 dB, flicker 0.97. Not fixed by guessing.
- check_home.cjs said only "never played", and the run kept no picture of it. Now it says why (the video's state,
  what the host answered for each film file, or that Home took the video away because every source failed) and,
  in the App health run, saves home-film.png into the artifact. HOME_FAKE=<status>[@n|@*]:<regex> fakes the host
  to prove it: 404 on every film file fails with the reason and the picture; normal passes, locally and live.
- Seen on the way, for a next improvement: check_app.py checks the films of rooms in data/spaces/index.json only
  (Ritual), not the virtual rooms' (Celebration, The Green Hour), which Home now shows. Their measures pass today.
- No improvement tonight (one was made 2.11).

## 2026-11-02 (night, late): artists, virtual exhibitions, the control room (built in the main session)

- New to watch: virtual and curated shows and rooms, the studio's design screen, approved artists reaching the app
  (health.cjs); jszip (deps.py); the "Supabase functions" and "Owner requests" workflows; owner-request issues
  (PLAYBOOK 1b). Every check passes locally and on the server's publish.
- Fixed on the way: the app waited for the database before opening (+0.5 s on every page): now it opens at once.

## 2026-11-02 (night, later): every control is big enough for a finger (the owner approved)

- The touch area of every small control (map card buttons, kinds, follow, segments, chips, links in headings, the
  map's attribution) is now at least 44x44, drawn as an invisible ::after around it: nothing moves or changes look
  except the Shows "All" segment (37 → 46 px wide; it had overlapped "On now" by 1 px).
- The check: health.cjs now taps every control as a finger would (four points 21 px around its centre) and fails a
  page where one is missed. Before: most pages failed; after: every page passes. Pixel test, rule off vs on, same
  moment: 0 px on every page but Shows (the wider "All"); the place sheet differs only where the fixed tab bar lands
  in a full-page shot, which differs on vs on as well.

## 2026-11-02 (night): the first nightly run, and the first improvement

- Looked: no open `app-health` issue; the last runs of App health (#4), Open Studio app, Studio spaces and Art map:
  exhibitions are green. On the live site every check passes (health, Home, app, libraries: no known
  vulnerabilities). The screenshots (Home, Work, Map, the 3D room) look right.
- Improvement (accessibility): the Work page had no heading, so a screen reader had nothing to jump to. The work's
  title is now the page's `<h1>`, styled exactly as the bold title it replaces: the label is pixel-identical at
  390x844, light and dark. health.cjs: the note is there on the live site (before) and gone locally (after);
  every check passes locally.
- Still to improve: tap targets under 30 px (the map's place card has 14: a change of look, so for the owner),
  three 0.170 → 0.187, supabase-js 2.45 → 2.118, playwright 1.56 → 1.64.
- Setup proven end to end: this entry was pushed by the scheduled session.

## 2026-11-02 (evening): the stage's own two faults, fixed

- Run #2 closed issue #1 with "All checks pass again" and an empty report: its browser had not installed, so
  nothing was checked. The workflow now treats "could not run" as broken (it comments, never closes).
- Run #3 found everything clean but one request: the room's film answered 503 once, right after the publish; it
  answers 200 every time since. A server error is now asked again a few seconds later: a hiccup becomes a note, an
  error that stays is broken; a 404 is broken at once. Proven with HEALTH_FAKE (503 once on the film: a note; 404:
  broken; on a script: broken, since the page really breaks).
- The browser workflows run on Ubuntu 24.04: GitHub's runners moved to 26.04, where playwright 1.56.1 can't
  install (the publish check stopped a publish there; nothing broken reached the site).

## 2026-11-02 (later): the first issue, fixed

- The first server run of "App health" opened issue #1: two known vulnerabilities, which the local run had missed
  (the container's proxy blocks GitHub's advisory API, and `deps.py` took "couldn't ask" for "nothing known").
  The check is fixed: it asks OSV first (reachable from anywhere), GitHub second, and says so when it can't ask.
- maplibre-gl 4.7.1, CRITICAL (GHSA-jrc7-96c5-q579, XSS in DOM.sanitize; the app doesn't call it, but the attribution
  HTML goes through it): updated to 6.16.0, which is a module now (vendor/maplibre/maplibre-gl.mjs and its worker;
  artmap.js imports it). The map compared before and after at three places (area, a place up close in 3D, Haifa):
  the same; no errors. One difference: v6 keeps only the tiles in view, so "where you are" is named from fewer
  neighbourhood labels (the map's tiles carry them from zoom 14 only); it now also looks again each time the map
  has loaded more. Every check passes (app, Home, every page).
- playwright 1.49.1, HIGH (GHSA-7mvr-c777-76hp, browser download without verifying SSL; CI only): pinned to 1.56.1,
  the version every local check and tour inspection already ran on, in the three workflows.
- Left to improve: three 0.170 → 0.187, supabase-js 2.45 → 2.118, playwright → 1.64; tap targets; the Work page's
  heading.

## 2026-11-02: the stage is set up

- Built the checks: `health.cjs` (every kind of page as an iPhone sees it, Home's speed, the 3D room, the way in),
  `deps.py` (outside libraries: known vulnerabilities and newer versions), with `check_home.cjs` and `check_app.py`.
  The "App health" workflow runs them on the live site after every publish and every three days, and opens an
  `app-health` issue when something is broken.
- Its first run found a bug: the Works page was 392 px wide on a 390 px phone (the works grid's squares grew past
  their columns). Fixed (`.grid .im` may shrink); proven by putting the bug back, which the check caught.
- A false alarm fixed in the check: map tiles the map stops asking for when its view moves (ERR_ABORTED) are normal.
- To improve (from the first run): tap targets under 30 px on most pages (the map's place card has 14); the Work
  page has no heading for screen readers; newer versions of three (0.170 → 0.187), maplibre-gl (4.7 → 6.16),
  supabase-js (2.45 → 2.118), playwright (1.49 → 1.64). No known vulnerabilities.
