# Practice Match: sources and limits

## Match timing (2026-27 BIOBUZZ)
Source: FIRST Tech Challenge Competition Manual, HTML edition, https://ftc-resources.firstinspires.org/ftc/game/cm-html (read 2026-12-27).

- Section 10.4: AUTO 0:30, 8 second transition, TELEOP 2:00.
- Table 9-1 audio cue times: MATCH start 2:30, AUTO ends 2:00, transition 0:08 to 0:01, TELEOP begins 2:00, FLOWER ownership unlocked 1:00, "final 20 seconds" 0:20, MATCH end 0:00.
- Check Team Updates; FIRST can change these.

The tones are generated with the Web Audio API and do not reproduce the field sound files. The 3-second lead-in is this tool's own addition.

## Points
All values come from `../simulator/model.js`. They match Tables 10-2 and 10-4 of the manual for the items the config lists.
Not counted, because the config does not have them: the bottom NECTAR bonus and ranking points.
"Pollen + nectar" is used for pieces left in a CELL or in a FLOWER you own.
Penalties are shown as points given to the opponent and are not subtracted from your score.

## Cycle times
A cycle is the time since the previous tap in the same period, or since that period started. Paused time is not counted.
