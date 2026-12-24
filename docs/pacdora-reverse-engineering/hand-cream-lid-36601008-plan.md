# Hand cream box with lid · Pacdora 36601008 — prep / plan (superseded)

Status: **IMPLEMENTED from the default DXF — see `hand-cream-lid-36601008.md`.** The prep text below is kept as the capture record.

Original status: PREP ONLY — BLOCKED ON PACDORA CAPTURE. No geometry, dimensions,
material, size mode, piece count or flap values for 36601008 are known yet, and
none are invented in this document. Do not implement a generator, seed a
product, or register a style from this plan alone.

- Pacdora: https://www.pacdora.com/dielines-detail/hand-cream-box-with-lid-dieline-36601008
- Worktree: `~/workspace/projects/Dieline-36601008`
- Branch: `hand-cream-lid-36601008`, cut from `five-boxes-integration`
  (`852ea22`) in `~/workspace/projects/Dieline-integration`
- A plain text fetch of the Pacdora URL on 2026-12-24 returned no readable
  content, so it established nothing about defaults. Live capture must happen
  in the signed-in cloud browser (parent/browser agent), per the parity skill:
  build from the downloaded DXF, never from a screenshot or the product name.

## What is NOT known (all must come from live Pacdora)

1. Construction: rigid board+wrap telescope lid/base, folding-carton tuck
   carton, two-piece paperboard lid/base, or something else. The name
   "hand cream box with lid" and the numeric neighbourhood of 366010 do
   **not** establish this — see the warning below.
2. Default L × W × D (or L × W × H as Pacdora labels it), unit, and size mode
   (Manufacture / Inside / Outer) on first load.
3. Default material/grade/flute and thickness; full material list with
   enabled vs greyed-out state per category, grade and flute; custom
   thickness range and whether edited thickness regenerates the dieline.
4. Piece/sheet count and names (e.g. lid board, lid wrap, base board, base
   wrap — or a single carton sheet), sheet arrangement and gaps.
5. Every flap/Details field: presence or absence of a Details panel, field
   names, defaults, min/max, blue labels on the dieline.
6. Cut / crease / bleed / safe-area layers, bleed width per material,
   overall sheet size and how Pacdora calculates the large dimension lines.
7. 3D open/close behaviour: lid travel vs hinge, which piece covers which,
   tabs standing/folding, closed flushness, camera framing.
8. Whether custom sizes, custom materials and saved designs are supported,
   and SVG/DXF/PDF export dimensions vs the on-screen dieline.

## Closest existing styles — candidates only, not evidence

### A. Rigid lid & base, Pacdora 366010 (`core-366010` docs)

- Doc: `docs/pacdora-reverse-engineering/core-366010-20261221.md`
- Generator: `resources/js/lib/dieline/styles/rigid-lid-base.ts`
  (`generateRigidLidBase`), helpers in `styles/rigid.ts` (`rigidSizes`),
  `styles/rigidCoreSheets.ts` (`coreProfile`, `rigidCoreSheets`)
- Reference data: `resources/js/lib/dieline/reference/rigid-366010-180-editor.json`,
  `rigid-366010-200-editor.json`
- Tests: `resources/js/lib/dieline/rigidLidBasePacdora.test.ts`,
  `rigidCoreSvgOverlay.test.ts`
- Catalogue routing: `resources/js/lib/dieline/catalogueMeasurements.ts`
  (fresh `rigid-lid-base` 200×150×60 and `luxury-box-with-lid` 180×100×40
  seeds get `rigidCoreProfile: 366010`, material `wrap-paper`);
  profile type in `resources/js/types/design.ts` (`rigidCoreProfile` union)
- Seeds: `database/seeders/ProductSeeder.php` (`rigid-lid-base`,
  `luxury-box-with-lid`); migrations
  `2026_12_14_120000_rigid_lid_base_turns_in_15mm.php`,
  `2026_12_17_120000_add_luxury_box_with_lid.php`
- 3D: `resources/js/lib/three/assembly.ts` (`lidBaseAssembly` when style is
  `rigid-lid-base` and parts include `lid` + `base`)

**Warning:** 366010 ≠ 36601008. The 366010 template is "custom dimensions box
with lid / luxury box" (Manufacture dimensions, custom core 0.5–4 mm, two
local presets, turn-in 15/20 mm, lid clearance 1.4 mm — all measured for
366010 only). None of those values may be carried into 36601008. This route
applies **only if** the 36601008 DXF/editor shows board+wrap lid/base pieces;
then the likely shape of the work is a new measured profile/preset on
`rigid-lid-base` (new `rigidCoreProfile` value or reference flag), not a copy
of the 366010 numbers. If piece construction differs (shoulder, drawer,
magnetic, book, double-door), look at the sibling rigid styles instead:
`styles/rigid-shoulder.ts`, `styles/rigid-extra.ts`, `styles/magnetic.ts`,
`styles/rigid-book.ts`, `styles/rigid-double-door.ts`,
`styles/rigid-magnetic-gift.ts`.

