/* Turns the model's per-team estimates into a plan for two alliance partners.
   Works in the browser (window.FTCPlan) and in Node. Returns plain data and plain text; no HTML. */
(function (root) {
  const OVERLAP = 0.5; // the Alliance Picker's untested interference guess, used only when the toggle is on
  const f1 = x => (+x).toFixed(1), pct = x => Math.round(x * 100) + '%';
  const low = s => s.replace(/^[A-Z](?=[a-z ])/, c => c.toLowerCase()).replace('teleOp', 'TeleOp');

  // what each team actually did, straight from the match rows
  function history(S, M, matches, id) {
    const out = { n: 0, yes: {}, resid: [], best: 0 };
    S.robot.forEach(([k]) => out.yes[k] = 0);
    for (const m of matches) {
      [[m[2], m[4]], [m[3], m[5]]].forEach(([t, v]) => {
        const ids = t.map(Math.abs), s = ids.indexOf(id);
        if (s < 0 || (m[7] || []).includes(id)) return;
        out.n++;
        S.robot.forEach(([k, , , i, j]) => out.yes[k] += v[s ? j : i]);
        const np = v[v.length - 1], other = ids[1 - s];
        const exp = (M.teams[id] ? M.teams[id].tot : M.g.tot / 2) + (M.teams[other] ? M.teams[other].tot : M.g.tot / 2);
        out.resid.push(np - exp);
        out.best = Math.max(out.best, np);
      });
    }
    const n = out.resid.length, mean = out.resid.reduce((a, b) => a + b, 0) / (n || 1);
    out.swing = n >= 4 ? Math.sqrt(out.resid.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : null;
    return out;
  }

  function seeded(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

  function build(Sim, M, matches, input) {
    const S = M.S, { me, partner, opponents, eventTeams, overlap } = input;
    if (!S.periods) return null;
    const opps = opponents.filter(Boolean);
    const hist = {}; const H = id => hist[id] || (hist[id] = history(S, M, matches, id));
    const known = eventTeams.filter(t => M.teams[t] && M.teams[t].n);
    const avg = f => known.length ? known.reduce((a, t) => a + f(M.teams[t]), 0) / known.length : 0;
    const median = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };
    const midSwing = median(known.map(t => H(t).swing).filter(x => x != null));
    const foulPts = x => S.fouls.reduce((a, [k, , pts]) => a + pts * x.cnt[k], 0);
    const typicalFouls = avg(foulPts);

    function info(id) {
      const x = Sim.team(M, id), h = H(id), n = M.teams[id] ? h.n : 0, fouls = foulPts(x);
      const swing = h.swing == null || !midSwing ? 'unknown' : h.swing > 1.3 * midSwing ? 'streaky' : h.swing < 0.75 * midSwing ? 'steady' : 'typical';
      return { id, x, n, fouls, foulHigh: n > 0 && fouls >= 3 && fouls > 1.25 * typicalFouls, swing, swingPts: h.swing, best: h.best, yes: h.yes };
    }
    const A = info(me), B = info(partner), pair = [A, B];
    const rate = (t, k) => t.n ? t.yes[k] / t.n : null;

    // who does what
    const periods = S.periods.map(([name, keys]) => {
      const robot = [], shared = [];
      keys.forEach(k => {
        const r = S.robot.find(t => t[0] === k);
        if (r) {
          robot.push({ k, label: r[1], pts: r[2], who: pair.map(t => ({ id: t.id, n: t.n, made: t.n ? t.yes[k] : null, rate: rate(t, k), low: t.n > 0 && rate(t, k) < 0.5 })) });
          return;
        }
        const s = S.shared.find(t => t[0] === k); if (!s) return;
        const count = pair.map(t => t.n ? Math.max(0, t.x.cnt[k]) : null), points = count.map(c => c == null ? null : c * s[2]);
        const row = { k, label: s[1], count, points, lead: null, why: '' };
        if (count.some(c => c == null)) row.why = 'ask';
        else if (points[0] + points[1] < 1) row.why = 'none';
        else { row.lead = points[0] >= points[1] ? 0 : 1; const share = points[0] / (points[0] + points[1]); row.why = share > 0.45 && share < 0.55 ? 'even' : 'better'; }
        shared.push(row);
      });
      // comparative advantage: if one robot would lead everything, hand over the task where the other is closest
      const led = shared.filter(r => r.lead != null);
      if (led.length > 1 && led.every(r => r.lead === led[0].lead)) {
        const o = 1 - led[0].lead, share = r => r.points[o] / (r.points[0] + r.points[1]);
        const best = led.slice().sort((a, b) => share(b) - share(a))[0];
        if (share(best) >= 0.3) { best.lead = o; best.why = 'balance'; }
      }
      return { name, robot, shared };
    });

    // scores: the model adds robots together, so a split only matters if the interference guess is switched on
    const pad = opps.concat([-2, -3]).slice(0, 2); // unknown ids count as average teams
    const gamma = overlap && S.pairs.length ? OVERLAP : 0;
    const withGamma = g => Object.assign({}, M, { o: Object.assign({}, M.o, { gamma: g }) });
    const seed = [me, partner, ...pad].reduce((a, t) => (a * 31 + Math.abs(t)) % 2147483646, 7) + 1;
    const plan = Sim.simulate(withGamma(0), [me, partner], pad, 10000, seeded(seed));
    const naive = gamma ? Sim.simulate(withGamma(gamma), [me, partner], pad, 10000, seeded(seed)) : plan;
    const score = { plan: plan.red.mu, naive: naive.red.mu, range: [plan.mc.red[0], plan.mc.red[2]], opp: opps.length === 2 ? plan.blue.mu : null,
      win: opps.length === 2 ? plan.mc.pRed : null, winNaive: opps.length === 2 ? naive.mc.pRed : null, gamma };

    const scouting = opps.map(id => {
      const t = info(id);
      if (!t.n) return { id, n: 0, strengths: [], watch: 'No match data on them. Watch them in the queue and ask around.' };
      const tasks = S.robot.map(([k, label, pts]) => ({ label, v: pts * t.x.rate[k], mean: pts * avg(x => x.rate[k]), show: pct(rate(t, k)) }))
        .concat(S.shared.map(([k, label, pts]) => ({ label, v: pts * t.x.cnt[k], mean: pts * avg(x => x.cnt[k]), show: '~' + Math.round(pts * t.x.cnt[k]) + ' pts' })));
      const strengths = tasks.filter(x => x.v >= 1).sort((a, b) => (b.v - b.mean) - (a.v - a.mean)).slice(0, 2);
      const top = strengths[0];
      let watch;
      if (top && top.v - top.mean >= 5) watch = `Watch out for their ${low(top.label)} (~${Math.round(top.v)} pts a match, event average ${Math.round(top.mean)}).`;
      else if (t.swing === 'streaky') watch = `Watch out for a big match: their scores swing a lot (best alliance score so far: ${t.best}).`;
      else if (t.foulHigh) watch = `Watch out for penalties: they give away ~${Math.round(t.fouls)} pts a match. Stay clean and let them.`;
      else watch = 'Nothing stands out above the event average. Run your own plan.';
      return { id, n: t.n, strengths, fouls: t.fouls, typicalFouls, foulHigh: t.foulHigh, swing: t.swing, swingPts: t.swingPts, watch };
    });

    const risks = [];
    pair.concat(opps.map(info)).forEach(t => {
      if (!t.n) risks.push(`${t.id}: no matches this season. The model treats it as an average team.`);
      else if (t.n < 4) risks.push(`${t.id}: only ${t.n} match${t.n > 1 ? 'es' : ''} of data. Could be badly wrong.`);
    });
    pair.forEach(t => {
      if (t.swing === 'streaky') risks.push(`${t.id} is streaky: results swing about ${Math.round(t.swingPts)} pts around what the model expects.`);
      if (t.foulHigh) risks.push(`${t.id} gives away ~${Math.round(t.fouls)} penalty pts a match (event typical ${Math.round(typicalFouls)}). The data does not say which task causes them: ask.`);
    });
    periods.forEach(p => p.robot.forEach(r => r.who.forEach(w => { if (w.low) risks.push(`${w.id} made ${low(r.label)} in ${w.made} of ${w.n}. Practice it, or skip it if trying risks a foul.`); })));

    return { me, partner, periods, score, scouting, risks, points: talk(periods, A, B), data: pair.map(t => ({ id: t.id, n: t.n })) };
  }

  // three lines the drive team can read to the partner: "you" is the partner, "we" is us
  function talk(periods, A, B) {
    const lines = [];
    const shared = periods.filter(p => p.name !== 'ENDGAME').flatMap(p => p.shared.filter(r => r.lead != null)); // endgame has its own line
    const unit = r => /points/i.test(r.label) ? ' points' : '';
    const say = (r, i) => /points/i.test(r.label) ? Math.round(r.count[i]) : f1(r.count[i]);
    const name = r => low(r.label);
    if (!B.n) lines.push('We have no match data on you. What can you score in auto, teleop and endgame?');
    else if (!A.n) lines.push('We have no match data yet, so tell us your best tasks and we will fill the gaps.');
    else {
      // the two biggest differences, preferring real strengths over tasks handed over only to share the work
      const rank = (a, b) => (a.why !== 'better') - (b.why !== 'better') || Math.abs(b.points[0] - b.points[1]) - Math.abs(a.points[0] - a.points[1]);
      const yours = shared.filter(r => r.lead === 1).sort(rank)[0], ours = shared.filter(r => r.lead === 0).sort(rank)[0];
      const parts = [];
      if (yours) parts.push(`You lead ${name(yours)} (you average ${say(yours, 1)}${unit(yours)} a match, we average ${say(yours, 0)}).`);
      if (ours) parts.push(`${ours.why === 'balance' ? 'We cover' : 'We lead'} ${name(ours)}${ours.why === 'balance' ? ' so you can focus on yours' : ''} (we average ${say(ours, 0)}${unit(ours)}, you ${say(ours, 1)}).`);
      if (parts.length) lines.push(parts.join(' '));
    }
    const auto = periods[0], made = (w) => w.n ? `${w.made} of ${w.n}` : 'no data';
    if (auto && auto.robot.length) {
      const weakest = auto.robot.slice().sort((a, b) => Math.min(...a.who.map(w => w.rate == null ? 1 : w.rate)) - Math.min(...b.who.map(w => w.rate == null ? 1 : w.rate)))[0];
      lines.push(`Auto: we both ${auto.robot.length > 1 ? 'do ' + auto.robot.map(r => low(r.label.replace(/^Auto /, ''))).join(' and ') : low(auto.robot[0].label.replace(/^Auto /, ''))}. ${weakest.label.replace(/^Auto (\w)/, (m, c) => c.toUpperCase())}: you ${made(weakest.who[1])}, us ${made(weakest.who[0])}. Where do you start?`);
    }
    const end = periods.find(p => p.name === 'ENDGAME');
    if (end && end.robot.length) { const r = end.robot[0]; lines.push(`Endgame: we both go for ${low(r.label)}. You made it ${made(r.who[1])}, we made it ${made(r.who[0])}.`); }
    else if (end && end.shared.length && end.shared[0].lead != null) { const r = end.shared[0]; lines.push(`Endgame: we both go for ${low(r.label)}. You average ${say(r, 1)}${unit(r)} a match, we average ${say(r, 0)}.`); }
    if (lines.length < 3) lines.push('Anything you want us to stay out of the way of?');
    return lines.slice(0, 3);
  }

  const leadText = (P, r) => r.why === 'ask' ? 'Ask' : r.why === 'none' ? 'Optional' : (r.lead ? P.partner : P.me) + (r.why === 'even' ? ' (close)' : '');
  const scoreText = s => s.gamma ? `about ${Math.round(s.plan)} with a clear lead, ${Math.round(s.naive)} if both crowd the hive (a guess)` : `about ${Math.round(s.plan)} (usually ${s.range[0]}-${s.range[1]})`;

  function text(P, title) {
    const out = [`MATCH PLAN: ${P.me} + ${P.partner}${P.scouting.length ? ' vs ' + P.scouting.map(o => o.id).join(' + ') : ''}`, title,
      `Expected: ${scoreText(P.score)}${P.score.win == null ? '' : `, win chance ${pct(P.score.win)}`}`, '', 'SAY:'];
    P.points.forEach(l => out.push('- ' + l));
    P.periods.forEach(p => {
      out.push('', p.name);
      p.robot.forEach(r => out.push(`- ${r.label}: both. ` + r.who.map(w => `${w.id} ${w.rate == null ? 'no data' : pct(w.rate)}${w.low ? ' (LOW)' : ''}`).join(', ')));
      p.shared.forEach(r => out.push(`- ${r.label}: ${r.why === 'ask' ? 'ask them' : r.why === 'none' ? 'neither has scored much' : 'lead ' + leadText(P, r)}` +
        (r.why === 'ask' ? '' : ` (${P.me} ~${Math.round(r.points[0])} pts, ${P.partner} ~${Math.round(r.points[1])} pts)`)));
    });
    if (P.scouting.length) { out.push('', 'THEM'); P.scouting.forEach(o => out.push(`- ${o.id}: ${o.watch}`)); }
    if (P.risks.length) { out.push('', 'RISKS'); P.risks.forEach(r => out.push('- ' + r)); }
    out.push('', 'Estimates from past match scores only (FTC Scout). No field position, collisions, defense or driver skill.');
    return out.join('\n');
  }

  const api = { build, text, leadText, scoreText, history };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTCPlan = api;
})(typeof window !== 'undefined' ? window : this);
