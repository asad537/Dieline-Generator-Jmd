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

## Unverified

No live Pacdora sweep was available for this pass: material/flute greyed
states (locally flutes to A on, multiwall greyed; white/kraft/art on),
alternate-stock and edited-thickness geometry, inner/outer size modes,
Pacdora flap Details bounds, and the 3D open/close visual comparison remain
unverified. Do not mark 311030 as matched in the audit lists until those are
compared per `docs/pacdora-parity.md`.
