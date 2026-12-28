<!-- Paste into the main README.md -->

### Robot Doctor (`doctor/`)

Find out why your robot stopped. Drop in the Robot Controller log (`robotControllerLog.txt` / `ftcRobotControllerLog.txt`) and Robot Doctor splits it into op mode runs and explains disconnects, brownouts, code crashes (with your own file and line), stuck op modes, Wi-Fi drops, I2C and camera problems in plain language, with the raw log lines beside each one.

The log is parsed in your browser and never uploaded. It only knows the patterns listed in [doctor/PATTERNS.md](doctor/PATTERNS.md), so it can miss things. Battery voltage is graphed only if your code writes it to the log.
