# עבודה: tasks and how work flows

The owner's tasks: Supabase `work_items` (title, details, done_when, priority 1-3, status new | planned | in_progress |
waiting_owner | done, area = the section) and `work_notes` (owner / lead thread). He adds them in the Lab
(`studio/desk/dev/`, served next to the Desk); every new task and note also reaches the lead through the bridge.

The lead channel: the owner's lines land in `studio/agent/lead/log.jsonl` (via `studio/agent/bridge.mjs`, 127.0.0.1:8799).
The lead session keeps `node studio/agent/lead-wait.mjs` running in the background (no tokens while it waits; its exit
wakes the lead), answers with `node studio/agent/lead-say.mjs <section> "<Hebrew>" [item-id]`, then starts the wait again.

Flow of a task: lead sets `seen_by_lead_at` and status `planned` -> hands it to the section's builder with the brief
and the done_when line -> `tester` runs the section's checks -> `reviewer` -> status `waiting_owner` with a one-line
note of what to look at -> the owner presses "מאשר" (done) or writes a change.

Also: `studio/health/work.json` (what each session/agent is doing, Hebrew, one row each). Backlog: `studio/BACKLOG.md`.
- Every piece of work the lead or an agent does gets a work_items row (area = section, status, done_when) as it starts and as it ends: the owner reads the Lab's board, not the chat (29.11: a whole night was missing from it).
- Owner lines tagged with an item (#<id>) are answered INSIDE that task: insert a work_notes row (item_id, author 'lead', Hebrew body) via the Supabase connector, plus a short lead-say pointer only if needed. Each task holds its own conversation (owner, 29.11).
