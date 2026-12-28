/* PID Playground. Simple teaching physics with made-up but plausible constants; not a model of any real robot. */
(function () {
'use strict';
const $ = s => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DT = 0.001, DUR = 6, HIT = 3;

/* gains: [key, label, max, step] */
const SYS = {
  fly: {
    title: 'Flywheel', unit: 'rpm', start: 0, sp: { min: 1000, max: 5500, step: 100, value: 4000 }, hit: 'a ball is shot', noiseMax: 150,
    gains: [['kV', 'kV (kF)', 0.0003, 0.000005], ['kS', 'kS', 0.2, 0.005], ['kP', 'kP', 0.01, 0.0001], ['kI', 'kI', 0.02, 0.0002], ['kD', 'kD', 0.001, 0.00001]],
    def: { kV: 0.000155, kS: 0.03, kP: 0.0018, kI: 0, kD: 0 },
    presets: { 'Well tuned': {}, 'Feedforward only': { kP: 0 }, 'Oscillation': { kP: 0.01, loop: 150 }, 'Integral windup': { kV: 0, kS: 0, kP: 0.0005, kI: 0.004, limit: false }, 'Sluggish': { kV: 0.00012, kP: 0.0001 } }
  },
  arm: {
    title: 'Arm with gravity', unit: '°', start: -60, sp: { min: -45, max: 90, step: 5, value: 30 }, hit: 'the arm gets bumped', noiseMax: 3,
    gains: [['kG', 'kG', 0.6, 0.01], ['kS', 'kS', 0.2, 0.005], ['kP', 'kP', 0.1, 0.001], ['kI', 'kI', 0.1, 0.001], ['kD', 'kD', 0.01, 0.0001]],
    def: { kG: 0.33, kS: 0.02, kP: 0.025, kI: 0, kD: 0.004 },
    presets: { 'Well tuned': {}, 'No gravity feedforward': { kG: 0, kS: 0 }, 'Oscillation': { kP: 0.09, kD: 0.0004, loop: 100 }, 'Integral windup': { kG: 0, kP: 0.012, kI: 0.08, limit: false }, 'Sluggish': { kP: 0.006, kI: 0, kD: 0.003 } }
  },
  turn: {
    title: 'Drivetrain turn', unit: '°', start: 0, sp: { min: 15, max: 180, step: 5, value: 90 }, hit: 'another robot shoves you', noiseMax: 3,
    gains: [['kS', 'kS', 0.2, 0.005], ['kP', 'kP', 0.05, 0.0005], ['kI', 'kI', 0.05, 0.0005], ['kD', 'kD', 0.01, 0.0001]],
    def: { kS: 0.07, kP: 0.015, kI: 0, kD: 0.0017 },
    presets: { 'Well tuned': {}, 'Oscillation': { kP: 0.045, kD: 0, loop: 80 }, 'Stops short (friction)': { kS: 0, kP: 0.005, kD: 0 }, 'Integral windup': { kI: 0.04, kD: 0.001, limit: false }, 'Sluggish': { kP: 0.003, kD: 0.002 } }
  }
};

function rng(seed) { return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }
function simulate(sys, p) {
  const rand = rng(42), gauss = () => Math.sqrt(-2 * Math.log(rand())) * Math.cos(6.283185 * rand());
  const g = p.g, loop = p.loop / 1000;
  let x = SYS[sys].start, w = 0, u = 0, integ = 0, prev = null, next = 0, V = p.volts, hit = false;
  const out = [];
  for (let i = 0; i <= DUR / DT; i++) {
    const t = i * DT;
    if (t >= next - 1e-9) {
      const meas = (sys === 'fly' ? w * 30 / Math.PI : x) + p.noise * gauss();
      const err = p.sp - meas;
      const dm = prev == null ? 0 : (meas - prev) / loop; prev = meas;
      integ += err * loop;
      if (p.limit && g.kI > 0) integ = clamp(integ, -0.25 / g.kI, 0.25 / g.kI);
      let ff = 0;
      if (sys === 'fly') ff = (g.kS || 0) * Math.sign(p.sp) + (g.kV || 0) * p.sp;
      else {
        ff = Math.abs(err) > 0.5 ? (g.kS || 0) * Math.sign(err) : 0;
        if (sys === 'arm') ff += (g.kG || 0) * Math.cos(meas * Math.PI / 180);
      }
      u = clamp(ff + g.kP * err + g.kI * integ - g.kD * dm, -1, 1);
      next += loop;
    }
    if (!hit && t >= HIT && p.disturb) {
      hit = true;
      if (sys === 'fly') w *= 0.75; else if (sys === 'arm') w -= 4; else w -= 3.5;
    }
    if (sys === 'fly') {
      const free = 628, R = 1.3, kt = 12 / free;            // 6000 rpm motor, about 9 A stall
      const amps = (u * V - kt * w) / R;
      V = p.volts - 0.15 * Math.abs(amps * u);              // battery sag under load
      const tau = kt * amps, fric = 0.004 * Math.sign(w) + 0.000006 * w;
      w += (tau - fric) / 0.00025 * DT;
      if (w < 0 && u >= 0) w = 0;
      x += w * DT;
    } else if (sys === 'arm') {
      const stall = 6, free = 5.5, J = 0.09, th = x * Math.PI / 180;
      V = p.volts - 0.6 * Math.abs(u);
      const tau = stall * (u * V / 12 - w / free), grav = -1.96 * Math.cos(th);
      let net = tau + grav;
      const stick = 0.12;
      if (Math.abs(w) < 0.02 && Math.abs(net) < stick) w = 0;
      else w += (net - stick * Math.sign(w || net)) / J * DT;
      x += w * DT * 180 / Math.PI;
      if (x < -90) { x = -90; if (w < 0) w = 0; }
      if (x > 120) { x = 120; if (w > 0) w = 0; }
    } else {
      const free = 6.3, tc = 0.15;                          // rad/s at 12 V, time constant
      V = p.volts - 0.8 * Math.abs(u);
      const drive = u * V / 12, fr = 0.07;
      if (Math.abs(w) < 0.03 && Math.abs(drive) < fr) w = 0;
      else w += (free * (drive - fr * Math.sign(w || drive)) - w) / tc * DT;
      x += w * DT * 180 / Math.PI;
    }
    if (i % 10 === 0) out.push({ t, y: sys === 'fly' ? w * 30 / Math.PI : x, u, v: V });
  }
  return out;
}

function metrics(sys, p, tr) {
  const step = p.sp - SYS[sys].start, dir = Math.sign(step) || 1;
  const band = Math.max(Math.abs(step) * 0.02, p.noise * 0.5);
  const hitAt = p.disturb ? HIT : DUR + 1;
  const before = tr.filter(s => s.t < hitAt), after = tr.filter(s => s.t >= hitAt);
  const settle = (list, from) => { let last = -1; list.forEach((s, i) => { if (Math.abs(s.y - p.sp) > band) last = i; }); return last === list.length - 1 ? null : last < 0 ? 0 : list[last + 1].t - from; };
  const peak = Math.max(...before.map(s => (s.y - p.sp) * dir));
  const tail = before.filter(s => s.t >= before[before.length - 1].t - 0.5);
  const rise = before.find(s => (s.y - SYS[sys].start) * dir >= 0.9 * Math.abs(step));
  let cross = 0, side = 0;
  before.forEach(s => { const e = s.y - p.sp, n = e > band ? 1 : e < -band ? -1 : 0; if (n && side && n !== side) cross++; if (n) side = n; });
  return {
    band, cross,
    overshoot: Math.max(0, peak) / Math.abs(step) * 100,
    rise: rise ? rise.t : null,
    settle: settle(before, 0),
    sse: tail.reduce((a, s) => a + (p.sp - s.y), 0) / tail.length,
    recovery: after.length ? settle(after, HIT) : undefined,
    dip: after.length ? Math.max(...after.filter(s => s.t < HIT + 0.6).map(s => Math.abs(s.y - p.sp))) : undefined,
    saturated: before.filter(s => Math.abs(s.u) >= 0.999).length / before.length,
    swing: tail.length > 1 ? tail.slice(1).reduce((a, s, i) => a + Math.abs(s.u - tail[i].u), 0) / (tail.length - 1) : 0
  };
}

function hint(sys, p, m) {
  const g = p.g;
  if (sys === 'fly' && m.saturated > 0.9 && m.rise == null) return 'The motor is at full power and still cannot reach the target. Lower the setpoint or use a fresher battery; no gain can fix this.';
  if (m.cross >= 4) return 'It is oscillating: it keeps swinging past the target. Lower kP first' + (sys === 'fly' ? ' (or shorten the loop time).' : ', then add a little kD. Slow loop times make this worse.');
  if (m.overshoot > 8 && g.kI > 0 && !p.limit) return 'Big overshoot with kI on looks like integral windup: error piles up while the motor is already busy. Turn on "Limit integral", or lower kI.';
  if (sys === 'arm' && g.kG < 0.1) return 'Gravity is doing the damage. Set kG first: with kP, kI and kD at 0, raise kG until the arm can hold still when held level.';
  if (sys === 'fly' && g.kV < 0.00008) return 'Set feedforward first: with kP, kI and kD at 0, raise kV until the speed gets close to the target. Feedback then only has to fix the leftover.';
  if (m.overshoot > 8) return 'It overshoots. Lower kP a little' + (sys === 'fly' ? ', or lower kV if it runs fast even with kP at 0.' : ', or raise kD to brake as it arrives.');
  if (Math.abs(m.sse) > m.band) {
    if (sys !== 'fly' && g.kS < 0.02) return 'It stops short of the target because friction eats the small outputs. Add some kS, or raise kP.';
    if (sys === 'fly') return 'It settles ' + (m.sse > 0 ? 'below' : 'above') + ' the target. ' + (m.sse > 0 ? 'Raise' : 'Lower') + ' kV, then raise kP. Use a tiny kI only if a gap remains.';
    return 'A steady gap remains. Raise kP; if it starts to shake, back off and add a small kI (with the integral limit on).';
  }
  if (m.settle == null || m.settle > (sys === 'fly' ? 1.5 : 1.8)) return 'It gets there, but slowly. Raise kP in small steps until you see a little overshoot' + (g.kD ? ', or lower kD.' : '.');
  if (m.swing > 0.15) return 'The output is jittery: the sensor noise is being amplified. Lower kD (or kP).';
  if (p.disturb && (m.recovery == null || m.recovery > 1)) return 'The step looks good, but recovery after the disturbance is slow. Try a little more kP.';
  return 'This is a good response. Now try a lower battery voltage, more noise or a slower loop and see whether it still holds up.';
}

const f = (v, d) => String(+v.toFixed(d));
function java(sys, p) {
  const g = p.g, n = v => String(+(v || 0).toFixed(6));
  const meas = {
    fly: ['// Measure in RPM. TICKS_PER_REV comes from your motor\'s spec sheet.', 'double rpm = flywheel.getVelocity() * 60.0 / TICKS_PER_REV; // DcMotorEx', 'double power = pid.update(TARGET, rpm, pid.kS * Math.signum(TARGET) + pid.kV * TARGET);', 'flywheel.setPower(power);'],
    arm: ['// Measure in degrees, with 0 = arm level (horizontal).', 'double deg = arm.getCurrentPosition() / TICKS_PER_DEGREE + START_ANGLE;', 'double error = TARGET - deg;', 'double ff = pid.kG * Math.cos(Math.toRadians(deg)) + (Math.abs(error) > 0.5 ? pid.kS * Math.signum(error) : 0);', 'arm.setPower(pid.update(TARGET, deg, ff));'],
    turn: ['// Heading in degrees from the IMU. Keep the error between -180 and 180.', 'double heading = imu.getRobotYawPitchRollAngles().getYaw(AngleUnit.DEGREES);', 'double error = AngleUnit.normalizeDegrees(TARGET - heading);', 'double ff = Math.abs(error) > 0.5 ? pid.kS * Math.signum(error) : 0;', 'double turn = pid.update(heading + error, heading, ff); // positive = counter-clockwise', 'leftDrive.setPower(-turn);', 'rightDrive.setPower(turn);']
  }[sys];
  const ff = sys === 'fly' ? ['kV', 'kS'] : sys === 'arm' ? ['kG', 'kS'] : ['kS'];
  return ['import com.qualcomm.robotcore.util.ElapsedTime;', 'import com.qualcomm.robotcore.util.Range;', '',
    '/** PIDF loop for: ' + SYS[sys].title + ' (values from FTC Open Tools PID Playground).', ' *  Simulator values are only a starting point. Tune again on your robot. */',
    'public class Pidf {',
    '    public double kP = ' + n(g.kP) + ', kI = ' + n(g.kI) + ', kD = ' + n(g.kD) + ';',
    '    public double ' + ff.map(k => k + ' = ' + n(g[k])).join(', ') + ';',
    '    public double maxIntegralPower = ' + (p.limit ? '0.25' : 'Double.POSITIVE_INFINITY') + ';',
    '    private final ElapsedTime timer = new ElapsedTime();',
    '    private double integral, lastMeasured;', '    private boolean first = true;', '',
    '    public double update(double target, double measured, double feedforward) {',
    '        double dt = timer.seconds();', '        timer.reset();',
    '        double error = target - measured;',
    '        double derivative = 0;',
    '        if (!first && dt > 0) {',
    '            integral += error * dt;',
    '            derivative = (measured - lastMeasured) / dt; // on the measurement: no kick on a new target',
    '        }',
    '        if (kI > 0) integral = Range.clip(integral, -maxIntegralPower / kI, maxIntegralPower / kI);',
    '        first = false;', '        lastMeasured = measured;',
    '        return Range.clip(feedforward + kP * error + kI * integral - kD * derivative, -1, 1);',
    '    }', '',
    '    public void reset() {', '        integral = 0;', '        first = true;', '    }', '}', '',
    '/* In your OpMode loop (TARGET = ' + p.sp + ' ' + (sys === 'fly' ? 'rpm' : 'degrees') + '; create "Pidf pid = new Pidf();" once, before the loop):', '',
    ...meas, '*/', ''].join('\n');
}

/* ---------- UI ---------- */
let sys = 'fly', p, trace, m, playStart = null, raf = 0, last = null;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const defaults = s => ({ g: Object.assign({}, SYS[s].def), sp: SYS[s].sp.value, volts: 13, noise: s === 'fly' ? 20 : 0.2, loop: 20, limit: true, disturb: true });
const params = {};

function slider(id, label, min, max, step, value) {
  return '<div class="sl"><label for="s_' + id + '">' + label + ' <output id="o_' + id + '">' + f(value, 6) + '</output></label><input type="range" id="s_' + id + '" data-k="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + value + '"></div>';
}
function buildControls() {
  const S = SYS[sys];
  $('#gains').innerHTML = S.gains.map(([k, l, max, step]) => slider(k, l, 0, max, step, p.g[k])).join('');
  $('#world').innerHTML = slider('sp', 'Setpoint (' + S.unit + ')', S.sp.min, S.sp.max, S.sp.step, p.sp) + slider('volts', 'Battery (V)', 10, 14, 0.1, p.volts) +
    slider('noise', 'Sensor noise (' + S.unit + ')', 0, S.noiseMax, S.noiseMax / 100, p.noise) + slider('loop', 'Loop time (ms)', 5, 150, 5, p.loop);
  $('#limit').checked = p.limit; $('#disturb').checked = p.disturb; $('#hitname').textContent = S.hit;
  $('#presets').innerHTML = Object.keys(S.presets).map(k => '<button class="chip" data-preset="' + k + '">' + k + '</button>').join('');
  document.querySelectorAll('[data-term]').forEach(el => el.hidden = !el.dataset.term.split(' ').includes(sys));
}

function canvas(id) {
  const c = $(id), r = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
  if (c.width !== Math.round(w * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); }
  const x = c.getContext('2d'); x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, w, h); x.font = '11px Inter,system-ui,sans-serif';
  return [x, w, h];
}
function plot(id, key, lo, hi, upto, target) {
  const [x, W, H] = canvas(id), L = 46, R = 8, T = 8, B = 18;
  const px = t => L + (W - L - R) * t / DUR, py = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  x.strokeStyle = '#e3e3e0'; x.fillStyle = '#555'; x.lineWidth = 1; x.textAlign = 'right';
  for (let i = 0; i <= 4; i++) { const v = lo + (hi - lo) * i / 4; x.beginPath(); x.moveTo(L, py(v)); x.lineTo(W - R, py(v)); x.stroke(); x.fillText(hi - lo < 4 ? v.toFixed(1) : Math.round(v), L - 5, py(v) + 4); }
  x.textAlign = 'center'; for (let t = 0; t <= DUR; t++) x.fillText(t + 's', Math.min(px(t), W - 10), H - 4);
  if (p.disturb) { x.setLineDash([2, 3]); x.strokeStyle = '#999'; x.beginPath(); x.moveTo(px(HIT), T); x.lineTo(px(HIT), H - B); x.stroke(); x.setLineDash([]); }
  if (target != null) {
    x.fillStyle = 'rgba(17,17,17,.06)'; x.fillRect(L, py(target + m.band), W - L - R, Math.max(1, py(target - m.band) - py(target + m.band)));
    x.setLineDash([6, 4]); x.strokeStyle = '#111'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(L, py(target)); x.lineTo(W - R, py(target)); x.stroke(); x.setLineDash([]);
  }
  x.strokeStyle = '#a87b00'; x.lineWidth = 2; x.beginPath();
  trace.forEach((s, i) => { if (s.t > upto) return; const X = px(s.t), Y = py(clamp(s[key], lo, hi)); i ? x.lineTo(X, Y) : x.moveTo(X, Y); });
  x.stroke();
}
function mech(s, t) {
  const [x, W, H] = canvas('#mech'), cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.36;
  x.lineCap = 'round';
  const hitNow = p.disturb && t >= HIT && t < HIT + 0.4;
  if (sys === 'fly') {
    let ang = 0; for (const q of trace) { if (q.t > t) break; ang += q.y * 0.01 * 0.02; } // slowed down so the spin is visible
    x.strokeStyle = '#111'; x.lineWidth = 8; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.stroke();
    x.lineWidth = 4; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + R * Math.cos(ang + i * 2.094), cy + R * Math.sin(ang + i * 2.094)); x.stroke(); }
    if (hitNow) { x.fillStyle = '#F2B705'; x.beginPath(); x.arc(cx + R + 10 + (t - HIT) * 220, cy - R, 11, 0, 7); x.fill(); }
  } else if (sys === 'arm') {
    const len = Math.min(W * 0.42, H * 0.46), seg = (deg, color, w, dash) => { const a = -deg * Math.PI / 180; x.setLineDash(dash || []); x.strokeStyle = color; x.lineWidth = w; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + len * Math.cos(a), cy + len * Math.sin(a)); x.stroke(); x.setLineDash([]); return [cx + len * Math.cos(a), cy + len * Math.sin(a)]; };
    seg(p.sp, '#999', 2, [5, 5]); const e = seg(s.y, '#111', 10); x.fillStyle = '#F2B705'; x.beginPath(); x.arc(e[0], e[1], hitNow ? 15 : 11, 0, 7); x.fill(); x.fillStyle = '#111'; x.beginPath(); x.arc(cx, cy, 9, 0, 7); x.fill();
  } else {
    const a = -s.y * Math.PI / 180, k = R * 0.75, ta = -p.sp * Math.PI / 180;
    x.setLineDash([5, 5]); x.strokeStyle = '#999'; x.lineWidth = 2; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + R * 1.4 * Math.cos(ta - Math.PI / 2), cy + R * 1.4 * Math.sin(ta - Math.PI / 2)); x.stroke(); x.setLineDash([]);
    x.save(); x.translate(cx, cy); x.rotate(a); x.fillStyle = '#111'; x.fillRect(-k, -k, k * 2, k * 2); x.fillStyle = hitNow ? '#b3261e' : '#F2B705'; x.beginPath(); x.moveTo(0, -k + 6); x.lineTo(k * 0.5, -k * 0.2); x.lineTo(-k * 0.5, -k * 0.2); x.fill(); x.restore();
  }
}
function draw(t) {
  const S = SYS[sys];
  let lo, hi;
  if (sys === 'fly') { lo = 0; hi = Math.ceil(Math.max(p.sp * 1.3, ...trace.map(s => s.y)) / 500) * 500; }
  else { lo = Math.floor(Math.min(S.start, ...trace.map(s => s.y)) / 30) * 30; hi = Math.ceil(Math.max(p.sp * 1.1, ...trace.map(s => s.y)) / 30) * 30; }
  plot('#plotY', 'y', lo, hi, t, p.sp);
  plot('#plotU', 'u', -1, 1, t, null);
  const s = trace[Math.min(trace.length - 1, Math.round(t / 0.01))];
  mech(s, t);
  $('#now').textContent = 't = ' + t.toFixed(1) + ' s · ' + Math.round(s.y) + ' ' + S.unit + ' · power ' + s.u.toFixed(2) + ' · battery ' + s.v.toFixed(1) + ' V';
}
function frame(now) {
  if (playStart == null) playStart = now;
  const t = Math.min(DUR, (now - playStart) / 1000);
  draw(t);
  raf = t < DUR ? requestAnimationFrame(frame) : 0;
}
function play() { cancelAnimationFrame(raf); playStart = null; if (reduced.matches) draw(DUR); else raf = requestAnimationFrame(frame); }
function tile(label, value, note, bad) { return '<div class="tile' + (bad ? ' bad' : '') + '"><span>' + label + '</span><b>' + value + '</b><small>' + (bad ? '&#9888; ' : '') + note + '</small></div>'; }
function compute() {
  trace = simulate(sys, p); m = metrics(sys, p, trace); last = m;
  const u = SYS[sys].unit, sec = v => v == null ? 'never' : v.toFixed(2) + ' s';
  $('#metrics').innerHTML = tile('Overshoot', m.overshoot.toFixed(1) + '%', m.overshoot > 8 ? 'high' : 'past the target', m.overshoot > 8) +
    tile('Settling time', sec(m.settle), 'to stay within ±' + f(m.band, 1) + ' ' + u, m.settle == null) +
    tile('Steady-state error', f(m.sse, 1) + ' ' + u, 'before the disturbance', Math.abs(m.sse) > m.band) +
    tile('Recovery', p.disturb ? sec(m.recovery) : 'off', p.disturb ? 'worst miss ' + Math.round(m.dip) + ' ' + u : 'no disturbance', p.disturb && m.recovery == null);
  $('#hint').textContent = hint(sys, p, m);
  $('#java').textContent = java(sys, p);
}
function choose(s) {
  sys = s; p = params[s] || (params[s] = defaults(s));
  document.querySelectorAll('[data-sys]').forEach(b => b.setAttribute('aria-pressed', b.dataset.sys === s));
  buildControls(); compute(); play();
}
document.addEventListener('input', e => {
  const t = e.target, k = t.dataset.k;
  if (k) { if (t.id.slice(2) in p.g) p.g[k] = +t.value; else p[k] = +t.value; $('#o_' + k).textContent = f(+t.value, 6); }
  else if (t.id === 'limit') p.limit = t.checked;
  else if (t.id === 'disturb') p.disturb = t.checked;
  else return;
  cancelAnimationFrame(raf); raf = 0; compute(); draw(DUR);
});
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.sys) choose(b.dataset.sys);
  else if (b.dataset.preset) {
    const o = SYS[sys].presets[b.dataset.preset]; p = params[sys] = defaults(sys);
    Object.entries(o).forEach(([k, v]) => { if (k in p.g) p.g[k] = v; else p[k] = v; });
    buildControls(); compute(); play();
    $('#presets [data-preset="' + b.dataset.preset + '"]').focus();
  }
  else if (b.id === 'replay') play();
  else if (b.id === 'copy') navigator.clipboard.writeText($('#java').textContent).then(() => b.textContent = 'Copied', () => b.textContent = 'Select and copy').finally(() => setTimeout(() => b.textContent = 'Copy', 1500));
  else if (b.id === 'save') { try { localStorage.setItem('ftcot-pid-v1', JSON.stringify(params)); $('#saved').textContent = 'Saved in this browser.'; } catch (err) { $('#saved').textContent = 'Could not save.'; } }
  else if (b.id === 'export') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(params, null, 2)], { type: 'application/json' })); a.download = 'pid-playground.json'; document.body.appendChild(a); a.click(); a.remove(); }
});
function adopt(obj) { Object.keys(SYS).forEach(s => { const o = obj && obj[s]; if (!o || !o.g) return; const d = defaults(s); Object.keys(d.g).forEach(k => { if (isFinite(o.g[k])) d.g[k] = +o.g[k]; }); ['sp', 'volts', 'noise', 'loop'].forEach(k => { if (isFinite(o[k])) d[k] = +o[k]; }); d.loop = clamp(d.loop, 5, 150); d.limit = !!o.limit; d.disturb = !!o.disturb; params[s] = d; }); }
$('#file').addEventListener('change', e => { const file = e.target.files[0]; e.target.value = ''; if (file) file.text().then(t => { try { adopt(JSON.parse(t)); choose(sys); $('#saved').textContent = 'Imported.'; } catch (err) { $('#saved').textContent = 'That file is not a PID Playground export.'; } }); });
let rs; addEventListener('resize', () => { clearTimeout(rs); rs = setTimeout(() => { if (!raf) draw(DUR); }, 100); });
try { adopt(JSON.parse(localStorage.getItem('ftcot-pid-v1'))); } catch (e) { /* nothing saved */ }
choose('fly');
window.PidSim = { simulate, metrics, hint, java, defaults, SYS, get: () => ({ sys, p, m: last }) };
})();
