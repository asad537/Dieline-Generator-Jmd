# Long sleeve gift drawer box 360210

Local slug `long-sleeve-drawer-gift-box`, style `long-sleeve-drawer`, Pacdora template 360210.
Rebuilt 2026-12-24 from the signed-in DXF download at 304 x 84 x 84 mm on 2 mm rigid
greyboard (fixture `resources/js/lib/dieline/reference/long-sleeve-drawer-360210-304x84x84-t2-reference.dxf`).
No live editor sweep was captured for this template; the DXF is the only reference evidence.

## Construction (from the DXF)

Six sheets, in DXF order:

| Sheet | Cut size (mm) | Notes |
| --- | --- | --- |
| Drawer wrapping paper | 420.7 x 360.8 | Faces 304.6 long, bands 84 / 84.6 / 84.6 / 84.6; 30 turn-in tabs behind a 2.5 gap strip on the open end; 20 corner wings + 83.6 x 83.6 end flap (r0.5 relief arcs) on the closed end; 23 seam flap, 10 degree taper; bleed 3 |
| Sleeve wrapping paper | 396.7 x 384.8 | Mirrored: faces 274.6 long, bands 90 / 90.6 / 90.6 / 90.6; end flap 89.6 x 89.6; bleed 3 |
| Drawer greyboard end piece | 84 x 84 | 80 x 80 core, 42 wide tabs 2 proud on every side |
| Drawer greyboard strip | 304 x 336 | Four 84 faces; 2 teeth at 61 pitch on the first band, 2 notches offset 1 on the last; 2 steps at 42 pitch on the closed-end edge |
| Sleeve greyboard end piece | 90 x 90 | 86 x 86 core, 45 wide tabs |
| Sleeve greyboard strip | 274 x 360 | Four 90 faces; teeth/notches at 55 pitch; steps at 45 pitch |

The drawer is a long rigid tube closed at one end; the sleeve is a shorter (274 = L - 30),
larger tube (90 = 84 + 2t + 2) closed at the opposite end that slides over it, leaving
30 mm of drawer showing to pull. Wrap faces are core length + 0.6, first band the plain
cross size and the other three +0.6.

## Parametric rules (single-caliper evidence)

- Sleeve length `L - 30` (flap `outerLength`), sleeve cross `W/D + 2t + 2`.
- Turn-in gap strip `t + 0.5`, tab corner radius `t`, greyboard teeth/steps/end tabs `t` deep.
- Flap Details: sleeve length, turn-in tabs (30), corner wings (20), seam flap (23),
  sheet gap, bleed (3), with blue labels on the dieline; dimension lines inside the
  drawer faces (304 / 84 / 84) and sleeve floor (274).
- Materials: rigid construction, so wrap papers plus greyboard (1.5 / 2 / 2.5 / 3 mm and
  custom chipboard thickness); changing the board regenerates sleeve cross-section, gap
  strip, tab radius and greyboard teeth/steps.
- 3D: both wrap sheets fold into tubes closed at opposite ends; the Open/Close slider
  slides the drawer out of the sleeve mouth (closed ends flush, 30 showing when shut).
  Greyboard sheets are the cutting list, as on the rigid drawer.

## Verified

- Every cut and fold edge of all six sheets matches the DXF within arc-sampling
  tolerance (0.05 mm cuts, 0.01 mm folds), both directions
  (`longSleeveDrawer360210.test.ts`).
- Bleed 3 mm on both wrap sheets, none on greyboard; chipboard list 304 x 336,
  84 x 84, 274 x 360, 90 x 90.
- Thickness 1.5 / 2.5 / 3 mm changes the sleeve cross-section and wrap sheet;
  flap overrides move sleeve length, turn-in, wing, seam and bleed.
- 3D closed/open/half slide bounds: drawer 304.6, sleeve 274.6, 30 exposed shut.

## Unverified

- Other sizes and calipers on Pacdora (t-scaling read off the single t = 2 DXF),
  W != D band order, inner/outer size-mode switching, custom-size exactness.
- Pacdora material list and greyed grades, flap default/min/max in its Details tab,
  and whether it exposes a Details tab at all for 360210.
- 3D shape/texture against Pacdora's live preview, bleed spline shape segment by
  segment, SVG/PDF export dimensions, saved-design round trip.
