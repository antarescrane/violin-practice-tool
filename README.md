# Violin Practice Tool (static backup)

A standalone static version of the violin practice tool, built from the
scale book — 129 repertoire exercises (scales, arpeggios, string crossings,
mixed passages) drawn from Bach, Paganini, Boulanger, Rachmaninoff,
Tchaikovsky, and Glazunov.

This is the owned backup copy. The version used day to day is hosted on Muse
(slug `violin-practice-tool`) and saves practice data server-side. This static
copy works with no server — host it on GitHub Pages or open it from any
static host — but practice data is stored in the browser only
(`localStorage`), so it doesn't sync across devices or browsers.

## Use it

Open `index.html` on GitHub Pages (or serve the folder: `python3 -m http.server`
and open `http://localhost:8000`). It won't fully load from a plain `file://`
URL in some browsers, because it fetches `exercises.json`.

- **Library** — all 129 exercises as cards with the sheet music, filterable by
  piece and section, plus text search. Click a card to view the music large.
- **Piece Mode** — pick a piece and work through its exercises in measure
  order, one at a time. Defaults to Bach's Allegro assai (Sonata No. 3,
  BWV 1005), the current goal — 13 exercises, mm. 1–102. Rate each one Rough /
  Getting there / Solid to mark it done and see progress for the piece.
- **Random Session** — pick a pool (everything, one piece, or one section),
  how many exercises, and in-order or random. It shows them one at a time,
  with a metronome, a rep counter, a notes field, and Rough / Getting there /
  Solid ratings that log the practice and advance.
- **Log** — coverage by piece and section, plus a history of everything
  logged, with dates, ratings, reps, and notes. "Clear log" wipes it.
- **References** — the full-score reference pages for each piece,
  page by page.

## Files

- `index.html` — the app shell
- `app.js` — all logic (plain JS, no dependencies)
- `styles.css` — styling, works on phone and desktop
- `exercises.json` — the data: all 129 exercises plus the 64 full-score
  reference pages
- `images/` — the 193 sheet-music images (129 exercise crops + 64 reference
  pages)

## Adding exercises

Crop the passage, save it in `images/`, and add one entry to
`exercises.json` (copy an existing entry's shape: `id`, `piece`,
`pieceLabel`, `section`, `number`, `heading`, `measure`, `note`, `image`,
`sort`). No build step — reload the page and it shows up. The source of
truth for the data is the scale-book build script,
`~/workspace/violin-scale-passages/doc/build_custom_pdf.py`.
