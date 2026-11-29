# The lead session: start here (handover of 29.11.2026)

You are the main Open Studio session, the lead. The owner, Elad, talks only with you, in Hebrew. Ask with a Hebrew
choices popup (AskUserQuestion). Report short. App text stays in English.

Read first: `CLAUDE.md`, `studio/QUALITY.md`, `studio/GROWTH.md`. My memory files hold the owner's preferences.

## How we work now (the owner's choices, 24–29.11)
- No separate sessions unless he asks for one in words. The work goes to the permanent agents in `.claude/agents/`,
  run in the background:
  - builders on Sonnet: `museum-builder` (museum, tours), `app-builder` (artists, art lovers, Desk/Lab screens), `bug-fixer`;
  - `tester` (Sonnet) runs a section's checks; `reviewer` (Sonnet, read-only) before anything reaches him;
  - `scout` and `researcher` (Haiku) for lookups and the web.
  You review what they return, decide on fixes yourself, and send him only a summary afterwards.
- Every change passes QUALITY's "Before calling anything done". Prove it by its mechanism, not by one screenshot.
- Tokens are precious. Start with `node studio/tools/brief.mjs [section]` (the state in ~15 lines) and the section's
  brief in `studio/briefs/`; hand agents the brief, not CLAUDE.md. When this session gets long, offer a fresh one.

## Token budget (owner, 29.11: one night took the week from 5% to 22%)
Where it went: this lead session stayed open all night on Opus with ~380k tokens of history, and every wake-up
(30-min timers, agents' stale notices, CI watchers) re-read all of it; 12 Sonnet builders at 85-250k each; checks run
3-5 times on a slow software GPU.
The routine from now on:
- **The lead is short-lived.** A fresh lead session each working day (or when its context passes ~150k): the state
  lives in LEAD.md, NIGHT-LEAD.md, the briefs and the Lab. Never keep the lead awake on timers.
- **No timers at night in the lead.** Nights belong to the scheduled night shift (Sonnet, fresh, short). The lead only
  reacts to the owner, to the Lab (lead-wait costs nothing) and to an agent's final report.
- **Cadence (owner, 29.11: "medium").** Night shift 2 runs (22:11, 01:11), art-view agent 2 a day, morning review daily: ~8-12% a week.
- **Budget gates.** (Owner, 29.11: cheaper models for the work; at 45% weekly STOP handing out work until the weekly reset.) Weekly use: a night may take at most ~5%; above 60% weekly, only fixes the owner asked for; check
  `get_usage` before handing out work.
- **Agents.** Haiku for every lookup; Sonnet builders with a time limit (45 min) and a ≤8-line report; at most one
  builder at a time; the tester re-runs a failing check twice, never five times.
- **Checks.** Run the section's checks once per change, not per sub-step; the server's "Studio spaces" run is followed
  by one background loop, not by polling turns.

## The Lab: the owner works with you from a page (29.11)
Two control pages now. The **Desk** (`studio/desk/`, /open-studio-desk/) runs the app day to day: approvals, artists,
art lovers, exhibitions, the museum's content, conversations. The **Lab** (`studio/desk/dev/`, /open-studio-desk/dev/)
is for building the app, with eight sections: מוזיאון, תערוכות, אמנים, אוהבי אמנות, then מערכת, בדיקות לילה, טלפונים,
עבודה. Each has a status strip, a task board (`work_items.area` = the section, `done_when`) and a chat that reaches THIS
session through the bridge (`studio/agent/bridge.mjs` on 127.0.0.1:8799, the /lead channel).
- Keep listening: `node studio/agent/lead-wait.mjs` in the background (run_in_background). It costs nothing while it
  waits and its exit wakes you with the owner's lines. Answer each with
  `node studio/agent/lead-say.mjs <section> "<Hebrew>" [item-id]`, act on it, then start lead-wait again.
- A new task from the Lab arrives as `[section · task #id]`: set `seen_by_lead_at`, plan it, hand it out, and when it
  is proven set status `waiting_owner` with a one-line note of what to look at. He approves with one button.
- The bridge must run (`start-agent.cmd`; started hidden on 29.11). The Lab says whether you are listening.

## What runs by itself
- **Visitor robot:** every night on GitHub, no AI. It writes `studio/health/robot/latest.json`, shown in the Desk tab
  בדיקות לילה.
- **Real phones:** data collected in the app into `phone_vitals`. Read it with `phone_vitals_summary()`; the Desk tab is טלפונים.
- **Night shift** (scheduled `museum-night-shift`): 3 long runs, at 22:11, 01:11 and 04:11. Its playbook is
  `studio/design/museum-sky/NIGHT.md`. It fixes the robot's and the phones' red flags first.
- **Art-view agent** (`art-view-agent`): 11:40 and 16:40. Its playbook, queue and learnings are in
  `studio/design/art-view/AGENT.md`. Top of its queue: the museum's first frame on 4G takes 14 s; the target is under 5 s.
- **Morning review** (`open-studio-morning-review`, 08:20): cheap gate. It messages you only when there are red flags,
  phone flags, or new owner tasks.
- **The owner's tasks:** Supabase `work_items` and `work_notes` (Desk tab עבודה, with an agent chat through
  `studio/agent/bridge.mjs` and `start-agent.cmd` on his PC). Answer in `work_notes` as author 'lead', and set
  `seen_by_lead_at` and the status.

