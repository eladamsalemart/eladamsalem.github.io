# Workflows after the source moved to the private repo (`eladamsalemart/open-studio`)

Workflows and secrets stay in the PUBLIC repo (must be on `main` for schedules, and on `studio`). Each job checks the
source out of the private repo (`repository: eladamsalemart/open-studio`, `ref: studio`).
Tokens: `SOURCE_TOKEN` = read-only on the private repo. `SOURCE_TOKEN` = NEW name, needs contents:write on the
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

## The sender: `source-watch.yml` (public repo, every 10 minutes)
Actions stays OFF in the private repo, so nothing there can tell the public repo that `studio` changed; a poller
here does. It reads the private `studio` HEAD (`git ls-remote`, `SOURCE_TOKEN`), compares it with `.source-sha` on
the branch `source-state` of the public repo (a one-file orphan branch, written with `GITHUB_TOKEN`; chosen because
it lives with the workflows, needs no extra secret or API, survives runs and is visible/editable by hand). If it
differs, it shallow-fetches the range, takes `git diff --name-only old new` and sends `repository_dispatch`
`source-push` with `{paths, sha}`. `paths` = files one per line; `"*"` when the old sha is unknown or unreachable or the
list is over 40 kB (GitHub's payload limit is 65 kB). Every consumer runs on `"*"`, and checks out `sha` (the exact
commit) when present, else `studio`. The sha is saved only after GitHub accepted the dispatch, so a failure resends.
A dispatch made with `GITHUB_TOKEN` does start workflows. Group `source-watch`: runs never overlap. Hand run:
"Source watch" with `force` sends `"*"` (everything rebuilds, Studio spaces included: up to 2 h).
Workflows that commit to the source (Studio spaces/rooms, films, robot, migrations, settings, art-map jobs, artist
tours, "Open Studio app" only to public main) check out the private repo with `SOURCE_TOKEN` and keep its credentials,
so their `git push origin HEAD:studio` already goes to the private repo (checked, none pushes to the public studio).
Their commits are seen by the watcher too (a few minutes later) and may start the gated jobs once, e.g. new art data
under `studio/app/` republishes the app; none of those jobs' own outputs match their own gate, so no loop (watch the
first day: Studio spaces is gated on `.overrides.json`).

## Cutover (for the lead)
1. Merge `private-source` to `main` AND `studio` of the public repo (schedules/dispatch read from `main`). The public
   `studio` branch's own source copy is then stale: stop editing it.
2. Seed the sha so the first run does not rebuild everything: on the public repo create branch `source-state` holding
   `.source-sha` = the private `studio` sha already published (`git ls-remote` of the private repo). Without it the
   first watcher run sends `"*"`.
3. Enable the "Source watch" schedule by merging it to `main`; run it once by hand; expect "nothing new".
4. Local checkout: `git remote rename origin site && git remote add origin https://github.com/eladamsalemart/open-studio.git`,
   `git fetch origin && git branch -u origin/studio studio`. From then on `git push` of studio goes to the private repo;
   the public repo is only built output plus workflows. Content edited on public `main` (site editor) still reaches studio
   through "Studio spaces" (`site/main` merge).
5. Nightly cloud session (scheduled task, repository attached): re-attach it to `eladamsalemart/open-studio`
   (needs the Claude GitHub app installed on that private repo); until then it cannot push the source. Its work
   no longer starts workflows by itself: the watcher does, within 10 minutes.
6. Never enable Actions in the private repo (paid minutes); there are no workflow files on its `studio` that need them
   (a stray one is simply inert while Actions is off).
Rollback: disable "Source watch" (Actions > disable workflow, or delete the file on `main`); on the public repo `studio`
branch (still holding the source until the owner cleans it) workflows with a push trigger from before this change are in
git history (`git log -- .github/workflows`): revert the merge of `private-source` on `main` and `studio`; locally
`git remote rename origin open-studio && git remote rename site origin`. Source pushed to the private repo meanwhile is
copied back with `git push site origin/studio:studio` (fast-forward) before rolling back.
