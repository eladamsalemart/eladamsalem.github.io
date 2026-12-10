# Open calls and residencies, for artists only: directions (concept director, 10.12.2026)

The owner's brief (10.12): an artists-only part of the app with opportunities. Open calls in Israel first (solo and group
shows, projects, curatorial calls) and residencies worldwide (Res Artis). On the map beside the shows, galleries and
museums, by dates, current by itself "like exhibitions in a gallery". The artist's guide says it is theirs. Art lovers never
see it. Sources and data shape: `RESEARCH.md` (same folder). Sketches: `sketches/*.png` (390x844 at 3x; HTML beside them;
rebuild with `python -I studio/design/open-calls/sketches/build.py`). Every call in the sketches is real, read on 10.12
from Erev Rav's calls feed and Res Artis /open-calls/; the counts (9, 64) and the walking distance are placeholders.

## 1. What the artist must feel and understand (3 lines)

- **Feel:** someone is watching the doors for me. The calls I would have missed in a WhatsApp group are here, calm, sorted by
  the day they close, and this part of the app is mine, not a show for the public.
- **Understand:** a call lives where the art world lives: Binyamin Gallery's call sits on Binyamin Gallery, beside what it
  shows now; a residency abroad sits on its town; a call with no place is still listed, never lost.
- **Trust:** it is current (read today, closed ones leave), it is short (title, who, when, link out), and it will remind
  me before it closes.

## 2. How the best do it (opened 10.12.2026; nothing below is from memory)

| Who | What exactly they do | What we take / avoid |
|---|---|---|
| **ArtConnect** artconnect.com/opportunities | Cards: title, organiser with picture, type tag (Residency, Open Call, Award / Prize, Grant / Stipend), city + country, "Fees: Yes / FREE", deadline as a date (Feb. 26, 2027) or a countdown ("in about 6 hours", "in 1 day"). Quick chips "Free to apply", "No fees", "Rolling deadline". Sort "Deadline soonest". Save on every card. "Sponsored" cards. 344 open. No map, no visible alerts. | Take: deadline-first sort, the fee line, Save on the row. Avoid: sponsored cards (money never from placing calls in front of artists), a grid of logos. |
| **Res Artis** resartis.org/open-calls, /listings | Open calls: title, "Deadline: 10 Dec 2026", "Country: Greece"; online residencies under Country "Global"; list runs by deadline. Listings (the residency directory) has a **Map View and a Cards View**: "Map visually displays one page of search results at a time". | Take: the owner's chosen worldwide source; country-level is often all we know, so the world map must accept a country pin; "Global" = our "Online". |
| **CuratorSpace** curatorspace.com/opportunities | "Deadline: 10/12/2026" (date only, no countdown), City / Region / Country / Venue lines, "Paid opportunity" label, Order by Deadline or Latest. Favourites after login, and **reminders as the deadline approaches or details change**. | Take: reminders tied to saving, and "details changed" as a reminder reason. |
| **PhMuseum, Photo Awards Guide app** phmuseum.com/awards-app | Listings "updated as new ones open and closed ones fall away"; each shows deadline, entry fee, organiser; a reminder "about a week before, early enough to prepare a submission rather than the night before". | Take: the 7-day reminder and its reason, in nearly those words. |
| **Callisto, Art Career Studio** (App Store page via mwm.ai) | 12,000+ calls, filters by region, medium, career stage, eligibility, fee; reminders before calls close; a tracker with "applied, pending, accepted"; a paid "Fit Score". No map. | Take (later): a light Preparing / Sent state on saved calls. Avoid: scoring artists. |
| **e-flux announcements** e-flux.com/announcements | Image cards with organiser and title, sections by tab; no open-call filter, no deadlines, no map. | Proof the field has no calm, dated, mapped view; also why e-flux is a late source. |
| **TransArtists** transartists.org | 403 to a script (also to this fetch). | Link out only. |

What nobody does (checked above): put an open call **on the same map as the place's current show**, or show calls and
residencies **in time and space at once**. Res Artis has a map of residencies but not of calls; ArtConnect and CuratorSpace
have deadlines but no map. That gap is ours, and it is exactly the owner's sentence.

Beyond the obvious, what would make it unforgettable:
- **The call hangs on the gallery.** Tap Binyamin Gallery on the map and you see its show now AND "this gallery is looking
  for its next exhibitions, closes 19 Dec". The artist walks past a gallery and the app knows the door is open.
- **Edge markers.** Calls outside the frame are counted at the edges ("Jerusalem 3", "Hazorea 1"), so the artist never thinks
  there is nothing; the map leads them.
- **One gesture from Tel Aviv to Europe.** Pinch out (or "Abroad") and the same paper atlas becomes Europe with residencies
  as black diamonds; your blue dot stays at Tel Aviv, so distance is felt.
- **Add to calendar** on save: an .ics opens in the iPhone's own Calendar with the deadline and a 7-day alert, the reminder
  that works with no push permission and no new infrastructure.

## 3. Three directions

