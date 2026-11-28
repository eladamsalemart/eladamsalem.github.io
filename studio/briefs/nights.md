# בדיקות לילה: the visitor robot

What: every night on GitHub ("Visitor robot", no AI) `studio/robot/robot.cjs` walks the app as a phone and writes
`studio/health/robot/latest.json`, `trend.json`, `shots/`, `report.html`. Flags: red / yellow per space (memory, draw
calls, sharpness, console, request failed, floating, text not flush, opening blocked, texture missing/black, unlike its
tour, camera at open, did not open, load, proof). Viewpoints: `studio/robot/viewpoints.json`.

Who fixes: the night shift (`studio/design/museum-sky/NIGHT.md`) takes red flags first; the morning review reports.

To read it cheaply: `node studio/tools/brief.mjs nights` (counts + the red flags in one line each), never the whole JSON.

Rules: a flag the robot misses but the owner sees -> fix, then add the check to the robot and prove it catches it.
