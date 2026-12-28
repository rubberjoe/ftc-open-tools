/* Robot Doctor: the known-problem list. Sources for every entry are in PATTERNS.md.
   re = matched against the log message (and tag). Confidence: how sure the diagnosis is when the line is present. */
(function (g) {
  'use strict';
  var CATS = [
    ['power', 'Power'], ['hub', 'Hub communication'], ['wifi', 'Wi-Fi / Driver Station'], ['crash', 'Code crash'],
    ['loop', 'Loop timing'], ['sensor', 'Sensors / I2C'], ['camera', 'Camera'], ['other', 'Other']
  ];
  var BATTERY_FIX = ['Swap in a freshly charged, rested battery and see if the problem goes away', 'Check the XT30 connectors for looseness, damage or squashed pins', 'Check the fuse and look for exposed or pinched power wires', 'Watch the Driver Station voltage while the heaviest mechanism runs'];
  var CABLE_FIX = ['Reseat the cable at both ends and add strain relief so it cannot wiggle', 'Swap in a spare cable', 'Check XT30 power connectors to every hub', 'Guard against static: electronics off the bare metal frame, ferrite chokes on cables, a FIRST-approved grounding strap'];

  var P = [
    { id: 'power-loss', cat: 'power', score: 100, conf: 'high', re: /regained power after a complete power loss\. A user OpMode was running|reported a temporary complete power loss/i,
      title: 'A hub lost power completely', what: 'A hub lost all power while your op mode was running, then came back. It forgot its settings, so motors and sensors may have behaved strangely.',
      causes: ['Loose or damaged XT30 power connector (compressed pins are a common cause)', 'Power switch bumped or failing', 'Blown or loose fuse, broken power wire', 'Battery sagging badly under load'], fixes: BATTERY_FIX },
    { id: 'low-battery', cat: 'power', score: 95, conf: 'high', re: /battery too low to run motors and servos|battery was too low to run motors and servos|battery is currently too low/i,
      title: 'Battery too low to run motors and servos', what: 'A hub reported that voltage dropped too far to drive motors and servos (a brownout).',
      causes: ['Battery not fully charged, old or worn out', 'Several motors stalling or starting at full power at once', 'Poor power connection (XT30, switch, fuse)'], fixes: BATTERY_FIX.concat(['Ramp motor power instead of jumping to 100%, and stop mechanisms at hard stops']) },
    { id: 'stuck', cat: 'loop', score: 93, conf: 'high', re: /OpMode .{0,120}stuck in|User OpMode was stuck in|EventLoop took too long to exit|possible infinite loop in user code|OpMode stuck in/i,
      title: 'Op mode stuck: the app was force-stopped', what: 'Your code did not return in time, so the Robot Controller stopped it, often by restarting the app.',
      causes: ['A while loop or wait that does not check opModeIsActive() (or isStopRequested())', 'A loop waiting on a sensor or motor target that never arrives', 'Long blocking work (sleep, camera setup) in init() or loop()'], fixes: ['Add opModeIsActive() to every while loop', 'Give every "wait until" loop a time limit', 'In iterative OpModes, never write your own long loops'] },
    { id: 'crash', cat: 'crash', score: 90, conf: 'high', re: /User code threw an uncaught exception|EventLoop Exception in |Event loop threw an exception|FATAL EXCEPTION|\$System\$Error\$ msg="|caughtException - message is/,
      title: 'The code crashed', what: 'An error was thrown and not caught, so the op mode stopped.',
      causes: ['A bug at the line shown below (null object, list index out of range, wrong device name)', 'A hardware name in code that does not match the robot configuration', 'A library that does not match your SDK version'], fixes: ['Open the file and line shown under "Your code"', 'Check device names against the active configuration on the Driver Station', 'Run the same op mode again on blocks or with the wheels off the ground to reproduce it'] },
    { id: 'no-device', cat: 'crash', score: 89, conf: 'high', re: /Unable to find a hardware device with (the )?name/i,
      title: 'Code asked for a device that is not configured', what: 'hardwareMap could not find a device by the name your code used.',
      causes: ['Spelling or capital letters differ from the configuration', 'The wrong configuration file is active', 'The device was removed or renamed'], fixes: ['Compare the name in the message with the active configuration', 'Make sure the right configuration is activated'] },
    { id: 'lost-connection', cat: 'wifi', score: 82, conf: 'high', re: /Lost connection while running op ?mode/i,
      title: 'Driver Station connection lost during the op mode', what: 'The Robot Controller stopped hearing from the Driver Station while an op mode was running.',
      causes: ['Crowded or interfering Wi-Fi channel', 'Static discharge or a power dip resetting something', 'Driver Station app closed, asleep, out of battery or switched to another network', 'Loose USB cable on the Driver Station gamepad side or robot controller phone'], fixes: ['Scan with a Wi-Fi analyzer and move the Control Hub to a quieter channel; 5 GHz if your Driver Station supports it', 'Forget other saved networks on the Driver Station so it cannot hop', 'Charge the Driver Station and check for static and power problems in the same time window'] },
    { id: 'hub-startup', cat: 'hub', score: 85, conf: 'high', re: /Unable to communicate with REV Hub #\d+ at robot startup|module #\d+ did not connect at startup|Unable to communicate with internal Expansion Hub/,
      title: 'A hub never connected at startup', what: 'One hub did not answer when the robot started, so its devices are unavailable.',
      causes: ['RS-485 or USB cable loose or missing', 'Hub without 12V power', 'Hub address does not match the configuration'], fixes: CABLE_FIX.concat(['Check the hub address matches the configuration, then Restart Robot']) },
    { id: 'usb-hub-lost', cat: 'hub', score: 88, conf: 'high', re: /(Expansion Hub|Control Hub)[^"]{0,80}(\bdetached|Problem communicating)|(\bdetached|Problem communicating with)[^"]{0,60}Expansion Hub|MODULE DETACH RECOVERY: disarm[^\[]*Expansion Hub|watchdog: stuck USB/i,
      title: 'USB connection to a hub dropped', what: 'The Robot Controller lost the USB link to an Expansion Hub.',
      causes: ['Loose or damaged USB cable or port', 'Static discharge', 'Hub lost 12V power'], fixes: CABLE_FIX },
    { id: 'camera-detach', cat: 'camera', score: 45, conf: 'high', re: /MODULE DETACH RECOVERY: disarm Webcam|[Uu]nable to find webcam|[Ww]ebcam[^"]{0,60}\bdetached|Removing device UVC Camera/,
      title: 'Webcam disconnected or not found', what: 'The camera dropped off USB, or the configured camera could not be found. Vision code would stop seeing.',
      causes: ['USB cable loose or strained by a moving part', 'Static discharge through the camera', 'A different camera than the one in the configuration'], fixes: ['Add strain relief and a ferrite choke on the camera cable', 'On a Control Hub, FTC docs suggest the USB 3.0 port for cameras', 'Re-scan and re-save the configuration if you swapped cameras'] },
    { id: 'hub-unresponsive', cat: 'hub', score: 76, conf: 'high', re: /Marking module #\d+ as unresponsive|is currently unresponsive|not currently responding to commands|temporarily stopped responding to commands/,
      title: 'A hub stopped responding', what: 'A hub did not answer commands. Motors and sensors on it can freeze or cut out until it reconnects.',
      causes: ['Loose RS-485 data cable or USB cable', 'Hub power flickering (XT30)', 'Static discharge'], fixes: CABLE_FIX },
    { id: 'cmd-timeout', cat: 'hub', score: 50, conf: 'medium', re: /timeout: abandoning waiting \d+ms for (ack|response)|was abandoned waiting for (ack|response)|reason=ABANDONED_WAITING/,
      title: 'Commands to a hub timed out', what: 'The hub took too long to answer a command. One or two can be harmless; many in a row mean a bad link.',
      causes: ['Loose USB or RS-485 cable', 'Electrical noise or static', 'Hub rebooting or low power'], fixes: CABLE_FIX },
    { id: 'usb-bulk', cat: 'hub', score: 40, conf: 'medium', re: /bulkTransfer\(\) error|ACTION_USB_DEVICE_DETACHED:/,
      title: 'USB device error or unplug', what: 'Android reported a USB read error or a USB device disappearing (hub or camera).',
      causes: ['Loose USB cable or port', 'Static discharge', 'Someone unplugged it (normal if you were working on the robot)'], fixes: CABLE_FIX },
    { id: 'net-timeout', cat: 'wifi', score: 20, conf: 'low', re: /exception SocketTimeoutException[^:]*: no packet received|exception (IOException|SocketException)[^:]*: exception sending datagram|Peer connection lost|Lost connection while main event loop not active/,
      title: 'Network hiccup between Driver Station and robot', what: 'Packets were not arriving or could not be sent. Common when idle; it matters if it lines up with your robot stopping.',
      causes: ['Wi-Fi interference', 'Driver Station app closed or asleep', 'Robot restarting'], fixes: ['Check the Wi-Fi channel', 'Keep the Driver Station awake and charged'] },
    { id: 'i2c', cat: 'sensor', score: 35, conf: 'medium', re: /readStatusQuery: cbExpected=\d+ cbRead=0|reason=I2C_|Error communicating with I2C|IMU initialization failed|retrying IMU initialization|unexpected chip: expected/,
      title: 'I2C sensor not answering', what: 'An I2C sensor (IMU, color, distance) failed to reply. Readings can be zero or stale.',
      causes: ['Sensor cable loose or plugged into a different bus than configured', 'Sensor type in the configuration does not match the real part', 'Static damage to the I2C port'], fixes: ['Reseat or replace the sensor cable', 'Check the port and sensor type in the configuration', 'Try another I2C port; protect against static'] },
    { id: 'camera-error', cat: 'camera', score: 42, conf: 'medium', re: /getStreamControl\(\) failed|exception starting capture|camera reports error|Failed to initialize Vuforia/,
      title: 'Camera or vision failed to start', what: 'The camera stream could not be set up.',
      causes: ['Resolution or format the camera does not support', 'Camera already in use', 'USB problem'], fixes: ['Use a resolution your camera supports', 'Restart the robot with the camera plugged in', 'Close other vision portals before opening a new one'] },
    { id: 'emergency', cat: 'other', score: 60, conf: 'medium', re: /EventLoopManager state is EMERGENCY_STOP|Robot Status: EMERGENCY STOP/,
      title: 'Robot went into Emergency Stop', what: 'The Robot Controller halted everything. This follows another error; look for the crash or hardware problem next to it.',
      causes: ['An uncaught error in code', 'A serious hardware error'], fixes: ['Fix the error shown near this time, then Restart Robot'] },
    { id: 'internal-error', cat: 'other', score: 30, conf: 'medium', re: /Robot Status: stopped, internal error/,
      title: 'Robot Controller stopped with an internal error', what: 'The robot software stopped itself.', causes: ['A hardware or software error just before this line'], fixes: ['Read the lines above it, then Restart Robot; update the apps and hub firmware'] }
  ];

  g.RD_CATS = CATS;
  g.RD_PATTERNS = P;
})(typeof self !== 'undefined' ? self : this);
