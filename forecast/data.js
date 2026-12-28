/* The extra event details the forecaster needs (match levels, ranking points, surrogates, DQs),
   from FTC Scout's public GraphQL API. Works in the browser and in Node. */
(function (root) {
  const URL_ = 'https://api.ftcscout.org/graphql';
  async function gql(query, attempt) {
    let res;
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 60000);
    try { res = await fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query }), signal: ctl.signal }); }
    catch (e) { throw new Error(e.name === 'AbortError' ? 'FTC Scout took too long to answer.' : 'Could not reach FTC Scout. Check your connection.'); }
    finally { clearTimeout(timer); }
    if (res.status === 429 && (attempt || 0) < 3) { // too many requests: wait and ask again
      await new Promise(done => setTimeout(done, 4000 * ((attempt || 0) + 1)));
      return gql(query, (attempt || 0) + 1);
    }
    if (!res.ok) throw new Error('FTC Scout returned an error (' + res.status + ').');
    const j = await res.json();
    if (j.errors) throw new Error('FTC Scout could not answer: ' + j.errors[0].message);
    return j.data;
  }
  const FIELDS = {
    2026: 'totalPoints totalPointsNp autoPoints tips swarmRp pollinator1Rp pollinator2Rp',
    2025: 'totalPoints totalPointsNp autoPoints dcBasePoints movementRp goalRp patternRp autoArtifactClassifiedPoints dcArtifactClassifiedPoints autoArtifactOverflowPoints dcArtifactOverflowPoints',
  };
  const fields = y => `code name type start end leagueCode
    teams { teamNumber team { name } stats { ... on TeamEventStats${y} { rank rp tb1 tb2 } } }
    matches { id description tournamentLevel hasBeenPlayed scheduledStartTime actualStartTime
      teams { teamNumber alliance station surrogate noShow dq }
      scores { ... on MatchScores${y} { red { ${FIELDS[y]} } blue { ${FIELDS[y]} } } } }`;

  const n = x => x || 0;
  function side(y, s) {
    if (y === 2026) return { total: n(s.totalPoints), np: n(s.totalPointsNp), third: n(s.tips), auto: n(s.autoPoints), bonus: [s.swarmRp, s.pollinator1Rp, s.pollinator2Rp].filter(Boolean).length };
    return { total: n(s.totalPoints), np: n(s.totalPointsNp), third: n(s.dcBasePoints), auto: n(s.autoPoints), bonus: [s.movementRp, s.goalRp, s.patternRp].filter(Boolean).length,
      // for the average points one scored artifact is worth (classified 3, overflow 1)
      artPoints: n(s.autoArtifactClassifiedPoints) + n(s.dcArtifactClassifiedPoints) + n(s.autoArtifactOverflowPoints) + n(s.dcArtifactOverflowPoints),
      artCount: (n(s.autoArtifactClassifiedPoints) + n(s.dcArtifactClassifiedPoints)) / 3 + n(s.autoArtifactOverflowPoints) + n(s.dcArtifactOverflowPoints) };
  }

  // qualification matches only, in schedule order
  function shape(y, e) {
    const matches = [];
    for (const m of e.matches || []) {
      if (m.tournamentLevel !== 'Quals') continue;
      const seat = [['Red', 'One'], ['Red', 'Two'], ['Blue', 'One'], ['Blue', 'Two']].map(([a, s]) => m.teams.find(t => t.alliance === a && t.station === s));
      if (!seat.every(Boolean)) continue;
      const result = m.hasBeenPlayed && m.scores && m.scores.red && m.scores.blue ? { red: side(y, m.scores.red), blue: side(y, m.scores.blue) } : null;
      matches.push({ id: m.id, label: m.description || 'Q-' + m.id, when: Date.parse(m.actualStartTime || m.scheduledStartTime) || Date.parse(e.start) || 0,
        red: [seat[0].teamNumber, seat[1].teamNumber], blue: [seat[2].teamNumber, seat[3].teamNumber], sur: seat.map(t => !!t.surrogate), dq: seat.filter(t => t.dq).map(t => t.teamNumber), result });
    }
    matches.sort((a, b) => a.id - b.id);
    const names = {}, official = {};
    for (const t of e.teams || []) { names[t.teamNumber] = t.team ? t.team.name : ''; if (t.stats && t.stats.rank != null) official[t.teamNumber] = t.stats; }
    return { code: e.code, name: e.name, type: e.type, start: e.start, end: e.end, league: e.leagueCode, teams: Object.keys(names).map(Number).sort((a, b) => a - b), names, official, matches };
  }

  const check = (season, code) => { if (!FIELDS[season] || !/^[A-Za-z0-9]+$/.test(code)) throw new Error('Unknown season or event.'); };
  async function event(season, code) {
    check(season, code);
    const d = await gql(`{ eventByCode(season: ${+season}, code: "${code}") { ${fields(+season)} } }`);
    if (!d.eventByCode) throw new Error('FTC Scout does not know that event.');
    return shape(+season, d.eventByCode);
  }
  // the league meets that feed a League Tournament
  async function meets(season, region, league, before) {
    check(season, region);
    const d = await gql(`{ eventsSearch(season: ${+season}, region: ${region}) { code type leagueCode start } }`);
    const codes = d.eventsSearch.filter(e => e.type === 'LeagueMeet' && e.leagueCode === league && e.start < before && /^[A-Za-z0-9]+$/.test(e.code)).map(e => e.code);
    const out = [];
    for (let i = 0; i < codes.length; i += 8) {
      const r = await gql('{' + codes.slice(i, i + 8).map((c, j) => `e${j}: eventByCode(season: ${+season}, code: "${c}") { ${fields(+season)} }`).join(' ') + '}');
      Object.values(r).forEach(e => e && out.push(shape(+season, e)));
    }
    return out;
  }
  const api = { event, meets };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTCForecastData = api;
})(typeof window !== 'undefined' ? window : this);
