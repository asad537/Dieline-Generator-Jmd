# Pacdora 181600 — Tree-shaped Holiday Box

Local slug `tree-shaped-holiday-box`, style `tree-holiday`, preset id 181600.
Reference: https://www.pacdora.com/dielines-detail/tree-shaped-holiday-box-dieline-181600
Observed 2026-12-23 on the public configurator, no sign-in. The DXF at
defaults downloaded freely (no login/trial/payment). Normalized measurements
are in `resources/js/lib/dieline/reference/tree-181600.json`.

## Observed

- Defaults: 180 × 200 × 60 mm (7.0866 × 7.874 × 2.3622 in), Manufacture
  dimensions, 350g white paperboard, 0.5 mm. Other size modes were not
  exposed in the sweep and are unverified.
- Design area 715.24 × 628 mm (28.1591 × 24.7244 in), exactly the same for
  every material actually selected: white 210/250/300/350/400g and custom
  (0.2–0.8 mm), kraft 190/250/350g and custom, and N-flute locked at
  0.8 mm. No Inner/Outer or cut/crease lengths are shown for this template.
- Details defaults (live-verified 2026-12-23): L1 60 mm, L2 72 mm (trunk
  end width), W1 30 mm (trunk height), lid height 30 mm, shared body/lid
  glue flap width 15 mm, side panel glue flap angle 15°, lid glue flap
  angle 15°, first and second sloping-edge glue flap lengths 15 mm,
  bleed 5 mm. Blue sheet labels: 15, 15°, 15, 60, 72, 30, 15, 30, 15°.
  L2/W1 edited values were not measured on Pacdora; locally L2 widens the
  whole trunk keeping the DXF side taper, W1 sets trunk depth (lid +2/+1).
- Shape (DXF, mm): two pieces. Each piece has two triangular tree panels
  (body 180 × 200, lid 182 × 202, trapezoidal trunk notch at the base) and a
  perimeter band strip (body 60 mm tall, lid 30 mm) whose panel widths are
  the tree outline segment lengths, five sloping-edge glue trapezoids on the
  band's top edge, and a tapered 15 mm glue flap at the band's left end.
  No holes, slots or windows by default. The DXF contains the net twice
  (second copy offset +30/+60 mm); single-copy cut bounds match the design
  area exactly.

## Unverified

- Kraft 120g, all art paper grades, and corrugated custom/F/E/B/C/BE/A and
  the multiwall flutes are listed on Pacdora but were not selected in the
  sweep; they are offered locally with the same fixed-design-area behaviour
  and are not claimed as matched.
- Rechecked 2026-12-24: DXFs downloaded at N-flute 0.8, white, kraft and
  art are entity-identical, so cut, crease and bleed do not move with
  material/thickness. Bleed is 5 mm (straight edges 5 mm outside the cut,
  apex mitre 12.18 mm past the cut), matching the Details value; an earlier
  local 3 mm bleed was wrong and is fixed. Only inner/outer figures change
  with board thickness.
- Add-window options were not opened; no window option is offered locally.

## Local verification

`resources/js/lib/dieline/tree181600.test.ts` checks the exact design area
and identical cut/crease/bleed for every offered grade/flute one by one, that
changing each Details/flap field changes the dieline, the picker list,
catalogue preset and saved-design bypass, SVG/DXF/PDF export layers, and the
two-piece 3D assembly. The PHP migration test
(`tests/Feature/TreeHoliday181600MigrationTest.php`) was written to pattern
but not run: PHP/Composer are unavailable on the implementation machine.
