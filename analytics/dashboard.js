(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = n => Math.round(n || 0).toLocaleString('en-US');
  const time = s => s >= 60 ? Math.floor(s / 60) + 'm ' + Math.round(s % 60) + 's' : Math.round(s || 0) + 's';
  const countryName = (() => { try { const d = new Intl.DisplayNames(['en'], { type: 'region' }); return c => (/^[A-Z]{2}$/.test(c) ? d.of(c) : c); } catch (e) { return c => c; } })();
  let seed = 1 + Math.floor(Math.random() * 1e6), live = null, request = 0;
  const conf = (window.ANALYTICS_CONFIG || {}).WORKER_URL || '';
  if (/^https:\/\//.test(conf)) $('wurl').value = conf;

  function tile(label, value, now, before) {
    const change = before ? Math.round((now - before) / before * 100) : null;
    return `<div class="card tile">${label}<b>${value}</b><small>${change == null ? 'No earlier data' : (change > 0 ? '▲ ' : change < 0 ? '▼ ' : '') + Math.abs(change) + '% vs previous period'}</small></div>`;
  }
  function bars(title, rows, label) {
    const max = Math.max(1, ...rows.map(r => +r.n));
    return `<section class="card"><h3>${title}</h3>${rows.length ? rows.slice(0, 8).map(r => { const name = label ? label(r.k) : r.k;
      return `<div class="hbar"><div><span title="${esc(name)}">${esc(name)}</span><span>${num(r.n)}</span></div><i style="width:${Math.max(1, 100 * r.n / max)}%" aria-hidden="true"></i></div>`; }).join('') : '<p class="note">Nothing yet.</p>'}</section>`;
  }
  function lineChart(el, series) {
    const W = Math.max(280, el.clientWidth), H = 240, L = 40, R = 8, T = 10, B = 26;
    const top = Math.max(4, ...series.map(x => +x.views)), step = Math.pow(10, Math.floor(Math.log10(top / 4)));
    const tick = [1, 2, 5, 10].map(m => m * step).find(t => top / t <= 4.5), max = Math.ceil(top / tick) * tick;
    const x = i => L + (series.length < 2 ? (W - L - R) / 2 : i * (W - L - R) / (series.length - 1)), y = v => T + (H - T - B) * (1 - v / max);
    const path = k => series.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p[k]).toFixed(1)).join('');
    let grid = '';
    for (let v = 0; v <= max; v += tick) grid += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#e3e3e0"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${num(v)}</text>`;
    const short = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    const at = [...new Set([0, Math.floor((series.length - 1) / 2), series.length - 1])];
    const dates = at.map(i => `<text x="${x(i)}" y="${H - 6}" text-anchor="${series.length < 2 ? 'middle' : i === 0 ? 'start' : i === series.length - 1 ? 'end' : 'middle'}">${short(series[i].d)}</text>`).join('');
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Page views and visitors per day. The table below has the values." font-size="12" fill="#555">${grid}${dates}
      <path d="${path('views')}" fill="none" stroke="#222" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      <path d="${path('visitors')}" fill="none" stroke="#a87b00" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
      <line class="cur" y1="${T}" y2="${H - B}" stroke="#888" visibility="hidden"/></svg><div class="tip" hidden></div>`;
    const svg = el.querySelector('svg'), tip = el.querySelector('.tip'), cur = el.querySelector('.cur');
    let idx = series.length - 1;
    const show = i => { idx = Math.max(0, Math.min(series.length - 1, i)); const p = series[idx], px = x(idx) * svg.clientWidth / W;
      cur.setAttribute('x1', x(idx)); cur.setAttribute('x2', x(idx)); cur.setAttribute('visibility', 'visible');
      tip.hidden = false; tip.textContent = `${short(p.d)}: ${num(p.visitors)} visitors, ${num(p.views)} views`;
      tip.style.left = Math.max(0, Math.min(el.clientWidth - tip.offsetWidth, px - tip.offsetWidth / 2)) + 'px'; };
    const hide = () => { tip.hidden = true; cur.setAttribute('visibility', 'hidden'); };
    svg.onpointermove = svg.onpointerdown = e => { const r = svg.getBoundingClientRect(); show(Math.round(((e.clientX - r.left) * W / r.width - L) / ((W - L - R) / Math.max(1, series.length - 1)))); };
    svg.onpointerleave = hide;
    el.tabIndex = 0; el.setAttribute('aria-label', 'Daily chart. Use left and right arrow keys to read each day.');
    el.onkeydown = e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); show(idx + (e.key === 'ArrowLeft' ? -1 : 1)); } };
    el.onblur = hide;
  }
  function draw(d) {
    const t = d.totals, p = d.prev;
    $('dash').innerHTML = `<div class="grid g4">
        ${tile('Visitors', num(t.visitors), t.visitors, p.visitors)}
        ${tile('Page views', num(t.views), t.views, p.views)}
        ${tile('Pages per visitor', t.visitors ? (t.views / t.visitors).toFixed(1) : '0', t.views / (t.visitors || 1), p.visitors ? p.views / p.visitors : 0)}
        ${tile('Avg. time on a page', time(t.seconds), t.seconds, p.seconds)}</div>
      <section class="card" style="margin-top:16px"><h2>Visitors per day</h2>
        <div class="legend"><span><i style="background:#a87b00"></i>Visitors</span><span><i style="background:#222"></i>Page views</span></div>
        ${d.series.length ? '<div class="chart" id="line"></div>' : '<p class="note">No visits in this period yet.</p>'}
        <details><summary class="note">Show as table</summary><div class="scroll" style="max-height:300px;overflow:auto"><table><thead><tr><th scope="col">Day</th><th scope="col">Visitors</th><th scope="col">Views</th></tr></thead><tbody>${d.series.map(x => `<tr><td>${esc(x.d)}</td><td>${num(x.visitors)}</td><td>${num(x.views)}</td></tr>`).join('')}</tbody></table></div></details></section>
      <div class="grid g2" style="margin-top:16px">${bars('Top pages (views)', d.pages)}${bars('Where visitors came from', d.refs)}${bars('Countries', d.countries, countryName)}${bars('Devices', d.devices)}${bars('Browsers', d.browsers)}${bars('Operating systems', d.oses)}</div>
      <section class="card" style="margin-top:16px"><h3>Events</h3><div class="scroll"><table><thead><tr><th scope="col">What happened</th><th scope="col">Count</th></tr></thead><tbody>${d.events.length ? d.events.map(e => `<tr><td>${esc({ out: 'Link to ', file: 'Download: ', custom: '' }[e.type] != null ? { out: 'Link to ', file: 'Download: ', custom: '' }[e.type] + e.label : e.type + ' ' + e.label)}</td><td>${num(e.n)}</td></tr>`).join('') : '<tr><td>Nothing yet.</td><td></td></tr>'}</tbody></table></div></section>`;
    if (d.series.length) lineChart($('line'), d.series);
  }
  let current = null;
  async function load() {
    const days = +$('range').value, my = ++request;
    if (!live) {
      $('banner').className = 'status'; $('banner').innerHTML = '<b>Demo data.</b> Every number on this page is randomly generated. No real visitors.';
      $('regen').hidden = false; $('disconnect').hidden = true;
      current = window.demoStats(days, seed + days); draw(current); return;
    }
    $('regen').hidden = true; $('disconnect').hidden = false;
    $('banner').className = 'status busy'; $('banner').textContent = 'Loading your data…';
    try {
      const res = await fetch(live.url + '/stats?days=' + days, { headers: { 'X-Admin-Token': live.token } });
      if (!res.ok) throw new Error(res.status === 401 ? 'That admin token was not accepted.' : res.status === 429 ? 'Too many wrong tries. Wait a few minutes.' : 'The Worker returned an error (' + res.status + ').');
      const d = await res.json(); if (my !== request) return;
      current = d; $('banner').className = 'status'; $('banner').innerHTML = '<b>Live data</b> from your Worker.'; draw(d);
    } catch (e) {
      if (my !== request) return;
      current = null; $('dash').innerHTML = ''; $('banner').className = 'status error';
      $('banner').textContent = e instanceof TypeError ? 'Could not reach that address. Check the Worker URL and its allowed origins.' : e.message;
    }
  }
  $('range').onchange = load;
  $('regen').onclick = () => { seed += 97; load(); };
  $('connect').onsubmit = e => {
    e.preventDefault();
    const url = $('wurl').value.trim().replace(/\/+$/, '');
    if (!/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(url)) { $('banner').className = 'status error'; $('banner').textContent = 'The Worker address must start with https://'; return; }
    live = { url, token: $('wtok').value }; load();
  };
  $('disconnect').onclick = () => { live = null; $('wtok').value = ''; load(); };
  let timer, width = innerWidth;
  addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(() => { if (innerWidth !== width && current && $('line')) { width = innerWidth; lineChart($('line'), current.series); } }, 150); });
  load();
})();
