// Leroy–Sautel ruling codes: parsing, decoding into line structure, encoding back,
// validation, and conversion to D. Muzerelle's "formule analytique universelle".
//
// Structure used throughout (page seen as a recto, fold on the left):
//   cols    number of text columns (1, 2 or 3); layout keeps '1/2' when written so
//   lm      groups of verticals in the left margin, listed from the text outwards
//   L, R    number of serrée lines forming the left / right justification
//   med     one array per intercolumn, groups listed left to right ([1,1] = two simple lines)
//   rm      groups of verticals in the right margin, listed from the text outwards
//   top/bot groups of marginal horizontals, listed from the page edge towards the text
//   ext     extension letter of the rectrices (A–I, '/' when there are none)
// A "group" is a number of serrée lines (1 simple, 2 double, 3 triple).

export const CODE_RE = /^(?:(\S+) )?(\d)(\d{1,2})([A-I]{1,2}|\/)(\d(?:\/\d)?)((?:[a-gm-tx]|\([a-z0-9]+\))*)$/;

export function parse(code) {
  const s = String(code).trim().replace(/\s+/g, ' ');
  const m = CODE_RE.exec(s);
  if (!m) return null;
  const [, prefix, v, h, ext, layout, idx] = m;
  const bare = idx.replace(/\([^)]*\)/g, '');
  return {
    code: s,
    prefix: prefix || '',
    prefixes: prefix ? prefix.split('-') : [],
    v: +v, h: +h, ext, layout, idx,
    cols: +layout[0],
    hidx: [...bare].filter(c => 'abcdefg'.includes(c)),
    vidx: [...bare].filter(c => 'mnopqrstx'.includes(c)),
    tokens: tokenize(idx),
  };
}

function tokenize(idx) {
  return [...idx.matchAll(/([a-gm-tx])(?:\(([a-z0-9]+)\))?/g)].map(t => [t[1], t[2] || '']);
}

const hasPrefix = (d, p) => d.prefixes.some(x => x === p || x.startsWith(p + '(') );

// ---------------------------------------------------------------------------
// Code -> structure

export function decodeVerticals(d) {
  const v = d.v, vi = new Set(d.vidx);
  const cols = d.layout === '1/2' ? 2 : d.cols;
  const J = d.prefixes.includes('J');
  const K = d.prefixes.includes('K');
  let med;
  if (cols === 1) med = J ? [[1]] : [];
  else {
    const side = K ? 2 : 1;
    med = Array.from({ length: cols - 1 }, () => (J ? [side, 1, side] : [side, side]));
  }
  let L = vi.has('p') ? 3 : (vi.has('m') || vi.has('x')) ? 2 : vi.has('n') ? 1 : null;
  let R = vi.has('q') ? 3 : vi.has('n') ? 2 : (vi.has('m') || vi.has('o')) ? 1 : null;
  const lm = vi.has('x') ? [1] : [];
  const rm = [];
  if (vi.has('o')) rm.push(2);
  if (vi.has('r')) rm.push(3);
  if (vi.has('s')) rm.push(1, 1);
  if (vi.has('t')) rm.push(1, 2);
  let r = v - sum(lm) - sum(rm) - ((L || 1) - 1) - ((R || 1) - 1);
  if (L === null && R === null && r >= 2) { r -= 2; L = R = 2; }
  else if ((L === null) !== (R === null) && !vi.has('o') && r >= 1) { r -= 1; L = L || 2; R = R || 2; }
  L = L || 1; R = R || 1;
  if (r < 0) return null;
  for (let i = 0; i < Math.floor(r / 2); i++) rm.push(2);
  if (r % 2) rm.push(1);
  return { cols, lm, L, med, R, rm };
}

function defaultSplit(h, letter, q) {
  const big = /^\d+$/.test(q) ? +q : (h % 2 ? (h + 1) / 2 : h / 2 + 1);
  return letter === 'c' ? [big, h - big] : [h - big, big];
}

