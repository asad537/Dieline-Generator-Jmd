# Pacdora 188260 — Square box with lid

- Local slug: `square-box-with-lid`, style `square-lid-base`, branch `box-188260`.
- Reference: Pacdora DXF export at 120 × 120 × 161 mm, white-350g, thickness 0.5 mm,
  saved as `resources/js/fixtures/dielines/square-lid-188260-120x120x161-white-350g-0.5mm-reference.dxf`.
- Cut bounds 374.5 × 635.75 mm, bleed 3 mm, crease-to-crease (manufacture) sizes.

## Construction (from the DXF)

One sheet: hinged lid with a 14.25 mm tuck flap (r8 corners, lock slits past the
crease) over the 161 mm back wall, square base, front wall a board shorter
(160.5 mm), half side walls from front and back meeting mid-side (left W/2 − t,
right W/2 − 2t), shaped r16 dust flaps on the half sides (60 mm at the base,
56.684 mm at the lid), a double divider hinged on each left half side with a
16 mm glue flap (15° chamfered ends) to the right side, the floor lining between
the dividers (V notch, diamond cut, centre crease), and diagonal bottom gussets
beside the base. Thickness regenerates the half-side widths and front height.

Materials mirror the 161015 lid & base list (unverified for 188260): white
210–350g, kraft 190/250/350g, art 200/350g and customs enabled; white-400g,
kraft-120g and every corrugated flute shown greyed. Thickness editable
0.1–0.5 mm and regenerates the dieline.

## Checklist

Done (tests in `resources/js/lib/dieline/squareLid188260.test.ts`, 9/9):

- [x] DXF point-by-point match at defaults, both directions: every cut line, arc
      and fold in the fixture lies on the generated paths (< 0.06 mm lines,
      < 0.12 mm arcs), and no generated cut/crease lies away from the DXF
- [x] Overall sheet 374.5 × 635.75, bleed 3 mm, safe area, SVG/DXF/PDF exports
- [x] Registry, preset, seeder and migration at 120 × 120 × 161 white-350g
- [x] Materials greyed as above; every enabled grade and edited thickness
      (0.1–0.5) regenerates cut, crease and bleed
- [x] Dimension arrows inside panels (120 / 120 / 161 + lid, blue)
- [x] Flap Details fields with blue labels (glue 16, tuck 14.25, dust 60, bleed 3)
- [x] Parametric custom size and inches generate the same 25-panel sheet
- [x] 3D flat-to-closed fold: closed bounds 120 × 120.5 footprint, 161.5 tall,
      lid shut on top, nothing under the table during the fold

Unverified (needs Pacdora live check):

- [ ] Exact greyed/enabled material list and thickness range on Pacdora 188260;
      geometry at other stocks/thicknesses (only white-350g t=0.5 has a DXF)
- [ ] Flap min/max on Pacdora; whether it has a Details panel at all
- [ ] Inner/outer size-mode switching and custom-size exactness
- [ ] Bleed outline segment-by-segment vs the DXF bleed splines (bounds and
      3 mm offset match; Pacdora clips bleed at neighbouring panels)
- [ ] 3D exactness vs Pacdora open/closed (divider/lining/gusset stacking and
      fold order are inferred from the net), material texture
