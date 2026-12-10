import * as L from './leroy.js';
import { W, H, VSLOTS, HSLOTS, medSlots, at, linesOf, svgOf } from './render.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sum = a => a.reduce((x, y) => x + y, 0);

// ---------------------------------------------------------------------------
// Catalogue

let TYPES = [];
const BYCODE = new Map();
const BYKEY = new Map();

function normMarg(s) {
  const m = s.marg || { top: 'A', bot: 'A' };
  if (m.mix) return { mix: m.mix };
  let { top, bot } = m;
  if (!sum(s.top)) top = bot;
  if (!sum(s.bot)) bot = top;
  if (!sum(s.top) && !sum(s.bot)) top = bot = 'A';
  return { top, bot };
}
function keyOf(s) {
  return JSON.stringify([s.layout, s.lm, s.L, s.med, s.R, s.rm, s.top, s.bot, s.ext, normMarg(s), [...(s.special || [])].sort()]);
}

async function loadTypes() {
  TYPES = await (await fetch('data/types.json')).json();
  TYPES.forEach((t, i) => {
    t.i = i;
    t.s = L.decode(t.c);
    t.special = t.c.includes(' ');
    BYCODE.set(t.c, t);
    if (t.s) {
      const k = keyOf(t.s);
      if (!BYKEY.has(k)) BYKEY.set(k, []);
      BYKEY.get(k).push(t);
    }
  });
}

const reachOf = t => {
  const m = t && t.f && /\/\s*(?:\d+\s*-\s*)?[BH]([a-d])\s*$/.exec(t.f);
  return m ? 'abcd'.indexOf(m[1]) + 1 : undefined;
};
const thumb = (t, cls = 'ruling') => t.s ? svgOf(t.s, { className: cls, label: t.c, rectReach: reachOf(t) }) : '';

function where(t) {
  const bits = [];
  if (t.p) bits.push(`Sautel p. ${t.p}`);
  if (t.k !== undefined) bits.push(`${t.k} manuscript${t.k === 1 ? '' : 's'}`);
  return bits.join(' · ');
}

// ---------------------------------------------------------------------------
// Builder state

const fresh = () => ({
  cols: 1, half: false, lm: [0, 0], L: 2, R: 2, rm: [0, 0, 0, 0], jFull: 0,
  med: [{ L: 1, C: 0, R: 1 }, { L: 1, C: 0, R: 1 }],
  top: [0, 0, 0], bot: [0, 0, 0],
  start: 'edge', end: 'RJ', brk: false, mtop: 'A', mbot: 'A', mix: '', special: '',
});
let st = fresh();

function compact() {
  const pack = (arr, n) => { const v = arr.filter(x => x > 0); while (v.length < n) v.push(0); return v; };
  st.lm = pack(st.lm, 2); st.rm = pack(st.rm, 4); st.top = pack(st.top, 3); st.bot = pack(st.bot, 3);
}

function structure() {
  const cols = st.cols;
  const med = cols === 1 ? (st.jFull ? [[1]] : []) :
    Array.from({ length: cols - 1 }, (_, i) => { const m = st.med[i]; return m.C ? [m.L, m.C, m.R] : [m.L, m.R]; });
  const s = {
    cols, layout: cols === 2 && st.half ? '1/2' : String(cols),
    lm: st.lm.filter(Boolean), L: st.L, R: st.R, rm: st.rm.filter(Boolean), med,
    top: st.top.filter(Boolean), bot: st.bot.filter(Boolean),
    special: st.special ? st.special.split('-') : [],
  };
  s.marg = st.mix ? { mix: st.mix } : { top: st.mtop, bot: st.mbot };
  s.marg = normMarg(s);
  return s;
}