function shape(n, letter) {
  if (n === 0) return [];
  if (!letter) return [n];
  if (letter === 'e' && n === 3) return [2, 1];
  if (letter === 'f' && n === 3) return [1, 2];
  if (letter === 'g' && n === 2) return [1, 1];
  if (letter === 'g' && n === 4) return [2, 2];
  return null;
}

export function decodeHorizontals(d) {
  const h = d.h;
  let top = null, bot = null;
  for (const [c, q] of d.tokens) {
    if (c === 'a') { top = h; bot = 0; }
    else if (c === 'b') { top = 0; bot = h; }
    else if (c === 'c' || c === 'd') [top, bot] = defaultSplit(h, c, q);
  }
  if (top === null) {
    if (h % 2) return null;
    top = bot = h / 2;
  }
  if (top < 0 || bot < 0) return null;
  const grp = d.tokens.filter(([c]) => 'efg'.includes(c));
  let T, B;
  if (grp.length >= 2) {
    T = shape(top, grp[0][0]); B = shape(bot, grp[1][0]);
    if (grp.length > 2) return null;
  } else if (grp.length === 1) {
    const [c, q] = grp[0];
    if (q === 'a' || q === 'b') {
      T = q === 'a' ? shape(top, c) : shape(top, null);
      B = q === 'b' ? shape(bot, c) : shape(bot, null);
    } else {
      const t = shape(top, c), b = shape(bot, c);
      if (!t && !b) return null;
      T = t || shape(top, null); B = b || shape(bot, null);
    }
  } else { T = shape(top, null); B = shape(bot, null); }
  if (!T || !B) return null;
  return { top: T, bot: B };
}

export function decode(code) {
  const d = typeof code === 'string' ? parse(code) : code;
  if (!d) return null;
  const V = decodeVerticals(d), H = decodeHorizontals(d);
  if (!V || !H) return null;
  return { ...V, ...H, ext: d.ext, layout: d.layout, special: specialOf(d), marg: marginalExtension(d) };
}

// prefixes that do not describe verticals or marginal horizontals (kept verbatim)
function specialOf(d) {
  return d.prefixes.filter(p => !['J', 'K'].includes(p) && !isMarginalPrefix(p));
}
const MARG = ['B', 'C', 'D', 'E', 'G', 'I', 'AB', 'AC', 'BC', 'Ba', 'Bb', 'Ca', 'Cb'];
function isMarginalPrefix(p) { return MARG.includes(p); }

// extension of the marginal horizontals: {top, bot} with letters, or {mix:'AB'}
export function marginalExtension(d) {
  const p = d.prefixes.find(isMarginalPrefix);
  if (!p) return { top: 'A', bot: 'A' };
  if (p.length === 2 && 'ab'.includes(p[1])) return p[1] === 'a' ? { top: p[0], bot: 'A' } : { top: 'A', bot: p[0] };
  if (p.length === 2) return { mix: p };
  return { top: p, bot: p };
}

// ---------------------------------------------------------------------------
// Structure -> code

const VIDX = ['m', 'n', 'o', 'p', 'q', 'r', 's', 't', 'x'];
const VSETS = (() => {
  const out = [];
  for (let mask = 0; mask < 512; mask++) {
    const s = VIDX.filter((_, i) => mask & (1 << i));
    if (s.length <= 4) out.push(s);
  }
  return out.sort((a, b) => a.length - b.length || a.join('').localeCompare(b.join('')));
})();

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sum = a => a.reduce((x, y) => x + y, 0);

export function necessaryLines(s) {
  const nmed = sum(s.med.flat());
  // two justifications plus the lines of each intercolumn (J and K lines are necessary too)
  return 2 + nmed;
}

