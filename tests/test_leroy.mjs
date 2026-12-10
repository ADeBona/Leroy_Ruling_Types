import fs from 'node:fs';
import { parse, decode, encode, check, fauFromCode } from '../site/leroy.js';
const types = JSON.parse(fs.readFileSync(new URL('../data/catalogue.json', import.meta.url)));
const py = fs.existsSync('/tmp/py_struct.json') ? JSON.parse(fs.readFileSync('/tmp/py_struct.json')) : null;
let fails = { parity: [], roundtrip: [], check: [], fau: [] };
const J = JSON.stringify;
for (const t of types) {
  const s = decode(t.code);
  if (!s) { fails.parity.push([t.code, 'no decode']); continue; }
  if (py) {
    const p = py[t.code];
    if (J(p.lm) !== J(s.lm) || p.L !== s.L || p.R !== s.R || J(p.rm) !== J(s.rm) || J(p.medflat) !== J(s.med.flat()) || J(p.top) !== J(s.top) || J(p.bot) !== J(s.bot)) fails.parity.push([t.code, J(p), J(s)]);
  }
  const e = encode(s);
  if (!e.code) fails.roundtrip.push([t.code, e.errors.join(' | ')]);
  else {
    const s2 = decode(e.code);
    const same = s2 && ['lm', 'L', 'med', 'R', 'rm', 'top', 'bot', 'ext', 'marg', 'special'].every(k => J(s[k]) === J(s2[k]));
    if (!same) fails.roundtrip.push([t.code, '->', e.code]);
    else if (e.code !== t.code) fails.roundtrip.push([t.code, 'same structure, written', e.code]);
  }
  const c = check(t.code);
  if (!c.ok) fails.check.push([t.code, c.errors.join(' | ')]);
  if (t.muzerelle) {
    const mine = fauFromCode(t.code);
    const norm = x => (x || '').replace(/\s+/g, '').replace(/!/g, '');
    if (norm(mine) !== norm(t.muzerelle.fau)) fails.fau.push([t.code, mine, t.muzerelle.fau]);
  }
}
for (const [k, v] of Object.entries(fails)) {
  console.log(`\n== ${k}: ${v.length}`);
  for (const x of v.slice(0, Number(process.env.N || 400))) console.log('  ', x.join('  '));
}
// structural failures are errors; equivalent shorter forms (30C1mo / 30C1m) and
// formula differences that depend on the drawings are reported only
const hard = fails.parity.length + fails.check.length + fails.roundtrip.filter(r => r[1] !== 'same structure, written').length;
console.log(`\n${types.length} types, ${hard} structural failures`);
process.exit(hard ? 1 : 0);