### B. Buttonhole face cream carton, Pacdora 10201103 (`cream10201103`)

- Doc: `docs/pacdora-reverse-engineering/buttonhole-face-cream-10201103.md`
- Profile guard: `resources/js/lib/dieline/styles/cream10201103.ts`
  (`newCream10201103`, `isCream10201103`, `cream10201103Profile`) — a measured
  fixed-size profile on style `reverse-tuck` + `options.buttonholeFaceCream`
  + snap-lock bottom, drawn via `styles/tuck.ts` / `styles/snap102010Editor.ts`
- Reference data: `resources/js/lib/dieline/reference/buttonhole-cream-10201103-editor.json`;
  archived DXF `resources/js/fixtures/dielines/buttonhole-face-cream-10201103-75x75x60-white-350g-0.5mm-reference.dxf`
- Test: `resources/js/lib/dieline/cream10201103Editor.test.ts`
  (two-way DXF layer comparison at 0.02 mm)
- Routing: `catalogueMeasurements.ts` slug `buttonhole-face-cream-box`;
  editor measurements in `resources/js/components/editor/buttonholeMeasurements.ts`;
  flap handling in `resources/js/lib/dieline/flaps.ts`
- Seed: `database/seeders/MoreBoxStylesSeeder.php`
  (`buttonhole-face-cream-box`); migrations
  `2026_12_17_120000_add_buttonhole_face_cream_box.php`,
  `2026_12_20_200000_align_buttonhole_face_cream_default_dimensions.php`

This is the closest *cream carton* precedent: if 36601008 turns out to be a
single-sheet folding carton, follow this pattern (measured profile guarded to
the exact fresh preset, original path preserved for resized/edited designs)
rather than adding a global formula. Its 75×75×60 mm, 0.5 mm, stock list and
flap values are 10201103's only.

### C. Other lid/base precedents to check against the DXF

- Two-piece paperboard / telescopic: `styles/two-piece.ts` (style `lid-base`),
  `styles/telescopic161015.ts`, doc `two-piece-paperboard.md`,
  `telescopic-161015.md`; 3D `telescopicAssembly` in `assembly.ts`
- Lock lid/base 160024: `styles/lock-lid-base.ts`,
  `styles/lockLid160024Profile.ts`, doc `box-with-lid-160024.md`
- Perfume lid: `styles/perfume-lid.ts` (`lid-base` + `options.perfumeLid`),
  doc `perfume-box-with-lid-16001002.md`
- Flower / hex / roll lid-base: `styles/flower-lid-base.ts`,
  `styles/hex-lid-base.ts`, `styles/roll-lid-base.ts` (only if outline is
  non-rectangular or petal/roll shaped — unknown until capture)

No existing local product, slug, style or reference mentions `36601008` or
"hand cream" (searched the integration tree 2026-12-24): this is a new
template, not a variant already seeded.

## Capture checklist for the browser agent (do this first)

On the live signed-in Pacdora page, in order, recording each value with the
template, size mode, material and thickness it belongs to:

1. First-load state: size mode, L/W/D values + labels, material category,
   grade/flute, thickness, unit; screenshot of dieline + 3D (reference only).
2. Download the default DXF. Note file name, layers present
   (cut/crease/bleed/safe), piece count, overall sheet bounds.
