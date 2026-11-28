# אמנים: the artist's studio and page

What: an artist (role artist) gets a studio at `#/studio`: Edit is the page as visitors see it (works by year, About &
CV), exhibitions (Virtual and Real), Bring work in (`#/studio/import`: website, shared Drive folder, Instagram export
zip, phone photos), sending a page or show for approval. The new artist's journey: `studio/design/night-2026-11-13/from-zero/`.

Files: `studio/app/artist.js` (studio UI), `studio-cloud.js` (Supabase: `artists`, `works`, `virtual_shows`, bucket
`works/<uid>/`), `studio-page.js` (public page), `auth.js` (`GUIDES` cards), server function `import-media`
("Supabase functions" workflow), `studio/desk/desk.js` (approvals on the Desk), migrations `studio/supabase/migrations/`.

Checks: `studio/app/tests/artist_journey.cjs`; `studio/app/health/health.cjs` locally (`http://localhost:8765/studio/app/`);
`check_app.py`; a 390x844 phone look at each changed screen. Touch targets >= 44x44 (add new small controls to the list).

Rules: money comes from artists, schools and galleries, never from art lovers; every page and show is approved before it
goes live; database changes are additive migrations only; never delete a work or account, hide it.
