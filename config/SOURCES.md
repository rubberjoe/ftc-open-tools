# Sources for the configuration format

Primary source: the FTC SDK 12.0.0 source jars published on Maven as `org.firstinspires.ftc:RobotCore`, `:Hardware` and `:FtcCommon` (the same code as https://github.com/FIRST-Tech-Challenge/FtcRobotController builds against).

| What | Where |
| --- | --- |
| Element layout, attributes (`name`, `port`, `bus`, `serialNumber`, `parentModuleAddress`, `autoOpen`) | `WriteXMLFileHandler`, `ReadXMLFileHandler`, `DeviceConfiguration`, `LynxI2cDeviceConfiguration`, `LynxUsbDeviceConfiguration`, `LynxModuleConfiguration`, `ServoHubConfiguration`, `WebcamConfiguration` |
| Root `type="FirstInspires-FTC"`, `.xml` extension | `RobotConfigFileManager` |
| Folder `/sdcard/FIRST/` | `AppUtil.CONFIG_FILES_DIR` |
| Port counts, Control Hub module address 173, `(embedded)` serial | `LynxConstants`, `SerialNumber` |
| Device XML tags | `@DeviceProperties(xmlTag=...)` on each device class |
| I2C addresses | the address constants in each driver class (`Rev2mDistanceSensor`/`VL53L0X`, `BroadcomColorSensor`, `GoBildaPinpointDriver`, `SparkFunOTOS`, `HuskyLens`, etc.) |
| Duplicate names rejected on save | `WriteXMLFileHandler.toXml` (`DuplicateNameException`) |

Other sources:
- REV I2C page (devices on one bus need different addresses; built-in IMU is on bus 0): https://docs.revrobotics.com/duo-control/sensors/i2c
- REV digital sensors (the Touch Sensor uses the n+1 channel, so odd ports): https://docs.revrobotics.com/duo-control/sensors/digital

Limits: Generated XML has been checked against the SDK source and by round-tripping it through this tool, not by loading it on a physical hub. Unknown device types are preserved as they were. Ethernet devices and legacy controllers are passed through unchanged.
