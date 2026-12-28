(function () {
  const $ = id => document.getElementById(id);
  const KEY = 'ftc-outreach-v1', SINCE = '2026-01-01';
  const TYPES = ['Community', 'STEM demo', 'Mentoring a team', 'Advocacy', 'Fundraising', 'Industry/expert connection', 'Other'];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (v, max) => Math.min(max, Math.max(0, +v || 0));
  const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  const r1 = v => (Math.round(v * 100) / 100).toLocaleString('en-US');
  const newId = () => Date.now().toString(36) + '-' + Array.from(crypto.getRandomValues(new Uint32Array(2)), x => x.toString(36)).join('');

  // every record that comes from storage or a file goes through here
  function record(x) {
    if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !/^[\w-]{1,60}$/.test(x.id)) return null;
    const base = { id: x.id, updated: num(x.updated, 1e14) };
    if (x.deleted) return Object.assign(base, { deleted: true });
    if (!['event', 'meeting'].includes(x.kind) || !/^\d{4}-\d{2}-\d{2}$/.test(x.date)) return null;
    const hours = {};
    Object.entries(x.hours || {}).slice(0, 60).forEach(([n, h]) => { if (n.trim()) hours[n.trim().slice(0, 40)] = num(h, 200); });
    Object.assign(base, { kind: x.kind, date: x.date, hours, notes: str(x.notes, 2000), demo: !!x.demo });
    if (x.kind === 'meeting') return Object.assign(base, { from: str(x.from, 5), to: str(x.to, 5), length: num(x.length, 24) });
    return Object.assign(base, { name: str(x.name, 120), type: TYPES.includes(x.type) ? x.type : 'Other', length: num(x.length, 200), people: Math.round(num(x.people, 1e7)), partner: str(x.partner, 120), photo: !!x.photo });
  }
  const cleanList = a => (Array.isArray(a) ? a.map(record).filter(Boolean) : []);
  const cleanMembers = s => [...new Set(String(s || '').split(',').map(n => n.trim().slice(0, 40)).filter(Boolean))].slice(0, 60);

  let state = { members: [], items: [] }, kind = 'event', editing = null;
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d) state = { members: cleanMembers((d.members || []).join(',')), items: cleanList(d.items) }; } catch (e) { say('Could not read the saved log on this device.', true); }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { say('This browser could not save. Download a backup now.', true); }
  }
  function say(msg, error) { $('status').hidden = false; $('status').className = 'status' + (error ? ' error' : ''); $('status').textContent = msg; }

  const live = () => state.items.filter(x => !x.deleted).sort((a, b) => b.date.localeCompare(a.date) || b.updated - a.updated);
  const counted = () => live().filter(x => $('period').value === 'all' || x.date >= SINCE);

  function stats(list) {
    const ev = list.filter(x => x.kind === 'event'), mt = list.filter(x => x.kind === 'meeting');
    const sum = (a, f) => a.reduce((t, x) => t + f(x), 0), ph = x => Object.values(x.hours).reduce((a, b) => a + b, 0);
    const members = {};
    state.members.forEach(n => members[n] = { out: 0, meet: 0 });
    list.forEach(x => Object.entries(x.hours).forEach(([n, h]) => { (members[n] = members[n] || { out: 0, meet: 0 })[x.kind === 'event' ? 'out' : 'meet'] += h; }));
    const types = TYPES.map(t => { const m = ev.filter(x => x.type === t); return { label: t, count: m.length, hours: sum(m, x => x.length), people: sum(m, x => x.people) }; }).filter(t => t.count);
    const months = {};
    ev.forEach(x => { const k = x.date.slice(0, 7); months[k] = (months[k] || 0) + x.length; });
    const keys = Object.keys(months).sort(), timeline = [];
    if (keys.length) for (let [y, m] = keys[0].split('-').map(Number); timeline.length < 36; m === 12 ? (y++, m = 1) : m++) {
      const k = y + '-' + String(m).padStart(2, '0');
      timeline.push({ label: new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }), hours: months[k] || 0 });
      if (k >= keys[keys.length - 1]) break;
    }
    return { events: ev.length, meetings: mt.length, outHours: sum(ev, x => x.length), outPerson: sum(ev, ph), reached: sum(ev, x => x.people), meetHours: sum(mt, x => x.length), meetPerson: sum(mt, ph),
      partners: new Set(ev.map(x => x.partner.trim().toLowerCase()).filter(Boolean)).size, types, timeline, members, demo: list.some(x => x.demo) };
  }
  const tiles = s => [[r1(s.outHours), 'outreach hours'], [r1(s.outPerson), 'outreach person-hours'], [r1(s.reached), 'people reached'], [r1(s.events), 'outreach events'],
    [r1(s.partners), 'partner organizations'], [r1(s.meetings), 'team meetings'], [r1(s.meetHours), 'meeting hours'], [r1(s.meetPerson), 'meeting person-hours']];
  const typeTable = s => `<table><thead><tr><th>Type</th><th>Events</th><th>Hours</th><th>People reached</th></tr></thead><tbody>${s.types.map(t => `<tr><td>${t.label}</td><td>${t.count}</td><td>${r1(t.hours)}</td><td>${r1(t.people)}</td></tr>`).join('') || '<tr><td colspan="4">No events yet</td></tr>'}</tbody></table>`;

  function render() {
    const list = counted(), s = stats(list);
    $('nodemo').hidden = !live().some(x => x.demo);
    $('tiles').innerHTML = tiles(s).map(t => `<div class="tile"><b>${t[0]}</b><span>${t[1]}</span></div>`).join('');
    const bars = (title, rows, key, unit) => {
      const max = Math.max(1, ...rows.map(x => x[key]));
      return `<div><h3>${title}</h3>${rows.length ? `<ul class="bars">${rows.map(x => `<li title="${esc(x.label)}: ${r1(x[key])} ${unit}"><span>${esc(x.label)}</span><span><i style="width:${x[key] / max * 100}%"></i></span><b>${r1(x[key])}</b></li>`).join('')}</ul>` : '<p class="note">Nothing to chart yet.</p>'}</div>`;
    };
    $('charts').innerHTML = bars('Events by type', s.types, 'count', 'events') + bars('Outreach hours by month', s.timeline, 'hours', 'hours');
    const mem = Object.entries(s.members);
    $('tables').innerHTML = `<div class="scroll">${typeTable(s)}</div><div class="scroll"><table><thead><tr><th>Month</th><th>Outreach hours</th></tr></thead><tbody>${s.timeline.map(t => `<tr><td>${t.label}</td><td>${r1(t.hours)}</td></tr>`).join('')}</tbody></table></div>
      <div class="scroll"><table><thead><tr><th>Member</th><th>Outreach hours</th><th>Meeting hours</th></tr></thead><tbody>${mem.map(([n, m]) => `<tr><td>${esc(n)}</td><td>${r1(m.out)}</td><td>${r1(m.meet)}</td></tr>`).join('') || '<tr><td colspan="3">Add team members above</td></tr>'}</tbody></table></div>`;
    const all = live();
    $('log').innerHTML = all.length ? `<table class="log"><thead><tr><th>Date</th><th>What</th><th>Numbers</th><th><span class="sr">Actions</span></th></tr></thead><tbody>${all.map(x => `<tr data-id="${x.id}">
      <td>${x.date}</td>
      <td><b>${x.kind === 'meeting' ? 'Team meeting' : esc(x.name)}</b>${x.demo ? ' <span class="chip gold">Sample</span>' : ''}<br><span class="note">${x.kind === 'meeting' ? esc(x.from + ' to ' + x.to) : esc(x.type + (x.partner ? ' · ' + x.partner : '') + (x.photo ? ' · photo' : ''))}${x.notes ? '<br>' + esc(x.notes) : ''}</span></td>
      <td>${r1(x.length)} h, ${Object.keys(x.hours).length} members${x.kind === 'event' ? '<br>' + r1(x.people) + ' reached' : ''}</td>
      <td><button type="button" class="btn small" data-edit>Edit</button><button type="button" class="btn small" data-del>Delete</button></td></tr>`).join('')}</tbody></table>` : '<p class="note">The log is empty. Add your first event above, or try the sample data.</p>';
  }

  /* ---------- form ---------- */
  function people(hours) {
    const names = [...new Set([...state.members, ...Object.keys(hours || {})])];
    const meet = kind === 'meeting';
    $('wholabel').textContent = meet ? 'Who attended' : 'Who took part, and hours each';
    $('people').innerHTML = names.length ? names.map((n, i) => {
      const on = hours && n in hours;
      return `<div data-name="${esc(n)}"><label class="check"><input type="checkbox" ${on ? 'checked' : ''}> ${esc(n)}</label>${meet ? '' : `<input type="number" min="0" max="200" step="0.25" inputmode="decimal" aria-label="Hours for ${esc(n)}" value="${on ? hours[n] : ''}">`}</div>`;
    }).join('') : '<p class="note">Add team member names above to record hours per person.</p>';
    $('people').querySelectorAll('[data-name]').forEach(d => {
      const box = d.querySelector('[type=checkbox]'), h = d.querySelector('[type=number]');
      if (!h) return;
      box.onchange = () => { h.value = box.checked ? $('length').value : ''; };
      h.oninput = () => { box.checked = h.value !== ''; };
    });
  }
  function picked() {
    const out = {};
    $('people').querySelectorAll('[data-name]').forEach(d => {
      if (!d.querySelector('[type=checkbox]').checked) return;
      const h = d.querySelector('[type=number]');
      out[d.dataset.name] = h ? num(h.value === '' ? $('length').value : h.value, 200) : 0;
    });
    return out;
  }
  function setKind(k, keep) {
    const who = keep ? picked() : {};
    kind = k;
    $('k-event').setAttribute('aria-pressed', String(k === 'event')); $('k-meeting').setAttribute('aria-pressed', String(k === 'meeting'));
    document.querySelectorAll('.ev').forEach(e => e.hidden = k !== 'event');
    document.querySelectorAll('.mt').forEach(e => e.hidden = k !== 'meeting');
    $('name').required = $('length').required = k === 'event';
    $('from').required = $('to').required = k === 'meeting';
    $('submit').textContent = editing ? 'Save changes' : k === 'event' ? 'Add event' : 'Add meeting';
    people(who);
  }
  const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  function reset() {
    editing = null; $('form').reset(); $('date').value = today(); $('cancel').hidden = true; $('formerr').textContent = '';
    setKind(kind);
  }
  $('form').onsubmit = e => {
    e.preventDefault();
    const hours = picked();
    const x = { id: editing || newId(), updated: Date.now(), kind, date: $('date').value, hours, notes: $('notes').value.trim() };
    if (kind === 'meeting') {
      const mins = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
      let d = mins($('to').value) - mins($('from').value);
      if (!(d > 0)) return $('formerr').textContent = 'The end time must be after the start time.';
      Object.assign(x, { from: $('from').value, to: $('to').value, length: d / 60 });
      Object.keys(hours).forEach(n => hours[n] = d / 60);
    } else {
      if (!$('name').value.trim()) return $('formerr').textContent = 'Give the event a name.';
      Object.assign(x, { name: $('name').value.trim(), type: $('type').value, length: $('length').value, people: $('reached').value, partner: $('partner').value.trim(), photo: $('photo').checked });
    }
    const rec = record(x);
    if (!rec) return $('formerr').textContent = 'Check the date.';
    const was = editing;
    state.items = state.items.filter(i => i.id !== rec.id).concat(rec);
    save(); reset(); render();
    say(was ? 'Changes saved.' : 'Added to the log.' + (rec.date < SINCE ? ' It is dated before January 1, 2026, so the default period does not count it.' : ''));
  };
  $('log').onclick = e => {
    const row = e.target.closest('[data-id]'); if (!row) return;
    const x = state.items.find(i => i.id === row.dataset.id);
    if (e.target.matches('[data-del]')) {
      if (!confirm('Delete this entry?')) return;
      state.items = state.items.map(i => i.id === x.id ? { id: x.id, updated: Date.now(), deleted: true } : i);
      if (editing === x.id) reset();
      save(); render(); say('Entry deleted.');
    } else if (e.target.matches('[data-edit]')) {
      editing = x.id; setKind(x.kind);
      $('date').value = x.date; $('notes').value = x.notes;
      if (x.kind === 'meeting') { $('from').value = x.from; $('to').value = x.to; }
      else { $('name').value = x.name; $('type').value = x.type; $('length').value = x.length; $('reached').value = x.people; $('partner').value = x.partner; $('photo').checked = x.photo; }
      people(x.hours); $('cancel').hidden = false; $('form').scrollIntoView(); $('date').focus();
    }
  };

  /* ---------- exports ---------- */
  function download(name, blob) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const periodText = () => $('period').value === 'all' ? 'All logged activity' : 'Since January 1, 2026';
  function csv() {
    const cell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const rows = [['Kind', 'Date', 'Name', 'Type', 'Length (h)', 'Person-hours', 'Members and hours', 'People reached', 'Partner', 'Photo', 'Start', 'End', 'Notes', 'Sample data']];
    counted().slice().reverse().forEach(x => rows.push([x.kind, x.date, x.name || 'Team meeting', x.type || '', x.length, Object.values(x.hours).reduce((a, b) => a + b, 0),
      Object.entries(x.hours).map(([n, h]) => n + ' ' + h).join('; '), x.kind === 'event' ? x.people : '', x.partner || '', x.photo ? 'yes' : '', x.from || '', x.to || '', x.notes, x.demo ? 'SAMPLE' : '']));
    download('outreach-log.csv', new Blob(['﻿' + rows.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
  }
  function png() {
    const s = stats(counted()), types = s.types, months = s.timeline.slice(-12);
    const W = 1600, top = 480, rowH = 56;
    const H = top + 110 + Math.max(1, types.length) * rowH + 370;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const text = (t, x, y, size, weight, color, align) => { g.font = `${weight || 400} ${size}px ${size > 30 ? 'Montserrat' : 'Inter'}, sans-serif`; g.fillStyle = color || '#111'; g.textAlign = align || 'left'; g.fillText(t, x, y); };
    const rect = (x, y, w, h, color) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
    rect(0, 0, W, H, '#fff'); rect(0, 0, W, 12, '#F2B705');
    text('Outreach summary', 60, 90, 56, 800);
    text(periodText() + (s.demo ? '  ·  INCLUDES SAMPLE DATA' : ''), 60, 132, 26, 600, s.demo ? '#b3261e' : '#555');
    tiles(s).forEach((t, i) => {
      const x = 60 + (i % 4) * 375, y = 170 + Math.floor(i / 4) * 140;
      rect(x, y, 355, 6, '#F2B705'); text(t[0], x, y + 72, 56, 800); text(t[1], x, y + 108, 24, 600, '#555');
    });
    let y = top + 30;
    text('Events by type', 60, y, 32, 700); text('Events', 1100, y, 22, 600, '#555', 'right'); text('Hours', 1300, y, 22, 600, '#555', 'right'); text('People', 1540, y, 22, 600, '#555', 'right');
    const max = Math.max(1, ...types.map(t => t.count));
    types.forEach(t => {
      y += rowH; rect(60, y - 36, 1480, 1, '#e3e3e0');
      text(t.label, 60, y, 24, 600); rect(400, y - 20, 560 * t.count / max, 24, '#a87b00');
      text(r1(t.count), 1100, y, 24, 400, '#111', 'right'); text(r1(t.hours), 1300, y, 24, 400, '#111', 'right'); text(r1(t.people), 1540, y, 24, 400, '#111', 'right');
    });
    if (!types.length) { y += rowH; text('No events yet', 60, y, 24, 400, '#555'); }
    y += 80; text('Outreach hours by month' + (s.timeline.length > 12 ? ' (last 12)' : ''), 60, y, 32, 700);
    const base = y + 280, mh = Math.max(1, ...months.map(m => m.hours)), slot = 1480 / Math.max(6, months.length);
    rect(60, base, 1480, 2, '#888');
    months.forEach((m, i) => {
      const x = 60 + i * slot + slot / 2, h = 210 * m.hours / mh;
      rect(x - 28, base - h, 56, h, '#a87b00'); text(r1(m.hours), x, base - h - 10, 22, 600, '#111', 'center'); text(m.label.replace(' 20', " '"), x, base + 34, 20, 400, '#555', 'center');
    });
    c.toBlob(b => download('outreach-summary.png', b));
  }
  function printSheet() {
    const s = stats(counted());
    const top = counted().filter(x => x.kind === 'event').sort((a, b) => b.people - a.people).slice(0, 6);
    $('printsheet').innerHTML = `<h1>Outreach summary</h1><p>${periodText()}${s.demo ? ' · <b>INCLUDES SAMPLE DATA</b>' : ''} · printed ${today()}</p>
      <table><tbody>${[0, 1, 2, 3].map(i => `<tr>${[tiles(s)[i], tiles(s)[i + 4]].map(t => `<td>${t[1]}</td><td><b>${t[0]}</b></td>`).join('')}</tr>`).join('')}</tbody></table>
      <h2>By type</h2>${typeTable(s)}
      <h2>Largest events by people reached</h2><table><thead><tr><th>Event</th><th>Date</th><th>Hours</th><th>Reached</th></tr></thead><tbody>${top.map(x => `<tr><td>${esc(x.name)}${x.partner ? ' (' + esc(x.partner) + ')' : ''}</td><td>${x.date}</td><td>${r1(x.length)}</td><td>${r1(x.people)}</td></tr>`).join('')}</tbody></table>`;
  }

  /* ---------- files ---------- */
  const fileText = () => JSON.stringify({ tool: 'ftc-outreach', version: 1, members: state.members, items: state.items }, null, 2);
  const fileName = () => 'outreach-log-' + today() + '.json';
  async function readFile(input) {
    const f = input.files[0]; input.value = '';
    if (!f) return null;
    try {
      if (f.size > 5e6) throw new Error();
      const d = JSON.parse(await f.text());
      if (d.tool !== 'ftc-outreach' || !Array.isArray(d.items)) throw new Error();
      return { members: cleanMembers((Array.isArray(d.members) ? d.members : []).join(',')), items: cleanList(d.items) };
    } catch (e) { say('That file is not an outreach log backup.', true); return null; }
  }
  $('merge').onchange = async e => {
    const d = await readFile(e.target); if (!d) return;
    const map = new Map(state.items.map(x => [x.id, x]));
    let added = 0, updated = 0;
    d.items.forEach(x => {
      const mine = map.get(x.id);
      if (!mine) { map.set(x.id, x); if (!x.deleted) added++; }
      else if (x.updated > mine.updated) { map.set(x.id, x); updated++; }
    });
    state.items = [...map.values()]; state.members = cleanMembers(state.members.concat(d.members).join(','));
    save(); $('members').value = state.members.join(', '); reset(); render();
    say(`Merged: ${added} new, ${updated} updated. Nothing counted twice.`);
  };
  $('restore').onchange = async e => {
    const d = await readFile(e.target); if (!d) return;
    if (!confirm('Replace everything in this log with the backup?')) return;
    state = d; save(); $('members').value = state.members.join(', '); reset(); render(); say('Backup restored.');
  };
  $('backup').onclick = () => download(fileName(), new Blob([fileText()], { type: 'application/json' }));
  $('share').onclick = async () => {
    const file = new File([fileText()], fileName(), { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Outreach log' }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    download(fileName(), file); say('File downloaded. Send it to your teammate and have them use "Merge".');
  };
  $('csv').onclick = csv;
  $('png').onclick = async () => { try { await document.fonts.ready; } catch (e) { /* default font */ } png(); };
  $('print').onclick = () => { printSheet(); window.print(); };
  window.addEventListener('beforeprint', printSheet);

  /* ---------- sample data ---------- */
  $('demo').onclick = () => {
    if (live().some(x => x.demo)) return say('Sample data is already in the log.');
    const who = ['Sample Member A', 'Sample Member B', 'Sample Member C'];
    const ev = (i, date, name, type, length, reached, partner) => record({ id: 'demo-' + i, updated: Date.now(), demo: true, kind: 'event', date, name: 'SAMPLE: ' + name, type, length, people: reached, partner, photo: i % 2 === 0, notes: 'Made-up example.', hours: Object.fromEntries(who.slice(0, 2 + i % 2).map(n => [n, length])) });
    const demo = [ev(1, '2026-02-14', 'Robot day at Example Library', 'STEM demo', 3, 80, 'Example Library (fake)'), ev(2, '2026-04-04', 'Imaginary Park festival booth', 'Community', 5, 240, 'Imaginary Park (fake)'),
      ev(3, '2026-06-20', 'Coaching made-up team 00000', 'Mentoring a team', 2, 9, 'Team 00000 (fake)'), ev(4, '2026-09-12', 'Pretend bake sale', 'Fundraising', 4, 60, ''),
      ev(5, '2026-11-07', 'Talk with a fictional engineer', 'Industry/expert connection', 1.5, 1, 'Acme Widgets (fake)'), ev(6, '2026-12-05', 'Second library demo', 'STEM demo', 2.5, 55, 'Example Library (fake)'),
      record({ id: 'demo-7', updated: Date.now(), demo: true, kind: 'meeting', date: '2026-12-08', from: '17:00', to: '19:00', length: 2, notes: 'Made-up meeting.', hours: Object.fromEntries(who.map(n => [n, 2])) })];
    state.items = state.items.filter(x => !x.id.startsWith('demo-')).concat(demo);
    save(); render(); say('Sample data added. It is fake and marked SAMPLE. Remove it before you use any numbers.');
  };
  // sample entries are deleted outright, so they can be added again later
  $('nodemo').onclick = () => { state.items = state.items.filter(x => !x.id.startsWith('demo-')); save(); reset(); render(); say('Sample data removed.'); };

  $('type').innerHTML = TYPES.map(t => `<option>${t}</option>`).join('');
  $('members').value = state.members.join(', ');
  $('members').onchange = () => { const who = picked(); state.members = cleanMembers($('members').value); $('members').value = state.members.join(', '); save(); people(who); render(); };
  $('k-event').onclick = () => setKind('event', true); $('k-meeting').onclick = () => setKind('meeting', true);
  $('cancel').onclick = reset; $('period').onchange = render;
  reset(); render();
})();
