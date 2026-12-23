# Tuck-end (lid) 110090 — heart-tab gift carton

- Local slug/style: `tuck-lid-110090` (distinct from `tuck-lid` = Pacdora 110900;
  same URL slug, different template ID, size and shape — identity by slug + ID).
- Pacdora: https://www.pacdora.com/dielines-detail/custom-dimensions-tuck-end-box-variations-lid-dieline-110090
- Observed 2026-12-23 on the public page, no login. Default 164 × 164 × 270 mm,
  Manufacture dimensions (Inner/Outer options also offered), white-350g t=0.5 mm.
- Reference export: free DXF download at defaults, saved as
  `resources/js/fixtures/dielines/tuck-lid-110090-164x164x270-white-350g-0.5mm-reference.dxf`
  (mm, layers cuts/folds/bleeds; one net). Cut bounds 680.5 × 529 mm = editor
  Design area 26.7913 × 20.8268 in. Generator sheet = DXF (x−30, 448−y).
- Net read point-by-point from the DXF: glue 25, taper 15°; walls 164/164/164/163.5,
  height 270; panels 1/3 lid 82 deep, relief-inset 0.5, 3 × 40 centre slit notch
  (r1.5 end), true heart tab 62: base 41 wide, diagonal sides to (∓37.904, −30.026),
  r21 lobes centred (±20, −41), dip (0, −47.403); panels 2/4 trapezoidal tuck 103
  deep, shoulder 81 wide at 82, tip lobes r4, 2-wide centre slit from the tip
  through the 82 tip crease to 52 deep (r1 end); bottom 115 deep: notched
  rectangles (55 wide, 33 deep, r8) on 1/3, mirrored diagonal trapezoids
  (54.5/68.5/76.5 depths, r8) on 2/4. Creases: top hinges full width, bottom
  hinges inset 0.4 (last right end to edge), verticals stop 0.2 short of bottom,
  heart/tip hinges split by slits. Bleed 3 mm, glue unprinted.

## Picker (verified cloud recheck 2026-12-23)

Enabled: white 210/250/300/350/400g + Custom; kraft 200/250/300/350/400g +
Custom (calipers 0.24/0.28/0.38/0.44/0.54); art 200/350g + Custom (0.19/0.39);
corrugated N/F/E/B/C/BE + Custom (0.64/0.8/1.58/2.75/3.6/3.9).
Greyed (shown disabled): kraft 120g (0.15); corrugated A/BB/BC/AB/AC/AA/BCB/
BAC/BAA/ACA/AAA (4.7/5/6.4/7.5/8.3/9.4/9.3/11/12.2/13.2/14.1). Kraft 190g is
not listed for this template.

## Thickness behaviour (per-template)

Design area stayed exactly 680.5 × 529 mm for the paper grades checked
(white 210–400g). At t=3 (B-flute) Pacdora shows 680 × 529 mm (user screenshot
2026-12-23): the last wall trims further as board thickens. Local model trims
0.5 mm through t=0.55 and 1.0 mm at t=3, linear between — **interpolated, not
measured**; per-grade design-area sweep pending, bounds between the measured
points are not claimed exact. Relief inset, centre slit and notch move with t
so cut geometry differs per thickness. Inner ≈ manufacture − (1.2t, 1.2t, 3.2t),
Outer ≈ manufacture + 0.8t (fitted at t=0.27…0.55). Exact geometry at
non-default calipers, custom caliper ranges/defaults, Inner/Outer modes and
add-window behaviour are **unverified**, not matched. No flap/detail controls
were exposed; local flap fields use DXF sizes.
