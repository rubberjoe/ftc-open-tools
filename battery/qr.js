/* Tiny QR Code encoder: byte mode, error correction level M, versions 1-10 (up to 213 bytes).
   Written for FTC Open Tools from the ISO/IEC 18004 layout rules. MIT license, same as this repo. */
(function (root) {
'use strict';
// [EC bytes per block, blocks of group 1, data bytes each, blocks of group 2, data bytes each]
const BLOCKS = [[10,1,16,0,0],[16,1,28,0,0],[26,1,44,0,0],[18,2,32,0,0],[24,2,43,0,0],[16,4,27,0,0],[18,4,31,0,0],[22,2,38,2,39],[22,3,36,2,37],[26,4,43,1,44]];
const ALIGN = [[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50]];
const EXP = [], LOG = [];
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
const mul = (a, b) => a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0;
function ecBytes(data, n) {
  let gen = [1];
  for (let i = 0; i < n; i++) { const next = new Array(gen.length + 1).fill(0); gen.forEach((g, j) => { next[j] ^= g; next[j + 1] ^= mul(g, EXP[i]); }); gen = next; }
  const rem = new Array(n).fill(0);
  data.forEach(d => { const f = d ^ rem.shift(); rem.push(0); for (let j = 0; j < n; j++) rem[j] ^= mul(gen[j + 1], f); });
  return rem;
}
function bch(value, poly, bits) { let r = value << bits; const top = 31 - Math.clz32(poly); for (let i = 31 - Math.clz32(r); i >= top; i--) if (r >>> i & 1) r ^= poly << (i - top); return value << bits | r; }

function codewords(bytes, v) {
  const [ec, n1, d1, n2, d2] = BLOCKS[v - 1], total = n1 * d1 + n2 * d2, bits = [];
  const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push(val >>> i & 1); };
  put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach(b => put(b, 8));
  put(0, Math.min(4, total * 8 - bits.length)); while (bits.length % 8) bits.push(0);
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let p = 0; data.length < total; p++) data.push(p % 2 ? 17 : 236);
  const blocks = []; let at = 0;
  for (let b = 0; b < n1 + n2; b++) { const len = b < n1 ? d1 : d2; blocks.push(data.slice(at, at + len)); at += len; }
  const ecs = blocks.map(b => ecBytes(b, ec)), out = [];
  for (let i = 0; i < Math.max(d1, d2); i++) blocks.forEach(b => { if (i < b.length) out.push(b[i]); });
  for (let i = 0; i < ec; i++) ecs.forEach(e => out.push(e[i]));
  return out;
}

function matrix(text) {
  const bytes = Array.from(new TextEncoder().encode(text));
  let v = 1;
  for (; v <= 10; v++) { const [, n1, d1, n2, d2] = BLOCKS[v - 1]; if (bytes.length * 8 + 4 + (v < 10 ? 8 : 16) <= (n1 * d1 + n2 * d2) * 8) break; }
  if (v > 10) throw new Error('Text too long for this QR encoder');
  const N = 17 + 4 * v;
  const m = Array.from({ length: N }, () => new Array(N).fill(0)), fixed = m.map(r => r.slice());
  const set = (r, c, d) => { m[r][c] = d ? 1 : 0; fixed[r][c] = 1; };
  [[0, 0], [0, N - 7], [N - 7, 0]].forEach(([r, c]) => {
    for (let i = -1; i < 8; i++) for (let j = -1; j < 8; j++) {
      if (r + i < 0 || r + i >= N || c + j < 0 || c + j >= N) continue;
      const ring = Math.max(Math.abs(i - 3), Math.abs(j - 3)); set(r + i, c + j, ring !== 2 && ring !== 4);
    }
  });
  for (let i = 8; i < N - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const al = ALIGN[v - 1], last = al[al.length - 1];
  al.forEach(r => al.forEach(c => {
    if ((r === 6 && c === 6) || (r === 6 && c === last) || (r === last && c === 6)) return;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) set(r + i, c + j, Math.max(Math.abs(i), Math.abs(j)) !== 1);
  }));
  const format = mask => {
    const f = bch(mask, 0x537, 10) ^ 0x5412, bit = i => f >>> i & 1; // level M = 00
    for (let i = 0; i < 15; i++) {
      const r = i < 6 ? i : i < 8 ? i + 1 : N - 15 + i; set(r, 8, bit(i));
      const c = i < 8 ? N - 1 - i : i < 9 ? 7 : 14 - i; set(8, c, bit(i));
    }
    set(N - 8, 8, 1);
  };
  format(0);
  if (v >= 7) { const info = bch(v, 0x1f25, 12); for (let i = 0; i < 18; i++) { const a = Math.floor(i / 3), b = N - 11 + i % 3; set(a, b, info >>> i & 1); set(b, a, info >>> i & 1); } }
  const words = codewords(bytes, v);
  let k = 0, up = true;
  for (let col = N - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let s = 0; s < N; s++) {
      const r = up ? N - 1 - s : s;
      for (const c of [col, col - 1]) if (!fixed[r][c]) { m[r][c] = k < words.length * 8 ? words[k >> 3] >>> (7 - k % 8) & 1 : 0; k++; }
    }
    up = !up;
  }
  const MASKS = [(r, c) => (r + c) % 2 === 0, r => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => r * c % 2 + r * c % 3 === 0,
    (r, c) => (r * c % 2 + r * c % 3) % 2 === 0, (r, c) => ((r + c) % 2 + r * c % 3) % 2 === 0];
  const apply = mask => m.forEach((row, r) => row.forEach((_, c) => { if (!fixed[r][c] && MASKS[mask](r, c)) row[c] ^= 1; }));
  const penalty = () => {
    let p = 0, dark = 0;
    const lines = m.map(r => r.join('')).concat(m[0].map((_, c) => m.map(r => r[c]).join('')));
    lines.forEach(l => { (l.match(/0{5,}|1{5,}/g) || []).forEach(x => p += x.length - 2); for (let i = l.indexOf('1011101'); i >= 0; i = l.indexOf('1011101', i + 1)) if (l.slice(i - 4, i) === '0000' || l.slice(i + 7, i + 11) === '0000') p += 40; });
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { dark += m[r][c]; if (r && c && m[r][c] === m[r - 1][c] && m[r][c] === m[r][c - 1] && m[r][c] === m[r - 1][c - 1]) p += 3; }
    return p + Math.floor(Math.abs(dark * 100 / (N * N) - 50) / 5) * 10;
  };
  let best = 0, score = Infinity;
  for (let mask = 0; mask < 8; mask++) { apply(mask); format(mask); const p = penalty(); if (p < score) { score = p; best = mask; } apply(mask); }
  apply(best); format(best);
  return m;
}
function svg(text, label) {
  const m = matrix(text), N = m.length, q = 4;
  let d = ''; m.forEach((row, r) => row.forEach((x, c) => { if (x) d += 'M' + (c + q) + ' ' + (r + q) + 'h1v1h-1z'; }));
  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + (N + 2 * q) + ' ' + (N + 2 * q) + '" role="img" aria-label="' + esc(label || 'QR code') + '" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
}
root.QR = { matrix, svg };
})(typeof window !== 'undefined' ? window : globalThis);