function extOf(s) {
  const { start, end, brk } = st;
  if (st.special.split('-').includes('U')) return { letter: '/' };
  const names = { edge: 'the edge', RJ: 'the right justification', RJo: 'the outer line of the right justification' };
  if (brk) {
    if (s.cols < 2) return { err: 'Rectrices can be interrupted at the intercolumn only with two or more columns.' };
    if (start === 'LJ' && end === 'RJ') return { letter: 'E' };
    if (start === 'edge' && end === 'RJ') return { letter: 'F' };
    return { err: 'Interrupted rectrices have a code only from the left justification to the right one (E) or from the fold to the right justification (F).' };
  }
  if (start === 'edge') {
    if (end === 'edge') return { letter: 'A' };
    if (end === 'RJ') return { letter: 'C' };
    if (end === 'RJo') return { letter: 'B' };
    if (end.startsWith('rm')) return { letter: 'B', reach: +end.slice(2) };
  }
  if (start === 'LJ') {
    if (end === 'RJ') return { letter: 'D' };
    if (end === 'edge') return { letter: 'I' };
    if (end === 'RJo') return { letter: 'G' };
    if (end.startsWith('rm')) {
      const k = +end.slice(2);
      if (k === s.rm.length) return { letter: 'G', reach: k };
      return { err: 'From the left justification the rectrices have a code (G) only when they reach the last line of the right margin.' };
    }
  }
  if (start === 'LM') {
    if (!s.lm.length) return { err: 'There is no line in the left margin to start from.' };
    if (end === 'RJ') return { letter: 'H' };
  }
  return { err: `The Leroy system has no letter for rectrices from ${start === 'LM' ? 'a left marginal line' : start === 'LJ' ? 'the left justification' : 'the fold'} to ${names[end] || 'that line'}.` };
}

function endOptions(s) {
  const o = [['edge', 'the edge (or the prickings)'], ['RJ', 'the right justification']];
  if (s.R >= 2 && !s.rm.length) o.push(['RJo', 'the outer line of the right justification']);
  const ord = ['first', 'second', 'third', 'fourth'];
  s.rm.forEach((_, i) => o.push(['rm' + (i + 1), `the ${ord[i]} line in the right margin`]));
  return o;
}

// ---------------------------------------------------------------------------
// Builder drawing

function candidates(s) {
  const C = [];
  const v = (id, x, on) => C.push({ id, x, on });
  const h = (id, y, on) => C.push({ id, y, on });
  VSLOTS.lm.forEach((sl, g) => { for (let k = 0; k < sl.n; k++) v(`lm.${g}.${k}`, at(sl, k), st.lm[g] > k); });
  for (let k = 0; k < 3; k++) v(`L.${k}`, at(VSLOTS.L, k), st.L > k);
  for (let k = 0; k < 3; k++) v(`R.${k}`, at(VSLOTS.R, k), st.R > k);
  VSLOTS.rm.forEach((sl, g) => { for (let k = 0; k < sl.n; k++) v(`rm.${g}.${k}`, at(sl, k), st.rm[g] > k); });
  const ms = medSlots(st.cols);
  if (st.cols === 1) v('J.0', at(ms[0].C, 0), !!st.jFull);
  else ms.forEach((sl, i) => {
    for (let k = 0; k < 2; k++) v(`med.${i}.L.${k}`, at(sl.L, k), st.med[i].L > k);
    v(`med.${i}.C.0`, at(sl.C, 0), st.med[i].C > 0);
    for (let k = 0; k < 2; k++) v(`med.${i}.R.${k}`, at(sl.R, k), st.med[i].R > k);
  });
  for (const side of ['top', 'bot']) HSLOTS[side].forEach((sl, g) => { for (let k = 0; k < sl.n; k++) h(`${side}.${g}.${k}`, at(sl, k), st[side][g] > k); });
  return C;
}

