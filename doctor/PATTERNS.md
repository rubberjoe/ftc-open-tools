# Robot Doctor patterns and sources

What the doctor looks for, and where each pattern was seen. Log lines quoted here are copied from the linked public sources. The sample log built into the page (`sample.js`) is a constructed example and is not evidence of anything.

**Evidence** says where the text comes from:
- **Log**: seen in a log someone posted publicly.
- **SDK**: the message string is in decompiled or extracted copies of the FTC SDK (not an official source release), but I did not find it in a posted log.
- **Inferred**: a conclusion drawn by the tool, not a message in the log. Shown as low confidence.

"Likely causes" and "fixes" are general troubleshooting advice. Where a cause or fix comes from official documentation it is listed under Guidance below; the ordering of causes is the tool author's judgment.

## Source key

| Key | Link |
|---|---|
| RC19 | https://github.com/FIRST-Tech-Challenge/FtcRobotController/issues/19 |
| RC21 | https://github.com/FIRST-Tech-Challenge/FtcRobotController/issues/21 |
| RC30 | https://github.com/FIRST-Tech-Challenge/FtcRobotController/issues/30 |
| RC59 | https://github.com/FIRST-Tech-Challenge/FtcRobotController/issues/59 |
| RC60 | https://github.com/FIRST-Tech-Challenge/FtcRobotController/issues/60 |
| RC473 | https://github.com/FIRST-Tech-Challenge/FtcRobotController/issues/473 |
| RC1232 | https://github.com/FIRST-Tech-Challenge/FtcRobotController/issues/1232 |
| RC1428 | https://github.com/FIRST-Tech-Challenge/FtcRobotController/issues/1428 |
| SS145 | https://github.com/FIRST-Tech-Challenge/SkyStone/issues/145 |
| SS186 | https://github.com/FIRST-Tech-Challenge/SkyStone/issues/186 |
| SS217 | https://github.com/FIRST-Tech-Challenge/SkyStone/issues/217 |
| SS248 | https://github.com/FIRST-Tech-Challenge/SkyStone/issues/248 |
| APP367 | https://github.com/ftctechnh/ftc_app/issues/367 |
| APP447 | https://github.com/ftctechnh/ftc_app/issues/447 |
| APP626 | https://github.com/ftctechnh/ftc_app/issues/626 |
| APP674 | https://github.com/ftctechnh/ftc_app/issues/674 |
| APP702 | https://github.com/ftctechnh/ftc_app/issues/702 |
| APP215 | https://github.com/ftctechnh/ftc_app/issues/215 |
| APP620 | https://github.com/ftctechnh/ftc_app/issues/620 |
| OCV19 | https://github.com/OpenFTC/EasyOpenCV/pull/19 |
| SDK-WM | https://github.com/simplyrohan/ftcsim/blob/HEAD/sdk/Hardware/src/main/java/com/qualcomm/hardware/lynx/LynxModuleWarningManager.java |
| SDK-OMM | https://github.com/simplyrohan/ftcsim/blob/HEAD/sdk/RobotCore/src/main/java/com/qualcomm/robotcore/eventloop/opmode/OpModeManagerImpl.java |
| SDK-ELM | https://github.com/simplyrohan/ftcsim/blob/HEAD/sdk/RobotCore/src/main/java/com/qualcomm/robotcore/eventloop/EventLoopManager.java |
| SDK-LYNX | https://github.com/simplyrohan/ftcsim/blob/HEAD/sdk/Hardware/src/main/java/com/qualcomm/hardware/lynx/LynxUsbDeviceImpl.java |
| SDK-MAP | https://github.com/simplyrohan/ftcsim/blob/HEAD/sdk/RobotCore/src/main/java/com/qualcomm/robotcore/hardware/HardwareMap.java |
| SDK-USB | https://github.com/simplyrohan/ftcsim/blob/HEAD/sdk/RobotCore/src/main/java/org/firstinspires/ftc/robotcore/internal/ftdi/MonitoredUsbDeviceConnection.java |
| SDK-STR | https://github.com/OpenFTC/Extracted-RC (res/values/values.xml of Hardware and RobotCore) |

