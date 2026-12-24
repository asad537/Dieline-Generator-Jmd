# Hand cream box with lid · Pacdora 36601008

Implemented from the Pacdora DXF at the default **180 × 120 × 55 mm, 2 mm
greyboard** (`resources/js/fixtures/dielines/hand-cream-lid-36601008-180x120x55-greyboard-2mm-reference.dxf`,
downloaded 2026-12-24). **36601008 is not 366010**: it is its own template and
profile (`rigidCoreProfile: 36601008`, slug `hand-cream-box-with-lid`), even
though the construction is the same rigid telescope family. No 366010 values
were carried over without measuring them on this file.

## Measured from the DXF (cuts / folds / bleeds layers)

Four sheets, in Pacdora order:

| Sheet | Size (mm) | Centre panel | Wall | Turn-in |
|---|---|---|---|---|
| Base board | 290 × 230 | floor 180 × 120 | 55 (long walls 184 wide) | — |
| Base wrap | 330.95 × 270.95 | bottom 184.15 × 124.15 | 56.3 | 17.1 total (rim crease 2.1, turn-in 15) |
| Lid board | 299.8 × 239.8 | top 185.8 × 125.8 | 57 (long walls 189.8 wide) | — |
| Lid wrap | 340.75 × 280.76 | top 189.95 × 129.96 | 58.3 | 17.1 total (rim crease 2.1, turn-in 15) |

- Corner ears 15 mm wide on the long walls, relief/slot arcs r1, slot half-width 2.
- Bleed 3 mm on both wraps; boards have no bleed.
- Derived: lid clearance 1.4 mm (lid board top 185.8 = 180 + 2·2 board +
  1.4 clearance + 0.4 wrap), lid wall = depth + board, wrap wall = board
  wall + 1.3, wrap face = board outside + 0.15 (lid face 0.01 wider in W).

## Wiring

- Generator: `styles/rigid-lid-base.ts` profile branch; at the exact preset
  the cut/crease/bleed paths come from the normalized DXF
  (`reference/rigid-36601008-editor.json`, via `rigidCoreSheets`), otherwise
  the parametric tray/wrap generator draws it (edited thickness, size, flaps).
- Catalogue: fresh seed 180×120×55 t2 turn-in 15 clearance 1.4 routes in
  `catalogueMeasurements.ts` to profile 36601008, material `wrap-paper`;
  `ProductSeeder`, migration `2026_12_24_120000_add_hand_cream_box_with_lid`,
  Gift/Beauty categories, precise sheet-stat route.
- Flap Details (this profile only): Wrap turn-in 15, Corner ear width 15,
  Bleed 3, with plain blue numbers on the dieline; edits move the wrap.
  Min/max are local editor bounds.
- Dimensions: 180/120/55 inside the base-board panels; large overall lines
  per sheet at the table sizes above.
- 3D: `lidBaseAssembly` — base tray fixed, lid lifts open and closes over it.
- Exports: per-sheet SVG/DXF (CUT/FOLD, BLEED on wraps only) and PDF pages.

## Verified / unverified

Verified by `handCream36601008.test.ts`: two-way cut/crease/bleed vs the DXF
at 0.02 mm on all four sheets, sheet/overall sizes, panel sizes, thickness
1.5/2.5/3 regeneration, flap fields + blue labels + edited flaps, 3D
open/half/closed lid travel, SVG/DXF/PDF exports, parametric resize.

Unverified (only the default DXF was captured): other materials/grades and
greyed-out states on Pacdora, geometry at edited thickness vs Pacdora
(parametric formula only), inner/outer/manufacture mode switching, Pacdora
flap min/max and whether Pacdora exposes a Details panel for this template,
custom-size exactness, 3D texture/visual compare against live Pacdora,
saved-design round-trip in the editor UI.
