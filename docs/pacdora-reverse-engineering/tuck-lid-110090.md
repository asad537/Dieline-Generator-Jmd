# Tuck-end (lid) 110090 — heart-tab gift carton

- Local slug/style: `tuck-lid-110090` (distinct from `tuck-lid` = Pacdora 110900;
  same URL slug, different template ID, size and shape — identity by slug + ID).
- Pacdora: https://www.pacdora.com/dielines-detail/custom-dimensions-tuck-end-box-variations-lid-dieline-110090
- Observed 2026-12-23 on the public page, no login. Default 164 × 164 × 270 mm,
  Manufacture dimensions (Inner/Outer options also offered), white-350g t=0.5 mm.
- Reference export: free DXF download at defaults, saved as
  `resources/js/fixtures/dielines/tuck-lid-110090-164x164x270-white-350g-0.5mm-reference.dxf`
  (mm, layers cuts/folds/bleeds). It contains two offset copies of one net; one copy's
  cut bounds are 680.5 × 529 mm = editor Design area 26.7913 × 20.8268 in.
- Net from the DXF: glue 25 tapered; walls 164/164/164/163.5 (last-wall trim 0.5),
  height 270; heart-tab lid flaps 82 deep + 62 heart tab with 3 × 40 centre slit on
  panels 1/3; trapezoidal tuck flaps 103 deep on panels 2/4; bottom closure 115 deep
  (notched rectangle / diagonal trapezoid / tipped rectangle / mirrored trapezoid).
  Bleed 3 mm around printable panels.

## Thickness behaviour (per-template)

Design area stayed exactly 26.7913 × 20.8268 in for every grade checked
(white 210/250/300/350/400g, kraft 190g): manufacture creases are fixed.
Inner shrank and Outer/Cut grew with t; Crease length fell slightly:

| t (mm) | Inner (in) | Outer (in) | Outer H (in) | Cut (in) | Crease (in) |
|---|---|---|---|---|---|
| 0.27 | 6.4449 | 6.4661 | 10.6394 | 152.4319 | 103.2409 |
| 0.35 | 6.4409 | 6.4685 | 10.6417 | 152.4772 | 103.2283 |
| 0.42 | 6.4370 | 6.4701 | 10.6433 | 152.5169 | 103.2173 |
| 0.50 | 6.4331 | 6.4724 | 10.6457 | 152.5634 | 103.2047 |
| 0.55 | 6.4291 | 6.4724 | 10.6457 | 152.5909 | 103.1969 |

Local model: bounds fixed for all t; relief inset, centre slit and notch move with t
so cut geometry differs per thickness. Inner ≈ manufacture − (1.2t, 1.2t, 3.2t),
Outer ≈ manufacture + 0.8t. White menu has no Custom; kraft menu
120/190/250/350/Custom (only 190 checked); art category present, unchecked;
corrugated menu lists N,F,E,B,C,BE,Custom,A,BB,BC,AB,AC,AA,BCB,BAC,BAA,ACA,AAA,
none checked — selectability and exact geometry for art/corrugated are **unverified**,
not matched. No flap/detail controls were exposed; local flap fields use DXF sizes.
Add-window was present, unchecked; local window is a front-panel cutout.
