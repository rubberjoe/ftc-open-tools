/* Reads the chosen PDF with pdf.js inside this tab, runs the checks and draws the results.
   The file is never sent anywhere. All text from the PDF is escaped before it reaches innerHTML. */
const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const C = window.FTCCheck;
let lib = null, result = null, job = 0;

async function pdfjs() {
  if (!lib) {
    lib = await import(PDFJS + 'build/pdf.min.mjs');
    lib.GlobalWorkerOptions.workerSrc = PDFJS + 'build/pdf.worker.min.mjs';
  }
  return lib;
}

// join text runs into readable lines: a new line when the baseline moves, a space when there is a gap
function joinText(items) {
  let text = '', last = null;
  for (const it of items) {
    if (!it.str) { if (it.hasEOL) { text += '\n'; last = null; } continue; }
    const x = it.transform[4], y = it.transform[5], size = Math.hypot(it.transform[2], it.transform[3]);
    if (last) {
      if (Math.abs(y - last.y) > size * 0.6) text += '\n';
      else if (x - last.end > size * 0.15) text += ' ';
    }
    text += it.str;
    last = it.hasEOL ? null : { y, end: x + it.width };
    if (it.hasEOL) text += '\n';
  }
  return text;
}

async function extract(data, name, size, progress) {
  const P = await pdfjs();
  const task = P.getDocument({ data, isEvalSupported: false, cMapUrl: PDFJS + 'cmaps/', cMapPacked: true, standardFontDataUrl: PDFJS + 'standard_fonts/' });
  const doc = await task.promise;
  const pages = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      progress(n, doc.numPages);
      const page = await doc.getPage(n);
      const view = page.getViewport({ scale: 1 }); // includes rotation and the page's user unit
      const unit = page.userUnit || 1;
      const content = await page.getTextContent();
      // only count text that is actually on the page
      const [x0, y0, x1, y1] = page.view;
      const items = content.items.filter(i => !i.str || (i.transform[4] >= x0 - 5 && i.transform[4] <= x1 && i.transform[5] >= y0 - 5 && i.transform[5] <= y1));
      const notes = await page.getAnnotations();
      pages.push({
        width: view.width, height: view.height,
        runs: items.filter(i => i.str && i.str.trim()).map(i => ({ text: i.str, size: Math.hypot(i.transform[2], i.transform[3]) * unit })),
        text: joinText(items).normalize('NFKC'),
        links: notes.filter(a => a.subtype === 'Link' && a.url).map(a => a.url),
      });
      page.cleanup();
    }
  } finally { task.destroy(); }
  return { fileName: name, fileSize: size, pages };
}

function status(msg, kind) {
  const el = $('status');
  el.hidden = !msg; el.textContent = msg || ''; el.className = 'status' + (kind ? ' ' + kind : '');
}

async function check(getData, name, size) {
  const my = ++job;
  result = null; $('out').innerHTML = '';
  status('Reading the PDF on your device…', 'busy');
  try {
    const data = await getData();
    const doc = await extract(data, name, size, (n, total) => { if (my === job) status(`Reading page ${n} of ${total}…`, 'busy'); });
    if (my !== job) return;
    result = C.analyze(doc);
    render(result);
    status('');
    $('out').scrollIntoView({ behavior: 'smooth' });
  } catch (e) {
    if (my !== job) return;
    console.warn(e);
    status(e && e.name === 'PasswordException' ? 'This PDF is password protected. Export a copy without a password.'
      : e && e.name === 'InvalidPDFException' ? 'That file does not look like a PDF. Export your portfolio as a PDF and try again.'
        : !lib ? 'Could not load the PDF reader from cdn.jsdelivr.net. Check your connection and reload.' : 'Could not read this PDF. Try exporting it again.', 'error');
  }
}

const WORD = { pass: 'Pass', check: 'Check', fail: 'Fail', na: 'Not checked' };
const badge = s => `<span class="badge ${s}">${WORD[s]}</span>`;

