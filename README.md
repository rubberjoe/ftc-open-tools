# FTC Open Tools

Two tools for FIRST Tech Challenge teams, made by **FTC Team 38765 Rubber Ducks** (Glen Ellyn, IL).
Open source under the MIT license.

- **Match simulator** (`simulator/`): pick a season, region, event and four teams; get predicted scores,
  win probability, a score breakdown and the model's back-tested accuracy. Data comes live from
  [FTC Scout](https://ftcscout.org); there is no backend.
- **Analytics kit** (`analytics/`): privacy-first website analytics you host yourself, plus a dashboard
  you can try with randomly generated demo data.

## Screenshots
_Add screenshots here before publishing._

| Simulator | Analytics demo |
|---|---|
| `docs/simulator.png` | `docs/analytics.png` |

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
Privacy first. The simulator only talks to FTC Scout (and Google Fonts loads the typefaces). The analytics
kit uses no cookies or browser storage, never stores IP addresses, and has no way to identify or name an
individual visitor. It reports totals only.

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
- Fonts: Montserrat and Inter (SIL Open Font License), via Google Fonts.
- FIRST and FIRST Tech Challenge are trademarks of FIRST. This project is not affiliated with or endorsed by FIRST.
