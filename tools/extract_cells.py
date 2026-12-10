"""Find every drawing on the scanned pages of the répertoire and OCR its printed code.

Usage: python extract_cells.py WORK
WORK/img must hold the page images made with `pdfimages -png -f 37 -l 67 book.pdf WORK/img/a`
and `pdfimages -png -f 227 -l 266 book.pdf WORK/img/b` (the book itself is not part of this repository).
Labels were then corrected by hand and with the manuscript records; see README.
"""
import cv2, glob, numpy as np, os, re, json, sys, pytesseract
WORK = sys.argv[1] if len(sys.argv) > 1 else 'work'
from concurrent.futures import ProcessPoolExecutor
def pages():
    out=[]
    for f in sorted(glob.glob(os.path.join(WORK, 'img', '[ab]-*.png'))):
        m=re.match(r'.*/(a|b)-(\d+)\.png',f); pg=(36 if m.group(1)=='a' else 226)+int(m.group(2))
        if (40<=pg<=67) or (230<=pg<=266): out.append((pg,f))
    return out
def do(args):
    pg,f=args
    im=cv2.imread(f,0); ink=(im<128).astype(np.uint8)
    n,lab,st,_=cv2.connectedComponentsWithStats(ink,8)
    cells=[tuple(int(v) for v in s[:4]) for s in st[1:] if s[2]>150 and s[3]>250 and s[2]<700]
    cells.sort(key=lambda c:(round(c[1]/200),c[0]))
    res=[]
    for i,(x,y,w,h) in enumerate(cells):
        lab=im[y+h+8:y+h+105, max(0,x-60):x+w+60]
        lab=cv2.copyMakeBorder(lab,20,20,20,20,cv2.BORDER_CONSTANT,value=255)
        txt=pytesseract.image_to_string(lab,config='--psm 7 -c tessedit_char_whitelist="0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz()+-/ "').strip()
        res.append({'page_pdf':pg,'page':pg-1,'kind':'normal' if pg<100 else 'special','pos':i+1,'bbox':[x,y,w,h],'ocr':txt})
    return res
if __name__=='__main__':
    with ProcessPoolExecutor(4) as ex: allr=[r for rs in ex.map(do,pages()) for r in rs]
    json.dump(allr,open(os.path.join(WORK, 'cells.json'),'w'),indent=0)
    print(len(allr))