function drawEditor(s, ext) {
  const lines = linesOf({ ...s, ext: ext.letter || 'C' }, { rectReach: ext.reach });
  const p = [];
  p.push(`<svg class="ruling editing" viewBox="-6 -6 ${W + 12} ${H + 12}">`);
  p.push(`<rect class="leaf" x="0" y="0" width="${W}" height="${H}"/>`);
  for (const l of lines.R) for (const [a, b] of l.segs) p.push(`<line class="rect${l.dotted ? ' free' : ''}${l.major ? ' major' : ''}" x1="${a}" y1="${l.y}" x2="${b}" y2="${l.y}"/>`);
  for (const l of lines.H) for (const [a, b] of l.segs) p.push(`<line class="hm" x1="${a}" y1="${l.y}" x2="${b}" y2="${l.y}"/>`);
  for (const l of lines.V) p.push(`<line class="v" x1="${l.x}" y1="0" x2="${l.x}" y2="${H}"/>`);
  for (const c of candidates(s)) {
    const label = describeSlot(c.id) + (c.on ? ' (ruled)' : '');
    if (c.x !== undefined) {
      p.push(`<g class="slot${c.on ? ' on' : ''}" data-id="${c.id}" tabindex="0" role="button" aria-pressed="${c.on}" aria-label="${esc(label)}"><line class="cand" x1="${c.x}" y1="0" x2="${c.x}" y2="${H}"/><rect class="hit" x="${c.x - 2.4}" y="0" width="4.8" height="${H}"/></g>`);
    } else {
      p.push(`<g class="slot${c.on ? ' on' : ''}" data-id="${c.id}" tabindex="0" role="button" aria-pressed="${c.on}" aria-label="${esc(label)}"><line class="cand" x1="0" y1="${c.y}" x2="${W}" y2="${c.y}"/><rect class="hit" x="0" y="${c.y - 2.4}" width="${W}" height="4.8"/></g>`);
    }
  }
  p.push(`<rect class="edge" x="0" y="0" width="${W}" height="${H}"/>`);
  p.push('</svg>');
  return p.join('');
}

function describeSlot(id) {
  const [a, b, c, d] = id.split('.');
  const nth = n => ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'][n];
  if (a === 'L') return `left justification, ${nth(+b)} line`;
  if (a === 'R') return `right justification, ${nth(+b)} line`;
  if (a === 'lm') return `left margin, group ${+b + 1}, ${nth(+c)} line`;
  if (a === 'rm') return `right margin, group ${+b + 1}, ${nth(+c)} line`;
  if (a === 'J') return 'central vertical';
  if (a === 'med') return `intercolumn ${+b + 1}, ${c === 'C' ? 'central line' : (c === 'L' ? 'left' : 'right') + ' side, ' + nth(+d) + ' line'}`;
  if (a === 'top') return `top margin, group ${+b + 1}, ${nth(+c)} line`;
  if (a === 'bot') return `bottom margin, group ${+b + 1}, ${nth(+c)} line`;
  return id;
}

function toggle(id) {
  const [a, b, c, d] = id.split('.');
  const flip = (cur, k) => (cur > k ? k : k + 1);
  if (a === 'L') st.L = flip(st.L, +b);
  else if (a === 'R') st.R = flip(st.R, +b);
  else if (a === 'lm' || a === 'rm' || a === 'top' || a === 'bot') st[a][+b] = flip(st[a][+b], +c);
  else if (a === 'J') st.jFull = st.jFull ? 0 : 1;
  else if (a === 'med') st.med[+b][c] = flip(st.med[+b][c], +d);
  compact();
  renderBuild();
}

// ---------------------------------------------------------------------------
// Builder panel

function setOptions(sel, opts, value) {
  sel.innerHTML = opts.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('');
  sel.value = opts.some(([v]) => v === value) ? value : opts[0][0];
  return sel.value;
}
const MARG_OPTS = [['A', 'across the whole page'], ['B', 'from the fold to the outermost vertical'], ['C', 'from the fold to the right justification'], ['D', 'between the justifications'], ['E', 'inside the columns'], ['G', 'from the left justification to the last marginal vertical'], ['I', 'from the left justification to the edge']];

