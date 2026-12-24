# Pacdora 156004 — Tuck end box snap lock

URL: https://www.pacdora.com/dielines-detail/tuck-end-box-snap-lock-dieline-156004

## Evidence checked 2026-12-24
- Signed-in DXF download `tuck_end_box_snap_lock_162.5_102_82_mm.dxf`, saved as
  `resources/js/fixtures/dielines/tuck-snap-lock-156004-162.5x102x82-reference.dxf`:
  Manufacture 162.5 x 102 x 82 mm, layers cuts/folds/bleeds, DXF x 30..395.6,
  y 63..558.2. Cut bounds 365.6 x 495.2 mm, bleed bounds 371.6 x 501.2 mm
  (3 mm paper bleed).
- Flap Details (task evidence): tuck 28, dust 22, snap 15, glue 15.

## Build (DXF-exact at defaults)
- Dedicated generator `styles/tuck-snap-lock-156004.ts` read point-by-point
  from the DXF: centre loop lid (102, r4 corners, r9 finger notch) -> front
  wall (82) -> base (102) -> back wall (81.7, inset 0.5) -> snap flap
  (159.5 x 101.5, r9 thumb notch, 46-wide snap tongue with r11.5 U tip,
  split snap crease with relief diagonals); tuck tab 80 wide, r9 corners,
  fold split by the finger notch; ends with side walls (101.8 x 81), dust
  flaps with 33-wide raised centre tab, snap side flaps (53.5 deep) with
  34 x 2.5 slot on the crease, inner glue side panels (101.5 x 80.4).
- Export comparison (`scripts/compare-dieline-dxf.mjs`, tolerance 0.5 mm):
  cut sampled match (max 0.42 mm), crease sampled match (exact, 19/19
  segments), bleed sampled match (max 0.50 mm), overall 365.6 x 495.2 both.
- Flap Details fields glue/tuck/dust/snap/bleed default 15/28/22/15/3 with
  blue labels on the dieline; editing a field moves its flap from the DXF
  default by the same delta. Inside dimension lines 162.5/82/102, overall
  lines 365.6/495.2. 3D folds walls -> ends -> lid -> snap flap -> tuck;
  closed extents about 162.5 x 82 x 102. SVG/DXF/PDF from the same result.
- Bleed paper 3 mm / corrugated 5 mm; thickness editable in each stock
  range and regenerates trims/insets/slot/tongue/bleed.

## Still unverified (only one DXF supplied)
Material sweep and greyed grade/flute list (follows the measured snap-lock
family: kraft 120g and past-B flutes greyed), calipers for other stocks,
thickness response away from the DXF board, flap field semantics/min/max
beyond the four default values, inner/outer size-mode switching,
custom-size exactness, 3D texture/visual compare with Pacdora, bleed
spline shape segment-by-segment.
