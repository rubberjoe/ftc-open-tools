# Battery Tracker sources

## Cited
| Rule in the tool | Source |
| --- | --- |
| Retire limit 200 / 160 / 130 mΩ for light / average / heavy power draw; use lowest internal resistance first at competitions; keep high-resistance packs for practice | goBILDA 12V Battery Health Analyzer page: https://www.gobilda.com/12v-battery-health-analyzer-nimh-3000mah/ |
| 9.0 V minimum no-load voltage; dips below 9.0 V under load can be normal; let packs cool before and after charging; recommended charge rate 1.8 to 2.0 A (REV Slim) | REV 12V Slim Battery: https://www.revrobotics.com/rev-31-1302/ |
| NiMH packs lose about 1% of charge per day; label packs and track charge cycles; charge at the maker's rate | FTC Docs, Robot Battery Care: https://ftc-docs.firstinspires.org/en/latest/tech_tips/tech-tips/tech-tip-battery-care/tech-tip-battery-care.html |

## Rules of thumb (ours, not from any official source)
- The 0-100 score and all its point deductions.
- Charged resting voltage below 12.8 V (minus 15) or 12.0 V (minus 30).
- Internal resistance above 60% of the limit (scaled deduction), or up more than 25% since the first reading.
- Load voltage down more than 0.5 V since the first reading.
- Age over 2 or 3 years, having been dropped, and treating a swelled case as "stop using".
- Status bands: 75 and up Competition, 50 to 74 Practice, below 50 Retire soon.
- Estimating resistance as (resting V - loaded V) / current. This is a simple approximation that differs from analyzer readings.

`qr.js` is an original, small QR encoder written for this repository (MIT). QR Code is a registered trademark of DENSO WAVE.
