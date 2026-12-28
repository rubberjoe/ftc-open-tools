/* CONSTRUCTED EXAMPLE. Not a real robot's log. The team names, times and values are made up;
   the line formats and SDK messages follow the real ones listed in PATTERNS.md. */
window.RD_SAMPLE = (function () {
  var out = [];
  function l(time, tid, lvl, tag, msg) { out.push('03-14 ' + time + '  4120  ' + tid + ' ' + lvl + ' ' + tag + (tag.length < 8 ? '        '.slice(tag.length) : '') + ': ' + msg); }
  function volts(min, sec, v) { l(min + ':' + sec + '.000', 4301, 'D', 'RobotCore', 'Battery: ' + v.toFixed(2)); }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function start(clock, match, name, run) {
    l(clock + '.100', 4200, 'V', 'Robocol', 'received command: CMD_INIT_OP_MODE(1' + match + '01) ' + name);
    l(clock + '.120', 4201, 'I', 'RobotCore', '******************** START - OPMODE ' + name + ' ********************');
    l(clock + '.130', 4301, 'I', 'RobotCore', 'Attempting to switch to op mode ' + name);
    l(run + '.000', 4200, 'V', 'Robocol', 'received command: CMD_RUN_OP_MODE(1' + match + '02) ' + name);
  }
  function stop(clock, match, name) {
    l(clock, 4201, 'I', 'RobotCore', '******************** STOP - OPMODE /storage/emulated/0/FIRST/matchlogs/Match-' + match + '-' + name + '.txt ********************');
  }
  var i;

  // Match 1: brownout, then a hub power loss
  start('10:02:05', 1, 'Blue Auto', '10:02:20');
  for (i = 0; i <= 28; i += 4) volts('10:02', p2(21 + i), 12.9 - i * 0.02);
  stop('10:02:50.400', 1, 'Blue Auto');
  start('10:03:00', 1, 'Main TeleOp', '10:03:05');
  var v = [12.4, 12.1, 11.8, 11.9, 11.2, 10.6, 10.9, 9.8, 9.1, 8.4];
  for (i = 0; i < v.length; i++) volts('10:03', p2(8 + i * 5), v[i]);
  volts('10:03', '55', 6.9);
  l('10:03:55.210', 4310, 'W', 'RobotCore', 'Expansion Hub 2 currently has a battery too low to run motors and servos.');
  l('10:03:56.840', 4310, 'W', 'HubPowerCycle', 'Expansion Hub 2 regained power after a complete power loss. A user OpMode was running, so unexpected behavior may occur.');
  volts('10:04', '03', 10.2);
  stop('10:04:12.000', 1, 'Main TeleOp');

  // Match 2: code crash
  start('10:31:10', 2, 'Red Auto', '10:31:25');
  volts('10:31', '26', 13.1);
  l('10:31:31.447', 4301, 'E', 'EventLoopManager', 'Event loop threw an exception');
  l('10:31:31.448', 4301, 'E', 'EventLoopManager', 'java.lang.NullPointerException: Attempt to invoke virtual method on a null object reference');
  l('10:31:31.449', 4301, 'E', 'EventLoopManager', '\tat org.firstinspires.ftc.teamcode.subsystems.Lift.goTo(Lift.java:42)');
  l('10:31:31.449', 4301, 'E', 'EventLoopManager', '\tat org.firstinspires.ftc.teamcode.RedAuto.loop(RedAuto.java:87)');
  l('10:31:31.450', 4301, 'E', 'EventLoopManager', '\tat com.qualcomm.robotcore.eventloop.opmode.OpModeManagerImpl.runActiveOpMode(OpModeManagerImpl.java:1)');
  l('10:31:31.460', 4301, 'V', 'RobotCore', 'EventLoopManager state is EMERGENCY_STOP');
  l('10:31:31.461', 4301, 'V', 'RobotCore', 'Robot Status: EMERGENCY STOP');
  l('10:31:31.470', 4301, 'D', 'RobotCore', 'system telemetry: key=$System$Error$ msg="User code threw an uncaught exception: NullPointerException - Attempt to invoke virtual method on a null object reference"');
  stop('10:31:31.900', 2, 'Red Auto');

  // Match 3: hub link trouble and lost Driver Station connection
  start('11:14:02', 3, 'Main TeleOp', '11:14:10');
  volts('11:14', '12', 12.8);
  l('11:14:41.560', 4310, 'E', 'RobotCore', 'timeout: abandoning waiting 250ms for response: cmd=LynxGetMotorEncoderPositionCommand mod=3 msg#=110');
  l('11:14:41.561', 4310, 'E', 'RobotCore', 'Marking module #3 as unresponsive until we receive some data back');
  l('11:14:41.561', 4310, 'W', 'RobotCore', 'Expansion Hub 3 is currently unresponsive.');
  l('11:14:41.567', 4320, 'V', 'LynxModule', 'REV Hub #3 has reconnected');
  volts('11:14', '50', 12.5);
  l('11:15:18.671', 4330, 'E', 'Robocol', 'exception SocketTimeoutException(Receive timed out): no packet received [java.net.PlainDatagramSocketImpl.receive0(Native Method)]');
  l('11:15:20.393', 4340, 'V', 'NetworkConnectionHandler', 'Peer connection lost');
  l('11:15:20.394', 4340, 'I', 'RobotCore', 'Lost connection while running op mode: Main TeleOp');
  stop('11:15:20.400', 3, 'Main TeleOp');
  return out.join('\n') + '\n';
})();