## Line formats

| Format | Example | Source |
|---|---|---|
| Robot log (logcat threadtime) | `12-09 18:45:01.560   987  1230 E RobotCore: timeout: ...` | RC60 |
| Android Studio, older | `2021-03-05 11:14:48.724 9200-9341/com.qualcomm.ftcrobotcontroller I/RobotCore: Attempting to switch to op mode Concept: Webcam` | https://github.com/FIRST-Tech-Challenge/FtcRobotController/issues/110 |
| Android Studio, newer | `2025-01-31 13:47:12.030  1610-1860  RobotCore  com.qualcomm.ftcrobotcontroller  I  Attempting to switch to OpMode Concept: AprilTag` | RC1428 |

## Splitting into op mode runs

| Meaning | Line | Source |
|---|---|---|
| INIT | `V Robocol : received command: CMD_INIT_OP_MODE(10803) A - Practice TeleOp` | APP702 |
| Match log opened (at INIT) | `I RobotCore: ******************** START - OPMODE A - Practice TeleOp ********************` | APP702, RC30 |
| INIT | `Attempting to switch to op mode X` / `Attempting to switch to OpMode X` | APP702, RC1428 |
| START pressed | `V Robocol : received command: CMD_RUN_OP_MODE(13715) UgAutoShelby` | RC30 |
| End, with match number | `******************** STOP - OPMODE /storage/emulated/0/FIRST/matchlogs/Match-0-Ultimate.txt ********************` | RC60 |
| End | `Attempting to switch to op mode $Stop$Robot$` | SS186 |

## Problem patterns