### A. "On the map, for artists" (a layer of the art map)

**Idea:** open calls are a kind on the art map that only artists have; each call hangs as a black tag on its organiser's
building, residencies abroad sit on the same map pulled back to the world, and the map's sheet becomes a deadline list.

**Screens** (`sketches/a1-map-layer.png`, `a2-abroad.png`, `a3-call.png`)
1. Map, artist account: the kinds row gains a first chip, black, **Open calls 9** (a tag glyph, not a diamond: a call is not
   a place). Turning it on fades the other kinds to 40% and shows black tags on the pins of organisers with a call
   ("19 DEC · BINYAMIN"). Calls outside the frame show as edge markers. The sheet: kicker *For artists · only you see this*,
   title **Open calls**, the line *9 open in Israel · 64 residencies abroad · read today*, then **Closing first** rows: the
   app's own date block (am-date, black when ≤7 days), title, kind and place, a bookmark.
2. Abroad (top button, or pinch out past Israel): Europe and the Mediterranean on the same paper palette, residencies as
   black diamonds labelled by town or country with counts; the blue dot at Tel Aviv; *← Americas 3 · Asia 1* at the edge.
   Sheet: **Abroad**, *Residencies · from Res Artis*, segments *Closing first / By country / Online*.
3. A call (tap a tag or a row): kind, title in Fraunces, organiser (a link to its place card, where its current show is),
   a **span bar** from opened to closes with a dot for today, *Closes Sat 19 Dec · 9 days*, What (one line in our own
   words), Fee, Found on (the source and the organiser's page), **Read the call ↗** and **Save**; under them: *Saved calls
   get a reminder a week before and the day before. Add to your calendar too.*
4. A call with no place (*The Price of Normality*, *Art in the periphery, 2027*): never a fake pin. It lists in the sheet with
   "no place named yet" or "anywhere"; if a city is named, an edge marker counts it at the city.
5. Saved calls also show in the artist's studio as a short "Your calls" row (not on Home: Home is fixed).

**Visual language:** our real material only: the atlas map (OpenFreeMap tiles in Studio Paper), the app's sheet, its date
blocks and mono labels. One new mark: the black tag (ink #1B1A17 on paper), the owner's "elegant black". The pencil hand
(`.lh`, #4C5290) only on "closes tomorrow", "3 days left", "closes tonight" (≤7 days: live now, by the Handwriting rule);
every other date in type.
**Motion:** chip on: other pins fade 200 ms, tags drop in from 6 px above with a short spring (stagger 30 ms, max 12);
Abroad: a flyTo with the map's own easing (zoom 13 → 3.6, 1.2 s), the sheet title cross-fades; reduced motion: no fly, a cut.
**Copy:** "Open calls", "Closing first", "Abroad", "Read the call", "Save", "no place named yet", "read today".
**Risk:** the 3D map at Tel Aviv shows few calls at once (most are elsewhere) so the edge markers must carry it; the map is
heavy on older phones, and the list is where most reading happens; the world view needs geocoding of every residency
(cache once; country centroid when only the country is known, marked "approximate").

### B. "The noticeboard" (a page of its own in the studio)

**Idea:** a quiet, printed-listings page inside the artist's studio, **Calls**, beside Works and Exhibitions: a ledger by
week, with Saved on top and a Map button on each row.

**Screens** (`sketches/b-noticeboard.png`)
1. #/studio, tab **Calls**: *Open calls in Israel and residencies abroad. Only artists see this page.* Segments
   *In Israel · 9 / Abroad · 64*.
2. **Saved** card on top, each with a state the artist sets: *Preparing*, *Sent*.
3. The ledger: *This week*, *Next week*, *By the end of the year*, *January*: date block, title, kind · organiser · city;
   **Map** opens the art map at the organiser.
4. Abroad: the same ledger grouped by country, then by deadline.

**Visual language:** catalogue rules, mono section heads, the date blocks; no map imagery on the page itself.
**Motion:** almost none; a saved row slides into Saved (180 ms).
**Copy:** "Calls", "Saved", "Preparing", "Sent", "This week", "Map".
**Risk:** it misses the owner's sentence (on the map, alongside the shows): the map becomes a link, not the place, and the
"door open at the gallery you pass" moment is lost. It is the fastest to build and the easiest to scan.

### C. "The year ahead" (time first, over the map)

**Idea:** the map with a month ribbon under it: every deadline is a tick, saved ones are thick, a residency's stay is a
hatched bar; drag the needle to a day and the map lights only the calls still open then.

**Screens** (`sketches/c-year-ahead.png`)
1. Map with *Israel / World*; under it the ribbon Dec to May, today at the left edge; ticks for deadlines.
2. Drag the needle to *Sun 10 Jan*: Artport lights on the map, closed calls turn to dashed ghosts; the sheet lists that
   day and the week after.
3. Saved calls make your own row of thick ticks; a residency abroad adds its stay (*19 Apr – 1 May*) so the artist sees
   which months they would be away.

**Visual language:** the atlas map plus a ruled ribbon on paper; the needle in the pencil's ink colour, labelled in mono.
**Motion:** the needle snaps to days with light haptics where available; pins fade in and out with the date (150 ms).
**Copy:** "Your year of calls", "Ticks: deadlines · thick: saved · hatched: a stay abroad".
**Risk:** three layers on a phone (map, ribbon, list) and a gesture to learn; a legend is a sign the idea is not
self-evident; most artists ask "what closes soon", which A answers in one look.

## 4. Recommendation: A, "On the map, for artists"

It is the owner's sentence built literally and in its world: calls are where the art world already is in the app, on the
same pins as the shows, by date, updated by the same daily run. It keeps one map instead of a second place to look, it makes
the strongest moment possible (the gallery you pass is looking for artists), and its list (the sheet sorted by deadline)
gives B's quick reading without a new page. From C take only the date filter later, if artists ask (a "This week / This
month / Later" segment in the sheet); from B take Saved + Preparing/Sent as a small "Your calls" row in the studio.

What A needs to be true when built (for the product designer and builder):
- **Artists only**, everywhere: the chip, tags, Abroad, call cards and the Search results check `role === 'artist'`; a lover
  sees the map exactly as today. A call link (`#/map/call/<id>`) opened by a lover or a guest shows one line:
  "Open calls are for artists on Open Studio" and the organiser's place card. (The data file is public: these are public
  calls, nothing secret, but the UI never shows them to a lover.)
- **One model:** `data/art/calls.json` (shape in RESEARCH.md), joined to `places.json` by `placeId` the way `joinShows`
  joins exhibitions; the place card shows its call under its show. Search, the studio row and the map read the same file.
- **Current by itself:** the daily "Art map: exhibitions" run (or a sibling) reads Erev Rav, igud-omanim, Res Artis
  /open-calls/, ArtConnect; a call shows while `opens <= today <= deadline`, leaves the day after; `calls.health.json`
  per source, shown in the Lab. Deadline unknown: "check the call", never a guessed date.
- **Reminders:** Save keeps the call (Supabase table `saved_calls`, own rows only) and offers **Add to calendar** (.ics:
  the deadline, alerts at 7 days and 1 day); an email from the app's mailbox 7 days before is a second step.
- **Hebrew titles stay Hebrew** (`dir="auto"`, as the map's show titles do); our own one-line "What" is English.

## 5. The onboarding card (English)

The artist no longer sees `GUIDES` after "I make art": since 30.11 they see the promise screen (`promise()`, `PROMISE` in
auth.js), and the old artist cards live in `GUIDE_STEPS` for the in-app tour. So, two places (the lead chooses; both are short):

1. **The card** (`sketches/guide-card.png`), in `GUIDE_STEPS` and shown the first time an artist opens the map:
   - Title: **Calls, only for artists**
   - Text: **Open calls for group and solo shows in Israel, and residencies around the world. They sit on the map beside the
     galleries, by their deadlines, and change every day. Art lovers never see them.**
   - Button: Next (or "Show me" when it is the last card: it turns the Open calls chip on).
2. **One line on the promise screen**, under the five steps, in muted type: **Also yours: open calls and residencies, on the map.**

## 6. Assets, at the quality an iPhone needs

- **No films, no renders, nothing illustrated.** Everything is the live map (vector tiles, sharp at any scale), type and
  one SVG tag glyph (24x24 viewBox, drawn, not an icon font).
- **The guide card's picture** `icons/guide/a6.jpg`: a real screenshot of the BUILT layer (not this sketch), Tel Aviv at
  zoom ~14.5 with real tags, taken as an iPhone at 3x: 1170 x 1650 px (the card's 480:677 ratio), JPEG quality 82,
  under 250 KB, real tiles (a stubbed-tile shot is not allowed: CLAUDE.md rule 5). Same for the light theme only, unless the
  dark theme is on for the welcome.
- **The world view** uses the same OpenFreeMap tiles at zoom 3-4 in the Studio Paper style; the sketch's outline
  (Natural Earth 110m, public domain) is for the sketch only.
- Current material is good enough: the atlas map is sharp on a phone (`onboarding/boards/assets/map_wide.png`, 1170 px, is
  the reference); nothing needs remaking. The one thing to make: the a6.jpg screenshot, after the build.

## 7. Open points for the owner

- Paid calls (entry fee): show them with "Fee: yes" (ArtConnect does), or hide them? Default: show, marked.
- Residencies outside Europe sit at the edge counts ("Americas 3"); a tap flies there. Enough for now?
- Calls from a museum on Open Studio's own museum (the Desk): not in this brief.

Sources: artconnect.com/opportunities, resartis.org/open-calls/, resartis.org/listings/, curatorspace.com/opportunities,
phmuseum.com/awards-app, mwm.ai/apps/callisto-career-studio/6767651865, e-flux.com/announcements/,
erev-rav.com (calls feed), transartists.org (403). All opened 10.12.2026.
