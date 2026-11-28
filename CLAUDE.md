# Working on Open Studio

**Read `studio/QUALITY.md` and `studio/GROWTH.md` first, every session.** QUALITY holds the owner's standard and
what went wrong. GROWTH holds what went right, the app's stages, and the map of how its parts connect: which change
must be checked where. When the owner corrects something, add a rule to QUALITY. When he approves something, a stage
turns, or a new link between parts appears, add a line to GROWTH.

**Sessions (23.11).** Every Open Studio session is filed under the sidebar folder "Open studio". The owner's main
session leads: it hands out the parallel work, checks what comes back, and reports to the owner. Any new Open Studio
session goes into that folder.
No separate sessions (29.11, the owner's choice to save tokens): all work goes through the owner's main session and its
permanent agents in `.claude/agents/`: builders `museum-builder`, `app-builder`, `bug-fixer` and `tester` (Sonnet),
`reviewer` (Sonnet, read-only, before anything reaches the owner), `scout` and `researcher` (Haiku, read-only). Each gets
its section's brief (`studio/briefs/`); `node studio/tools/brief.mjs [section]` prints the state in ~15 lines. The main session runs them in the background
and gets back only their short reports. Start a separate session only when the owner asks for one in words.
A night-shift run archives itself when it ends.
The owner's own tasks live in Supabase `work_items` and `work_notes`, filed by section in the Lab (`studio/desk/dev/`: the
development platform, apart from the Desk; its chat reaches the live lead session, see studio/LEAD.md). The lead reads
the new ones from the morning review, plans them, answers in `work_notes` (author 'lead'), sets `seen_by_lead_at` and the
status, and hands the work out. Every session keeps its row in `studio/health/work.json` (the Lab's עבודה section), in Hebrew: when it starts, finishes, or
needs the owner.

- Reply and summarise to the owner in Hebrew. App content stays in English.
- Studio lives on the `studio` branch; the app is published from it ("Open Studio app" workflow), and every
  exhibition's 3D tour is rebuilt and inspected on the server ("Studio spaces" workflow) whenever its
  content, the pipeline, the inspection or the viewer (`studio/app/space/space.js`) changes.

## The app is used on phones: a change is done only when it works there

Work happens on a computer, but visitors open the app on a phone (an iPhone first). Before saying a change
to a tour or the viewer is done:

1. Run the full inspection locally, with the phone pass:
   `PYTHONPATH=. python3 -m studio.app.space.pipeline --inspect <slug> --keep <dir>`
   It must pass every check (`phone`, `floor_seams`, `works_in_view` included). Never loosen a rule to make
   a tour pass; fix the tour.
2. Look at the shots yourself (the inspection's frames, and the place in question in a phone-sized
   browser, 390×844, `isMobile`, opened without `?inspect`, as a visitor opens it). A check that passes
   is not proof that it looks right.
3. When a bug reaches the owner that the inspection did not catch: fix the bug, then add or fix the check
   that should have caught it, and prove it does, by putting the bug back and seeing the inspection hold
   the tour back (`INSPECT_BLOCK=<pattern>` makes images fail to arrive on the phone).
4. Push, then follow the server's "Studio spaces" run to the end: the tour is done when the server's own
   inspection passes it, not when the local one does.

5. The app itself is checked before it publishes (`studio/app/check_app.py`, in the "Open Studio app" workflow).
   A screenshot taken with an outside service stubbed out (map tiles, fonts) proves nothing about that service:
   the map once showed only "API KEY REQUIRED" watermarks on phones while local shots, with stubbed tiles, looked right.

## Working lean (tokens are the owner's money)

- One session per topic; this file carries the state between them (keep it under ~130 lines; history goes to logs).
- Ask for little: GitHub runs with `per_page` 1-3 and the workflow named; logs through grep/tail; scripts print a
  one-line summary and write details to a file. Read files by range or grep, never whole big files twice.
- Pictures last: measure with a check first, then look at one cropped shot (390 wide) per question.
- Wide searches and web reading go to a subagent (it returns only the answer); independent calls go in one batch.
- Model (the owner's rule, 3.11): long or mechanical work (checks, inspections, films, bulk edits, research, anything
  that runs for long) and everything at night runs on Sonnet: a subagent with `model: sonnet` (`haiku` for simple
  lookups); the nightly session itself is on Sonnet. Design decisions and hard bugs stay in the main session.

## Design

- For any UI work, use the design skills in `.claude/skills` (sources in `.claude/skills/SOURCES.md`): `impeccable`
  (shape, critique, audit, polish; the app is mostly an Operate surface, exhibitions and tours are Experience),
  `design-taste-frontend` (taste-skill; its app run for app screens), and Emil Kowalski's (`emil-design-eng`, and the
  animation skills: `animate`, `review-animations`, `improve-animations`, `animation-performance`).
