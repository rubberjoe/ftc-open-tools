# Mechanism Calculator: motor spec sources

Read 2026-12-27. All values are the manufacturers' published 12 V figures. goBILDA torque is published in kg.cm and converted with 1 kg.cm = 0.0980665 N.m.
Scaling to other voltages (speed, torque and current proportional to voltage) is an approximation made by this tool.

| Motor | Free speed (RPM) | Stall torque (N.m) | Stall current (A) | Source |
|---|---|---|---|---|
| goBILDA Yellow Jacket 5203, 312 RPM | 312 | 2.383 | 9.2 | https://www.gobilda.com/5203-series-yellow-jacket-planetary-gear-motor-19-2-1-ratio-24mm-length-8mm-rex-shaft-312-rpm-3-3-5v-encoder/ |
| goBILDA Yellow Jacket 5203, 435 RPM | 435 | 1.834 | 9.2 | https://www.gobilda.com/5203-series-yellow-jacket-planetary-gear-motor-13-7-1-ratio-24mm-length-8mm-rex-shaft-435-rpm-3-3-5v-encoder/ |
| goBILDA Yellow Jacket 5203, 223 RPM | 223 | 3.727 | 9.2 | https://www.gobilda.com/5203-series-yellow-jacket-planetary-gear-motor-26-9-1-ratio-24mm-length-8mm-rex-shaft-223-rpm-3-3-5v-encoder/ |
| goBILDA Yellow Jacket 5203, 117 RPM | 117 | 6.708 | 9.2 | https://www.gobilda.com/5203-series-yellow-jacket-planetary-gear-motor-50-9-1-ratio-24mm-length-8mm-rex-shaft-117-rpm-3-3-5v-encoder/ |
| goBILDA Yellow Jacket 5203, 84 RPM | 84 | 9.179 | 9.2 | https://www.gobilda.com/5203-series-yellow-jacket-planetary-gear-motor-71-2-1-ratio-24mm-length-8mm-rex-shaft-84-rpm-3-3-5v-encoder/ |
| goBILDA Yellow Jacket 5203, 60 RPM | 60 | 13.062 | 9.2 | https://www.gobilda.com/5203-series-yellow-jacket-planetary-gear-motor-99-5-1-ratio-24mm-length-8mm-rex-shaft-60-rpm-3-3-5v-encoder/ |
| goBILDA Yellow Jacket 5203, 43 RPM | 43 | 18.142 | 9.2 | https://www.gobilda.com/5203-series-yellow-jacket-planetary-gear-motor-139-1-ratio-24mm-length-8mm-rex-shaft-43-rpm-3-3-5v-encoder/ |
| goBILDA Yellow Jacket 5203, 30 RPM | 30 | 24.517 | 9.2 | https://www.gobilda.com/5203-series-yellow-jacket-planetary-gear-motor-188-1-ratio-24mm-length-8mm-rex-shaft-30-rpm-3-3-5v-encoder/ |
| goBILDA Yellow Jacket 5203, 1150 RPM | 1150 | 0.775 | 9.2 | https://www.gobilda.com/5203-series-yellow-jacket-planetary-gear-motor-5-2-1-ratio-24mm-length-8mm-rex-shaft-1150-rpm-3-3-5v-encoder/ |
| goBILDA Yellow Jacket 5203, 1620 RPM | 1620 | 0.53 | 9.2 | https://www.gobilda.com/5203-series-yellow-jacket-planetary-gear-motor-3-7-1-ratio-1620-rpm-3-3-5v-encoder/ |
| goBILDA Yellow Jacket 5203, 6000 RPM | 6000 | 0.144 | 9.2 | https://www.gobilda.com/5203-series-yellow-jacket-motor-1-1-ratio-24mm-length-8mm-rex-shaft-6000-rpm-3-3-5v-encoder/ |
| REV HD Hex, no gearbox | 6000 | 0.105 | 8.5 | https://www.revrobotics.com/rev-41-1291/ |
| REV HD Hex 20:1 gearbox | 300 | 2.1 | 8.5 | https://docs.revrobotics.com/duo-build/motion/motors/hd-hex-motor |
| REV HD Hex 40:1 gearbox | 150 | 4.2 | 8.5 | https://docs.revrobotics.com/duo-build/motion/motors/hd-hex-motor |
| REV HD Hex + UltraPlanetary 5:1 (5.23:1) | 1147 | 0.55 | 8.5 | https://docs.revrobotics.com/duo-build/motion/motors/hd-hex-motor |
| REV HD Hex + UltraPlanetary 20:1 (18.9:1) | 317 | 1.98 | 8.5 | https://docs.revrobotics.com/duo-build/motion/motors/hd-hex-motor |
| REV HD Hex + UltraPlanetary 60:1 (54.8:1) | 109.5 | 5.75 | 8.5 | https://docs.revrobotics.com/duo-build/motion/motors/hd-hex-motor |
| REV Core Hex | 125 | 3.2 | 4.4 | https://www.revrobotics.com/rev-41-1300/ |

The HD Hex gearbox pages list no separate stall current; the bare HD Hex motor value (8.5 A) is used for those rows.