// Returns {v, vidx} or null when the verticals cannot be written with the Leroy indices.
export function encodeVerticals(s) {
  const total = sum(s.lm) + s.L + s.R + sum(s.rm) + sum(s.med.flat());
  const v = total - necessaryLines(s);
  if (v < 0 || v > 9) return null;
  const pre = medianPrefixes(s);
  if (pre === null) return null;
  const layout = s.layout || String(s.cols);
  for (const vi of VSETS) {
    const d = { v, vidx: vi, cols: s.cols, layout, prefixes: pre };
    const got = decodeVerticals(d);
    if (got && eq(got.lm, s.lm) && got.L === s.L && got.R === s.R && eq(got.rm, s.rm) && eq(got.med, s.med)) return { v, vidx: vi };
  }
  return null;
}

export function medianPrefixes(s) {
  if (s.cols === 1) {
    if (!s.med.length) return [];
    return eq(s.med, [[1]]) ? ['J'] : null;
  }
  const first = JSON.stringify(s.med[0]);
  if (!s.med.every(m => JSON.stringify(m) === first)) return null;
  const m = s.med[0];
  if (eq(m, [1, 1])) return [];
  if (eq(m, [2, 2])) return ['K'];
  if (eq(m, [1, 1, 1])) return ['J'];
  if (eq(m, [2, 1, 2])) return ['J', 'K'];
  return null;
}

// Returns {h, hidx: string} or null.
export function encodeHorizontals(s) {
  const top = sum(s.top), bot = sum(s.bot), h = top + bot;
  if (h > 99) return null;
  const dists = [];
  if (top === bot) dists.push('');
  if (h > 0 && bot === 0) dists.push('a');
  if (h > 0 && top === 0) dists.push('b');
  if (top > bot && bot > 0) { dists.push('c'); dists.push(`c(${top})`); }
  if (bot > top && top > 0) { dists.push('d'); dists.push(`d(${bot})`); }
  const groups = ['', 'e', 'f', 'g', 'e(a)', 'e(b)', 'f(a)', 'f(b)', 'g(a)', 'g(b)', 'ef', 'eg', 'fg', 'ge', 'gf', 'fe', 'ee', 'ff', 'gg'];
  for (const di of dists) {
    for (const gi of groups) {
      const idx = di + gi;
      const got = decodeHorizontals({ h, tokens: tokenize(idx) });
      if (got && eq(got.top, s.top) && eq(got.bot, s.bot)) {
        const warn = /fe|ge|gf|ee|ff|gg/.test(gi) ? 'the indices are not in alphabetical order; the Leroy rules cannot express this arrangement strictly' : null;
        return { h, hidx: idx, warn };
      }
    }
  }
  return null;
}

// Full encoding. Returns {code, warnings[]} or {code:null, errors[]}.
export function encode(s) {
  const errors = [], warnings = [];
  if (s.L < 1 || s.R < 1) return { code: null, errors: ['A justification line is missing on one side; the Leroy system has no code for this.'], warnings };
  const V = encodeVerticals(s);
  if (!V) errors.push(verticalProblem(s));
  const H = encodeHorizontals(s);
  if (!H) errors.push(horizontalProblem(s));
  if (H && H.warn) warnings.push(H.warn);
  const pre = medianPrefixes(s) || [];
  const marg = marginalPrefix(s.marg || { top: 'A', bot: 'A' }, s);
  if (marg === null) errors.push('This combination of extensions of the marginal horizontals has no Leroy code.');
  if (errors.length) return { code: null, errors, warnings };
  const prefixes = [...(marg ? [marg] : []), ...pre, ...(s.special || [])];
  prefixes.sort((a, b) => a.localeCompare(b, 'en'));
  const layout = s.layout || String(s.cols);
  const idx = H.hidx + V.vidx.join('');
  const code = (prefixes.length ? prefixes.join('-') + ' ' : '') + `${V.v}${H.h}${s.ext}${layout}${idx}`;
  return { code, errors, warnings };
}