- Keep the app's own world: Studio Paper, the atlas map, the opening-night look. A skill's advice never replaces it
  without the owner's word.
- Look at it with Playwright as an iPhone (the `playwright` MCP in `.mcp.json`, or a script), and check it with the
  owner in Figma when a design is to be agreed first (Figma connector, from claude.ai).

## Where things stand (keep this up to date: every new session starts from it)

**Working with the owner.** A startup; the owner's time goes to the product. Do what the tools allow without asking
(the owner said so); ask only for what needs their own login or money. Never ask for a key in the chat: secrets go in
GitHub secrets or the environment's settings. Report briefly, in Hebrew.
Every email to the owner (reports, reminders, summaries, anything sent by mail) goes to the app's mailbox
ooopenstudio@gmail.com, never to eladamsalem1@ (the owner asked on 10.11). The same for GitHub: don't comment on,
close or reopen issues or pull requests when a silent edit will do, each one mails the owner.

**Accounts and what reaches them from a session**
- GitHub `eladamsalemart/eladamsalem.github.io`: code on `studio`, the live site on `main` (eladamsalem.com/open-studio/).
  Workflows that run on a schedule or by hand are read from `main`: a change to one goes to both branches.
- Supabase project `open studio`, ref `hlpzqeosdavfuzjgpwhy` (region ap-northeast-2), publishable key in
  `studio/app/auth.js`. The Supabase connector reaches the database, SQL, migrations, logs and edge functions. The
  sign-in settings (URLs, SMTP, email templates, providers, rate limits): the "Supabase settings" workflow, through
  the management API (secret `SUPABASE_ACCESS_TOKEN`): set them in `studio/supabase/auth.json`, run it with `apply`;
  `show` writes what is set now to `studio/supabase/auth.live.json` (no passwords or keys).
  Set: Site URL `https://eladamsalem.com/open-studio/`, redirect `https://eladamsalem.com/open-studio/**`, custom SMTP
  through the app's Gmail, 30 emails an hour, the code (`{{ .Token }}`, 6 digits) in Confirm signup and Magic Link.
  Both sign-in emails are Open Studio's own (the code in the subject, a token_hash link that works in any browser).
  Email sign-in proved end to end on 1.11, on the live site, by link and by code. Google: on since 2.11 (Google Cloud project open-studio-513508, its client in GOOGLE_CLIENT_ID/SECRET; the
  button reaches Google's sign-in). The consent screen was published by the owner on 3.11 (In production: anyone
  can sign in). Google's page says "to continue to Open Studio" since 3.11 (brand verified and published in project open-studio-513508, owned by ooopenstudio@; eladamsalem.com verified in Search Console by the file google81845dabc2b2b517.html at the site root on `main`: keep it). Apple: not wanted (the owner said Google is enough); Facebook: no; Instagram login doesn't exist for apps.
- The app's mailbox ooopenstudio@gmail.com: the Gmail connector (drafts, reading, labels). It is subscribed to
  galleries' newsletters (`studio/app/artmap/newsletters.json`); the daily read takes their openings and shows.
- Figma file `eLDsgYWEfoqx49oFQJ53c1` (Studio Paper variables and text styles, Home components, Home screen).
- GitHub secrets: `ART_MAIL_PASSWORD` (Gmail app password, for the daily read), `SUPABASE_SECRET_KEY`, `SUPABASE_ACCESS_TOKEN`,
  `ANTHROPIC_API_KEY` (empty: the free model, Ollama, reads instead).

