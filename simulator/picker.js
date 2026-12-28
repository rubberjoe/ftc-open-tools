/* Alliance Picker ranking: for every possible partner, average the model's prediction of (you + partner)
   against every pair made from the four strongest other teams. Works in the browser and in Node. */
(function (root) {
  const AVG = -1; // an id the model has never seen, so it is treated as an average team

  function rank(Sim, M, me, teams, opt) {
    const o = opt || {};
    const model = o.overlap ? Object.assign({}, M, { o: Object.assign({}, M.o, { gamma: 0.5 }) }) : M;
    const has = id => !!M.teams[id] && M.teams[id].n > 0;
    const strength = id => { const x = Sim.team(M, id); return (Sim.robotPoints(M, x) + (x.tot == null ? Sim.robotPoints(M, x) : x.tot)) / 2; };
    const byStrength = teams.filter(t => t !== me && has(t)).sort((a, b) => strength(b) - strength(a));

    function against(partner) {
      const pool = byStrength.filter(t => t !== partner).slice(0, 4), pairs = [];
      for (let i = 0; i < pool.length; i++) for (let j = i + 1; j < pool.length; j++) pairs.push([pool[i], pool[j]]);
      if (!pairs.length) pairs.push([pool[0] || -2, -3]);
      const sum = { win: 0, score: 0, opp: 0, parts: {} };
      pairs.forEach(pair => {
        const P = Sim.predict(model, [me, partner], pair);
        sum.win += P.pRed; sum.score += P.red.mu; sum.opp += P.blue.mu;
        for (const k in P.red.parts) sum.parts[k] = (sum.parts[k] || 0) + P.red.parts[k];
      });
      const n = pairs.length;
      for (const k in sum.parts) sum.parts[k] /= n;
      return { win: sum.win / n, score: sum.score / n, opp: sum.opp / n, parts: sum.parts, opponents: pool };
    }

    // one robot's points on a task, and where the event's other robots sit on it
    const tasks = M.S.robot.map(([k, label, pts]) => ({ k, label, val: x => pts * x.rate[k] }))
      .concat(M.S.shared.map(([k, label, pts]) => ({ k, label, val: x => pts * x.cnt[k] })));
    const known = teams.filter(has);
    const at = (list, q) => list.length ? list[Math.floor(q * (list.length - 1))] : 0;
    tasks.forEach(t => { const v = known.map(id => t.val(M.teams[id])).sort((a, b) => a - b); t.mid = at(v, 0.5); t.high = at(v, 0.75); });
    const fouls = x => M.S.fouls.reduce((a, [k, , pts]) => a + pts * x.cnt[k], 0);

    const mine = Sim.team(M, me), base = against(AVG), skip = new Set(o.taken || []);
    const ranked = [], noData = [];
    teams.filter(t => t !== me && !skip.has(t)).forEach(id => {
      if (!has(id)) { noData.push(id); return; }
      const x = M.teams[id], r = against(id);
      const deltas = tasks.map(t => ({ label: t.label, d: (r.parts[t.k] || 0) - (base.parts[t.k] || 0) })).sort((a, b) => b.d - a.d);
      ranked.push({
        id, n: x.n, win: r.win, score: r.score, opp: r.opp, gain: r.win - base.win, opponents: r.opponents,
        adds: deltas.filter(t => t.d >= 2).slice(0, 3),
        lacks: deltas.filter(t => t.d <= -3).slice(-2).reverse(),
        covers: tasks.filter(t => has(me) && t.val(mine) < t.mid && t.val(x) > t.mid && t.val(x) >= t.high && t.val(x) - t.val(mine) >= 2).map(t => t.label),
        fouls: fouls(x) - fouls(Sim.team(M, AVG)),
      });
    });
    ranked.sort((a, b) => b.win - a.win || b.score - a.score);
    return { ranked, noData, baseWin: base.win, mineHasData: has(me), dataTeams: known.length, solid: known.filter(id => M.teams[id].n >= 4).length };
  }
  const api = { rank };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTCPicker = api;
})(typeof window !== 'undefined' ? window : this);
