# HEI IES Fixture Library

A browser tool for building a reusable library of lighting fixtures and their IES photometric files, organized by market sector and project.

## How it's organized

1. **Sector:** pick one of Venue, Retail, Business, Walmart, G&D or Health/Community. Everything you see and search stays inside that sector, because A1 in one sector is a different fixture from A1 in another.
2. **Project:** type the project name in "Which project is this?". A new name starts a new project in that sector.
3. **Fixtures:** each project keeps its fixtures and their IES files. The sector view lists its projects and every fixture across them.

- **Find existing fixture:** search a type mark, maker or catalog across every project in the current sector, then copy a match into your project.
- **Duplicate to another project:** copy any fixture, with its IES file, into another project. The original is not changed.
- **Fixture detail:** a photo (pasted, dropped or taken from a single cutsheet), every key fact, the polar plot, a side view of the light, and a floor footcandle plot at a chosen mounting height, all computed from the IES file.

## What it does

- **Read fixtures.** Type or paste fixture info, paste a schedule screenshot with Ctrl+V, or drop a cutsheet PDF or photo into one box, then press **Find IES** (or Enter). AI reads the type mark, manufacturer, catalog number, size, length, lumens and watts for every row.
- **Pick instead of type.** When a fixture is vague (say "2x4 LED troffer, 4000K"), the tool offers likely products and common values (lumen package, CCT, optic, size) to pick from. You can also type what you know in plain words. It never asks for or invents a catalog number.
- **Find the IES page.** For each fixture it runs a web search for the maker's photometry page and keeps only links the search actually found. Downloading the .ies file is manual, because browsers block one site from pulling files off another.
- **File the IES.** Drop .ies files (or a maker's .zip). Each is validated (LM-63-1986/1991/1995/2002/2019), matched to a fixture by catalog number and renamed to the fixture's type mark, such as `A1.ies`. Beside the name, the library shows the maker and catalog written inside the file, so you can confirm it's the right one.
- **Analyze.** Polar candela plot, total lumens (integrated from the candela table), lm/W, max candela, beam and field angles, zonal lumens, luminous size and the file's keywords.
- **Fail-safes.** Flags an IES file whose length doesn't match the schedule (for example a 4 ft file on an 8 ft fixture), or whose catalog number, lumens or watts differ from the schedule.
- **Export.** A .zip with the renamed IES files plus `fixture-schedule.csv`, a .csv on its own, or a copy-paste list for Excel.

## Auto-download (desktop app only)

A web page can't download files from other sites, so in a browser the tool links the maker's page and you drop the file in. Installed as an app from the Claude desktop app (with file access allowed), it uses `curl` on your computer to open the product page search found. It takes the page's product image, and downloads any `.ies` or photometry `.zip` the page links directly, or one level deeper on the maker's own pages. An IES file is attached only if it parses as LM-63 and matches the fixture's catalog, CCT, lumens and length. A shorter file is never used to stand in for a longer run. Files behind logins, request forms or scripts can't be fetched, and the tool says so.

## Files

| Path | What it is |
| --- | --- |
| `src/index.html` | The whole app: layout, styles and script |
| `src/ies.js` | IES (LM-63) parser and photometric calculations, no dependencies |
| `tests/ies.test.js` | Checks the math against cases with known answers |

## Run and edit

- The live version runs as a Claude artifact, which supplies the AI reading, web search, saved projects and downloads.
- To work on the parser, run `node tests/ies.test.js`.
- Opened as a plain local page (`src/index.html`), the library still works and saves in that browser, but AI reading and search are off.

## How the numbers are computed

All figures come from the file itself:
- **Lumens:** each candela profile is treated as piecewise linear between measured angles and integrated exactly over the sphere, using the file's symmetry (single plane, quadrant, bilateral 0-180 or 90-270, or full).
- **Beam and field:** the angles where intensity falls to 50% and 10% of the peak in that plane.
- **Lumens per lamp of -1:** marks absolute (LED) photometry.
- **Relative files:** efficiency is integrated lumens divided by rated lamp lumens.

## Cloud IES fetch (one run for many fixtures)

A web page can't download files from maker sites, so the library hands the download to a Claude cloud run:

1. **One-time setup** (the "Cloud IES fetch" box above the library): pick a cloud environment and press *Set up cloud fetch*. That makes a routine called "HEI IES cloud fetch" in your Claude account. The environment must allow maker websites. The Default cloud environment only allows a short list of sites and blocks maker downloads, so make an environment with full network access at claude.ai/code first.
2. **Fetch**: *Fetch IES for N needed fixtures (one cloud run)* sends every fixture that still needs a file (up to 25) to **one** cloud session. Ten fixtures cost one session, not ten. Each click uses your plan's usage.
3. The cloud session opens each maker's product page in a headless browser (Playwright with Chromium, installed at the start of the run), so download lists that pages build with JavaScript can be read. A site that refuses automated access is left alone and reported with its product page for you to open yourself. It finds each fixture's file, checks it is a real LM-63 file, matches catalog, CCT, lumen package and length (never a 4 ft file for an 8 ft fixture), and writes the file's exact text and the product photo back into your library's private data.
4. The page checks every file again with the same rules as a dropped file and attaches only a clear match, named by type mark. A file that is gated, missing or the wrong length comes back with the reason and the maker's page, and the result list shows each fixture's outcome.

Multi-fixture input was already supported: paste a schedule screenshot or several descriptions at once and every row is read in one pass.

`tests/cloud-flow.jsdom.js` runs the flow against a fake database and connector (needs `jsdom`).

Routines made by an older version of the page get the current instructions automatically before their next run.
