/* Battery Tracker. Thresholds and their sources are in SOURCES.md. */
(function () {
'use strict';
const KEY = 'ftcot-battery-v1';
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const IR_LIMIT = { low: 200, average: 160, high: 130 }; // goBILDA guidance, milliohms
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const blank = () => ({ draw: 'average', rotate: 'best', batteries: [] });

let db, selected = null, tab = 'fleet';
try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) { db = null; }
if (!db || !Array.isArray(db.batteries)) db = blank();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { say('Could not save in this browser. Export a backup now.', true); } };
function say(m, err) { const s = $('#msg'); s.textContent = m; s.hidden = !m; s.className = 'status' + (err ? ' error' : ''); }

const num = v => v === '' || v == null || !isFinite(+v) ? null : +v;
const logsOf = b => b.logs.slice().sort((a, c) => a.date.localeCompare(c.date));
const series = (b, k) => logsOf(b).filter(l => num(l[k]) != null).map(l => ({ date: l.date, v: +l[k] }));
const median = a => { const s = a.slice().sort((x, y) => x - y), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : null; };
const latest = a => a.length ? a[a.length - 1].v : null;
const matchesOf = b => (b.uses || []).length + b.logs.reduce((s, l) => s + (num(l.matches) || 0), 0);
const cyclesOf = b => (b.charges || 0) + b.logs.reduce((s, l) => s + (num(l.cycles) || 0), 0);

/* Score 0-100 with every deduction listed. */
function health(b) {
  const limit = IR_LIMIT[db.draw], irs = series(b, 'ir'), rests = series(b, 'rest');
  const ir = median(irs.slice(-3).map(x => x.v)), rest = latest(rests);
  const why = [], warn = []; let score = 100, retire = false, stop = false;
  const off = (n, text) => { score -= n; why.push({ n, text }); };
  if (b.logs.some(l => l.swelled)) { stop = true; off(100, 'Logged as swelled or damaged case. Stop using it (rule of thumb).'); }
  if (ir != null) {
    const r = ir / limit;
    if (r > 1) { retire = true; off(50, 'Internal resistance ' + Math.round(ir) + ' mΩ is above the ' + limit + ' mΩ goBILDA limit for your robot.'); }
    else if (r > 0.6) off(Math.round((r - 0.6) * 75), 'Internal resistance ' + Math.round(ir) + ' mΩ is getting close to the ' + limit + ' mΩ limit (scaled deduction, our rule of thumb).');
    if (irs.length > 1 && latest(irs) > irs[0].v * 1.25) off(10, 'Internal resistance rose more than 25% since the first reading (rule of thumb).');
  }
  if (rest != null) {
    if (rest < 9) { retire = true; off(60, 'Resting voltage ' + rest + ' V is below REV\'s 9.0 V no-load minimum.'); }
    else if (rest < 12) off(30, 'Charged resting voltage under 12.0 V: possible weak cell or bad charge (rule of thumb).');
    else if (rest < 12.8) off(15, 'Charged resting voltage under 12.8 V is low for a freshly charged pack (rule of thumb).');
  }
  const loads = series(b, 'load');
  if (loads.length > 1 && loads[0].v - latest(loads) > 0.5) off(10, 'Voltage under load fell ' + (loads[0].v - latest(loads)).toFixed(1) + ' V since the first reading (rule of thumb, compare the same test).');
  const age = b.purchased ? (Date.now() - new Date(b.purchased)) / 3.156e10 : null;
  if (age > 3) off(20, 'More than 3 years old (rule of thumb).'); else if (age > 2) off(10, 'More than 2 years old (rule of thumb).');
  if (b.logs.some(l => l.dropped)) off(15, 'Has been dropped. Inspect the case, wires and fuse (rule of thumb).');
  score = Math.max(0, Math.round(score));
  const hasData = ir != null || rest != null || stop;
  let status, cls;
  if (b.retired) { status = 'Retired'; cls = ''; }
  else if (stop) { status = 'Stop using'; cls = 'bad'; }
  else if (retire || (hasData && score < 50)) { status = 'Retire soon'; cls = 'bad'; }
  else if (!hasData) { status = 'Needs a reading'; cls = 'gold'; }
  else if (score < 75) { status = 'Practice'; cls = 'gold'; }
  else { status = 'Competition'; cls = 'good'; }
  if (ir == null && !stop) warn.push('No internal resistance reading yet, so the score is less certain.');
  return { score: hasData ? score : null, status, cls, why, warn, ir, rest, stop, retire: retire || stop };
}
/* Lowest IR first (goBILDA), batteries without IR after them by score. */
function ranking() {
  return db.batteries.filter(b => !b.retired).map(b => ({ b, h: health(b) })).filter(x => !x.h.retire)
    .sort((a, c) => (a.h.ir == null ? 1e9 : a.h.ir) - (c.h.ir == null ? 1e9 : c.h.ir) || (c.h.score || 0) - (a.h.score || 0) || a.b.name.localeCompare(c.b.name, undefined, { numeric: true }));
}
function queue() {
  const q = ranking().filter(x => x.b.charged);
  const last = b => (b.uses || []).length ? b.uses[b.uses.length - 1] : 0;
  if (db.rotate === 'rest') q.sort((a, c) => last(a.b) - last(c.b));
  if (db.rotate === 'even') q.sort((a, c) => matchesOf(a.b) - matchesOf(c.b) || last(a.b) - last(c.b));
  return q;
}

