"""Check every catalogue drawing against the structure decoded from its code."""
import os, sys, json, collections
import numpy as np

# WORK holds cells_measured.json and corr_cells.json made by extract_cells.py and measure.py
WORK = sys.argv[1] if len(sys.argv) > 1 else 'work'
sys.path.insert(0, os.path.dirname(__file__))
from leroy_codes import parse, decode_verticals, decode_horizontals

cells = json.load(open(os.path.join(WORK, 'cells_measured.json'))) + json.load(open(os.path.join(WORK, 'corr_cells.json')))

def vgroups(x, th):
    W = x['size'][0]; gs = []; last = None
    for v in [v for v in x['verts'] if 6 < v['x'] < W - 6 and v['w'] > 2]:
        n = 1 if v['w'] < 8 else (2 if v['w'] < 16 else 3)
        if last is not None and v['x'] - last <= th:
            gs[-1]['n'] += n; gs[-1]['xs'].append(v['x'])
        else:
            gs.append({'n': n, 'xs': [v['x']]})
        last = v['x']
    return gs

def roles(gs, ntext):
    gaps = [(gs[i + 1]['xs'][0] - gs[i]['xs'][-1], i) for i in range(len(gs) - 1)]
    big = sorted(sorted(gaps, reverse=True)[:ntext], key=lambda t: t[1])
    i0 = big[0][1]; i1 = big[-1][1] + 1
    return gs[:i0][::-1], gs[i0], gs[i0 + 1:i1], gs[i1], gs[i1 + 1:]

def shape(r):
    lm, L, med, R, rm = r
    return [g['n'] for g in lm], L['n'], [g['n'] for g in med], R['n'], [g['n'] for g in rm]

def ntext_of(d, exp):
    if not exp[2]: return 1
    cols = 2 if d['layout'] == '1/2' else d['cols']
    return cols if cols > 1 else 2

def check_vert(x, d):
    exp = decode_verticals(d)
    if exp is None: return 'no decode', None
    for th in (10, 7.5):
        gs = vgroups(x, th)
        if len(gs) < 2: continue
        r = roles(gs, ntext_of(d, exp))
        if tuple(shape(r)) == tuple(exp): return 'ok', r
    return 'mismatch %s' % (shape(roles(vgroups(x, 10), ntext_of(d, exp))),), None

def hlines(x):
    W, H = x['size']; out = []
    for h in x['hors']:
        if not (6 < h['y'] < H - 6): continue
        n = 1 if h['h'] < 9 else 2
        out += [(h['y'], min(s[0] for s in h['segs']), max(s[1] for s in h['segs']), h['segs'])] * n
    return out

def grp(ys, th):
    g = []
    for k, y in enumerate(ys):
        if k and abs(y - ys[k - 1]) <= th: g[-1] += 1
        else: g.append(1)
    return g

def gmatch(ys, want):
    return grp(ys, 10.5) == want or grp(ys, 16.5) == want

def split_h(x, d, exp):
    L = hlines(x); T, B = exp; nT, nB = sum(T), sum(B)
    if d['ext'] == '/':
        if len(L) != nT + nB: return 'U type: %d lines' % len(L), None
    elif len(L) < nT + nB + 2: return 'too few lines', None
    top = L[:nT]; bot = L[len(L) - nB:]; mid = L[nT:len(L) - nB]
    if not gmatch([l[0] for l in top], T): return 'top groups %s' % grp([l[0] for l in top], 10.5), None
    if not gmatch([l[0] for l in bot][::-1], B): return 'bottom groups %s' % grp([l[0] for l in bot][::-1], 10.5), None
    special_rect = set(''.join(d['prefixes'])) & set('TUVWXYZ')
    ys = [l[0] for l in mid]; gaps = np.diff(ys)
    if len(gaps) and not special_rect:
        s = np.median(gaps)
        for g in gaps:
            k = round(g / s)
            if k < 1 or abs(g - k * s) > max(4, 0.2 * s): return 'rectrice spacing %.0f vs %.0f' % (g, s), None
    return 'ok', (top, mid, bot)

