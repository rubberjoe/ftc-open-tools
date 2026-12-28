/* Randomly generated, completely fake statistics in the same shape the Worker's /stats returns. */
window.demoStats = (days, seed) => {
  let s = (seed % 2147483646) + 1;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const between = (a, b) => Math.round(a + rnd() * (b - a));
  const series = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 864e5), weekend = d.getUTCDay() % 6 === 0;
    const visitors = Math.round(between(12, 55) * (weekend ? 0.7 : 1) * (rnd() < 0.05 ? 2.5 : 1));
    series.push({ d: d.toISOString().slice(0, 10), visitors, views: Math.round(visitors * (1.6 + rnd())) });
  }
  const sum = k => series.reduce((a, x) => a + x[k], 0), visitors = sum('visitors'), views = sum('views');
  const split = (names, total) => { const w = names.map((_, i) => (0.5 + rnd()) / (i + 1)), t = w.reduce((a, b) => a + b, 0); return names.map((k, i) => ({ k, n: Math.max(1, Math.round(total * w[i] / t)) })).sort((a, b) => b.n - a.n); };
  const seconds = between(45, 110);
  return {
    days,
    totals: { views, visitors, seconds },
    prev: { views: Math.round(views * (0.7 + rnd() * 0.5)), visitors: Math.round(visitors * (0.7 + rnd() * 0.5)), seconds: Math.round(seconds * (0.8 + rnd() * 0.4)) },
    series,
    pages: split(['/', '/robot', '/team', '/outreach', '/sponsor', '/notebook', '/contact'], views),
    refs: split(['Direct / typed', 'google.com', 'instagram.com', 'youtube.com', 'discord.com', 'school.example.org'], visitors),
    countries: split(['US', 'CA', 'IN', 'GB', 'MX', 'RO', 'AU'], visitors),
    devices: split(['Desktop', 'Phone', 'Tablet'], visitors),
    browsers: split(['Chrome', 'Safari', 'Edge', 'Firefox'], visitors),
    oses: split(['Windows', 'iOS', 'Android', 'macOS', 'ChromeOS'], visitors),
    events: [['out', 'github.com'], ['out', 'ftcscout.org'], ['file', 'sponsor-packet.pdf'], ['custom', 'contact form sent'], ['out', 'youtube.com']]
      .map(([type, label]) => ({ type, label, n: between(3, Math.max(4, Math.round(visitors / 12))) })).sort((a, b) => b.n - a.n),
  };
};
