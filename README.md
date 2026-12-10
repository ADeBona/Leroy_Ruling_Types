# Leroy ruling types

A website for the ruling types of Greek parchment manuscripts in the codification of J. Leroy and J.-H. Sautel.

**Site:** https://adebona.github.io/Leroy_Ruling_Types/

![The Build view: every possible ruling line is drawn faintly; the ruled ones give the code 45C1cfgs](docs/build.png)

## What it does

- **Build.** A page shows, faintly, every place where a line can be ruled: justifications, marginal verticals, intercolumn, marginal horizontals. Select the lines you see in a digitised manuscript and set how far the rectrices and the marginal horizontals run. The site writes the Leroy code as you go. It also says whether the type is in the répertoire, where (page, number of manuscripts) and which types are nearest. When an arrangement has no Leroy code, it explains why.
- **Check a code.** Type a code such as `44C2s` or `K 34C2`. The site checks it against the rules of the codification, reads it in plain words and draws it.
- **Répertoire.** All 1052 types, with a drawing generated from each code, the page of the répertoire, the number of manuscripts, the concordance with Lake and the reference to Leroy 1977.
- **Other notations.** Every code is converted into D. Muzerelle's *formule analytique universelle*. For the types of the répertoire, Muzerelle's own published reading is shown, and the formula derived from the code is shown next to it when the two differ.

The site is static (HTML, CSS and JavaScript modules, no build step) and runs entirely in the browser.

| Check a code | Répertoire |
|---|---|
| ![Check view for K 34C2](docs/check.png) | ![The répertoire grid](docs/repertoire.png) |

## How the codes were verified

1. **Catalogue.** Every drawing of the répertoire (pp. 39–68 and 229–265) was located on the scanned pages. Its printed code was read with OCR, then corrected by hand and cross-checked with the manuscript records. The corrigenda of March 1996 were applied: 5 code corrections, 3 replacement drawings, 5 added drawings.
2. **Rules as a program.** The codification of pp. 17–29 is implemented in [`site/leroy.js`](site/leroy.js). It turns a code into its lines and back, and checks a code for errors. [`tools/leroy_codes.py`](tools/leroy_codes.py) is the same decoding in Python.
3. **Drawings against codes.** [`tools/measure.py`](tools/measure.py) measures the lines in each drawing. [`tools/validate_drawings.py`](tools/validate_drawings.py) compares them with the lines decoded from the printed code: number and grouping of verticals, distribution and grouping of marginal horizontals, extension of rectrices and of marginal horizontals. Of the 1004 drawings available, 988 agree in every respect. The result for each type is in [`data/drawing_check.json`](data/drawing_check.json).
4. **Independent check.** Muzerelle published a reading of every type in his notation (IRHT, 2005). Converted with the same program, the codes agree with his reading for 1004 of the 1051 types. In the other cases the formula depends on details that a Leroy code does not record, such as which marginal line rectrices of extension B reach. His table also gives the codes of the 48 types whose drawing pages (65–66 and 246) were missing from the copy used here.
5. **Tests.** [`tests/test_leroy.mjs`](tests/test_leroy.mjs) runs every code of the répertoire through decoding, encoding and the checker on each push.

Some rules are not stated in the introduction of the répertoire and follow from the drawings:

- justification lines are doubled only when the lines left after the indices allow it;
- with p, q or x the other justification is doubled if one line remains; with o it stays simple;
- B and G may end on the outer line of a doubled or tripled justification when there is no marginal line (20B1, 34G2q);
- the prefixes Ba, Ca and Cb restrict the extension to the top (a) or bottom (b) margin;
- c and d give a difference of one or two lines only "in general" (220A2ds has 8 lines at the top and 12 at the bottom).

## Errors found in the répertoire

Printed labels to be read differently:

| Page | Printed | Read | Evidence |
|---|---|---|---|
| 52 | 32E2b | 31E2b | one bottom marginal line in the drawing; alphabetical position between 31D2b and 32A1; record header |
| 263 | XB 20D1 | Xb 20D1 | position in the Xb series; record header |
| 263 | XB 20D2 | Xb 20D2 | position in the Xb series; record header |

Drawings that do not match their code. In each case the manuscript records confirm the code, so the site uses the code:

| Page | Type | Drawing |
|---|---|---|
| 49 | 23D2do | rectrices start at the left edge (as C), code D |
| 54 | 33B2d | rectrices stop at the right justification (as C), code B |
| 55 | 34D2n | rectrices start at the left edge (as C), code D |
| 56 | 35C1df | the right justification double is drawn with a wide gap |
| 59 | 42D1 | two central verticals that the code does not count |
| 68 | 611D2d | rectrices start at the left edge (as C), code D; marginal horizontals stop at the outermost vertical |
| 68 | 84A2 | one marginal horizontal per margin, the code says four in all |
| 229 | B 12E2 | rectrices run from the left edge across the intercolumn (as C), code E |
| 231 | B 46C1s | two central verticals that the code does not count |
| 233 | C 12D1n | rectrices start at the left edge (as C), code D |
| 239 | D 32D1a | two central verticals that the code does not count |
| 239 | D 33D1c | two central verticals that the code does not count |
| 253 | P6 00D1 | the shorter rectrices start at the left edge, code D |
| 259 | X 11D1bm | rectrices start at the left edge (as C), code D |
| 260 | X 32C2b | left justification drawn simple, the code implies it doubled |
| 261 | X 43C2c | rectrices start at the left justification (as D), code C |

Muzerelle flags several of the same types in his table (611D2d, 34D2n, 33B2d).

## Data

- [`data/catalogue.json`](data/catalogue.json): the 1052 types with page, position on the page, corrigenda, errata, the result of the drawing check and, where available, Muzerelle's formula, the Lake reference, the Leroy 1977 reference and the number of manuscripts.
- [`site/data/types.json`](site/data/types.json): the same, compact, as loaded by the site.

No page, drawing or record of the book is included. Every drawing on the site is generated from the code.

## Run locally

```bash
cd site
python3 -m http.server 8000
# open http://localhost:8000
```

Tests (Node 18 or later):

```bash
node tests/test_leroy.mjs
```

The scripts in `tools/` need a scan of the répertoire, which is not part of this repository.

## Sources

- J.-H. Sautel, *Répertoire de réglures dans les manuscrits grecs sur parchemin. Base de données établie par Jacques-Hubert Sautel à l'aide du fichier Leroy et des catalogues récents*, Turnhout, Brepols, 1995 (Bibliologia, 13), with the corrigenda of March 1996.
- J. Leroy, *Les types de réglure des manuscrits grecs*, Paris, CNRS, 1977.
- K. and S. Lake, *Dated Greek minuscule manuscripts to the year 1200*, Indices, Boston, 1945.
- D. Muzerelle, "Pour décrire les schémas de réglure. Une méthode de notation symbolique applicable aux manuscrits latins (et autres)", *Quinio* 1 (1999), p. 123–170.
- D. Muzerelle, *Analyse des types de réglure de manuscrits grecs encodés selon le système Leroy* and *Présentation critique du « système Leroy »*, IRHT, 2005, https://gazlimed.org/muzerelle/. The formulas, Lake and Leroy 1977 references and manuscript counts in `data/` come from this table; please cite it when you use them.

## Licence

Code: MIT, see [LICENSE](LICENSE). Fonts: GFS Didot and Gentium Book Plus, SIL Open Font License (`site/fonts`).

## Citation

If you use the site or the data, please cite the répertoire for the types and this repository for the tool; see [CITATION.cff](CITATION.cff).
