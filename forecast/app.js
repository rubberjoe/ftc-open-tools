/* Page logic for the Event Forecaster. All text from the API is escaped before it reaches innerHTML. */
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pct = x => (x > 0 && x < 0.01 ? '<1%' : x < 1 && x > 0.99 ? '>99%' : Math.round(x * 100) + '%');
  const D = window.FTCData, X = window.FTCForecastData, F = window.FTCForecast, R = window.FTCRegions, Sim = window.FTCSim;
  const store = {
    get: k => { try { return localStorage.getItem('ftcot.' + k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem('ftcot.' + k, v); } catch (e) { /* private mode */ } },
  };
  let wanted = new URLSearchParams(location.search);
  let events = [], ev = null, carry = null, rows = [], names = {}, list = null, result = null, view = null;
  let token = 0, worker = null, job = 0, retryFn = null;

  function status(msg, kind) {
    const el = $('status');
    el.hidden = !msg; el.textContent = msg || ''; el.className = 'status' + (kind ? ' ' + kind : '');
    $('retry').hidden = kind !== 'error';
  }
  function fail(e, again) { retryFn = again; status(e.message || String(e), 'error'); }
  $('retry').onclick = () => retryFn && retryFn();
  const stop = () => { if (worker) worker.terminate(); worker = null; $('bar').hidden = true; };
  const season = () => +$('season').value;
  const myTeam = () => +$('team').value || 0;
  const short = t => (names[t] || '').slice(0, 40);

  function saveUrl() {
    const q = new URLSearchParams({ season: season() });
    if ($('region').value) q.set('region', $('region').value);
    if (ev) {
      q.set('event', ev.code);
      if (myTeam()) q.set('team', myTeam());
      if (!$('rewind').hidden) q.set('after', $('after').value);
      if ($('runs').value !== '5000') q.set('runs', $('runs').value);
      if (!ev.matches.length) { q.set('rounds', $('rounds').value); if (list) q.set('teams', list.join('-')); }
    }
    history.replaceState(null, '', '?' + q);
  }

  async function init() {
    const s = wanted.get('season') || store.get('season');
    if (s === '2025' || s === '2026') $('season').value = s;
    if (['2000', '5000', '10000'].includes(wanted.get('runs'))) $('runs').value = wanted.get('runs');
    if (wanted.get('rounds') === '6') $('rounds').value = '6';
    status('Loading regions from FTC Scout…', 'busy');
    try {
      const codes = await D.regions();
      $('region').innerHTML = R.options(codes, esc);
      $('region').disabled = false;
      const region = wanted.get('region') || store.get('region');
      if (codes.includes(region)) { $('region').value = region; FTCCombo.sync(); await loadRegion(); }
      else status('Choose your region to begin.');
    } catch (e) { fail(e, init); }
  }

  function clearBelow() { stop(); ev = null; result = null; list = null; ['out', 'options', 'rewind', 'nosched'].forEach(id => $(id).hidden = true); }

  async function loadRegion() {
    const region = $('region').value, my = ++token;
    clearBelow(); $('event').disabled = true; $('event').innerHTML = '';
    store.set('season', season()); if (region) store.set('region', region);
    if (!region) { status('Choose your region to begin.'); return; }
    status('Loading events from FTC Scout… this can take a few seconds.', 'busy');
    try {
      const all = await D.region(season(), region); if (my !== token) return;
      events = all;
      const shown = all.filter(e => e.type !== 'Scrimmage');
      if (!shown.length) { status('No events found for this region and season yet.'); saveUrl(); return; }
      $('event').innerHTML = '<option value="">Choose an event</option>' + shown.map(e => `<option value="${esc(e.code)}">${esc(e.start)}: ${esc(e.name)}${e.rows.length ? '' : ' (no results yet)'}</option>`).join('');
      $('event').disabled = false;
      status('Choose your event.');
      const w = wanted.get('event');
      if (shown.some(e => e.code === w)) { $('event').value = w; FTCCombo.sync(); await loadEvent(); } else saveUrl();
    } catch (e) { if (my === token) fail(e, loadRegion); }
  }

  const playedEnd = () => ev.matches.reduce((a, m, i) => (m.result ? i + 1 : a), 0);

  async function loadEvent() {
    const code = $('event').value, region = $('region').value, y = season(), my = ++token;
    clearBelow();
    if (!code) { status('Choose your event.'); return; }
    status('Loading the schedule and team history…', 'busy');
    try {
      const e = await X.event(y, code); if (my !== token) return;
      names = {}; events.forEach(x => Object.assign(names, x.names)); Object.assign(names, e.names);
      const fromLink = wanted.get('event') === code;
      const linked = fromLink ? (wanted.get('teams') || '').split('-').map(Number).filter(Boolean) : [];
      // history: this region, plus other events for teams the region does not know
      const known = new Set(events.flatMap(x => x.rows).flatMap(r => r[2].concat(r[3]).map(Math.abs)));
      const everyone = [...new Set(e.teams.concat(linked, e.matches.flatMap(m => m.red.concat(m.blue))))];
      const missing = everyone.filter(t => !known.has(t));
      let extra = [];
      if (missing.length) {
        const more = await D.otherEvents(y, missing, new Set(events.map(x => x.code)), 40); if (my !== token) return;
        extra = more.events; Object.assign(names, more.names); more.events.forEach(x => Object.assign(names, x.names));
      }
      const seen = new Set();
      rows = events.concat(extra).flatMap(x => x.rows).filter(r => { const k = r[8] + ':' + r[6] + ':' + r[0]; if (seen.has(k)) return false; seen.add(k); return true; });
      carry = null; let carryNote = '';
      if (e.type === 'LeagueTournament' && e.league) {
        status('League Tournament: loading league meet results…', 'busy');
        const meets = await X.meets(y, region, e.league, e.start); if (my !== token) return;
        const rec = {};
        meets.forEach(m => m.matches.forEach(g => {
          if (!g.result) return;
          const P = F.playedRecords(g.result);
          [...g.red, ...g.blue].forEach((t, i) => { if (!g.sur[i]) (rec[t] = rec[t] || []).push(g.dq.includes(t) ? [0, 0, 0, 0] : i < 2 ? P.red : P.blue); });
        }));
        if (meets.length) { carry = {}; everyone.forEach(t => carry[t] = F.topTen(rec[t] || [])); }
        carryNote = meets.length ? `Includes each team's best 10 matches from ${meets.length} league meets.` : 'No league meets were found for this tournament, so meet results are not included (approximate).';
      }
      ev = e; ev.carryNote = carryNote;
      const me = (fromLink && +wanted.get('team')) || +store.get('team') || 0;
      list = linked.length ? linked : null;
      fillTeams(me);
      $('options').hidden = false;
      $('roundsbox').hidden = !!ev.matches.length;
      $('nosched').hidden = !!ev.matches.length;
      if (!ev.matches.length) $('list').value = fieldTeams().join(', ');
      else {
        const total = ev.matches.length, end = playedEnd(), done = ev.matches.every(m => m.result);
        const after = fromLink && wanted.has('after') ? +wanted.get('after') : done ? Math.round(total / 2) : end;
        $('after').max = end; $('after').value = Math.max(0, Math.min(end, after || 0));
        $('rewind').hidden = !end;
      }
      wanted = new URLSearchParams();
      simulate();
    } catch (err) { if (my === token) fail(err, loadEvent); }
  }

  function fieldTeams() {
    if (ev.matches.length) {
      const playing = new Set(ev.matches.flatMap(m => m.red.concat(m.blue)));
      return [...playing].sort((a, b) => a - b);
    }
    return list || ev.teams;
  }
  function fillTeams(selected) {
    const teams = fieldTeams();
    $('team').innerHTML = '<option value="">Choose your team</option>' + teams.map(t => `<option value="${t}"${t === selected ? ' selected' : ''}>${t} ${esc(short(t))}</option>`).join('');
    FTCCombo.sync();
  }
  function showAfter() {
    const k = +$('after').value, total = ev.matches.length, end = playedEnd();
    $('afterlabel').textContent = `Forecast as of: ${k === 0 ? 'before the first match' : 'after match ' + k + ' of ' + total}`;
    $('afternote').textContent = k < end ? 'Later results are hidden from the model. Slide right to use everything played so far.'
      : k === total ? 'Every match is played: this is the final qualification ranking.' : 'Using every result posted so far. Slide left to replay.';
  }

  function simulate() {
    if (!ev) return;
    stop(); saveUrl();
    const teams = fieldTeams(), y = season();
    if (teams.length < 4) { $('out').hidden = true; status('This event needs at least four teams to forecast.'); return; }
    const scheduled = ev.matches.length > 0;
    const k = scheduled ? +$('after').value : 0;
    if (scheduled) showAfter();
    const matches = scheduled ? ev.matches.map((m, i) => (i < k ? m : Object.assign({}, m, { result: null }))) : null;
    const newest = rows.reduce((a, r) => Math.max(a, r[1]), 0);
    // when rewound, the model may only learn from matches before the first hidden one
    const asOf = scheduled && k < playedEnd() ? ev.matches[k].when : newest + 864e5;
    let ppa;
    if (y === 2025) {
      let p = 0, c = 0;
      (matches || []).forEach(m => m.result && ['red', 'blue'].forEach(s => { p += m.result[s].artPoints; c += m.result[s].artCount; }));
      ppa = c ? p / c : 2.7;
    }
    const alliances = /LeagueMeet/.test(ev.type) ? 0 : F.allianceCount(teams.length);
    const cfg = { season: y, teams, matches, carry, random: scheduled ? null : { rounds: +$('rounds').value }, runs: +$('runs').value, seed: 38765, th: F.thresholds(y, ev.type), ppa, alliances };
    view = { matches, k, scheduled, now: scheduled ? F.standings(teams, matches, carry) : null, done: scheduled && ev.matches.every(m => m.result) };
    const id = ++job;
    status(`Simulating the event ${cfg.runs.toLocaleString('en-US')} times…`, 'busy');
    $('bar').hidden = false; $('bar').value = 0;
    try { worker = new Worker('worker.js'); } catch (e) { fail(new Error('This browser cannot run the simulation. Open the page from a web server.'), simulate); return; }
    worker.onmessage = e => {
      const d = e.data; if (d.id !== job) return;
      if (d.progress) { $('bar').value = d.progress; return; }
      stop();
      if (d.error) { $('out').hidden = true; fail(new Error(d.error), simulate); return; }
      result = d.result; status(''); $('out').hidden = false; render();
    };
    worker.onerror = () => { stop(); fail(new Error('The simulation stopped unexpectedly.'), simulate); };
    worker.postMessage({ id, season: y, rows, asOf, cfg });
  }

  const sum = t => result.teams.find(x => x.team === t);
  const idx = t => result.order.indexOf(t);
  const places = x => (x < 9.95 ? x.toFixed(1) : String(Math.round(x)));
  const hasAlliances = () => result.alliances > 0;

  function renderMine() {
    const me = myTeam(), s = me && sum(me);
    if (!s) { $('mine').innerHTML = '<h2>Your team</h2><p>Choose your team above (or tap a number in the table) to see your chances, what you need and which matches matter.</p>'; return; }
    const tiles = [
      [s.median, `likely rank (8 in 10 runs: ${s.lo === s.hi ? s.lo : s.lo + ' to ' + s.hi})`],
      [pct(s.p4), 'chance of top 4'],
      hasAlliances() ? [pct(s.captain), 'chance to be an alliance captain'] : [pct(s.p1), 'chance of 1st place'],
      [s.rs.toFixed(2), 'expected ranking score (avg ranking points)'],
    ];
    const max = Math.max(...s.hist), last = s.hist.reduce((a, v, i) => (v >= 0.001 ? i : a), 0) + 1;
    const bars = s.hist.slice(0, last), step = last > 24 ? 5 : last > 14 ? 2 : 1;
    const need = () => {
      if (view.scheduled && view.k === ev.matches.length) return '';
      let next = '';
      const g = result.games.find(x => x.red.concat(x.blue).includes(me) && !x.sur[x.red.concat(x.blue).indexOf(me)]);
      if (g) {
        const red = g.red.includes(me), i = idx(me), win = red ? g.ifRed : g.ifBlue, lose = red ? g.ifBlue : g.ifRed;
        const line = (label, c) => (c ? `<tr><th scope="row">${label}</th><td>${places(c.rank[i])}</td><td>${pct(c.top4[i])}</td>${hasAlliances() ? `<td>${pct(c.cap[i])}</td>` : ''}</tr>` : `<tr><th scope="row">${label}</th><td colspan="3">almost never happens in the simulation</td></tr>`);
        const mate = (red ? g.red : g.blue).find(t => t !== me), them = red ? g.blue : g.red;
        const bonus = g.bonus[red ? 0 : 1].map((p, j) => `${F.RP[season()].bonusNames[j]} ${pct(p)}`).join(', ');
        next = `<h3>Your next match: ${esc(ev.matches[g.i].label)}</h3>
          <p>With ${mate} against ${them.join(' + ')}. Win chance <b>${pct(red ? g.pRed : 1 - g.pRed)}</b>. Bonus ranking point chances: ${bonus}.</p>
          <div class="scroll"><table><thead><tr><th scope="col">If you</th><th scope="col">Avg rank</th><th scope="col">Top 4</th>${hasAlliances() ? '<th scope="col">Captain</th>' : ''}</tr></thead><tbody>${line('Win it', win)}${line('Lose it', lose)}</tbody></table></div>`;
      }
      const rows_ = s.byWins.filter(w => w.share >= 0.005).map(w => `<tr><th scope="row">${w.wins} of ${s.remaining}</th><td>${pct(w.share)}</td><td>${places(w.rank)}</td><td>${pct(w.top4)}</td>${hasAlliances() ? `<td>${pct(w.cap)}</td>` : ''}</tr>`).join('');
      return `${next}${s.remaining ? `<h3 style="margin-top:14px">What you need</h3>
        <div class="scroll"><table><thead><tr><th scope="col">Matches you win</th><th scope="col">How likely</th><th scope="col">Avg rank</th><th scope="col">Top 4</th>${hasAlliances() ? '<th scope="col">Captain</th>' : ''}</tr></thead><tbody>${rows_}</tbody></table></div>` : '<p>You have no ranked matches left.</p>'}`;
    };
    $('mine').innerHTML = `<h2>${me} ${esc(short(me))}</h2>
      ${s.matches ? (s.matches < 6 ? `<p class="note">Only ${s.matches} earlier matches of data for this team, so this can move a lot.</p>` : '') : '<p class="note">No played matches found for this team, so it is treated as average.</p>'}
      <div class="tiles">${tiles.map(([v, l]) => `<div class="tile"><b>${v}</b><span>${l}</span></div>`).join('')}</div>
      <h3>Where you finish</h3>
      <div class="chart" role="group" aria-label="Chance of each final rank">${bars.map((v, i) => `<div class="col" tabindex="0" data-tip="Rank ${i + 1}: ${pct(v)}" aria-label="Rank ${i + 1}: ${pct(v)}"><i style="height:${v / max * 100}%"></i></div>`).join('')}</div>
      <div class="axis" aria-hidden="true">${bars.map((v, i) => `<span>${i === 0 || (i + 1) % step === 0 ? i + 1 : ''}</span>`).join('')}</div>
      <p class="readout" id="readout">Final rank. Tallest bar: ${pct(max)}. Point at a bar for its value.</p>
      <details><summary>Show as a table</summary><table><thead><tr><th scope="col">Rank</th><th scope="col">Chance</th></tr></thead><tbody>${bars.map((v, i) => `<tr><th scope="row">${i + 1}</th><td>${pct(v)}</td></tr>`).join('')}</tbody></table></details>
      ${need()}`;
  }

  function renderMatters() {
    const me = myTeam(), el = $('matters');
    if (!view.scheduled) { el.hidden = true; return; }
    el.hidden = !me || !sum(me) || !result.games.length;
    if (el.hidden) return;
    const i = idx(me);
    const scored = result.games.filter(g => g.ifRed && g.ifBlue).map(g => {
      const d = g.ifBlue.rank[i] - g.ifRed.rank[i]; // positive: a red win is better for you
      return { g, d, w: Math.abs(d) * 4 * g.pRed * (1 - g.pRed) };
    }).filter(x => Math.abs(x.d) >= 0.15).sort((a, b) => b.w - a.w).slice(0, 8);
    el.innerHTML = `<h2>Matches that matter most to ${me}</h2>
      <p class="note">Ordered by how much the result is likely to move your final rank, including matches you are not in.</p>
      ${scored.length ? `<ol class="matters">${scored.map(({ g, d }) => {
        const mine = g.red.includes(me) ? 'red' : g.blue.includes(me) ? 'blue' : '';
        const good = d > 0 ? g.red : g.blue;
        return `<li><b>${esc(ev.matches[g.i].label)}</b>: <span class="rc">${g.red.join(' + ')}</span> vs <span class="bc">${g.blue.join(' + ')}</span> ${mine ? '<span class="chip gold">you play</span>' : ''}
          <small>${mine ? 'Winning it' : `Cheer for ${good.join(' + ')}: their win`} is worth about ${places(Math.abs(d))} places to you. ${d > 0 ? 'Red' : 'Blue'} wins ${pct(d > 0 ? g.pRed : 1 - g.pRed)} of the time.${g.ifRed.top4[i] + g.ifBlue.top4[i] > 0.02 ? ` Your top 4 chance: ${pct(g.ifRed.top4[i])} if red wins, ${pct(g.ifBlue.top4[i])} if blue wins.` : ''}</small></li>`;
      }).join('')}</ol>` : '<p>No single remaining match moves your rank much.</p>'}`;
  }

  function renderTable() {
    const me = myTeam(), now = view.now && new Map(view.now.map(x => [x.team, x])), showNow = view.scheduled && (view.k > 0 || !!carry);
    const actual = view.done && view.k < ev.matches.length ? new Map(F.standings(fieldTeams(), ev.matches, carry).map(x => [x.team, x.rank])) : null;
    let check = '';
    if (actual) {
      const off = result.teams.reduce((a, t, i) => a + Math.abs(i + 1 - actual.get(t.team)), 0) / result.teams.length;
      const hit = result.teams.slice(0, 4).filter(t => actual.get(t.team) <= 4).length;
      const off2 = showNow ? result.teams.reduce((a, t) => a + Math.abs(now.get(t.team).rank - actual.get(t.team)), 0) / result.teams.length : null;
      check = `<p class="status">This event is over, so you can grade the forecast: it was off by ${off.toFixed(1)} places per team on average and named ${hit} of the real top 4.${off2 == null ? '' : ` Copying the standings at that point would have been off by ${off2.toFixed(1)}.`}</p>`;
    }
    $('table').innerHTML = `<h2>${view.scheduled && view.k === ev.matches.length ? 'Final qualification ranking' : 'Projected final ranking'}</h2>${check}
      <div class="scroll"><table><thead><tr><th scope="col">#</th><th scope="col" style="text-align:left">Team</th>${showNow ? '<th scope="col" class="xs">Now</th>' : ''}<th scope="col">Likely rank</th><th scope="col" class="xs">1st</th><th scope="col">Top 4</th><th scope="col" class="xs">Top 8</th>${hasAlliances() ? '<th scope="col">Captain</th>' : ''}<th scope="col" title="Expected ranking score: average ranking points">Exp. RS</th>${actual ? '<th scope="col">Actual</th>' : ''}</tr></thead><tbody>
      ${result.teams.map((t, i) => `<tr${t.team === me ? ' class="me"' : ''}><td style="text-align:right">${i + 1}</td><th scope="row"><button type="button" class="pick" data-team="${t.team}">${t.team}</button><small>${esc(short(t.team))}</small></th>
        ${showNow ? `<td class="xs">${now.get(t.team).n ? `${now.get(t.team).rank} (${now.get(t.team).rs.toFixed(2)})` : '-'}</td>` : ''}
        <td>${t.median}<small>${t.lo === t.hi ? '' : t.lo + ' to ' + t.hi}</small></td><td class="xs">${pct(t.p1)}</td><td>${pct(t.p4)}</td><td class="xs">${pct(t.p8)}</td>${hasAlliances() ? `<td>${pct(t.captain)}</td>` : ''}<td>${t.rs.toFixed(2)}</td>${actual ? `<td>${actual.get(t.team)}</td>` : ''}</tr>`).join('')}
      </tbody></table></div>
      <p class="note">Sorted by average finishing place. "Likely rank" is the middle result, with the range that covers 8 in 10 runs.${showNow ? ' "Now" is the rank and ranking score at this point.' : ''}</p>`;
  }

  function renderAlliances() {
    const el = $('alliances');
    if (!hasAlliances()) {
      el.innerHTML = `<h2>Alliance selection</h2><p>${/LeagueMeet/.test(ev.type) ? 'League meets have no playoffs or alliance selection (manual section 14). These matches count toward your League Tournament ranking; this page ranks this meet on its own.' : 'Too few teams to form alliances.'}</p>`;
      return;
    }
    const order = result.teams.slice(), taken = new Set(), out = [];
    const power = new Map(order.map(t => [t.team, t.strength]));
    for (let a = 0; a < result.alliances; a++) {
      const c = order.find(t => !taken.has(t.team)); if (!c) break; taken.add(c.team);
      const best = order.filter(t => !taken.has(t.team)).sort((x, y) => power.get(y.team) - power.get(x.team))[0];
      if (best) taken.add(best.team);
      out.push([c.team, best && best.team]);
    }
    const me = myTeam();
    const link = '../simulator/index.html?' + new URLSearchParams(Object.assign({ mode: 'pick', season: season(), region: $('region').value, event: ev.code }, me ? { team: me } : {}));
    const mine = me && sum(me);
    el.innerHTML = `<h2>Alliance selection preview</h2>
      <p class="note">If the ranking ends in the projected order and each captain takes the strongest team left by the model. ${result.alliances} alliances for ${result.teams.length} teams.</p>
      <div class="scroll"><table><thead><tr><th scope="col">Alliance</th><th scope="col">Captain</th><th scope="col">Likely pick</th></tr></thead><tbody>
      ${out.map(([c, p], i) => `<tr${c === me || p === me ? ' class="me"' : ''}><th scope="row">${i + 1}</th><td>${c} <small>${esc(short(c))}</small></td><td>${p || '-'} <small>${esc(p ? short(p) : '')}</small></td></tr>`).join('')}</tbody></table></div>
      ${mine ? `<p style="margin-top:12px">Across all runs, ${me} is a captain ${pct(mine.captain)} of the time and gets picked ${pct(mine.picked)} of the time.</p>` : ''}
      <a class="btn" href="${esc(link)}">Rank partners in the Alliance Picker</a>`;
  }

  function renderGames() {
    const el = $('games');
    el.hidden = !view.scheduled || !result.games.length;
    if (el.hidden) return;
    el.innerHTML = `<summary>Every remaining match (${result.games.length})</summary><div class="scroll" style="margin-top:10px"><table><thead><tr><th scope="col">Match</th><th scope="col">Red</th><th scope="col">Blue</th><th scope="col">Red wins</th><th scope="col" class="xs">Avg score</th></tr></thead><tbody>
      ${result.games.map(g => `<tr><th scope="row">${esc(ev.matches[g.i].label)}</th><td class="rc">${g.red.join(' + ')}</td><td class="bc">${g.blue.join(' + ')}</td><td>${pct(g.pRed)}</td><td class="xs">${Math.round(g.redScore)} to ${Math.round(g.blueScore)}</td></tr>`).join('')}</tbody></table></div>`;
  }

  function render() {
    const me = myTeam(), bits = [ev.name + ', ' + ev.start + '.'];
    bits.push(!view.scheduled ? `No schedule yet: ${result.runs.toLocaleString('en-US')} random schedules with ${$('rounds').value} matches per team.`
      : `${result.runs.toLocaleString('en-US')} runs, ${view.k} of ${ev.matches.length} matches taken as played.`);
    if (ev.carryNote) bits.push(ev.carryNote);
    if (result.unknown.length) bits.push(`No history for ${result.unknown.join(', ')}: treated as average.`);
    $('context').textContent = bits.join(' ');
    renderMine(); renderMatters(); renderTable(); renderAlliances(); renderGames();
    if (me && !sum(me)) $('mine').innerHTML = `<h2>${me}</h2><p>That team is not in this event.</p>`;
  }

  const readout = e => { const c = e.target.closest('.col'); if (c) $('readout').textContent = c.dataset.tip; };
  ['mouseover', 'focusin', 'click'].forEach(t => $('mine').addEventListener(t, readout));
  function chooseTeam() { if (myTeam()) store.set('team', myTeam()); saveUrl(); if (result) render(); }
  $('table').onclick = e => { const b = e.target.closest('button[data-team]'); if (!b) return; $('team').value = b.dataset.team; FTCCombo.sync(); chooseTeam(); $('mine').scrollIntoView({ behavior: 'smooth' }); };
  $('team').onchange = chooseTeam;
  $('season').onchange = $('region').onchange = () => loadRegion();
  $('event').onchange = () => loadEvent();
  $('after').oninput = () => showAfter();
  $('after').onchange = $('runs').onchange = $('rounds').onchange = () => simulate();
  $('uselist').onclick = () => {
    list = [...new Set(($('list').value.match(/\d+/g) || []).map(Number).filter(t => t > 0 && t < 100000))].slice(0, 80).sort((a, b) => a - b);
    if (!list.length) list = null;
    $('list').value = fieldTeams().join(', '); fillTeams(myTeam()); simulate();
  };
  $('share').onclick = async () => {
    saveUrl();
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ title: 'FTC event forecast', url: location.href }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    const b = $('share');
    try { await navigator.clipboard.writeText(location.href); b.textContent = 'Link copied'; }
    catch (e) { b.textContent = 'Copy the address bar'; }
    setTimeout(() => b.textContent = 'Share this forecast', 2200);
  };

  $('event').innerHTML = '';
  FTCCombo.enhance($('region'), 'Search region or code');
  FTCCombo.enhance($('event'), 'Search events');
  FTCCombo.enhance($('team'), 'Team number or name');
  init();
})();
