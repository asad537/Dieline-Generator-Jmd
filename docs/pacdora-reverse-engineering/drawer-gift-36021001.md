# Pacdora 36021001 — Drawer Gift Box

- Reference: https://www.pacdora.com/dielines-detail/drawer-gift-box-dieline-36021001
- Slug: `drawer-gift-box-36021001` (existing `drawer-gift-box` seed is a
  folding drawer mapped to 128020; not repointed). Style
  `drawer-gift-36021001`, rigid, six pieces.
- Evidence: signed-in DXF downloaded 2026-12-24 at defaults
  185 × 133 × 100 mm on 2 mm board, kept as
  `resources/js/fixtures/dielines/drawer-gift-36021001-185x133x100-board-2mm-reference.dxf`
  (mm, layers `cuts`/`folds`/`bleeds`). No live-editor sweep was available;
  anything not in that DXF is unverified below.

## Construction read from the DXF

Drawer: board tube 185 long, panels depth/width/depth/width
(100/133/100/133), closed at the front by a 100 × 133 finger-jointed board,
covered by a wrap whose big flap folds over that front board. Case:
shorter board tube (155 at defaults = length − 30, so the drawer front
stands proud of the case mouth when shut), panels 6 mm larger each way
(106/139/106/139 = size + 2 × board + 2 clearance), closed at the back by
a 106 × 139 finger-jointed board under its own wrap.

Pieces stack in DXF order, top first: drawer board strip 185 × 466,
drawer front board 100 × 133, case board strip 155 × 490, case end board
106 × 139, drawer wrap 307.7 × 492.8, case wrap 283.7 × 516.8. Wraps
carry 3 mm bleed; board pieces none. Board strips have 3 folds, plates 0,
wraps 16 crease segments each.

## Geometry rules (generator `styles/drawer-gift-36021001.ts`)

- Finger joints: strip end edge out for a quarter, in one board for the
  middle half, out for a quarter; quarter = `floor(panel/2)/2`
  (25/50/25 on 100, 33/67/33 on 133, 26.5/53/26.5 on 106, 34.5/70/34.5 on
  139). End/front board protrudes one board in those middle stretches on
  all four edges.
- Seam teeth on both strip short ends, one board deep, pitch strip
  width/5, opposite phases so they interlock; recessed corner segments
  leave no spike to the corner.
- Case fit: panels = size + `2 × board + clearance` (clearance =
  `rigid.lidClearance`, default 2). Case depth defaults length − 30, a
  Details field.
- Wrap: central strip 0.6 wider than the board strip; rows = board panels
  with 0.6 added after the first; end-cover flap depth − 0.4 = 99.6 on
  the drawer (+ fit = 105.6 on the case) on row 2, 0.5 clear of creases;
  15 side flaps, mitred, 2.5 crease notch, other rows same side; 2.5 edge
  strip + 20 glue flaps (2 mm corner arcs) other side; 25 seam turn-in
  trapezoid tapering at 10°.
- Asymmetries kept: drawer end flap 0.5 past its crease, case end flap 0.5
  short of it; case row-3/4 mitres shallower than drawer 45° (runs
  14.4393 and 10.4602 over 14.8536; last corner 15/√2).
- Bleed vertex-by-vertex from the DXF: mitred offset of the wrap outline,
  glue side straight past crease notches, glue-arc corners cut by segments
  2.80/2.18 mm from the glue crease at 3 mm bleed.

## Details, dimensions, materials, 3D

Details fields (local names): end cover flap 99.6, side flap 15, glue
flap 20, case depth 155, bleed 3 — editable, geometry-moving, blue labels
on the sheet. Board thickness editable (greyboard/chipboard), moves
finger joints and case fit; wrap finish does not change cutting data.
Inside dimensions L/W/D on the drawer board strip; overall arrows per
piece. 3D: case stationary, end closed at +X; drawer slides out of the
−X mouth (1 closed, 0 open, travel length − 40), front proud when shut.
Bounds-checked in tests; Pacdora 3D visual parity unverified.

## Checklist

- [x] Parametric generator; all six pieces match DXF cut/crease/bleed
      edge to edge at defaults (0.02 mm, both directions)
- [x] Registry/types/catalogue preset (fresh seed only)/manufacture flag/
      AI style list; seeder + migration 2026_12_24_150000 + Product
      label/category + template-map row; PHP migration test passes
- [x] Rigid materials, editable board thickness (1.5/3 checked)
- [x] Flap Details + blue labels; inside + overall dimensions
- [x] 3D open/half/closed; SVG/DXF/PDF exports, bleed wraps only
- [x] DXF fixture + regression tests (`drawerGift36021001.test.ts`)

## Unverified (not claimed)

- Live defaults beyond DXF: name wording, size mode, inner/outer figures,
  design-area display, default material category/grade.
- Material categories/grades/cores, greyed list, calipers, custom board
  range. No greyed list invented.
- Geometry at other boards (fit inferred), custom sizes (case depth
  L − 30, tooth/mitre formulas from one DXF), edited flap/bleed values.
- Pacdora Details names/defaults/min/max; local limits are editor bounds.
- Size-mode switching; 3D exact appearance/direction/travel/camera/inside,
  any ribbon/pull (none in DXF); physical fit; thumbnail image.
