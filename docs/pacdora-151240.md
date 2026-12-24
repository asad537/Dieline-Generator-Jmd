# Pacdora 151240 — four-sided corner flip-top box

Status: **geometry measured from the signed-in Pacdora DXF** at factory
defaults; material list, thickness interpolation, custom sizes and the live
3D pose are not yet verified against Pacdora.

Fixture: `tests/fixtures/pacdora-151240-120x120x120-white-0.5mm.dxf`
(120 x 120 x 120 mm Manufacture, white board, t = 0.5 mm, bleed 3 mm).

## Measured from the DXF

- Two identical halves on one sheet, second offset (+30, -60) mm; overall cut
  389 x 603 mm, bleed 395 x 609 mm (bleed drawn round each half separately).
- Each half: centre floor 120 x 120, four walls 119.5 mm (D - t) deep.
- Corner wraps at all four corners: gusset hinged on each side wall end
  (17.5 mm reach), long tapered flap hinged on the front/back wall side
  (17.5 mm at the corner tapering to 11.5 mm), diagonal crease between them,
  1 mm diagonal relief nicks at the floor corners.
- Flip-top lid hinged on the back wall top edge: lid 121 x 120.8 mm, 30 mm
  side wings creased where they wrap the front corners, front tuck flap
  121.4 x 30.5 mm, locking strip 120.4 x 29.75 mm folding back up with two
  22 x 2.25 mm tabs that lock through trapezoid slots notched 2.25 mm into
  the lid at the gapped tuck crease.
- Cut and crease edges match the fixture both ways in
  `fourSidedCorner151240.test.ts` (spline fillets at the lid hinge are short
  chords, within 0.6 mm); bleed outline within 3.5 mm of the DXF bleed.

## Inferred / unverified

- Greyed materials: white/art all on, kraft-120g greyed, corrugated
  N/F/E/B + custom on, C/BE/A and multiwall greyed (flip-top house list).
  Thickness editable in the usual flute/custom ranges.
- How allowances move with thickness (wall = D - t, lid depth = W + 1.6t,
  bleed 5 mm on corrugated) and with custom L/W/D; flap Details fields
  (corner gusset reach 17.5, front tuck 30.5, bleed) and their min/max.
- Inner/outer size-mode switching.
- 3D assembly pose: halves nested one board apart, outer half turned 180
  degrees so the lids flip from opposite sides and stack when closed.
  Open/close fold order is local, not compared with Pacdora's live 3D.
