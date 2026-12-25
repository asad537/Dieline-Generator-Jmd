# Flip top box with handle — Pacdora 156200

- Pacdora: https://www.pacdora.com/dielines-detail/custom-dimensions-flip-top-boxes-lock-insert-dieline-156200
- Worktree: `~/workspace/projects/Dieline-156200`, branch `flip-top-handle-156200`.
- Status: **implemented from the downloaded DXF** (2026-12-24,
  `flip_top_box_with_handle_305_205.5_100.5_mm.dxf`, E-flute 1.5 mm).
  Style `flip-top-handle`, slug `flip-top-box-with-handle-156200`,
  default 305 × 205.5 × 100.5 mm, corrugated-e 1.5 mm. The DXF export
  carries the sheet twice (BLOCK copy + ENTITIES copy offset +30/+60);
  the fixture keeps the ENTITIES copy only.
- Measured from the DXF: base 305 × 205.5, walls 100.5, side rim flaps
  30, corner flaps reach 79, back wall 103.5, lid 207, lid front 102
  with a 160 × 6 handle slot, lock tab 50 × 25 into the receiver slot
  on the base/front crease, front extension panel 296 × 95, handle
  strap 160 × 104.5 with a 120 × 44 hand hole. Cut sheet 566 × 842.5,
  bleed 5 mm (corrugated). Cut/crease/bleed compare against the fixture
  DXF at 0.02 mm both ways (`flipTopHandle156200.test.ts`).
- Unverified: live Pacdora material/grade/flute greyed list (taken from
  the similar flip-top boxes 151070/150170: white/art all on, kraft
  120g greyed, flutes N–A + custom on, double-wall not offered),
  thickness stepping on other stocks (allowances are t-multiples that
  reproduce the 1.5 mm sheet), paper bleed 3 mm, flap Details
  defaults/min/max beyond the measured defaults, custom-size exactness,
  inner/outer size modes, and the 3D open/mid pose against Pacdora
  (closed pose checked live 2026-12-25: the handle folds flat inside,
  concealed under the lid, not standing above the lid front).

The prep notes below are kept for provenance; the identity questions
were settled by the DXF (handle + lock tab, no insert).

## Identity — confirm on the live page first

Three signals do not yet agree, so the first live (cloud-browser, signed-in)
visit must settle what this template actually is before any code:

1. Task name: "Flip top box with handle".
2. URL slug: `custom-dimensions-flip-top-boxes-lock-insert-dieline-156200`
   — reads as flip-top + lock + insert, no "handle" in the slug.
3. A plain text fetch of that URL on 2026-12-24 returned the generic SPA shell
   titled "Custom Dimensions Tuck End Boxes Double Tray Dieline 100010" with
   E-flute / custom thickness 0.0433–0.0788 in / Manufacture dimensions —
   that is **not** evidence about 156200 (shell defaults), only proof the page
   needs the live browser. No 156200 entry exists in `docs/pacdora-*.csv`,
   the catalogue, seeders, or code (grep 2026-12-24: zero hits).

Open questions for the live visit: is there a carry handle (twin handle plies,
single handle panel, handle cut-out in the lid?), a lock (front tab / mortise
slot / locking tabs into slots), and/or an insert (separate liner piece or
built-in insert doors)? Default L×W×H, size mode, default material/thickness,
which materials/grades/flutes are enabled vs greyed out, custom-thickness
range per material, whether a flap Details panel exists, and the 3D open/close
form (handle upright? lid hinged where? insert visible?).

## Closest existing styles (ranked by likely reuse)

