/* Robot Doctor page: load a log, show the diagnosis. All log text is inserted with textContent. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var CAT = {}; RD_CATS.forEach(function (c) { CAT[c[0]] = c[1]; });
  var res = null, sel = null, worker = null;

  function el(tag, attrs, kids) {
    var svg = /^(svg|g|line|rect|circle|path|text|title|polyline)$/.test(tag);
    var e = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
    for (var k in attrs || {}) if (attrs[k] !== null && attrs[k] !== undefined) e.setAttribute(k, attrs[k]);
    [].concat(kids === undefined ? [] : kids).forEach(function (c) { if (c !== null && c !== undefined) e.append(c.nodeType ? c : String(c)); });
    return e;
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function clock(t) { var d = new Date(t); return pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) + ':' + pad(d.getUTCSeconds()); }
  function day(t) { var d = new Date(t); return pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  function dur(ms) { var s = Math.max(0, ms / 1000); return s < 60 ? s.toFixed(s < 10 ? 1 : 0) + ' s' : Math.floor(s / 60) + ' min ' + Math.round(s % 60) + ' s'; }
  function when(ev) {
    var r = res.runs[ev.run];
    if (!r) return 'At ' + clock(ev.t) + ', not during an op mode';
    if (r.startT !== null && ev.t >= r.startT) return dur(ev.t - r.startT) + ' after START (' + clock(ev.t) + ')';
    return dur(ev.t - r.initT) + ' after INIT' + (r.startT === null ? '' : ', before START') + ' (' + clock(ev.t) + ')';
  }
  function runLabel(r) { return (r.match ? 'Match ' + r.match + ': ' : '') + r.name; }
  function level(score) { return score >= 75 ? 'high' : score >= 40 ? 'mid' : 'low'; }
  var LEVEL_WORD = { high: 'Likely to stop the robot', mid: 'Could affect the robot', low: 'Minor or often harmless' };
  function eventsOf(id) { return res.events.filter(function (e) { return e.run === id; }).sort(function (a, b) { return a.t - b.t; }); }
  function top(list) { return list.slice().sort(function (a, b) { return b.score - a.score || b.t - a.t; })[0]; }

  function status(msg, kind) {
    var s = $('status');
    s.hidden = !msg;
    s.textContent = msg || '';
    s.className = 'status' + (kind ? ' ' + kind : '');
  }

  /* ---------- loading ---------- */
  var job = 0;
  function load(blobs, isSample) {
    var mine = ++job, t0 = performance.now();
    $('results').hidden = true;
    status('Reading your log...', 'busy');
    if (worker) { worker.terminate(); worker = null; }
    function progress(f) { if (mine === job) status('Reading your log... ' + Math.round(f * 100) + '%', 'busy'); }
    function done(r) {
      if (mine !== job) return;
      window.RD_MS = performance.now() - t0;
      show(r, isSample);
    }
    function fail(msg) { if (mine === job) status('Could not read that file: ' + msg, 'error'); }
    function inPage() {
      RDRead(blobs, progress, function () { return new Promise(function (ok) { setTimeout(ok, 0); }); }).then(done, function (e) { fail(e.message); });
    }
    try {
      worker = new Worker('worker.js');
      worker.onmessage = function (e) {
        if (e.data.progress !== undefined) progress(e.data.progress);
        else if (e.data.error) fail(e.data.error);
        else done(e.data.result);
      };
      worker.onerror = function (e) { e.preventDefault(); inPage(); };
      worker.postMessage(blobs);
    } catch (e) { inPage(); }  // opened straight from disk: no workers, parse here in chunks
  }

  $('file').addEventListener('change', function () { if (this.files.length) load(Array.prototype.slice.call(this.files)); this.value = ''; });
  $('sample').addEventListener('click', function () { load([new Blob([RD_SAMPLE])], true); });
  $('paste-go').addEventListener('click', function () {
    var v = $('text').value;
    if (!v.trim()) return status('Paste some log text first.', 'error');
    load([new Blob([v])]);
  });
  var drop = $('drop');
  ['dragenter', 'dragover'].forEach(function (n) { document.addEventListener(n, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
  document.addEventListener('dragleave', function (e) { if (!e.relatedTarget) drop.classList.remove('over'); });
  document.addEventListener('drop', function (e) {
    e.preventDefault(); drop.classList.remove('over');
    if (e.dataTransfer && e.dataTransfer.files.length) load(Array.prototype.slice.call(e.dataTransfer.files));
  });

  /* ---------- results ---------- */
  function show(r, isSample) {
    res = r;
    if (!r.parsed) return status('No robot log lines found. A log line looks like "12-09 18:45:01.560   987  1230 E RobotCore: ...". Make sure this is robotControllerLog.txt or a Driver Station log.', 'error');
    status('');
    $('results').hidden = false;
    $('sample-note').hidden = !isSample;
    $('meta').textContent = r.lines.toLocaleString() + ' lines read, ' + r.runs.length + ' op mode run' + (r.runs.length === 1 ? '' : 's') + ', ' + r.events.length + ' problem' + (r.events.length === 1 ? '' : 's') + ' recognized.';

    var serious = r.events.filter(function (e) { return e.score >= 40; });
    var during = serious.filter(function (e) { return e.run !== null; });
    var worst = top(during.length ? during : serious);
    var v = $('verdict'), sub = $('verdict-sub');
    sub.textContent = '';
    if (!worst) {
      v.textContent = 'No known robot-stopping problem found';
      sub.textContent = r.events.length ? 'Only minor items were recognized. They are listed below. The cause could also be something this tool does not know, or something that never reaches the log (mechanical, wiring to one motor).' : 'Nothing matched a known pattern. That does not prove all is well: mechanical faults and single loose motor wires usually leave no trace in the log.';
    } else {
      v.textContent = worst.title + (worst.exc ? ': ' + worst.exc.split(':')[0] : '');
      var run = r.runs[worst.run];
      sub.append((run ? runLabel(run) + ', ' : '') + when(worst) + '. Confidence: ' + worst.conf + '. ');
      if (worst.frames.length) sub.append('Look at ', el('code', {}, worst.frames[0].where), '.');
      else sub.append('First thing to try: ' + worst.fixes[0] + '.');
    }

    // repeat offenders
    var by = {};
    r.events.forEach(function (e) { (by[e.title] = by[e.title] || { n: 0, s: e.score }).n++; });
    var keys = Object.keys(by).sort(function (a, b) { return by[b].s - by[a].s; });
    $('repeat-box').hidden = !keys.length || r.runs.length < 2;
    $('repeat').replaceChildren.apply($('repeat'), keys.map(function (k) {
      return el('span', { 'class': 'chip ' + (by[k].s >= 75 ? 'bad' : by[k].s >= 40 ? 'gold' : '') }, k + ' × ' + by[k].n);
    }));

    var list = r.runs.map(function (x) { return x.id; });
    if (eventsOf(null).length || !list.length) list.push(null);
    $('runs').replaceChildren.apply($('runs'), list.map(function (id) {
      var run = r.runs[id], ev = eventsOf(id), w = top(ev);
      var b = el('button', { type: 'button', 'class': 'run ' + (w ? level(w.score) : 'ok'), 'aria-pressed': 'false' }, [
        el('span', { 'class': 'run-name' }, run ? runLabel(run) : 'Outside any op mode'),
        el('span', { 'class': 'run-when' }, run ? day(run.initT) + ' ' + clock(run.initT) + ' · ' + (run.startT === null ? 'never started' : 'ran ' + dur(run.endT - run.startT)) : 'startup and idle time'),
        el('span', { 'class': 'run-flag' }, ev.length ? (level(w.score) === 'high' ? '✖ ' : level(w.score) === 'mid' ? '▲ ' : '● ') + ev.length + ' problem' + (ev.length > 1 ? 's' : '') : '✓ nothing found')
      ]);
      b.addEventListener('click', function () { pick(id); });
      b.dataset.id = String(id);
      return b;
    }));
    pick(worst ? worst.run : (r.runs.length ? r.runs[r.runs.length - 1].id : null));
    v.focus({ preventScroll: true });
    v.closest('.verdict').scrollIntoView({ block: 'start' });
  }

  function pick(id) {
    sel = id;
    Array.prototype.forEach.call($('runs').children, function (b) { b.setAttribute('aria-pressed', String(b.dataset.id === String(id))); });
    var run = res.runs[id], events = eventsOf(id), d = $('detail');
    d.replaceChildren(el('h2', {}, run ? runLabel(run) : 'Outside any op mode'));
    if (run) {
      var how = { stopped: 'stopped', 'next op mode': 'replaced by the next op mode', 'log ended': 'the log ends before a STOP', 'app restarted': 'the app restarted' }[run.end];
      d.append(el('p', { 'class': 'note' }, 'INIT ' + clock(run.initT) + (run.startT === null ? ', never started' : ', START ' + clock(run.startT)) + ', end ' + clock(run.endT) + ' (' + how + ').'));
      d.append(timeline(run, events));
      var vg = voltage(run);
      d.append(vg || el('p', { 'class': 'note' }, 'No battery voltage in this log for this run. See "Want a battery voltage graph?" below.'));
    }
    if (!events.length) d.append(el('div', { 'class': 'card' }, el('p', {}, 'No known problems in this stretch of the log.')));
    events.slice().sort(function (a, b) { return b.score - a.score || a.t - b.t; }).forEach(function (e, i) { d.append(card(e, i)); });
  }

  /* ---------- charts ---------- */
  function width() { return Math.max(280, Math.min(1040, $('detail').clientWidth - 26)); }
  function span(run, events) {
    var a = run.initT, b = Math.max(run.endT, a + 1000);
    events.forEach(function (e) { b = Math.max(b, e.times[e.times.length - 1]); });
    return [a, b];
  }
  function axis(svg, x, a, b, y0, y1, W, run) {
    var secs = (b - a) / 1000, max = W < 500 ? 4 : 8;
    var step = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600].filter(function (s) { return secs / s <= max; })[0] || 7200;
    for (var s = 0; s <= secs; s += step) {
      var px = x(a + s * 1000);
      svg.append(el('line', { x1: px, x2: px, y1: y0, y2: y1, 'class': 'grid-line' }));
      svg.append(el('text', { x: px, y: y1 + 16, 'text-anchor': 'middle', 'class': 'tick' }, s < 120 ? s + 's' : Math.round(s / 6) / 10 + 'm'));
    }
    if (run.startT !== null) {
      var sx = x(run.startT);
      svg.append(el('line', { x1: sx, x2: sx, y1: y0, y2: y1, 'class': 'start-line' }));
      svg.append(el('text', { x: sx + 4, y: y0 - 4, 'class': 'tick' }, 'START'));
    }
  }
  function timeline(run, events) {
    var cats = RD_CATS.filter(function (c) { return events.some(function (e) { return e.cat === c[0]; }); });
    var W = width(), L = W < 500 ? 92 : 150, R = 16, H = 26, top0 = 18;
    var sp = span(run, events), rows = Math.max(1, cats.length), y1 = top0 + rows * H;
    var x = function (t) { return L + (t - sp[0]) / (sp[1] - sp[0]) * (W - L - R); };
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + (y1 + 22), width: W, height: y1 + 22, role: 'img', 'aria-label': 'Timeline of ' + events.length + ' problems. Each one is listed below.' });
    axis(svg, x, sp[0], sp[1], top0, y1, W, run);
    if (!cats.length) svg.append(el('text', { x: L + 8, y: top0 + 17, 'class': 'tick' }, 'No problems'));
    cats.forEach(function (c, i) {
      var y = top0 + i * H + H / 2;
      svg.append(el('line', { x1: L, x2: W - R, y1: y, y2: y, 'class': 'lane' }));
      svg.append(el('text', { x: 0, y: y + 4, 'class': 'lane-name' }, W < 500 ? c[1].split(' /')[0].replace('Hub communication', 'Hub link') : c[1]));
      events.filter(function (e) { return e.cat === c[0]; }).forEach(function (e) {
        e.times.forEach(function (t) {
          var px = x(t), lv = level(e.score);
          var m = lv === 'high' ? el('path', { d: 'M' + (px - 6) + ' ' + (y - 6) + 'l12 12M' + (px + 6) + ' ' + (y - 6) + 'l-12 12', 'class': 'mark high' })
            : lv === 'mid' ? el('path', { d: 'M' + px + ' ' + (y - 7) + 'l7 13h-14z', 'class': 'mark mid' })
              : el('circle', { cx: px, cy: y, r: 5, 'class': 'mark low' });
          m.append(el('title', {}, e.title + ' at ' + clock(t)));
          m.addEventListener('click', function () { var c2 = $('ev-' + e.rule); if (c2) c2.scrollIntoView({ block: 'center' }); });
          svg.append(m);
        });
      });
    });
    return el('figure', { 'class': 'card chart' }, [el('figcaption', {}, 'Timeline (seconds from INIT)'), svg, el('p', { 'class': 'legend' }, '✖ likely to stop the robot   ▲ could affect it   ● minor')]);
  }
  function voltage(run) {
    var pts = res.volts.filter(function (p) { return p.run === run.id; });
    if (!pts.length) return null;
    var lo = Math.min.apply(null, pts.map(function (p) { return p.v; })), hi = Math.max.apply(null, pts.map(function (p) { return p.v; }));
    var W = width(), L = W < 500 ? 92 : 150, R = 16, H = 130, top0 = 18, y1 = top0 + H;
    var min = Math.min(6, Math.floor(lo)), max = Math.max(14, Math.ceil(hi));
    var sp = span(run, eventsOf(run.id));
    var x = function (t) { return L + (t - sp[0]) / (sp[1] - sp[0]) * (W - L - R); };
    var y = function (v) { return y1 - (v - min) / (max - min) * H; };
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + (y1 + 22), width: W, height: y1 + 22, role: 'img', 'aria-label': 'Battery voltage from ' + hi.toFixed(1) + ' down to ' + lo.toFixed(1) + ' volts' });
    axis(svg, x, sp[0], sp[1], top0, y1, W, run);
    [min, 7, 10, 12, max].forEach(function (v) {
      svg.append(el('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), 'class': v === 7 ? 'limit' : 'grid-line' }));
      svg.append(el('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end', 'class': 'tick' }, v === 7 ? '7 V warning' : v + ' V'));
    });
    var every = Math.ceil(pts.length / 600);
    var shown = pts.filter(function (p, i) { return i % every === 0 || p.v === lo; });
    svg.append(el('polyline', { points: shown.map(function (p) { return x(p.t).toFixed(1) + ',' + y(p.v).toFixed(1); }).join(' '), 'class': 'volt' }));
    shown.forEach(function (p) { svg.append(el('circle', { cx: x(p.t), cy: y(p.v), r: shown.length > 80 ? 1.5 : 3, 'class': 'volt-dot' }, el('title', {}, p.v.toFixed(2) + ' V at ' + clock(p.t)))); });
    return el('figure', { 'class': 'card chart' }, [el('figcaption', {}, 'Battery voltage your code logged: lowest ' + lo.toFixed(2) + ' V, highest ' + hi.toFixed(2) + ' V'), svg,
      el('p', { 'class': 'legend' }, 'Below 7 V the hub LED blinks orange and motors cannot be relied on.')]);
  }

  /* ---------- diagnosis cards ---------- */
  function card(e, i) {
    var lv = level(e.score);
    var box = el('article', { 'class': 'card diag ' + lv, id: 'ev-' + e.rule }, [
      el('div', { 'class': 'chips' }, [el('span', { 'class': 'chip' }, CAT[e.cat]), el('span', { 'class': 'chip ' + (lv === 'high' ? 'bad' : lv === 'mid' ? 'gold' : '') }, LEVEL_WORD[lv]), el('span', { 'class': 'chip' }, 'Confidence: ' + e.conf)]),
      el('h3', {}, e.title),
      el('p', { 'class': 'when' }, when(e) + (e.count > 1 ? ' · seen ' + e.count + ' times, last at ' + clock(e.last) : '')),
      el('p', {}, e.what)
    ]);
    if (e.exc) box.append(el('pre', { 'class': 'exc' }, e.exc));
    if (e.frames.length) {
      box.append(el('p', { 'class': 'yours' }, [el('b', {}, 'Your code: '), el('code', {}, e.frames[0].where), ' in ' + e.frames[0].method]));
      if (e.frames.length > 1) box.append(el('p', { 'class': 'note' }, 'Called from ' + e.frames.slice(1).map(function (f) { return f.where; }).join(', ')));
    }
    box.append(el('div', { 'class': 'cols' }, [
      el('div', {}, [el('h4', {}, 'Likely causes, most likely first'), el('ol', {}, e.causes.map(function (c) { return el('li', {}, c); }))]),
      el('div', {}, [el('h4', {}, 'What to check or fix'), el('ul', {}, e.fixes.map(function (c) { return el('li', {}, c); }))])
    ]));
    if (e.ctx.length) {
      var pre = el('pre', { 'class': 'raw', tabindex: '0' });
      e.ctx.forEach(function (row) {
        var text = row[1], line = el('span', { 'class': row[0] === e.hitLine ? 'hit' : '' });
        var at = row[0] === e.hitLine && e.hit ? text.indexOf(e.hit) : -1;
        if (at >= 0) line.append(text.slice(0, at), el('mark', {}, e.hit), text.slice(at + e.hit.length));
        else line.append(text);
        pre.append(line, '\n');
      });
      box.append(el('details', {}, [el('summary', {}, 'Show log lines (line ' + e.hitLine.toLocaleString() + ')'), pre]));
    }
    return box;
  }

  /* ---------- share ---------- */
  $('copy').addEventListener('click', function () {
    var btn = this;
    var out = ['Robot Doctor: ' + $('verdict').textContent, $('verdict-sub').textContent, ''];
    res.events.slice().sort(function (a, b) { return a.t - b.t; }).slice(0, 60).forEach(function (e) {
      var r = res.runs[e.run];
      out.push('- ' + (r ? runLabel(r) : 'Idle') + ' | ' + when(e) + ' | ' + e.title + (e.frames[0] ? ' (' + e.frames[0].where + ')' : ''));
    });
    var p = navigator.clipboard ? navigator.clipboard.writeText(out.join('\n')) : Promise.reject();
    p.then(function () { btn.textContent = 'Copied'; }, function () { btn.textContent = 'Could not copy'; })
      .then(function () { setTimeout(function () { btn.textContent = 'Copy summary for your team'; }, 2000); });
  });

  var rz;
  var lastW = innerWidth;
  addEventListener('resize', function () { if (innerWidth === lastW) return; lastW = innerWidth; clearTimeout(rz); rz = setTimeout(function () { if (res && !$('results').hidden) pick(sel); }, 200); });
})();
