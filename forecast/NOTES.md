# Event Forecaster notes

## Ranking rules used
Source: FIRST Tech Challenge Competition Manual.
2026-27 BIOBUZZ, Team Update 15: https://ftc-resources.firstinspires.org/ftc/game/manual
2025-26 DECODE, Team Update 32: https://ftc-resources.firstinspires.org/ftc/archive/2026/game/manual
(Read 2026-12-27.)

- RP (Tables 10-2, 10-3): win 3, tie 1, each bonus 1.
  2026: Swarm 16 leave+park points, Pollinator 4 / 7 tips (same at regionals).
  2025: Movement / Goal / Pattern 16 / 36 / 18; regional championship 21 / 42 / 22.
- Order (13.6.3, Table 13-1): RS; avg match points without fouls; avg TIPS (2025: BASE points); avg AUTO points; random.
- Surrogate matches excluded; DQ counts as 0 (13.6.2, 13.6.3).
- League Tournament (section 14): each team's top 10 league meet matches (missing ones are zeros) plus tournament matches.
- Alliances (13.7.1, Table 13-2): 4-10 teams 2, 11-20 4, 21-40 6, 41+ 8. League meets have none.

Checks on Illinois data:
- Our ranking matched FTC Scout's published rank for every team at 2026 league meets (363 of 363) and every
  2025 event other than League Tournaments (FTC Scout ranks those on tournament matches only).
- With the carry-over, the top 10 of USILCCLT1 (2025) matched FTC Events' official rankings (rank and RS).

Approximate: Team Update or Premier event threshold changes are not tracked; random schedules do not
copy the official scheduler; regional championship thresholds are chosen by event type.

## Simulation
The simulator's model (../simulator/model.js) gives each alliance's expected tasks; engine.js draws tasks, so
points and bonus RP come from the same draw. Two constants, tuned on the back-test below:
- UNCERTAINTY 0.3: each run nudges every team's true level (more for teams with few matches).
- GROWTH 1.15: lifts counted tasks (tips, artifacts); without it bonus RP came out well under real rates.
  It still under-predicts bonus RP a little. Because the constants were tuned on these same events, the
  results below are somewhat optimistic.

## Back-test (finished Illinois events, 2026-12-27)
Each event was forecast from its first 25 / 50 / 75 percent of matches; the model saw only earlier matches.
"Standings" means copying the standings at that moment. Rank error is average places per team.

| Season, cut | Events | Forecast error | Standings error | Top 4 hits (standings) | 80% range covered |
|---|---|---|---|---|---|
| 2026, 25% | 27 | 2.18 | 2.77 | 80/108 (74) | 90% |
| 2026, 50% | 27 | 1.56 | 2.11 | 87/108 (76) | 95% |
| 2026, 75% | 27 | 1.20 | 1.45 | 98/108 (89) | 93% |
| 2025, 25% | 47 | 2.96 | 3.46 | 123/188 (118) | 80% |
| 2025, 50% | 47 | 2.31 | 2.74 | 136/188 (132) | 78% |
| 2025, 75% | 47 | 1.61 | 1.84 | 155/188 (155) | 84% |

At the halfway cut the winner of the remaining (non-tied) matches was picked 76% (2026) and 70% (2025) of the time.
