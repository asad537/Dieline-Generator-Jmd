# Pacdora 150083 — Flip top rectangle packaging box

Local slug/style: `flip-top-rectangle-150083`. Generator:
`resources/js/lib/dieline/styles/flip-top-rectangle-150083.ts`.
Test: `resources/js/lib/dieline/flipTopRectangle150083.test.ts`.

## Measured evidence (2026-12-24)

- Source DXF (factory default): Manufacture 150 x 150 x 80 mm, 350g white
  board, thickness 0.5 mm, layers `cuts`/`folds`/`bleeds`, units mm.
  Saved as
  `resources/js/fixtures/dielines/flip-top-rectangle-150083-150x150x80-white-350g-0.5mm-reference.dxf`.
- Cut bounds 310 x 487.5 mm; bleed 3 mm (exact DXF bleed contour, spline
  corners included, in `resources/js/lib/dieline/reference/bleed-150083-3mm.json`).
- Layout: 150 x 150 base, four 80 mm walls, corner gussets reaching
  19*sqrt(2) = 26.870 mm sideways split by a 38 mm diagonal crease, outer
  corners r9; hinged lid 151 mm wide (L+2t) by 150.5 mm (W+t), double side
  walls 27 mm deep with 26.25 mm return flaps locking by a 28.5 x 58 mm tab
  through a 62 mm slit 1 mm (2t) inside each lid edge; 27 mm front tuck flap
  with 27.5 x 26 mm corner wings.
- Verification: `compareDielineDxf` at 0.02 mm tolerance reports sampled
  match on cut, crease and bleed layers at the default (test above).
- Corrugated DXFs (signed-in Pacdora, 2026-12-24): three downloads, of
  which two were geometry-identical F sheets and one N. Identified from
  geometry, not download order: N (t = 1) lock-slit inset 2 mm, F (t = 1.2)
  inset 2.5 mm. Saved as `...-corrugated-n-1mm-reference.dxf` and
  `...-corrugated-f-1.2mm-reference.dxf`. Both cut 310 x 488 mm, bleed
  5 mm (identical bleed contour on N and F, stored in
  `reference/bleed-150083-5mm.json`); E/B/C/BE/A and multiwall are greyed
  on Pacdora, only N/F/Custom corrugated enabled.
- Corrugated allowances do not scale with t: lid crease stays 0.5 mm
  outside the base edge, lid side wall 27 mm, return flap 25.5 mm, lock
  tab end fixed (tab 28.5 mm), wing 28 mm; hinge/chamfer allowance caps
  at 1 mm (lid 151 mm long on both flutes, hence 488 mm sheet); only the
  slit inset moves (1 / 2 / 2.5 mm at t = 0.5 / 1 / 1.2, crease gap
  31 / 32 / 32.5 mm half-length). Generator interpolates piecewise
  between the three measured thicknesses.
- Verification: N and F DXF cut/crease/bleed sampled match at 0.02 mm;
  SVG/PDF/DXF exports carry the 310 x 488 design area with 5 mm bleed;
  thickness ranges N 0.8-1, F 1-1.2, custom corrugated 0.8-1.2 editable.

## Parametric sizes (2026-12-24)

Pacdora DXFs at 90 x 90 x 48 and 225 x 225 x 120 mm (3 mm bleed, saved as
`...-90x90x48-reference.dxf` / `...-225x225x120-reference.dxf`; native bleed
contours in `reference/bleed-150083-90x90x48-3mm.json` /
`bleed-150083-225x225x120-3mm.json`). Cut 186 x 292.5 and 465 x 730.5 mm.
The flaps are dimension-dependent integer-mm roundings, not a uniform scale
of the 150 sheet:

| size | lid/tuck flap | wing F | gusset diag / radius | lock tab(s) | slit inset |
|---|---|---|---|---|---|
| 90x90x48 | 16 | 16.5 | 23 / r5 | 1 x 34 | 1 |
| 150x150x80 | 27 | 27.5 | 38 / r9 | 1 x 58 | 1 |
| 225x225x120 | 40 | 40.5 | 57 / r13 | 2 x 43, centres 90 apart | 1.5 |

Formulas fitted to the three measured sizes: flap = round(D/3), wing =
flap + chamfer, gusset diagonal = round(0.475*D), radius = round(D/9),
return flap = flap - 0.75, lock tab per tab = 0.4*(W/count) - 2 with the
count rising once a single tab would pass 60 mm, slit inset =
max(thickness formula, round(W/75)/2, 1). Verification: cut, crease and
bleed sampled match at 0.02 mm at all three sizes (test above). Which of
L/W/D drives each flap where they co-vary, the exact tab-count threshold,
and sizes between/away from the three points are interpolation, unverified.

## Wiring

Registry (`index.ts`, window option), catalogue preset 150083
(`catalogueMeasurements.ts`, Manufacture), Flap Details groups/fields with
blue on-dieline labels (`flaps.ts`, `flapAnnotations.ts`), inside dimension
arrows (`dielineAnnotations.ts`), overall size from the sheet, 3D fold tree
(walls + gusset pleats, lid side walls, return flaps, lid, tuck wings, tuck)
with camera follow, materials (`boxStock.ts`), Product style/category,
seeder entry and migration
`2026_12_24_140000_add_flip_top_rectangle_150083_box.php`. Exports use the
shared SVG/DXF/PDF paths with `dxfBleed`.

## Unverified (do not claim matched)

- Geometry at edited thicknesses between/away from the measured points
  (t = 0.5 / 1 / 1.2) is piecewise interpolation, not measured; paper
  grades other than white 350g (incl. kraft-120g greyed, kept from the
  earlier pattern) and the custom-corrugated starting caliper (set to the
  1.2 mm box maximum) are unverified.
- Custom-size flap proportions between/away from the three measured sizes
  (90/150/225, see Parametric sizes) and flap min/max limits.
- Inner/outer size-mode readings (derived from Manufacture creases).
- 3D open/close pose against Pacdora's render (fold order is modelled from
  the sheet, not compared live).
- Window option shape/position (local addition, not in the DXF).