function marginalPrefix(m, s) {
  if (m.mix) return m.mix;
  const t = sum(s.top) ? m.top : null, b = sum(s.bot) ? m.bot : null;
  const lt = t || 'A', lb = b || 'A';
  if (lt === 'A' && lb === 'A') return '';
  if (lt === lb) return lt;
  if (!t) return lb;
  if (!b) return lt;
  if (lb === 'A' && 'BC'.includes(lt)) return lt + 'a';
  if (lt === 'A' && 'BC'.includes(lb)) return lb + 'b';
  return null;
}

function verticalProblem(s) {
  if (sum(s.lm) && s.L === 1) return 'A separate line in the left margin is coded x only when the left justification is doubled (Sautel’s definition; Leroy 1977 allowed a simple one).';
  if (s.lm.length > 1 || s.lm.some(g => g > 1)) return 'The Leroy indices allow only one simple line in the left margin.';
  if (s.L > 3 || s.R > 3) return 'Justification lines can be at most tripled.';
  if (medianPrefixes(s) === null) return 'This intercolumn (median margin) has no Leroy code: it must be two simple lines, two doubles (K), or either with a central line (J).';
  return 'This arrangement of verticals cannot be written with the Leroy indices m, n, o, p, q, r, s, t, x.';
}
function horizontalProblem(s) {
  const bad = [...s.top, ...s.bot].length && [s.top, s.bot].some(g => g.length > 2 || (g.length === 2 && !([2, 1].join() === g.join() || [1, 2].join() === g.join() || [1, 1].join() === g.join() || [2, 2].join() === g.join())));
  if (bad) return 'A margin may hold one serrée block, a double and a simple line (e, f), or two separated simple or double lines (g). Other groupings have no Leroy index.';
  return 'This arrangement of marginal horizontals cannot be written with the indices a–g.';
}

// ---------------------------------------------------------------------------
// Validation of a typed code