/* ---------- charts ---------- */
function chart(data, title, unit, limit) {
  if (data.length < 2) return '<div class="card"><h3>' + title + '</h3><p class="note">' + (data.length ? data[0].v + ' ' + unit + ' on ' + data[0].date + '. Add another reading to see a trend.' : 'No readings yet.') + '</p></div>';
  const W = 420, H = 180, L = 44, R = 12, T = 10, B = 24;
  const vals = data.map(d => d.v).concat(limit ? [limit] : []);
  let lo = Math.min(...vals), hi = Math.max(...vals); const pad = (hi - lo) * 0.1 || 1; lo -= pad; hi += pad;
  const t = data.map(d => Date.parse(d.date)), t0 = t[0], span = t[t.length - 1] - t0;
  const x = i => L + (W - L - R) * (span ? (t[i] - t0) / span : i / (data.length - 1)), y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  const dec = hi - lo < 5 ? 1 : 0;
  let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + title + ' from ' + data[0].v + ' to ' + data[data.length - 1].v + ' ' + unit + '">';
  [lo + pad, (lo + hi) / 2, hi - pad].forEach(v => s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="#e3e3e0"/><text x="' + (L - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + v.toFixed(dec) + '</text>');
  if (limit) s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(limit) + '" y2="' + y(limit) + '" stroke="#b3261e" stroke-dasharray="5 4"/><text x="' + (W - R) + '" y="' + (y(limit) - 4) + '" text-anchor="end" fill="#b3261e">limit ' + limit + '</text>';
  s += '<polyline fill="none" stroke="#a87b00" stroke-width="2" points="' + data.map((d, i) => x(i) + ',' + y(d.v)).join(' ') + '"/>';
  data.forEach((d, i) => s += '<circle cx="' + x(i) + '" cy="' + y(d.v) + '" r="4" fill="#a87b00" tabindex="0"><title>' + d.date + ': ' + d.v + ' ' + unit + '</title></circle>');
  s += '<text x="' + L + '" y="' + (H - 6) + '">' + data[0].date + '</text><text x="' + (W - R) + '" y="' + (H - 6) + '" text-anchor="end">' + data[data.length - 1].date + '</text></svg>';
  return '<div class="card"><h3>' + title + ' (' + unit + ')</h3>' + s + '</div>';
}

/* ---------- render ---------- */
const chip = h => '<span class="chip ' + h.cls + '">' + h.status + '</span>';
const scoreText = h => h.score == null ? '-' : h.score;
function renderFleet() {
  const all = db.batteries.map(b => ({ b, h: health(b) })).sort((a, c) => a.b.name.localeCompare(c.b.name, undefined, { numeric: true }));
  const bad = all.filter(x => !x.b.retired && x.h.retire || x.h.status === 'Retire soon');
  $('#alerts').innerHTML = bad.length ? '<div class="status error"><b>Retire soon:</b> ' + bad.map(x => esc(x.b.name)).join(', ') + '. Open each one to see why.</div>' : '';
  $('#fleet').innerHTML = all.length ? '<div class="scroll"><table><thead><tr><th>Battery</th><th>Score</th><th>Status</th><th>IR mΩ</th><th>Rest V</th><th>Matches</th></tr></thead><tbody>' +
    all.map(x => '<tr' + (x.b.id === selected ? ' class="sel"' : '') + '><td><button class="link" data-open="' + x.b.id + '">' + esc(x.b.name) + '</button></td><td><b>' + scoreText(x.h) + '</b></td><td>' + chip(x.h) + '</td><td>' + (x.h.ir == null ? '-' : Math.round(x.h.ir)) + '</td><td>' + (x.h.rest == null ? '-' : x.h.rest) + '</td><td>' + matchesOf(x.b) + '</td></tr>').join('') + '</tbody></table></div>'
    : '<p>No batteries yet. Add one above, or press <b>Demo data</b> to look around.</p>';
  const rk = ranking().filter(x => x.h.score != null).slice(0, 4);
  $('#best').innerHTML = rk.length ? '<ol>' + rk.map(x => '<li><b>' + esc(x.b.name) + '</b> <span class="note">' + (x.h.ir == null ? 'no IR reading' : Math.round(x.h.ir) + ' mΩ') + ', score ' + x.h.score + '</span></li>').join('') + '</ol>' : '<p class="note">Log readings to get a ranking.</p>';
  renderDetail();
}
function renderDetail() {
  const b = db.batteries.find(x => x.id === selected), el = $('#detail');
  if (!b) { el.hidden = true; el.innerHTML = ''; return; }
  const h = health(b); el.hidden = false;
  el.innerHTML = '<section class="card"><div class="head"><h2 tabindex="-1" id="dname">' + esc(b.name) + '</h2>' + chip(h) + '<span class="score">' + scoreText(h) + '<small>/100</small></span></div>' +
    '<p class="note">' + esc(b.type || 'Type not set') + (b.purchased ? ' · bought ' + esc(b.purchased) : '') + ' · ' + matchesOf(b) + ' matches · ' + cyclesOf(b) + ' charge cycles</p>' +
    '<h3>Why this score</h3><ul>' + (h.why.map(w => '<li>-' + w.n + ': ' + esc(w.text) + '</li>').join('') || '<li>' + (h.score == null ? 'No readings yet.' : 'No deductions.') + '</li>') + h.warn.map(w => '<li class="note">' + w + '</li>').join('') + '</ul>' +
    '<h3>Add a reading</h3><form id="logform" class="fields">' +
    field('date', 'Date', 'type="date" required value="' + today() + '"') + field('rest', 'Resting V after charge', 'type="number" step="0.01" min="0" max="20"') +
    field('load', 'V under load', 'type="number" step="0.01" min="0" max="20"') + field('amps', 'Load current A (optional)', 'type="number" step="0.1" min="0" max="100"') +
    field('ir', 'Internal resistance mΩ', 'type="number" step="1" min="0" max="5000"') + field('played', 'Matches used', 'type="number" min="0" step="1"') +
    field('cycles', 'Charge cycles', 'type="number" min="0" step="1"') + field('notes', 'Notes', 'maxlength="300"') +
    '<label class="inline"><input type="checkbox" name="dropped"> Dropped</label><label class="inline"><input type="checkbox" name="swelled"> Swelled or case damaged</label>' +
    '<button class="btn gold">Save reading</button></form><p class="note">No analyzer? Enter both voltages and the current drawn and resistance is estimated as (resting - loaded) / amps. Compare estimates only with others made the same way.</p>' +
    '<div class="actions"><button class="btn small" data-retire="' + b.id + '">' + (b.retired ? 'Return to service' : 'Retire battery') + '</button><button class="btn small" data-del="' + b.id + '">Delete</button></div></section>' +
    '<div class="grid g2 charts">' + chart(series(b, 'ir'), 'Internal resistance', 'mΩ', IR_LIMIT[db.draw]) + chart(series(b, 'rest'), 'Resting voltage', 'V') + chart(series(b, 'load'), 'Voltage under load', 'V') + '</div>' +
    (b.logs.length ? '<details class="card"><summary>All readings as a table</summary><div class="scroll"><table><thead><tr><th>Date</th><th>Rest V</th><th>Load V</th><th>IR mΩ</th><th>Matches</th><th>Cycles</th><th>Notes</th><th></th></tr></thead><tbody>' +
      logsOf(b).reverse().map(l => '<tr><td>' + esc(l.date) + '</td>' + ['rest', 'load', 'ir', 'matches', 'cycles'].map(k => '<td>' + (num(l[k]) == null ? '-' : +l[k]) + '</td>').join('') + '<td>' + esc([l.notes, l.dropped ? 'dropped' : '', l.swelled ? 'swelled' : ''].filter(Boolean).join('; ')) + '</td><td><button class="link" data-dellog="' + b.logs.indexOf(l) + '" aria-label="Delete reading from ' + esc(l.date) + '">delete</button></td></tr>').join('') + '</tbody></table></div></details>' : '');
}
const field = (name, label, attrs) => '<div><label for="f_' + name + '">' + label + '</label><input id="f_' + name + '" name="' + name + '" ' + attrs + '></div>';
function renderMatch() {
  const q = queue(), next = q[0];
  $('#next').innerHTML = next ? '<p class="note">Use this battery next</p><p class="big">' + esc(next.b.name) + '</p><p>' + chip(next.h) + ' ' + (next.h.ir == null ? '' : Math.round(next.h.ir) + ' mΩ · ') + matchesOf(next.b) + ' matches so far</p><button class="btn gold" data-use="' + next.b.id + '">I put ' + esc(next.b.name) + ' in the robot</button>' +
    (q.length > 1 ? '<p class="note">Then: ' + q.slice(1, 4).map(x => esc(x.b.name)).join(', ') + '</p>' : '') : '<p class="big">No charged battery</p><p class="note">Mark one as charged below.</p>';
  $('#charging').innerHTML = db.batteries.filter(b => !b.retired).map(b => { const h = health(b); return '<li><span><b>' + esc(b.name) + '</b> ' + (h.retire ? '<span class="chip bad">not for matches</span>' : b.charged ? '<span class="chip good">charged</span>' : '<span class="chip gold">on charger / used</span>') + '</span><button class="btn small" data-charge="' + b.id + '">' + (b.charged ? 'Mark not charged' : 'Mark charged') + '</button></li>'; }).join('') || '<li>No batteries yet.</li>';
}
function renderLabels() {
  const base = location.href.split('#')[0];
  $('#stickers').innerHTML = db.batteries.filter(b => !b.retired).map(b => '<div class="sticker">' + QR.svg(base + '#b=' + b.id, 'QR code for ' + b.name) + '<div><strong>' + esc(b.name) + '</strong><span>' + esc(b.type) + '</span><span>' + (b.purchased ? 'Bought ' + esc(b.purchased) : '') + '</span></div></div>').join('') || '<p>Add a battery first.</p>';
}
function render() {
  $('#draw').value = db.draw; $('#rotate').value = db.rotate;
  if (tab === 'fleet') renderFleet(); else if (tab === 'match') renderMatch(); else if (tab === 'labels') renderLabels();
  save();
}
function show(t) { tab = t; document.querySelectorAll('[data-tab]').forEach(x => x.setAttribute('aria-pressed', x.dataset.tab === t)); document.querySelectorAll('[data-panel]').forEach(p => p.hidden = p.dataset.panel !== t); render(); }

/* ---------- data in and out ---------- */
const COLS = ['name', 'type', 'purchased', 'retired', 'date', 'rest', 'load', 'ir', 'matches', 'cycles', 'dropped', 'swelled', 'notes'];
function toCsv() {
  const cell = v => { let s = v == null ? '' : String(v); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const rows = [COLS.join(',')];
  db.batteries.forEach(b => (b.logs.length ? logsOf(b) : [{}]).forEach(l => {
    const o = Object.assign({}, l, { name: b.name, type: b.type, purchased: b.purchased, retired: b.retired ? 'yes' : '', dropped: l.dropped ? 'yes' : '', swelled: l.swelled ? 'yes' : '' });
    rows.push(COLS.map(k => cell(o[k])).join(','));
  }));
  return rows.join('\r\n') + '\r\n';
}
function parseCsv(text) {
  const rows = [[]]; let cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',') { rows[rows.length - 1].push(cur); cur = ''; }
    else if (c === '\n') { rows[rows.length - 1].push(cur); cur = ''; rows.push([]); }
    else if (c !== '\r') cur += c;
  }
  if (cur || rows[rows.length - 1].length) rows[rows.length - 1].push(cur);
  return rows.filter(r => r.some(x => x !== ''));
}
const yes = v => /^(yes|true|1|x)$/i.test(v || '');
function importCsv(text) {
  const [head, ...rows] = parseCsv(text.replace(/^\uFEFF/, ''));
  const col = (head || []).map(h => h.trim().toLowerCase());
  if (!col.includes('name')) throw new Error('The CSV needs a header row with at least a "name" column.');
  let added = 0;
  rows.forEach(r => {
    const o = {}; col.forEach((c, i) => o[c] = (r[i] || '').replace(/^'(?=[=+\-@\t\r])/, ''));
    if (!o.name) return;
    let b = db.batteries.find(x => x.name === o.name);
    if (!b) { b = newBattery(o.name, o.type, o.purchased); b.retired = yes(o.retired); db.batteries.push(b); }
    if (!/^\d{4}-\d\d-\d\d$/.test(o.date || '')) return;
    const l = { date: o.date, notes: o.notes || '', dropped: yes(o.dropped), swelled: yes(o.swelled) };
    ['rest', 'load', 'ir', 'matches', 'cycles'].forEach(k => l[k] = num(o[k]));
    if (!b.logs.some(x => JSON.stringify(x) === JSON.stringify(l))) { b.logs.push(l); added++; }
  });
  return 'Imported ' + added + ' new readings.';
}
const newBattery = (name, type, purchased) => ({ id: uid(), name, type: type || '', purchased: purchased || '', retired: false, charged: true, charges: 0, uses: [], logs: [] });
function importJson(text) {
  const d = JSON.parse(text);
  if (!d || !Array.isArray(d.batteries)) throw new Error('That is not a Battery Tracker backup.');
  const clean = d.batteries.map(b => Object.assign(newBattery(String(b.name || 'Battery'), String(b.type || ''), String(b.purchased || '')), {
    id: /^[a-z0-9]+$/.test(b.id) ? b.id : uid(), retired: !!b.retired, charged: !!b.charged, charges: num(b.charges) || 0,
    uses: (b.uses || []).map(Number).filter(isFinite),
    logs: (b.logs || []).map(l => ({ date: /^\d{4}-\d\d-\d\d$/.test(l.date) ? l.date : today(), rest: num(l.rest), load: num(l.load), ir: num(l.ir), matches: num(l.matches), cycles: num(l.cycles), notes: String(l.notes || ''), dropped: !!l.dropped, swelled: !!l.swelled })) }));
  if (db.batteries.length && !confirm('Replace the ' + db.batteries.length + ' batteries here with the ' + clean.length + ' in this file?')) return 'Import cancelled.';
  db = { draw: IR_LIMIT[d.draw] ? d.draw : 'average', rotate: ['best', 'rest', 'even'].includes(d.rotate) ? d.rotate : 'best', batteries: clean };
  return 'Restored ' + clean.length + ' batteries.';
}
function demo() {
  const day = n => { const d = new Date(Date.now() - n * 864e5); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const make = (name, bought, irs, rests, extra) => {
    const b = Object.assign(newBattery(name, 'REV 12V Slim 3000mAh NiMH', day(bought)), extra || {});
    b.logs = irs.map((ir, i) => ({ date: day((irs.length - 1 - i) * 30), ir, rest: rests[i], load: +(rests[i] - ir * 0.009).toFixed(2), matches: 4 + i, cycles: 6, notes: '', dropped: false, swelled: false }));
    return b;
  };
  const list = [make('B1', 200, [98, 101, 104, 103], [13.6, 13.5, 13.5, 13.6]), make('B2', 210, [112, 118, 121, 126], [13.5, 13.4, 13.4, 13.3]),
    make('B3', 800, [128, 139, 147, 158], [13.3, 13.1, 13.0, 12.9]), make('B4', 1200, [150, 171, 188, 204], [13.0, 12.7, 12.4, 12.2]), make('B5', 90, [95, 94, 97, 96], [13.6, 13.7, 13.6, 13.6], { charged: false })];
  list[2].logs[3].dropped = true; list[2].logs[3].notes = 'fell off the cart';
  db.batteries = list;
}
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }

/* ---------- events ---------- */
$('#addform').addEventListener('submit', e => {
  e.preventDefault(); const f = e.target.elements, name = f.name.value.trim();
  if (!name) return say('Give the battery a name or number.', true);
  if (db.batteries.some(b => b.name.toLowerCase() === name.toLowerCase())) return say('There is already a battery called ' + name + '.', true);
  const b = newBattery(name, f.type.value.trim(), f.purchased.value); db.batteries.push(b); selected = b.id; e.target.reset(); say(name + ' added. Log its first reading below.'); render();
});
document.addEventListener('submit', e => {
  if (e.target.id !== 'logform') return;
  e.preventDefault(); const f = e.target.elements, b = db.batteries.find(x => x.id === selected);
  const l = { date: f.date.value, notes: f.notes.value.trim(), dropped: f.dropped.checked, swelled: f.swelled.checked };
  ['rest', 'load', 'ir', 'matches', 'cycles'].forEach(k => l[k] = num(f[k === 'matches' ? 'played' : k].value));
  const amps = num(f.amps.value);
  if (l.ir == null && amps > 0 && l.rest != null && l.load != null && l.rest > l.load) { l.ir = Math.round((l.rest - l.load) / amps * 1000); l.notes = (l.notes ? l.notes + '; ' : '') + 'IR estimated at ' + amps + ' A'; }
  if (['rest', 'load', 'ir', 'matches', 'cycles'].every(k => l[k] == null) && !l.notes && !l.dropped && !l.swelled) return say('Enter at least one value.', true);
  b.logs.push(l); say('Reading saved for ' + b.name + '.'); render();
});
document.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return; const d = t.dataset, find = id => db.batteries.find(b => b.id === id);
  if (d.tab) show(d.tab);
  else if (d.open) { selected = d.open; render(); $('#dname').focus(); }
  else if (d.retire) { const b = find(d.retire); b.retired = !b.retired; render(); }
  else if (d.del) { if (confirm('Delete ' + find(d.del).name + ' and all its readings?')) { db.batteries = db.batteries.filter(b => b.id !== d.del); selected = null; render(); } }
  else if (d.dellog !== undefined) { if (confirm('Delete this reading?')) { find(selected).logs.splice(+d.dellog, 1); render(); } }
  else if (d.use) { const b = find(d.use); b.charged = false; (b.uses = b.uses || []).push(Date.now()); say(b.name + ' recorded. Put the old battery on the charger.'); render(); }
  else if (d.charge) { const b = find(d.charge); b.charged = !b.charged; if (b.charged) b.charges = (b.charges || 0) + 1; render(); }
  else if (t.id === 'demo') { if (!db.batteries.length || confirm('Replace your batteries with demo data? Export a backup first if you want to keep them.')) { demo(); selected = db.batteries[2].id; say('Demo data loaded. These batteries are made up.'); render(); } }
  else if (t.id === 'expJson') download('batteries-' + today() + '.json', JSON.stringify(db, null, 2), 'application/json');
  else if (t.id === 'expCsv') download('batteries-' + today() + '.csv', toCsv(), 'text/csv');
  else if (t.id === 'print') window.print();
});
$('#file').addEventListener('change', e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  f.text().then(t => { try { say(t.trim()[0] === '{' ? importJson(t) : importCsv(t)); selected = null; render(); } catch (err) { say(err.message, true); } });
});
$('#draw').addEventListener('change', e => { db.draw = e.target.value; render(); });
$('#rotate').addEventListener('change', e => { db.rotate = e.target.value; render(); });
function fromHash() {
  const m = location.hash.match(/^#b=([a-z0-9]+)$/); if (!m) return;
  if (db.batteries.some(b => b.id === m[1])) { selected = m[1]; show('fleet'); $('#detail').scrollIntoView(); }
  else say('This browser has no data for that battery. Scan with the device that keeps your log, or import its backup here.', true);
}
window.addEventListener('hashchange', fromHash);
render(); fromHash();
window.Batteries = { health, ranking, toCsv, importCsv, get: () => db };
})();
