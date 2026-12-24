# Variable quantity polygonal box with lid (Pacdora 181220)

- Local slug `variable-quantity-polygonal-box-with-lid`, style `polygonal-lid-181220`.
- Source: reference DXF supplied 2026-12-24,
  `variable_quantity_polygonal_box_with_lid_60_180_mm.dxf`, L60 H180, white board
  0.5 mm. Fixture:
  `resources/js/fixtures/dielines/polygonal-lid-181220-60x180-white-0.5mm-reference.dxf`
  (layers cuts 50 / folds 21 / bleeds 38 LINE entities, cut bounds
  465.956 x 518.800 mm). No live Pacdora page check was done for this template.
- Geometry at the reference point: `length` is the base pentagon apothem
  (60 mm, wall side 2*60*tan(36°) = 87.185 mm), `depth` is the base wall
  height (180 mm), `width` is ignored. Two pieces on one sheet, lid above
  base, centred on each other, 30 mm gap. Each piece: 5 walls, regular
  pentagon cap hinged on the middle wall (lid top / base bottom), trapezoid
  fold-in flap on every other wall (lid 28 mm, base 27 mm, sides at the
  polygon half-angle), 16 mm glue flap tapered 15° at the left end, last
  wall one board thickness narrower (lid 89.591, base 86.685) closing over
  the glue flap. Lid apothem 62 mm (wall 90.091), lid wall height 36 mm.
  Bleed 3 mm, excluding the glue flaps. One 0.001 mm fold artifact in the
  DXF is not reproduced; the 20 real creases match.
- Regression: `polygonalLid181220.test.ts` compares cut, fold and bleed
  segment-by-segment against the fixture (sampled cover < 0.01 mm cut/fold,
  < 0.05 mm bleed), plus flap details, blue labels, inside dimensions,
  exports, catalogue preset and folded 3D bounds.
- Local extrapolation, unverified against Pacdora: polygon side count
  (default 5, editable 3-12), lid oversize `1.5 + t`, base flap
  `lid flap - 2t`, lid height `depth / 5`, bleed 5 mm on corrugated/thick
  board, inner/outer size offsets, custom sizes, edited flap bounds.
- Materials: unknown. No greyed/enabled list was observed, so
  `boxStock` deliberately returns `null` (unknown) for every stock instead
  of inventing a list; the picker therefore shows the generic tray families.
  Every grade/flute, edited thickness range, size-mode switching, flap
  min/max, and Pacdora 3D open/close appearance remain unverified.
