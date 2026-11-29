# Workflows after the source moved to the private repo (`eladamsalemart/open-studio`)

Workflows and secrets stay in the PUBLIC repo (must be on `main` for schedules, and on `studio`). Each job checks the
source out of the private repo (`repository: eladamsalemart/open-studio`, `ref: studio`).
Tokens: `SOURCE_TOKEN` = read-only on the private repo. `SOURCE_PUSH_TOKEN` = NEW name, needs contents:write on the
private repo, only for jobs that commit results back to `studio` (a read-only token cannot). The owner must add it,
or those jobs fail at checkout. Public pushes (`open-studio-app`) still use the public GITHUB_TOKEN.

| Workflow | Source was | Writes | Token | Trigger change |
|---|---|---|---|---|
| Open Studio app | main + worktree of studio | `open-studio/`, `open-studio-desk/` to public main | READ (private into `_src`, linked at /tmp/studio) | push removed; + `repository_dispatch` source-push (gated on studio/app, studio/desk paths) + schedule every 6 h |
| Studio spaces | studio, full history; merges main's content | spaces to private studio | PUSH | studio push paths removed (main content paths kept); + `repository_dispatch` (gated on pipeline/inspect/space.js/studio.json/virtual.json/overrides) + daily schedule. Main's content is fetched from the public repo (`site/main`) |
| Studio rooms | studio (sparse, then full) | renders to private studio | PUSH (collect), render uses same checkout | push removed; + `repository_dispatch` (gated on `space/rooms/`) |
| Virtual show films | studio | films to private studio | PUSH | push removed; + `repository_dispatch` (gated on `space/preview.cjs`); schedule kept |
| Visitor robot | studio | robot files to private studio | PUSH | push removed; + `repository_dispatch` (gated on `studio/robot/`); schedule kept |
| Supabase migrations | studio | results to private studio | PUSH | push removed; + `repository_dispatch` (gated on migrations / migrate.py) |
| Supabase functions | studio | none (deploys) | READ | push removed; + `repository_dispatch` (gated on `supabase/functions/`) |
| Art map: exhibitions / places | studio | data to private studio | PUSH | none (schedule + dispatch) |
| Art map: newsletters | studio | json to private studio | PUSH | none (dispatch) |
| Artist tours | studio | tours to private studio | PUSH | none (schedule + dispatch) |
| Supabase settings | studio | auth.live.json to private studio | PUSH | none (schedule + dispatch) |
| Textures | studio sparse (bucket); main media + studio worktree (site) | caches only | READ (site: private into `_src`) | none |
| App health | studio | public issue only | READ; `GH_REPO` set so `gh` targets the public repo | none |
| Owner requests | none | issues | none | none (already off) |

`repository_dispatch` payload convention (for the later sender): `event_type: source-push`,
`client_payload: {paths: "<changed files, one per line>"}`. A dispatch without a matching path skips the job.
Scheduled and dispatch triggers are read from `main`: every file here must reach `main` too. The "Open Studio app" and
"Studio spaces" schedules are the only publish fallbacks.
Not changed: a `workflow_run` chain still works (it lives in the public repo).
