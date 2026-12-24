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

## Unverified

- Material picker: which grades/flutes Pacdora greys out for 112100 was
  not observed, so no stock table entry was added (nothing is greyed
  locally yet). Calipers follow the 110090/112060 family table.
- Thickness response (trim/relief/slot widening, corrugated bleed 5 mm
  and trim cap) follows the measured paper-carton family; only t=0.5
  white was measured. Thickness is editable and regenerates 2D+3D.
- Custom sizes: scaling rules (tall flap depth = L, window insets,
  notch/neck widths, ring inner radius RW-11) are inferred from the
  single default DXF, not measured at another size.
- Inner/outer size-mode switching, Pacdora flap min/max bounds, 3D
  texture/closed-form visual comparison against live Pacdora, and
  segment-by-segment bleed spline shape in the valleys between flaps.
- Small corner reliefs in the DXF (r0.5 arcs where diagonals meet
  creases) are drawn as sharp corners locally.