function renderBuild() {
  const s0 = structure();
  st.end = setOptions($('#b-end'), endOptions(s0), st.end);
  $('#b-start').value = st.start;
  $('#b-break').checked = st.brk;
  $('#b-half').checked = st.half;
  $('#b-half').disabled = st.cols !== 2;
  document.querySelectorAll('input[name=cols]').forEach(r => { r.checked = +r.value === st.cols; });
  st.mtop = setOptions($('#b-mtop'), MARG_OPTS, st.mtop);
  st.mbot = setOptions($('#b-mbot'), MARG_OPTS, st.mbot);
  $('#b-mix').value = st.mix;
  $('#b-special').value = st.special;
  $('#b-mtop').disabled = $('#b-mbot').disabled = !!st.mix;
  const ext = extOf(s0);
  const s = { ...s0, ext: ext.letter };
  $('#editor').innerHTML = drawEditor(s0, ext);

  const errors = [], warnings = [], notes = [];
  if (ext.err) errors.push(ext.err);
  if (s.cols >= 2 && s.med.some(m => m[0] === 0 || m[m.length - 1] === 0)) errors.push('Each intercolumn needs a line on both sides.');
  let code = null;
  if (!errors.length) {
    const enc = L.encode(s);
    code = enc.code;
    errors.push(...enc.errors); warnings.push(...enc.warnings);
    if (code) {
      const c = L.check(code);
      errors.push(...c.errors); warnings.push(...c.warnings);
    }
  }
  $('#b-ext-hint').textContent = ext.letter && ext.letter !== '/' ? `Extension letter ${ext.letter}.` : '';
  const out = $('#b-code');
  out.textContent = code || 'no code';
  out.classList.toggle('none', !code);
  $('#b-status').innerHTML = statusHTML(errors, warnings, notes);
  const matches = code ? (BYKEY.get(keyOf(s)) || []) : [];
  const t = matches[0];
  if (t && t.c !== code) {
    // the répertoire writes this ruling with a longer but equivalent code: show its form
    $('#b-status').innerHTML = statusHTML([], warnings, [`Also valid in the shorter form ${code}.`]);
    code = t.c;
    out.textContent = code;
  }
  $('#b-tocheck').href = code ? '#check/' + encodeURIComponent(code) : '#check';
  $('#b-copy').disabled = !code;
  const fauOpts = { rectReach: ext.reach };
  $('#b-fau').textContent = code ? (L.fauFromCode(code, fauOpts) || '–') : '–';
  $('#b-lake').textContent = t && t.lake ? `Lake ${t.lake}` : '–';
  $('#b-attested').innerHTML = code ? attestedHTML(matches, code, s) : '';
}

function statusHTML(errors, warnings, notes) {
  const li = (cls, arr) => arr.map(x => `<li class="${cls}">${esc(x)}</li>`).join('');
  if (!errors.length && !warnings.length && !notes.length) return '<ul><li class="ok">Valid code.</li></ul>';
  return `<ul>${li('err', errors)}${li('warn', warnings)}${li('note', notes)}</ul>`;
}

function attestedHTML(matches, code, s) {
  if (matches.length) {
    return `<p class="lead">In the répertoire</p><ul class="mini">${matches.map(t => miniItem(t)).join('')}</ul>`;
  }
  const near = nearest(s, 6);
  return `<p class="lead">Not in the répertoire. Nearest types:</p><ul class="mini">${near.map(t => miniItem(t)).join('')}</ul>`;
}

function miniItem(t, extra = '') {
  return `<li><a href="#type/${encodeURIComponent(t.c)}">${thumb(t, 'ruling tiny')}<span><b class="code">${esc(t.c)}</b>${extra ? ` <i>${esc(extra)}</i>` : ''}<br><small>${esc(where(t))}</small></span></a></li>`;
}

function nearest(s, n) {
  const J = JSON.stringify;
  const nm = J(normMarg(s));
  const score = t => {
    const u = t.s; if (!u) return 99;
    let d = 0;
    if (u.layout !== s.layout) d += 3;
    d += J(u.lm) !== J(s.lm) ? 1 : 0; d += u.L !== s.L ? 1 : 0; d += u.R !== s.R ? 1 : 0;
    d += J(u.rm) !== J(s.rm) ? 1 + Math.abs(sum(u.rm) - sum(s.rm)) * 0.5 : 0;
    d += J(u.med) !== J(s.med) ? 2 : 0;
    d += J(u.top) !== J(s.top) ? 1 + Math.abs(sum(u.top) - sum(s.top)) * 0.5 : 0;
    d += J(u.bot) !== J(s.bot) ? 1 + Math.abs(sum(u.bot) - sum(s.bot)) * 0.5 : 0;
    d += u.ext !== s.ext ? 1.5 : 0;
    d += J(normMarg(u)) !== nm ? 1.5 : 0;
    d += J([...u.special].sort()) !== J([...(s.special || [])].sort()) ? 2 : 0;
    return d;
  };
  return TYPES.map(t => [score(t), -(t.k || 0), t]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, n).map(x => x[2]);
}

