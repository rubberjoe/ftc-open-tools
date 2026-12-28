/* Robot Doctor: streaming log parser. Feed it lines, then call result(). No network, no DOM. */
(function (g) {
  'use strict';
  // "12-09 18:45:01.560   987  1230 E RobotCore: message"  (logcat threadtime, what the robot writes)
  var A = /^\s*(?:(\d{4})-)?(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d)\.(\d{3})\s+(\d+)\s+(\d+)\s+([VDIWEAF])\s+([^:]*?)\s*: ?(.*)$/;
  // "2021-03-05 11:14:48.720 9200-9334/com.qualcomm.ftcrobotcontroller I/RobotCore: message"  (Android Studio)
  var B = /^\s*(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d)\.(\d{3})\s+(\d+)-(\d+)(?:\/\S+)?\s+([VDIWEAF])\/([^:]*?)\s*: ?(.*)$/;
  // "2025-01-31 13:47:12.030  1610-1860  RobotCore   com.qualcomm.ftcrobotcontroller   I  message"  (newer Android Studio)
  var C = /^\s*(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d)\.(\d{3})\s+(\d+)-(\d+)\s+(\S+)\s+\S+\s+([VDIWEAF])\s+(.*)$/;

  var FRAME = /\bat (org\.firstinspires\.ftc\.teamcode\.[\w$.]+)\(([\w$]+\.(?:java|kt)):(\d+)\)/;
  var EXC = /((?:[a-z]\w*\.)+[A-Z]\w*(?:Exception|Error))\b(?::\s*(.*))?/;
  var EXC_SHORT = /(?:uncaught exception: |Exception in \w+\(\): )([A-Z]\w*(?:Exception|Error))\s*-\s*([^"]*)/;

  function baseName(n) {
    var m = /matchlogs\/(.*)\.txt$/.exec(n);
    var match = null;
    if (m) {
      n = m[1];
      var mm = /^Match-(\d+)-(.*)$/.exec(n);
      if (mm) { match = +mm[1] || null; n = mm[2]; }
    }
    return { name: n.trim(), match: match };
  }

  function Parser() {
    this.rules = g.RD_PATTERNS;
    this.lines = 0; this.parsed = 0;
    this.runs = []; this.events = []; this.volts = [];
    this.run = null; this.prevRun = null;
    this.recent = []; this.pending = []; this.capture = null;
    this.year = null; this.lastT = null; this.yearBump = 0;
    this.index = {};
  }

  Parser.prototype.time = function (y, mo, d, h, mi, s, ms) {
    if (y) return Date.UTC(+y, mo - 1, +d, +h, +mi, +s, +ms);
    // no year in robot logs: assume one, and roll over at New Year
    var t = Date.UTC(2024 + this.yearBump, mo - 1, +d, +h, +mi, +s, +ms);
    if (this.lastT !== null && this.lastT - t > 200 * 864e5) { this.yearBump++; t = Date.UTC(2024 + this.yearBump, mo - 1, +d, +h, +mi, +s, +ms); }
    return t;
  };

  Parser.prototype.feed = function (raw) {
    var line = raw.length > 2000 ? raw.slice(0, 2000) : raw;
    var n = ++this.lines, m, t, pid, tag, msg;
    for (var i = this.pending.length - 1; i >= 0; i--) {
      var p = this.pending[i];
      p.ctx.push([n, line]);
      if (--p.left <= 0) this.pending.splice(i, 1);
    }
    if ((m = A.exec(line))) { t = this.time(m[1], m[2], m[3], m[4], m[5], m[6], m[7]); pid = m[8]; tag = m[11]; msg = m[12]; }
    else if ((m = B.exec(line))) { t = this.time(m[1], m[2], m[3], m[4], m[5], m[6], m[7]); pid = m[8]; tag = m[11]; msg = m[12]; }
    else if ((m = C.exec(line))) { t = this.time(m[1], m[2], m[3], m[4], m[5], m[6], m[7]); pid = m[8]; tag = m[10]; msg = m[12]; }
    else {
      // stack trace lines pasted without a timestamp
      if (this.capture) this.stack(line);
      this.remember(n, line);
      return;
    }
    this.parsed++;
    this.lastT = t;
    this.segment(t, pid, tag, msg);
    if (this.capture) {
      this.stack(msg);
      if (--this.capture.left <= 0) this.capture = null;
    }
    this.battery(t, tag, msg);
    this.match(n, line, t, tag, msg);
    this.remember(n, line);
  };

  Parser.prototype.remember = function (n, line) {
    this.recent.push([n, line]);
    if (this.recent.length > 5) this.recent.shift();
  };

  Parser.prototype.open = function (name, t, pid) {
    var b = baseName(name);
    if (!b.name || b.name === '$Stop$Robot$') return;
    var r = this.run;
    // the same init is announced by several lines: merge them
    if (r && r.name === b.name && r.startT === null && t - r.initT < 5000) { if (b.match) r.match = b.match; return; }
    if (r) this.close(t, 'next op mode');
    this.run = { id: this.runs.length, name: b.name, match: b.match, initT: t, startT: null, endT: null, lastT: t, end: null, pid: pid };
    this.runs.push(this.run);
  };

  Parser.prototype.close = function (t, why) {
    var r = this.run;
    if (!r) return;
    r.endT = t; r.end = why;
    this.prevRun = r; this.run = null;
  };

  Parser.prototype.segment = function (t, pid, tag, msg) {
    var m, r = this.run;
    // The app restarted while an op mode was still open (different process id on RobotCore lines)
    if (r && tag === 'RobotCore' && r.pid && pid !== r.pid) {
      var lastT = r.lastT;
      this.close(lastT, 'app restarted');
      this.add({ id: 'restart', cat: 'other', score: 70, conf: 'low', title: 'The robot app or hub restarted mid op mode', what: 'The log shows the Robot Controller running as a new process while an op mode had never finished. That points to a crash, a forced restart or a reboot from power loss. This is inferred, not stated in the log.', causes: ['Stuck op mode or app crash', 'Control Hub lost power'], fixes: ['Look at the last lines before the restart', 'Check the XT30 connector, switch and battery'] }, lastT, r, null);
      r = null;
    }
    if (tag === 'RobotCore') {
      if (r) { r.lastT = t; r.pid = pid; }
      if ((m = /\*{5,} (START|STOP) - OPMODE (.*?) \*{5,}/.exec(msg))) {
        if (m[1] === 'START') this.open(m[2], t, pid);
        else if (r) { var b = baseName(m[2]); if (b.match) r.match = b.match; this.close(t, 'stopped'); }
        return;
      }
      if ((m = /^Attempting to switch to (?:op mode|OpMode) (.+?)\s*$/.exec(msg))) {
        if (m[1] === '$Stop$Robot$') this.close(t, 'stopped');
        else this.open(m[1], t, pid);
        return;
      }
    } else if (r) r.lastT = t;
    if (tag === 'Robocol' && (m = /CMD_(INIT|RUN)_OP_MODE\(\d+\)\s+(.+?)\s*$/.exec(msg))) {
      if (m[1] === 'INIT') { if (m[2] !== '$Stop$Robot$') this.open(m[2], t, pid); }
      else {
        if (!this.run && m[2] !== '$Stop$Robot$') this.open(m[2], t, pid);
        if (this.run && this.run.startT === null) this.run.startT = t;
      }
    }
  };

  Parser.prototype.stack = function (text) {
    var e = this.capture.ev, m;
    if ((m = FRAME.exec(text))) {
      var f = { where: m[2] + ':' + m[3], method: m[1].replace('org.firstinspires.ftc.teamcode.', '') };
      if (e.frames.length < 6 && !e.frames.some(function (x) { return x.where === f.where; })) e.frames.push(f);
    } else if (e.cat === 'crash' && !e.exc && !/^\s*at /.test(text) && (m = EXC.exec(text))) {
      e.exc = m[1].split('.').pop() + (m[2] ? ': ' + m[2].slice(0, 200) : '');
    }
  };

  Parser.prototype.battery = function (t, tag, msg) {
    // Only voltages that the team's own code (or a tool) wrote to the log
    if (msg.indexOf('olt') < 0 && msg.indexOf('atter') < 0 && msg.indexOf('OLT') < 0 && msg.indexOf('ATTER') < 0) return;
    var m = /(?:battery(?:\s*voltage)?|voltage|\bvolts)\s*[:=]\s*(\d{1,2}(?:\.\d+)?)(?![\d.%])/i.exec(msg);
    if (!m) return;
    var v = +m[1];
    if (v < 5 || v > 16) return;
    if (this.volts.length < 20000) this.volts.push({ t: t, v: v, run: this.run ? this.run.id : null });
  };

  var LOOP = /\b(?:loop ?time|looptime|loop ms)\s*[:=]\s*(\d+(?:\.\d+)?)\s*ms\b/i;

  Parser.prototype.match = function (n, line, t, tag, msg) {
    var m;
    if (msg.indexOf('oop') >= 0 && (m = LOOP.exec(msg)) && +m[1] >= 100) {
      this.hit({ id: 'loop-spike', cat: 'loop', score: 25, conf: 'low', title: 'Slow loop (from your own log line)', what: 'Your code logged a loop that took 100 ms or more. The SDK does not log loop times itself.', causes: ['Too many hardware reads per loop', 'Blocking calls such as sleep() or slow I2C reads'], fixes: ['Use bulk reads for hub data', 'Read slow sensors less often'] }, n, line, t, msg);
    }
    if (tag === 'AndroidRuntime' && msg.indexOf('FATAL EXCEPTION') < 0) return;
    for (var i = 0; i < this.rules.length; i++) {
      var p = this.rules[i];
      var x = p.re.exec(msg);
      if (x) { this.hit(p, n, line, t, msg, x); return; }
    }
  };

  Parser.prototype.hit = function (p, n, line, t, msg, x) {
    var r = this.run;
    // lines that land just after STOP still belong to that run
    if (!r && this.prevRun && t - this.prevRun.endT < 3000) r = this.prevRun;
    var ev = this.add(p, t, r, n);
    ev.count++;
    ev.last = t;
    var hit = x ? x[0] : null;
    if (ev.ctx.length === 0) {
      ev.ctx = this.recent.slice(-4);
      ev.ctx.push([n, line]);
      ev.hitLine = n; ev.hit = hit;
      this.pending.push({ ctx: ev.ctx, left: 6 });
    }
    var s;
    if (p.id === 'crash') {
      if (!ev.exc && (s = EXC_SHORT.exec(msg))) ev.exc = s[1] + ': ' + s[2].trim().slice(0, 200);
      else if (!ev.exc && (s = EXC.exec(msg))) ev.exc = s[1].split('.').pop() + (s[2] ? ': ' + s[2].slice(0, 200) : '');
      else if (!ev.exc && (s = /message is (.*)$/.exec(msg))) ev.exc = s[1].slice(0, 200);
    } else if (!ev.detail) {
      ev.detail = msg.slice(0, 220);
    }
    if (p.cat === 'crash' || p.cat === 'hub' || p.cat === 'loop' || p.cat === 'sensor' || p.cat === 'camera') this.capture = { ev: ev, left: 60 };
  };

  Parser.prototype.add = function (p, t, r, n) {
    var key = p.id + '|' + (r ? r.id : 'x');
    var ev = this.index[key];
    if (!ev) {
      ev = this.index[key] = {
        rule: p.id, cat: p.cat, score: p.score, conf: p.conf, title: p.title, what: p.what, causes: p.causes, fixes: p.fixes,
        run: r ? r.id : null, t: t, last: t, count: n === null ? 1 : 0, times: [], ctx: [], frames: [], exc: null, detail: null, hitLine: null, hit: null
      };
      this.events.push(ev);
    }
    if (ev.times.length < 200 && (!ev.times.length || t - ev.times[ev.times.length - 1] >= 250)) ev.times.push(t);
    return ev;
  };

  Parser.prototype.result = function () {
    if (this.run) { this.run.endT = this.run.lastT; this.run.end = 'log ended'; }
    return { lines: this.lines, parsed: this.parsed, runs: this.runs, events: this.events, volts: this.volts, end: this.lastT };
  };

  g.RDParser = Parser;

  /* Read a Blob in chunks. yieldFn lets the main-thread fallback breathe between chunks. */
  g.RDRead = async function (blobs, onProgress, yieldFn) {
    var parser = new Parser(), SIZE = 1 << 19, done = 0, total = 0, i;
    var list = [];
    // rotated files can be given in any order: sort by their first timestamp
    for (i = 0; i < blobs.length; i++) {
      total += blobs[i].size;
      var head = await blobs[i].slice(0, 4000).text();
      var m = /(?:\d{4}-)?(\d\d-\d\d \d\d:\d\d:\d\d\.\d{3})/.exec(head);
      list.push({ b: blobs[i], k: m ? m[1] : '' });
    }
    list.sort(function (a, b) { return a.k < b.k ? -1 : a.k > b.k ? 1 : 0; });
    for (i = 0; i < list.length; i++) {
      var blob = list[i].b, dec = new TextDecoder('utf-8'), rest = '';
      for (var off = 0; off < blob.size; off += SIZE) {
        var buf = await blob.slice(off, off + SIZE).arrayBuffer();
        var parts = (rest + dec.decode(buf, { stream: true })).split('\n');
        rest = parts.pop();
        if (rest.length > 1e6) rest = rest.slice(-2000);
        for (var k = 0; k < parts.length; k++) parser.feed(parts[k].replace(/\r$/, ''));
        done += buf.byteLength;
        if (onProgress) onProgress(done / total);
        if (yieldFn) await yieldFn();
      }
      rest += dec.decode();
      if (rest) parser.feed(rest.replace(/\r$/, ''));
    }
    return parser.result();
  };
})(typeof self !== 'undefined' ? self : this);
