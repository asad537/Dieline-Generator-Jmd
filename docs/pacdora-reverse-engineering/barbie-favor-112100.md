# Pacdora 112100 Barbie favor box

Local slug `barbie-favor-box`, style `barbie-favor-112100`.

## Evidence (2026-12-24)

- Signed-in DXF download at the factory defaults: 150 x 93 x 350 mm,
  white 350g, t=0.5. Saved as
  `resources/js/fixtures/dielines/barbie-favor-112100-150x93x350-white-0.5mm-reference.dxf`
  (layers cuts/folds/bleeds; cuts x 30..531.5, y 63..631.5; bleeds
  x 27..518.5, y 60..634.5; 16 fold lines).
- Details values supplied with the task: G 16, K1 22, RW 56, W2 46,
  slot 3, bleed 3. These match the DXF: glue 16 wide; bottom free-edge
  notch 22 deep; handle ring outer radius 56; handle base flap 46.2 deep
  (W2 + 0.2); tall-flap centre slot 3 wide; bleed 3 mm, glue unprinted.

## Verified against the DXF (defaults)

- Cut bounds 501.5 x 568.5 mm; bleed bounds 491.5 x 574.5 mm.
- Walls 92.5/150/93/150 x 350, first wall trimmed 0.5, glue 16 with
  15-degree end tapers, vertical creases stop 0.2 short of the bottom.
- Front window 120 x 310, r8, inset 15 sides / 20 top-bottom.
- Handle flaps front/back: inset 0.5, base 46.2, ring outer r56 centred
  1 past the base edge, inner r45, r1 fillets, 10-wide leg creases.
- Tall side flaps 150 deep, diagonal sides, 30.076 flat top, r9 corners,
  slot 3 wide r1.5 ends 20..129.5 deep, crease 0.5 above the wall top.
- Bottom 68.5 deep: front notch 57 x 22 r6; back trapezoid neck 56.5 /
  flat 44.5 r6; side diagonal flaps with r6 arc and step at 46.5;
  bottom creases inset 0.4 (first panel left end to the sheet edge).
- 16 crease lines, matching the DXF fold count.
- Inside-panel dimension lines read 150 / 93 / 350; overall dimension
  lines read 501.5 / 568.5. Flap Details blue numbers G/W2/RW/K1/slot/
  bleed sit on their own flaps.
- 3D assembly data: hinge tree rooted on the front wall; bottom flaps
  shut first, handle bases flat, tall slotted flaps over, handle rings
  fold back upright last (back to back through the slots).

## Parametric evidence (sess-1338815756 -20/-24/-27, t=0.5)

Proportional 0.6x/1x/1.5x DXFs: 90x55.8x210 cut 307.1x342.9, bleed
297.1x348.9, handle r34; 150x93x350 cut 501.5x568.5, bleed 491.5x574.5,
r56; 225x139.5x525 cut 763.5x847.75, bleed 734.5x853.75, r84. (The
313.1x330.6 "design" figure supplied for the small size does not match
its DXF cut/bleed bounds; the DXF was used.) Fitted formulas: W2 =
W/2 - 0.5 (27.4/46/69.25), RW = round(56L/150) (34/56/84), ring inner
round(0.8 RW) (27/45/67), K1 = round(22W/93) clamped 15..28 (15/22/28),
glue 16 at/below L=150 growing to a 35 cap, window insets min(15, 0.15L)
/ max(20, 0.05D) with r = round(window width/15) (4/8/13), slot 3 wide
and 2 RW + 0.5 long from round(W/5) - 0.5 above the crease, tall flap
r = round(W/10) (6/9/14) filleting diagonals aimed round(W/4) - trim/2
either side of the flap centre (flat tops 17.186/30.076/45.468), bottom
r = clamp(round(W/15), 4, 7), notch width round(0.61W) (34/57/85), neck
notch - trim, side bottom step snap0.5(W/2) (28/46.5/70), side depth
min(front depth, round(0.75W)) (42/68.5/97.75) with the 15-degree snap
diagonal. Crease gaps (0.2 vertical stop, 0.4 bottom inset, 0.5 relief),
bleed 3 and the 15-degree glue taper are size-fixed on all three DXFs.

## Corrugated evidence (2026-12-24, signed-in DXFs + live picker)

- N-flute t=1 and F-flute t=1.2 DXFs at the same 150 x 93 x 350
  Manufacture size are entity-identical: cuts x 30..531, y 65..633.5
  (501 x 568.5); bleeds x 25..520, y 60..638.5 (bleed 5 mm, glue
  unprinted); 16 fold lines.
- Picker read live: corrugated enabled ONLY N, F and Custom; E, B, C,
  BE, A and every multiwall grade greyed/disabled. Encoded in
  `boxStock.ts` (F stays editable 1-1.2; box max thickness 1.2).
- Geometry vs paper: walls 92/150/93/150 (first wall trimmed 1), glue
  16 to x 501; relief 1 (side top creases 1 above the wall top, roots
  inset 1 except side-1 left root on the sheet edge); handle base
  46.0 deep, ring r56/r45 centred 47 above the crease, leg creases
  10 wide; slot 5 wide r2.5, extreme ends unchanged (18.5..131 above
  the crease), side-1 slot centre 46 vs flap centre 45.5; tall flap
  flat top 29.55; back bottom neck 56 / flat 44. Bottom depth 68.5,
  step 46.5, bottom crease insets 0.4, vertical creases stop 0.2
  short, front bottom inset 0.5 with roots 0.3 above the crease, and
  the 120 x 310 window are unchanged from paper.
- Corrugated geometry does not move between t=1 and t=1.2, so edited
  corrugated thickness regenerates sizes/3D with the same 2D net.

## Unverified

- Paper grades other than white 350g (picker states and calipers follow
  the 110090/112060 family table) and the corrugated Custom default
  caliper.
- Paper thickness response away from t=0.5 (trim/relief/slot follow the
  caliper by family behaviour).
- Interpolation between the three parametric points, non-proportional
  sizes (which dimension drives each formula off the proportional line),
  and the glue/K1 growth drivers are inferred, not measured.
- Inner/outer size-mode switching, Pacdora flap min/max bounds, 3D
  texture/closed-form visual comparison against live Pacdora, and
  segment-by-segment bleed spline shape in the valleys between flaps.
- Small corner reliefs in the DXF (r0.5 arcs where diagonals meet
  creases) are drawn as sharp corners locally.