// load a code into the builder
function loadIntoBuilder(code) {
  const t = BYCODE.get(code);
  const s = L.decode(code);
  if (!s) return false;
  const n = fresh();
  n.cols = s.cols; n.half = s.layout === '1/2';
  n.lm = [...s.lm]; n.L = s.L; n.R = s.R; n.rm = [...s.rm];
  if (s.cols === 1) n.jFull = s.med.length ? 1 : 0;
  else s.med.forEach((m, i) => { n.med[i] = m.length === 3 ? { L: m[0], C: m[1], R: m[2] } : { L: m[0], C: 0, R: m[1] }; });
  n.top = [...s.top]; n.bot = [...s.bot];
  const m = s.marg;
  if (m.mix) n.mix = m.mix; else { n.mtop = m.top; n.mbot = m.bot; }
  n.special = s.special.join('-');
  if (n.special && ![...document.querySelectorAll('#b-special option')].some(o => o.value === n.special)) {
    let g = document.querySelector('#b-special optgroup.extra');
    if (!g) { g = document.createElement('optgroup'); g.className = 'extra'; g.label = 'From the répertoire'; $('#b-special').appendChild(g); }
    const o = document.createElement('option'); o.value = o.textContent = n.special; g.appendChild(o);
  }
  const reach = reachOf(t);
  const e = s.ext;
  const map = { A: ['edge', 'edge'], C: ['edge', 'RJ'], D: ['LJ', 'RJ'], I: ['LJ', 'edge'], H: ['LM', 'RJ'], E: ['LJ', 'RJ', true], F: ['edge', 'RJ', true] };
  if (map[e]) [n.start, n.end, n.brk = false] = map[e];
  else if (e === 'B') { n.start = 'edge'; n.end = s.rm.length ? 'rm' + (reach || 1) : 'RJo'; }
  else if (e === 'G') { n.start = 'LJ'; n.end = s.rm.length ? 'rm' + s.rm.length : 'RJo'; }
  n.lm = n.lm.concat([0, 0]).slice(0, 2); n.rm = n.rm.concat([0, 0, 0, 0]).slice(0, 4);
  n.top = n.top.concat([0, 0, 0]).slice(0, 3); n.bot = n.bot.concat([0, 0, 0]).slice(0, 3);
  st = n;
  return e.length === 1 || e === '/';
}

// ---------------------------------------------------------------------------
// Check view

function renderCheck(code) {
  const input = $('#c-input');
  if (code !== undefined && input.value !== code) input.value = code;
  const v = input.value.trim();
  if (!v) {
    $('#c-status').innerHTML = ''; $('#c-drawing').innerHTML = ''; $('#c-explain').innerHTML = ''; $('#c-equiv').innerHTML = ''; $('#c-attested').innerHTML = ''; $('#c-actions').innerHTML = '';
    return;
  }
  const c = L.check(v);
  const t = BYCODE.get(c.parsed ? c.parsed.code : v);
  const notes = [...c.notes];
  if (t) notes.unshift(`In the répertoire (${where(t)}).`);
  else if (c.ok && c.structure) {
    const s = L.decode(v);
    const same = s ? BYKEY.get(keyOf(s)) : null;
    if (same) notes.unshift(`Not written this way in the répertoire, which has the same ruling as ${same.map(x => x.c).join(', ')}.`);
    else notes.unshift('A valid code, but not a type of the répertoire.');
  }
  $('#c-status').innerHTML = statusHTML(c.errors, c.warnings, notes);
  const s = c.ok ? L.decode(v) : null;
  $('#c-drawing').innerHTML = s ? svgOf(s, { className: 'ruling', label: v, rectReach: reachOf(t) }) : '';
  $('#c-explain').innerHTML = s ? L.explain(v).map(([a, b]) => `<tr><th>${esc(a)}</th><td>${esc(b)}</td></tr>`).join('') : '';
  $('#c-equiv').innerHTML = s ? equivHTML(t, v) : '';
  $('#c-attested').innerHTML = (s && !t) ? attestedHTML(BYKEY.get(keyOf(s)) || [], v, s) : (t ? notesHTML(t) : '');
  $('#c-actions').innerHTML = s ? `<a class="btn" href="#build/${encodeURIComponent(v)}">Open in Build</a>` : '';
}

