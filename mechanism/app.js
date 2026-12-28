(function () {
  'use strict';
  const M = window.FTCMech, KEY = 'ftc-mechanism-v1', $ = id => document.getElementById(id);
  const fields = Object.keys(M.DEFAULTS).filter(k => k !== 'mode' && k !== 'stages');
  function load(data) { // keep only known fields with plain values
    const o = Object.assign({}, M.DEFAULTS, { stages: [] });
    if (!data || typeof data !== 'object') return o;
    fields.forEach(k => { if (typeof data[k] === 'string' || typeof data[k] === 'number') o[k] = data[k]; });
    if (M.MODES[data.mode]) o.mode = data.mode;
    if (!M.MOTORS.some(m => m.id === o.motor)) o.motor = M.DEFAULTS.motor;
    if (Array.isArray(data.stages)) o.stages = data.stages.slice(0, 6).map(s => ({ type: ['gear', 'sprocket', 'belt'].includes(s && s.type) ? s.type : 'gear', in: +(s && s.in) || 1, out: +(s && s.out) || 1 }));
    return o;
  }
  let o;
  try { o = load(JSON.parse(localStorage.getItem(KEY))); } catch (e) { o = load(null); }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* private mode: still calculates */ } };
  function el(tag, attrs, ...kids) { const n = document.createElement(tag); for (const k in attrs || {}) n.setAttribute(k, attrs[k]); n.append(...kids); return n; }

  M.MOTORS.forEach(m => $('motor').append(el('option', { value: m.id }, m.name)));
  function fill() {
    fields.forEach(k => $(k).value = o[k]);
    document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === o.mode));
    document.querySelectorAll('[data-for]').forEach(n => n.hidden = !n.dataset.for.split(' ').includes(o.mode));
    stages();
  }
  function stages() {
    $('stages').textContent = '';
    o.stages.forEach((s, i) => {
      const type = el('select', { 'aria-label': 'Stage ' + (i + 1) + ' type' }, ...[['gear', 'Gears'], ['sprocket', 'Sprocket + chain'], ['belt', 'Belt pulleys']].map(([v, t]) => el('option', { value: v }, t)));
      type.value = s.type; type.onchange = () => { s.type = type.value; save(); };
      const teeth = (key, label) => { const n = el('input', { type: 'number', min: '1', step: '1', inputmode: 'numeric', value: s[key], 'data-stage': key, 'aria-label': 'Stage ' + (i + 1) + ' ' + label }); n.oninput = () => { s[key] = n.value; calc(); }; return el('label', {}, label, n); };
      const del = el('button', { type: 'button', class: 'btn small' }, 'Remove');
      del.onclick = () => { o.stages.splice(i, 1); stages(); calc(); };
      $('stages').append(el('div', { class: 'stage' }, el('label', {}, 'Stage ' + (i + 1), type), teeth('in', 'Driving teeth'), teeth('out', 'Driven teeth'), del));
    });
  }
  function calc() {
    const R = M.compute(o); save();
    $('results').textContent = ''; $('warnings').textContent = ''; $('steps').textContent = '';
    R.results.forEach(x => $('results').append(el('div', { class: 'stat' }, el('span', {}, x.label), el('b', {}, x.value), el('small', {}, x.note))));
    const icon = { good: 'OK', warn: 'Caution', bad: 'Warning' };
    R.warnings.forEach(w => $('warnings').append(el('p', { class: 'status w-' + w.level }, el('strong', {}, icon[w.level] + ': '), w.text)));
    R.steps.forEach(s => $('steps').append(el('li', {}, el('strong', {}, s.name), el('br'), s.words + '.', el('code', {}, s.filled))));
    $('spec').textContent = '';
    $('spec').append('Published at 12 V: ' + R.motor.rpm + ' RPM free, ' + +R.motor.stallNm.toFixed(3) + ' N.m stall, ' + R.motor.stallA + ' A stall. ', el('a', { href: R.motor.src, rel: 'noopener', target: '_blank' }, 'Source'));
    $('text').value = M.summary(o, R);
  }
  fields.forEach(k => $(k).addEventListener('input', () => {
    o[k] = $(k).value;
    if (k === 'hood') { o.transfer = o.hood === 'dual' ? 80 : 45; $('transfer').value = o.transfer; }
    calc();
  }));
  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
    o.mode = b.dataset.mode;
    o.count = { drive: 4, arm: 1, slide: 1, fly: 1 }[o.mode];
    if (o.mode === 'fly') o.motor = 'gb6000'; else if (o.motor === 'gb6000') o.motor = 'gb312';
    fill(); calc();
  });
  $('addStage').onclick = () => { if (o.stages.length < 6) { o.stages.push({ type: 'gear', in: 1, out: 2 }); stages(); calc(); } };
  $('copy').onclick = async () => {
    try { await navigator.clipboard.writeText($('text').value); $('done').textContent = 'Copied.'; }
    catch (e) { $('text').closest('details').open = true; $('text').select(); $('done').textContent = 'Press Ctrl+C to copy the selected text.'; }
  };
  $('export').onclick = () => {
    const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify({ app: 'ftc-mechanism', version: 1, inputs: o }, null, 1)], { type: 'application/json' })), download: 'mechanism.json' });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $('import').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const d = JSON.parse(await f.text()); if (d.app !== 'ftc-mechanism') throw 0; o = load(d.inputs); fill(); calc(); $('done').textContent = 'Imported.'; }
    catch (err) { $('done').textContent = 'That file is not a Mechanism Calculator export.'; }
    e.target.value = '';
  };
  fill(); calc();
})();
