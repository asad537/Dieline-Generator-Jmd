# Christmas fruit gift box 112060 — heart-shaped tuck-end carton

- Local slug/style: `christmas-heart-112060`.
- Pacdora: template 112060, heart-shaped tuck-end mockup
  (`mockup-detail/tuck-end-box-variations-heart-shaped-mockup-112060`).
- Observed 2026-12-24 from the signed-in DXF download at defaults:
  120 × 120 × 120 mm cube, white board t=0.5 mm. Size mode was not stated
  with the download; treated as Manufacture like the heart-tab family
  (110090) — **unverified**.
- Reference export saved as
  `resources/js/fixtures/dielines/christmas-heart-112060-120x120x120-white-0.5mm-reference.dxf`
  (mm, layers cuts/folds/bleeds). Each DXF holds two copies of the net
  offset by (30, 60) — copy 1 in BLOCKS, copy 2 in ENTITIES — so the file
  bounds (525.5 × 381) are not the design size. One net: cut bounds
  495.5 × 321 mm; bleed bounds 485.5 × 327 mm (bleed 3 mm, glue
  unprinted). Generator sheet: wall top hinge y=0, bottom hinge y=120.

## Net (read point-by-point from the DXF)

- Glue 16 wide, top taper 15°, bottom edge quadratic spline ending at
  (16, 119.8); walls 120/120/120/119.5 (last trimmed 0.5), height 120;
  vertical creases stop 0.2 short of the bottom hinge.
- Panels 1/3 top: lid flap 60 deep, 0.5 relief inset, centre slit
  16 × 30.5 with r8 U end; heart tab 45 deep on a 30-wide base, diagonal
  sides to (cx±26.736, −82.075), r15 lobes centred (cx±14, −90), tops
  −105, dip −95.385; heart hinge split by the slit.
- Panels 2/4 top: tuck flap 75 deep, diagonal sides to a 59-wide shoulder
  at 60 deep with the tip crease there (split by the slit), tip lobes
  22.5 wide with r1 corners, centre slit 15 wide from the tip to an r7.5
  U end 37 deep from the wall hinge.
- Bottom: panels 1/3 flap 96 deep — long diagonal left edge, centre peak
  60 deep with r4 notch arcs, right edge inset 3 with an r4 spline corner
  and root relief notch, diagonal crease from the peak to
  (x+112.906, D+7.048); panels 2/4 trapezoid 60 deep, top edge
  x+22.238…x+60. Bottom creases inset 0.4, last panel's right end to edge.
- Flap Details defaults (local fields at DXF sizes): lid 60, heart 45,
  tuck 75, bottom 96, slit 16 × 30.5, relief 0.5, glue 16 @ 15°, bleed 3.
  Blue flap numbers and inside dimension lines follow the 110090 pattern.
- 3D: bottoms fold first, tuck flaps next, heart lids shut flat, heart
  tabs stand upright interlocked (family behaviour).

## Corrugated flutes (DXFs 2026-12-24, sess-1385303146)

Files -13/-16/-19/-22 are N t=1 / F t=1.2 / E t=1.5 / B t=3 (identified
from relief inset = t capped at 2 and lid slit width 17/17.4/18/19; -24 is
a geometric duplicate of E). Saved as `...-corrugated-{n,f,e,b}-*mm-reference.dxf`
fixtures. Every flute: cut exactly 495 × 321 mm (last wall trimmed 1),
bleed 5 mm with bounds 489 × 331 (glue unprinted). Heart, tuck slit
(15 wide, r7.5, U centre fixed), wall row and flap depths do not move.
Moving with t, piecewise-linear through t=[0.5,1,1.2,1.5,3] in the
generator (`meas()`): relief/root arcs 0.5/1/1.2/1.5/2, lid slit width
16/17/17.4/18/19 (U centre fixed 22.5 from lid edge), tuck lobe
half-width 29.5+relief and step 60+relief deep, bottom relief
0.5/0.5/0.5/1/2 at root 0.3/0.3/0.3/0.7/1.3, bottom crease inset
0.4/0.4/0.4/0.714/1.520, vertical hinge gap 0.2/0.2/0.2/0.3/0.7, bottom
diagonals/notch/crease end per DXF. Generator cut and fold endpoints match
every DXF LINE endpoint of copy 1 at each flute (test-enforced).
Picker: corrugated N/F/E/B + Custom (0.8–3) on, C/BE/A/multiwall greyed;
thickness editable inside each flute range (N 0.8–1, F 1–1.2, E 1.1–2,
B 2.5–3). 3D closed: lids shut flat, both hearts upright in the centre
plane interlocked back to back (fold-tree verified, B-flute).

## Unverified (do not claim done)

Geometry between measured calipers (interpolation), paper grades other
than white 350g, kraft/art greyed state (family list), inner/outer size
modes, Pacdora flap min/max, custom-size exactness, window behaviour,
bleed spline segment shape, and 3D texture/visual vs Pacdora are
**unverified**.