export function check(code) {
  const errors = [], warnings = [], notes = [];
  const s = String(code).trim().replace(/\s+/g, ' ');
  const d = parse(s);
  if (!d) {
    errors.push(grammarHint(s));
    return { ok: false, errors, warnings, notes };
  }
  // order of the lower-case indices
  const letters = [...d.idx.replace(/\([^)]*\)/g, '')];
  const hl = letters.filter(c => 'abcdefg'.includes(c)), vl = letters.filter(c => 'mnopqrstx'.includes(c));
  if (letters.join('') !== hl.concat(vl).join('')) errors.push('Indices of the horizontals (a–g) come before those of the verticals (m–x).');
  if (vl.join('') !== [...vl].sort().join('')) errors.push('The indices of the verticals must be in alphabetical order.');
  const hdist = hl.filter(c => 'abcd'.includes(c));
  if (hdist.length > 1) errors.push('Only one of a, b, c, d can be used.');
  const hg = hl.filter(c => 'efg'.includes(c));
  if (hg.join('') !== [...hg].sort().join('') && !(hg.join('') === 'ef')) errors.push('The indices e, f, g must be in alphabetical order.');
  if (new Set(letters).size !== letters.length && !/ee|ff|gg/.test(hg.join(''))) errors.push('An index is repeated.');
  // structural decoding
  const V = decodeVerticals(d), H = decodeHorizontals(d);
  if (!V) errors.push(`The vertical index ${d.v} is too small for the indices ${vl.join('') || '(none)'}.`);
  if (!H) {
    if (d.h % 2 && !hdist.length) errors.push(`${d.h} marginal horizontals is an odd number: one of a, b, c, d is required.`);
    else if (hg.length) errors.push(`The grouping index ${hg.join('')} does not fit the number of lines in either margin.`);
    else errors.push('The horizontal indices do not fit the number of marginal horizontals.');
  }
  // compatibility of the vertical indices
  const vi = new Set(vl);
  for (const [a, b] of [['m', 'n'], ['m', 'p'], ['m', 'q'], ['n', 'o'], ['n', 'p'], ['n', 'q'], ['o', 'q'], ['o', 'r'], ['o', 's'], ['o', 't'], ['r', 's'], ['r', 't'], ['s', 't']])
    if (vi.has(a) && vi.has(b)) errors.push(`The indices ${a} and ${b} contradict each other.`);
  // layout and extension
  if (d.ext === 'E' && d.cols < 2) errors.push('Extension E (rectrices inside the columns) needs two or more columns.');
  if (d.ext === 'F' && d.cols !== 2) errors.push('Extension F exists only with two columns.');
  if (d.ext === '/' && !d.prefixes.includes('U')) errors.push('“/” in place of the extension letter is used only for type U (no rectrices).');
  if (d.prefixes.includes('U') && d.ext !== '/') errors.push('Type U is written with “/” in place of the extension letter, e.g. U 20/1.');
  if ((d.ext === 'B' || d.ext === 'G') && V && !V.rm.length && V.R === 1) warnings.push(`Extension ${d.ext} needs a line beyond the right justification for the rectrices to reach.`);
  if (d.ext === 'H' && V && !V.lm.length) warnings.push('Extension H starts from a vertical in the left margin, but the code has none (index x).');
  if (d.prefixes.includes('E') && d.cols < 2) errors.push('Special type E (marginals inside the columns) needs two or more columns.');
  if (d.cols > 3) errors.push('The layout digit is 1, 2 or 3.');
  // redundant indices (the book sometimes writes them)
  if (V && H && !errors.length) {
    const s2 = { ...V, ...H, ext: d.ext, layout: d.layout, marg: marginalExtension(d), special: specialOf(d) };
    const enc = encodeVerticals(s2);
    if (enc && enc.vidx.join('') !== vl.join('')) notes.push(`The same verticals are written more briefly with ${enc.vidx.join('') || 'no index'}; the répertoire sometimes keeps the longer form (e.g. 30C1mo).`);
    const ench = encodeHorizontals(s2);
    if (ench && ench.hidx !== hl.join('') + (d.idx.match(/\([^)]*\)/g) || []).filter(x => /\(\d+\)|\((a|b)\)/.test(x)).join('') && ench.hidx.replace(/\(.*?\)/g, '') !== hl.join('')) notes.push(`The marginal horizontals can also be written ${ench.hidx || 'without index'}.`);
  }
  const known = ['A', 'B', 'C', 'D', 'E', 'G', 'I', 'J', 'K', 'K1', 'K2', 'AB', 'AC', 'BC', 'Ba', 'Bb', 'Ca', 'Cb', 'Db', 'T', 'U', 'V', 'W', 'Y', 'Z', 'Q3', 'Q6', 'Q9'];
  for (const p of d.prefixes) {
    if (known.includes(p) || /^P[A-I]?\d+[abcd]?(\([^)]*\))?$/.test(p) || /^P[A-I]?[abcd]?\d*[abcd]?$/.test(p) || /^W\d$/.test(p) || /^X\d?(a\d?)?(b\d?)?$/.test(p) || /^Y[ab]?\d?$/.test(p) || /^Y\+\dX$/.test(p) || /^R(\(.*\))?$/.test(p) || /^X\d?a?b?$/.test(p) || /^XB?$/.test(p)) continue;
    warnings.push(`Unknown special-type index “${p}”.`);
  }
  return { ok: !errors.length, errors, warnings, notes, parsed: d, structure: (V && H) ? { ...V, ...H, ext: d.ext } : null };
}

function grammarHint(s) {
  if (!s) return 'Type a code such as 32C1 or K 44C2s.';
  if (/^\S+\s*$/.test(s) && /^[A-Z]/.test(s)) return 'A special-type index must be followed by a space and the base formula, e.g. B 32C1.';
  if (!/\d/.test(s)) return 'The base formula starts with the vertical and the horizontal index, e.g. 32C1.';
  if (/^(\S+ )?\d+[a-z]/.test(s)) return 'The extension letter (A–I, capital) is missing after the digits.';
  if (/^(\S+ )?\d+[A-I]{1,2}$/.test(s)) return 'The layout digit (1, 2 or 3 columns) is missing after the extension letter.';
  if (/[h-l]|[u-w]|[yz]/.test(s.replace(/^\S+ /, '').replace(/^\d+[A-I]+\d/, ''))) return 'Lower-case indices are a–g for the horizontals and m–t, x for the verticals.';
  return 'Not a Leroy code. The form is [special type] vertical index, horizontal index, extension letter, layout digit, indices: e.g. 32C1, 44C2s, K 34C2.';
}