**Workflows** — "Open Studio app" publishes `studio/app` to the site (after a push there, after "Art map: exhibitions"
and "Art map: places", or by hand); its copy step names every file, and a check fails it when the app loads one
that wasn't copied. "Art map: exhibitions" daily (sites, newsletters, Makore; parts by hand: `mail`, `links`).
"Art map: places" monthly. "Art map: newsletters" by hand (sign up, `only` to retry). "Studio spaces": 3D tours.
"App health" (2.11, the owner asked for a stage that checks, fixes and improves by itself): after every publish and every
3 days it runs `studio/app/health/health.cjs` (every kind of page as an iPhone, Home's speed, the 3D room, the way in),
`check_home.cjs`, `check_app.py` and `health/deps.py` (libraries: vulnerabilities fail, updates are notes) on the live
site, and keeps its report in one standing issue (label `health-report`, edited in place, labelled `app-health` only
while something is broken). Since 11.11 nothing in it mails the owner's own address: the run never ends red (the job
does), the issue is never commented on, closed or reopened, and a change of state is mailed to ooopenstudio@. GitHub's
own mails (a failed run of another workflow, a new issue) go to ooopenstudio@ too: the owner made it the account's
default notifications address on 11.11 (github.com/settings/notifications; only their login can change it). A scheduled task on the owner's
account ("Open Studio: app health (fix and improve, Sonnet)", trig_01M2ANWFBaQUXo9MyyBzTVSD, nightly 03:41 Israel time;
the Opus one, trig_014jaVdgnMaAojFCVD8RpH9b, is paused) wakes a dedicated session on Sonnet, "Open Studio: app health
(nightly, Sonnet)" (session_01BXFf6RhxRTmCxBSX7W3Cxs, opened with the repository
attached so it can push: a session the task starts fresh each time gets a read-only copy and can't), which follows `studio/app/health/PLAYBOOK.md` (fix first with proof, one improvement per 3 days, never
design/sign-in/data/secrets without the owner) and writes `studio/app/health/log.md`. Before calling a serious change
done, run health.cjs locally (`http://localhost:8765/studio/app/`) as well.

