# מערכת: health, workflows, publishing, libraries

What: the app is published from branch `studio` ("Open Studio app" workflow copies named files to `open-studio/` and
the Desk + Lab to `open-studio-desk/` on `main`). "App health" runs after every publish and every 3 days; its report
is one standing issue (label `health-report`, edited in place). Scheduled/manual workflows are read from `main`: a
change to one goes to both branches.

Files: `.github/workflows/*.yml`, `studio/app/health/` (health.cjs, deps.py, PLAYBOOK.md, log.md), `check_app.py`,
`check_published.py`, `sw.js` (cache name per version), `studio/supabase/` (auth.json via "Supabase settings",
migrations via "Supabase migrations", additive only).

Checks: GitHub runs with `per_page` 1-3 and the workflow named (`gh run list -w "<name>" -L 2`); logs through grep/tail.

Rules: never ask for or print a key; secrets live in GitHub secrets. Don't comment on / close / reopen issues or PRs when
a silent edit will do (each one mails the owner). Mail only to the app's mailbox.
