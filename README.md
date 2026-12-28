# FTC Open Tools

Free tools for FIRST Tech Challenge teams, made by **FTC Team 38765 Rubber Ducks** (Glen Ellyn, IL).
Open source under the MIT license.

## Features
- **Portfolio Checker** (`portfolio/`): drop in your engineering portfolio PDF and get a pass / check / fail
  scorecard for the portfolio rules, page numbers for every finding, a page-by-award coverage grid and a
  downloadable report. The file never leaves your device.
- **Alliance Picker** (`simulator/?mode=pick`): every team at your event ranked by the chance that you and they
  beat strong opponents, with the tasks each partner adds.
- **Match simulator** (`simulator/`): predicted scores, win probability, a score breakdown and the model's
  back-tested accuracy.
- **Analytics kit** (`analytics/`): privacy-first website analytics you host yourself, plus a dashboard you can
  try with randomly generated demo data.
- **Easier to use**: type-to-search region, event and team boxes with friendly region names; links that reload
  the same view; your last season and region are remembered.

## Screenshots
| Portfolio Checker (built-in made-up sample) | Alliance Picker |
|---|---|
| ![Portfolio Checker](docs/screens/portfolio-checker.png) | ![Alliance Picker](docs/screens/alliance-picker.png) |

| Home | Match simulator | Analytics demo |
|---|---|---|
| ![Home](docs/screens/home.png) | ![Match simulator](docs/screens/simulator.png) | ![Analytics](docs/screens/analytics.png) |

## How each tool works

### Portfolio Checker
[pdf.js](https://mozilla.github.io/pdf.js/) reads the PDF inside your browser. The checks are in
`portfolio/checks.js` and follow rule A201 and the award criteria in section 6.3 of the 2026-27 Competition
Manual (TU06):

| Check | How |
|---|---|
| 1 cover + at most 15 content pages | Page count; page 1 is assumed to be the cover |
| US Letter or A4, under 15 MB | Exact page dimensions and file size |
| Team number on the cover | Looks for a number in the text of page 1 |
| Text under 10 pt | Estimated from the PDF text layer |
| Links, QR codes, videos | Text and link annotations |
| Dates before January 1, 2026 | Lists years for you to review |
| Full names and contact details | Common first name followed by a capitalized word, emails, phone numbers |
| AI credit line | Looks for wording such as "Portfolio created by Team XXXXX and ChatGPT" |
| Award coverage | Keyword sets based on the criteria wording |

It is guidance, not judging, and it can be wrong. It cannot read text inside images, judge color contrast, or
see a QR code that is only a picture. Read the Competition Manual and its team updates.

### Alliance Picker
Choose an event and your team. Each other team is paired with you and predicted against every pair from the
four strongest remaining teams; the ranking uses the average win chance. Chips show what that partner adds on
each task compared with an average team. You can mark teams as taken during alliance selection. Teams with no
matches this season are listed separately. The model mostly adds robots together, so it does not see driver
skill, defense or colliding paths.

### Match simulator
Pick a season, region, event and four teams. Data comes live from [FTC Scout](https://ftcscout.org); there is
no backend.

## Run it locally
No build step. From this folder:
```
python -m http.server 8000
```
Then open http://localhost:8000.

## Put it online with GitHub Pages
1. Create a public repository and add these files.
2. In the repository, open Settings, then Pages.
3. Under "Build and deployment", choose "Deploy from a branch", pick `main` and `/ (root)`, and save.
4. The site appears at `https://YOUR_USERNAME.github.io/YOUR_REPO/` after a minute or two.

Hosting these pages does not deploy the analytics Worker. For that, follow
[analytics/kit/README.md](analytics/kit/README.md).

## Privacy
- **Portfolio Checker:** your PDF is read in the browser and is not uploaded or stored. The page downloads only
  itself, Google Fonts and pdf.js (version 4.10.38 from jsDelivr), and a Content Security Policy limits where it
  can connect. The downloaded report can contain names found in your file, so share it carefully.
- **Simulator and Alliance Picker:** they talk to FTC Scout (and Google Fonts). Your team choices are in the page
  address; only the last season and region are saved in your browser's local storage.
- **Analytics kit:** uses no cookies or browser storage, never stores IP addresses, and has no way to identify or
  name an individual visitor. It reports totals only.

## Adding a season
Describe the scoring in `SEASONS` in `simulator/model.js`, and list the FTC Scout score fields in `FIELDS`
in `simulator/data.js`.

## About the model
Per-robot task rates are shrunk toward the average; alliance-scored items are split between partners with a
ridge regression; recent matches count more; a 50/50 blend with a total-points estimate is applied; score
ranges come from 10,000 random draws. Default settings were tuned on 2026-27 Illinois matches, so accuracy
elsewhere may differ. The page shows the measured accuracy for each event and region.

## Credits
- Built by FTC Team 38765 Rubber Ducks.
- Match data: [FTC Scout](https://ftcscout.org).
- PDF reading: [pdf.js](https://mozilla.github.io/pdf.js/) by Mozilla (Apache 2.0).
- Fonts: Montserrat and Inter (SIL Open Font License), via Google Fonts.
- FIRST and FIRST Tech Challenge are trademarks of FIRST. This project is not affiliated with or endorsed by FIRST.
