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
`studio/design/art-view/AGENT.md`, send their reports to the lead by session id. Since 29.11 they point to local_d200fc0d-f21f-4bc2-af85-fc9e91a86b30 ("Open Studio lead session"); before that, to the old one
(local_8035a88b-5588-4df6-8a40-145e26faae89). Get your own id (`get_session` "self"), put it in those prompts and that
file, and archive the old session once the owner agrees.

## Open, at handover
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