| Rank | Local style / template | Why it is close | Key files |
|---|---|---|---|
| 1 | `flip-top-insert` — Pacdora 150170, 313×202×62, E 1.5 | Slug says "lock insert": hinged flip lid + locking tabs/slots + built-in insert/liner, measured per-stock profiles | `styles/flip-top-insert.ts`, `styles/flipInsert150170{Editor,Profile}.ts`, `reference/flip-insert-150170-editor.json`, `docs/.../flip-insert-150170.md` |
| 2 | `flip-top` + `options.lockFlipTop` — Pacdora 152020, 151.6×100.6×60.6, white-350 0.5 | Slug says "lock": flip lid with lock, thickness-stepped allowances, DXF fixture | `styles/lock-flip-top.ts`, `reference/lock-152020-editor.json`, `fixtures/dielines/lock-flip-top-152020-...dxf`, `lockFlipTop.test.ts`, `components/editor/lockFlipTopMeasurements.ts` |
| 3 | `flip-top` plain — Pacdora 151120 front-tab lock, 380×290×57 | Base flip-top net (two faces + walls, curved lock path, receiver slit), measured front-tab profile | `styles/handle.ts` (`flipTopPanels`, `generateFlipTop`), `styles/flipTopReference.ts`, `styles/frontTab151120.ts`, `flipTopFrontTabLock151120.test.ts` |
| 4 | `carry-handle` — Pacdora 121082, 203×150×52, E 1.5 | Task says "with handle": twin handle plies with hand holes, slotted side flaps, locking ears, measured editor + grades | `styles/handle.ts` (`generateCarryHandle`, `trayCarryHandlePanels`), `styles/carry121082Editor.ts`, `carryHandleSettings.ts`, `reference/carry-121082-editor{,-grades}.json`, `carry121082{Editor,Grades}.test.ts` |
| 5 | `tray-handles` — Pacdora 120290, 90.6×60.6×40.6, white-350 0.5 | Handle holes/slots that change with caliper (slit → rounded slot), gussets | `styles/tray-handles.ts`, `styles/handle120290{Editor,Profile}.ts`, `handle120290Editor.test.ts` |
| 6 | `flip-top-gift` / `square-mailer` — 15001103 / 15001001, E 1.5 | Same mailer-family net as 150170 (double walls, roll ends, lock tabs); `flip-top-insert` is built on it | `styles/mailer.ts` (`generateFlipTopGift`), `flapSpecs.ts` `flipTopGift` spec |
| 7 | `cake-gable` / `gable` (112290) | Pitched roof + handle on top, window option — only if 156200's handle is a gable handle | `styles/cake-gable.ts`, `styles/handle.ts` (`generateGable`), `components/editor/{gableMeasurements,GableDetailsPanel}.tsx` |
| 8 | `flip-top-easy` 152210, `flip-top-renovate` 157080, `octagon-flip-top` 158080, `flip-cover-151070` | Other flip-lid variants; useful for stepped-thickness and bleed patterns, unlikely net reuse | `styles/flip-top-{easy,renovate}.ts`, `styles/octagon-flip-top.ts`, `styles/flip-cover.ts` |

Reuse decision (after DXF): if the net is the mailer/insert family, extend
`flip-top-insert` patterns; if it is a wall-row carton with a lid + handle,
extend `styles/handle.ts`; if neither, add a new style. Do not force-fit.

## File map — what a new template touches in this repo

Geometry / engine
- `resources/js/types/design.ts` — `BoxStyle` union; `BoxOptions` / `BoxParams`
  marker flags for measured profiles (pattern: `frontTab151120`, `carryStock`).
- `resources/js/lib/dieline/index.ts` — `GENERATORS` registry, `STYLE_OPTIONS`,
  `optionDefaults`.
- `resources/js/lib/dieline/styles/<new>.ts` — generator; measured-profile
  companions `<name>Profile.ts` / `<name>Editor.ts` if per-stock SVG fixtures
  are captured (150170 / 121082 pattern).
- `resources/js/lib/dieline/reference/<name>-editor.json` — normalized editor
  SVG measurements; `resources/js/fixtures/dielines/<name>-...-reference.dxf`
  — downloaded Pacdora DXF fixture(s).
- `resources/js/lib/dieline/flapSpecs.ts` — flap Details groups/solve
  (`flipTopGift` spec already serves gift/square-mailer/insert).
- `resources/js/lib/dieline/catalogueMeasurements.ts` — catalogue entry
  (id/style/size/material/thickness), stock-picker behaviour, bleed rules.
- `resources/js/lib/dieline/size.ts` — `isCreaseSized` list;
  `boxKind.ts` — box-kind grouping; `flaps.ts` — bleed overrides.

