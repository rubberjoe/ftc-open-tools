(function () {
  const $ = id => document.getElementById(id);
  const KEY = 'ftc-interview-v1';
  const Q = [];
  AWARDS.forEach(a => a.q.forEach((text, i) => Q.push({ id: a.id + '-' + i, award: a, text })));
  const byId = Object.fromEntries(Q.map(q => [q.id, q]));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function clean(d) {
    const s = { members: '', presmin: 5, qsec: 60, qamin: 5, stats: {}, people: {} };
    if (!d || typeof d !== 'object') return s;
    if (typeof d.members === 'string') s.members = d.members.slice(0, 300);
    for (const [k, lo, hi] of [['presmin', 1, 10], ['qsec', 15, 300], ['qamin', 1, 20]]) if (+d[k] >= lo && +d[k] <= hi) s[k] = +d[k];
    for (const [id, v] of Object.entries(d.stats || {})) if (byId[id] && v && [1, 2, 3].includes(v.last)) s.stats[id] = { n: Math.max(1, +v.n || 1), last: v.last };
    for (const [name, n] of Object.entries(d.people || {})) if (+n > 0) s.people[name.slice(0, 40)] = +n;
    return s;
  }
  let state = clean(null);
  try { state = clean(JSON.parse(localStorage.getItem(KEY))); } catch (e) { /* start fresh */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { $('iostatus').textContent = 'This browser is not saving data. Use Export to keep it.'; } };
  const names = () => [...new Set(state.members.split(',').map(s => s.trim()).filter(Boolean))].slice(0, 30);

  /* ---------- session ---------- */
  const HELP = {
    mock: 'Timed presentation, then Q&A. The first two questions are one Machine, Creativity, and Innovation question and one Team Attributes question, like Section 6.1.2 describes.',
    rapid: 'One question at a time from every award. Keep going as long as you like.',
    drill: 'All the questions for one award, weakest first.',
  };
  let mode = 'mock', ses = null, clock = null, paused = false;

  const fmt = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const weight = q => { const s = state.stats[q.id]; return !s ? 4 : s.last === 1 ? 6 : s.last === 2 ? 2 : 1; };
  function pickFrom(pool) {
    const left = pool.filter(q => !ses.used.has(q.id));
    if (!left.length) return null;
    let r = Math.random() * left.reduce((a, q) => a + weight(q), 0);
    return left.find(q => (r -= weight(q)) < 0) || left[left.length - 1];
  }
  function nextMember() {
    const list = names();
    if (!list.length) return 'whole team';
    const score = n => (state.people[n] || 0) + (ses.turns[n] || 0) * 1000; // even turns this session first, then who has practiced least
    return list.reduce((best, n) => score(n) < score(best) ? n : best, list[0]);
  }
  function nextQuestion() {
    let q;
    if (mode === 'drill') {
      // weakest and unpracticed first
      const rank = x => { const s = state.stats[x.id]; return !s ? 1.5 : s.last; };
      q = Q.filter(x => x.award.id === $('drillaward').value && !ses.used.has(x.id)).map(x => [rank(x) + Math.random() * .4, x]).sort((a, b) => a[0] - b[0]).map(a => a[1])[0];
    } else if (mode === 'mock' && ses.count < 2) {
      const cat = ses.count === 0 ? 'Machine, Creativity, and Innovation' : 'Team Attributes';
      q = pickFrom(Q.filter(x => x.award.cat === cat));
    } else q = pickFrom(Q);
    if (!q) return finish('You have been through every question in this set.');
    ses.q = q; ses.used.add(q.id); ses.who = nextMember(); ses.qEnd = state.qsec; ses.count++;
    $('qaward').textContent = q.award.name; $('qcount').textContent = 'Question ' + ses.count;
    $('qwho').textContent = ses.who; $('qtext').textContent = q.text; $('timeup').textContent = '';
    draw();
  }
  function draw() {
    if (!ses) return;
    if (ses.phase === 'pres') { $('prestime').textContent = fmt(ses.presEnd); $('prestime').classList.toggle('low', ses.presEnd <= 30); return; }
    $('qtimer').textContent = fmt(ses.qEnd); $('qtimer').classList.toggle('low', ses.qEnd <= 10);
    if (mode === 'mock') $('qatime').textContent = ses.qaEnd > 0 ? 'Interview time left ' + fmt(ses.qaEnd) : 'Interview time is up: finish this answer';
    if (ses.qEnd <= 0 && !$('timeup').textContent) $('timeup').textContent = 'Time is up. Wrap up your answer and rate it.';
  }
  let last = 0;
  function tick() {
    const now = performance.now(), dt = (now - last) / 1000; last = now;
    if (!ses || paused) return;
    if (ses.phase === 'pres') { ses.presEnd = Math.max(0, ses.presEnd - dt); if (ses.presEnd <= 0) startQA(); }
    else { ses.qEnd -= dt; ses.qaEnd -= dt; }
    draw();
  }
  function setPaused(p) { paused = p; $('pause1').textContent = $('pause2').textContent = p ? 'Resume' : 'Pause'; }
  function start() {
    state.members = $('members').value; save();
    ses = { used: new Set(), turns: {}, count: 0, rated: 0, sum: 0, phase: mode === 'mock' ? 'pres' : 'qa', presEnd: state.presmin * 60, qaEnd: state.qamin * 60 };
    setPaused(false); $('idle').hidden = true; $('done').hidden = true;
    last = performance.now(); clearInterval(clock); clock = setInterval(tick, 200);
    if (mode === 'mock') { $('pres').hidden = false; draw(); $('toqa').focus(); }
    else startQA();
  }
  function startQA() {
    ses.phase = 'qa'; setPaused(false); $('pres').hidden = true; $('qa').hidden = false; $('qatime').hidden = mode !== 'mock';
    nextQuestion();
  }
  function finish(msg) {
    clearInterval(clock);
    const s = ses; ses = null;
    $('pres').hidden = true; $('qa').hidden = true; $('idle').hidden = false; $('start').textContent = 'Start again';
    if (s) { $('done').hidden = false; $('done').textContent = `${msg || 'Session ended.'} ${s.rated} answer${s.rated === 1 ? '' : 's'} rated${s.rated ? ', average ' + (s.sum / s.rated).toFixed(1) + ' of 3' : ''}.`; }
    progress();
  }
  function rate(n) {
    const st = state.stats[ses.q.id] || { n: 0 };
    state.stats[ses.q.id] = { n: st.n + 1, last: n };
    if (ses.who !== 'whole team') state.people[ses.who] = (state.people[ses.who] || 0) + 1;
    ses.turns[ses.who] = (ses.turns[ses.who] || 0) + 1; ses.rated++; ses.sum += n;
    save(); progress(); advance();
  }
  function advance() {
    if (mode === 'mock' && ses.qaEnd <= 0) return finish('Mock interview complete.');
    setPaused(false); nextQuestion();
  }

  /* ---------- progress and tips ---------- */
  function progress() {
    const rows = AWARDS.map(a => {
      const done = a.q.map((_, i) => state.stats[a.id + '-' + i]).filter(Boolean);
      return `<tr><td>${a.name}</td><td>${done.length} of ${a.q.length}</td><td>${done.length ? (done.reduce((x, s) => x + s.last, 0) / done.length).toFixed(1) : '–'}</td></tr>`;
    }).join('');
    const people = names().map(n => `<span class="chip">${esc(n)}: ${state.people[n] || 0} answers</span>`).join('');
    $('progress').innerHTML = `<table><thead><tr><th>Award</th><th>Questions practiced</th><th>Average rating (1-3)</th></tr></thead><tbody>${rows}</tbody></table>`;
    const weak = Object.entries(state.stats).filter(([, s]) => s.last === 1).map(([id]) => byId[id]);
    $('weak').innerHTML = (people ? `<p class="chips" style="margin-top:12px">${people}</p>` : '') +
      (weak.length ? `<details style="margin-top:12px"><summary>Shaky answers to practice again (${weak.length})</summary><ul>${weak.map(q => `<li><b>${q.award.name}:</b> ${esc(q.text)}</li>`).join('')}</ul></details>` : '');
  }
  function tips() {
    const a = AWARDS.find(x => x.id === $('tipaward').value);
    $('tips').innerHTML = `<p>${esc(a.plain)}</p><ul>${a.tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
      <h3>What the manual asks (Section ${a.ref})</h3><ul class="crit">${a.criteria.map(c => `<li><span class="chip ${c[0] === 'Required' ? 'gold' : ''}">${c[0]}</span> ${esc(c[1])}</li>`).join('')}</ul>`;
  }

  /* ---------- recording (memory only) ---------- */
  let recorder = null, recN = 0;
  async function toggleRec() {
    if (recorder) { recorder.stop(); return; }
    if (!navigator.mediaDevices || !window.MediaRecorder) { $('recstatus').textContent = 'This browser cannot record. Practice works without it.'; return; }
    let stream;
    $('rec').disabled = true;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { $('recstatus').textContent = 'No microphone access. Practice works without it.'; return; }
    finally { $('rec').disabled = false; }
    const chunks = [], mr = new MediaRecorder(stream);
    mr.ondataavailable = e => e.data.size && chunks.push(e.data);
    mr.onstop = () => {
      stream.getTracks().forEach(t => t.stop()); recorder = null;
      $('rec').textContent = 'Start recording'; $('rec').setAttribute('aria-pressed', 'false'); $('recstatus').textContent = 'Recording stopped. Play it below.';
      const url = URL.createObjectURL(new Blob(chunks, { type: mr.mimeType })), wrap = document.createElement('div');
      wrap.innerHTML = `<b>Recording ${++recN}</b><audio controls></audio><button type="button" class="btn small">Delete</button>`;
      wrap.querySelector('audio').src = url;
      wrap.querySelector('button').onclick = () => { URL.revokeObjectURL(url); wrap.remove(); };
      $('recs').append(wrap);
    };
    mr.start(); recorder = mr;
    $('rec').textContent = 'Stop recording'; $('rec').setAttribute('aria-pressed', 'true'); $('recstatus').textContent = 'Recording…';
  }

  /* ---------- wiring ---------- */
  const opts = AWARDS.map(a => `<option value="${a.id}">${a.name}</option>`).join('');
  $('drillaward').innerHTML = opts; $('tipaward').innerHTML = opts;
  function fill() { for (const k of ['members', 'presmin', 'qsec', 'qamin']) $(k).value = state[k]; progress(); }
  function setMode(m) {
    if (ses) finish();
    mode = m; $('done').hidden = true; $('start').textContent = 'Start';
    document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
    $('modehelp').textContent = HELP[m]; $('drillpick').hidden = m !== 'drill';
  }
  for (const k of ['members', 'presmin', 'qsec', 'qamin']) $(k).onchange = () => { state = clean(Object.assign({}, state, { [k]: $(k).value })); $(k).value = state[k]; save(); progress(); };
  document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => setMode(b.dataset.mode));
  document.querySelectorAll('[data-rate]').forEach(b => b.onclick = () => rate(+b.dataset.rate));
  document.querySelectorAll('[data-end]').forEach(b => b.onclick = () => finish());
  $('start').onclick = start; $('toqa').onclick = startQA; $('skip').onclick = advance;
  $('pause1').onclick = $('pause2').onclick = () => setPaused(!paused);
  $('drillaward').onchange = () => { $('tipaward').value = $('drillaward').value; tips(); if (ses) finish(); };
  $('tipaward').onchange = tips; $('rec').onclick = toggleRec;
  $('export').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(Object.assign({ tool: 'ftc-interview' }, state), null, 2)], { type: 'application/json' }));
    a.download = 'interview-practice.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $('import').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (d.tool !== 'ftc-interview') throw new Error();
      state = clean(d); save(); fill(); $('iostatus').textContent = 'Imported.';
    } catch (err) { $('iostatus').textContent = 'That file is not an Interview Trainer export.'; }
    e.target.value = '';
  };
  $('reset').onclick = () => { if (confirm('Erase all ratings and answer counts on this device?')) { state.stats = {}; state.people = {}; save(); progress(); } };
  fill(); tips(); setMode('mock');
})();