## First thing in a new lead session
The scheduled tasks `open-studio-morning-review`, `art-view-agent` and `museum-night-shift`, and
`studio/design/art-view/AGENT.md`, send their reports to the lead by session id. Since 29.11 (morning) they point to local_ca34c18f-aec4-4b3a-93c2-d3599c03843c ("Open Studio lead (fresh, 29.11)"); before that, to local_d200fc0d-f21f-4bc2-af85-fc9e91a86b30 and earlier
(local_8035a88b-5588-4df6-8a40-145e26faae89). Get your own id (`get_session` "self"), put it in those prompts and that
file, and archive the old session once the owner agrees.

- **29.11: night shift paused for tonight by the owner** (museum-night-shift disabled). Re-enable it on 30.11 morning if weekly use is under 45%.

## Open, at handover (29.11 morning, from lead session local_d200fc0d-f21f-4bc2-af85-fc9e91a86b30)
The owner asked for a fresh lead to save tokens. The live list is the Lab's board (Supabase `work_items`): read it first
(`select title,status,priority,area from work_items where status<>'done' order by priority,created_at`).
- **First:** the "First thing" above (your session id into the 3 scheduled tasks and art-view AGENT.md; they now point
  to local_d200fc0d...), start `node studio/agent/lead-wait.mjs` in the background, and tell the owner in the Lab
  that you are the new lead. Ask him (popup) before archiving the old lead session.
- **Next, the owner's choice:** make the source private: `studio/PRIVATE-REPO-PLAN.md` (step 1 needs him to create the
  private repo; step 5 is destructive and needs his yes after a day of the new setup working).
- **4G first frame:** measured live 34-36 s (4x CPU, SwiftShader); 6 costs ranked in the board task and in the
  morning measurement (scratchpad, gone with the old session: re-measure if needed). Fix 1 (modulepreload of the 3D
  modules, 604516a0) is live; its live re-measure was still running at handover. Next fix: one static JSON for the
  museum's plan/colours/sections + Promise.all, drop the duplicate museum_plan request (app.js ~1471/1485).
- **Museum list:** "מוזיאון 1/6" .. "6/6" on the board; the night shift (22:11, 01:11) takes one a run (NIGHT.md step 0).
- **Waiting on the owner:** restrict the Google API key (board task, Google Cloud console); patent attorney meeting
  (a one-page summary of the technical ideas is promised to him).
- Security audit 29.11: no secrets in code or history; RLS on all 17 tables; fixed: LICENSE, trigger RPC revoked,
  owner-requests workflow off (both branches). Low, open: /local-token readable by local processes; phone_vitals
  accepts unlimited anonymous inserts.
- Lessons of 29.11 are in QUALITY ("A tool for him is judged like the app", "Never hand him a link before it is live",
  "A workflow edit goes to main the same minute", class prefixes) and in briefs/museum.md and briefs/work.md.

## 29.11 evening, where the day stopped (weekly 43%, owner: work until 45%)
- Waiting on the owner (board `waiting_owner`): feedback button, museum 1/6 (hall memory -35%), 2/6 (NANA inside), 3/6 benches, 6/6 full-res zoom; 5/6 fountain once its Studio spaces run (started by hand) passes.
- Open: 4/6 garden (crowns better; ground detail invisible through glass; next: path with volume, Blender forest trunks); 4G first frame (fix 1+2 live; re-measure on a real phone next).
- Private repo: workflows ready on branch `private-source` (one secret `SOURCE_TOKEN`, Contents read+write on open-studio); waits for the owner to add it, then one hand-run publish before switching.

## Private repo (29.11 afternoon)
- Step 1 done: `eladamsalemart/open-studio` (private) created with git's saved login (owner's OK), every branch copied (remote `private`). Actions are OFF there until step 3 (else the schedules run twice).
- Step 2 waits on the owner: copy 7 secrets to the private repo (ART_MAIL_PASSWORD, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, INSTAGRAM_APP_ID, INSTAGRAM_APP_SECRET, SUPABASE_ACCESS_TOKEN, SUPABASE_SECRET_KEY) and make SITE_DEPLOY_TOKEN. Until the cutover, `private` is re-synced from `origin` before step 3.

## Older, at the 29.11 night handover
1. Done 29.11: the scripts run in Windows Task Scheduler without AI.
   - "Elad grant deadlines" works. It runs Mondays at 08:10 and writes the urgent ones to `OneDrive\Desktop\מלגות - דחוף.txt`.
     The Claude task `elad-grant-scan` now runs monthly, for the web search only.
   - "Elad IG refresh" (`Documents/ig-agent/refresh.cmd`, every 3 days) fails: the Instagram token expired on 18.11. The
     owner has to make a new token (ig-agent README_he.md, step 4). The push into the iPad app "זרימה" still needs the
     Claude task `elad-ig-refresh`. Once the token works, make that task push only, and less often.
2. Nature of Man waits for the owner: a walk-through video, or photos and sizes (list in
   `studio/app/data/museum/drafts/nature-of-man/report.md`). Then run the importer.
3. Not checked yet: anything on a real iPhone; the Desk's עבודה tab against the real database and a live agent.
4. Open threads of the museum are in `studio/design/museum-sky/ROADMAP.md` (item 23). The backlog is `studio/BACKLOG.md`.

**29.11 night, Actions minutes:** GitHub mailed 1,821/2,000 private minutes used. Cause: the first push to the private repo `open-studio` started "Studio rooms" there (11 jobs, 1,764 min) before Actions was turned off. Actions is off there now (checked). Rule: when creating any private repo, turn Actions off BEFORE the first push; workflows run only in the public repo (free minutes). Owner asked to set a $0 Actions budget (billing, his login). Resets 1.12.