**The app now** — a new visitor signs up (`#/welcome`, `auth.js`): with email (a 6-digit code), then a details step
(`#/welcome/details`: first and last name, age, country, gender), or with Google/Apple (the name comes from the account,
no details step). Then artist or art lover; an artist sees "Your studio is being built", an art lover the app. Each
account has a row in `public.profiles` (RLS: own row only; a trigger on `auth.users` creates it and fills the name from
Google/Apple). Google and Apple buttons show only when Supabase has them on: the "Supabase settings" workflow switches
them on when the GitHub secrets `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` and `APPLE_SERVICES_ID`/`APPLE_TEAM_ID`/
`APPLE_KEY_ID`/`APPLE_P8` exist (it re-applies monthly: Apple's secret lives six months). Shared links (show, artist,
work, place) open without an account; `?guest` and `?inspect` skip the gate for checks.
Home (2.11) is "Daylight, by hand", the owner's choice: a pastel sky that follows the hour, drawn over in a fine pencil
(no title, no "you", no legend). Near stars: what this phone opened last (`os-recent`), tied as the trail you took;
then your artists (`os-following`) and their shows; far out (pinch, or a double tap): artists and 3D rooms you haven't
met and the shows on now near you (`data/art`). Under it: Walk in now (a short film of the room turning, `data/spaces/<slug>/preview.mp4|webm|jpg`, made by
`space/preview.cjs` and by the Studio spaces workflow for a new or rebuilt room; Step inside opens the real room), your artists, their
shows, On now near you (a drawn map of the nearest places with a show today). Code: `home()`/`mountHome()` in app.js,
the engine `sky.js`, styles `.hs` in index.html. The design source and its variations: `studio/design/home-sky/`.
Speed on a phone (2.11, the owner found Home very slow): measure with a 4x CPU slowdown before calling it done. A live
WebGL room in a frame, a sky redrawn every frame at rest, and SVG filters (feTurbulence) on moving elements together
gave 2 fps; now 60 (sky.js draws only while something moves, ties on a canvas, washes as one masked image).
`check_home.cjs` opens Home as a phone in the publish workflow (stars, room, near you, no script error, the film
playing at ≥1000 px, no fade over another picture).
The room's film (2.11, the owner's recording: blurry, flickering, too fast): never record from the live viewer (it
adapts its resolution to the frame rate, and its canvas is held to a 430 px column). `preview.cjs` draws the room
once, wide, then `preview_film.py` turns that one picture (1080x1440, 30 fps, 30 s, ≤3.5°/s, from rest) and writes
preview.json; `check_app.py` fails a film under 1000 px, 36 dB, flicker over 6 or faster than 5°/s.
Touch: every control has at least a 44x44 touch area (invisible ::after in index.html; health.cjs taps each one as a
finger and fails a miss). A new small control goes in that list.
Handwriting rule (the owner's): the pencil hand (`.lh`, 'Waiting for the Sunrise') marks only what is live now: a
show on or opening, its last days, tonight's events, the studio's notes. Everything else stays in type.

**Artists, virtual exhibitions, the control room (2.11)** — An artist (role artist) has a studio at `#/studio`
(artist.js; with an account its data is in Supabase through studio-cloud.js: tables `artists` (status pending/approved/
hidden, only an admin changes it), `works`, `virtual_shows` (kind artist|curated, works as a snapshot), images in the
public bucket `works/<uid>/`). Bring work in (`#/studio/import`): a website or a shared Drive folder (server function
`import-media`, deployed by the "Supabase functions" workflow; reads Open Studio sites' content/works.json, WordPress,
Squarespace, Shopify, Wix), the Instagram export zip (read in the browser, vendor/jszip), the phone's photos.
Virtual exhibitions: rooms drawn in the browser around the works (space/synth.js: White Cube, Long Hall, The Vault;
paints); the demo shows are in data/virtual.json (films in data/spaces/<slug>/). The owner's control room `#/admin`
(admin.js; `public.admins`: eladamsalem1@ and ooopenstudio@): approve artists, people, curated exhibitions (published
ones show in the app like any show), Ask for a change (`change_requests` → the hourly "Owner requests" workflow →
an `owner-request` issue the nightly session takes up), health. Tested end to end with the app's mailbox (sign in by
the emailed code via the Gmail connector); clean the test data afterwards.

**Home is fixed (owner, 10.11)** — after the night of 10.11 (stars; Walk in now as a sideways row of shows right under them; Meet someone new; the rest as it was) Home's look is final: change nothing there the owner did not ask for in words.

**Owner's decisions (3.11)** — No "Curated" row on Home for now. Later, once there are real artists and shows: the
"Walk in now" place under the stars becomes a row of exhibitions (curated and artists' virtual ones) moving slowly
past, each one you can step into. Instagram's direct connection waits for a Meta developer app (the owner's); until
then the export zip, a website, Drive and the phone or computer.

**Owner's decisions (13.11)** — Every page AND every virtual exhibition is approved before it goes live: `virtual_shows.status`
draft -> pending -> published | changes (`note`, `sent_at`; trigger `virtual_shows_guard`: only an admin publishes; the artist
sends, takes back, takes down). The control room's queue has a card per exhibition waiting. Money comes from artists, art schools
and galleries, never from art lovers. Sign-up asks only a name (age, country, gender are optional, on the account page); after
"I make art" / "I love art" comes a guide of a few cards with real screens (`GUIDES` in auth.js, pictures in `icons/guide/`),
open again from the account page ("How it works"). Vision and plan: `studio/ESSENCE.md` (why, who pays, risks) and
`studio/VISION.md` (stages, tools); the new artist's journey screen by screen: `studio/design/night-2026-11-13/from-zero/`.
Database without the connector: the "Supabase migrations" workflow runs new files in `studio/supabase/migrations/` on push
(additive only) and writes the schema as it is to `studio/supabase/schema.live.json` and the result to `migrations.result.json`.

