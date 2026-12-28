/* Privacy-friendly visit counter. No cookies, no browser storage, no visitor ID in the browser.

   Add to every page:
     <script defer src="/track.js" data-endpoint="YOUR_WORKER_URL"></script>

   Count something of your own (never pass names, emails or anything a person typed):
     window.teamTrack('custom', 'contact form sent');
*/
(() => {
  const tag = document.currentScript;
  const endpoint = ((tag && tag.dataset.endpoint) || '').replace(/\/+$/, '');
  if (!/^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1))/.test(endpoint)) return; // not configured yet
  // respect the browser's "do not track" and Global Privacy Control signals
  if (navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return;

  const path = location.pathname.replace(/\/index\.html$/, '/') || '/';
  const send = (type, extra) => {
    const body = JSON.stringify(Object.assign({ t: type, p: path }, extra));
    try { if (navigator.sendBeacon && navigator.sendBeacon(endpoint + '/c', new Blob([body], { type: 'text/plain' }))) return; } catch (e) {}
    fetch(endpoint + '/c', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain' } }).catch(() => {});
  };
  window.teamTrack = (type, label) => send('custom', { lb: String(label || type).slice(0, 80) });

  // where the visit came from: only the other site's host name, plus an optional utm_source tag
  let ref = '';
  try { const r = document.referrer && new URL(document.referrer); if (r && r.hostname !== location.hostname) ref = r.hostname.replace(/^www\./, ''); } catch (e) {}
  const src = new URLSearchParams(location.search).get('utm_source');
  send('view', { r: (src || ref).slice(0, 80) });

  // time on page, counting only while the tab is visible
  let since = document.visibilityState === 'hidden' ? 0 : Date.now();
  const leave = () => { if (!since) return; const s = Math.round((Date.now() - since) / 1000); since = 0; if (s > 0) send('leave', { n: s }); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') leave(); else since = Date.now(); });
  addEventListener('pagehide', leave);

  // outbound links (host name only) and file downloads (file name only)
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href]'); if (!a) return;
    let u; try { u = new URL(a.href); } catch (err) { return; }
    if (!/^https?:$/.test(u.protocol)) return;
    if (/\.(pdf|zip|docx?|xlsx?|pptx?|stl|step)$/i.test(u.pathname)) send('file', { lb: u.pathname.split('/').pop().slice(0, 80) });
    else if (u.hostname !== location.hostname) send('out', { lb: u.hostname.replace(/^www\./, '') });
  }, true);
})();
