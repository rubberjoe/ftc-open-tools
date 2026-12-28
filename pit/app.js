(function () {
  const $ = id => document.getElementById(id);
  const KEY = 'ftc-pit-v1', CACHE = 'ftc-pit-cache-v1';
  const API = 'https://api.ftcscout.org/graphql';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DEFAULTS = ['Swap in a charged battery', 'Put the used battery on the charger', 'Check wiring and connectors', 'Charge the gamepads and the Driver Station', 'Tighten screws and check belts or strings', 'Select the right autonomous program', 'Talk to your alliance partner'];

  /* ---------- saved settings ---------- */
  function clean(d) {
    const s = { season: 2026, region: '', event: '', team: 0, dark: false, message: '', list: DEFAULTS.map(t => ({ t, done: false })), delay: '' };
    if (!d || typeof d !== 'object') return s;
    if ([2025, 2026].includes(+d.season)) s.season = +d.season;
    if (/^[A-Z0-9]{0,12}$/.test(d.region || '')) s.region = d.region || '';
    if (/^[A-Za-z0-9]{0,20}$/.test(d.event || '')) s.event = d.event || '';
    s.team = Math.max(0, parseInt(d.team, 10) || 0);
    s.dark = !!d.dark; s.message = String(d.message || '').slice(0, 140);
    s.delay = d.delay === '' || d.delay == null || isNaN(+d.delay) ? '' : Math.max(-120, Math.min(240, +d.delay));
    if (Array.isArray(d.list)) s.list = d.list.slice(0, 40).map(x => ({ t: String(x && x.t || '').slice(0, 100), done: !!(x && x.done) })).filter(x => x.t);
    return s;
  }
  let state = clean(null);
  try { state = clean(JSON.parse(localStorage.getItem(KEY))); } catch (e) { /* defaults */ }
  const params = new URLSearchParams(location.search);
  if (params.get('event') && params.get('team')) state = clean(Object.assign({}, state, { season: params.get('season') || 2026, event: params.get('event'), team: params.get('team'), region: '' }));
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* keeps working, just not saved */ } };

  function say(msg, type) { $('status').hidden = !msg; $('status').className = 'status' + (type ? ' ' + type : ''); $('status').textContent = msg || ''; }

  /* ---------- FTC Scout ---------- */
  async function gql(query) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 30000);
    let res;
    try { res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query }), signal: ctl.signal }); }
    catch (e) { throw new Error('Could not reach FTC Scout.'); }
    finally { clearTimeout(timer); }
    if (!res.ok) throw new Error('FTC Scout returned an error (' + res.status + ').');
    const j = await res.json();
    if (j.errors) throw new Error('FTC Scout could not answer: ' + j.errors[0].message);
    return j.data;
  }
  async function fetchBoard(season, code, team) {
    const d = await gql(`{ eventByCode(season: ${season}, code: "${code}") { code name start end
      teams { teamNumber team { name } stats { ... on TeamEventStats${season} { rank rp wins losses ties qualMatchesPlayed opr { totalPointsNp } avg { totalPointsNp } } } }
      matches { id matchNum series tournamentLevel hasBeenPlayed scheduledStartTime actualStartTime description teams { teamNumber alliance surrogate }
        scores { ... on MatchScores${season} { red { totalPoints } blue { totalPoints } } } } } }`);
    const e = d.eventByCode;
    if (!e) throw new Error('FTC Scout has no event with that code for this season.');
    // season-wide numbers for the teams we share a match with (or everyone, before there is a schedule)
    let near = [...new Set(e.matches.filter(m => m.teams.some(t => t.teamNumber === team)).flatMap(m => m.teams.map(t => t.teamNumber)))];
    if (!near.length) near = e.teams.map(t => t.teamNumber);
    near = [...new Set([team, ...near])].map(Number).filter(Boolean).slice(0, 60);
    let quick = {};
    try {
      const q = await gql('{' + near.map(n => `t${n}: teamByNumber(number: ${n}) { name quickStats(season: ${season}) { tot { value rank } } }`).join(' ') + '}');
      near.forEach(n => { const x = q['t' + n]; if (x) quick[n] = { name: x.name, opr: x.quickStats ? x.quickStats.tot.value : null, rank: x.quickStats ? x.quickStats.tot.rank : null }; });
    } catch (err) { quick = null; }
    return { season, event: e, quick: quick || {}, at: Date.now() };
  }

  /* ---------- board ---------- */
  let board = null, offline = false, loading = false, timer = null, manual = null; // manual: {current, mins, at}
  const cacheKey = () => state.season + ':' + state.event.toUpperCase() + ':' + state.team;
  const readCache = () => { try { const c = JSON.parse(localStorage.getItem(CACHE)); return c && c.key === cacheKey() ? c.board : null; } catch (e) { return null; } };
  const clockText = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  async function load(first) {
    if (!state.event || !state.team || loading) return;
    loading = true;
    const key = cacheKey();
    if (first) {
      board = readCache(); if (board) draw(); else $('data').textContent = '';
      say('Loading from FTC Scout…', 'busy');
    }
    try {
      const b = await fetchBoard(state.season, state.event, state.team);
      if (key !== cacheKey()) return;
      board = b; offline = false;
      try { localStorage.setItem(CACHE, JSON.stringify({ key, board: b })); } catch (e) { /* no offline copy */ }
      say(''); draw();
    } catch (e) {
      if (key !== cacheKey()) return;
      offline = true;
      if (!board) board = readCache();
      if (board) { say(`Offline or FTC Scout unreachable. Showing data saved at ${clockText(board.at)}. Retrying every minute.`); draw(); }
      else { say(e.message + ' Retrying every minute.', 'error'); $('setup').hidden = false; }
    } finally {
      loading = false;
      if (key !== cacheKey()) load(true);
    }
  }

  const PHASE = { Quals: 0, Semis: 1, Finals: 2, DoubleElim: 1 };
  const label = m => m.description || (m.tournamentLevel === 'Quals' ? 'Q-' + m.matchNum : m.tournamentLevel + ' ' + m.matchNum);
  const order = (a, b) => (PHASE[a.tournamentLevel] ?? 1) - (PHASE[b.tournamentLevel] ?? 1) || a.series - b.series || a.matchNum - b.matchNum || a.id - b.id;
  const sideOf = (m, n) => (m.teams.find(t => t.teamNumber === n) || {}).alliance;

  // how late the field is running, from the newest match that has both times
  function autoDelay(matches) {
    const m = matches.filter(x => x.actualStartTime && x.scheduledStartTime).sort((a, b) => Date.parse(b.actualStartTime) - Date.parse(a.actualStartTime))[0];
    if (!m) return 0;
    const min = Math.round((Date.parse(m.actualStartTime) - Date.parse(m.scheduledStartTime)) / 60000);
    return Math.abs(min) <= 180 ? min : 0;
  }
  function nextMatch() {
    if (!board) return null;
    return board.event.matches.slice().sort(order).find(m => !m.hasBeenPlayed && sideOf(m, state.team)) || null;
  }
  function target(m) {
    if (!m) return null;
    const sched = Date.parse(m.scheduledStartTime);
    if (manual && manual.id === m.id) return manual.at + (m.matchNum - manual.current) * manual.mins * 60000;
    if (!sched) return null;
    return sched + (state.delay === '' ? autoDelay(board.event.matches) : state.delay) * 60000;
  }
  function tick() {
    const el = $('count'); if (!el) return;
    const t = target(nextMatch());
    if (!t) return;
    let s = Math.round((t - Date.now()) / 1000);
    if (s <= -1800) { el.textContent = 'Check field'; return; }
    if (s <= 0) { el.textContent = 'NOW'; return; }
    const d = Math.floor(s / 86400); if (d >= 1) { el.textContent = d + (d === 1 ? ' day' : ' days'); return; }
    const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sec = String(s % 60).padStart(2, '0');
    el.textContent = h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
  }

  function teamLine(n, extra) {
    const e = board.event, t = e.teams.find(x => x.teamNumber === n), q = board.quick[n] || {};
    const name = (t && t.team && t.team.name) || q.name || '';
    const s = t && t.stats, bits = [];
    if (s && s.qualMatchesPlayed) bits.push(`Rank ${s.rank} · ${s.wins}-${s.losses}-${s.ties}`, `OPR ${s.opr.totalPointsNp.toFixed(0)}`);
    if (q.opr != null) bits.push(`Season OPR ${q.opr.toFixed(0)}`);
    return `<div class="tm${n === state.team ? ' me' : ''}"><b>${n}${extra || ''}</b><span>${esc(name)}</span><span>${bits.join(' · ') || 'No stats yet'}</span></div>`;
  }

  function draw() {
    if (!board) return;
    const e = board.event, me = state.team, mine = e.matches.filter(m => sideOf(m, me)).sort(order);
    const info = e.teams.find(t => t.teamNumber === me), stats = info && info.stats;
    $('title').textContent = `${me}${info && info.team ? ' ' + info.team.name : ''} · ${e.name}`;
    const next = nextMatch(), played = mine.filter(m => m.hasBeenPlayed);
    let html = '';
    if (!e.matches.length) {
      html += `<section class="card next"><h2>No match schedule yet</h2>
        <p>FTC Scout has no matches for this event (${esc(e.start)}). Schedules usually appear on event day. This board checks again every minute.</p>
        <p class="note">${info ? 'Your team is on the event list.' : 'Team ' + me + ' is not on this event’s team list.'}</p>
        ${e.teams.length ? `<details><summary>Teams attending (${e.teams.length})</summary><div class="scroll"><table><thead><tr><th>Team</th><th>Season OPR</th><th>World rank</th></tr></thead><tbody>${e.teams.slice().sort((a, b) => ((board.quick[b.teamNumber] || {}).opr || 0) - ((board.quick[a.teamNumber] || {}).opr || 0)).map(t => { const q = board.quick[t.teamNumber] || {}; return `<tr><td>${t.teamNumber} ${esc(t.team ? t.team.name : '')}</td><td>${q.opr != null ? q.opr.toFixed(1) : '–'}</td><td>${q.rank || '–'}</td></tr>`; }).join('')}</tbody></table></div></details>` : ''}</section>`;
    } else if (!mine.length) {
      html += `<section class="card next"><h2>Team ${me} has no matches in this schedule</h2><p>Check the team number and event with "Change team".</p></section>`;
    } else if (next) {
      const t = target(next), side = sideOf(next, me), delay = state.delay === '' ? autoDelay(e.matches) : state.delay;
      const teams = a => next.teams.filter(x => x.alliance === a).map(x => teamLine(x.teamNumber, x.surrogate ? ' *' : '')).join('');
      html += `<section class="card next" aria-labelledby="h-next"><h2 id="h-next">Next match: ${esc(label(next))} · <span class="${side === 'Red' ? 'rc' : 'bc'}">we are ${side.toUpperCase()}</span></h2>
        ${t ? `<div class="count" id="count" role="timer"></div>
          <p class="note">${manual && manual.id === next.id ? 'Estimated from the match number you entered.' : `Scheduled ${clockText(next.scheduledStartTime)}${delay ? `, expected about ${clockText(t)} (${delay > 0 ? delay + ' min late' : -delay + ' min early'}${state.delay === '' ? ', based on recent matches' : ', set by you'})` : ''}.`}</p>`
          : `<div class="count">${esc(label(next))}</div><p class="note">No scheduled time from FTC Scout. Enter the match on the field now for an estimate.</p>`}
        <div class="sides"><div class="side red"><h3>Red alliance</h3>${teams('Red')}</div><div class="side blue"><h3>Blue alliance</h3>${teams('Blue')}</div></div>
        <details id="timing" style="margin-top:10px"${!t ? ' open' : ''}><summary>Adjust timing</summary>
          ${Date.parse(next.scheduledStartTime) ? `<label for="delay" style="margin-top:8px">Field is running late by (minutes; blank = automatic)</label><input id="delay" type="number" min="-120" max="240" value="${state.delay}">` : ''}
          <div class="grid g2" style="margin-top:8px"><div><label for="cur">Match number on the field now</label><input id="cur" type="number" min="0" value="${manual ? manual.current : ''}"></div>
          <div><label for="mins">Minutes per match</label><input id="mins" type="number" min="3" max="20" value="${manual ? manual.mins : 7}"></div></div>
          <div class="actions"><button type="button" class="btn small" id="estimate">Use this estimate</button><button type="button" class="btn small" id="unestimate">Clear</button></div></details></section>`;
    } else {
      html += `<section class="card next"><h2>No more scheduled matches for ${me}</h2><p>All ${played.length} of your listed matches have been played. New matches (such as playoffs) appear here when FTC Scout has them.</p></section>`;
    }
    if (stats && stats.qualMatchesPlayed) html += `<section class="card"><h2>Ranking</h2><div class="grid g3"><div><div class="big">${stats.rank}</div>rank of ${e.teams.length}</div><div><div class="big">${stats.wins}-${stats.losses}-${stats.ties}</div>wins-losses-ties</div><div><div class="big">${stats.rp.toFixed(2)}</div>ranking score</div></div></section>`;
    const upcoming = mine.filter(m => !m.hasBeenPlayed && m !== next);
    const others = (m, a) => m.teams.filter(x => x.alliance === a).map(x => x.teamNumber === me ? `<b>${x.teamNumber}</b>` : x.teamNumber).join(' + ');
    if (upcoming.length) html += `<section class="card"><h2>Later matches</h2><div class="scroll"><table><thead><tr><th>Match</th><th>Time</th><th class="rc">Red</th><th class="bc">Blue</th></tr></thead><tbody>${upcoming.map(m => `<tr><td>${esc(label(m))}</td><td>${Date.parse(m.scheduledStartTime) ? clockText(m.scheduledStartTime) : '–'}</td><td class="rc">${others(m, 'Red')}</td><td class="bc">${others(m, 'Blue')}</td></tr>`).join('')}</tbody></table></div></section>`;
    if (played.length) html += `<section class="card"><h2>Results, newest first</h2><div class="scroll"><table><thead><tr><th>Match</th><th class="rc">Red</th><th class="bc">Blue</th><th>Score</th><th>Us</th></tr></thead><tbody>${played.slice().reverse().map(m => {
      const s = m.scores, r = s && s.red ? s.red.totalPoints : null, b = s && s.blue ? s.blue.totalPoints : null, red = sideOf(m, me) === 'Red';
      const res = r == null ? '–' : r === b ? 'Tie' : (r > b) === red ? 'Win' : 'Loss';
      return `<tr><td>${esc(label(m))}</td><td class="rc">${others(m, 'Red')}</td><td class="bc">${others(m, 'Blue')}</td><td>${r == null ? '–' : `<span class="rc">${r}</span> : <span class="bc">${b}</span>`}</td><td><b>${res}</b></td></tr>`;
    }).join('')}</tbody></table></div></section>`;
    html += `<p class="note">Updated ${clockText(board.at)}${offline ? ' (saved copy)' : ''}. Refreshes every 60 seconds.</p>`;
    // a refresh must not close panels or steal what someone is typing
    const openTiming = $('timing') && $('timing').open, openList = $('data').querySelector('details:not(#timing)[open]');
    const focused = document.activeElement && $('data').contains(document.activeElement) ? { id: document.activeElement.id, value: document.activeElement.value } : null;
    const typed = ['cur', 'mins', 'delay'].map(id => $(id) && [id, $(id).value]).filter(Boolean);
    $('data').innerHTML = html;
    if (openTiming !== undefined && openTiming !== null && $('timing')) $('timing').open = openTiming;
    if (openList) { const d = $('data').querySelector('details:not(#timing)'); if (d) d.open = true; }
    typed.forEach(([id, v]) => { if ($(id) && v !== '') $(id).value = v; });
    if (focused && focused.id && $(focused.id)) $(focused.id).focus();
    if ($('delay')) $('delay').onchange = () => { state.delay = clean({ delay: $('delay').value }).delay; if ($('delay')) $('delay').value = state.delay; save(); document.activeElement.blur(); draw(); };
    if ($('estimate')) $('estimate').onclick = () => {
      const cur = +$('cur').value, mins = +$('mins').value;
      if ($('cur').value === '' || !(mins > 0)) return say('Enter the current match number and minutes per match.');
      manual = { id: next.id, current: cur, mins, at: Date.now() }; say(''); draw();
    };
    if ($('unestimate')) $('unestimate').onclick = () => { manual = null; $('cur').value = ''; draw(); };
    tick();
  }

  function start() {
    save(); $('setup').hidden = true; document.querySelector('#intro .lede').hidden = true; $('change').hidden = $('refresh').hidden = false; $('change').setAttribute('aria-expanded', 'false');
    manual = null; board = null; load(true);
    clearInterval(timer); timer = setInterval(() => load(false), 60000);
  }

  /* ---------- pickers ---------- */
  let events = [], token = 0;
  const day = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const fill = (id, html, on) => { $(id).innerHTML = html; $(id).disabled = !on; $('show').disabled = true; };
  async function loadRegions() {
    fill('region', '', false); fill('event', '', false); fill('team', '', false);
    try {
      const codes = await FTCData.regions();
      fill('region', FTCRegions.options(codes, esc), true);
      if (state.region) { $('region').value = state.region; FTCCombo.sync(); await loadEvents(); }
    } catch (e) { if (!board) say(e.message + ' Reload to try again.', 'error'); }
  }
  async function loadEvents() {
    const region = $('region').value, season = +$('season').value, mine = ++token;
    fill('event', '', false); fill('team', '', false);
    if (!/^[A-Z0-9]+$/.test(region)) return;
    try {
      const d = await gql(`{ eventsSearch(season: ${season}, region: ${region}) { code name start type remote } }`);
      if (mine !== token) return;
      events = d.eventsSearch.filter(e => !e.remote && !['Kickoff', 'Workshop', 'VolunteerSignup'].includes(e.type)).sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name));
      fill('event', '<option value="">Choose an event</option>' + events.map(e => `<option value="${esc(e.code)}">${esc(e.name)} · ${day(e.start)}</option>`).join(''), events.length > 0);
      if (events.some(e => e.code === state.event)) { $('event').value = state.event; FTCCombo.sync(); await loadTeams(); }
    } catch (e) { say(e.message, 'error'); }
  }
  async function loadTeams() {
    const code = $('event').value, season = +$('season').value, mine = ++token;
    fill('team', '', false);
    if (!/^[A-Za-z0-9]+$/.test(code)) return;
    try {
      const d = await gql(`{ eventByCode(season: ${season}, code: "${code}") { teams { teamNumber team { name } } } }`);
      if (mine !== token) return;
      const teams = d.eventByCode.teams.slice().sort((a, b) => a.teamNumber - b.teamNumber);
      if (!teams.length) return say('No teams are listed for that event yet.');
      fill('team', '<option value="">Choose your team</option>' + teams.map(t => `<option value="${t.teamNumber}">${t.teamNumber} ${esc(t.team ? t.team.name : '')}</option>`).join(''), true);
      if (teams.some(t => t.teamNumber === state.team)) { $('team').value = state.team; FTCCombo.sync(); $('show').disabled = false; }
    } catch (e) { say(e.message, 'error'); }
  }

  /* ---------- checklist, message, theme ---------- */
  function drawList() {
    const editing = $('edit').open;
    $('list').classList.toggle('editing', editing);
    $('list').innerHTML = state.list.map((x, i) => `<li><label><input type="checkbox" data-i="${i}" ${x.done ? 'checked' : ''}><span>${esc(x.t)}</span></label><button type="button" class="btn small editing-only" data-rm="${i}" aria-label="Remove ${esc(x.t)}">Remove</button></li>`).join('');
  }
  function drawMessage() { $('msg').hidden = !state.message; $('msg').textContent = state.message; }
  function theme() { document.body.classList.toggle('dark', state.dark); $('theme').setAttribute('aria-pressed', String(state.dark)); $('theme').textContent = state.dark ? 'Light theme' : 'Dark theme'; }
  $('list').onchange = e => { if (e.target.dataset.i !== undefined) { state.list[+e.target.dataset.i].done = e.target.checked; save(); } };
  $('list').onclick = e => { const b = e.target.closest('[data-rm]'); if (b) { state.list.splice(+b.dataset.rm, 1); save(); drawList(); } };
  $('edit').ontoggle = drawList;
  $('clear').onclick = () => { state.list.forEach(x => x.done = false); save(); drawList(); };
  $('addform').onsubmit = e => { e.preventDefault(); const t = $('newitem').value.trim(); if (t && state.list.length < 40) { state.list.push({ t, done: false }); $('newitem').value = ''; save(); drawList(); } };
  $('message').oninput = () => { state.message = $('message').value; save(); drawMessage(); };
  $('theme').onclick = () => { state.dark = !state.dark; save(); theme(); };
  $('export').onclick = () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(Object.assign({ tool: 'ftc-pit' }, state), null, 2)], { type: 'application/json' }));
    a.download = 'pit-display.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $('import').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const d = JSON.parse(await f.text()); if (d.tool !== 'ftc-pit') throw new Error();
      state = clean(d); save(); $('message').value = state.message; $('season').value = state.season; drawList(); drawMessage(); theme(); FTCCombo.sync();
      if (state.event && state.team) start();
    } catch (err) { say('That file is not a Pit Display export.', 'error'); }
  };

  /* ---------- fullscreen ---------- */
  let wake = null;
  async function keepAwake() { try { if (document.body.classList.contains('full') && navigator.wakeLock) wake = await navigator.wakeLock.request('screen'); else if (wake) { await wake.release(); wake = null; } } catch (e) { /* screen may sleep */ } }
  function setFull(on) { document.body.classList.toggle('full', on); if (on) window.scrollTo(0, 0); $('full').textContent = on ? 'Exit fullscreen' : 'Fullscreen'; keepAwake(); }
  $('full').onclick = async () => {
    const on = !document.body.classList.contains('full'); setFull(on);
    try { if (on) await document.documentElement.requestFullscreen(); else if (document.fullscreenElement) await document.exitFullscreen(); } catch (e) { /* the board still fills the window */ }
  };
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) setFull(false); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { keepAwake(); if (!$('refresh').hidden) load(false); } });

  $('season').innerHTML = '<option value="2026">2026-27</option><option value="2025">2025-26</option>';
  $('season').value = state.season;
  FTCCombo.enhance($('region'), 'Search regions'); FTCCombo.enhance($('event'), 'Search events'); FTCCombo.enhance($('team'), 'Number or name');
  $('season').onchange = () => loadEvents();
  $('region').onchange = loadEvents; $('event').onchange = loadTeams;
  $('team').onchange = () => { $('show').disabled = !$('team').value; };
  $('show').onclick = () => { state = Object.assign(state, { season: +$('season').value, region: $('region').value, event: $('event').value, team: +$('team').value, delay: '' }); start(); };
  $('change').onclick = () => { const open = $('setup').hidden; $('setup').hidden = !open; $('change').setAttribute('aria-expanded', String(open)); };
  $('refresh').onclick = () => load(false);
  $('message').value = state.message; drawList(); drawMessage(); theme(); setInterval(tick, 500);
  if (state.event && state.team) start();
  loadRegions();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