Editor / presentation
- `resources/js/components/editor/` — `flipTopMeasurements.ts`,
  `lockFlipTopMeasurements.ts`, `carryMeasurements.ts` (dimension-line
  patterns), `FlapDetails.tsx`, `boxFlapPlaces.ts` (blue flap labels),
  `dielineAnnotations.ts`, `RightPanel.tsx` (fold duration / camera lists
  name styles explicitly — grep the style name everywhere).

3D
- Panels carry hinge/foldStage/stack data from the generator;
  `resources/js/components/preview3d/{FoldedBox,Preview3D}.tsx` and
  `components/boxes/useBoxModels.ts` (per-style open pose, e.g.
  `flip-top-insert: 0.8`) may need a 156200 entry. Verify open **and** close
  against Pacdora by rotating/scrolling, handle included.

Catalogue / backend
- `app/Models/Product.php` — `STYLES`, `STYLE_OPTIONS`, `DEFAULT_CATEGORIES`.
- `database/seeders/{ProductSeeder,MoreBoxStylesSeeder}.php` — product row
  (slug, style, default L×W×H/thickness).
- `database/migrations/<date>_add_flip_top_handle_156200.php` — idempotent
  insert for existing installs (pattern: `2026_12_18_100000_add_lock_flip_top_152020.php`).
- `app/Http/Controllers/Api/AiDielineController.php` — style allow-list + guide
  text, only if the style should be AI-generatable.
- Proposed (unconfirmed) names: style `flip-top-handle`, slug
  `flip-top-box-with-handle-156200`. Finalise after the live visit; if it is
  really lock+insert without a handle, name it for what it is.

Tests (pattern from 150170 / 152020 / 121082)
- `resources/js/lib/dieline/flipTopHandle156200Pacdora.test.ts` — DXF layer
  compare (cut/crease/bleed, both directions, ~0.02 mm) at default stock.
- `...Editor.test.ts` / `...Grades.test.ts` — per-material/grade/flute editor
  SVG compare, greyed-out states, thickness decreased **and** increased.
- Fold/closure assertions (lid, lock, handle, insert positions) in the same
  suite; `boxFlaps.test.ts` entry if flap Details exist.

## Plan once the DXF is available

1. Live cloud-browser visit (signed in): record default size/mode/material,
   enabled vs greyed materials/grades/flutes, custom-thickness ranges, flap
   Details presence + defaults/min/max, handle/lock/insert structure, 3D
   open/close. Screenshot/screencast the 3D; note overall sheet dimensions.
2. Download DXF at defaults; save as fixture with size/stock in the filename.
   Parse entities (cut/crease/bleed layers) — geometry comes from this, never
   from screenshots.
3. Decide reuse vs new style (table above); write generator + registry +
   types + Product/seeder/migration so the box appears and opens.
4. Sweep every enabled material category, grade and flute one by one on
   Pacdora; capture editor SVG per stock; encode stepped thickness rules
   per template (never a global formula); greyed = disabled locally;
   thickness editable across Pacdora's full range and regenerates dieline+3D.
5. Flap Details + blue labels + inside-panel and overall dimension lines
   matching Pacdora's calculation on every flute (if Pacdora shows them).
6. 3D from the same panels; compare open/close, handle pose, lock/insert
   stacking vs Pacdora; fix fold stages/stack layers.
7. Exports SVG/DXF/PDF at on-screen dimensions; custom size/material and
   saved-design behaviour; inner/outer/manufacture size modes.
8. Tests above green; final checklist report naming every unverified item.
   Push branch `flip-top-handle-156200` to fork `asad537/Dieline-Generator-Jmd`
   when done (not before geometry exists).

## Risks / unknowns

- Identity mismatch (handle vs lock-insert vs fetched shell title) — resolved
  only by the live visit; naming above is provisional.
- Handle + flip lid + insert in one net may not match any existing family;
  budget for a new generator rather than stretching `mailer.ts`/`handle.ts`.
- Pacdora requires sign-in to change material/flute or download DXF; use the
  saved login in the cloud browser, not the user's browser.
- Interpolation between measured thicknesses, custom sizes, and flap min/max
  are historically the unverified remainder — call them out, never claim done.
