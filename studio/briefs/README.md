# Section briefs: read one, not the whole repo

One short brief per section of the Lab (the development platform, `studio/desk/dev/`). An agent or the lead working on
a task in a section reads **that section's brief first**, and opens other files only by range or grep. The brief says
which files matter, which checks prove a change, and which rules bind. That is the main token saving: nobody re-reads
CLAUDE.md, GROWTH.md and QUALITY.md whole for a small task.

| Section (area)       | Brief          | Builder agent     |
|----------------------|----------------|-------------------|
| מוזיאון (museum)      | museum.md      | museum-builder    |
| תערוכות (shows)       | shows.md       | museum-builder    |
| אמנים (artists)       | artists.md     | app-builder       |
| אוהבי אמנות (lovers)  | lovers.md      | app-builder       |
| מערכת (system)        | system.md      | bug-fixer         |
| בדיקות לילה (nights)  | nights.md      | bug-fixer         |
| טלפונים (phones)      | phones.md      | bug-fixer         |
| עבודה (work)          | work.md        | (the lead)        |

The agents (`.claude/agents/`): `scout` (Haiku) answers "where / what is the state" in 10 lines; `tester` (Sonnet)
runs a section's checks and reports pass/fail; `reviewer` (Sonnet, read-only) before anything reaches the owner;
`researcher` (Haiku) for the web. Builders: `museum-builder`, `app-builder`, `bug-fixer` (Sonnet).
`node studio/tools/brief.mjs [section]` prints the state of the app in about 15 lines: run it before reading anything.

Keep each brief under ~25 lines. When a task teaches something about a section, add one line to its brief.