3. Material sweep: every category, every grade, every flute — enabled vs
   greyed, default thickness each, and whether the dieline/overall size
   changes. Download DXF at minimum: one alternate paper grade and, if
   offered, one corrugated/rigid-core alternate, plus one edited-thickness
   DXF (thickness decreased and increased within Pacdora's range).
4. Details/flap panel: fields, defaults, min/max; change one flap and
   confirm the dieline moves; note blue flap labels.
5. Size modes: switch Manufacture/Inside/Outer if offered, record values
   and overall size in each; try one custom size and record overall size.
6. 3D: scroll/rotate open, halfway and closed; note lid motion (lift vs
   hinge), overlap order, tabs, flushness.
7. Exports: SVG/DXF/PDF dimensions vs on-screen overall size; bleed width
   shown per material.

Hand the DXFs + this record back before any geometry code is written.

## Implementation plan (after capture decides the route)

1. **Classify from DXF entities**, not the name: piece count, layer names,
   crease topology. Pick route A, B or C above; if none fits, new style file
   `resources/js/lib/dieline/styles/handCream36601008.ts` (name tentative).
2. **Reference data**: store normalized editor/DXF measurements under
   `resources/js/lib/dieline/reference/` (e.g.
   `hand-cream-36601008-editor.json`) and archive the native DXF under
   `resources/js/fixtures/dielines/`, following the cream10201103 pattern.
   Keep allowances per-template; no global fold/thickness formula.
3. **Generator/profile**: measured profile guarded to the exact fresh preset
   (slug + size + stock + unedited flaps), so saved/resized designs keep the
   original path — same guard style as `cream10201103.ts` /
   `catalogueMeasurements.ts`. Register in `resources/js/lib/dieline/index.ts`
   (`GENERATORS`) and `resources/js/types/design.ts` (`BoxStyle` /
   `BoxOptions` / `rigidCoreProfile`) only if a new style/profile is needed.
4. **Catalogue**: tentative slug `hand-cream-box-with-lid` (confirm against
   Pacdora title at capture). Seed in `ProductSeeder.php` or
   `MoreBoxStylesSeeder.php` per construction, plus a dated migration in
   `database/migrations/` so existing installs get the product; route the
   fresh preset in `catalogueMeasurements.ts`.
5. **Editor presentation**: dimension lines inside panels, large overall
   dimension lines with Pacdora's calculation on every enabled
   grade/flute, flap Details + blue labels if Pacdora has them
   (`resources/js/components/editor/dielineAnnotations.ts`,
   `FlapDetails.tsx`, `boxFlapPlaces.ts`, `sheetStatSize.ts`,
   `EditorSidebar.tsx` hide-flaps list, `BoxSettings.tsx`).
   Greyed materials stay visible but unselectable
   (`MaterialPicker.tsx`, `pickerMaterialGroups.ts`); thickness editable
   across Pacdora's full range.
6. **3D**: reuse `lidBaseAssembly` / `telescopicAssembly` in
   `resources/js/lib/three/assembly.ts` if parts are `lid`+`base`;
   otherwise add an assembly branch. Compare open/half/closed against live
   Pacdora by rotating both; check inside-out bands, stacking order and
   poke-through (the five-box 3D fix at `852ea22` is the cautionary tale).
7. **Tests** (new, e.g. `handCream36601008Editor.test.ts`): two-way
   cut/crease/bleed comparison vs reference at 0.02 mm like
   `cream10201103Editor.test.ts` / `rigidCoreSvgOverlay.test.ts`; every
   enabled grade/flute; thickness decreased + increased; flap defaults and
   bounds; overall-size figure per stock; 3D fold positions open/closed;
   export dimensions. Never auto-update expected values from changed code.
8. **Verify + report**: run focused tests, then the parity checklist
   (thickness, design area, shape/dimensions, cut, crease, flaps, glue,
   locks/slots, inner/outer/manufacturing, bleed/safe, flap bounds, 3D
   shape/folding, texture, enabled/disabled materials, exports) naming
   anything unverified. Push only where directed.

## File map (where the work will land, by route)

| Area | Files |
|---|---|
| Plan/doc | `docs/pacdora-reverse-engineering/hand-cream-lid-36601008-plan.md` (this file); final doc beside `core-366010-20261221.md` / `buttonhole-face-cream-10201103.md` |
| Reference data | `resources/js/lib/dieline/reference/` (new JSON), `resources/js/fixtures/dielines/` (archived DXF) |
| Generator | Route A: `styles/rigid-lid-base.ts`, `styles/rigid.ts`, `styles/rigidCoreSheets.ts` · Route B: `styles/tuck.ts`, `styles/snap102010Editor.ts`, new profile beside `styles/cream10201103.ts` · Route C: `styles/two-piece.ts` / `styles/lock-lid-base.ts` / `styles/perfume-lid.ts` · Registry: `resources/js/lib/dieline/index.ts`, `resources/js/types/design.ts` |
| Catalogue routing | `resources/js/lib/dieline/catalogueMeasurements.ts`, `flaps.ts`, `size.ts` |
| Seed/migration | `database/seeders/ProductSeeder.php` or `MoreBoxStylesSeeder.php`; new `database/migrations/*_add_hand_cream_box_with_lid.php` |
| Editor UI | `resources/js/components/editor/` (`dielineAnnotations.ts`, `FlapDetails.tsx`, `boxFlapPlaces.ts`, `sheetStatSize.ts`, `EditorSidebar.tsx`, `BoxSettings.tsx`, `MaterialPicker.tsx`, `pickerMaterialGroups.ts`) |
| 3D | `resources/js/lib/three/assembly.ts` (+ `materials.ts`, `boxStock.ts` if stock rendering differs) |
| Tests | `resources/js/lib/dieline/handCream36601008*.test.ts` (new); neighbours `cream10201103Editor.test.ts`, `rigidCoreSvgOverlay.test.ts`, `rigidLidBasePacdora.test.ts` must stay green |

## Open questions for capture to answer

- Is 36601008 rigid (board+wrap) like 366010, or a folding cream carton
  like 10201103, or two-piece paperboard? Piece count in the DXF decides.
- Default size/mode/material/thickness, and the enabled/greyed matrix.
- Details panel present? Which flaps, defaults, min/max?
- Lid depth/clearance/turn-in (rigid) or tuck/dust/glue values (carton) —
  measured from DXF creases only.
- Does thickness/material change geometry, bleed, or only the 3D?