function render(r) {
  const c = r.counts;
  const headline = c.fail ? `${c.fail} rule problem${c.fail > 1 ? 's' : ''} to fix` : c.check ? `No clear rule breaks. ${c.check} thing${c.check > 1 ? 's' : ''} to check` : 'Everything checked passed';
  const scorecard = `<section class="card score-card"><p class="note">${esc(r.fileName)} · ${r.totalPages} pages</p><h2>${headline}</h2>
    <p class="note">${c.fail} fail · ${c.check} check · ${c.pass} pass${c.na ? ` · ${c.na} not checked` : ''}</p>
    ${r.noText ? '<p class="status">Most of this PDF has no selectable text (it may be exported as images). Several checks could not run. Export with real text if you can.</p>' : ''}
    <ul class="scorelist">${r.rules.map(x => `<li><a href="#rule-${x.id}">${badge(x.status)}<span><b>${esc(x.title)}</b> <span class="note">${esc(x.summary)}</span></span></a></li>`).join('')}</ul>
    <div class="actions"><button class="btn gold" type="button" id="download">Download report</button><button class="btn" type="button" id="print">Print or save as PDF</button></div></section>`;
  const details = `<section class="card"><h2>Details</h2>${r.rules.map(x => `<article class="rule" id="rule-${x.id}"><h3>${badge(x.status)} ${esc(x.title)} <span class="ref">${esc(x.ref)}</span></h3>
    <p>${esc(x.summary)}</p>${x.details.length ? `<ul>${x.details.slice(0, 25).map(d => `<li>${esc(d)}</li>`).join('')}${x.details.length > 25 ? `<li>${x.details.length - 25} more in the downloaded report.</li>` : ''}</ul>` : ''}
    ${x.note ? `<p class="note">${esc(x.note)}</p>` : ''}</article>`).join('')}</section>`;
  const MARK = ['', '•', '●'], SAID = ['nothing spotted', 'some', 'several keywords'];
  const rows = r.wordCounts.map((n, i) => {
    const unread = i === 0 || i >= 16;
    return `<tr${unread ? ' class="off"' : ''}><th scope="row">${i === 0 ? '1 (cover)' : i + 1}${i >= 16 ? ' (not read)' : ''}</th>${r.awards.map(a => `<td class="s${a.grid[i]}"><span aria-hidden="true">${MARK[a.grid[i]]}</span><span class="sr">${SAID[a.grid[i]]}</span></td>`).join('')}<td class="${n > 500 ? 'heavy' : ''}">${n}</td></tr>`;
  }).join('');
  const grid = `<section class="card"><h2>Which pages speak to which award</h2>
    <p class="note">This is keyword matching using words from the criteria in manual section 6.3. It is a guide to what a judge might find, not judging, and it cannot tell whether your writing is any good. The cover and pages past 16 are not counted. The Inspire Award builds on these: see 6.3.1.</p>
    <div class="scroll"><table class="heat"><thead><tr><th scope="col">Page</th>${r.awards.map(a => `<th scope="col">${a.name}</th>`).join('')}<th scope="col">Words</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="note">● several matching words · • a few</p>
    <div class="grid g2">${r.awards.map(a => `<div class="award"><h3>${a.name} <span class="ref">${a.ref}</span></h3><p class="note">Portfolio: ${esc(a.portfolio)}</p><ul>${a.criteria.map(cr => `<li class="${cr.pages.length ? 'yes' : 'no'}"><b>${esc(cr.label)}</b>: ${cr.pages.length ? (cr.pages.length > 1 ? 'pages ' : 'page ') + cr.pages.join(', ') + ` <span class="note">(${esc(cr.words.join(', '))})</span>` : 'not spotted'}</li>`).join('')}</ul></div>`).join('')}</div></section>`;
  $('out').innerHTML = scorecard + details + grid;
  $('print').onclick = () => window.print();
  $('download').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([C.report(r)], { type: 'text/plain' }));
    a.download = 'portfolio-check.txt';
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
}

function take(file) {
  if (!file) return;
  if (file.size > 200 * 1048576) { status('That file is over 200 MB, too big to read here. The portfolio limit is 15 MB.', 'error'); return; }
  check(async () => new Uint8Array(await file.arrayBuffer()), file.name, file.size);
}
$('file').onchange = e => { take(e.target.files[0]); e.target.value = ''; };
const drop = $('drop');
// dropping anywhere on the page works, and never makes the browser open the file instead
addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) drop.classList.remove('over'); });
addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); take(e.dataTransfer.files[0]); });
$('demo').onclick = () => { const bytes = window.FTCSample.build(); check(async () => bytes, 'sample-portfolio.pdf (made-up example)', bytes.length); };
