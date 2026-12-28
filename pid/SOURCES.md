# PID Playground notes

The simulator is a teaching model, not a measured one. All physical constants (motor torque and speed, inertia, arm mass, friction, battery sag) are made up to be plausible, and the hints are rules of thumb. Gains found here are not expected to work unchanged on a real robot.

The Java snippet uses only `ElapsedTime`, `Range`, `DcMotorEx.getVelocity()` / `getCurrentPosition()`, the SDK `IMU` yaw and `AngleUnit.normalizeDegrees`.