**Standing rule (owner, 15.11)** — When the usage limit ends and later resets with the computer on, resume the night work on every open task
from where it stopped, without waiting for "continue": read `studio/design/night-2026-11-13/PROGRESS.md`, keep the heartbeat.

**Museum and control room, how they connect (owner, 16.11)** — The control room is for the computer (the phone version is not a
priority now); from it the owner runs the app, and the agent tab (studio/agent) lives there (to be connected in the evening, at his
computer). The museum is edited ONLY on the Desk (studio/desk, on the computer): add and remove its exhibitions, edit the museum's own
exhibitions. Three kinds of exhibition, three connections: (1) museum exhibitions (made and edited on the Desk); (2) an artist's
exhibition (e.g. Elad Amsalem's): the artist edits or uploads it on their own page, never the Desk; (3) the museum may TAKE an
artist's exhibition (a copy that links back to its source), but the original stays the artist's. Not built yet; after the owner
picks an architectural direction (studio/design/museum-directions/) the Desk's rooms/slots (8 street rooms) change with it.

**Since 14.11** — The artist's Edit is the page as visitors see it (all works by year and About & CV are pages of their own
inside Edit); the studio's Exhibitions tab has two kinds, Virtual and Real; the Add tray chooses several works at once. Home has
"The Museum" (what the Desk published, read on every opening); the hall that may replace the street: `studio/design/museum-hall/`
(the Court behind `?hall`) and the owner's open museum, `studio/design/museum-open/`. The owner's sharpening (ESSENCE.md): real
exhibitions first, never an endless grid. State and what is open: `studio/design/night-2026-11-13/PROGRESS.md`.

**The museum (16.11, the owner's choice: "Under One Sky")** — ONE building (96 x 72 m, one roof with soft round openings, glass all round; the garden, sky and trees
are seen only through the glass, by the visitor's hour), the default for `#/museum` (`?street`, `?hall`, `?cluster` are older plans). It is generated from a DESCRIPTION (a base plus a
list of spaces: `house` for a Desk slot, `section` for a history wing), not from a fixed street: `SKY_PLAN`/`planOf` in `studio/app/space/synth.js`, the Desk may store its own in
`museum_plan` (key `main`), invalid parts fall back to the base; format in `studio/design/museum-sky/README.md`. Stage 1: the Desk fills/empties the eight houses and draws the base; stage 2 (not built):
add/remove a space on the Desk. The small plan in the viewer is tappable (opens large, with a list of every exhibition; a tap jumps to it: `spec.directory`). Paintings only on walls,
sculpture on plinths indoors (`props.js`). Home's tile film: `space/museum_film.cjs`. Test: `tests/museum_live.cjs`. Details: `studio/HANDOFF.md` 13d.

**Open** — Home: from the ten (`studio/design/home-ten/`) the owner liked the constellation (not its black) and the
artist's hand, and asked for Home as a sky of what they used last (near), with who and what they haven't met further
out (pinch to step back), a live tour you can step into on Home, then the map, shows on now, your artists; pastels.
Four working directions: `studio/design/home-sky/` (shared engine `sky.js`, page `home.js`), live at
eladamsalem.com/open-studio-lab/home/ (a copy on `main`, folder `open-studio-lab/home`), PDF there. The owner chose the
daylight sky with tracing paper's pencil, and no Wander (gestures live on Home): that is `day.html` (`day.js`, `day.css`),
with three variations (`day-graphite`, `day-watercolour`, `day-paper`), page `daylight.html`, PDF
`open-studio-daylight-by-hand.pdf`. Home is built (see The app now); next: carry its look across the app's energy (the owner likes the artist page, the map, exhibitions and tours as they are); the artists' platform; the owner signs up by hand to the 13
newsletters behind a CAPTCHA (list in `newsletters.json`, status `captcha`/`asks for a phone`); the Ritual ceiling
(task #34 in the old list).
