"""Measure the ruling lines in one drawing of the répertoire (binary crop that includes the page frame).

measure(ink) returns the vertical lines (x, width, extent), the horizontal lines (y, thickness, segments)
and the crop size. validate_drawings.py compares them with the lines decoded from the printed code.
"""
import cv2, numpy as np

def runs(mask):
    d = np.diff(np.concatenate([[0], mask.astype(np.int8), [0]]))
    return list(zip(np.where(d == 1)[0].tolist(), np.where(d == -1)[0].tolist()))

def measure(ink):
    H, W = ink.shape
    # vertical lines: long vertical strokes
    vk = cv2.morphologyEx(ink, cv2.MORPH_OPEN, np.ones((int(H * 0.35), 1), np.uint8))
    vcol = vk.sum(axis=0) > 0
    verts = []
    for a, b in runs(vcol):
        ys = np.where(vk[:, a:b].any(axis=1))[0]
        verts.append({'x': (a + b - 1) / 2, 'w': b - a, 'y0': int(ys.min()), 'y1': int(ys.max())})
    # horizontal lines: strokes at least 18 px long
    hk = cv2.morphologyEx(ink, cv2.MORPH_OPEN, np.ones((1, 18), np.uint8))
    hrow = hk.sum(axis=1) > 0
    hors = []
    for a, b in runs(hrow):
        band = hk[a:b].any(axis=0)
        band = cv2.morphologyEx(band.astype(np.uint8)[None, :], cv2.MORPH_CLOSE,
                                np.ones((1, 9), np.uint8))[0] > 0
        segs = [(s, e - 1) for s, e in runs(band) if e - s >= 18]
        if segs:
            hors.append({'y': (a + b - 1) / 2, 'h': b - a, 'segs': segs})
    return verts, hors, (W, H)
