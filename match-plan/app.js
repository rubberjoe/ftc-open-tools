/* Page logic for Match Plan. All text from the API is escaped before it reaches innerHTML. */
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pct = x => Math.round(x * 100) + '%';
  const S = window.FTCSim, D = window.FTCData, R = window.FTCRegions, P = window.FTCPlan;
  const PICKS = ['me', 'partner', 'o1', 'o2'];
  const names = {};
  let events = [], extra = [], ev = null, model = null, matches = [], extraTeams = [], token = 0, retryFn = null, planText = '', editing = false;
  let wanted = new URLSearchParams(location.search);

  const store = {
    get: k => { try { return localStorage.getItem('ftcot.' + k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem('ftcot.' + k, v); } catch (e) { /* private mode */ } },
  };
  function status(msg, kind) {
    const el = $('status');
    el.hidden = !msg; el.textContent = msg || ''; el.className = 'status' + (kind ? ' ' + kind : '');
    $('retry').hidden = kind !== 'error';
  }
  function fail(e, again) { retryFn = again; status(e.message || String(e), 'error'); }
  $('retry').onclick = () => retryFn && retryFn();

  const val = id => +$(id).value || 0;
  const eventTeams = () => [...new Set(ev.teams.concat(extraTeams))];

  function saveUrl() {
    const q = new URLSearchParams();
    q.set('season', $('season').value);
    if ($('region').value) q.set('region', $('region').value);
    if (ev) {
      q.set('event', ev.code);
      if (val('me')) q.set('team', val('me'));
      if (val('partner')) q.set('partner', val('partner'));
      const o = [val('o1'), val('o2')].filter(Boolean);
      if (o.length) q.set('opp', o.join('-'));
      if ($('overlap').checked) q.set('overlap', '1');
    }
    history.replaceState(null, '', '?' + q);
  }

  async function init() {
    $('season').innerHTML = Object.keys(S.SEASONS).sort((a, b) => b - a).map(y => `<option value="${y}">${S.SEASONS[y].name}</option>`).join('');
    const season = wanted.get('season') || store.get('season');
    if (S.SEASONS[season]) $('season').value = season;
    $('overlap').checked = wanted.get('overlap') === '1';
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

  function clearBelow() { ev = null; model = null; planText = ''; editing = false; $('teams').hidden = true; $('plan').hidden = true; $('setup').hidden = false; $('summary').hidden = true; }

  async function loadRegion() {
    const season = +$('season').value, region = $('region').value, my = ++token;
    clearBelow(); $('event').disabled = true; $('event').innerHTML = '';
    store.set('season', season); if (region) store.set('region', region);
    if (!S.SEASONS[season].periods) { status('Match Plan does not have the tasks for this season defined yet.'); return; }
    if (!region) { status('Choose your region to begin.'); return; }
    status('Loading matches from FTC Scout… this can take a few seconds.', 'busy');
    try {
      const list = await D.region(season, region); if (my !== token) return;
      events = list; extra = [];
      list.forEach(e => Object.assign(names, e.names));
      if (!list.length) { status('No events found for this region and season yet.'); saveUrl(); return; }
      $('event').innerHTML = '<option value="">Choose an event</option>' + list.map(e => `<option value="${esc(e.code)}">${esc(e.start)}: ${esc(e.name)}${e.rows.length ? '' : ' (no results yet)'}</option>`).join('');
      $('event').disabled = false;
      status('Choose your event.');
      const w = wanted.get('event');
      if (list.some(e => e.code === w)) { $('event').value = w; FTCCombo.sync(); await loadEvent(); } else saveUrl();
    } catch (e) { if (my === token) fail(e, loadRegion); }
  }

  const allEvents = () => events.concat(extra);
  function refit() {
    const seen = new Set();
    matches = allEvents().flatMap(e => e.rows).filter(m => { const k = m[8] + ':' + m[6] + ':' + m[0]; if (seen.has(k)) return false; seen.add(k); return true; });
    const newest = matches.reduce((a, m) => Math.max(a, m[1]), 0);
    model = matches.length ? S.fit(matches, +$('season').value, newest + 864e5) : null;
  }
  async function addHistory(teams) {
    const more = await D.otherEvents(+$('season').value, teams, new Set(allEvents().map(e => e.code)), 40);
    Object.assign(names, more.names);
    more.events.forEach(e => Object.assign(names, e.names));
    extra = extra.concat(more.events);
  }
  function fillTeams(selected) {
    const list = eventTeams(), first = { me: 'Choose your team', partner: 'Choose your partner', o1: 'None', o2: 'None' };
    PICKS.forEach((id, i) => $(id).innerHTML = `<option value="">${first[id]}</option>` +
      list.map(t => `<option value="${t}"${t === selected[i] ? ' selected' : ''}>${t} ${esc((names[t] || '').slice(0, 40))}</option>`).join(''));
    FTCCombo.sync();
  }

  async function loadEvent() {
    const code = $('event').value, my = ++token;
    clearBelow();
    if (!code) { status('Choose your event.'); return; }
    ev = events.find(e => e.code === code);
    status('Getting team data…', 'busy');
    try {
      const fromLink = wanted.get('event') === code;
      const opp = fromLink ? (wanted.get('opp') || '').split('-').map(Number) : [];
      const me = (fromLink && +wanted.get('team')) || +store.get('team') || 0;
      const named = fromLink ? [me, +wanted.get('partner'), opp[0], opp[1]].map(x => x || 0) : [ev.teams.includes(me) ? me : 0, 0, 0, 0];
      const added = [...new Set(named.filter(t => t && !ev.teams.includes(t)))];
      refit();
      const missing = ev.teams.filter(t => !model || !model.teams[t]).concat(added);
      if (missing.length) { await addHistory(missing); if (my !== token) return; refit(); }
      if (!model) { status('No played matches to learn from yet in this region. Try again after the first event.'); return; }
      extraTeams = added.filter(t => t in names);
      fillTeams(named);
      $('teams').hidden = false;
      wanted = new URLSearchParams();
      status('');
      fillSchedule(!named[1]);
      render();
    } catch (e) { if (my === token) fail(e, loadEvent); }
  }

  // the team's matches from the event schedule, when FTC Scout has one
  function mine() { const me = val('me'); return me ? ev.schedule.filter(m => m.red.concat(m.blue).includes(me)).sort((a, b) => a.when - b.when) : []; }
  function fillSchedule(useNext) {
    const list = mine();
    const over = Date.parse(ev.end + 'T23:59:59') < Date.now() - 864e5;
    const next = over ? -1 : list.findIndex(m => !m.played);
    $('matchbox').hidden = !list.length;
    $('match').innerHTML = '<option value="">Pick teams by hand</option>' + list.map((m, i) => `<option value="${i}">${i === next ? 'Next: ' : ''}${esc(m.label)}${m.played ? ' (played)' : ''}: ${m.red.join(' + ')} vs ${m.blue.join(' + ')}</option>`).join('');
    $('nosched').hidden = !val('me') || !!list.length;
    FTCCombo.sync();
    if (useNext && next >= 0) { $('match').value = next; FTCCombo.sync(); useMatch(); }
  }
  function useMatch() {
    const m = mine()[$('match').value === '' ? -1 : +$('match').value];
    if (!m) return;
    const me = val('me'), red = m.red.includes(me), ours = red ? m.red : m.blue, theirs = red ? m.blue : m.red;
    const picks = [me, ours.find(t => t !== me), ...theirs];
    extraTeams = [...new Set(extraTeams.concat(picks.filter(t => !ev.teams.includes(t))))];
    fillTeams(picks);
  }

  function render() {
    if (!ev || !model) return;
    saveUrl();
    const me = val('me'), partner = val('partner'), opps = [val('o1'), val('o2')];
    const chosen = [me, partner, ...opps].filter(Boolean);
    const problem = !me || !partner ? 'Choose your team and your partner to see the plan.'
      : new Set(chosen).size < chosen.length ? 'Each team can only be in the match once.' : '';
    $('need').textContent = problem; $('need').hidden = !problem;
    $('plan').hidden = !!problem;
    const collapsed = !problem && !editing;
    $('setup').hidden = collapsed; $('summary').hidden = !collapsed; $('intro').hidden = collapsed;
    $('overlapbox').hidden = !model.S.pairs.length;
    if (problem) { planText = ''; return; }

    const plan = P.build(S, model, matches, { me, partner, opponents: opps, eventTeams: eventTeams(), overlap: $('overlap').checked });
    const s = plan.score;
    const title = `${ev.name}, ${ev.start}`;
    planText = P.text(plan, title);
    $('text').textContent = planText;

    const robotCell = w => w.rate == null ? '<td>?</td>' : `<td class="${w.low ? 'low' : ''}">${pct(w.rate)}<small>${w.made}/${w.n}${w.low ? ' low' : ''}</small></td>`;
    const ptsCell = (r, i) => `<td class="${r.lead === i ? 'lead' : ''}">${r.points[i] == null ? '?' : Math.round(r.points[i])}<small>${r.points[i] == null ? '' : 'pts'}</small></td>`;
    const tables = plan.periods.map(p => `<tbody><tr class="period"><th colspan="4" scope="colgroup">${p.name}</th></tr>
      ${p.robot.map(r => `<tr><th scope="row">${esc(r.label)}</th><td class="who">Both</td>${r.who.map(robotCell).join('')}</tr>`).join('')}
      ${p.shared.map(r => `<tr><th scope="row">${esc(r.label)}</th><td class="who${r.lead != null ? ' tag t' + r.lead : ''}"><span>${esc(P.leadText(plan, r))}</span></td>${ptsCell(r, 0)}${ptsCell(r, 1)}</tr>`).join('')}</tbody>`).join('');
    const scoreBlock = `<div class="nums">
        <div><b>${Math.round(s.plan)}</b><span>our expected score${s.gamma ? '' : ` (${s.range[0]}-${s.range[1]})`}</span></div>
        ${s.win == null ? '' : `<div><b>${pct(s.win)}</b><span>win chance (them ${Math.round(s.opp)})</span></div>`}</div>
      <p class="vs">${s.gamma ? `If both just do everything and crowd the hive: <b>${Math.round(s.naive)}</b>${s.win == null ? '' : `, ${pct(s.winNaive)} win`}. This rests on a guess (switch below).`
        : `Both doing everything: also ${Math.round(s.naive)}. Data can't show a split adds points; it keeps you out of each other's way.`}</p>`;

    $('card').innerHTML = `<header class="ph">
        <h2><span class="t0">${me}</span> + <span class="t1">${partner}</span>${plan.scouting.length ? ` <em>vs ${plan.scouting.map(o => o.id).join(' + ')}</em>` : ''}</h2>
        <p class="sub">${esc((names[me] || '').slice(0, 24))} + ${esc((names[partner] || '').slice(0, 24))} · ${esc(ev.name)}</p></header>
      ${scoreBlock}
      <section><h3>Say this to ${partner}</h3><ul class="say">${plan.points.map(l => `<li>${esc(l)}</li>`).join('')}</ul></section>
      <section><h3>Who does what</h3>
        <table class="roles"><thead><tr><th scope="col">Task</th><th scope="col">Lead</th><th scope="col"><span class="t0">${me}</span></th><th scope="col"><span class="t1">${partner}</span></th></tr></thead>${tables}</table></section>
      ${plan.scouting.length ? `<section><h3>Them</h3>${plan.scouting.map(o => `<details class="opp"><summary><b>${o.id}</b>: ${esc(o.watch)}</summary>
        ${o.n ? `<p class="facts">${esc(names[o.id] || '')}. Strongest: ${o.strengths.map(x => `${esc(x.label)} ${x.show}`).join(', ') || 'nothing yet'} · Penalties given away: ~${Math.round(o.fouls)}/match (typical ${Math.round(o.typicalFouls)}) · Consistency: ${o.swing === 'unknown' ? 'too little data' : `${o.swing} (±${Math.round(o.swingPts)})`} · ${o.n} matches</p>` : ''}</details>`).join('')}</section>` : ''}
      <section><h3>Risks</h3>${plan.risks.length ? `<ul class="risks">${plan.risks.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : '<p class="facts">No warnings from the data.</p>'}</section>
      <p class="limit">Past scores only (${plan.data.map(d => `${d.id}: ${d.n} matches`).join(', ')}). Cannot see field position, collisions, defense or driver skill. Task points are estimates.</p>`;
    $('summarytext').textContent = `${me} + ${partner}${plan.scouting.length ? ' vs ' + plan.scouting.map(o => o.id).join(' + ') : ''}`;
    $('simlink').hidden = plan.scouting.length < 2;
    $('simlink').href = '../simulator/index.html?' + new URLSearchParams({ season: $('season').value, region: $('region').value, event: ev.code, teams: [me, partner, ...opps].join('-') });
    $('flip').textContent = `I am ${partner}: flip the plan`;
  }

  async function copy(button, value, done) {
    const label = button.textContent;
    try { await navigator.clipboard.writeText(value); button.textContent = done; }
    catch (e) { button.textContent = 'Select the text below'; $('textbox').open = true; }
    setTimeout(() => button.textContent = label, 2200);
  }
  $('share').onclick = async () => {
    saveUrl();
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ title: 'FTC match plan', url: location.href }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    copy($('share'), location.href, 'Link copied');
  };
  $('copy').onclick = () => copy($('copy'), planText, 'Plan copied');
  $('print').onclick = () => window.print();
  $('change').onclick = () => { editing = true; render(); $('setup').scrollIntoView(); };
  $('show').onclick = () => { editing = false; render(); window.scrollTo(0, 0); };
  $('flip').onclick = () => {
    const a = val('me'), b = val('partner');
    fillTeams([b, a, val('o1'), val('o2')]); fillSchedule(false); render(); window.scrollTo(0, 0);
  };

  $('season').onchange = $('region').onchange = () => loadRegion();
  $('event').onchange = () => loadEvent();
  $('me').onchange = () => { editing = true; if (val('me')) store.set('team', val('me')); $('match').value = ''; fillSchedule(true); render(); };
  ['partner', 'o1', 'o2'].forEach(id => $(id).onchange = () => { editing = true; $('match').value = ''; FTCCombo.sync(); render(); });
  $('match').onchange = () => { useMatch(); editing = false; render(); };
  $('overlap').onchange = render;

  $('event').innerHTML = '';
  FTCCombo.enhance($('region'), 'Search region or code');
  FTCCombo.enhance($('event'), 'Search events');
  PICKS.forEach(id => FTCCombo.enhance($(id), id[0] === 'o' ? 'Optional' : 'Team number or name'));
  FTCCombo.enhance($('match'), 'Scheduled matches');
  init();
})();
