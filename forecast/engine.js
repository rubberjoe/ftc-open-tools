/* Event forecaster: ranking rules and Monte Carlo. No DOM. Runs in the Web Worker and in Node.
   Rules: FTC Competition Manual, 13.6.2 (surrogates), 13.6.3 + Table 13-1 (ranking), 10.5.5 (RP),
   13.7.1 + Table 13-2 (alliances), 14 (League Tournament carry-over). See NOTES.md. */
(function (root) {
  const RP = {
    2026: { // Table 10-3: LEAVE + PARK points, TIPS, TIPS
      normal: { swarm: 16, poll1: 4, poll2: 7 }, regional: { swarm: 16, poll1: 4, poll2: 7 },
      third: 'TIPS', bonusNames: ['Swarm', 'Pollinator 1', 'Pollinator 2'],
    },
    2025: { // Table 10-3: MOVEMENT (leave + base points), GOAL (artifacts), PATTERN (points)
      normal: { movement: 16, goal: 36, pattern: 18 }, regional: { movement: 21, goal: 42, pattern: 22 },
      third: 'BASE points', bonusNames: ['Movement', 'Goal', 'Pattern'],
    },
  };
  const WIN = 3, TIE = 1;
  // Table 13-2
  const allianceCount = n => (n >= 41 ? 8 : n >= 21 ? 6 : n >= 11 ? 4 : n >= 4 ? 2 : 0);
  const thresholds = (season, type) => RP[season][/Championship|RegionalChampionship|FIRSTChampionship/.test(type || '') ? 'regional' : 'normal'];
  // how far a team's true level may sit from the estimate, as a share of its scoring; tuned by back-test (NOTES.md)
  const UNCERTAINTY = 0.3;
  // teams score a bit more late in a day than their past average says; lifts simulated tips and artifacts (NOTES.md)
  const GROWTH = 1.15;

  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function gauss(rnd) { let u = 0; while (!u) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); }
  function poisson(mean, rnd) { if (mean <= 0) return 0; const L = Math.exp(-Math.min(mean, 30)); let k = 0, p = rnd(); while (p > L) { k++; p *= rnd(); } return k; }

  // random qualification schedule: every team plays `rounds` matches, surrogates fill the last one (13.6.2)
  function randomSchedule(teams, rounds, rnd) {
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
    const line = [];
    for (let r = 0; r < rounds; r++) {
      const round = shuffle(teams.slice());
      // a match that spans two rounds must not contain the same team twice
      const open = line.length % 4;
      if (open) {
        const tail = line.slice(-open);
        for (let i = 0; i < 4 - open; i++) if (tail.includes(round[i])) {
          for (let j = 4 - open; j < round.length; j++) if (!tail.includes(round[j])) { const t = round[i]; round[i] = round[j]; round[j] = t; break; }
        }
      }
      line.push(...round);
    }
    const sur = line.map(() => false);
    if (line.length % 4) {
      const last = line.slice(line.length - line.length % 4);
      const extra = shuffle(teams.filter(t => !last.includes(t))).slice(0, 4 - last.length);
      extra.forEach(t => { line.push(t); sur.push(true); });
    }
    const out = [];
    for (let i = 0; i + 3 < line.length; i += 4) out.push({ red: [line[i], line[i + 1]], blue: [line[i + 2], line[i + 3]], sur: sur.slice(i, i + 4), dq: [] });
    return out;
  }

  // sorting order of Table 13-1 for single-match records [rp, np, third, auto]
  const better = (a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2] || b[3] - a[3];
  // League Tournament carry-over: best 10 league meet matches, missing matches count as zero (section 14)
  function topTen(records) {
    const top = records.slice().sort(better).slice(0, 10);
    while (top.length < 10) top.push([0, 0, 0, 0]);
    return top;
  }

  // what a played match gave each side: {red: record, blue: record}
  function playedRecords(res) {
    const rec = (own, other) => [own.bonus + (own.total > other.total ? WIN : own.total === other.total ? TIE : 0), own.np, own.third, own.auto];
    return { red: rec(res.red, res.blue), blue: rec(res.blue, res.red) };
  }

  // exact ranking from real results (used for current standings and finished events)
  function standings(teams, matches, carry) {
    const tot = new Map(teams.map(t => [t, { n: 0, rp: 0, np: 0, third: 0, auto: 0 }]));
    const add = (t, r) => { const x = tot.get(t); if (!x) return; x.n++; x.rp += r[0]; x.np += r[1]; x.third += r[2]; x.auto += r[3]; };
    teams.forEach(t => (carry && carry[t] || []).forEach(r => add(t, r)));
    for (const m of matches) {
      if (!m.result) continue;
      const P = playedRecords(m.result);
      [...m.red, ...m.blue].forEach((t, i) => { if (!m.sur[i]) add(t, m.dq.includes(t) ? [0, 0, 0, 0] : i < 2 ? P.red : P.blue); });
    }
    return teams.map(t => { const x = tot.get(t), d = x.n || 1; return { team: t, n: x.n, rs: x.rp / d, np: x.np / d, third: x.third / d, auto: x.auto / d }; })
      .sort((a, b) => (b.n > 0) - (a.n > 0) || b.rs - a.rs || b.np - a.np || b.third - a.third || b.auto - a.auto || a.team - b.team)
      .map((x, i) => Object.assign(x, { rank: i + 1 }));
  }

  /* cfg: { season, teams, matches: [{red, blue, sur[4], dq[], result|null}], carry, random: {rounds}|null,
            runs, seed, th, ppa, alliances, uncertainty }  Sim = window.FTCSim, M = fitted model */
  function run(Sim, M, cfg, progress) {
    const spec = M.S, rnd = rng(cfg.seed || 1), teams = cfg.teams, T = teams.length, season = cfg.season;
    const index = new Map(teams.map((t, i) => [t, i]));
    // guests that appear in the schedule but not the team list still play; they are just not ranked
    const all = teams.slice();
    (cfg.matches || []).forEach(m => m.red.concat(m.blue).forEach(t => { if (!index.has(t)) { index.set(t, all.length); all.push(t); } }));
    const info = all.map(t => Sim.team(M, t));
    const u = cfg.uncertainty == null ? UNCERTAINTY : cfg.uncertainty;
    const spread = info.map(x => u / Math.sqrt(1 + (x.n || 0) / 4));
    const strength = info.map(x => 0.5 * Sim.robotPoints(M, x) + 0.5 * (x.tot == null ? Sim.robotPoints(M, x) : x.tot));
    const factor = new Float64Array(all.length).fill(1);
    const shared = spec.shared, robot = spec.robot, fouls = spec.fouls;
    const ik = {}; shared.forEach(([k], i) => ik[k] = i);

    // everything about one pairing that does not change between runs
    const cache = new Map();
    function setup(red, blue) {
      const key = red.join() + '|' + blue.join();
      let s = cache.get(key); if (s) return s;
      const P = Sim.predict(M, red, blue);
      const side = (own, A) => {
        const ids = own.map(t => index.get(t)), x = ids.map(i => info[i]);
        let offset = 0;
        const bots = robot.map(([k, , pts]) => { const p = x.map(y => Math.min(1, Math.max(0, y.rate[k]))); offset += (A.parts[k] || 0) - pts * (p[0] + p[1]); return p; });
        const counts = shared.map(([k, , pts]) => {
          const c = x.map(y => Math.max(0, y.cnt[k])), sum = c[0] + c[1];
          return { c, scale: (sum > 0 ? A.parts[k] / pts / sum : 0) * (cfg.growth || GROWTH), sd: Math.sqrt(M.g.cnt[k + '_var']) * M.o.scale, pts };
        });
        const given = fouls.map(([k, , pts]) => ({ mean: x.reduce((a, y) => a + Math.max(0, y.cnt[k]), 0), pts }));
        return { ids, bots, counts, offset: offset + (A.parts.def || 0), given };
      };
      s = [side(red, P.red), side(blue, P.blue)];
      cache.set(key, s); return s;
    }

    const th = cfg.th, ppa = cfg.ppa || 2.7, vals = new Array(shared.length), bot = new Array(robot.length);
    function draw(a) {
      const f0 = factor[a.ids[0]], f1 = factor[a.ids[1]];
      let np = a.offset + gauss(rnd) * M.o.base;
      for (let i = 0; i < robot.length; i++) {
        const n = (rnd() < a.bots[i][0] * f0 ? 1 : 0) + (rnd() < a.bots[i][1] * f1 ? 1 : 0);
        bot[i] = n; np += n * robot[i][2];
      }
      for (let i = 0; i < shared.length; i++) {
        const c = a.counts[i], mean = (c.c[0] * f0 + c.c[1] * f1) * c.scale;
        const v = mean > 0 ? Math.max(0, Math.floor(mean + gauss(rnd) * Math.min(c.sd, 0.5 + mean) + rnd())) : 0;
        vals[i] = v; np += v * c.pts;
      }
      let given = 0; for (const g of a.given) given += g.pts * poisson(g.mean, rnd);
      const out = { np: Math.max(0, Math.round(np)), given, bonus: 0, third: 0, auto: 0, got: [0, 0, 0] };
      const r = k => bot[robot.findIndex(x => x[0] === k)];
      if (season === 2026) {
        const tips = vals[ik.atip] + vals[ik.dtip];
        out.got = [r('leave') * 3 + r('apark') * 5 + r('epark') * 5 >= th.swarm ? 1 : 0, tips >= th.poll1 ? 1 : 0, tips >= th.poll2 ? 1 : 0];
        out.third = tips; out.auto = r('leave') * 3 + r('apark') * 5 + vals[ik.atip] * 20;
      } else {
        const art = (vals[ik.aart] + vals[ik.dart]) / ppa;
        out.got = [r('leave') * 3 + vals[ik.base] >= th.movement ? 1 : 0, art >= th.goal ? 1 : 0, vals[ik.apat] + vals[ik.dpat] >= th.pattern ? 1 : 0];
        out.third = vals[ik.base]; out.auto = r('leave') * 3 + vals[ik.aart] + vals[ik.apat];
      }
      out.bonus = out.got[0] + out.got[1] + out.got[2];
      return out;
    }

    const runs = cfg.runs || 5000;
    const fixed = cfg.random ? null : cfg.matches;
    const open = fixed ? fixed.map((m, i) => i).filter(i => !fixed[i].result) : [];
    const N = cfg.alliances || 0;
    // real results never change: add them once
    const base = { n: new Float64Array(T), rp: new Float64Array(T), np: new Float64Array(T), third: new Float64Array(T), auto: new Float64Array(T) };
    const addTo = (A, t, rp, np, third, auto) => { A.n[t]++; A.rp[t] += rp; A.np[t] += np; A.third[t] += third; A.auto[t] += auto; };
    teams.forEach((t, i) => (cfg.carry && cfg.carry[t] || []).forEach(r => addTo(base, i, r[0], r[1], r[2], r[3])));
    (fixed || []).forEach(m => {
      if (!m.result) return;
      const P = playedRecords(m.result);
      [...m.red, ...m.blue].forEach((t, i) => { const j = index.get(t); if (j >= T || m.sur[i]) return; const r = m.dq.includes(t) ? [0, 0, 0, 0] : i < 2 ? P.red : P.blue; addTo(base, j, r[0], r[1], r[2], r[3]); });
    });
    const remaining = new Int32Array(T);
    open.forEach(i => [...fixed[i].red, ...fixed[i].blue].forEach((t, s) => { const j = index.get(t); if (j < T && !fixed[i].sur[s]) remaining[j]++; }));
    const maxWins = cfg.random ? cfg.random.rounds : Math.max(0, ...remaining);

    const hist = teams.map(() => new Int32Array(T)), rsSum = new Float64Array(T), captain = new Int32Array(T), picked = new Int32Array(T);
    const W = maxWins + 1;
    const byWins = { count: new Int32Array(T * W), rank: new Float64Array(T * W), top4: new Int32Array(T * W), cap: new Int32Array(T * W) };
    // conditional on each open match: [match][outcome red/blue/tie][team]
    const K = open.length * 3 * T;
    const cond = { count: new Int32Array(open.length * 3), rank: new Float64Array(K), top4: new Int32Array(K), cap: new Int32Array(K) };
    const odds = open.map(() => ({ red: 0, tie: 0, redScore: 0, blueScore: 0, bonus: [[0, 0, 0], [0, 0, 0]] }));
    const outcome = new Uint8Array(open.length), wins = new Int32Array(T), rankOf = new Int32Array(T);
    const rs = new Float64Array(T), npA = new Float64Array(T), thA = new Float64Array(T), auA = new Float64Array(T), tie = new Float64Array(T);
    const order = Array.from({ length: T }, (_, i) => i), isCap = new Uint8Array(T), taken = new Uint8Array(T), power = new Float64Array(T);
    const acc = { n: new Float64Array(T), rp: new Float64Array(T), np: new Float64Array(T), third: new Float64Array(T), auto: new Float64Array(T) };

    for (let run = 0; run < runs; run++) {
      for (let i = 0; i < all.length; i++) factor[i] = Math.max(0, 1 + gauss(rnd) * spread[i]);
      for (const k in acc) acc[k].set(base[k]);
      wins.fill(0);
      const todo = cfg.random ? randomSchedule(teams, cfg.random.rounds, rnd) : null;
      const count = todo ? todo.length : open.length;
      for (let q = 0; q < count; q++) {
        const m = todo ? todo[q] : fixed[open[q]];
        const s = setup(m.red, m.blue), a = draw(s[0]), b = draw(s[1]);
        const at = a.np + b.given, bt = b.np + a.given;
        const res = at > bt ? 0 : bt > at ? 1 : 2;
        const ids = s[0].ids.concat(s[1].ids);
        for (let p = 0; p < 4; p++) {
          const j = ids[p]; if (j >= T || m.sur[p]) continue;
          const side = p < 2 ? 0 : 1, own = side ? b : a, won = res === side;
          addTo(acc, j, own.bonus + (won ? WIN : res === 2 ? TIE : 0), own.np, own.third, own.auto);
          if (won) wins[j]++;
        }
        if (!todo) {
          outcome[q] = res; const o = odds[q];
          if (res === 0) o.red++; else if (res === 2) o.tie++;
          o.redScore += at; o.blueScore += bt;
          for (let g = 0; g < 3; g++) { o.bonus[0][g] += a.got[g]; o.bonus[1][g] += b.got[g]; }
        }
      }
      for (let i = 0; i < T; i++) {
        const d = acc.n[i] || 1;
        rs[i] = acc.n[i] ? acc.rp[i] / d : -1; npA[i] = acc.np[i] / d; thA[i] = acc.third[i] / d; auA[i] = acc.auto[i] / d; tie[i] = rnd();
      }
      order.sort((x, y) => rs[y] - rs[x] || npA[y] - npA[x] || thA[y] - thA[x] || auA[y] - auA[x] || tie[y] - tie[x]);
      for (let r = 0; r < T; r++) { const j = order[r]; rankOf[j] = r + 1; hist[j][r]++; }
      for (let i = 0; i < T; i++) rsSum[i] += Math.max(0, rs[i]);
      // alliance selection: highest unassigned team leads and takes the strongest team left (13.7.1)
      isCap.fill(0); taken.fill(0);
      for (let i = 0; i < T; i++) power[i] = strength[i] * factor[i];
      for (let a = 0, at = 0; a < N; a++) {
        while (at < T && taken[order[at]]) at++;
        if (at >= T) break;
        const c = order[at]; taken[c] = 1; isCap[c] = 1; captain[c]++;
        let best = -1; for (let i = 0; i < T; i++) if (!taken[i] && (best < 0 || power[i] > power[best])) best = i;
        if (best >= 0) { taken[best] = 1; picked[best]++; }
      }
      for (let i = 0; i < T; i++) {
        const w = i * W + Math.min(maxWins, wins[i]);
        byWins.count[w]++; byWins.rank[w] += rankOf[i]; if (rankOf[i] <= 4) byWins.top4[w]++; byWins.cap[w] += isCap[i];
      }
      for (let q = 0; q < open.length; q++) {
        const slot = q * 3 + outcome[q]; cond.count[slot]++;
        const off = slot * T;
        for (let i = 0; i < T; i++) { cond.rank[off + i] += rankOf[i]; if (rankOf[i] <= 4) cond.top4[off + i]++; cond.cap[off + i] += isCap[i]; }
      }
      if (progress && run % 100 === 99) progress((run + 1) / runs);
    }

    const out = teams.map((t, i) => {
      const h = hist[i];
      const q = p => { let c = 0; for (let r = 0; r < T; r++) { c += h[r]; if (c >= p * runs) return r + 1; } return T; };
      const top = k => { let c = 0; for (let r = 0; r < Math.min(k, T); r++) c += h[r]; return c / runs; };
      let mean = 0; for (let r = 0; r < T; r++) mean += h[r] * (r + 1) / runs;
      const ws = [];
      for (let w = 0; w < W; w++) { const k = i * W + w, c = byWins.count[k]; if (c) ws.push({ wins: w, share: c / runs, rank: byWins.rank[k] / c, top4: byWins.top4[k] / c, cap: byWins.cap[k] / c }); }
      return { team: t, median: q(0.5), lo: q(0.1), hi: q(0.9), mean, p1: top(1), p4: top(4), p8: top(8), captain: captain[i] / runs, picked: picked[i] / runs,
        rs: rsSum[i] / runs, remaining: cfg.random ? cfg.random.rounds : remaining[i], matches: info[i].n || 0, strength: strength[i], hist: Array.from(h, c => c / runs), byWins: ws };
    });
    out.sort((a, b) => a.mean - b.mean);
    const games = open.map((mi, q) => {
      const m = fixed[mi], o = odds[q], n = cond.count;
      const side = s => { const c = n[q * 3 + s]; if (c < runs * 0.02) return null; const off = (q * 3 + s) * T;
        return { rank: Array.from({ length: T }, (_, i) => cond.rank[off + i] / c), top4: Array.from({ length: T }, (_, i) => cond.top4[off + i] / c), cap: Array.from({ length: T }, (_, i) => cond.cap[off + i] / c) }; };
      return { i: mi, red: m.red, blue: m.blue, sur: m.sur, pRed: (o.red + o.tie / 2) / runs, redScore: o.redScore / runs, blueScore: o.blueScore / runs,
        bonus: o.bonus.map(s => s.map(c => c / runs)), ifRed: side(0), ifBlue: side(1) };
    });
    return { teams: out, order: teams, games, runs, alliances: N, unknown: all.filter((t, i) => i < T && !info[i].n) };
  }

  const api = { RP, UNCERTAINTY, allianceCount, thresholds, randomSchedule, topTen, standings, playedRecords, run, rng };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTCForecast = api;
})(typeof window !== 'undefined' ? window : this);
