"""Reference implementation in Python of the decoding used by site/leroy.js (kept in step by tests/test_leroy.mjs)."""
import re

CODE = re.compile(r'^(?:(?P<prefix>\S+) )?(?P<v>\d)(?P<h>\d{1,2})(?P<ext>[A-I]{1,2}|/)(?P<layout>\d(?:/\d)?)(?P<idx>(?:[a-gm-tx]|\([a-z0-9]+\))*)$')

def parse(code):
    m = CODE.match(code)
    if not m:
        raise ValueError(code)
    d = m.groupdict()
    d['v'] = int(d['v']); d['h'] = int(d['h'])
    idx = re.sub(r'\([^)]*\)', '', d['idx'])
    d['hidx'] = [c for c in idx if c in 'abcdefg']
    d['vidx'] = [c for c in idx if c in 'mnopqrstx']
    d['prefixes'] = d['prefix'].split('-') if d['prefix'] else []
    d['cols'] = int(d['layout'][0])
    return d

def decode_verticals(d):
    """Return (left_margin_groups, left_J, median_groups, right_J, right_margin_groups).
    Margin group lists run from the text block outwards; numbers are counts of serrée lines."""
    v, vi = d['v'], set(d['vidx'])
    cols = 2 if d['layout'] == '1/2' else d['cols']
    J = 'J' in d['prefixes']; K = 'K' in d['prefixes']
    # median margin (necessary lines, not counted in the vertical index)
    if cols == 1:
        med = [1] if J else []
    else:
        side = 2 if K else 1
        med = ([side, 1, side] if J else [side, side]) * (cols - 1)
    L = 3 if 'p' in vi else 2 if ('m' in vi or 'x' in vi) else 1 if 'n' in vi else None
    R = 3 if 'q' in vi else 2 if 'n' in vi else 1 if ('m' in vi or 'o' in vi) else None
    lm = [1] if 'x' in vi else []
    rm = []
    if 'o' in vi: rm.append(2)
    if 'r' in vi: rm.append(3)
    if 's' in vi: rm += [1, 1]
    if 't' in vi: rm += [1, 2]
    r = v - sum(lm) - sum(rm) - ((L or 1) - 1) - ((R or 1) - 1)
    # with no justification index, both justification lines are doubled when two lines allow it
    if L is None and R is None and r >= 2:
        r -= 2
        L = R = 2
    elif (L is None) != (R is None) and 'o' not in vi and r >= 1:
        # one side fixed by p, q or x: the other justification line is doubled
        r -= 1
        L = L or 2; R = R or 2
    L = L or 1; R = R or 1
    if r < 0:
        return None
    rm += [2] * (r // 2) + [1] * (r % 2)
    return lm, L, med, R, rm


def decode_horizontals(d):
    """Return (top_groups, bottom_groups), each listed from the page edge towards the centre."""
    h = d['h']
    raw = d['idx']
    # letters with optional parenthesised qualifier, e.g. d(6), g(b)
    toks = re.findall(r'([a-gm-tx])(?:\(([a-z0-9]+)\))?', raw)
    dist = [(c, q) for c, q in toks if c in 'abcd']
    grp = [(c, q) for c, q in toks if c in 'efg']
    top = bot = None
    for c, q in dist:
        if c == 'a': top, bot = h, 0
        elif c == 'b': top, bot = 0, h
        elif c in 'cd':
            if q.isdigit():
                big = int(q)
            else:
                big = (h + 1) // 2 if h % 2 else h // 2 + 1
            top, bot = (big, h - big) if c == 'c' else (h - big, big)
    if top is None:
        if h % 2:
            return None
        top = bot = h // 2
    def shape(n, letter):
        if n == 0: return []
        if letter == 'e' and n == 3: return [2, 1]
        if letter == 'f' and n == 3: return [1, 2]
        if letter == 'g' and n == 2: return [1, 1]
        if letter == 'g' and n == 4: return [2, 2]
        return None if letter else [n]
    T = B = None
    if len(grp) >= 2:
        T, B = shape(top, grp[0][0]), shape(bot, grp[1][0])
    elif len(grp) == 1:
        c, q = grp[0]
        if q in ('a', 'b'):
            T = shape(top, c if q == 'a' else None); B = shape(bot, c if q == 'b' else None)
        else:
            T = shape(top, c) or shape(top, None) if top else []
            B = shape(bot, c) or shape(bot, None) if bot else []
            # a letter must apply to at least one margin
            if shape(top, c) is None and shape(bot, c) is None:
                return None
    else:
        T, B = shape(top, None), shape(bot, None)
    if T is None or B is None:
        return None
    return T, B
