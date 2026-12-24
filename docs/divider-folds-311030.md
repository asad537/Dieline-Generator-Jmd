# Inserts/Dividers Folds (Pacdora 311030)

- Local slug: `custom-dimensions-inserts-dividers-folds`; style: `divider-folds`.
- Default: 202 × 154 × 52 mm, B-flute corrugated, 3 mm board, crease to crease.
- Source: downloaded Pacdora DXF `inserts_dividers_folds_202_154_52_mm.dxf`
  (2026-12-24). Normalized measurements are kept in
  `resources/js/lib/dieline/reference/divider-folds-311030.json`; regression
  checks are in `resources/js/lib/dieline/dividerFolds311030.test.ts`.

## Measured geometry

Sheet 516 × 258 mm; bleed 5 mm (526 × 268 mm with a 20 mm wide notch whose
floor sits 48.5 mm from the sheet edge — the bleed does not wrap the tie
straps). Two 202 × 154 bases are joined by a central strip: 52 × 151 wall,
8 mm centre band, 52 × 151 wall. Front/back walls are 52 deep, run 2 mm past
the base crease, then 39 mm corner flaps; a 30 × 3 mm tie strap (r1.5
rounded ends, no crease) joins the corner flaps on each side. Twelve fold
lines exactly as in the DXF.

Folded locally, the central strip turns back on itself into a double divider
wall and the two bases form two trays sharing it (396 × 154 mm footprint,
52 mm tall), corner flaps wrapping the divider ends and straps tying them.

## Parametric sizes (DXFs sess-1338815756, B-flute)

| Box (L × W × D) | Sheet | Corner flap | Tie strap |
| --- | --- | --- | --- |
| 121.2 × 92.4 × 31.2 | 312.8 × 154.8 | 23 | 20.4 × 3 |
| 202 × 154 × 52 | 516 × 258 | 39 | 30 × 3 |
| 303 × 231 × 78 | 770 × 387 | 58 | 44 × 3 |

Sheet is `2L + 2D + band` by `W + 2D`; the corner flap is `floor(3D/4)`
(23.4/39/58.5 floored) and the strap takes the remainder
`2D + band − 2·overhang − 2·corner`. Band (8 on B), overhang (2), strap
thickness/inset (1.5) and bleed (5, notch included) are size-constant.
Flap bounds: corner min 5, max `D + band/2 − overhang − 6` (27.2/48/74 at
the three sizes) so at least 12 mm of strap remains; band min 2, max
`min(30, W/4)` but never below its flute default; bleed 0–15, and a bleed
at least half the strap closes the bleed notch. The three DXF sizes scale
proportionally, so the `3D/4` basis is the clean fit — a size changing only
one dimension has not been measured.

## Unverified

No live Pacdora sweep was available for this pass: material/flute greyed
states (locally flutes to A on, multiwall greyed; white/kraft/art on),
alternate-stock and edited-thickness geometry, non-proportional custom
sizes, inner/outer size modes,
Pacdora flap Details bounds, and the 3D open/close visual comparison remain
unverified. Do not mark 311030 as matched in the audit lists until those are
compared per `docs/pacdora-parity.md`.
