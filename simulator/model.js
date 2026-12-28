/* FTC match simulator model. Works in the browser (window.FTCSim) and in Node (require).

   Match row: [id, timeMs, [red1, red2], [blue1, blue2], redVec, blueVec, playoff, noShows, eventCode]
   A negative team number marks a surrogate. Each alliance "vec" is defined by the season below;
   its LAST entry is always the alliance's non-penalty points.

   To add a season: describe its scoring in SEASONS
     robot:  yes/no tasks done by each robot   [key, label, points, vecIndexRobot1, vecIndexRobot2]
     shared: counts earned by the alliance     [key, label, pointsEach, vecIndex]
     fouls:  penalties, which score for the other side  [key, label, pointsEach, vecIndex]
     periods: which keys are AUTO / TELEOP / ENDGAME (used by Match Plan)
    pairs:  shared keys where two partners might get in each other's way (used only if opt.gamma > 0)
*/
(function (root) {
  const SEASONS = {
    2026: {
      name: '2026-27 BIOBUZZ',
      robot: [['leave', 'Auto leave', 3, 0, 1], ['apark', 'Auto park', 5, 2, 3], ['epark', 'End park', 5, 8, 9]],
      shared: [['atip', 'Auto hive tips', 20, 4], ['dtip', 'Driver hive tips', 20, 5], ['pn', 'Pollen + nectar', 2, 6], ['gd', 'Garden', 1, 7]],
      fouls: [['maj', 'Major fouls', 20, 10], ['min', 'Minor fouls', 5, 11]],
      pairs: ['atip', 'dtip'],
      periods: [['AUTO', ['leave', 'apark', 'atip']], ['TELEOP', ['dtip', 'pn', 'gd']], ['ENDGAME', ['epark']]],
    },
    2025: {
      name: '2025-26 DECODE',
      robot: [['leave', 'Auto leave', 3, 0, 1]],
      shared: [['aart', 'Auto artifact points', 1, 2], ['apat', 'Auto pattern points', 1, 3], ['dart', 'TeleOp artifact points', 1, 4],
        ['dpat', 'TeleOp pattern points', 1, 5], ['depot', 'Depot points', 1, 6], ['base', 'Base return points', 1, 7]],
      fouls: [['maj', 'Major fouls', 15, 8], ['min', 'Minor fouls', 5, 9]],
      pairs: [],
      periods: [['AUTO', ['leave', 'aart', 'apat']], ['TELEOP', ['dart', 'dpat', 'depot']], ['ENDGAME', ['base']]],
    },
  };
  // defaults tuned by back-testing Illinois matches from the 2026-27 season
  const DEF = { lambda: 1, prior: 4, halfLife: 45, gamma: 0, scale: 1.0, base: 3, blend: 0.5, scoutW: 0.6, defPrior: 3, contact: 0 };
  const day = 864e5;

  function fit(matches, season, asOf, opt) {
    const S = SEASONS[season], o = Object.assign({}, DEF, opt || {});
    const BIN = S.robot, CNT = S.shared.concat(S.fouls);
    const rows = [];
    for (const m of matches) {
      if (asOf && m[1] >= asOf) continue;
      const w = asOf ? Math.pow(0.5, (asOf - m[1]) / day / o.halfLife) : 1;
      [[m[2], m[4], m[3]], [m[3], m[5], m[2]]].forEach(([t, v, op]) => rows.push({ t: t.map(Math.abs), op: op.map(Math.abs), v, w }));
    }
    const np = r => r.v[r.v.length - 1];
    const teams = {};
    const T = id => teams[id] || (teams[id] = { n: 0, w: 0, bin: {}, cnt: {} });
    // global means
    const g = { bin: {}, cnt: {} }; let W = 0;
    BIN.forEach(([k]) => g.bin[k] = 0); CNT.forEach(([k]) => g.cnt[k] = 0);
    for (const r of rows) { W += r.w; BIN.forEach(([k, , , i, j]) => g.bin[k] += r.w * (r.v[i] + r.v[j]) / 2); CNT.forEach(([k, , , i]) => g.cnt[k] += r.w * r.v[i]); }
    BIN.forEach(([k]) => g.bin[k] /= W || 1); CNT.forEach(([k]) => g.cnt[k] /= W || 1);
    // per-robot tasks: shrunk success rates
    for (const r of rows) r.t.forEach((id, s) => { if (!id) return; const x = T(id); x.n++; x.w += r.w;
      BIN.forEach(([k, , , i, j]) => { const b = x.bin[k] || (x.bin[k] = [0, 0]); b[0] += r.w * r.v[s ? j : i]; b[1] += r.w; }); });
    for (const id in teams) { const x = teams[id]; x.rate = {};
      BIN.forEach(([k]) => { const b = x.bin[k] || [0, 0]; x.rate[k] = (b[0] + o.prior * g.bin[k]) / (b[1] + o.prior); }); }
    // shared counts: ridge-regressed contributions (Gauss-Seidel), shrunk toward half the alliance average
    const ids = Object.keys(teams);
    const mine = {}; ids.forEach(id => mine[id] = []);
    rows.forEach((r, ri) => r.t.forEach(id => id && mine[id].push(ri)));
    const ridge = (value, mean) => {
      const c = {}; ids.forEach(id => c[id] = mean / 2);
      for (let it = 0; it < 25; it++) for (const id of ids) {
        let num = o.lambda * mean / 2, den = o.lambda;
        for (const ri of mine[id]) { const r = rows[ri]; const other = r.t[0] == id ? r.t[1] : r.t[0];
          num += r.w * (value(r) - (other ? c[other] : mean / 2)); den += r.w; }
        c[id] = num / den;
      }
      return c;
    };
    CNT.forEach(([k, , , vi]) => {
      const c = {}; ids.forEach(id => c[id] = g.cnt[k] / 2);
      for (let it = 0; it < 25; it++) for (const id of ids) {
        let num = o.lambda * g.cnt[k] / 2, den = o.lambda;
        for (const ri of mine[id]) { const r = rows[ri]; const other = r.t[0] == id ? r.t[1] : r.t[0];
          num += r.w * (r.v[vi] - (other ? c[other] : g.cnt[k] / 2)); den += r.w; }
        c[id] = Math.max(0, num / den);
      }
      ids.forEach(id => teams[id].cnt[k] = c[id]);
      // residual variance per alliance for this task
      let se = 0, sw = 0; for (const r of rows) { const p = (r.t[0] ? c[r.t[0]] : 0) + (r.t[1] ? c[r.t[1]] : 0); se += r.w * (r.v[vi] - p) ** 2; sw += r.w; }
      g.cnt[k + '_var'] = se / (sw || 1);
    });
    // second opinion: each team's overall (non-penalty) points, the same ridge method on alliance totals
    const gm = rows.reduce((a, r) => a + r.w * np(r), 0) / (rows.reduce((a, r) => a + r.w, 0) || 1);
    const tot = ridge(np, gm);
    ids.forEach(id => teams[id].tot = tot[id]); g.tot = gm;
    const blank = () => ({ n: 0, w: 0, rate: Object.assign({}, g.bin), cnt: Object.fromEntries(CNT.map(([k]) => [k, g.cnt[k] / 2])), tot: gm / 2 });
    // optional defense: for teams flagged as defenders, how far opponents fell below their usual scoring
    for (const id in (o.defenders || {})) { if (!o.defenders[id]) continue; let num = 0, den = o.defPrior, n = 0;
      for (const r of rows) { if (!r.op.some(x => x == id)) continue;
        const exp = r.t.reduce((s, t) => s + (t ? (tot[t] != null ? tot[t] : gm / 2) : 0), 0); num += r.w * (np(r) - exp); den += r.w; n++; }
      const x = teams[id] || (teams[id] = blank());
      x.def = Math.min(0, num / den); x.defN = n; }
    // optional scouting overrides: per-robot numbers someone watched, keyed by task key
    for (const id in (o.over || {})) { const sc = o.over[id], x = teams[id] || (teams[id] = blank()); x.scouted = sc;
      const Wt = x.n ? o.scoutW : 0.85;
      S.shared.forEach(([k]) => { if (sc[k] != null && isFinite(sc[k])) x.cnt[k] = (1 - Wt) * x.cnt[k] + Wt * sc[k]; });
      BIN.forEach(([k]) => { if (sc[k] != null && isFinite(sc[k])) x.rate[k] = (1 - Wt) * x.rate[k] + Wt * sc[k]; });
      if (Object.keys(sc).some(k => S.shared.some(s => s[0] === k))) x.tot = null; }
    return { teams, g, o, S, season, rows: rows.length };
  }

  const unknown = M => ({ n: 0, rate: Object.assign({}, M.g.bin), cnt: Object.fromEntries(M.S.shared.concat(M.S.fouls).map(([k]) => [k, M.g.cnt[k] / 2])), tot: M.g.tot / 2 });
  const team = (M, id) => M.teams[id] || unknown(M);
  const clamp01 = p => Math.min(1, Math.max(0, p));

  // one robot's expected non-penalty points from its task estimates
  function robotPoints(M, x, adj) {
    const ad = adj || {}; let t = 0;
    M.S.robot.forEach(([k, , pts]) => t += pts * clamp01(x.rate[k] + (ad[k] || 0)));
    M.S.shared.forEach(([k, , pts]) => t += pts * Math.max(0, x.cnt[k] + (ad[k] || 0)));
    return t;
  }

  // expected alliance score and variance (penalties go to the other side)
  function alliance(M, ids, opp) {
    const a = ids.map(id => team(M, id)), b = opp.map(id => team(M, id));
    let mu = 0, v = 0; const parts = {};
    M.S.robot.forEach(([k, , pts]) => { let pk = 0; a.forEach(x => { const p = clamp01(x.rate[k]); pk += pts * p; v += pts ** 2 * p * (1 - p); }); parts[k] = pk; mu += pk; });
    M.S.shared.forEach(([k, , pts]) => {
      const c = a.map(x => Math.max(0, x.cnt[k]));
      let n = c[0] + c[1]; if (M.o.gamma && M.S.pairs.includes(k)) n -= M.o.gamma * Math.min(c[0], c[1]);
      parts[k] = pts * n; mu += parts[k]; v += pts ** 2 * M.g.cnt[k + '_var'];
    });
    const pen = b.reduce((s, x) => s + M.S.fouls.reduce((t, [k, , pts]) => t + pts * Math.max(0, x.cnt[k]), 0), 0);
    // blend the task estimate with the overall-points estimate (back-testing showed 50/50 is most accurate)
    const bl = M.o.blend || 0;
    if (bl) {
      const overall = a.reduce((sum, x) => sum + (x.tot == null ? robotPoints(M, x) : x.tot), 0);
      const target = (1 - bl) * mu + bl * overall, f = mu > 0 ? target / mu : 1;
      Object.keys(parts).forEach(k => parts[k] *= f); mu = target;
    }
    const dz = b.reduce((s, x) => s + (x.def || 0), 0); if (dz) { parts.def = Math.max(dz, -mu * 0.6); mu += parts.def; }
    parts.pen = pen; mu += pen;
    M.S.fouls.forEach(([k, , pts]) => v += pts ** 2 * M.g.cnt[k + '_var']);
    return { mu, v: v + M.o.base ** 2, parts };
  }
  const phi = x => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.3989423 * Math.exp(-x * x / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; };
  function predict(M, red, blue) {
    const R = alliance(M, red, blue), B = alliance(M, blue, red);
    const k = M.o.contact || 0; if (k) { const avg = M.g.tot, r0 = R.mu, b0 = B.mu;
      const dr = -k * Math.max(0, b0 - avg), db = -k * Math.max(0, r0 - avg);
      R.mu = Math.max(0, r0 + dr); B.mu = Math.max(0, b0 + db); R.parts.contact = dr; B.parts.contact = db; }
    const sd = Math.sqrt(R.v + B.v) * M.o.scale;
    return { red: R, blue: B, pRed: phi((R.mu - B.mu) / sd), sd };
  }
  // Monte Carlo for score ranges. `random` can be replaced with a seeded generator for repeatable results.
  function simulate(M, red, blue, n, random) {
    const rnd = random || Math.random;
    const P = predict(M, red, blue), rs = [], bs = []; let rw = 0, ties = 0;
    const draw = al => { const sd = Math.sqrt(al.v) * M.o.scale; let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd();
      return Math.max(0, Math.round(al.mu + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w))); };
    for (let i = 0; i < n; i++) { const r = draw(P.red), b = draw(P.blue); rs.push(r); bs.push(b); if (r > b) rw++; else if (r === b) ties++; }
    const q = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(p * (s.length - 1))]; };
    return Object.assign(P, { mc: { pRed: (rw + ties / 2) / n, red: [q(rs, .1), q(rs, .5), q(rs, .9)], blue: [q(bs, .1), q(bs, .5), q(bs, .9)], rs, bs } });
  }
  // final score of one side: its own points plus the other side's penalties
  const score = (S, own, other) => own[own.length - 1] + S.fouls.reduce((t, [, , pts, i]) => t + pts * other[i], 0);
  // honest accuracy: every match predicted only from matches played before its day. `only` limits which matches are graded.
  function backtest(matches, season, opt, minHist, only) {
    const S = SEASONS[season], ms = matches.slice().sort((a, b) => a[1] - b[1]);
    let n = 0, right = 0, brier = 0, mae = 0, cache = null, cacheDay = -1;
    for (const m of ms) {
      if (only && !only(m)) continue;
      const d = Math.floor(m[1] / day); if (d !== cacheDay) { cache = fit(ms, season, d * day, opt); cacheDay = d; }
      const red = m[2].map(Math.abs), blue = m[3].map(Math.abs);
      const known = [...red, ...blue].filter(id => cache.teams[id] && cache.teams[id].n >= (minHist || 2)).length; if (known < 3) continue;
      const rt = score(S, m[4], m[5]), bt = score(S, m[5], m[4]); if (rt === bt) continue;
      const P = predict(cache, red, blue), y = rt > bt ? 1 : 0;
      n++; if ((P.pRed > .5 ? 1 : 0) === y) right++; brier += (P.pRed - y) ** 2; mae += (Math.abs(P.red.mu - rt) + Math.abs(P.blue.mu - bt)) / 2;
    }
    return { n, acc: n ? right / n : 0, brier: n ? brier / n : 0, mae: n ? mae / n : 0 };
  }
  const api = { SEASONS, DEF, fit, predict, simulate, backtest, team, robotPoints, score };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTCSim = api;
})(typeof window !== 'undefined' ? window : this);
