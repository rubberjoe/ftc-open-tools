/* Hardware Config Studio. XML format follows the FTC SDK 12.0.0 reader/writer (see SOURCES.md). */
(function () {
'use strict';
const KEY = 'ftcot-config-v1';
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* tag: [flavor, label, java class, import, 7-bit I2C address] */
const SDK = 'com.qualcomm.robotcore.hardware.', HW = 'com.qualcomm.hardware.';
const TYPES = {};
function T(tag, flavor, label, cls, imp, addr) { TYPES[tag] = { tag, flavor, label, cls, imp, addr }; }
[['goBILDA5201SeriesMotor', 'goBILDA 5201 series'], ['goBILDA5202SeriesMotor', 'goBILDA 5202/3/4 series'],
 ['RevRoboticsUltraplanetaryHDHexMotor', 'REV UltraPlanetary HD Hex'], ['RevRobotics20HDHexMotor', 'REV HD Hex 20:1'],
 ['RevRobotics40HDHexMotor', 'REV HD Hex 40:1'], ['RevRoboticsCoreHexMotor', 'REV Core Hex'], ['NeveRest20Gearmotor', 'NeveRest 20'],
 ['NeveRest40Gearmotor', 'NeveRest 40'], ['NeveRest60Gearmotor', 'NeveRest 60'], ['NeveRest3.7v1Gearmotor', 'NeveRest 3.7 v1'],
 ['TetrixMotor', 'Tetrix motor'], ['Matrix12vMotor', 'Matrix 12V motor'], ['StudicaMaverick', 'Studica Maverick'], ['Motor', 'Unspecified motor']]
  .forEach(m => T(m[0], 'motor', m[1], 'DcMotorEx', SDK + 'DcMotorEx'));
T('Servo', 'servo', 'Servo', 'Servo', SDK + 'Servo');
T('ServoFullRange', 'servo', 'Servo (full range)', 'Servo', SDK + 'Servo');
T('ContinuousRotationServo', 'servo', 'Continuous rotation servo', 'CRServo', SDK + 'CRServo');
T('RevSPARKMini', 'servo', 'REV SPARKmini controller', 'DcMotorSimple', SDK + 'DcMotorSimple');
T('RevBlinkinLedDriver', 'servo', 'REV Blinkin LED driver', 'RevBlinkinLedDriver', HW + 'rev.RevBlinkinLedDriver');
T('RevColorSensorV3', 'i2c', 'REV Color Sensor V3', 'NormalizedColorSensor', SDK + 'NormalizedColorSensor', 0x52);
T('REV_VL53L0X_RANGE_SENSOR', 'i2c', 'REV 2m Distance Sensor', 'DistanceSensor', SDK + 'DistanceSensor', 0x29);
T('LynxColorSensor', 'i2c', 'REV Color/Range Sensor (older)', 'ColorSensor', SDK + 'ColorSensor');
T('goBILDAPinpoint', 'i2c', 'goBILDA Pinpoint', 'GoBildaPinpointDriver', HW + 'gobilda.GoBildaPinpointDriver', 0x31);
T('SparkFunOTOS', 'i2c', 'SparkFun OTOS', 'SparkFunOTOS', HW + 'sparkfun.SparkFunOTOS', 0x17);
T('HuskyLens', 'i2c', 'HuskyLens', 'HuskyLens', HW + 'dfrobot.HuskyLens', 0x32);
T('ControlHubImuBHI260AP', 'i2c', 'Built-in IMU (BHI260AP)', 'IMU', SDK + 'IMU', 0x28);
T('LynxEmbeddedIMU', 'i2c', 'Built-in IMU (BNO055)', 'IMU', SDK + 'IMU', 0x28);
T('AdafruitBNO055IMU', 'i2c', 'Adafruit BNO055 IMU', 'IMU', SDK + 'IMU', 0x28);
T('RevExternalImu', 'i2c', 'REV 9-axis IMU', 'IMU', SDK + 'IMU');
T('AndyMarkIMU', 'i2c', 'AndyMark 9-axis IMU', 'IMU', SDK + 'IMU');
T('AndyMarkColor', 'i2c', 'AndyMark color sensor', 'ColorSensor', SDK + 'ColorSensor', 0x39);
T('AndyMarkTOF', 'i2c', 'AndyMark TOF lidar', 'DistanceSensor', SDK + 'DistanceSensor', 0x29);
T('KauaiLabsNavxMicro', 'i2c', 'navX Micro', 'NavxMicroNavigationSensor', HW + 'kauailabs.NavxMicroNavigationSensor', 0x32);
T('ModernRoboticsI2cRangeSensor', 'i2c', 'MR range sensor', 'DistanceSensor', SDK + 'DistanceSensor', 0x14);
T('ModernRoboticsI2cCompassSensor', 'i2c', 'MR compass', 'CompassSensor', SDK + 'CompassSensor', 0x12);
T('OctoQuadFTC', 'i2c', 'OctoQuad', 'OctoQuad', HW + 'digitalchickenlabs.OctoQuad', 0x30);
T('QWIIC_LED_STICK', 'i2c', 'SparkFun LED stick', 'SparkFunLEDStick', HW + 'sparkfun.SparkFunLEDStick', 0x23);
T('RevTouchSensor', 'digital', 'REV Touch Sensor', 'TouchSensor', SDK + 'TouchSensor');
T('DigitalDevice', 'digital', 'Digital device', 'DigitalChannel', SDK + 'DigitalChannel');
T('Led', 'digital', 'LED', 'LED', SDK + 'LED');
T('AnalogInput', 'analog', 'Analog input', 'AnalogInput', SDK + 'AnalogInput');
T('OpticalDistanceSensor', 'analog', 'Optical distance sensor', 'OpticalDistanceSensor', SDK + 'OpticalDistanceSensor');
T('ModernRoboticsAnalogTouchSensor', 'analog', 'MR analog touch sensor', 'TouchSensor', SDK + 'TouchSensor');

const PORTS = { motor: 4, servo: 6, analog: 4, digital: 8 };
const GROUPS = [['motor', 'motors', 'Motor ports'], ['servo', 'servos', 'Servo ports'], ['digital', 'digital', 'Digital ports'], ['analog', 'analog', 'Analog ports']];
const empty = n => Array.from({ length: n }, () => null);
function newHub(kind, address, name) {
  const h = { kind, address, name, servos: empty(6), other: [] };
  if (kind !== 'servohub') Object.assign(h, { motors: empty(4), digital: empty(8), analog: empty(4), i2c: [[], [], [], []] });
  return h;
}
function newRobot() {
  const c = newHub('control', 173, 'Control Hub');
  return { name: 'MyRobot', portals: [{ name: 'Control Hub Portal', serial: '(embedded)', parent: 173 }], hubs: [Object.assign(c, { portal: 0 })], webcams: [], raw: [] };
}
function sample() {
  const r = newRobot(); r.name = 'SampleBot';
  const c = r.hubs[0], d = (type, name) => ({ type, name });
  c.motors = [d('goBILDA5202SeriesMotor', 'leftFront'), d('goBILDA5202SeriesMotor', 'rightFront'), d('goBILDA5202SeriesMotor', 'leftBack'), d('goBILDA5202SeriesMotor', 'rightBack')];
  c.servos[0] = d('Servo', 'claw'); c.servos[1] = d('ContinuousRotationServo', 'intakeSpin');
  c.i2c[0] = [d('ControlHubImuBHI260AP', 'imu')]; c.i2c[1] = [d('goBILDAPinpoint', 'pinpoint')];
  c.i2c[2] = [d('RevColorSensorV3', 'colorSensor')];
  c.digital[1] = d('RevTouchSensor', 'armLimit'); c.analog[0] = d('AnalogInput', 'armPot');
  const e = Object.assign(newHub('expansion', 2, 'Expansion Hub 2'), { portal: 0 });
  e.motors[0] = d('RevRoboticsUltraplanetaryHDHexMotor', 'arm'); e.motors[1] = d('goBILDA5202SeriesMotor', 'flywheel');
  e.servos[0] = d('Servo', 'wrist'); e.i2c[1] = [d('REV_VL53L0X_RANGE_SENSOR', 'frontDistance')];
  r.hubs.push(e); r.webcams.push({ name: 'Webcam 1', serial: 'SAMPLE123' });
  return r;
}

/* ---------- XML ---------- */
function parseXml(text) {
  const doc = new DOMParser().parseFromString(text.trim(), 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('That is not valid XML.');
  const root = doc.documentElement;
  if (root.tagName !== 'Robot') throw new Error('Not an FTC configuration: the outer element must be <Robot>.');
  const r = { name: 'Imported', portals: [], hubs: [], webcams: [], raw: [], notes: [] };
  const ser = n => new XMLSerializer().serializeToString(n).replace(/ xmlns="[^"]*"/g, '');
  const num = (el, a) => { const v = el.getAttribute(a); return v == null || v === '' ? -1 : Number(v); };
  for (const el of root.children) {
    if (el.tagName === 'LynxUsbDevice') {
      const pi = r.portals.push({ name: el.getAttribute('name') || '', serial: el.getAttribute('serialNumber') || '', parent: num(el, 'parentModuleAddress') }) - 1;
      for (const m of el.children) {
        if (m.tagName !== 'LynxModule' && m.tagName !== 'ServoHub') { r.raw.push(ser(m)); r.notes.push('Kept unrecognised <' + m.tagName + '> inside a portal (not written back).'); continue; }
        const address = num(m, 'port');
        const embedded = r.portals[pi].serial === '(embedded)' && (address === 173 || address === r.portals[pi].parent);
        const kind = m.tagName === 'ServoHub' ? 'servohub' : embedded ? 'control' : 'expansion';
        const h = Object.assign(newHub(kind, address, m.getAttribute('name') || ''), { portal: pi });
        for (const d of m.children) {
          const tag = d.tagName, port = num(d, 'port'), t = TYPES[tag];
          const dev = { type: tag, name: d.getAttribute('name') || '' };
          const bus = d.hasAttribute('bus') ? num(d, 'bus') : null;
          const flavor = t ? t.flavor : bus != null ? 'i2c' : null;
          if (flavor === 'i2c' && h.i2c) { const b = bus == null ? port : bus; if (b >= 0 && b < 4) { h.i2c[b].push(dev); continue; } }
          if (flavor && flavor !== 'i2c') { const list = h[GROUPS.find(g => g[0] === flavor)[1]]; if (list && port >= 0 && port < list.length && !list[port]) { list[port] = dev; continue; } }
          h.other.push({ type: tag, name: dev.name, port, xml: ser(d) });
          r.notes.push('"' + dev.name + '" (' + tag + ', port ' + port + ') is kept as-is: unknown type or port already used.');
        }
        r.hubs.push(h);
      }
    } else if (el.tagName === 'Webcam') {
      r.webcams.push({ name: el.getAttribute('name') || '', serial: el.getAttribute('serialNumber') || '', autoOpen: el.getAttribute('autoOpen') === 'true' });
    } else {
      r.raw.push(ser(el)); r.notes.push('Kept <' + el.tagName + ' name="' + (el.getAttribute('name') || '') + '"> unchanged (not editable here).');
    }
  }
  if (!r.hubs.length && !r.webcams.length && !r.raw.length) throw new Error('No hubs or devices found in that file.');
  return r;
}

function toXml(r) {
  const a = o => Object.entries(o).map(([k, v]) => ' ' + k + '="' + esc(v) + '"').join('');
  const line = (depth, tag, attrs) => '    '.repeat(depth) + '<' + tag + a(attrs) + ' />';
  const out = ["<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>", '<Robot type="FirstInspires-FTC">'];
  r.webcams.forEach(w => {
    if (!w.serial) { out.push('    <!-- Webcam "' + esc(w.name).replace(/--/g, '- -') + '" left out: no serial number. Add it on the robot with Configure Robot, Scan. -->'); return; }
    const at = { name: w.name, serialNumber: w.serial }; if (w.autoOpen) at.autoOpen = 'true';
    out.push(line(1, 'Webcam', at));
  });
  r.portals.forEach((p, pi) => {
    const hubs = r.hubs.filter(h => h.portal === pi);
    if (!hubs.length) return;
    out.push('    <LynxUsbDevice' + a({ name: p.name, serialNumber: p.serial, parentModuleAddress: p.parent }) + '>');
    hubs.forEach(h => {
      const tag = h.kind === 'servohub' ? 'ServoHub' : 'LynxModule';
      out.push('        <' + tag + a({ name: h.name, port: h.address }) + '>');
      const slots = k => (h[k] || []).forEach((d, i) => { if (d) out.push(line(3, d.type, { name: d.name, port: i })); });
      slots('motors'); slots('servos'); slots('analog');
      h.other.forEach(o => out.push('            ' + o.xml));
      slots('digital');
      (h.i2c || []).forEach((list, bus) => list.forEach((d, i) => out.push(line(3, d.type, { name: d.name, port: i, bus }))));
      out.push('        </' + tag + '>');
    });
    out.push('    </LynxUsbDevice>');
  });
  r.raw.forEach(x => out.push('    ' + x));
  out.push('</Robot>', '');
  return out.join('\n');
}

/* ---------- devices, checks ---------- */
function devices(r) {
  const out = [];
  r.hubs.forEach((h, hi) => {
    GROUPS.forEach(([f, key]) => (h[key] || []).forEach((d, i) => { if (d) out.push({ d, h, hi, flavor: f, port: i, where: h.name + ' ' + f + ' ' + i }); }));
    (h.i2c || []).forEach((l, bus) => l.forEach((d, i) => out.push({ d, h, hi, flavor: 'i2c', port: bus, idx: i, where: h.name + ' I2C bus ' + bus })));
    h.other.forEach(o => out.push({ d: o, h, hi, flavor: 'other', port: o.port, where: h.name + ' port ' + o.port }));
  });
  r.webcams.forEach(w => out.push({ d: { type: 'Webcam', name: w.name }, flavor: 'webcam', where: 'USB' }));
  return out;
}
function check(r) {
  const res = [], add = (level, msg) => res.push({ level, msg });
  const devs = devices(r), seen = {};
  const named = devs.map(x => [x.d.name, x.where]).concat(r.hubs.map(h => [h.name, 'hub']), r.portals.map(p => [p.name, 'portal']));
  named.forEach(([n, w]) => { (seen[n] = seen[n] || []).push(w); });
  Object.entries(seen).forEach(([n, w]) => { if (n && w.length > 1) add('error', 'Duplicate name "' + n + '" (' + w.join(', ') + '). The SDK refuses to save duplicate names.'); });
  devs.forEach(x => {
    const n = x.d.name;
    if (!n.trim()) add('error', 'A device on ' + x.where + ' has no name.');
    else if (n !== n.trim()) add('error', '"' + n + '" on ' + x.where + ' starts or ends with a space. Code will not find it unless it matches exactly.');
    else if (x.flavor !== 'webcam' && /[^A-Za-z0-9_]/.test(n)) add('warn', '"' + n + '" has spaces or symbols. It works only if typed exactly the same in code.');
    if (x.flavor !== 'webcam' && x.flavor !== 'other' && !TYPES[x.d.type]) add('warn', 'Unknown device type "' + x.d.type + '" (' + n + ') is kept as-is.');
    if (x.d.type === 'RevTouchSensor' && x.port % 2 === 0) add('warn', n + ': the REV Touch Sensor signals on the second (n+1) channel, so configure it on an odd digital port.');
  });
  const names = {}; devs.forEach(x => { const k = x.d.name.trim().toLowerCase(); (names[k] = names[k] || new Set()).add(x.d.name); });
  Object.values(names).forEach(s => { if (s.size > 1) add('warn', 'Names differ only by capitals or spaces: ' + [...s].map(n => '"' + n + '"').join(', ') + '.'); });
  r.hubs.forEach(h => {
    (h.i2c || []).forEach((list, bus) => {
      const by = {};
      list.forEach(d => { const t = TYPES[d.type]; if (t && t.addr != null) (by[t.addr] = by[t.addr] || []).push(d.name); else if (list.length > 1) add('info', h.name + ' I2C bus ' + bus + ': address of "' + d.name + '" is not in this tool, so conflicts with it are not checked.'); });
      Object.entries(by).forEach(([ad, l]) => { if (l.length > 1) add('error', h.name + ' I2C bus ' + bus + ': ' + l.join(' and ') + ' share address 0x' + (+ad).toString(16) + '. Move one to another bus.'); });
      const builtIn = list.some(d => /^(ControlHubImuBHI260AP|LynxEmbeddedIMU)$/.test(d.type));
      if (h.kind === 'control' && bus === 0 && !builtIn && by[0x28]) add('error', by[0x28].join(', ') + ' uses address 0x28 on Control Hub bus 0, where the built-in IMU sits. Move it to another bus.');
    });
  });
  const raws = r.hubs.flatMap(h => h.other.map(o => h.name + ':' + o.port));
  if (raws.length) add('info', 'Some devices are kept exactly as imported and are not port-checked: ' + raws.join(', ') + '.');
  r.webcams.forEach(w => { if (!w.serial) add('info', 'Webcam "' + w.name + '" has no serial number, so it is left out of the XML. Scan for it on the robot.'); });
  r.hubs.forEach(h => {
    const free = GROUPS.filter(g => h[g[1]]).map(([f, k]) => { const l = h[k].map((d, i) => d ? null : i).filter(i => i !== null); return l.length ? f + ' ' + l.join(',') : null; }).filter(Boolean);
    const bus = (h.i2c || []).map((l, i) => l.length ? null : i).filter(i => i !== null);
    if (bus.length) free.push('I2C bus ' + bus.join(','));
    if (free.length) add('info', h.name + ' unused ports: ' + free.join('; ') + '.');
  });
  return res;
}

/* ---------- Java ---------- */
const JAVA_WORDS = new Set('abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false null var hardwareMap init'.split(' '));
const jstr = s => '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
function ident(name, used) {
  const parts = name.split(/[^A-Za-z0-9_]+/).filter(Boolean);
  let id = parts.map((p, i) => i ? p[0].toUpperCase() + p.slice(1) : p[0].toLowerCase() + p.slice(1)).join('') || 'device';
  if (/^\d/.test(id) || JAVA_WORDS.has(id)) id = 'dev' + id[0].toUpperCase() + id.slice(1);
  let out = id, n = 2; while (used.has(out)) out = id + n++; used.add(out); return out;
}
function toJava(r, opt) {
  const cls = (r.name.split(/[^A-Za-z0-9]+/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join('') || 'Robot').replace(/^\d/, 'R$&') + 'Hardware';
  const used = new Set(), imports = new Set(['com.qualcomm.robotcore.hardware.HardwareMap']), fields = [], init = [];
  devices(r).forEach(x => {
    let t = TYPES[x.d.type];
    if (x.d.type === 'Webcam') t = { cls: 'WebcamName', imp: 'org.firstinspires.ftc.robotcore.external.hardware.camera.WebcamName' };
    if (!t) { init.push('', '        // TODO ' + x.where + ': ' + jstr(x.d.name) + ' has type ' + x.d.type + '. Add its driver class here.'); return; }
    const v = ident(x.d.name, used);
    imports.add(t.imp);
    fields.push('    public ' + t.cls + ' ' + v + '; // ' + x.where.replace(/[\r\n\\]/g, ' '));
    init.push('        ' + v + ' = hardwareMap.get(' + t.cls + '.class, ' + jstr(x.d.name) + ');');
    if (t.flavor === 'motor' && opt.stubs) {
      imports.add(SDK + 'DcMotor'); imports.add(SDK + 'DcMotorSimple');
      init.push('        ' + v + '.setDirection(DcMotorSimple.Direction.FORWARD); // flip to REVERSE if it runs backward',
        '        ' + v + '.setMode(DcMotor.RunMode.RUN_WITHOUT_ENCODER);',
        '        ' + v + '.setZeroPowerBehavior(DcMotor.ZeroPowerBehavior.BRAKE);', '');
    }
  });
  const body = init.join('\n').replace(/\n+$/, '');
  return ['package org.firstinspires.ftc.teamcode;', '', ...[...imports].sort().map(i => 'import ' + i + ';'), '',
    '/** Generated by FTC Open Tools, Hardware Config Studio. Config name: ' + r.name.replace(/\*\/|[\r\n\\]/g, ' ') + ' */',
    'public class ' + cls + ' {', fields.join('\n'), '', '    public void init(HardwareMap hardwareMap) {', body.replace(/^\n+/, ''), '    }', '}', ''].join('\n');
}

/* ---------- state and UI ---------- */
let robot, tab = 'build';
try { robot = JSON.parse(localStorage.getItem(KEY)); } catch (e) { robot = null; }
if (!robot || !robot.hubs) robot = newRobot();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(robot)); } catch (e) { say('Could not save in this browser. Export the project to keep it.', true); } };
function say(msg, err) { const s = $('#msg'); s.textContent = msg; s.hidden = !msg; s.className = 'status' + (err ? ' error' : ''); }

function select(flavor, value, id, label) {
  const opts = Object.values(TYPES).filter(t => t.flavor === flavor).map(t => '<option value="' + esc(t.tag) + '"' + (t.tag === value ? ' selected' : '') + '>' + esc(t.label) + '</option>');
  if (value && !(TYPES[value] && TYPES[value].flavor === flavor)) opts.push('<option selected value="' + esc(value) + '">' + esc(value) + ' (custom)</option>');
  return '<select data-type="' + id + '" aria-label="' + esc(label) + ' device type"><option value="">(empty)</option>' + opts.join('') + '</select>';
}
function portRow(num, flavor, d, id, label) {
  return '<div class="port"><span class="pn">' + num + '</span>' + select(flavor, d ? d.type : '', id, label) +
    '<input data-name="' + id + '" aria-label="' + esc(label) + ' name" placeholder="name in code" value="' + esc(d ? d.name : '') + '"' + (d ? '' : ' disabled') + ' autocapitalize="off" spellcheck="false"></div>';
}
function renderBuild() {
  const kinds = { control: 'Control Hub', expansion: 'Expansion Hub', servohub: 'Servo Hub' };
  $('#hubs').innerHTML = robot.hubs.map((h, hi) => {
    let html = '<section class="card hub"><div class="hubhead"><h2>' + kinds[h.kind] + '</h2><div><label for="hn' + hi + '">Name</label><input id="hn' + hi + '" data-hub="' + hi + '" value="' + esc(h.name) + '"></div>' +
      (h.kind === 'control' ? '' : '<div class="addr"><label for="ha' + hi + '">Address</label><input id="ha' + hi + '" type="number" min="1" max="10" data-addr="' + hi + '" value="' + h.address + '"></div><button class="btn small" data-delhub="' + hi + '">Remove hub</button>') + '</div><div class="groups">';
    GROUPS.forEach(([f, k, title]) => { if (h[k]) html += '<fieldset><legend>' + title + '</legend>' + h[k].map((d, i) => portRow(i, f, d, hi + ':' + k + ':' + i, h.name + ' ' + f + ' port ' + i)).join('') + '</fieldset>'; });
    if (h.i2c) html += '<fieldset><legend>I2C buses</legend>' + h.i2c.map((l, b) => l.map((d, i) => portRow(b, 'i2c', d, hi + ':i2c:' + b + ':' + i, h.name + ' I2C bus ' + b)).join('') +
      portRow(b, 'i2c', null, hi + ':i2c:' + b + ':' + l.length, h.name + ' I2C bus ' + b + (l.length ? ' extra device' : ''))).join('') + '</fieldset>';
    if (h.other.length) html += '<fieldset><legend>Kept as imported</legend>' + h.other.map(o => '<p class="note">Port ' + o.port + ': ' + esc(o.name) + ' (' + esc(o.type) + ')</p>').join('') + '</fieldset>';
    return html + '</div></section>';
  }).join('');
  $('#cams').innerHTML = robot.webcams.map((w, i) => '<div class="cam"><div><label for="cn' + i + '">Webcam name</label><input id="cn' + i + '" data-cam="name:' + i + '" value="' + esc(w.name) + '"></div><div><label for="cs' + i + '">Serial number (optional)</label><input id="cs' + i + '" data-cam="serial:' + i + '" value="' + esc(w.serial) + '"></div><button class="btn small" data-delcam="' + i + '">Remove</button></div>').join('') || '<p class="note">No webcams.</p>';
}
function labelsHtml() {
  const row = (a, d) => '<tr><th scope="row">' + a + '</th><td>' + (d ? '<b>' + esc(d.name) + '</b><br><span>' + esc((TYPES[d.type] || {}).label || d.type) + '</span>' : '<span>empty</span>') + '</td></tr>';
  return robot.hubs.map(h => {
    let rows = '';
    GROUPS.forEach(([f, k]) => (h[k] || []).forEach((d, i) => { if (d || f === 'motor' || f === 'servo') rows += row(f[0].toUpperCase() + f.slice(1) + ' ' + i, d); }));
    (h.i2c || []).forEach((l, b) => l.forEach(d => { rows += row('I2C ' + b, d); }));
    h.other.forEach(o => { rows += row('Port ' + o.port, o); });
    return '<div class="label"><h3>' + esc(robot.name) + ' · ' + esc(h.name) + '</h3><table><tbody>' + rows + '</tbody></table></div>';
  }).join('');
}
function renderOutputs() {
  const res = check(robot), count = l => res.filter(x => x.level === l).length;
  const icon = { error: 'Problem', warn: 'Warning', info: 'Note' };
  $('#summary').innerHTML = '<span class="chip ' + (count('error') ? 'bad' : 'good') + '">' + count('error') + ' problems</span> <span class="chip ' + (count('warn') ? 'gold' : '') + '">' + count('warn') + ' warnings</span> <span class="chip">' + devices(robot).length + ' devices</span>';
  $('#checks').innerHTML = res.length ? res.map(x => '<li class="' + x.level + '"><b>' + icon[x.level] + ':</b> ' + esc(x.msg) + '</li>').join('') : '<li>No problems found.</li>';
  if (tab === 'java') $('#java').textContent = toJava(robot, { stubs: $('#stubs').checked });
  if (tab === 'xml') $('#xml').textContent = toXml(robot);
  if (tab === 'labels') {
    $('#labels').innerHTML = labelsHtml();
    $('#checklist').innerHTML = devices(robot).map(x => '<li><label><input type="checkbox"> <span><b>' + esc(x.d.name) + '</b> is plugged into ' + esc(x.where) + ' and labeled at both ends</span></label></li>').join('') || '<li>No devices yet.</li>';
  }
}
function render() { $('#rname').value = robot.name; renderBuild(); renderOutputs(); save(); }

function setDevice(id, type) {
  const p = id.split(':'), h = robot.hubs[+p[0]];
  if (p[1] === 'i2c') { const l = h.i2c[+p[2]], i = +p[3]; if (!type) l.splice(i, 1); else l[i] = { type, name: l[i] ? l[i].name : autoName(type) }; }
  else { const l = h[p[1]], i = +p[2]; l[i] = type ? { type, name: l[i] ? l[i].name : autoName(type) } : null; }
}
function autoName(type) {
  const f = (TYPES[type] || {}).flavor, base = type.includes('IMU') || type.includes('Imu') ? 'imu' : f === 'i2c' ? 'sensor' : f || 'device';
  const have = new Set(devices(robot).map(x => x.d.name));
  if (base === 'imu' && !have.has('imu')) return 'imu';
  let n = 1; while (have.has(base + n)) n++; return base + n;
}
function nameTarget(id) { const p = id.split(':'), h = robot.hubs[+p[0]]; return p[1] === 'i2c' ? h.i2c[+p[2]][+p[3]] : h[p[1]][+p[2]]; }

document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.type) { const id = t.dataset.type; setDevice(id, t.value); render(); const el = document.querySelector('[data-type="' + id + '"]'); if (el) el.focus(); }
  else if (t.id === 'stubs') renderOutputs();
});
document.addEventListener('input', e => {
  const t = e.target, d = t.dataset;
  if (d.name) nameTarget(d.name).name = t.value;
  else if (d.hub !== undefined) robot.hubs[+d.hub].name = t.value;
  else if (d.addr !== undefined) robot.hubs[+d.addr].address = +t.value || 1;
  else if (d.cam) { const [k, i] = d.cam.split(':'); robot.webcams[+i][k] = t.value; }
  else if (t.id === 'rname') robot.name = t.value;
  else return;
  renderOutputs(); save();
});
function load(r, msg) { robot = r; render(); say(msg + (r.notes && r.notes.length ? ' ' + r.notes.join(' ') : '')); }
function importText(text, fileName) {
  try {
    let r;
    if (text.trim()[0] === '{') { r = JSON.parse(text); if (!Array.isArray(r.hubs) || !Array.isArray(r.portals)) throw new Error('That JSON is not a project exported from this tool.'); r.hubs.forEach(h => h.other = h.other || []); r.webcams = r.webcams || []; r.raw = r.raw || []; }
    else { r = parseXml(text); r.name = fileName ? fileName.replace(/\.xml$/i, '') : robot.name; }
    load(r, 'Loaded ' + devices(r).length + ' devices.');
  } catch (err) { say(err.message, true); }
}
const readFile = f => f && f.text().then(t => importText(t, f.name));
function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const fileBase = () => (robot.name.replace(/[^A-Za-z0-9_\- ]/g, '').trim() || 'robot');
async function copy(text, btn) {
  try { await navigator.clipboard.writeText(text); btn.textContent = 'Copied'; } catch (e) { btn.textContent = 'Select and copy'; }
  setTimeout(() => btn.textContent = 'Copy', 1500);
}
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.tab) { tab = d.tab; document.querySelectorAll('[data-tab]').forEach(x => x.setAttribute('aria-pressed', x === b)); document.querySelectorAll('[data-panel]').forEach(p => p.hidden = p.dataset.panel !== tab); renderOutputs(); }
  else if (d.delhub !== undefined) { if (confirm('Remove this hub and its devices?')) { robot.hubs.splice(+d.delhub, 1); render(); } }
  else if (d.delcam !== undefined) { robot.webcams.splice(+d.delcam, 1); render(); }
  else if (b.id === 'addExp' || b.id === 'addServo') {
    const used = new Set(robot.hubs.map(h => h.address)); let ad = b.id === 'addExp' ? 2 : 3; while (used.has(ad) && ad < 10) ad++;
    let pi = robot.portals.findIndex(p => p.serial === '(embedded)'); if (pi < 0) pi = 0;
    if (!robot.portals.length) robot.portals.push({ name: 'Control Hub Portal', serial: '(embedded)', parent: 173 });
    robot.hubs.push(Object.assign(newHub(b.id === 'addExp' ? 'expansion' : 'servohub', ad, (b.id === 'addExp' ? 'Expansion Hub ' : 'Servo Hub ') + ad), { portal: pi })); render();
  }
  else if (b.id === 'addCam') { robot.webcams.push({ name: 'Webcam ' + (robot.webcams.length + 1), serial: '' }); render(); }
  else if (b.id === 'sample') { $('#paste').value = ''; load(sample(), 'Loaded a made-up sample robot.'); }
  else if (b.id === 'blank') { if (confirm('Start over with an empty Control Hub?')) load(newRobot(), 'New robot.'); }
  else if (b.id === 'parse') importText($('#paste').value);
  else if (b.id === 'export') download(fileBase() + '.config-studio.json', JSON.stringify(robot, null, 2), 'application/json');
  else if (b.id === 'copyJava') copy($('#java').textContent, b);
  else if (b.id === 'copyXml') copy($('#xml').textContent, b);
  else if (b.id === 'dlXml') { if (check(robot).some(x => x.level === 'error') && !confirm('The checks show problems. Download anyway?')) return; download(fileBase() + '.xml', toXml(robot), 'application/xml'); }
  else if (b.id === 'print') window.print();
});
$('#file').addEventListener('change', e => { readFile(e.target.files[0]); e.target.value = ''; });
const drop = $('#drop');
['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) readFile(f); else importText(e.dataTransfer.getData('text')); });
$('#lw').addEventListener('input', e => document.documentElement.style.setProperty('--label-w', Math.max(50, +e.target.value || 100) + 'mm'));
render();
window.ConfigStudio = { parseXml, toXml, toJava, check, sample, get: () => robot };
})();
