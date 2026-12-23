# Pacdora 157080 Packaging Renovate Box

- Local slug `packaging-renovate-box`, style `flip-top-renovate`.
- Source: https://www.pacdora.com/dielines-detail/custom-dimensions-packaging-renovate-box-dieline-157080
  public page observed 2026-12-23 (no login) + free DXF download at defaults
  saved as `resources/js/fixtures/dielines/packaging-renovate-157080-150x60x60-white-350g-0.5mm-reference.dxf`.
- Defaults: Manufacture dimensions 150 x 60 x 60 mm, 350g white t=0.5,
  design area 15.1575 x 15.7226 in (385.0 x 399.35 mm), inner
  148.9 x 58.9 x 58.9, outer 150.9 x 60.9 x 60.9.
- DXF: mm units, layers cuts/folds/bleeds, two identical sheets offset
  (30, 60); one sheet cut bounds 385.0 x 399.35. Two pieces: sleeve strip
  (glue 13 + four ~62.25 panels, band 90) and main blank (tip 13, lid 84.85
  with three 30 x 36.74 oval holes + diamond side flaps, four 60 panels,
  wing flaps 59.5 with diagonal gussets, trapezoidal bottom flap 61.5).
- Exact design areas (mm), authoritative sweep 2026-12-23, every enabled
  grade at fixed Manufacture size: white210 t0.27 385.46x398.66, 250 t0.35
  385.3x398.9, 300 t0.42 385.16x399.11, 350/custom t0.5 385x399.35, 400
  t0.55 384.9x399.5; kraft190 t0.26 385.48x398.63, 250 t0.33 385.34x398.84,
  350 t0.46 385.08x399.23; art200 t0.2 385.6x398.45, 350 t0.32
  385.36x398.81; corrugated N t1 384x400.85, F t1.2 387.6x401.45, E/custom
  t1.5 387x402.35, B t3 384x406.85. Calibration in
  `styles/flip-top-renovate.ts` RENOVATE_157080_CALIBRATION; edited
  thicknesses between points are interpolated, not measured.
- Calipers selected on the page are generic: kraft 190g 0.26, 250g 0.33,
  350g 0.46 (120g greyed, menu label 0.17); art 200g 0.2, 350g 0.32.
  White/kraft custom start 0.5, art custom 0.2 (range 0.2-0.5), white
  custom range 0.2-0.8.
- Unverified: window options; Inside/Outer mode geometry; internal
  geometry at non-default calipers beyond the recorded design areas.
