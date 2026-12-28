/* Page logic for the match simulator. All text from the API is escaped before it reaches innerHTML. */
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pct = x => Math.round(x * 100) + '%', f1 = x => (+x).toFixed(1);
  const S = window.FTCSim, D = window.FTCData, R = window.FTCRegions, SEL = ['t0', 't1', 't2', 't3'];
  const names = {};
  let events = [], extra = [], ev = null, model = null, matches = [], extraTeams = [], token = 0, retryFn = null;

  function status(msg, kind) {
    const el = $('status');
    el.hidden = !msg; el.textContent = msg || ''; el.className = 'status' + (kind ? ' ' + kind : '');
    $('retry').hidden = kind !== 'error';
  }
  function fail(e, again) { retryFn = again; status(e.message || String(e), 'error'); }
  $('retry').onclick = () => retryFn && retryFn();

  const store = {
    get: k => { try { return localStorage.getItem('ftcot.' + k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem('ftcot.' + k, v); } catch (e) { /* private mode */ } },
  };
  let wanted = new URLSearchParams(location.search);
  let mode = wanted.get('mode') === 'pick' ? 'pick' : 'sim';
  let taken = new Set(), showAll = false;
  // remember the choice in the address so a matchup can be shared
  function saveUrl() {
    const q = new URLSearchParams();
    if (mode === 'pick') q.set('mode', 'pick');
    q.set('season', $('season').value);
    if ($('region').value) q.set('region', $('region').value);
    if (ev) {
      q.set('event', ev.code);
      if (mode === 'pick') {
        if ($('me').value) q.set('team', $('me').value);
        if (taken.size) q.set('taken', [...taken].join('-'));
        if ($('overlap').checked) q.set('overlap', '1');
      } else { const t = SEL.map(i => $(i).value); if (t.every(Boolean)) q.set('teams', t.join('-')); }
    }
    history.replaceState(null, '', '?' + q);
  }

  function setMode(m) {
    mode = m;
    $('tab-sim').setAttribute('aria-pressed', m === 'sim'); $('tab-pick').setAttribute('aria-pressed', m === 'pick');
    $('title').textContent = m === 'pick' ? 'Alliance Picker' : 'Match simulator';
    $('lede').textContent = m === 'pick' ? 'Choose your event and team. Every other team is ranked by how likely an alliance with them beats the strongest opponents.' : 'Choose an event and four teams. Predictions are estimates from past match results, not promises.';
    document.title = (m === 'pick' ? 'FTC Alliance Picker' : 'FTC match simulator') + ' | FTC Open Tools';
    document.querySelectorAll('header nav a[data-mode]').forEach(a => a.dataset.mode === m ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    show();
  }
  function show() {
    const ready = !!(ev && model && !$('event').disabled && ready_);
    $('teamsform').hidden = !(ready && mode === 'sim'); $('pickform').hidden = !(ready && mode === 'pick');
    $('result').hidden = mode !== 'sim'; $('picks').hidden = mode !== 'pick';
    if (ready) { if (mode === 'pick') pickRun(); else run(); }
  }
  let ready_ = false;

  async function init() {
    $('season').innerHTML = Object.keys(S.SEASONS).sort((a, b) => b - a).map(y => `<option value="${y}">${S.SEASONS[y].name}</option>`).join('');
    const season = wanted.get('season') || store.get('season');
    if (S.SEASONS[season]) $('season').value = season;
    $('overlap').checked = wanted.get('overlap') === '1';
    taken = new Set((wanted.get('taken') || '').split('-').map(Number).filter(Boolean));
    status('Loading regions from FTC Scout…', 'busy');
    try {
      const list = await D.regions();
      $('region').innerHTML = R.options(list, esc);
      $('region').disabled = false;
      const region = wanted.get('region') || (wanted.get('event') ? null : store.get('region'));
      if (list.includes(region)) { $('region').value = region; FTCCombo.sync(); await loadRegion(); }
      else status('Choose your region to begin.');
    } catch (e) { fail(e, init); }
  }

  function clearBelow() { ev = null; model = null; ready_ = false; $('teamsform').hidden = true; $('pickform').hidden = true; $('accbox').hidden = true; $('result').innerHTML = ''; $('picks').innerHTML = ''; }

  async function loadRegion() {
    const season = +$('season').value, region = $('region').value, my = ++token;
    clearBelow(); $('event').disabled = true; $('event').innerHTML = '';
    store.set('season', season); if (region) store.set('region', region);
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
      if (list.some(e => e.code === w)) { $('event').value = w; FTCCombo.sync(); await loadEvent(); } else saveUrl();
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

  const eventTeams = () => [...new Set(ev.teams.concat(extraTeams))];
  function options(selected) {
    const list = eventTeams();
    return list.map(t => `<option value="${t}"${t === selected ? ' selected' : ''}>${t} ${esc((names[t] || '').slice(0, 40))}</option>`).join('');
  }

  async function loadEvent() {
    const code = $('event').value, my = ++token;
    clearBelow();
    if (!code) { status('Choose an event.'); return; }
    ev = events.find(e => e.code === code);
    status('Getting team data…', 'busy');
    try {
      extraTeams = [];
      // a shared link may name teams that were added by number
      const w = (wanted.get('teams') || '').split('-').map(Number).filter(Boolean);
      const previous = +$('me').value;
      const me = +wanted.get('team') || (ev.teams.includes(previous) ? previous : 0);
      const added = [...new Set(w.concat(me).filter(t => t && !ev.teams.includes(t)))].slice(0, 5);
      refit();
      const missing = ev.teams.filter(t => !model || !model.teams[t]).concat(added);
      if (missing.length) { await addHistory(missing); if (my !== token) return; refit(); }
      if (!model) { status('No played matches to learn from yet in this region. Try again after the first event.'); return; }
      if (ev.teams.length < 4) { status('This event has fewer than four teams listed.'); return; }
      extraTeams = added.filter(t => t in names);
      const first = w.length === 4 && w.every(t => eventTeams().includes(t)) ? w : (ev.lineups[ev.lineups.length - 1] || ev.teams.slice(0, 4));
      SEL.forEach((id, i) => $(id).innerHTML = options(first[i]));
      const mine = eventTeams().includes(me) ? me : 0;
      $('me').innerHTML = '<option value="">Choose your team</option>' + options(mine);
      wanted = new URLSearchParams();
      ready_ = true;
      status('');
      saveUrl();
      show();
      accuracy(my);
    } catch (e) { if (my === token) fail(e, loadEvent); }
  }

  function seeded(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
  function run() {
    if (!model) return;
    const ids = SEL.map(i => +$(i).value);
    if (new Set(ids).size < 4) { $('result').innerHTML = '<p class="status">Each team can only be in the match once. Pick four different teams.</p>'; saveUrl(); return; }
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

  const label = id => `${id} ${esc(names[id] || '')}`;
  function planLink(me, partner) {
    const q = new URLSearchParams({ season: $('season').value, region: $('region').value, event: ev.code, team: me, partner });
    if ($('overlap').checked) q.set('overlap', '1');
    return '../match-plan/index.html?' + q;
  }
  function pickRun() {
    if (!model || !ev) return;
    const me = +$('me').value, out = $('picks');
    $('overlapbox').hidden = !model.S.pairs.length;
    if (!me) { out.innerHTML = '<p class="status">Choose your team to see the ranking.</p>'; saveUrl(); return; }
    const teams = eventTeams();
    const P = window.FTCPicker.rank(S, model, me, teams, { taken: [...taken], overlap: $('overlap').checked && !!model.S.pairs.length });
    const warn = [];
    if (!P.mineHasData) warn.push('There are no played matches for your team this season, so you are treated as an average robot.');
    if (P.solid < teams.length / 2) warn.push(`Little data: only ${P.solid} of ${teams.length} teams have 4 or more matches. Treat this ranking as a rough starting point and trust your scouting over it.`);
    const list = showAll ? P.ranked : P.ranked.slice(0, 10);
    const chip = (t, cls) => `<span class="chip ${cls}">${esc(t)}</span>`;
    const row = (r, i) => {
      const why = r.adds.map(t => chip(`+${Math.round(t.d)} ${t.label}`, 'good'))
        .concat(r.covers.slice(0, 2).map(l => chip('Covers your weak spot: ' + l, 'gold')))
        .concat(r.lacks.map(t => chip(`${Math.round(t.d)} ${t.label}`, 'bad')))
        .concat(r.fouls >= 3 ? [chip(`Fouls: about ${Math.round(r.fouls)} more points given away than average`, 'bad')] : []);
      return `<li class="pick"><div class="rank">${i + 1}</div>
        <div class="who"><h3>${label(r.id)}</h3>
          <div class="chips">${why.join('') || chip('Close to an average partner on every task', '')}</div>
          <p class="note">${r.n} matches of data${r.n < 4 ? ' <b>(very little, could be wrong)</b>' : ''}. Compared with an average partner: ${r.gain >= 0 ? '+' : ''}${Math.round(r.gain * 100)} points of win chance. Likely opponents: ${r.opponents.join(', ')}.</p>
          <div class="pickbtns"><a class="btn small gold" href="${esc(planLink(me, r.id))}">Plan a match with this partner</a><button type="button" class="btn small" data-sim="${r.id}" data-opp="${r.opponents.slice(0, 2).join('-')}">Simulate this match</button><button type="button" class="btn small" data-take="${r.id}">Mark as taken</button></div></div>
        <div class="odds"><b>${pct(r.win)}</b><span class="note">win chance</span><b>${Math.round(r.score)}</b><span class="note">your alliance score</span></div></li>`;
    };
    out.innerHTML = `<section class="card" style="margin-top:16px"><h2>Best partners for ${label(me)}</h2>
      ${warn.map(w => `<p class="status">${w}</p>`).join('')}
      <p class="note">Win chance is the average against every pair from the four strongest other teams (by the model). With an average partner you would be at ${pct(P.baseWin)}.</p>
      ${taken.size ? `<p class="note">Marked as taken: ${[...taken].map(t => `<button type="button" class="chip" data-untake="${t}" aria-label="Put team ${t} back">${t} &times;</button>`).join(' ')}</p>` : ''}
      ${list.length ? `<ol class="picks">${list.map(row).join('')}</ol>` : '<p>No teams with match data are left to rank.</p>'}
      ${P.ranked.length > 10 ? `<button type="button" class="btn" data-all>${showAll ? 'Show top 10' : `Show all ${P.ranked.length}`}</button>` : ''}
      ${P.noData.length ? `<p class="note" style="margin-top:12px">Not ranked (no matches this season): ${P.noData.map(label).join(', ')}. Scout them in person.</p>` : ''}</section>`;
    saveUrl();
  }
  $('picks').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.take) taken.add(+d.take);
    else if (d.untake) taken.delete(+d.untake);
    else if ('all' in d) showAll = !showAll;
    else if (d.sim) {
      const lineup = [+$('me').value, +d.sim, ...d.opp.split('-').map(Number)];
      if (lineup.length === 4 && lineup.every(t => eventTeams().includes(t))) SEL.forEach((id, i) => $(id).innerHTML = options(lineup[i]));
      setMode('sim'); $('result').scrollIntoView({ behavior: 'smooth' }); return;
    }
    pickRun();
  };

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

  $('season').onchange = $('region').onchange = () => { taken.clear(); loadRegion(); };
  $('event').onchange = () => { taken.clear(); loadEvent(); };
  $('me').onchange = () => { taken.delete(+$('me').value); showAll = false; pickRun(); };
  $('overlap').onchange = pickRun;
  $('tab-sim').onclick = () => { setMode('sim'); saveUrl(); };
  $('tab-pick').onclick = () => { setMode('pick'); saveUrl(); };
  $('share').onclick = async () => {
    saveUrl();
    try { await navigator.clipboard.writeText(location.href); $('share').textContent = 'Link copied'; }
    catch (e) { $('share').textContent = 'Copy the address bar'; }
    setTimeout(() => $('share').textContent = 'Copy link to this view', 2500);
  };
  SEL.forEach(id => $(id).onchange = run);
  $('teamsform').onsubmit = e => { e.preventDefault(); run(); $('result').scrollIntoView({ behavior: 'smooth' }); };
  $('swap').onclick = () => { const v = SEL.map(i => $(i).value); [2, 3, 0, 1].forEach((from, i) => $(SEL[i]).value = v[from]); FTCCombo.sync(); run(); };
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
      $('me').innerHTML = '<option value="">Choose your team</option>' + options(+$('me').value);
      $('addnum').value = '';
      status(`Team ${t} ${names[t]} is now in the team lists.`);
      run();
    } catch (e) { fail(e, addTeam); }
  }
  $('add').onclick = addTeam;
  $('addnum').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addTeam(); } };
  $('event').innerHTML = '';
  FTCCombo.enhance($('region'), 'Search region or code');
  FTCCombo.enhance($('event'), 'Search events');
  SEL.concat('me').forEach(id => FTCCombo.enhance($(id), 'Team number or name'));
  setMode(mode);
  init();
})();