| Id | Category | Pattern | Meaning | Confidence | Evidence |
|---|---|---|---|---|---|
| power-loss | Power | `%s regained power after a complete power loss. A user OpMode was running, ...` / `reported a temporary complete power loss` | Hub lost all power during the op mode | high | SDK (SDK-WM, SDK-STR) |
| low-battery | Power | `%s currently has a battery too low to run motors and servos.` / `...battery was too low to run motors and servos...` | Brownout reported by a hub | high | SDK (SDK-WM, SDK-STR) |
| stuck | Loop timing | `OpMode '%s' stuck in %s. Restarting robot controller app.` / `User OpMode was stuck in` / `EventLoop took too long to exit; emergency killing app.` / `possible infinite loop in user code?` | Code did not return, app force-stopped | high | Log (APP626); SDK (SDK-OMM, SDK-STR) |
| crash | Code crash | `User code threw an uncaught exception` / `EventLoop Exception in loop(): X - msg` / `Event loop threw an exception` / `FATAL EXCEPTION` / `$System$Error$ msg="` / `caughtException - message is` (Blocks) | Uncaught error | high | Log (RC1428, SS186, RC1232, APP620, SS248) |
| no-device | Code crash | `Unable to find a hardware device with name "%s" and type %s` | Name not in configuration | high | SDK (SDK-MAP) |
| lost-connection | Wi-Fi / DS | `Lost connection while running op mode: X` (newer: `OpMode:`) | Driver Station gone during a run | high | Log (RC59); SDK (SDK-ELM) |
| net-timeout | Wi-Fi / DS | `exception SocketTimeoutException(...): no packet received` / `exception sending datagram` / `Peer connection lost` / `Lost connection while main event loop not active` | Network hiccup, often harmless | low | Log (RC59, SS186) |
| hub-startup | Hub | `Unable to communicate with REV Hub #%d at robot startup.` / `module #%d did not connect at startup` / `Unable to communicate with internal Expansion Hub.` | Hub never answered | high | SDK (SDK-LYNX) |
| usb-hub-lost | Hub | `"REV Robotics USB Expansion Hub Portal [..] detached"` / `Problem communicating with %s.` / `MODULE DETACH RECOVERY: disarm ... Expansion Hub` / `watchdog: stuck USB write` | USB link to hub dropped | high | Log (APP702, SS145); SDK (SDK-STR, SDK-USB) |
| hub-unresponsive | Hub | `Marking module #9 as unresponsive until we receive some data back` / `Expansion Hub 9 is currently unresponsive.` / `not currently responding to commands` / `temporarily stopped responding to commands` | Hub not answering | high | Log (RC473, RC60) |
| cmd-timeout | Hub | `timeout: abandoning waiting 250ms for response: cmd=...` / `...was abandoned waiting for ack` / `reason=ABANDONED_WAITING_...` | Command timed out | medium | Log (RC60, RC473, SS145, SS217) |
| usb-bulk | Hub | `bulkTransfer() error: -1` / `ACTION_USB_DEVICE_DETACHED:` | USB read error or unplug | medium | Log (APP702, SS145, RC59) |
| camera-detach | Camera | `unable to find webcam "..."` / `MODULE DETACH RECOVERY: disarm Webcam` / `Removing device UVC Camera` | Webcam gone | high | Log (RC59, RC473, RC1428) |
| camera-error | Camera | `getStreamControl() failed` / `exception starting capture` / `camera reports error:` / `Failed to initialize Vuforia` | Stream failed to start | medium | Log (RC21, OCV19, SS186) |
| i2c | Sensors | `readStatusQuery: cbExpected=1 cbRead=0` / `reason=I2C_MASTER_BUSY` / `Error communicating with I2C device(s)` / `IMU initialization failed` / `unexpected chip: expected=` | I2C device not answering | medium | Log (SS186, APP447, APP215); SDK (SDK-STR) |
| emergency | Other | `EventLoopManager state is EMERGENCY_STOP` / `Robot Status: EMERGENCY STOP` | Everything halted, look nearby for why | medium | Log (RC1232, SS186) |
| internal-error | Other | `Robot Status: stopped, internal error` | Software stopped itself | medium | Log (SS186) |
| restart | Other | RobotCore process id changes while an op mode is still open | App or hub restarted mid run | low | Inferred |
| loop-spike | Loop timing | A line your own code logs like `loop time: 140 ms` (100 ms or more) | Slow loop. The SDK does not log this | low | Inferred (team's own logging) |

Stack trace frames containing `org.firstinspires.ftc.teamcode` are pulled out as "Your code" (seen in RC60, RC19, APP367, SS186).

Battery voltage graph: only values your own code writes, such as `Battery: 13.60` (a team's log in APP674). Matched as `battery`, `voltage` or `volts` followed by `:` or `=` and a number from 5 to 16.

## Guidance behind the causes and fixes

- Compressed XT30 pins, USB strain relief, firmware update: https://docs.revrobotics.com/duo-control/troubleshooting-the-control-system/expansion-hub-troubleshooting
- Brownout symptoms, Wi-Fi channel, 5 GHz, saved networks: https://docs.revrobotics.com/duo-control/troubleshooting-the-control-system/control-hub-troubleshooting
- Blinking orange below 7 V, blinking blue on keep-alive timeout: https://docs.revrobotics.com/duo-control/troubleshooting-the-control-system/led-blink-codes
- Fuse, XT30 and wire checks for a hub with no power: https://docs.revrobotics.com/duo-control/troubleshooting-the-control-system/12v-battery-best-practices-and-troubleshooting
- Static discharge (I2C damage, Wi-Fi drops through USB 2.0, ferrites, grounding cable, camera on USB 3.0): https://ftc-docs.firstinspires.org/hardware_and_software_configuration/configuring/managing_esd/managing-esd.html
- Log locations, adb, View logs, `RobotLog.d`: https://ftc-docs.firstinspires.org/control_system_troubleshooting/using_log_files/using-log-files.html
- Manage page download and USB file browsing: https://docs.revrobotics.com/duo-control/managing-the-control-system/downloading-log-file

## Known limits

- Message wording changes between SDK versions; many examples are from older seasons.
- Few public Driver Station logs were found. Driver Station files are read with the same patterns, but the run splitting is built from Robot Controller lines.
- Nothing mechanical, and nothing about a single unplugged motor or servo, normally reaches the log.
