/* Practice Match: timer, tap scoring, cycle times and history. Point values come from ../simulator/model.js. */
(function () {
  'use strict';
  const YEAR = 2026, S = window.FTCSim.SEASONS[YEAR];
  const KEY = 'ftc-practice-v1', DRAFT = 'ftc-practice-draft-v1';
  // 2026-27 Competition Manual: AUTO 0:30, transition 0:08, TELEOP 2:00 (see NOTES.md)
  const AUTO = 30, TRANS = 8, TELE = 120, T1 = AUTO + TRANS, END = T1 + TELE, LEAD = 3, ENDGAME = END - 20;
  const TASK = {};
  S.robot.forEach(([k, label, pts]) => TASK[k] = { label, pts, type: 'robot' });
  S.shared.forEach(([k, label, pts]) => TASK[k] = { label, pts, type: 'shared' });
  S.fouls.forEach(([k, label, pts]) => TASK[k] = { label, pts, type: 'foul' });
  const $ = id => document.getElementById(id);
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { say('This browser would not save the data. Export it now.'); } };
  const num = x => typeof x === 'number' && isFinite(x);

  // ---------- data ----------
  function clean(m) { // accept only well-formed matches (storage or import)
    if (!m || typeof m.id !== 'string' || !num(Date.parse(m.date)) || !Array.isArray(m.events)) return null;
    const events = m.events.filter(e => e && (e.type === 'cycle' ? num(e.t) && (e.p === 'auto' || e.p === 'tele') : e.type === 'score' && Object.prototype.hasOwnProperty.call(TASK, e.key)))
      .map(e => e.type === 'cycle' ? { type: 'cycle', t: e.t, p: e.p } : { type: 'score', key: e.key, robot: e.robot === 2 ? 2 : 1, t: num(e.t) ? e.t : 0 });
    return { id: m.id.slice(0, 40), date: m.date, season: m.season === undefined ? YEAR : m.season, robots: m.robots === 2 ? 2 : 1, events, notes: String(m.notes || '').slice(0, 2000) };
  }
  function stats(m) {
    const count = {}; Object.keys(TASK).forEach(k => count[k] = 0);
    m.events.forEach(e => { if (e.type === 'score') count[e.key]++; });
    let score = 0, given = 0;
    Object.keys(TASK).forEach(k => { const v = count[k] * TASK[k].pts; if (TASK[k].type === 'foul') given += v; else score += v; });
    // cycle = time since the previous piece in the same period, or since that period started
    const cycles = []; const last = { auto: 0, tele: T1 };
    m.events.filter(e => e.type === 'cycle').forEach(e => { cycles.push(e.t - last[e.p]); last[e.p] = e.t; });
    return { count, score, given, cycles, pieces: cycles.length,
      avg: cycles.length ? cycles.reduce((a, b) => a + b, 0) / cycles.length : null,
      best: cycles.length ? Math.min(...cycles) : null };
  }
  let history = read(KEY, []).map(clean).filter(Boolean);
  const fresh = () => ({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), date: new Date().toISOString(), season: YEAR, robots: +$('robots').value, events: [], notes: '' });

  // ---------- timer ----------
  // elapsed = seconds into the match; negative during the lead-in
  let state = 'idle', elapsed = 0, base = 0, prev = 0, tick = null, draft = null, saved = null;
  const now = () => performance.now() / 1000;

  // ---------- sound (generated, no audio files) ----------
  let ac = null;
  function tone(freq, at, dur, type, to) {
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
    o.type = type || 'square'; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.linearRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.setValueAtTime(0.25, t + dur - 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  const SOUNDS = {
    count: () => tone(660, 0, .15),
    start: () => [392, 523, 659, 784].forEach((f, i) => tone(f, i * .12, i === 3 ? .5 : .11, 'sawtooth')),
    autoEnd: () => [0, .35, .7].forEach(a => tone(220, a, .25)),
    tele: () => [0, .3, .6].forEach(a => tone(1046, a, .28, 'triangle')),
    minute: () => { tone(880, 0, .6, 'sine'); tone(1320, 0, .6, 'sine'); },
    endgame: () => { tone(700, 0, 1.2, 'triangle', 950); tone(880, 0, 1.2, 'triangle', 1180); },
    end: () => tone(180, 0, 3, 'sawtooth'),
  };
  const CUES = [[-3, 'count'], [-2, 'count'], [-1, 'count'], [0, 'start'], [AUTO, 'autoEnd'], [T1 - 3, 'count'], [T1 - 2, 'count'], [T1 - 1, 'count'], [T1, 'tele'], [END - 60, 'minute'], [ENDGAME, 'endgame'], [END, 'end']];
  const played = []; // names of cues fired, newest last (used by tests and debugging)
  function cues(from, to) {
    const due = CUES.filter(([t]) => t > from && t <= to);
    if (!due.length) return;
    // after the tab was asleep several cues may be due at once; play only the latest
    due.forEach(c => played.push(c[1]));
    if ($('sound').checked && ac) SOUNDS[due[due.length - 1][1]]();
  }

  // ---------- wake lock ----------
  let lock = null;
  async function wake(on) {
    try {
      if (on && !lock && navigator.wakeLock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => lock = null); }
      else if (!on && lock) { const l = lock; lock = null; await l.release(); }
    } catch (e) { /* not supported or refused: the timer still works */ }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && state === 'running') wake(true); });

  function phase() {
    if (state === 'idle') return 'idle';
    if (elapsed >= END) return 'done';
    if (elapsed < 0) return 'lead';
    if (elapsed < AUTO) return 'auto';
    if (elapsed < T1) return 'trans';
    return 'tele';
  }
  const mmss = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  function step() {
    elapsed = Math.min(END, now() - base);
    cues(prev, elapsed); prev = elapsed;
    if (elapsed >= END) { state = 'ended'; stop(); persist(); }
    render();
  }
  function stop() { clearInterval(tick); tick = null; wake(false); }
  function start() {
    if (state === 'running') { step(); if (state !== 'running') return; state = 'paused'; stop(); persist(); return render(); }
    if (state === 'ended') return;
    try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch (e) { ac = null; }
    if (state === 'idle') { draft = fresh(); elapsed = $('lead').checked ? -LEAD : 0; prev = elapsed - 0.001; saved = null; $('summary').hidden = true; }
    state = 'running'; base = now() - elapsed; wake(true);
    tick = setInterval(step, 100); step();
  }
  function reset() {
    if (draft && draft.events.length && !confirm('Throw away this unsaved match?')) return;
    stop(); state = 'idle'; elapsed = 0; draft = null; localStorage.removeItem(DRAFT); render();
  }
  function persist() { if (draft) write(DRAFT, { match: draft, elapsed }); }

  // ---------- scoring ----------
  const has = (key, robot) => !!draft && draft.events.some(e => e.type === 'score' && e.key === key && e.robot === robot);
  function score(key, robot) {
    if (!draft) return;
    if (state === 'running') step();
    if (TASK[key].type === 'robot' && has(key, robot)) // yes/no task: a second tap clears it
      draft.events.splice(draft.events.findIndex(e => e.key === key && e.robot === robot), 1);
    else draft.events.push({ type: 'score', key, robot, t: Math.round(elapsed * 10) / 10 });
    persist(); render();
  }
  function cycle() {
    if (state !== 'running') return;
    step();
    const p = phase(); if (p !== 'auto' && p !== 'tele') return;
    draft.events.push({ type: 'cycle', t: Math.round(elapsed * 10) / 10, p });
    persist(); render();
  }
  function undo() { if (!draft) return; draft.events.pop(); persist(); render(); }
  function save() {
    if (!draft) return;
    if (state === 'running') step();
    stop(); draft.robots = +$('robots').value; history.push(draft); write(KEY, history); localStorage.removeItem(DRAFT);
    saved = draft; draft = null; state = 'idle'; elapsed = 0; render(); renderHistory(); showSummary();
    $('summary').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ---------- screen ----------
  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const k in attrs || {}) n.setAttribute(k, attrs[k]);
    n.append(...kids); return n;
  }
  function buildPad() {
    const pad = $('pad'), robots = +$('robots').value; pad.textContent = '';
    const key = (k, robot, text) => {
      const t = TASK[k];
      const b = el('button', { type: 'button', class: 'key' + (t.type === 'foul' ? ' foul' : ''), 'data-key': k, 'data-robot': robot },
        text, el('small', {}, (t.type === 'foul' ? 'gives away ' : '+') + t.pts + ' · '), );
      b.lastChild.append(el('span', { class: 'n' }, '0'));
      b.addEventListener('click', () => score(k, robot)); return b;
    };
    const groups = S.periods.map(([name, keys]) => [name, keys]).concat([['PENALTIES', S.fouls.map(f => f[0])]]);
    groups.forEach(([name, keys]) => {
      const box = el('div', { class: 'keys' });
      keys.forEach(k => {
        const t = TASK[k];
        if (t.type === 'shared') box.append(key(k, 1, t.label));
        else for (let r = 1; r <= robots; r++) box.append(key(k, r, t.label + (robots > 1 ? ' (robot ' + r + ')' : '')));
      });
      pad.append(el('div', { class: 'group', 'data-group': name }, el('h3', {}, name), box));
    });
  }
  const sec = v => v == null ? '-' : v.toFixed(1) + 's';
  function render() {
    const p = phase();
    const [label, left, hint, group] = {
      idle: ['Ready', AUTO + TELE, 'Press Start, then pick up the controllers.', ''],
      lead: ['Get ready', Math.ceil(-elapsed), '', 'AUTO'],
      auto: ['AUTO', Math.ceil(TELE + AUTO - elapsed), mmss(Math.ceil(AUTO - elapsed)) + ' left in AUTO', 'AUTO'],
      trans: ['Transition', Math.ceil(T1 - elapsed), 'Pick up controllers. Tips that finish now still count as AUTO.', 'AUTO'],
      tele: [elapsed >= ENDGAME ? 'TELEOP · end game' : 'TELEOP', Math.ceil(END - elapsed),
        elapsed >= ENDGAME ? 'Final 20 seconds' : elapsed >= END - 60 ? 'FLOWER scoring is open' : 'FLOWER scoring opens at 1:00', elapsed >= ENDGAME ? 'ENDGAME' : 'TELEOP'],
      done: ['Match over', 0, 'Finish tapping anything that counts, then save.', ''],
    }[p];
    $('period').textContent = label + (state === 'paused' ? ' (paused)' : '');
    $('time').textContent = mmss(left); $('hint').textContent = hint;
    $('clock').classList.toggle('warn', p === 'tele' && elapsed >= ENDGAME);
    $('start').textContent = state === 'running' ? 'Pause' : state === 'paused' ? 'Resume' : 'Start match';
    $('start').disabled = state === 'ended';
    $('undo').disabled = !(draft && draft.events.length);
    $('save').disabled = !draft;
    $('cycle').disabled = !(state === 'running' && (p === 'auto' || p === 'tele'));
    $('robots').disabled = !!draft;
    const s = stats(draft || { events: [] });
    $('lScore').textContent = s.score; $('lFoul').textContent = s.given; $('lAvg').textContent = sec(s.avg); $('lBest').textContent = sec(s.best);
    document.querySelectorAll('.group').forEach(g => g.classList.toggle('now', g.dataset.group === group));
    document.querySelectorAll('.key').forEach(b => {
      const k = b.dataset.key, r = +b.dataset.robot, per = TASK[k].type !== 'shared';
      const n = draft ? draft.events.filter(e => e.type === 'score' && e.key === k && (!per || e.robot === r)).length : 0;
      b.querySelector('.n').textContent = TASK[k].type === 'robot' ? (n ? 'done' : 'not yet') : '×' + n;
      if (TASK[k].type === 'robot') b.setAttribute('aria-pressed', n > 0);
      b.disabled = !draft;
    });
  }

  function table(node, head, rows) {
    node.textContent = '';
    node.append(el('thead', {}, el('tr', {}, ...head.map(h => el('th', { scope: 'col' }, h)))),
      el('tbody', {}, ...rows.map(r => el('tr', {}, ...r.map(c => el('td', {}, c instanceof Node ? c : String(c)))))));
  }
  function showSummary() {
    if (!saved) return;
    const s = stats(saved), i = history.findIndex(m => m.id === saved.id), before = history.slice(0, i).map(stats);
    $('summary').hidden = false;
    $('sumTitle').textContent = 'Match summary: ' + s.score + ' points';
    const rows = Object.keys(TASK).map(k => [TASK[k].label + (TASK[k].type === 'foul' ? ' (to opponent)' : ''), s.count[k], s.count[k] * TASK[k].pts]);
    rows.push(['Your score', '', s.score], ['Penalty points given away', '', s.given], ['Cycles', s.pieces, ''], ['Average cycle', sec(s.avg), ''], ['Best cycle', sec(s.best), '']);
    table($('sumTable'), ['Item', 'Count', 'Points'], rows);
    let text = 'This is your first saved match.';
    if (before.length) {
      const d = v => (v >= 0 ? '+' : '') + (Math.round(v * 10) / 10);
      const mean = before.reduce((a, b) => a + b.score, 0) / before.length;
      text = 'Score: ' + d(s.score - before[before.length - 1].score) + ' vs your last match, ' + d(s.score - mean) + ' vs your average of ' + before.length + ' earlier (' + mean.toFixed(1) + '). Best earlier: ' + Math.max(...before.map(b => b.score)) + '.';
      const avgs = before.map(b => b.avg).filter(v => v != null);
      if (s.avg != null && avgs.length) text += ' Average cycle: ' + d(s.avg - avgs.reduce((a, b) => a + b, 0) / avgs.length) + 's vs earlier (lower is better).';
    }
    $('compare').textContent = text; $('notes').value = saved.notes;
  }

  const NS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs, text) { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (text != null) n.textContent = text; return n; }
  function chart(title, values, unit) {
    const W = 460, H = 180, L = 36, R = 16, T = 18, B = 22;
    const pts = values.map((v, i) => [i, v]).filter(p => p[1] != null);
    const max = Math.max(1, ...pts.map(p => p[1])) * 1.1;
    const x = i => values.length < 2 ? (L + W - R) / 2 : L + i * (W - L - R) / (values.length - 1), y = v => H - B - v / max * (H - T - B);
    const g = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': title + ' by match. The same numbers are in the table below.' });
    [0, .5, 1].forEach(f => { const v = max * f; g.append(svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: '#e3e3e0' }), svg('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end' }, Math.round(v))); });
    g.append(svg('polyline', { points: pts.map(p => x(p[0]) + ',' + y(p[1])).join(' '), fill: 'none', stroke: '#a87b00', 'stroke-width': 2 }));
    pts.forEach(([i, v]) => { const c = svg('circle', { cx: x(i), cy: y(v), r: 4, fill: '#a87b00', stroke: '#fff', 'stroke-width': 2 }); c.append(svg('title', {}, 'Match ' + (i + 1) + ': ' + (Math.round(v * 10) / 10) + unit)); g.append(c); });
    g.append(svg('text', { x: L, y: H - 6 }, 'Match 1'));
    if (values.length > 1) g.append(svg('text', { x: W - R, y: H - 6, 'text-anchor': 'end' }, 'Match ' + values.length));
    return el('div', {}, el('h3', {}, title), g);
  }
  function renderHistory() {
    const all = history.map(stats);
    $('empty').hidden = !!history.length; $('charts').textContent = ''; $('history').textContent = '';
    if (!history.length) return;
    $('charts').append(chart('Score', all.map(s => s.score), ' points'), chart('Average cycle (seconds)', all.map(s => s.avg), 's'));
    table($('history'), ['Match', 'Score', 'Cycles', 'Avg', 'Best', ''], history.map((m, i) => {
      const view = el('button', { type: 'button', class: 'btn small' }, 'Open'), del = el('button', { type: 'button', class: 'btn small', 'aria-label': 'Delete match ' + (i + 1) }, 'Delete');
      view.onclick = () => { saved = m; showSummary(); $('summary').scrollIntoView({ block: 'start' }); };
      del.onclick = () => { if (!confirm('Delete match ' + (i + 1) + '?')) return; history = history.filter(x => x !== m); write(KEY, history); if (saved === m) { saved = null; $('summary').hidden = true; } renderHistory(); };
      return ['#' + (i + 1) + ' · ' + new Date(m.date).toLocaleDateString(), all[i].score, all[i].pieces, sec(all[i].avg), sec(all[i].best), el('span', {}, view, ' ', del)];
    }).reverse());
  }

  // ---------- export / import ----------
  function download(name, text, type) {
    const a = el('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function csv() {
    const keys = Object.keys(TASK);
    const cell = v => { let s = String(v); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const rows = [['date', 'robots', 'score', 'penalty_points_given', 'cycles', 'avg_cycle_s', 'best_cycle_s', ...keys.map(k => TASK[k].label), 'notes']];
    history.forEach(m => { const s = stats(m); rows.push([m.date, m.robots, s.score, s.given, s.pieces, s.avg == null ? '' : +s.avg.toFixed(2), s.best == null ? '' : +s.best.toFixed(2), ...keys.map(k => s.count[k]), m.notes]); });
    return rows.map(r => r.map(cell).join(',')).join('\r\n');
  }
  function say(text) { const m = $('msg'); m.textContent = text; m.hidden = false; }
  $('expJson').onclick = () => download('practice-matches.json', JSON.stringify({ app: 'ftc-practice', version: 1, matches: history }, null, 1), 'application/json');
  $('expCsv').onclick = () => download('practice-matches.csv', csv(), 'text/csv');
  $('imp').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (data.app !== 'ftc-practice' || !Array.isArray(data.matches)) throw 0;
      const have = new Set(history.map(m => m.id)); let n = 0;
      data.matches.map(clean).filter(Boolean).forEach(m => { if (!have.has(m.id)) { have.add(m.id); history.push(m); n++; } });
      history.sort((a, b) => Date.parse(a.date) - Date.parse(b.date)); write(KEY, history); renderHistory();
      say('Imported ' + n + ' new match' + (n === 1 ? '' : 'es') + '.');
    } catch (err) { say('That file is not a Practice Match export.'); }
    e.target.value = '';
  };

  // ---------- start up ----------
  $('season').textContent = S.name + ': 0:30 AUTO, 0:08 transition, 2:00 TELEOP, end-game warning at 0:20.';
  $('start').onclick = start; $('reset').onclick = reset; $('undo').onclick = undo; $('save').onclick = save;
  $('cycle').onclick = cycle;
  $('notes').oninput = () => { if (saved) { saved.notes = $('notes').value; write(KEY, history); } };
  const d = read(DRAFT, null), m = d && clean(d.match);
  if (m && num(d.elapsed)) { // a match interrupted by a reload comes back paused
    draft = m; elapsed = Math.max(-LEAD, Math.min(END, d.elapsed)); prev = elapsed; state = elapsed >= END ? 'ended' : 'paused'; $('robots').value = m.robots;
  } else $('robots').value = read('ftc-practice-robots', 2);
  $('robots').onchange = () => { write('ftc-practice-robots', +$('robots').value); buildPad(); render(); };
  window.addEventListener('pagehide', () => { if (state === 'running') { elapsed = Math.min(END, now() - base); } persist(); });
  window.PracticeMatch = { cues: played };
  buildPad(); render(); renderHistory();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