// ---------------------------------------------------------------------------
// Muzerelle's "formule analytique universelle" (zones I–IV)

const FAU_EXT = { A: 'A', B: 'B', C: 'C', D: 'J', E: 'JJ', F: 'CC', G: 'H', H: 'F', I: 'G' };

// bIndex: for B or G (FAU B/H), which right-margin group the line reaches (1 = first from the text)
export function fau(s, opts = {}) {
  const left = [...s.lm].reverse().concat([s.L]).join('');
  const right = [s.R, ...s.rm].join('');
  const segs = [left, right];
  if (s.cols === 1 && s.med.length) segs.push('010');
  else if (s.layout === '1/2') segs.push('(' + s.med[0].join('') + ')');
  else for (const m of s.med) segs.push(m.join(''));
  const z1 = segs.join('-');

  const topS = s.top.join('') || '0', botS = [...s.bot].reverse().join('') || '0';
  let z2;
  if (!sum(s.top) && !sum(s.bot)) z2 = '0';
  else {
    const m = s.marg || { top: 'A', bot: 'A' };
    if (m.mix) {
      const [outer, inner] = [m.mix[0], m.mix[1]];
      const withLetters = (groups, fromEdge) => {
        const g = fromEdge ? groups : [...groups].reverse();
        return g.map((n, i) => {
          const isOuter = fromEdge ? i === 0 : i === g.length - 1;
          return n + fauLetter(isOuter ? outer : inner, s, opts, true);
        }).join('');
      };
      z2 = `${s.top.length ? withLetters(s.top, true) : '0'}-${s.bot.length ? withLetters(s.bot, false) : '0'}`;
    } else if (m.top === m.bot) {
      z2 = `${topS}-${botS}` + (m.top === 'A' ? '' : ':' + fauLetter(m.top, s, opts, true));
    } else {
      z2 = `${topS}${fauLetter(m.top, s, opts, true)}-${botS}${fauLetter(m.bot, s, opts, true)}`;
    }
  }
  const z3 = s.z3 || '0';
  const z4 = s.ext === '/' ? '0' : (s.z4 || fauLetter(s.ext, s, opts, false));
  return `${z1} / ${z2} / ${z3} / ${z4}`;
}

function fauLetter(leroy, s, opts, marginal) {
  let L = FAU_EXT[leroy] || leroy;
  if ((leroy === 'B' || leroy === 'G') && s.rm.length > 1) {
    const k = marginal ? opts.margReach : opts.rectReach;
    if (k) L += 'abcdefgh'[k - 1];
    else if (leroy === 'B' && marginal) L += 'abcdefgh'[s.rm.length - 1];
  }
  return L;
}

// FAU zones III and IV for the special types that the editor and the catalogue use
export function fauFromCode(code, opts = {}) {
  const d = parse(code);
  const s = decode(d);
  if (!s) return null;
  const z = specialZones(d);
  return fau({ ...s, ...z }, opts);
}

