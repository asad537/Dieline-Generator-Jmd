# Boxes with lid, flower types (Pacdora 163020)

- Local slug `boxes-with-lid-flower-types`, style `flower-lid-base`.
- Source: public Pacdora page and free DXF download at defaults, 2026-12-23, no login.
  Fixture: `resources/js/fixtures/dielines/flower-lid-163020-100.6x100.6x100.6-white-350g-0.5mm-reference.dxf`
  (mm units, layers cuts/folds/bleeds, cut bounds 818.8 x 497.0).
- Defaults: 100.6 mm cube, Manufacture dimensions (Inside/Outside also offered; mode switch not
  implemented locally, unverified), white-350g t=0.5. No flap/detail panel on Pacdora.
- Two pieces, lid left, base right, 20 mm gap. Lid 301.8 square: central 100.6 top, petal sides
  reaching 100.6 out (straight to 75.45, then two semicircular lobes r=25.15), corner fans with
  radial pleat creases at 22.5 degree steps and four small lobes r=14.72 per corner.
  Base 497 square: floor 105.6, walls 90.6, outer flaps 90.1, tips 15, corner flaps 41.5 deep at t=0.5.
- Materials: white 210/250/300/350 + custom (no 400g), kraft 120/190/250/350 + custom,
  art 200/350 + custom. Corrugated all disabled on Pacdora (max board 0.5 mm); picker mirrors it.
- Exact design areas (mm) at factory size, full per-grade sweep 2026-12-23: white-210 t0.27
  819.26x497.46, white-250 t0.35 819.1x497.3, white-300 t0.42 818.96x497.16, white-350/custom
  t0.5 818.8x497.0; kraft-120 t0.14 819.52x497.72, kraft-190 t0.26 819.28x497.48, kraft-250
  t0.33 819.14x497.34, kraft-350 t0.46 818.88x497.08, kraft-custom t0.5 818.8x497.0; art-200
  t0.2 819.4x497.6, art-350 t0.32 819.16x497.36, art-custom t0.2 819.4x497.6. Kraft calipers are
  the generic .14/.26/.33/.46 (an earlier menu-label reading .16/.25/.37/.5 was wrong). Custom
  stocks all range 0.1-0.5 mm. White-400g greyed, corrugated all greyed. Shrink is 2 mm per mm
  of board on both axes, taken on the base outer flaps.
- Edge-to-edge alternate-stock DXFs downloaded 2026-12-24 (signed-in free download, no payment):
  kraft-350g t0.46, white-210g t0.27, art-200g t0.2, fixtures alongside the t0.5 one. They show
  the lid unchanged by thickness (only shifting with the sheet), base floor/walls/tips fixed,
  outer flaps taking (0.5-t) a side, and the 0.5/1/2 mm clearances at t0.5 really being t/2t/4t
  (centre span-2t, side span-4t, tip span-6t, corner depth 42-t, notch arc radius t; the 3 mm
  insets stay 3 mm). Generator matches all three DXFs cut (<0.04 mm, arc sampling), crease (<0.06 mm) and
  bleed (base lines <0.01 mm; lid bleed is Pacdora's spline approximation of the 3 mm offset,
  <0.11 mm DXF-to-generator, generator junction points up to 0.21 mm from the spline).
  Regression: `flowerLid163020Thickness.test.ts`. Still unverified: Inside/Outside mode switch,
  custom-size exactness, edited flap values at non-default thickness, 3D texture compare.
- Inner shrinks and outer grows with thickness (browser Info panel); local sizes use fitted
  coefficients, exact only at the recorded points above.