function equivHTML(t, code) {
  const mine = L.fauFromCode(code, { rectReach: reachOf(t) });
  const rows = [];
  if (t && t.f) {
    rows.push(['Muzerelle', esc(t.f) + ' <small>as published (2005), read from the drawing</small>']);
    if (mine && mine.replace(/\s|!/g, '') !== t.f.replace(/\s|!/g, '')) rows.push(['From the code', esc(mine)]);
  } else if (mine) rows.push(['Muzerelle', esc(mine) + ' <small>derived from the code</small>']);
  if (t) {
    rows.push(['Lake', t.lake ? `Lake ${esc(t.lake)}` : '–']);
    rows.push(['Leroy 1977', t.l77 ? esc(t.l77) : '–']);
  }
  return rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
}

function notesHTML(t) {
  const n = [];
  if (t.e) n.push(['Erratum', t.e]);
  if (t.n) n.push(['Drawing', `The printed drawing differs from its code: ${t.n}. The manuscript records confirm the code.`]);
  if (t.d === 'missing') n.push(['Drawing', 'This page of drawings was not available to check; the code and its position come from the manuscript records and from Muzerelle’s table.']);
  if (t.corr) n.push(['Corrigenda', t.corr.charAt(0).toUpperCase() + t.corr.slice(1) + '.']);
  if (t.ra) n.push(['Muzerelle', `reads this type as ${t.ra}.`]);
  if (t.mn) n.push(['Muzerelle', `marks this type ${t.mn}.`]);
  if (!n.length) return '';
  return `<dl class="notes">${n.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>`;
}

// ---------------------------------------------------------------------------
// Catalogue view

let observer;
function renderCatalogue() {
  const q = $('#k-filter').value.trim();
  const kind = $('#k-kind').value, sort = $('#k-sort').value;
  let list = TYPES.filter(t => {
    if (kind === 'normal' && t.special) return false;
    if (kind === 'special' && !t.special) return false;
    if (kind === 'notes' && !(t.e || t.n || t.corr || t.d === 'missing')) return false;
    if (!q) return true;
    return t.c.includes(q) || t.c.toLowerCase().includes(q.toLowerCase()) || (t.pr || '').includes(q);
  });
  if (sort === 'freq') list = [...list].sort((a, b) => (b.k || 0) - (a.k || 0) || a.i - b.i);
  $('#k-count').textContent = `${list.length} of ${TYPES.length}`;
  const grid = $('#k-grid');
  grid.innerHTML = list.map(t => `<li><a href="#type/${encodeURIComponent(t.c)}" data-code="${esc(t.c)}"><span class="ph"></span><b class="code">${esc(t.c)}</b><small>${esc(where(t))}</small>${(t.e || t.n || t.d === 'missing') ? '<i class="flag" title="has a note">note</i>' : ''}</a></li>`).join('');
  if (observer) observer.disconnect();
  observer = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) {
      const a = e.target; const t = BYCODE.get(a.dataset.code);
      a.querySelector('.ph').outerHTML = thumb(t, 'ruling thumb');
      observer.unobserve(a);
    }
  }, { rootMargin: '300px' });
  grid.querySelectorAll('a').forEach(a => observer.observe(a));
}

function openDetail(code) {
  const t = BYCODE.get(code);
  if (!t) return;
  $('#d-drawing').innerHTML = thumb(t, 'ruling');
  $('#d-code').textContent = t.c;
  $('#d-where').textContent = [t.p ? `Sautel, Répertoire, p. ${t.p}` : '', t.k !== undefined ? `${t.k} manuscript${t.k === 1 ? '' : 's'}` : '', t.pr ? `printed as ${t.pr}` : ''].filter(Boolean).join(' · ');
  $('#d-equiv').innerHTML = equivHTML(t, t.c);
  $('#d-explain').innerHTML = L.explain(t.c).map(([a, b]) => `<tr><th>${esc(a)}</th><td>${esc(b)}</td></tr>`).join('');
  $('#d-notes').innerHTML = notesHTML(t);
  $('#d-build').onclick = () => { $('#detail').close(); location.hash = '#build/' + encodeURIComponent(t.c); };
  const dlg = $('#detail');
  if (!dlg.open) dlg.showModal();
}

// ---------------------------------------------------------------------------
// About

