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

- Every material grade/flute other than white 350g at t = 0.5: geometry
  between/away from the measured point, and the greyed/enabled grade list.
  The picker follows the closest 150xxx flip tops (flutes to A, kraft 120g
  greyed, multiwall hidden) and bleed is 3 mm paper / 5 mm corrugated by
  pattern, not by a 150083 reading.
- Custom-size flap proportions (gusset/lid/tuck scale with depth, lock tab
  with width) and flap min/max limits.
- Inner/outer size-mode readings (derived from Manufacture creases).
- 3D open/close pose against Pacdora's render (fold order is modelled from
  the sheet, not compared live).
- Window option shape/position (local addition, not in the DXF).
