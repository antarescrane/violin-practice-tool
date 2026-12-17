# Violin Practice Tool (static backup)

A standalone static version of the violin practice tool, built from the
scale book — 590 repertoire exercises: 212 scale-book exercises (scales,
arpeggios, string crossings, mixed passages) drawn from Bach, Paganini,
Boulanger, Rachmaninoff, Tchaikovsky, Glazunov, and Ysaÿe, plus 378 etude
exercises from Kerson Leong's Art of Etude series (Kreutzer, Fiorillo,
Rode).

This is the owned backup copy. The version used day to day is hosted on Muse
(slug `violin-practice-tool`) and saves practice data server-side. This static
copy works with no server — host it on GitHub Pages or open it from any
static host — but practice data is stored in the browser only
(`localStorage`), so it doesn't sync across devices or browsers.

## Use it

Open `index.html` on GitHub Pages (or serve the folder: `python3 -m http.server`
and open `http://localhost:8000`). It won't fully load from a plain `file://`
URL in some browsers, because it fetches `exercises.json`.

- **Library** — the 212 scale-book exercises as cards with the sheet music, filterable by
  piece and section, plus text search. Click a card to view the music large.
  Exercises with intonation pins show a pin-count badge, and the "Has pins"
  filter shows only those.
- **Etudes** — all 29 etudes from the Art of Etude series, in their own area.
  Browse by etude (grouped by composer: Kreutzer, Fiorillo, Rode), with each
  etude's episode link, its full-score reference pages, and its exercises
  numbered within the etude; or browse by technique across etudes (scale,
  arpeggio, double stop, string crossing, mixed, shifting, trill, bow
  technique, other). Etude exercises are practicable and loggable exactly
  like scale-book exercises, and appear as pools in Random Session (all
  etudes, one etude, or one technique).
- **Intonation pins** — in Piece Mode and Random Session, pick ♯ Sharp (red)
  or ♭ Flat (blue) above any exercise, then tap the note right on the sheet
  music to drop a pin. Tap a pin to remove it. Pins stick to that exercise
  (stored in this browser) and show up every time you open it. The Log has
  an "Intonation to watch" list of every pinned passage, with sharp/flat
  counts, and per-piece pin totals under Coverage. With no pin type picked,
  tapping the music still opens it enlarged, as before.
- **Fingering marks** — same tap-to-mark idea as pins: pick Finger above any
  exercise, choose a finger (0 = open string, 1–4), then tap the note to drop
  a green numbered mark. Tap a mark to remove it. Fingerings persist per
  exercise in this browser, alongside the pins.
- **Tempo tracking** — every exercise has a current tempo and a target tempo,
  shown with a progress bar. Set the target by hand; the current tempo is
  recorded automatically when you rate an exercise after using the metronome,
  and the recent tempo history shows under the panel. The Log history records
  the tempo of each practice entry.
- **Practice notes** — a notes box on every exercise, saved with it. Notes
  you write in Piece Mode or in a session show up whenever that exercise
  comes up again, including in the daily routine.
- **Today** — the daily practice session, built around one current piece
  (default: Bach's Allegro assai). Each day's plan runs scales, then
  exercises, then etudes matched to what the piece demands (matched by
  technique — a piece with double stops pulls double-stop etudes), then the
  piece itself, ending with its next ungraduated passage and the full score
  one tap away. Every item in the plan shows its sheet music, and tapping
  an item opens that exercise's detail (pins, fingerings, tempo, notes)
  right from Today. Default 9 items, sizes 6/8/9/10/12; the day's plan is saved
  so it survives reloads, and Random mode deals the same structure at
  random with a re-roll button. An exercise graduates out of the matched
  routine only when rated Solid at the piece's full tempo — never at an
  intermediate one — and the session shows current tempo vs. full tempo with
  the next rung (about current + 10%) and one tap to set the metronome to
  it. Full tempo is entered by hand per piece (no reliable metronome marks
  exist in the sources); until one is set, the rating alone decides
  graduation. Graduated exercises still come up in Random mode.
- **Piece Mode** — pick a piece and work through its exercises in measure
  order, one at a time. Defaults to Bach's Allegro assai (Sonata No. 3,
  BWV 1005), the current goal — 36 exercises, mm. 1–102. Rate each one Rough /
  Getting there / Solid to mark it done and see progress for the piece.
- **Random Session** — pick a pool (everything, one piece, one section, all
  etudes, one etude, or one technique), how many exercises, and in-order or
  random. It shows them one at a time,
  with a metronome, a rep counter, a notes field, and Rough / Getting there /
  Solid ratings that log the practice and advance.
- **Log** — coverage by piece, section, etude, and technique, plus a history
  of everything logged, with dates, ratings, reps, tempos, and notes. "Clear
  log" wipes it.
- **References** — the full-score reference pages for each piece,
  page by page.

## Files

- `index.html` — the app shell
- `app.js` — all logic (plain JS, no dependencies)
- `styles.css` — styling, works on phone and desktop
- `exercises.json` — the data: all 590 exercises plus the 128 full-score
  reference pages
- `images/` — the 718 sheet-music images: 280 PNGs (212 exercise crops + 68
  reference pages) and 438 grayscale WebP files (378 etude exercises + 60
  etude reference pages), converted from PNG at identical pixel dimensions
  to keep the repo small

## Adding exercises

Crop the passage, save it in `images/`, and add one entry to
`exercises.json` (copy an existing entry's shape: `id`, `piece`,
`pieceLabel`, `section`, `number`, `heading`, `measure`, `note`, `image`,
`sort`). No build step — reload the page and it shows up. The source of
truth for the data is the scale-book build script,
`~/workspace/violin-scale-passages/doc/build_custom_pdf.py`, and for the
etudes, `~/workspace/violin-scale-passages/doc/etudes.json` (built by
`build_etudes_json.py` in the same folder).