function renderAbout() {
  const errata = TYPES.filter(t => t.e);
  const differs = TYPES.filter(t => t.n);
  const corr = TYPES.filter(t => t.corr);
  const missing = TYPES.filter(t => t.d === 'missing');
  const n = TYPES.length, ok = TYPES.filter(t => t.d === 'ok').length;
  const norm = x => (x || '').replace(/\s|!/g, '');
  const withF = TYPES.filter(t => t.f), agree = withF.filter(t => norm(L.fauFromCode(t.c)) === norm(t.f)).length;
  const link = t => `<a href="#type/${encodeURIComponent(t.c)}" class="code">${esc(t.c)}</a>`;
  $('#view-about').innerHTML = `
<h2>Sources</h2>
<p>The codes, their rules and the drawings come from J.-H. Sautel, <cite>Répertoire de réglures dans les manuscrits grecs sur parchemin. Base de données établie par Jacques-Hubert Sautel à l’aide du fichier Leroy et des catalogues récents</cite>, Turnhout, Brepols, 1995 (Bibliologia, 13), with its corrigenda of March 1996. The system is that of J. Leroy, <cite>Les types de réglure des manuscrits grecs</cite>, Paris, CNRS, 1977.</p>
<p>The equivalents in the “formule analytique universelle”, the concordance with K. and S. Lake, <cite>Dated Greek minuscule manuscripts to the year 1200</cite>, Indices (1945), the references to Leroy 1977 and the number of manuscripts per type are taken from D. Muzerelle, <cite>Analyse des types de réglure de manuscrits grecs encodés selon le système Leroy</cite> (IRHT, 2005, <a href="https://gazlimed.org/muzerelle/">gazlimed.org/muzerelle</a>), and his method in “Pour décrire les schémas de réglure. Une méthode de notation symbolique applicable aux manuscrits latins (et autres)”, <cite>Quinio</cite> 1 (1999), p. 123–170.</p>
<p>Please cite the répertoire for every type. This site reproduces no page and no drawing of the book: every drawing here is generated from the code.</p>

<h2>How the codes were checked</h2>
<p>The répertoire has ${n} types. The rules of the codification (p. 17–29) were written as a program that turns a code into lines. Each of the ${n - missing.length} drawings available was measured (verticals, marginal horizontals, extension of rectrices and marginals) and compared with the lines the program derives from the printed code. ${ok} drawings agree in every respect. Converted to Muzerelle’s formula, the program agrees with his independent reading on ${agree} of the ${withF.length} types of the répertoire in his table; the remaining cases depend on details that the Leroy code does not record (for example which marginal line rectrices of extension B reach).</p>
<p>Some rules are not stated in the introduction and follow from the drawings: justification lines are doubled only when the lines left after the indices allow it; with p, q or x the other justification is doubled if one line remains, with o it stays simple; B and G may end on the outer line of a doubled or tripled justification when there is no marginal line; the special types Ba, Ca, Cb restrict the extension to the top (a) or bottom (b) margin; c and d give the default difference of one or two lines “in general” only (220A2ds has 8 lines at the top and 12 at the bottom).</p>

<h2>Errors in the répertoire</h2>
<p>Printed labels to be read differently:</p>
<ul>${errata.map(t => `<li>${link(t)}: ${esc(t.e)}</li>`).join('')}</ul>
<p>Drawings that do not match their code (the code is confirmed by the manuscript records):</p>
<ul>${differs.map(t => `<li>${link(t)} (p. ${t.p}): ${esc(t.n)}.</li>`).join('')}</ul>
<p>Corrections of the 1996 corrigenda, all applied here and confirmed by the drawings:</p>
<ul>${corr.map(t => `<li>${link(t)}: ${esc(t.corr)}</li>`).join('')}</ul>
<p>The copy of the répertoire used here lacks pages 65–66 and 246, so ${missing.length} types could not be checked against their drawings; their codes come from the manuscript records and from Muzerelle’s table.</p>

<h2>What the Leroy system cannot express</h2>
<p>The builder lets you rule any line, and says when an arrangement has no Leroy code: no justification on one side, more than one line in the left margin, marginal horizontals grouped otherwise than in one block, e, f or g, intercolumns other than simple, double (K) or with a central line (J). Muzerelle discusses these limits in his <a href="https://gazlimed.org/muzerelle/codeleroy.htm">critical presentation of the system</a> and in D. Muzerelle et al., “Une affaire bien mal réglée… Contribution au débat sur le codage des schémas de réglure des manuscrits grecs”, <cite>Gazette du livre médiéval</cite>, 1997.</p>

<h2>Source code</h2>
<p><a href="https://github.com/ADeBona/Leroy_Ruling_Types">github.com/ADeBona/Leroy_Ruling_Types</a>. Corrections are welcome.</p>`;
}

