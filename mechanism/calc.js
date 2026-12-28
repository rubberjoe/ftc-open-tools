/* Mechanism Calculator math. Pure functions: works in the browser (window.FTCMech) and in Node (require).
   Motor specs are the manufacturers' published 12 V numbers; see SOURCES.md. */
(function (root) {
  const G = 9.81, KGCM = 0.0980665; // 1 kg.cm = 0.0980665 N.m
  const gb = (rpm, kgcm, slug) => ({ id: 'gb' + rpm, name: 'goBILDA Yellow Jacket 5203, ' + rpm + ' RPM', rpm, stallNm: kgcm * KGCM, stallA: 9.2, src: 'https://www.gobilda.com/5203-series-yellow-jacket-' + slug + '-3-3-5v-encoder/' });
  const pg = (r, len, rpm) => 'planetary-gear-motor-' + r + '-1-ratio-' + len + rpm + '-rpm';
  const L = '24mm-length-8mm-rex-shaft-';
  const HD = 'https://docs.revrobotics.com/duo-build/motion/motors/hd-hex-motor';
  const rev = (id, name, rpm, stallNm, stallA, src) => ({ id, name, rpm, stallNm, stallA, src });
  const MOTORS = [
    gb(312, 24.3, pg('19-2', L, 312)), gb(435, 18.7, pg('13-7', L, 435)), gb(223, 38, pg('26-9', L, 223)), gb(117, 68.4, pg('50-9', L, 117)),
    gb(84, 93.6, pg('71-2', L, 84)), gb(60, 133.2, pg('99-5', L, 60)), gb(43, 185, pg('139', L, 43)), gb(30, 250, pg('188', L, 30)),
    gb(1150, 7.9, pg('5-2', L, 1150)), gb(1620, 5.4, 'planetary-gear-motor-3-7-1-ratio-1620-rpm'), gb(6000, 1.47, 'motor-1-1-ratio-' + L + '6000-rpm'),
    rev('hdbare', 'REV HD Hex, no gearbox', 6000, .105, 8.5, 'https://www.revrobotics.com/rev-41-1291/'),
    rev('hd20', 'REV HD Hex 20:1 gearbox', 300, 2.1, 8.5, HD),
    rev('hd40', 'REV HD Hex 40:1 gearbox', 150, 4.2, 8.5, HD),
    rev('up5', 'REV HD Hex + UltraPlanetary 5:1 (5.23:1)', 1147, .55, 8.5, HD),
    rev('up20', 'REV HD Hex + UltraPlanetary 20:1 (18.9:1)', 317, 1.98, 8.5, HD),
    rev('up60', 'REV HD Hex + UltraPlanetary 60:1 (54.8:1)', 109.5, 5.75, 8.5, HD),
    rev('core', 'REV Core Hex', 125, 3.2, 4.4, 'https://www.revrobotics.com/rev-41-1300/'),
  ];
  const DEFAULTS = {
    mode: 'drive', motor: 'gb312', count: 4, volts: 12, eff: 85, speedEff: 85, stages: [],
    wheel: 104, mass: 12, mu: 1.0, dist: 3.66,
    armLen: 30, armLoad: 0.3, armMass: 0.3,
    spool: 38, lift: 1.5, rig: 1, travel: 60,
    fly: 96, hood: 'hood', transfer: 45,
  };
  const r = (v, d) => Number.isFinite(v) ? String(+v.toFixed(d == null ? 2 : d)) : '-';
  const pos = (v, d) => Number.isFinite(+v) && +v > 0 ? +v : d;
  const nonneg = (v, d) => v !== '' && Number.isFinite(+v) && +v >= 0 ? +v : d;

  // Motor at the chosen voltage, after the added gear stages.
  function drivetrainOf(o) {
    const m = MOTORS.find(x => x.id === o.motor) || MOTORS[0];
    const volts = pos(o.volts, 12), k = volts / 12;
    const count = Math.max(1, Math.round(pos(o.count, 1)));
    const ratio = (o.stages || []).reduce((a, s) => a * (pos(s.out, 1) / pos(s.in, 1)), 1);
    const eff = Math.min(100, pos(o.eff, 85)) / 100;
    const rpm = m.rpm * k, stall = m.stallNm * k;
    return { m, volts, k, count, ratio, eff, rpm, stall, stallA: m.stallA * k,
      outRpm: rpm / ratio, outNm: stall * ratio * eff * count };
  }

  function compute(o) {
    const D = drivetrainOf(o), { m, k, count, ratio, eff, outRpm, outNm } = D;
    const speedEff = Math.min(100, pos(o.speedEff, 85)) / 100;
    const results = [], steps = [], warnings = [];
    const res = (label, value, note) => results.push({ label, value, note: note || '' });
    const step = (name, words, filled) => steps.push({ name, words, filled });
    const warn = (level, text) => warnings.push({ level, text });
    const v = {};
    step('Motor at ' + r(D.volts) + ' V', 'Speed and torque scale with voltage divided by 12',
      r(m.rpm) + ' RPM x ' + r(k, 3) + ' = ' + r(D.rpm, 1) + ' RPM; ' + r(m.stallNm, 3) + ' N.m x ' + r(k, 3) + ' = ' + r(D.stall, 3) + ' N.m stall');
    step('Extra gear ratio', 'Multiply driven teeth divided by driving teeth for every stage',
      ((o.stages || []).map(s => r(pos(s.out, 1)) + '/' + r(pos(s.in, 1))).join(' x ') || 'no extra stages') + ' = ' + r(ratio, 3) + ' : 1');
    step('Output speed', 'Motor speed divided by the ratio', r(D.rpm, 1) + ' / ' + r(ratio, 3) + ' = ' + r(outRpm, 1) + ' RPM');
    step('Output stall torque', 'Motor stall torque x ratio x efficiency x number of motors',
      r(D.stall, 3) + ' x ' + r(ratio, 3) + ' x ' + r(eff) + ' x ' + count + ' = ' + r(outNm) + ' N.m');

    const loadWarnings = frac => {
      if (frac >= 1) warn('bad', 'Will stall: the load needs more torque than the motors have at stall.');
      else if (frac > 0.5) warn('bad', 'Overheating risk: holding more than half of stall torque gets hot quickly. Gear down, add a motor or counterbalance.');
      else if (frac > 0.25) warn('warn', 'Workable for short moves. Holding this for long will warm the motor.');
      else warn('good', 'Comfortable load.');
    };

    if (o.mode === 'drive') {
      const d = pos(o.wheel, 104) / 1000, mass = pos(o.mass, 12), mu = pos(o.mu, 1), dist = pos(o.dist, 3.66);
      const free = Math.PI * d * outRpm / 60, top = free * speedEff;
      const push = outNm / (d / 2), grip = mu * mass * G;
      // step through time: motor force falls off linearly with speed and is capped by traction
      let t = 0, x = 0, s = 0; const dt = 0.001;
      while (x < dist && t < 60) { const a = Math.min(push * (1 - s / top), grip) / mass; s += a * dt; x += s * dt; t += dt; }
      const usable = Math.min(push, grip), amps = D.stallA * Math.min(1, usable / push);
      Object.assign(v, { freeSpeed: free, topSpeed: top, push, grip, time: t, amps });
      res('Top speed (estimate)', r(top) + ' m/s', r(top * 3.28084) + ' ft/s');
      res('Time to drive ' + r(dist) + ' m from rest', x >= dist ? r(t) + ' s' : 'over 60 s', 'straight line, no braking');
      res('Pushing force', r(usable, 1) + ' N', push > grip ? 'limited by wheel grip' : 'limited by the motors');
      res('Current per motor while pushing', r(amps, 1) + ' A', 'of ' + r(D.stallA, 1) + ' A stall');
      step('Free speed', 'Wheel circumference x output turns per second', 'pi x ' + r(d, 3) + ' m x ' + r(outRpm, 1) + ' / 60 = ' + r(free) + ' m/s');
      step('Top speed estimate', 'Free speed x loaded speed factor (assumed)', r(free) + ' x ' + r(speedEff) + ' = ' + r(top) + ' m/s');
      step('Motor pushing force', 'Total output torque divided by wheel radius', r(outNm) + ' / ' + r(d / 2, 3) + ' = ' + r(push, 1) + ' N');
      step('Traction limit', 'Grip coefficient x robot mass x gravity', r(mu) + ' x ' + r(mass) + ' x 9.81 = ' + r(grip, 1) + ' N');
      if (push > grip) warn('good', 'Wheels slip before the motors stall, which protects the motors.');
      else warn('warn', 'Motors stall before the wheels slip. A long pushing match can overheat them; consider a larger reduction.');
      if (amps > D.stallA * 0.5) warn('warn', 'Pushing draws more than half of stall current per motor.');
    } else if (o.mode === 'arm') {
      const L = pos(o.armLen, 30) / 100, load = nonneg(o.armLoad, 0), own = nonneg(o.armMass, 0);
      const need = G * (load * L + own * L / 2), frac = need / outNm;
      const rpm = outRpm * Math.max(0, 1 - frac), tip = rpm * 2 * Math.PI / 60 * L, amps = D.stallA * Math.min(1, frac);
      Object.assign(v, { need, avail: outNm, frac, tip, rpm, amps });
      res('Holding torque needed', r(need) + ' N.m', 'arm level, the worst case');
      res('Torque available at stall', r(outNm) + ' N.m');
      res('Share of stall', r(frac * 100, 0) + ' %');
      res('Tip speed lifting through level', r(tip) + ' m/s', r(rpm, 1) + ' RPM, estimate');
      res('Current per motor while holding', r(amps, 1) + ' A', 'rough estimate');
      step('Torque needed', 'Gravity x (load mass x arm length + arm mass x half the arm length)',
        '9.81 x (' + r(load) + ' x ' + r(L) + ' + ' + r(own) + ' x ' + r(L / 2, 3) + ') = ' + r(need) + ' N.m');
      step('Share of stall', 'Torque needed divided by torque available', r(need) + ' / ' + r(outNm) + ' = ' + r(frac * 100, 0) + ' %');
      step('Tip speed', 'Output speed x (1 - share of stall), turned into radians per second, x arm length',
        r(outRpm, 1) + ' x ' + r(Math.max(0, 1 - frac), 3) + ' x 2pi/60 x ' + r(L) + ' = ' + r(tip) + ' m/s');
      loadWarnings(frac);
    } else if (o.mode === 'slide') {
      const d = pos(o.spool, 38) / 1000, mass = nonneg(o.lift, 0), rig = Math.max(1, Math.round(pos(o.rig, 1))), travel = pos(o.travel, 60) / 100;
      const force = outNm / (d / 2) / rig, weight = mass * G, frac = weight / force;
      const speed = Math.PI * d * outRpm / 60 * rig * Math.max(0, 1 - frac), maxKg = force / G, time = travel / speed, amps = D.stallA * Math.min(1, frac);
      Object.assign(v, { force, frac, speed, maxKg, time, amps });
      res('Lift speed (estimate)', r(speed) + ' m/s', speed > 0 ? r(travel * 100, 0) + ' cm in ' + r(time) + ' s' : 'does not move');
      res('Most it can lift before stalling', r(maxKg) + ' kg');
      res('Suggested working limit', r(maxKg / 2) + ' kg', 'half of stall, a rule of thumb');
      res('Share of stall', r(frac * 100, 0) + ' %');
      res('Current per motor', r(amps, 1) + ' A', 'rough estimate');
      step('Lifting force at stall', 'Output torque divided by spool radius, divided by the rigging stages',
        r(outNm) + ' / ' + r(d / 2, 4) + ' / ' + rig + ' = ' + r(force, 1) + ' N');
      step('Weight to lift', 'Mass x gravity', r(mass) + ' x 9.81 = ' + r(weight, 1) + ' N');
      step('Lift speed', 'Spool circumference x turns per second x rigging stages x (1 - share of stall)',
        'pi x ' + r(d, 3) + ' x ' + r(outRpm, 1) + ' / 60 x ' + rig + ' x ' + r(Math.max(0, 1 - frac), 3) + ' = ' + r(speed) + ' m/s');
      loadWarnings(frac);
    } else {
      const d = pos(o.fly, 96) / 1000, transfer = Math.min(100, pos(o.transfer, 45)) / 100;
      const surface = Math.PI * d * outRpm / 60 * speedEff, exit = surface * transfer;
      Object.assign(v, { surface, exit, wheelRpm: outRpm * speedEff });
      res('Wheel speed (estimate)', r(outRpm * speedEff, 0) + ' RPM');
      res('Wheel surface speed', r(surface) + ' m/s', r(surface * 3.28084) + ' ft/s');
      res('Ball exit speed: ROUGH estimate', r(exit, 1) + ' m/s', 'could easily be 30% off');
      step('Surface speed', 'Wheel circumference x turns per second x loaded speed factor',
        'pi x ' + r(d, 3) + ' x ' + r(outRpm, 1) + ' / 60 x ' + r(speedEff) + ' = ' + r(surface) + ' m/s');
      step('Exit speed (rough)', 'Surface speed x transfer factor (a guess until you measure it)', r(surface) + ' x ' + r(transfer) + ' = ' + r(exit, 1) + ' m/s');
      warn('warn', 'Exit speed depends on ball, compression, hood and wheel material. Measure it with slow-motion video and adjust the transfer factor.');
    }
    return { motor: m, ratio, count, volts: D.volts, outRpm, outNm, results, steps, warnings, v };
  }

  const MODES = { drive: 'Drivetrain', arm: 'Arm', slide: 'Linear slide / spool', fly: 'Flywheel' };
  function summary(o, R) {
    const inputs = {
      drive: 'wheel ' + o.wheel + ' mm, robot ' + o.mass + ' kg, grip ' + o.mu + ', distance ' + o.dist + ' m, speed factor ' + o.speedEff + '%',
      arm: 'arm ' + o.armLen + ' cm, load ' + o.armLoad + ' kg, arm mass ' + o.armMass + ' kg',
      slide: 'spool ' + o.spool + ' mm, load ' + o.lift + ' kg, rigging stages ' + o.rig + ', travel ' + o.travel + ' cm',
      fly: 'wheel ' + o.fly + ' mm, speed factor ' + o.speedEff + '%, transfer factor ' + o.transfer + '%',
    }[o.mode];
    return [MODES[o.mode] + ' calculation', 'Motor: ' + R.count + ' x ' + R.motor.name, 'Ratio ' + r(R.ratio, 3) + ':1, ' + r(R.volts) + ' V, efficiency assumed ' + o.eff + '%', 'Inputs: ' + inputs, '',
      'Results (estimates, not measurements)', ...R.results.map(x => '- ' + x.label + ': ' + x.value + (x.note ? ' (' + x.note + ')' : '')), '',
      'Math', ...R.steps.map(s => '- ' + s.name + ': ' + s.words + '. ' + s.filled), '', 'Notes', ...R.warnings.map(w => '- ' + w.text), '',
      'Motor specs: ' + R.motor.src].join('\n');
  }
  const api = { MOTORS, DEFAULTS, MODES, compute, summary };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FTCMech = api;
})(typeof window !== 'undefined' ? window : this);
