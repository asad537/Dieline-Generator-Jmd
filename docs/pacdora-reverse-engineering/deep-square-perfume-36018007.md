# Deep Square Perfume Box — Pacdora 36018007

Status: **implemented from Pacdora's DXF at the default; default export exact on
all eight sheets.** Branch `deep-square-perfume-36018007`, worktree
`Dieline-36018007`. Thickness/custom-size behaviour is parametric from the
measured rules below and still needs a live Pacdora sweep to verify.

## Pacdora reference

- URL: https://www.pacdora.com/dielines-detail/deep-square-perfume-box-dieline-36018007
- Default: 230 × 220 × 60 mm Manufacture dimensions, 2 mm greyboard.
- DXF evidence:
  `resources/js/fixtures/dielines/deep-square-perfume-36018007-230x220x60-greyboard-2mm-reference.dxf`
  (379 entities: 239 cuts, 62 folds, 78 bleeds; bleed 3 mm on wraps only).
- Eight sheets, Pacdora's labels and order: Hard board paper of bottom box,
  Wrapping paper of bottom box, Hard board paper of top box, Wrapping paper of
  top box, Left/Right - Hard board paper of interior frame,
  Left/Right - wrapping paper of interior frame. (The DXF itself stacks the
  wraps first, then the boards; the editor shows board-then-wrap rows.)

## Measured geometry (default, mm)

| Sheet | Cut size | Notes |
| --- | --- | --- |
| Bottom board | 350 × 340 | face 230 × 220, walls 60, corner chamfer 30, V-groove nicks 4 + 4 |
| Bottom wrap | 396.3 × 386.3 | face 230.7 × 220.7, wall 60.3, rim 2.5, turn-in 20, ears 20, rim radius 1.5 |
| Top board | 280 × 270 | face 230 × 220, walls 25, corner chamfer 12.5 |
| Top wrap | 326.3 × 316.3 | face 230.7 × 220.7, wall 25.3, rim 2.5, turn-in 20 |
| Left frame board | 439.8 × 83 | panels 224.9 + 214.9; full width top/bottom quarters, 2 mm notch over middle half; groove stops 8 short, 4 mm cut ticks |
| Left frame wrap | 479.6 × 115.5 | panels 225.2 + 214.4, end flaps 20 tapered 10°, rim 2.5, turn-in 30 |
| Right frame board | 439.8 × 83 | complement of the left (notched quarters, full middle) |
| Right frame wrap | 439.3 × 115.5 | panels 224.9 + 214.4, no end flaps, rim 2.5, turn-in 30 |

Rules read from the DXF: tray boards are cut to the manufacture footprint;
wrap face = footprint + 0.7, wrap wall = board wall + 0.3, rim strip =
board + 0.5; frame panels sit 1.1 inside the base's inside length/width
(230 − 2·2 − 1.1 = 224.9); frame height 83 = depth 60 + 23 band above the
base; frame turn-in 30 = 1.5 × tray turn-in.

## Implementation

- `rigid-shoulder` style with `rigidCoreProfile: 36018007`
  (`styles/rigid-shoulder.ts`): parametric sizes from the rules above, exact
  Pacdora sheet labels, complementary frame-board ends, shortened frame groove.
- At the exact default, cut/fold/bleed paths come from the DXF via
  `reference/rigid-36018007-editor.json` (rigidCoreSheets overlay), so the
  DXF/SVG/PDF exports reproduce Pacdora's entities sheet by sheet.
- Catalogue slug `deep-square-perfume-box` (seeder + migration, gift/beauty),
  Manufacture size mode; board thickness edits keep the manufacture size and
  move the rim strip, frame panels and frame tab depth.
- Details fields are the rigid fields (Chipboard, Turn-in, Lid depth,
  Neck band); the same sizes are marked in blue on the sheets
  (`flapAnnotations.ts`), with overall + in-panel dimension lines from the
  generic annotation layer.
- 3D reuses `shoulderAssembly`: base, both frame pieces standing on the base
  floor, lid lifting clear open. Pacdora live (2026-12-25): closed, the
  chamfered interior frame shows as a neck band between base and lid (lid
  rim 23 mm above the base top at the default), so the assembly seats the
  lid by the band, not down on the frame top, and chamfers the frame
  corners by one board in 3D only (the dieline wraps stay square).

## Verification

`deepSquarePerfume36018007.test.ts`: per-sheet DXF comparison against the
fixture at 0.02 mm tolerance (cut/crease/bleed, all 379 entities), sheet
labels/sizes, thickness sweep 0.5–4 mm, custom size + edited Details,
catalogue wiring, blue marks, 3D open/close bounds.

## Still unverified (needs live Pacdora)

- Thickness sweep and custom sizes against Pacdora (only the 2 mm default DXF
  was captured); board range and any greyed-out grades/materials.
- Inner/outer size-mode switching, flap min/max in Pacdora's Details.
- 3D visual parity beyond the closed frame band above (open/mid poses,
  textures) against Pacdora's render; the chamfer leg is one board
  thickness, not measured from Pacdora's model.
- SVG/PDF export dimensions beyond the shared cut/fold/bleed paths.