function specialZones(d) {
  const ext = FAU_EXT[d.ext] || d.ext;
  let z3 = null, z4 = null;
  for (const p of d.prefixes) {
    let m;
    if ((m = /^P([A-I]?)(\d)([abcd]?)$/.exec(p))) {
      const n = +m[2], q = m[3];
      let t, b;
      if (q === 'a') [t, b] = [n, 0]; else if (q === 'b') [t, b] = [0, n];
      else if (q === 'c') [t, b] = [Math.ceil(n / 2) + (n % 2 ? 0 : 1), 0], b = n - t;
      else if (q === 'd') { b = Math.ceil(n / 2) + (n % 2 ? 0 : 1); t = n - b; }
      else [t, b] = [n / 2, n / 2];
      z3 = `${t}-${b}` + (m[1] ? ':' + (FAU_EXT[m[1]] || m[1]) : '');
    } else if ((m = /^Q(\d)$/.exec(p))) { const k = +m[1] / 3; z3 = `${k}-${k}-${k}`; }
    else if (p === 'V') { z3 = '1-1' + (d.ext === 'A' ? '' : ':' + ext); z4 = '0'; }
    else if ((m = /^W(\d?)$/.exec(p))) { z3 = Array(+(m[1] || 3)).fill('1').join('-') + (d.ext === 'A' ? '' : ':' + ext); z4 = '0'; }
    else if (p === 'U') z4 = '0';
    else if (p === 'T') z4 = ext + '2';
    else if ((m = /^X(\d?)(?:(a)(\d?))?(?:(b)(\d?))?$/.exec(p))) {
      const n = +(m[1] || 1);
      z4 = ext + '-' + '0'.repeat(n);
      const a = m[2] ? (m[3] ? +m[3] - 1 : 1) : 0, b = m[4] ? (m[5] ? +m[5] - 1 : 1) : 0;
      if (a || b) z3 = `${a}-${b}` + (ext === 'A' ? '' : ':' + ext);
    } else if ((m = /^Y(b?)(\d?)$/.exec(p))) { z4 = '2' + ext + '-0'; if (m[1]) z3 = `0-1:${ext}`; }
    else if ((m = /^Y\+(\d)X$/.exec(p))) { z4 = ['2' + ext + '-0', ...Array(+m[1]).fill(ext + '-0')].join('-'); }
    else if (p === 'Z') z4 = '3' + ext + '-0';
    else if ((m = /^R\((.*)\)$/.exec(p))) {
      const parts = m[1].split('+').map(t => /^(\d*)([A-I])(\d*)$/.exec(t)).filter(Boolean).map(mm => [+(mm[3] || mm[1] || 1), FAU_EXT[mm[2]] || mm[2]]);
      const allOne = parts.every(([k]) => k === 1);
      z4 = parts.map(([k, l]) => (allOne ? '' : k) + l).join('-');
    }
  }
  if (d.ext.length === 2) z4 = FAU_EXT[d.ext[0]] + '-' + FAU_EXT[d.ext[1]];
  return { ...(z3 ? { z3 } : {}), ...(z4 ? { z4 } : {}) };
}

// ---------------------------------------------------------------------------
// Plain-language reading of a code

const EXT_TEXT = {
  A: 'from one edge of the page to the other (or to the prickings)',
  B: 'from the fold to a vertical in the right margin',
  C: 'from the fold to the right justification',
  D: 'between the two justifications',
  E: 'inside each column, not crossing the intercolumn',
  F: 'from the fold to the intercolumn, then from the intercolumn to the right justification',
  G: 'from the left justification to the last marginal vertical on the right',
  H: 'from a marginal vertical on the left to the right justification',
  I: 'from the left justification to the edge (or the prickings)',
};
const MARG_TEXT = {
  A: 'across the whole page', B: 'from the fold to the outermost vertical on the right', C: 'from the fold to the right justification',
  D: 'between the justifications', E: 'inside the columns', G: 'from the left justification to the last marginal vertical', I: 'from the left justification to the right edge',
};
const n2w = n => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] || String(n);
const grpWord = g => ({ 1: 'a simple line', 2: 'a double line', 3: 'a triple line' }[g] || `${g} serrée lines`);