// ---------------------------------------------------------------------------
// Routing and events

function show(view) {
  document.querySelectorAll('.view').forEach(v => { v.hidden = v.id !== 'view-' + view; });
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('here', a.dataset.view === view));
}

function route() {
  const h = decodeURIComponent(location.hash.slice(1));
  const [view, ...rest] = h.split('/');
  const arg = rest.join('/');
  if (view === 'type' && arg) { if (!document.querySelector('.view:not([hidden])')) show('catalogue'); openDetail(arg); return; }
  if ($('#detail').open) $('#detail').close();
  if (view === 'check') { show('check'); renderCheck(arg || undefined); return; }
  if (view === 'catalogue') { show('catalogue'); if (!$('#k-grid').children.length) renderCatalogue(); return; }
  if (view === 'about') { show('about'); return; }
  if (view === 'build' && arg) {
    const saved = st;
    if (!loadIntoBuilder(arg)) { st = saved; location.replace('#check/' + encodeURIComponent(arg)); return; }
  }
  show('build'); renderBuild();
}

function bind() {
  $('#editor').addEventListener('click', e => { const g = e.target.closest('.slot'); if (g) toggle(g.dataset.id); });
  $('#editor').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('.slot')) { e.preventDefault(); const id = e.target.closest('.slot').dataset.id; toggle(id); const el = document.querySelector(`.slot[data-id="${id}"]`); if (el) el.focus(); } });
  document.querySelectorAll('input[name=cols]').forEach(r => r.addEventListener('change', () => { st.cols = +r.value; if (st.cols !== 2) st.half = false; if (st.cols < 2) st.brk = false; renderBuild(); }));
  $('#b-half').addEventListener('change', e => { st.half = e.target.checked; renderBuild(); });
  $('#b-start').addEventListener('change', e => { st.start = e.target.value; renderBuild(); });
  $('#b-end').addEventListener('change', e => { st.end = e.target.value; renderBuild(); });
  $('#b-break').addEventListener('change', e => { st.brk = e.target.checked; renderBuild(); });
  $('#b-mtop').addEventListener('change', e => { st.mtop = e.target.value; renderBuild(); });
  $('#b-mbot').addEventListener('change', e => { st.mbot = e.target.value; renderBuild(); });
  $('#b-mix').addEventListener('change', e => { st.mix = e.target.value; renderBuild(); });
  $('#b-special').addEventListener('change', e => { st.special = e.target.value; renderBuild(); });
  $('#b-reset').addEventListener('click', () => { st = fresh(); st.L = 1; st.R = 1; st.end = 'RJ'; history.replaceState(null, '', '#build'); renderBuild(); });
  $('#b-copy').addEventListener('click', async () => {
    const code = $('#b-code').textContent;
    try { await navigator.clipboard.writeText(code); $('#b-copy').textContent = 'Copied'; setTimeout(() => { $('#b-copy').textContent = 'Copy code'; }, 1400); } catch { /* clipboard not available */ }
  });
  $('#c-input').addEventListener('input', () => { history.replaceState(null, '', '#check/' + encodeURIComponent($('#c-input').value.trim())); renderCheck(); });
  $('#k-filter').addEventListener('input', renderCatalogue);
  $('#k-kind').addEventListener('change', renderCatalogue);
  $('#k-sort').addEventListener('change', renderCatalogue);
  $('#d-close').addEventListener('click', () => $('#detail').close());
  $('#detail').addEventListener('close', () => { if (location.hash.startsWith('#type/')) history.replaceState(null, '', document.querySelector('.view:not([hidden])') ? '#' + document.querySelector('.view:not([hidden])').id.slice(5) : '#catalogue'); });
  $('#detail').addEventListener('click', e => { if (e.target === $('#detail')) $('#detail').close(); });
  window.addEventListener('hashchange', route);
}

(async function main() {
  await loadTypes();
  bind();
  renderAbout();
  route();
})();
