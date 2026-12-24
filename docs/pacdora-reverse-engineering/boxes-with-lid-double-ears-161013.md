# Boxes with lid, double ears (Pacdora 161013)

- Local slug `boxes-with-lid-double-ears`, style `double-ears-lid-base`.
- Source: Pacdora DXF downloaded at defaults 2026-12-24 (parent browser task, signed in),
  fixture `resources/js/fixtures/dielines/double-ears-161013-202.6x201.6x40.6-white-350g-0.5mm-reference.dxf`
  (mm units, layers cuts/folds/bleeds, cut bounds 841 x 416, bleed bounds 847 x 422).
  Page: https://www.pacdora.com/dielines-detail/custom-dimensions-boxes-with-lid-double-ears-dieline-161013
- Defaults: Manufacture 202.6 x 201.6 x 40.6 mm, 350g white paperboard t=0.5, bleed 3 mm.
- Two double-walled trays, base left, lid right, 20 mm gap, centres aligned.
  Base floor = L x W, walls D deep, inner returns D-t, 20 mm fold-in tips.
  Lid floor = (L+5) x (W+5), walls D+2 deep, returns D+2-t, same tips, so the closed
  lid wraps the whole base and its rim reaches the table.
  End tips taper at 20 degrees; side tips chamfer 20 mm at 45 degrees.
- Double ears: back/front walls and their inner returns each carry an ear at both ends
  (two ears per corner). Base ears 67 mm, lid ears 69 mm, height H-3-t, r6 outer
  corners, inner corner diagonal tangent to a radius-t arc at the slit end. The wall
  ear wraps outside the side wall, the return ear inside the side return.
- Layer insets step by board thickness in the DXF (end wall t, return 2t, tip hinge 4t,
  side return/tip 2t at each end); the generator uses those t-multiples, so every
  grade/flute and edited thickness regenerates cut, crease and bleed. Sheet size under
  that model: 843-4t x 417-2t at factory size. Bleed 3 mm paper, 5 mm corrugated.
- Verified locally: generator cut and crease match the DXF fixture point by point in
  both directions (<0.05 mm), bleed bounds, SVG/DXF/PDF exports (combined and per
  part), flap label places, blue dimension arrows inside base floor and lid top,
  overall dimension lines per part, 3D fold open/mid/closed with ears wrapping the
  side walls and the lid wrapping the base. See
  `resources/js/lib/dieline/doubleEars161013Pacdora.test.ts`.
- Unverified (no Pacdora sweep yet): greyed/enabled material and flute list (provisional
  thin flute N/F + custom on, thicker flutes greyed, all kraft and white grades on),
  alternate-stock and edited-thickness DXFs (t-scaling is inferred from the one DXF),
  custom-size flap proportions, flap Details min/max and whether Pacdora shows a
  Details panel for this template, Inside/Outside size modes, inner/outer readouts,
  Pacdora 3D appearance/texture and fold order.