def check_horiz(x, d):
    exp = decode_horizontals(d)
    if exp is None: return 'no decode', None
    r, parts = split_h(x, d, exp)
    if r != 'ok' and set(d['hidx']) & set('cd') and len(exp[0]) <= 1 and len(exp[1]) <= 1:
        h = d['h']
        for big in range(h // 2 + 1, h + 1):
            t, b = (big, h - big) if 'c' in d['hidx'] else (h - big, big)
            r2, p2 = split_h(x, d, ([t] if t else [], [b] if b else []))
            if r2 == 'ok': return 'ok (split %d+%d)' % (t, b), p2
    return r, parts

def where(xpos, W, vr, tol=9):
    """Locate the vertical a horizontal line ends on."""
    if xpos <= tol or xpos >= W - 1 - tol: return ('edge',)
    lm, L, med, R, rm = vr
    def hit(g):
        dd = [abs(xpos - xx) for xx in g['xs']]
        k = min(range(len(dd)), key=dd.__getitem__)
        return k if dd[k] <= tol else None
    if hit(L) is not None: return ('LJ',)
    k = hit(R)
    if k is not None: return ('RJ', k, len(R['xs']), bool(rm))
    for i, g in enumerate(rm):
        if hit(g) is not None: return ('RM', i == len(rm) - 1)
    for g in lm:
        if hit(g) is not None: return ('LM',)
    for i, g in enumerate(med):
        if hit(g) is not None: return ('MED',)
    return ('?',)

def extent_letters(segs, W, vr, cols):
    """Set of extension letters compatible with one measured line."""
    a, b = where(segs[0][0], W, vr), where(segs[-1][1], W, vr)
    out = set()
    if len(segs) >= 2 and cols >= 2 and where(segs[0][1], W, vr)[0] == 'MED' and where(segs[-1][0], W, vr)[0] == 'MED':
        if a[0] == 'LJ' and b[0] == 'RJ': out.add('E')
        if a[0] == 'edge' and b[0] == 'RJ': out.add('F')
        return out
    outer_j = b[0] == 'RJ' and b[1] >= 1 and not b[3]   # outer line of a multiple justification, no margin lines
    outermost = (b[0] == 'RM' and b[1]) or (b[0] == 'RJ' and b[1] == b[2] - 1 and not b[3])
    if a[0] == 'edge':
        if b[0] == 'edge': out |= {'A', 'I'}
        if b[0] == 'RJ': out.add('C')
        if b[0] == 'RM' or outer_j or outermost: out.add('B')
    if a[0] == 'LJ':
        if b[0] == 'RJ': out.add('D')
        if outermost: out.add('G')
        if b[0] == 'edge': out.add('I')
    if a[0] == 'LM' and b[0] == 'RJ': out.add('H')
    return out

def merge_segs(segs, gap=12):
    segs = sorted(segs); out = [list(segs[0])]
    for s, e in segs[1:]:
        if s - out[-1][1] <= gap: out[-1][1] = max(out[-1][1], e)
        else: out.append([s, e])
    return out

def check_ext(x, d, vr, parts):
    W = x['size'][0]; cols = 2 if d['layout'] == '1/2' else d['cols']
    top, mid, bot = parts
    res = {}
    pre = d['prefixes']
    if mid and d['ext'] != '/' and not any(p.startswith('R') for p in pre) and len(d['ext']) == 1:
        sets = [extent_letters(merge_segs(l[3]), W, vr, cols) for l in mid]
        if any(p[0] in 'PQ' for p in pre):
            # P types: some rectrices are longer; the code letter is that of the ordinary ones
            n_ok = sum(d['ext'] in s_ for s_ in sets)
            res['rect_ok'] = n_ok >= 1
        else:
            n_ok = sum(d['ext'] in s_ for s_ in sets)
            res['rect_ok'] = n_ok >= 0.8 * len(sets)
        res['rect'] = collections.Counter(''.join(sorted(s_)) for s_ in sets).most_common(1)[0][0]
    # marginal horizontals: normal types run edge to edge; special prefixes B, C, D, E, G, I change that,
    # Ba / Cb style prefixes restrict the change to the top (a) or bottom (b) margin, AB / AC mix two
    marg_pre = [p for p in pre if p[0] in 'ABCDEGI' and p not in ('AB', 'AC') and (len(p) == 1 or p[1:] in ('a', 'b', 'C'))]
    mix = [p for p in pre if p in ('AB', 'AC')]
    def want_for(where_):
        if mix: return set(mix[0])
        for p in marg_pre:
            if len(p) == 1 or p[1:] == where_ or p == 'BC': return set(p[:2] if p == 'BC' else p[0])
        return {'A'}
    bad = []
    for where_, ls in (('a', top), ('b', bot)):
        w = want_for(where_)
        for l in ls:
            got = extent_letters(merge_segs(l[3]), W, vr, cols)
            if not (got & w): bad.append((where_, ''.join(sorted(got)) or '?'))
    if top or bot:
        res['marg_ok'] = not bad
        if bad: res['marg_bad'] = bad
    return res

out = []
stat = collections.Counter()
for x in cells:
    if 'superseded' in x: continue
    try: d = parse(x['code'])
    except ValueError:
        out.append({'page': x['page'], 'pos': x['pos'], 'code': x['code'], 'parse': False}); stat['parse fail'] += 1; continue
    v, vr = check_vert(x, d)
    h, parts = check_horiz(x, d)
    e = check_ext(x, d, vr, parts) if (vr and parts) else {}
    rec = {'page': x['page'], 'pos': x['pos'], 'code': x['code'], 'vert': v, 'horiz': h, **e}
    out.append(rec)
    stat['vert ok' if v == 'ok' else 'vert BAD'] += 1
    stat['horiz ok' if h.startswith('ok') else 'horiz BAD'] += 1
    if 'rect_ok' in e: stat['rect ext ok' if e['rect_ok'] else 'rect ext BAD'] += 1
    if 'marg_ok' in e: stat['marg ext ok' if e['marg_ok'] else 'marg ext BAD'] += 1
json.dump(out, open(os.path.join(WORK, 'validation.json'), 'w'), indent=0)
print(dict(stat))
if len(sys.argv) > 2:
    key = sys.argv[2]
    for r in out:
        if r.get(key) is False: print(r)
