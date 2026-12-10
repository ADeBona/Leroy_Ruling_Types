// Page geometry and SVG drawing of ruling structures.
// The page is a recto: the fold is the left edge.

export const W = 340, H = 460;

const SERRE = 5;
// vertical slots: each group has an anchor (line nearest the text) and grows outwards
export const VSLOTS = {
  lm: [{ x: 28, dir: -1, n: 3 }, { x: 13, dir: -1, n: 2 }],
  L: { x: 48, dir: -1, n: 3 },
  R: { x: 236, dir: 1, n: 3 },
  rm: [{ x: 258, dir: 1, n: 3 }, { x: 278, dir: 1, n: 3 }, { x: 298, dir: 1, n: 3 }, { x: 318, dir: 1, n: 3 }],
};
// horizontal slots, from the page edge inwards
export const HSLOTS = {
  top: [{ y: 16, dir: 1, n: 6 }, { y: 52, dir: 1, n: 4 }, { y: 76, dir: 1, n: 4 }],
  bot: [{ y: H - 16, dir: -1, n: 6 }, { y: H - 52, dir: -1, n: 4 }, { y: H - 76, dir: -1, n: 4 }],
};
export const RECT_Y0 = 104, RECT_Y1 = 356, RECT_STEP = 21;
const TEXT_X0 = 48, TEXT_X1 = 236;

// intercolumn slots for 2 or 3 columns: per intercolumn [left group, centre line, right group]
export function medSlots(cols) {
  if (cols < 2) return [{ L: null, C: { x: (TEXT_X0 + TEXT_X1) / 2, dir: 1, n: 1 }, R: null }];
  const out = [];
  for (let i = 1; i < cols; i++) {
    const c = TEXT_X0 + (TEXT_X1 - TEXT_X0) * i / cols;
    out.push({ L: { x: c - 12, dir: -1, n: 2 }, C: { x: c, dir: 1, n: 1 }, R: { x: c + 12, dir: 1, n: 2 } });
  }
  return out;
}
export const at = (slot, k) => slot.x !== undefined ? slot.x + slot.dir * SERRE * k : slot.y + slot.dir * SERRE * k;

// ---------------------------------------------------------------------------
// Structure -> concrete lines

