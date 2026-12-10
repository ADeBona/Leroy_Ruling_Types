# Tools used to build and verify the catalogue

These scripts need a scan of Sautel's répertoire, which is not part of this repository.

1. `extract_cells.py WORK` finds every drawing on the page images in `WORK/img` and reads its printed code with Tesseract. `ocr_codes.py` normalises the readings. The labels were then corrected by hand and checked against the manuscript records and the alphabetical order of each page.
2. `measure.py` measures the vertical and horizontal lines of one drawing.
3. `validate_drawings.py WORK` decodes each code with `leroy_codes.py` and compares the result with the measured lines. It writes `WORK/validation.json`; the summary for each type is in `data/drawing_check.json`.

`leroy_codes.py` is the Python version of the decoding in `site/leroy.js`; the CI checks that both agree on every type.
