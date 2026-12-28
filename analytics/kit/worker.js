/* Privacy-friendly analytics: a Cloudflare Worker with a D1 database.
   POST /c      collects one event from the tracker
   GET  /stats  returns totals only, for the dashboard (needs the admin token)

   Settings (see README): ALLOWED_ORIGINS, DASHBOARD_ORIGINS, RETENTION_DAYS, and the secret ADMIN_TOKEN.

   How visitors are counted without cookies: each day the Worker makes a random salt. A visitor's ID is a
   one-way hash of that salt + IP address + browser name. The IP address is never stored, and old salts are
   deleted, so the same person cannot be followed from one day to the next. */

const TYPES = new Set(['view', 'leave', 'out', 'file', 'custom']);
const MAX_PER_VISITOR_DAY = 500;
const MAX_PER_DAY = 50000;

const list = v => String(v || '').split(',').map(x => x.trim().replace(/\/+$/, '')).filter(Boolean);
const cut = (v, n) => (v == null ? '' : String(v).slice(0, n));
const today = (offsetDays = 0) => new Date(Date.now() - offsetDays * 864e5).toISOString().slice(0, 10);

async function sha(text) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}

function agent(s) {
  return {
    bot: !s || /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|embedly|monitor|curl|wget|python/i.test(s),
    device: /iPad|Tablet/i.test(s) ? 'Tablet' : /Mobi|Android|iPhone/i.test(s) ? 'Phone' : 'Desktop',
    browser: /Edg\//.test(s) ? 'Edge' : /OPR\//.test(s) ? 'Opera' : /SamsungBrowser/.test(s) ? 'Samsung' : /CriOS|Chrome\//.test(s) ? 'Chrome'
      : /FxiOS|Firefox\//.test(s) ? 'Firefox' : /Safari\//.test(s) ? 'Safari' : 'Other',
    os: /Windows/.test(s) ? 'Windows' : /iPhone|iPad|iOS/.test(s) ? 'iOS' : /Android/.test(s) ? 'Android' : /CrOS/.test(s) ? 'ChromeOS'
      : /Mac OS X|Macintosh/.test(s) ? 'macOS' : /Linux/.test(s) ? 'Linux' : 'Other',
  };
}

async function dailySalt(env, day) {
  const fresh = crypto.randomUUID() + crypto.randomUUID();
  await env.DB.prepare('INSERT OR IGNORE INTO salts (day, salt) VALUES (?, ?)').bind(day, fresh).run();
  const row = await env.DB.prepare('SELECT salt FROM salts WHERE day = ?').bind(day).first();
  return row.salt;
}