export function linesOf(s, opts = {}) {
  const V = []; // {x, role}
  const put = (slot, n, role, group) => { for (let k = 0; k < n; k++) V.push({ x: at(slot, k), role, group, k }); };
  s.lm.forEach((n, i) => put(VSLOTS.lm[i] || VSLOTS.lm[1], n, 'lm', i));
  put(VSLOTS.L, s.L, 'L', 0);
  put(VSLOTS.R, s.R, 'R', 0);
  s.rm.forEach((n, i) => put(VSLOTS.rm[i] || VSLOTS.rm[3], n, 'rm', i));
  const ms = medSlots(s.cols);
  const medX = []; // per intercolumn: [left edge x, right edge x]
  s.med.forEach((groups, i) => {
    const sl = ms[i] || ms[0];
    if (s.cols === 1) { put(sl.C, groups[0], 'med', i); return; }
    const centre = groups.length === 3;
    put(sl.L, groups[0], 'med', i);
    if (centre) put(sl.C, groups[1], 'med', i);
    put(sl.R, groups[groups.length - 1], 'med', i);
    medX.push([at(sl.L, 0), at(sl.R, 0)]);
  });
  if (s.cols > 1 && !s.med.length) medSlots(s.cols).forEach(sl => medX.push([at(sl.L, 0), at(sl.R, 0)]));

  const xs = role => V.filter(l => l.role === role).map(l => l.x);
  const lj = xs('L'), rj = xs('R');
  const ljOuter = lj.length ? Math.min(...lj) : TEXT_X0, rjInner = rj.length ? Math.min(...rj) : TEXT_X1;
  const rjOuter = rj.length ? Math.max(...rj) : TEXT_X1;
  const rmGroups = s.rm.map((_, i) => V.filter(l => l.role === 'rm' && l.group === i).map(l => l.x));
  const lmAll = xs('lm');
  const outermost = Math.max(rjOuter, ...rmGroups.flat());

  const ext = (letter, reach, kind) => {
    switch (letter) {
      case 'A': return [[0, W]];
      case 'B': {
        const g = rmGroups[(reach || (kind === 'marg' ? rmGroups.length : 1)) - 1];
        return [[0, g ? Math.min(...g) : rjOuter]];
      }
      case 'C': return [[0, rjInner]];
      case 'D': return [[ljOuter, rjInner]];
      case 'E': { const segs = []; let a = ljOuter; for (const [l, r] of medX) { segs.push([a, l]); a = r; } segs.push([a, rjInner]); return segs; }
      case 'F': { const segs = []; let a = 0; for (const [l, r] of medX) { segs.push([a, l]); a = r; } segs.push([a, rjInner]); return segs; }
      case 'G': { const last = rmGroups[rmGroups.length - 1]; return [[ljOuter, last ? Math.max(...last) : rjOuter]]; }
      case 'H': return [[lmAll.length ? Math.max(...lmAll) : 0, rjInner]];
      case 'I': return [[ljOuter, W]];
      default: return [[ljOuter, rjInner]];
    }
  };

  // marginal horizontals
  const Hl = [];
  const m = s.marg || { top: 'A', bot: 'A' };
  for (const side of ['top', 'bot']) {
    const groups = s[side];
    groups.forEach((n, gi) => {
      const slot = HSLOTS[side][gi] || HSLOTS[side][2];
      let letter;
      if (m.mix) letter = gi === 0 ? m.mix[0] : m.mix[1];
      else letter = m[side] || 'A';
      for (let k = 0; k < n; k++) Hl.push({ y: at(slot, k), segs: ext(letter, opts.margReach, 'marg'), role: side, group: gi });
    });
  }

  // rectrices
  const R = [];
  const special = s.special || [];
  const rectYs = [];
  for (let y = RECT_Y0; y <= RECT_Y1 + 0.1; y += RECT_STEP) rectYs.push(y);
  const baseExt = s.ext && s.ext.length === 2 ? null : s.ext;
  if (s.ext !== '/' && !special.includes('U')) {
    let pattern = rectYs.map(() => 'r');
    const sp = special.join(' ');
    let mm;
    if (/(^| )V( |$)/.test(sp)) pattern = rectYs.map((_, i) => (i === 0 || i === rectYs.length - 1) ? 'r' : 'w');
    else if ((mm = /(^| )W(\d?)( |$)/.exec(sp))) { const n = +(mm[2] || 3); const pick = new Set(Array.from({ length: n }, (_, i) => Math.round(i * (rectYs.length - 1) / (n - 1)))); pattern = rectYs.map((_, i) => pick.has(i) ? 'r' : 'w'); }
    else if ((mm = /(^| )X(\d?)/.exec(sp))) { const n = +(mm[2] || 1); pattern = rectYs.map((_, i) => i % (n + 1) === 0 ? 'r' : 'w'); }
    else if (/(^| )Y/.test(sp)) pattern = rectYs.map((_, i) => i % 3 === 2 ? 'w' : 'r');
    else if (/(^| )Z( |$)/.test(sp)) pattern = rectYs.map((_, i) => i % 4 === 3 ? 'w' : 'r');
    // longer rectrices (P, Q)
    const longer = new Set();
    let longExt = 'A';
    if ((mm = /(^| )P([A-I]?)(\d)([abcd]?)/.exec(sp))) {
      const n = +mm[3], q = mm[4]; longExt = mm[2] || 'A';
      let t, b;
      if (q === 'a') [t, b] = [n, 0]; else if (q === 'b') [t, b] = [0, n];
      else if (q === 'c') { t = Math.ceil(n / 2) + (n % 2 ? 0 : 1); b = n - t; } else if (q === 'd') { b = Math.ceil(n / 2) + (n % 2 ? 0 : 1); t = n - b; }
      else { t = n / 2; b = n / 2; }
      for (let i = 0; i < t; i++) longer.add(i);
      for (let i = 0; i < b; i++) longer.add(rectYs.length - 1 - i);
    }
    if ((mm = /(^| )Q(\d)/.exec(sp))) { const k = +mm[2] / 3; const mid = Math.floor(rectYs.length / 2); for (let i = 0; i < k; i++) { longer.add(i); longer.add(rectYs.length - 1 - i); longer.add(mid - Math.floor(k / 2) + i); } }
    const alt = s.ext && s.ext.length === 2 ? [...s.ext] : null;
    const rAlt = (mm = /R\(([^)]*)\)/.exec(sp)) ? mm[1].split('+').map(t => /^(\d*)([A-I])(\d*)$/.exec(t)).filter(Boolean).flatMap(x => Array(+(x[3] || x[1] || 1)).fill(x[2])) : null;
    rectYs.forEach((y, i) => {
      let letter = baseExt;
      if (alt) letter = alt[i % 2];
      if (rAlt) letter = rAlt[i % rAlt.length];
      if (longer.has(i)) letter = longExt;
      if (pattern[i] === 'w') { R.push({ y, segs: ext(letter, opts.rectReach, 'rect'), dotted: true }); return; }
      R.push({ y, segs: ext(letter, opts.rectReach, 'rect'), major: longer.has(i) });
      if (/(^| )T( |$)/.test(sp)) R.push({ y: y + 6, segs: ext(letter, opts.rectReach, 'rect') });
    });
  }
  return { V, H: Hl, R };
}

// ---------------------------------------------------------------------------
// SVG

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function svgOf(s, opts = {}) {
  const { V, H: Hl, R } = linesOf(s, opts);
  const cls = opts.className || 'ruling';
  const parts = [];
  parts.push(`<svg class="${cls}" viewBox="-2 -2 ${W + 4} ${H + 4}" role="img" aria-label="${esc(opts.label || 'ruling pattern')}">`);
  parts.push(`<rect class="leaf" x="0" y="0" width="${W}" height="${H}"/>`);
  for (const l of R) for (const [a, b] of l.segs) parts.push(`<line class="rect${l.dotted ? ' free' : ''}${l.major ? ' major' : ''}" x1="${a}" y1="${l.y}" x2="${b}" y2="${l.y}"/>`);
  for (const l of Hl) for (const [a, b] of l.segs) parts.push(`<line class="hm" x1="${a}" y1="${l.y}" x2="${b}" y2="${l.y}"/>`);
  for (const l of V) parts.push(`<line class="v" x1="${l.x}" y1="0" x2="${l.x}" y2="${H}"/>`);
  parts.push(`<rect class="edge" x="0" y="0" width="${W}" height="${H}"/>`);
  parts.push('</svg>');
  return parts.join('');
}
