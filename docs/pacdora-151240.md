# Pacdora 151240 — four-sided corner flip-top box

Status: **geometry measured from the signed-in Pacdora DXFs** at factory
defaults on white board and on N-flute, plus 72/180 mm cube DXFs for the
tuck scaling; paper grades beyond the default, thickness interpolation,
non-cube sizes and the live 3D pose are not yet verified against Pacdora.

Fixtures: `tests/fixtures/pacdora-151240-120x120x120-white-0.5mm.dxf`
(120 x 120 x 120 mm Manufacture, white board, t = 0.5 mm, bleed 3 mm) and
`tests/fixtures/pacdora-151240-120x120x120-n-0.8mm.dxf` (N-flute, t = 0.8 mm,
bleed 5 mm). Corrugated is N + custom only; F and every thicker
flute/multiwall are greyed. Selecting N/custom sets t = 0.8, the single
point of the N-only thickness calibration (as on 181600); paper customs stay
editable in their ranges (white/kraft 0.2–0.8, art 0.2–0.5).

## Measured from the DXFs

- Two identical halves on one sheet, second offset (+30, -60) mm. White:
  overall cut 389 x 603 mm, bleed 395 x 609 mm. N-flute: one half
  358.4 x 543.9 mm, overall cut 388.4 x 603.9 mm, bleed 398.4 x 613.9 mm
  (bleed drawn round each half separately).
- Each half: centre floor 120 x 120, four walls D - t deep (119.5 white,
  119.2 N).
- Corner wraps at all four corners: gusset hinged on each side wall end
  (17.5 mm reach on both stocks), long tapered flap hinged on the front/back
  wall side (17.5 mm at the corner tapering to 11.5 mm), diagonal crease
  between them, 1 mm diagonal relief nicks at the floor corners, spline
  fillet into the lid hinge (approximated by its measured midpoint).
- Cube DXFs at t = 0.5: one half 215 x 327 at 72 mm, 359 x 543 at
  120 mm, 539 x 813 at 180 mm, locking strip + tabs 20 / 32 / 47 mm —
  front tuck D/4 + t (18.5 / 30.5 / 45.5), strip + tabs = tuck + 1.5.
- Flip-top lid hinged on the back wall top edge: lid L + 2t x W + 1.6t
  (121 x 120.8 white, 121.6 x 121.28 N), side wings tuck - t wide
  (30 mm on both stocks at defaults) creased where they wrap the front
  corners, front tuck flap D/4 + t deep
  (30.5 white, 30.8 N) overhanging the lid 0.4t a side, locking strip
  tuck + 1.5 - tab deep folding back up with two tabs of depth
  1 + 2.5t (2.25 white, 3 N) that lock through trapezoid slots of the same
  depth notched into the lid at the gapped tuck crease. Strip top corners
  chamfer out to the tuck corners (0.5 x 1.5 mm white, 0.8 x 3 mm N).
- Cut and crease edges match both fixtures both ways in
  `fourSidedCorner151240.test.ts` (spline fillets are short chords, within
  0.6 mm); bleed outline within 3.5 mm of the DXF bleed.

## Inferred / unverified

- Paper grades beyond the white-350g default: white/art all on, kraft-120g
  greyed (flip-top house list, not swept live).
- How allowances move with thickness between/above the two measured points
  (linear formulas above), which dimension drives the tuck off the cube
  (taken as D), corner-gusset/tab/wing-tip scaling with size, the second
  half's (+30, -60) offset at other sizes, and flap Details min/max
  (corner gusset reach 17.5, front tuck D/4 + t, bleed).
- Inner/outer size-mode switching.
- 3D assembly pose: halves nested one board apart, outer half turned 180
  degrees so the lids flip from opposite sides and stack when closed.
  Open/close fold order is local, not compared with Pacdora's live 3D.
