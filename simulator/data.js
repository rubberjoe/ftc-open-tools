/* Data from FTC Scout's public GraphQL API (https://ftcscout.org). No key, no server of our own. */
(function (root) {
  const URL_ = 'https://api.ftcscout.org/graphql';
  async function gql(query) {
    let res;
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 60000);
    try { res = await fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query }), signal: ctl.signal }); }
    catch (e) { throw new Error(e.name === 'AbortError' ? 'FTC Scout took too long to answer.' : 'Could not reach FTC Scout. Check your connection.'); }
    finally { clearTimeout(timer); }
    if (!res.ok) throw new Error('FTC Scout returned an error (' + res.status + ').');
    const j = await res.json();
    if (j.errors) throw new Error('FTC Scout could not answer: ' + j.errors[0].message);
    return j.data;
  }

  // alliance score fields per season, and how they become the model's vector (last entry = non-penalty points)
  const n = x => x || 0, yes = x => (x ? 1 : 0);
  const FIELDS = {
    2026: ['autoLeave1 autoLeave2 autoParkPoints1 autoParkPoints2 autoHiveTips dcHiveTips dcHivePollenNectar dcGardenPollenNectar dcParkPoints1 dcParkPoints2 majorsCommitted minorsCommitted totalPointsNp',
      s => [yes(s.autoLeave1), yes(s.autoLeave2), yes(s.autoParkPoints1), yes(s.autoParkPoints2), n(s.autoHiveTips), n(s.dcHiveTips), n(s.dcHivePollenNectar), n(s.dcGardenPollenNectar),
        yes(s.dcParkPoints1), yes(s.dcParkPoints2), n(s.majorsCommitted), n(s.minorsCommitted), n(s.totalPointsNp)]],
    2025: ['autoLeave1 autoLeave2 autoArtifactPoints autoPatternPoints dcArtifactPoints dcPatternPoints dcDepotPoints dcBasePoints majorsCommitted minorsCommitted totalPointsNp',
      s => [yes(s.autoLeave1), yes(s.autoLeave2), n(s.autoArtifactPoints), n(s.autoPatternPoints), n(s.dcArtifactPoints), n(s.dcPatternPoints), n(s.dcDepotPoints), n(s.dcBasePoints),
        n(s.majorsCommitted), n(s.minorsCommitted), n(s.totalPointsNp)]],
  };
  const SKIP_TYPES = new Set(['Kickoff', 'Workshop', 'DemoExhibition', 'VolunteerSignup', 'PracticeDay', 'InnovationChallenge']);

  const eventFields = season => `code name start end type remote
    teams { teamNumber team { name } }
    matches { id description hasBeenPlayed tournamentLevel actualStartTime scheduledStartTime
      teams { teamNumber alliance station surrogate noShow }
      scores { ... on MatchScores${season} { red { ${FIELDS[season][0]} } blue { ${FIELDS[season][0]} } } } }`;

  function shape(season, e) {
    const vec = FIELDS[season][1], rows = [], lineups = [], schedule = [];
    for (const m of e.matches || []) {
      const side = a => ['One', 'Two'].map(st => { const t = m.teams.find(x => x.alliance === a && x.station === st); return t ? (t.surrogate ? -t.teamNumber : t.teamNumber) : 0; });
      const red = side('Red'), blue = side('Blue');
      if (red.every(Boolean) && blue.every(Boolean)) {
        lineups.push([...red, ...blue].map(Math.abs));
        schedule.push({ label: m.description || 'Match ' + m.id, played: !!m.hasBeenPlayed, when: Date.parse(m.scheduledStartTime) || 0, red: red.map(Math.abs), blue: blue.map(Math.abs) });
      }
      if (!m.hasBeenPlayed || !m.scores || !m.scores.red || !m.scores.blue) continue;
      const when = Date.parse(m.actualStartTime || m.scheduledStartTime || e.start) || Date.parse(e.start) || 0;
      rows.push([m.id, when, red, blue, vec(m.scores.red), vec(m.scores.blue), m.tournamentLevel === 'Quals' ? 0 : 1, m.teams.filter(t => t.noShow).map(t => t.teamNumber), e.code]);
    }
    const names = {};
    (e.teams || []).forEach(t => names[t.teamNumber] = t.team ? t.team.name : '');
    return { code: e.code, name: e.name, start: e.start, end: e.end, type: e.type, teams: Object.keys(names).map(Number).sort((a, b) => a - b), names, rows, lineups, schedule };
  }

  async function regions() {
    const d = await gql('{ __type(name: "RegionOption") { enumValues { name } } }');
    return d.__type.enumValues.map(v => v.name).filter(x => !['All', 'UnitedStates', 'International'].includes(x));
  }
  const cache = new Map();
  async function region(season, code) {
    const key = season + ':' + code;
    if (cache.has(key)) return cache.get(key);
    if (!/^[A-Z0-9]+$/.test(code) || !FIELDS[season]) throw new Error('Unknown region or season.');
    const d = await gql(`{ eventsSearch(season: ${+season}, region: ${code}) { ${eventFields(+season)} } }`);
    const events = d.eventsSearch.filter(e => !e.remote && !SKIP_TYPES.has(e.type)).map(e => shape(+season, e))
      .filter(e => e.teams.length).sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name));
    cache.set(key, events);
    return events;
  }
  // matches for teams with no history in this region (championships, visitors): load the other events they played
  async function otherEvents(season, teamNumbers, have, limit) {
    const nums = teamNumbers.map(Number).filter(Boolean).slice(0, 60);
    if (!nums.length) return { events: [], names: {} };
    const d = await gql('{' + nums.map(t => `t${t}: teamByNumber(number: ${t}) { name events(season: ${+season}) { eventCode } }`).join(' ') + '}');
    const names = {}, codes = [];
    nums.forEach(t => { const x = d['t' + t]; if (!x) return; names[t] = x.name; x.events.forEach(ev => { if (!have.has(ev.eventCode) && !codes.includes(ev.eventCode)) codes.push(ev.eventCode); }); });
    const events = [];
    const pick = codes.filter(c => /^[A-Za-z0-9]+$/.test(c)).slice(0, limit || 40);
    for (let i = 0; i < pick.length; i += 10) {
      const r = await gql('{' + pick.slice(i, i + 10).map((c, j) => `e${j}: eventByCode(season: ${+season}, code: "${c}") { ${eventFields(+season)} }`).join(' ') + '}');
      Object.values(r).forEach(e => e && !e.remote && events.push(shape(+season, e)));
    }
    return { events, names };
  }
  root.FTCData = { regions, region, otherEvents };
})(window);