async function collect(req, env) {
  const done = () => new Response(null, { status: 204 });
  if (!list(env.ALLOWED_ORIGINS).includes(req.headers.get('Origin') || '')) return done();
  const raw = await req.text();
  if (raw.length > 2000) return done();
  let e; try { e = JSON.parse(raw); } catch { return done(); }
  if (!e || !TYPES.has(e.t)) return done();
  const ua = req.headers.get('User-Agent') || '', a = agent(ua);
  if (a.bot) return done();

  const day = today();
  const vid = (await sha((await dailySalt(env, day)) + '|' + (req.headers.get('CF-Connecting-IP') || '') + '|' + ua)).slice(0, 20);
  const used = await env.DB.prepare('SELECT COUNT(*) AS n FROM hits WHERE day = ? AND vid = ?').bind(day, vid).first();
  if (used.n >= MAX_PER_VISITOR_DAY) return done();
  const all = await env.DB.prepare('SELECT COUNT(*) AS n FROM hits WHERE day = ?').bind(day).first();
  if (all.n >= MAX_PER_DAY) return done();

  // query strings and fragments are dropped, so tokens or emails in a link are never saved
  const path = cut(e.p, 200).split(/[?#]/)[0].slice(0, 120) || '/';
  const seconds = e.t === 'leave' ? Math.min(3600, Math.max(0, Math.round(+e.n) || 0)) : null;
  await env.DB.prepare('INSERT INTO hits (ts, day, type, path, ref, vid, country, device, browser, os, label, seconds) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(Date.now(), day, e.t, path, e.t === 'view' ? cut(e.r, 80) : '', vid, (req.cf && req.cf.country) || '?', a.device, a.browser, a.os, cut(e.lb, 80), seconds)
    .run();
  return done();
}

const FAILS = new Map(); // wrong-token guard, per Worker instance
async function authorized(req, env) {
  const who = req.headers.get('CF-Connecting-IP') || 'x', now = Date.now();
  const f = FAILS.get(who);
  if (f && f.n >= 8 && now - f.t < 15 * 60e3) return 429;
  const given = req.headers.get('X-Admin-Token') || '', real = env.ADMIN_TOKEN || '';
  // compare hashes so the check takes the same time whatever was sent; short tokens are refused outright
  const ok = real.length >= 20 && (await sha(given)) === (await sha(real));
  if (ok) { FAILS.delete(who); return 200; }
  if (FAILS.size > 5000) FAILS.clear();
  FAILS.set(who, { n: f && now - f.t < 15 * 60e3 ? f.n + 1 : 1, t: now });
  return 401;
}

async function stats(env, url) {
  const days = Math.min(365, Math.max(1, Math.round(+url.searchParams.get('days')) || 30));
  const from = today(days - 1), prevFrom = today(days * 2 - 1);
  const q = async (sql, ...args) => (await env.DB.prepare(sql).bind(...args).all()).results;
  const totals = async (a, b) => {
    const [v] = await q("SELECT COUNT(*) AS views, COUNT(DISTINCT vid) AS visitors FROM hits WHERE type = 'view' AND day >= ? AND day < ?", a, b);
    const [s] = await q("SELECT AVG(seconds) AS seconds FROM hits WHERE type = 'leave' AND day >= ? AND day < ?", a, b);
    return { views: v.views, visitors: v.visitors, seconds: Math.round(s.seconds || 0) };
  };
  // the column names below are fixed here, never taken from the request
  const group = (col, count) => q(`SELECT ${col} AS k, ${count} AS n FROM hits WHERE type = 'view' AND day >= ? GROUP BY ${col} ORDER BY n DESC LIMIT 15`, from);
  const people = 'COUNT(DISTINCT vid)';
  return {
    days,
    totals: await totals(from, '9999'),
    prev: await totals(prevFrom, from),
    series: await q("SELECT day AS d, COUNT(*) AS views, COUNT(DISTINCT vid) AS visitors FROM hits WHERE type = 'view' AND day >= ? GROUP BY day ORDER BY day", from),
    pages: await group('path', 'COUNT(*)'),
    refs: (await group('ref', people)).map(r => ({ k: r.k || 'Direct / typed', n: r.n })),
    countries: await group('country', people),
    devices: await group('device', people),
    browsers: await group('browser', people),
    oses: await group('os', people),
    events: await q("SELECT type, label, COUNT(*) AS n FROM hits WHERE type IN ('out', 'file', 'custom') AND day >= ? GROUP BY type, label ORDER BY n DESC LIMIT 30", from),
  };
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), origin = req.headers.get('Origin') || '';
    const headers = { 'Cache-Control': 'no-store', Vary: 'Origin' };
    if (list(env.DASHBOARD_ORIGINS).includes(origin)) {
      headers['Access-Control-Allow-Origin'] = origin;
      headers['Access-Control-Allow-Methods'] = 'GET, OPTIONS';
      headers['Access-Control-Allow-Headers'] = 'X-Admin-Token';
    }
    const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...headers, 'Content-Type': 'application/json' } });
    try {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
      if (url.pathname === '/c' && req.method === 'POST') return await collect(req, env);
      if (url.pathname === '/stats' && req.method === 'GET') {
        const code = await authorized(req, env);
        return code === 200 ? json(await stats(env, url)) : json({ error: code === 429 ? 'too many tries' : 'unauthorized' }, code);
      }
      return new Response('Not found', { status: 404 });
    } catch (e) {
      console.error('server error', e && e.message);
      return json({ error: 'server' }, 500);
    }
  },
  // daily cleanup: forget old salts (so old IDs cannot be recreated) and delete events past the retention period
  async scheduled(event, env) {
    const keep = Math.max(1, Math.round(+env.RETENTION_DAYS) || 400);
    await env.DB.prepare('DELETE FROM salts WHERE day < ?').bind(today()).run();
    await env.DB.prepare('DELETE FROM hits WHERE day < ?').bind(today(keep)).run();
  },
};