export function explain(code) {
  const d = parse(code);
  const s = decode(d);
  if (!d || !s) return [];
  const out = [];
  const cols = d.layout === '1/2' ? 'a ruling for two columns, written partly at full width' : d.cols === 1 ? 'full page' : `${n2w(d.cols)} columns`;
  out.push(['Layout', cols + '.']);
  const nec = necessaryLines(s);
  out.push(['Verticals', `${n2w(d.v + nec)} in all: ${n2w(nec)} necessary (justifications${s.med.length ? ' and intercolumn' : ''}) plus ${n2w(d.v)} (vertical index ${d.v}).`]);
  const lj = grpWord(s.L), rj = grpWord(s.R);
  out.push(['Justification', `left: ${lj}; right: ${rj}.`]);
  if (s.lm.length) out.push(['Left margin', s.lm.map(grpWord).join(', then ') + ', separate from the justification.']);
  if (s.rm.length) out.push(['Right margin', 'from the text outwards: ' + s.rm.map(grpWord).join(', then ') + '.']);
  if (s.med.length) out.push(['Intercolumn', s.med.map(m => m.map(grpWord).join(' + ')).join('; ') + '.']);
  const top = s.top.reduce((a, b) => a + b, 0), bot = s.bot.reduce((a, b) => a + b, 0);
  if (!d.h) out.push(['Marginal horizontals', 'none.']);
  else {
    const desc = (g, where) => g.length ? `${where}: ` + g.map(grpWord).join(', then ') + ' (from the edge inwards)' : `${where}: none`;
    out.push(['Marginal horizontals', `${n2w(d.h)} (horizontal index ${d.h}). ${desc(s.top, 'Top')}; ${desc(s.bot, 'bottom')}.`]);
    const m = s.marg;
    if (m.mix) out.push(['Their extension', `outermost line across the page, the others ${MARG_TEXT[m.mix[1]]} (special type ${m.mix}).`]);
    else if (m.top !== 'A' || m.bot !== 'A') out.push(['Their extension', m.top === m.bot ? MARG_TEXT[m.top] + '.' : `top ${MARG_TEXT[m.top]}; bottom ${MARG_TEXT[m.bot]}.`]);
  }
  if (d.ext === '/') out.push(['Rectrices', 'none (type U).']);
  else if (d.ext.length === 2) out.push(['Rectrices', `alternating: ${EXT_TEXT[d.ext[0]]}, and ${EXT_TEXT[d.ext[1]]}.`]);
  else out.push(['Rectrices', EXT_TEXT[d.ext] + ` (${d.ext}).`]);
  for (const p of s.special) out.push(['Special type ' + p, specialText(p)]);
  return out;
}

function specialText(p) {
  let m;
  if ((m = /^P([A-I]?)(\d)([abcd]?)$/.exec(p))) {
    const where = { a: 'all at the top', b: 'all at the bottom', c: 'more at the top', d: 'more at the bottom', '': 'shared between top and bottom' }[m[3]];
    return `${n2w(+m[2])} rectrices longer than the others, ${where}` + (m[1] ? `, with extension ${m[1]}` : '') + '.';
  }
  if ((m = /^Q(\d)$/.exec(p))) return `longer rectrices at the top, middle and bottom (${+m[1] / 3} in each place).`;
  if (p === 'T') return 'two rectrices for each line of writing.';
  if (p === 'U') return 'no rectrices.';
  if (p === 'V') return 'only two rectrices, bounding the written area at top and bottom.';
  if ((m = /^W(\d?)$/.exec(p))) return `only ${n2w(+(m[1] || 3))} rectrices (top, bottom and middle).`;
  if ((m = /^X(\d?)(a\d?)?(b\d?)?$/.exec(p))) return `written lines alternate between one on a rectrice and ${n2w(+(m[1] || 1))} without` + (m[2] || m[3] ? `; extra line(s) at the ${[m[2] && 'top', m[3] && 'bottom'].filter(Boolean).join(' and ')}` : '') + '.';
  if (/^Y/.test(p)) return 'pairs of rectrices alternate with lines without rectrice.';
  if (p === 'Z') return 'groups of three rectrices alternate with lines without rectrice.';
  if (/^R/.test(p)) return 'rectrices of different extension alternate regularly.';
  return '';
}
