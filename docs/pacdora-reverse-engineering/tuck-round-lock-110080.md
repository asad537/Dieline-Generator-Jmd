# Pacdora 110080 — Tuck-end round lock / mortiselock

- Local slug/style: `tuck-round-lock`; Pacdora ID 110080
- URL: https://www.pacdora.com/dielines-detail/custom-dimensions-tuck-end-box-variations-round-lock-mortiselock-boxes-dieline-110080
- Observed 2026-12-23 on the public page, no login. DXF downloaded freely at
  defaults (no sign-in/trial/payment) and archived as
  `resources/js/fixtures/dielines/tuck-round-lock-110080-230x10x310-white-350g-0.5mm-reference.dxf`.
- Defaults: Manufacture dimensions 230 x 10 x 310 mm, 350g white, t = 0.5 mm.
  Inner 229.4 x 9.4 x 309.4, outer 230.4 x 10.4 x 310.4 (from inch readouts).
- Design area (= cut bounds): t=0.42 -> 488.0 x 469.27; t=0.5 -> 488.0 x
  469.25; t=0.55 -> 488.0 x 469.50. Width fixed, height moves slightly.
- DXF (mm, layers cuts/folds/bleeds) contains the same blank twice offset by
  (30, 60); one blank's cut bounds equal the reported design area. Measured:
  glue 8.5, back 230 x 309, spine 10, front 230 x 310, side strip 9.5;
  lid wall 10.5, arched flap straight 52 + half-ellipse rise 77.5 (rx 115);
  mortise slot 12 x 45.5, corner radius 2; bottom wall 9.25 + notched tuck
  10; round lock in back panel: opposing semicircular cuts r=21.5, centres
  10 apart, two neck creases, 1.5 relief arcs; bleed 3.
- Listed but NOT individually verified (speed wrap-up): white 210/250/Custom,
  kraft 120/190/250/350/Custom, art 200/350/Custom, corrugated
  N/F/E/B/Custom/C/BE/A/BB/BC/AB/AC/AA/BCB/BAC/BAA/ACA/AAA selectability and
  exact design areas; Add-window options; Design Online login stop.
- Local status: generator calibrated to the three recorded design areas and
  DXF panel geometry; every distinct thickness changes geometry and crease
  lines; every editor flap field changes the dieline (tests in
  `tuckRoundLock110080.test.ts`). Unverified grades are extrapolated, not
  matched.
- Corrugated B-flute t=3 DXF downloaded 2026-12-24 (signed-in, no payment),
  fixture `tuck-round-lock-110080-230x10x310-corrugated-b-3mm-reference.dxf`,
  design area 487 x 469.5, cut 2270.23, crease 2242. Edge-to-edge diff vs
  paper: bleed 5 (paper 3), glue 8, side 9, back 230 x 306.5, lid wall 13
  (W + t), arch 52 + 77.5 unchanged, slot 22 x 58 r2 centre y 51.5, bottom
  wall 7 (W - t) + tuck 10 inset 3 with 3 mm notch steps and 3 mm relief
  slits, lock r21.5/neck 10 unchanged, dust tips angular with 3 mm relief
  and dust creases offset 1.75. Generator now matches both DXFs; other
  corrugated thicknesses interpolate in t (design areas sweep-verified,
  internal geometry unverified), edited B 2.5 likewise unverified.
