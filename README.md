# FTC Open Tools

Free tools for FIRST Tech Challenge teams, made by **FTC Team 38765 Rubber Ducks** (Glen Ellyn, IL).
Open source under the MIT license.

## Features
- **Match Plan** (`match-plan/`): pick your alliance partner and get a one-screen, phone-first plan you can both
  agree on in the queue: who does what in auto, teleop and endgame, expected score and win chance, opponent
  notes, warnings, and three lines to say out loud. Share it as a link, copy it as text or print it.
- **Portfolio Checker** (`portfolio/`): drop in your engineering portfolio PDF and get a pass / check / fail
  scorecard for the portfolio rules, page numbers for every finding, a page-by-award coverage grid and a
  downloadable report. The file never leaves your device.
- **Alliance Picker** (`simulator/?mode=pick`): every team at your event ranked by the chance that you and they
  beat strong opponents, with the tasks each partner adds.
- **Match simulator** (`simulator/`): predicted scores, win probability, a score breakdown and the model's
  back-tested accuracy.
- **Analytics kit** (`analytics/`): privacy-first website analytics you host yourself, plus a dashboard you can
  try with randomly generated demo data.
- **Robot Doctor** (`doctor/`): drop in the Robot Controller log and get each op mode run, what went wrong
  (disconnects, brownouts, crashes with your own file and line, Wi-Fi drops), likely causes and what to check.
  Patterns and their sources are listed in `doctor/PATTERNS.md`.
- **Pit Display** (`pit/`): a full-screen pit board with a next-match countdown, partners and opponents,
  ranking, results and a pit checklist. Refreshes every minute and works offline with the last data.
- **Hardware Config Studio** (`config/`): load your robot configuration XML or build it port by port; get the
  Java hardware class, printable hub labels and checks for duplicate names and I2C conflicts.
- **Battery Tracker** (`battery/`): QR stickers for every battery, readings, a health score, a match-day
  rotation and retire warnings. Sources in `battery/SOURCES.md`.
- **PID Playground** (`pid/`): tune a simulated flywheel, arm and turn with live graphs and plain-language
  hints, then copy a Java PIDF loop.
- **Interview Trainer** (`interview/`): mock judged interviews with timers, 80 original questions by award,
  team rotation and optional recording that stays on your device.
- **Outreach & Hours Log** (`outreach/`): log outreach events and meeting hours, merge teammates' logs and
  export portfolio-ready tables and charts.
- **Event Forecaster** (`forecast/`): simulates the rest of an event thousands of times from the real schedule
  and past scores: likely rank, chance of top 4 or captain, and the matches that matter most. Ranking rules and
  back-test results are in `forecast/NOTES.md`.
- **Practice Match** (`practice/`): official period timing with generated sound cues, tap scoring, cycle times
  and a practice history. Works offline.
- **Mechanism Calculator** (`mechanism/`): drivetrain, arm, slide and flywheel calculations for common FTC
  motors with the formulas shown. Motor sources in `mechanism/SOURCES.md`.
- **Easier to use**: type-to-search region, event and team boxes with friendly region names; links that reload
  the same view; your last season and region are remembered.

## Screenshots
| Match Plan (phone) |
|---|
| <img src="docs/screens/match-plan.png" alt="Match Plan on a phone" width="390"> |

| Portfolio Checker (built-in made-up sample) | Alliance Picker |
|---|---|
| ![Portfolio Checker](docs/screens/portfolio-checker.png) | ![Alliance Picker](docs/screens/alliance-picker.png) |

| Home | Match simulator | Analytics demo |
|---|---|---|
| ![Home](docs/screens/home.png) | ![Match simulator](docs/screens/simulator.png) | ![Analytics](docs/screens/analytics.png) |

## How each tool works

### Match Plan
Choose a season, region, event, your team and your partner, and optionally the two opponents. When FTC Scout has
the event's match schedule, you can pick a match from it instead and your next unplayed one is filled in. The
Alliance Picker also links here ("Plan a match with this partner"). Your team number is remembered in your browser.

- **Yes/no tasks** (leave, park): both robots do them. The card shows how often each team actually did each one and
  highlights anything under 50%.
- **Alliance-scored tasks:** the model estimates each robot's share and the stronger robot leads. If one robot would
  lead everything in a period, the other takes the task where the two are closest, when it brings at least 30% of
  the points.
- **Score and win chance** come from the same model and seeded simulation as the Match simulator.
- **Opponents:** strongest tasks, penalty points given away, consistency and one "watch out for" line.

Limits:
- It only sees past scores per task from match data, not field position, collisions, defense, driver skill or
  changes made since a team's last event.
- The model adds two robots together. It has no evidence that splitting tasks scores more, so "the plan" and
  "both do everything" give the same score by default. The optional switch assumes two hive-tipping robots lose
  half of the weaker one's tips unless one leads. That is an untested guess and it is off by default.
- The data does not say which task causes a penalty, or where a robot starts.
- Per-robot shares of alliance tasks are estimates and are much less certain than the yes/no rates, especially
  with few matches.
- A season needs a `periods` entry in `SEASONS`; without one the page says the tasks are not defined.
- "Next match" depends on FTC Scout having the schedule. It was tested with a simulated upcoming match, because
  no real unplayed schedule was available when this was built.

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

### Robot Doctor (`doctor/`)

Find out why your robot stopped. Drop in the Robot Controller log (`robotControllerLog.txt` / `ftcRobotControllerLog.txt`) and Robot Doctor splits it into op mode runs and explains disconnects, brownouts, code crashes (with your own file and line), stuck op modes, Wi-Fi drops, I2C and camera problems in plain language, with the raw log lines beside each one.

The log is parsed in your browser and never uploaded. It only knows the patterns listed in [doctor/PATTERNS.md](doctor/PATTERNS.md), so it can miss things. Battery voltage is graphed only if your code writes it to the log.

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
- **Match Plan:** talks to FTC Scout (and Google Fonts). Team choices are in the page address; your team number,
  last season and last region are saved in your browser's local storage.
- **Analytics kit:** uses no cookies or browser storage, never stores IP addresses, and has no way to identify or
  name an individual visitor. It reports totals only.

## Adding a season
Describe the scoring (and which tasks are auto, teleop and endgame) in `SEASONS` in `simulator/model.js`, and list the FTC Scout score fields in `FIELDS`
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
