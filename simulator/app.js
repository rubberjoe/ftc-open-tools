/* Page logic for the match simulator. All text from the API is escaped before it reaches innerHTML. */
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pct = x => Math.round(x * 100) + '%', f1 = x => (+x).toFixed(1);
  const S = window.FTCSim, D = window.FTCData, SEL = ['t0', 't1', 't2', 't3'];
  const names = {};
  let events = [], extra = [], ev = null, model = null, matches = [], extraTeams = [], token = 0, retryFn = null;

  function status(msg, kind) {
    const el = $('status');
    el.hidden = !msg; el.textContent = msg || ''; el.className = 'status' + (kind ? ' ' + kind : '');
    $('retry').hidden = kind !== 'error';
  }
  function fail(e, again) { retryFn = again; status(e.message || String(e), 'error'); }
  $('retry').onclick = () => retryFn && retryFn();

  const regionNames = (() => { try { return new Intl.DisplayNames(['en'], { type: 'region' }); } catch (e) { return null; } })();
  function regionLabel(c) {
    if (/^US.{2}/.test(c)) return 'United States: ' + c.slice(2);
    if (/^CA[A-Z]{2}$/.test(c)) return 'Canada: ' + c.slice(2);
    if (/^[A-Z]{2}$/.test(c) && regionNames) { const n = regionNames.of(c); if (n && n !== c) return n + ' (' + c + ')'; }
    return c;
  }
  // remember the choice in the address so a matchup can be shared
  function saveUrl() {
    const q = new URLSearchParams({ season: $('season').value, region: $('region').value });
    if (ev) { q.set('event', ev.code); const t = SEL.map(i => $(i).value); if (t.every(Boolean)) q.set('teams', t.join('-')); }
    history.replaceState(null, '', '?' + q);
  }
  const wanted = new URLSearchParams(location.search);

  async function init() {
    $('season').innerHTML = Object.keys(S.SEASONS).sort((a, b) => b - a).map(y => `<option value="${y}">${S.SEASONS[y].name}</option>`).join('');
    if (S.SEASONS[wanted.get('season')]) $('season').value = wanted.get('season');
    status('Loading regions from FTC Scout…', 'busy');
    try {
      const list = (await D.regions()).sort((a, b) => regionLabel(a).localeCompare(regionLabel(b)));
      $('region').innerHTML = '<option value="">Choose a region</option>' + list.map(c => `<option value="${esc(c)}">${esc(regionLabel(c))}</option>`).join('');
      $('region').disabled = false;
      if (list.includes(wanted.get('region'))) { $('region').value = wanted.get('region'); await loadRegion(); }
      else status('Choose your region to begin.');
    } catch (e) { fail(e, init); }
  }

  function clearBelow() { ev = null; model = null; $('teamsform').hidden = true; $('accbox').hidden = true; $('result').innerHTML = ''; }

  async function loadRegion() {
    const season = +$('season').value, region = $('region').value, my = ++token;
    clearBelow(); $('event').disabled = true; $('event').innerHTML = '';
    if (!region) { status('Choose your region to begin.'); return; }
    status('Loading matches from FTC Scout… this can take a few seconds.', 'busy');
    try {
      const list = await D.region(season, region); if (my !== token) return;
      events = list; extra = []; extraTeams = [];
      list.forEach(e => Object.assign(names, e.names));
      if (!list.length) { status('No events found for this region and season yet. Try another region or season.'); saveUrl(); return; }
      const played = list.filter(e => e.rows.length);
      $('event').innerHTML = '<option value="">Choose an event</option>' + list.map(e => `<option value="${esc(e.code)}">${esc(e.start)}: ${esc(e.name)}${e.rows.length ? '' : ' (no results yet)'}</option>`).join('');
      $('event').disabled = false;
      status(`${list.length} events, ${played.reduce((a, e) => a + e.rows.length, 0)} played matches. Choose an event.`);
      const w = wanted.get('event');
      if (list.some(e => e.code === w)) { $('event').value = w; await loadEvent(); } else saveUrl();
    } catch (e) { if (my === token) fail(e, loadRegion); }
  }

  const allEvents = () => events.concat(extra);
  function refit() {
    const seen = new Set();
    matches = allEvents().flatMap(e => e.rows).filter(m => { const k = m[8] + ':' + m[6] + ':' + m[0]; if (seen.has(k)) return false; seen.add(k); return true; });
    // weigh matches by age from the newest one, so finished seasons work the same as the current one
    const newest = matches.reduce((a, m) => Math.max(a, m[1]), 0);
    model = matches.length ? S.fit(matches, +$('season').value, newest + 864e5) : null;
  }
  async function addHistory(teams) {
    const have = new Set(allEvents().map(e => e.code));
    const more = await D.otherEvents(+$('season').value, teams, have, 40);
    Object.assign(names, more.names);
    more.events.forEach(e => Object.assign(names, e.names));
    extra = extra.concat(more.events);
  }

  function options(selected) {
    const list = [...new Set(ev.teams.concat(extraTeams))];
    return list.map(t => `<option value="${t}"${t === selected ? ' selected' : ''}>${t} ${esc((names[t] || '').slice(0, 40))}</option>`).join('');
  }

  async function loadEvent() {
    const code = $('event').value, my = ++token;
    clearBelow();
    if (!code) { status('Choose an event.'); return; }
    ev = events.find(e => e.code === code);
    status('Getting team data…', 'busy');
    try {
      refit();
      const missing = ev.teams.filter(t => !model || !model.teams[t]);
      if (missing.length) { await addHistory(missing); if (my !== token) return; refit(); }
      if (!model) { status('No played matches to learn from yet in this region. Try again after the first event.'); return; }
      if (ev.teams.length < 4) { status('This event has fewer than four teams listed.'); return; }
      const w = (wanted.get('teams') || '').split('-').map(Number);
      const first = w.length === 4 && w.every(t => ev.teams.includes(t)) ? w : (ev.lineups[ev.lineups.length - 1] || ev.teams.slice(0, 4));
      SEL.forEach((id, i) => $(id).innerHTML = options(first[i]));
      $('teamsform').hidden = false;
      status('');
      run();
      accuracy(my);
    } catch (e) { if (my === token) fail(e, loadEvent); }
  }

  function seeded(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
  function run() {
    if (!model) return;
    const ids = SEL.map(i => +$(i).value);
    if (new Set(ids).size < 4) { $('result').innerHTML = '<p class="status">Each team can only be in the match once. Pick four different teams.</p>'; return; }
    const red = ids.slice(0, 2), blue = ids.slice(2), spec = model.S;
    const P = S.simulate(model, red, blue, 10000, seeded(ids.reduce((a, t) => (a * 31 + t) % 2147483646, 7) + 1));
    const pr = P.mc.pRed, T = id => S.team(model, id);
    const robotRows = [['Matches of data', x => x.n || 0, v => v]]
      .concat(spec.robot.map(([k, l]) => [l + ' (how often)', x => x.rate[k], pct]))
      .concat(spec.shared.map(([k, l]) => [l, x => x.cnt[k], f1]))
      .concat([['Penalty points given away', x => spec.fouls.reduce((a, [k, , pts]) => a + pts * x.cnt[k], 0), f1], ['Points it adds (est.)', x => S.robotPoints(model, x), f1]]);
    const teamTable = `<table><caption class="sr">Estimates for each robot, per match</caption><thead><tr><th scope="col">Per match</th>${ids.map((id, i) => `<th scope="col" class="${i < 2 ? 'rc' : 'bc'}">${id}</th>`).join('')}</tr></thead><tbody>${robotRows.map(([l, g, f]) => `<tr><th scope="row">${esc(l)}</th>${ids.map(id => `<td>${f(g(T(id)))}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    const tasks = spec.robot.concat(spec.shared).map(([k, l]) => [k, l]).concat([['pen', 'Penalties from the other side']]);
    const edge = d => Math.abs(d) < 0.5 ? 'even' : (d > 0 ? 'Red +' : 'Blue +') + f1(Math.abs(d));
    const taskTable = `<table><thead><tr><th scope="col">Task (points)</th><th scope="col" class="rc">Red</th><th scope="col" class="bc">Blue</th><th scope="col">Edge</th></tr></thead><tbody>${tasks.map(([k, l]) => { const a = P.red.parts[k] || 0, b = P.blue.parts[k] || 0, d = a - b;
      return `<tr><th scope="row">${esc(l)}</th><td>${f1(a)}</td><td>${f1(b)}</td><td class="${d >= .5 ? 'rc' : d <= -.5 ? 'bc' : ''}">${edge(d)}</td></tr>`; }).join('')}<tr><th scope="row"><b>Expected total</b></th><td><b>${f1(P.red.mu)}</b></td><td><b>${f1(P.blue.mu)}</b></td><td></td></tr></tbody></table>`;
    const notes = ids.map(id => !model.teams[id] ? `No played matches found for <b>${id}</b> this season, so it is treated as an average team.` : T(id).n < 4 ? `<b>${id}</b> has only ${T(id).n} matches of data, so its numbers can move a lot.` : '').filter(Boolean);
    const margins = P.mc.rs.map((r, i) => r - P.mc.bs[i]), span = Math.max(20, Math.ceil(Math.max(...margins.map(Math.abs).sort((a, b) => a - b).slice(0, 9800)) / 10) * 10), step = Math.max(2, Math.ceil(span / 25)), bins = {};
    const top = Math.round(span / step);
    margins.forEach(m => { const b = Math.max(-top, Math.min(top, Math.round(m / step))); bins[b] = (bins[b] || 0) + 1; });
    const max = Math.max(...Object.values(bins));
    let hist = '';
    for (let b = -top; b <= top; b++) hist += `<i class="${b > 0 ? 'r' : b === 0 ? 'z' : ''}" style="height:${bins[b] ? Math.max(2, 100 * bins[b] / max) : 0}%" title="${b > 0 ? 'Red by about ' + b * step : b < 0 ? 'Blue by about ' + -b * step : 'Close to a tie'}: ${f1(100 * (bins[b] || 0) / margins.length)}%"></i>`;
    const side = (cls, label, teams, mc) => `<div class="${cls}">${label}: ${teams.join(' + ')}<strong>${mc[1]}</strong>usually ${mc[0]} to ${mc[2]}</div>`;
    $('result').innerHTML = `<section class="card" style="margin-top:16px"><h2>Prediction</h2>
        <p>${pr >= .5 ? 'Red' : 'Blue'} wins about <b>${pct(Math.max(pr, 1 - pr))}</b> of the time.</p>
        <div class="bar" role="img" aria-label="Win chance: red ${pct(pr)}, blue ${pct(1 - pr)}"><span class="r" style="width:${pr * 100}%">Red ${pct(pr)}</span><span class="b" style="width:${(1 - pr) * 100}%">Blue ${pct(1 - pr)}</span></div>
        <div class="score">${side('r', 'Red', red, P.mc.red)}${side('b', 'Blue', blue, P.mc.blue)}</div>
        ${notes.length ? `<ul class="note" style="margin:14px 0 0">${notes.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}</section>
      <div class="grid g2" style="margin-top:16px"><section class="card"><h3>Where the points come from</h3><div class="scroll">${taskTable}</div></section>
        <section class="card"><h3>Each robot</h3><div class="scroll">${teamTable}</div></section></div>
      <section class="card" style="margin-top:16px"><h3>10,000 simulated matches: final margin</h3><div class="hist" role="img" aria-label="Spread of winning margins. Red wins ${pct(pr)} of simulations.">${hist}</div><div class="axis note"><span>Blue by ${top * step}+</span><span>Tie</span><span>Red by ${top * step}+</span></div></section>`;
    saveUrl();
  }

  function accuracy(my) {
    const box = $('accuracy'), season = +$('season').value, code = ev.code;
    $('accbox').hidden = false;
    box.innerHTML = '<p class="status busy">Testing on past matches…</p>';
    setTimeout(() => {
      if (my !== token) return;
      const block = (title, b) => b.n ? `<h3>${title}</h3><div class="stats"><div><b>${pct(b.acc)}</b>winners called right</div><div><b>${Math.round(b.mae)}</b>points off per alliance, on average</div><div><b>${b.n}</b>matches tested${b.n < 20 ? ' (small sample)' : ''}</div></div><p class="note">Brier score ${b.brier.toFixed(3)} (lower is better; a coin flip is 0.250).</p>`
        : `<h3>${title}</h3><p class="note">Not enough earlier matches to test this yet. The model needs at least two earlier matches for three of the four teams.</p>`;
      const here = S.backtest(matches, season, {}, 2, m => m[8] === code);
      const regionCodes = new Set(events.map(e => e.code));
      const all = S.backtest(matches, season, {}, 2, m => regionCodes.has(m[8]));
      box.innerHTML = block('This event', here) + block('Whole region this season', all) + '<p class="note">Each match is predicted using only matches from earlier days.</p>';
    }, 60);
  }

  $('season').onchange = loadRegion;
  $('region').onchange = loadRegion;
  $('event').onchange = loadEvent;
  SEL.forEach(id => $(id).onchange = run);
  $('teamsform').onsubmit = e => { e.preventDefault(); run(); $('result').scrollIntoView({ behavior: 'smooth' }); };
  $('swap').onclick = () => { const v = SEL.map(i => $(i).value); [2, 3, 0, 1].forEach((from, i) => $(SEL[i]).value = v[from]); run(); };
  async function addTeam() {
    const t = +$('addnum').value.replace(/\D/g, ''), my = token;
    if (!t || !ev) return;
    status('Getting team ' + t + '…', 'busy');
    try {
      if (!model.teams[t] || !(t in names)) { await addHistory([t]); if (my !== token) return; refit(); }
      if (!(t in names)) { status('FTC Scout has no team ' + t + '.'); return; }
      const keep = SEL.map(i => +$(i).value);
      if (!ev.teams.includes(t) && !extraTeams.includes(t)) extraTeams.push(t);
      SEL.forEach((id, i) => $(id).innerHTML = options(keep[i]));
      $('addnum').value = '';
      status(`Team ${t} ${names[t]} is now in all four lists.`);
      run();
    } catch (e) { fail(e, addTeam); }
  }
  $('add').onclick = addTeam;
  $('addnum').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addTeam(); } };
  init();
})();
