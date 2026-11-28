# טלפונים: real visitors' phones

What: at the end of each visit to a 3D space the app (`studio/app/app.js` `osVitals`) sends one row to
`public.phone_vitals` (every owner visit, a quarter of the others, no personal data): first frame, frame median / p95 /
worst, heap, texture MB, crashes, lost GL context, device and model. `public.phone_vitals_summary()` gives per space and
device the medians and a red light (first frame > 6 s on iPhone/iPad, > 10 s elsewhere; median frame > 50 ms; any crash).

Read it: Supabase connector `execute_sql` -> `select * from phone_vitals_summary()` (small), never the raw table whole.
Test: `studio/app/tests/phone_vitals.cjs`. The Lab's טלפונים section draws the same numbers (`studio/desk/phones.js`).

Not yet checked: anything on a real iPhone by the owner's hand. A phone's red light outranks a passing local check.
