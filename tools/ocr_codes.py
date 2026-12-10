"""Normalisation of OCR readings of the printed codes (O/0, l/1/I confusions, prefix first)."""
import re
CODE = re.compile(r'^(?:(?P<sp>[A-Z][A-Za-z0-9()+\-]*)\s+)?(?P<v>\d)(?P<h>\d{1,2})(?P<e>[A-I]{1,2}|/)(?P<l>\d(?:/\d)?)(?P<i>(?:[a-gm-tx]|\([a-z0-9]\))*)$')
def norm(s):
    s = re.sub(r'\s+', ' ', s.strip().replace('|', '1'))
    parts = s.split(' ')
    # A leading token of letters is a special-type prefix: try it first, so that
    # 'D 01C1a' is never read as '001C1a'.
    order = list(range(1, len(parts))) + [0] if re.match(r'^[A-Z]', parts[0]) and len(parts) > 1 else range(len(parts))
    for k in order:
        sp = ' '.join(parts[:k]) or None
        core = ''.join(parts[k:])
        m = re.match(r'^([0-9OoIlDQ]{2,3})([A-I]{1,2}|/)([0-9IliL!t])(/[0-9Il])?(.*)$', core)
        if not m:
            continue
        d, e, l, l2, i = m.groups()
        d = d.translate(str.maketrans('OoIlDQ', '001100'))
        l = l.translate(str.maketrans('IliL!t', '111111'))
        l2 = (l2 or '').translate(str.maketrans('Il', '11'))
        # indices: protect parentheses, map 0/O to o, drop stray 1/l/I/i
        out, depth = '', 0
        for ch in i:
            if ch == '(':
                depth += 1; out += ch
            elif ch == ')':
                depth -= 1; out += ch
            elif depth:
                out += ch
            elif ch in '0O':
                out += 'o'
            elif ch in '1lIi':
                continue
            else:
                out += ch
        if sp:
            sp = sp.replace('l', '1') if re.fullmatch(r'[A-Z]+[l]+[a-z]*', sp) else sp
        code = (sp + ' ' if sp else '') + d + e + l + l2 + out
        if CODE.match(code):
            return code
    return None
