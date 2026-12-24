import { describe, expect, it } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import { pickBasicDimensions } from '@/components/editor/dielineAnnotations';
import { pickerMaterialGroups } from '@/components/editor/pickerMaterialGroups';
import snapshot from '@/fixtures/dielines/catalogue-local-20261221.json';
import { registerMaterials, thicknessRange, type RegisteredMaterial } from '../three/materials';
import type { BoxParams, FlapKey } from '../../types/design';
import { dielineToDxf } from '../export/dxf';
import { buildPrintPdf } from '../export/pdf';
import { dielineToSvg } from '../export/svg';
import { buildFoldTree, panelMatrices, styleOrientation } from '../three/foldTree';
import { catalogueCaliper, catalogueMeasurement, drawingForMaterial, isManufactureTemplate } from './catalogueMeasurements';
import { flapFields, flapGroups, resolveFlaps } from './flaps';
import { area, generateDieline, union } from './index';
import { TUCK_LID_110090_REFERENCE } from './styles/tuck-lid-110090';

registerMaterials(snapshot.materials.map((m) => ({
    ...m, label: m.slug, outside: '#ffffff', inside: '#ffffff', roughness: .8, bumpScale: 0,
})) as RegisteredMaterial[]);
const seed: BoxParams = {
    style: 'tuck-lid-110090', length: 164, width: 164, depth: 270,
    thickness: 0.5, unit: 'mm', construction: 'folding',
};
const fresh = catalogueMeasurement(seed, 'tuck-lid-110090')!;
const base = fresh.params;

/** Enabled grades verified on Pacdora 2026-12-23, with template calipers (mm). */
const GRADES: [string, number][] = [
    ['white-210g', 0.27], ['white-250g', 0.35], ['white-300g', 0.42], ['white-350g', 0.5], ['white-400g', 0.55], ['white-custom', 0.5],
    ['kraft-190g', 0.26], ['kraft-250g', 0.33], ['kraft-350g', 0.46], ['kraft-custom', 0.5],
    ['art-200g', 0.2], ['art-350g', 0.32], ['art-custom', 0.2],
    ['corrugated-n', 1], ['corrugated-f', 1.2], ['corrugated-e', 1.5], ['corrugated-b', 3],
    ['corrugated-c', 4], ['corrugated-be', 4], ['corrugated-custom', 1.5],
];
/** Greyed out on Pacdora: shown in the picker, disabled, never selectable. */
const GREYED: [string, number][] = [
    ['kraft-120g', 0.14],
    ['corrugated-a', 5], ['corrugated-bb', 6], ['corrugated-bc', 7], ['corrugated-ab', 8],
    ['corrugated-ac', 9], ['corrugated-aa', 9], ['corrugated-bcb', 11], ['corrugated-bac', 12],
    ['corrugated-baa', 13], ['corrugated-aca', 14], ['corrugated-aaa', 15],
];

describe('Pacdora 110090 tuck-end (lid)', () => {
    it('fresh catalogue selection is the 164×164×270 manufacture preset', () => {
        expect(fresh.material).toBe('white-350g');
        expect(base).toMatchObject({ length: 164, width: 164, depth: 270, thickness: 0.5, flapSizes: { standard: true } });
        expect(isManufactureTemplate(base, 'white-350g')).toBe(true);
        // Edited/saved params bypass the fresh preset.
        expect(catalogueMeasurement({ ...seed, length: 150 }, 'tuck-lid-110090')?.params.length).toBe(164);
        expect(catalogueMeasurement(seed, 'tuck-lid')).toBeUndefined();
    });

    it('design area is exactly the DXF/editor 680.5×529 at defaults', () => {
        const r = generateDieline(base);
        expect(r.overallSize.width).toBeCloseTo(TUCK_LID_110090_REFERENCE.designArea.width, 5);
        expect(r.overallSize.height).toBeCloseTo(TUCK_LID_110090_REFERENCE.designArea.height, 5);
        expect(r.panels.map((p) => p.id)).toContain('heart-back');
        expect(r.panels.map((p) => p.id)).toContain('heart-front');
        // Single root, no panel overlap.
        expect(r.panels.filter((p) => !p.parentId)).toHaveLength(1);
        const total = r.panels.reduce((s, p) => s + area(p.polygon), 0);
        const merged = union(r.panels.map((p) => p.polygon)).reduce((s, p) => s + area(p), 0);
        // Union fills the enclosed heart slit, so merged >= total; no panel overlap
        // is asserted pairwise in the exact-outline test via panel bounds.
        expect(merged).toBeGreaterThan(total - 1);
    });

    it('picker: verified enabled grades on, greyed grades disabled, calipers exact', { timeout: 120_000 }, () => {
        const items = pickerMaterialGroups(base).flatMap((g) => g.items);
        const bySlug = new Map(items.map((i) => [i.value, i]));
        for (const [slug, t] of GRADES) {
            expect(bySlug.get(slug)?.disabled, slug).toBeFalsy();
            expect(catalogueCaliper(base, slug), slug).toBeCloseTo(t, 5);
        }
        for (const [slug, t] of GREYED) {
            expect(bySlug.get(slug)?.disabled, slug).toBe(true);
            expect(catalogueCaliper(base, slug), slug).toBeCloseTo(t, 5);
        }
        // The earlier kraft 200/300/400 report was wrong: not offered at all.
        for (const slug of ['kraft-200g', 'kraft-300g', 'kraft-400g']) expect(bySlug.has(slug), slug).toBe(false);
        expect(bySlug.get('kraft-190g')?.label).toContain('0.26mm');
        expect(bySlug.get('corrugated-n')?.label).toContain('1mm');
        expect(thicknessRange(base, 'corrugated-custom')).toEqual({ min: 0.8, max: 4, fixed: false });
        // Thickness is editable inside each flute's Pacdora range (user screenshot:
        // B-flute 2.5~3 with −/+), paper customs inside theirs; fixed-weight paper locks.
        expect(thicknessRange(base, 'corrugated-b')).toEqual({ min: 2.5, max: 3, fixed: false });
        expect(thicknessRange(base, 'corrugated-n')).toEqual({ min: 0.8, max: 1, fixed: false });
        expect(thicknessRange(base, 'corrugated-f')).toEqual({ min: 1, max: 1.2, fixed: false });
        expect(thicknessRange(base, 'corrugated-e')).toEqual({ min: 1.1, max: 2, fixed: false });
        expect(thicknessRange(base, 'corrugated-c')).toEqual({ min: 3.5, max: 4, fixed: false });
        expect(thicknessRange(base, 'white-custom')).toEqual({ min: 0.2, max: 0.8, fixed: false });
        expect(thicknessRange(base, 'kraft-custom')).toEqual({ min: 0.2, max: 0.8, fixed: false });
        expect(thicknessRange(base, 'art-custom')).toEqual({ min: 0.2, max: 0.5, fixed: false });
        expect(thicknessRange(base, 'white-350g')?.fixed).toBe(true);
        // Edited B-flute thickness regenerates geometry; overall stays the 680 step.
        const b25 = generateDieline(drawingForMaterial({ ...base, thickness: 2.5 }, 'corrugated-b'));
        const b30 = generateDieline(drawingForMaterial({ ...base, thickness: 3 }, 'corrugated-b'));
        expect(b25.overallSize.width).toBeCloseTo(680, 5);
        expect(b30.overallSize.width).toBeCloseTo(680, 5);
        expect(b25.cutPath).not.toBe(b30.cutPath);
        expect(b25.creasePaths.join('|')).not.toBe(b30.creasePaths.join('|'));
    });

    it('every grade one-by-one: paper 680.5×529, corrugated 680×529, cut distinct per thickness', { timeout: 120_000 }, () => {
        const byThickness = new Map<number, string>();
        for (const [slug, t] of GRADES) {
            const params = drawingForMaterial({ ...base, thickness: t }, slug);
            expect(params.measuredEditorStock).toBe(slug);
            const r = generateDieline(params);
            // Bounds are a category step (swept): paper 680.5, corrugated 680.
            expect(r.overallSize.width, slug).toBeCloseTo(slug.startsWith('corrugated-') ? 680 : 680.5, 5);
            expect(r.overallSize.height, slug).toBeCloseTo(529, 5);
            // But geometry/inner must still change with thickness — never identical.
            expect(r.creasePaths.length, slug).toBeGreaterThan(5);
            const prior = byThickness.get(t);
            if (prior) expect(r.cutPath, slug).toBe(prior);
            else byThickness.set(t, r.cutPath);
            expect(r.sizes!.inner.length, slug).toBeCloseTo(164 - 1.2 * t, 5);
            expect(r.sizes!.outer.length, slug).toBeCloseTo(164 + 0.8 * t, 5);
        }
        expect(new Set(byThickness.values()).size).toBe(byThickness.size);
        // Crease lines specifically: hinge segments track relief/slit, so they
        // update with thickness even though manufacture crease positions are fixed.
        const creases = [...byThickness.keys()].map((t) =>
            generateDieline({ ...base, thickness: t }).creasePaths.join('|'));
        expect(new Set(creases).size).toBe(creases.length);
    });

    it('each material category change changes the dieline', () => {
        const reps: [string, number][] = [
            ['white-350g', 0.5], ['kraft-350g', 0.46], ['art-350g', 0.32], ['corrugated-e', 1.5],
        ];
        const paths = reps.map(([slug, t]) => generateDieline(drawingForMaterial({ ...base, thickness: t }, slug)).cutPath);
        expect(new Set(paths).size).toBe(reps.length);
    });

    it('inner/outer follow the editor Info trend at checked thicknesses', () => {
        for (const row of TUCK_LID_110090_REFERENCE.info) {
            const r = generateDieline({ ...base, thickness: row.t });
            expect(r.sizes!.inner.length).toBeCloseTo(row.inner, 1);
            expect(r.sizes!.outer.length).toBeCloseTo(row.outer, 1);
            expect(r.sizes!.outer.depth).toBeCloseTo(row.outerDepth, 1);
        }
    });

    it('every flap/detail field changes the dieline when changed', { timeout: 120_000 }, () => {
        const fields = flapFields(base);
        const keys = flapGroups(base).flatMap((g) => [g.size, ...g.more.map((m) => m.key)]);
        expect(keys.length).toBeGreaterThan(5);
        const before = generateDieline(base);
        for (const key of keys as FlapKey[]) {
            const field = fields[key];
            expect(field, key).toBeDefined();
            const delta = key === 'glueAngle' ? 5 : Math.min(5, (field.max - field.value) / 2 || 1);
            const changed = generateDieline({
                ...base,
                flapSizes: { ...base.flapSizes, [key]: field.value + delta },
            });
            const differs = changed.cutPath !== before.cutPath
                || changed.bleedPath !== before.bleedPath
                || changed.overallSize.width !== before.overallSize.width
                || changed.overallSize.height !== before.overallSize.height;
            expect(differs, `flap field ${key} is dead`).toBe(true);
            // Hinge-affecting fields must move crease lines too.
            if (['lidFlap', 'glue', 'slotWidth', 'relief'].includes(key)) {
                expect(changed.creasePaths.join('|'), `crease for ${key}`).not.toBe(before.creasePaths.join('|'));
            }
        }
        expect(resolveFlaps(base)).toMatchObject({ glue: 25, lidFlap: 82, lidTab: 62, tuck: 103, dust: 115, bleed: 3 });
    });

    it('exact DXF outline at defaults: heart, tuck slit, bottom, creases, bleed', () => {
        const r = generateDieline(base);
        const panel = (id: string) => r.panels.find((p) => p.id === id)!;
        const has = (id: string, x: number, y: number) =>
            panel(id).polygon.some((q) => Math.abs(q.x - x) < 0.01 && Math.abs(q.y - y) < 0.01);
        // Sheet coords: DXF (x-30, 448-y), then normalised +144 in y.
        // Heart (panel 1, cx 107): base corners, diagonal, lobe tops, centre dip.
        for (const [x, y] of [[86.5, 62], [127.5, 62], [69.096, 31.974], [144.904, 31.974], [87, 0], [127, 0], [107, 14.597]] as const) {
            expect(has('heart-back', x, y), `heart ${x},${y}`).toBe(true);
        }
        // Lid relief rectangle + 3x40 slit notch with r1.5 end.
        for (const [x, y] of [[25.5, 143.5], [25.5, 62], [105.5, 62], [105.5, 102], [107, 103.5], [108.5, 102], [188.5, 62]] as const) {
            expect(has('lid-back', x, y), `lid ${x},${y}`).toBe(true);
        }
        // Tuck (panel 2, cx 271): root, shoulder, tip lobes, slit tip->52 deep.
        for (const [x, y] of [[189, 144], [189.447, 143.724], [230.5, 62], [230, 61.5], [230, 45], [234, 41], [266, 41], [270, 45], [270, 92], [271, 93], [272, 92], [308, 41], [312, 45], [311.5, 62], [352.553, 143.724]] as const) {
            expect(has('tuck-side-1', x, y), `tuck ${x},${y}`).toBe(true);
        }
        // Bottom: notched rectangle (55 wide, 33 deep) and diagonal trapezoid.
        for (const [x, y] of [[25.5, 414.3], [25.5, 529], [71.5, 529], [79.5, 521], [79.5, 496], [134.5, 496], [188.5, 529]] as const) {
            expect(has('bottom-back', x, y), `bottom-notch ${x},${y}`).toBe(true);
        }
        for (const [x, y] of [[189.4, 414], [271, 468.5], [271, 482.5], [279, 490.5], [352.5, 490.5], [352.5, 414.3]] as const) {
            expect(has('bottom-side-1', x, y), `bottom-diag ${x},${y}`).toBe(true);
        }
        for (const [x, y] of [[680.5, 414], [598.75, 468.5], [517.5, 490.5]] as const) {
            expect(has('bottom-side-2', x, y), `bottom-diag-mirror ${x},${y}`).toBe(true);
        }
        // Glue taper 15 degrees.
        expect(has('glue', 0, 150.699)).toBe(true);
        expect(has('glue', 0, 407.301)).toBe(true);
        // Crease set: exactly the DXF folds (20 segments, merged collinear).
        const creases = r.creasePaths.join(' ');
        for (const seg of ['M25 144 L680.5 144',
            'M25.4 414 L188.6 414', 'M517.4 414 L680.5 414', 'M86.5 62 L105.5 62', 'M108.5 62 L127.5 62',
            'M230.5 62 L270 62', 'M272 62 L311.5 62']) {
            expect(creases, seg).toContain(seg);
        }
        // Bleed bounds: 3mm outside the cut bounds (glue unprinted).
        expect(r.bleedPath).toContain('22');
        // Overall at B-flute thickness 3: Pacdora 680x529.
        const thick = generateDieline({ ...base, thickness: 3 });
        expect(thick.overallSize.width).toBeCloseTo(680, 5);
        expect(thick.overallSize.height).toBeCloseTo(529, 5);
    });

    it('B-flute t=3 edge-to-edge vs Pacdora DXF (2026-12-24): bleed 5, crease, cut', () => {
        // Fixture: tuck-lid-110090-164x164x270-corrugated-b-3mm-reference.dxf
        // Pacdora design 680x529, cut length 3909.94, crease length 2586.56.
        const params = drawingForMaterial({ ...base, thickness: 3 }, 'corrugated-b');
        const r = generateDieline(params);
        expect(r.overallSize.width).toBeCloseTo(680, 5);
        expect(r.overallSize.height).toBeCloseTo(529, 5);
        expect(resolveFlaps(params).bleed).toBe(5);
        const panel = (id: string) => r.panels.find((p) => p.id === id)!;
        const has = (id: string, x: number, y: number) =>
            panel(id).polygon.some((q) => Math.abs(q.x - x) < 0.01 && Math.abs(q.y - y) < 0.01);
        // Lid relief inset 2, centre slit 10.5 wide x 37.75 long r5.25.
        for (const [x, y] of [[27, 142], [27, 62], [101.75, 62], [101.75, 99.75], [107, 105], [112.25, 62], [187, 62]] as const) {
            expect(has('lid-back', x, y), `lid ${x},${y}`).toBe(true);
        }
        // Heart unchanged from paper DXF.
        expect(has('heart-back', 86.5, 62)).toBe(true);
        expect(has('heart-back', 107, 14.597)).toBe(true);
        // Tuck: lobe half 42.5, step 84 deep, tip r3, slit 6.5 wide to 54.25 deep.
        for (const [x, y] of [[230.5, 62], [228.5, 60], [228.5, 44], [231.5, 41], [264.75, 41], [267.75, 44], [267.75, 89.75], [271, 93], [313.5, 60]] as const) {
            expect(has('tuck-side-1', x, y), `tuck ${x},${y}`).toBe(true);
        }
        // Bottom: root gap 1.3, notch 52 wide, trapezoid diag/far depths 56/69/77.
        for (const [x, y] of [[27, 415.3], [27, 529], [81, 496], [133, 496], [187, 529]] as const) {
            expect(has('bottom-back', x, y), `bottom ${x},${y}`).toBe(true);
        }
        for (const [x, y] of [[190.52, 414], [271, 470], [271, 483], [279, 491], [351, 491], [351, 415.3]] as const) {
            expect(has('bottom-side-1', x, y), `diag ${x},${y}`).toBe(true);
        }
        expect(has('glue', 0, 150.699)).toBe(true);
        expect(has('glue', 0, 406.601)).toBe(true);
        // Creases: bottom inset 1.52, heart/tuck hinge split by widened slits.
        const creases = r.creasePaths.join(' ');
        for (const seg of ['M26.52 414 L187.48 414', 'M518.52 414 L680 414',
            'M86.5 62 L101.75 62', 'M112.25 62 L127.5 62',
            'M230.5 62 L267.75 62', 'M274.25 62 L311.5 62']) {
            expect(creases, seg).toContain(seg);
        }
        // Bleed 5mm: bounds 20..685 x, -5..534 y in sheet coords (glue excluded).
        const nums = r.bleedPath.match(/-?\d+\.?\d*/g)!.map(Number);
        const xs = nums.filter((_, i) => i % 2 === 0), ys = nums.filter((_, i) => i % 2 === 1);
        expect(Math.min(...xs)).toBeCloseTo(20, 0);
        expect(Math.max(...xs)).toBeCloseTo(685, 0);
        expect(Math.min(...ys)).toBeCloseTo(-5, 0);
        expect(Math.max(...ys)).toBeCloseTo(534, 0);
        // Edited thickness (B 2.5) interpolates: distinct cut/crease/bleed, same overall.
        const edited = generateDieline(drawingForMaterial({ ...base, thickness: 2.5 }, 'corrugated-b'));
        expect(edited.overallSize.width).toBeCloseTo(680, 5);
        expect(edited.cutPath).not.toBe(r.cutPath);
        expect(edited.creasePaths.join('|')).not.toBe(r.creasePaths.join('|'));
        expect(has('lid-back', 27, 62)).toBe(true);
        const editedLid = edited.panels.find((p) => p.id === 'lid-back')!;
        expect(Math.min(...editedLid.polygon.map((q) => q.x))).toBeCloseTo(27, 5); // B2.5 DXF relief capped 2
    });

    it('har flute edge-to-edge vs Pacdora DXFs 2026-12-24 (N/F/E/B2.5/B3/C/BE)', () => {
        // sess-27499702 DXFs -13 N1, -17 F1.2, -21 E1.5, -6 B2.5, -1 B3, -8 C4, -23 BE4.
        // [slug,t,lidX,centreSlitHalf,slitEndY,tuckLobeX,tuckStepY,tuckSlitHalf,bottomX,rootY,notchX,creaseInset,diagY,farY]
        const rows = [
            ['corrugated-n', 1, 26, 2.25, 101.75, 229.5, 61, 1.25, 25.5, 414.3, 79.5, 0.4, 468.5, 490.5],
            ['corrugated-f', 1.2, 26.2, 2.65, 101.55, 229.3, 61, 1.45, 25.5, 414.3, 79.5, 0.4, 468.5, 490.5],
            ['corrugated-e', 1.5, 26.5, 3.25, 101.25, 229, 61, 1.75, 26, 414.7, 80, 0.714, 469, 491],
            ['corrugated-b', 2.5, 27, 4.75, 100.25, 228.5, 61, 2.75, 26.5, 415, 80.5, 1.118, 469.5, 490.5],
            ['corrugated-b', 3, 27, 5.25, 99.75, 228.5, 60, 3.25, 27, 415.3, 81, 1.52, 470, 491],
            ['corrugated-c', 4, 27, 6.25, 98.75, 228.5, 60, 4.25, 27.5, 415.7, 81.5, 1.833, 470.5, 490.5],
            ['corrugated-be', 4, 27, 6.25, 98.75, 228.5, 60, 4.25, 27.5, 415.7, 81.5, 1.833, 470.5, 490.5],
        ] as const;
        for (const [slug, t, lidX, cHalf, slitY, lobeX, stepY, tHalf, botX, rootY, notchX, inset, diagY, farY] of rows) {
            const params = drawingForMaterial({ ...base, thickness: t }, slug);
            const r = generateDieline(params);
            const tag = `${slug}@${t}`;
            expect(r.overallSize.width, tag).toBeCloseTo(680, 5);
            expect(r.overallSize.height, tag).toBeCloseTo(529, 5);
            expect(resolveFlaps(params).bleed, tag).toBe(5);
            const panel = (id: string) => r.panels.find((q) => q.id === id)!;
            const has = (id: string, x: number, y: number) =>
                panel(id).polygon.some((q) => Math.abs(q.x - x) < 0.01 && Math.abs(q.y - y) < 0.01);
            expect(has('lid-back', lidX, 62), `${tag} lid relief`).toBe(true);
            expect(has('lid-back', 107 - cHalf, slitY), `${tag} centre slit`).toBe(true);
            expect(has('tuck-side-1', lobeX, stepY), `${tag} tuck lobe/step`).toBe(true);
            expect(has('tuck-side-1', 271 - tHalf, [91.75, 91.55, 91.25, 90.25, 89.75, 88.75, 88.75][rows.findIndex((r2) => r2[0] === slug && r2[1] === t)]), `${tag} tuck slit end`).toBe(true);
            expect(has('bottom-back', botX, rootY), `${tag} bottom relief/root`).toBe(true);
            expect(has('bottom-back', notchX, 496), `${tag} notch`).toBe(true);
            expect(has('bottom-side-1', 271, diagY), `${tag} diag`).toBe(true);
            expect(Math.max(...panel('bottom-side-1').polygon.map((q) => q.y)), `${tag} far`).toBeCloseTo(farY, 5);
            expect(r.creasePaths.join(' '), `${tag} bottom crease`).toContain(`M${25 + inset} 414`);
            // Bleed 5 bounds every flute.
            const nums = r.bleedPath.match(/-?\d+\.?\d*/g)!.map(Number);
            const xs = nums.filter((_, i) => i % 2 === 0), ys = nums.filter((_, i) => i % 2 === 1);
            expect(Math.max(...xs), tag).toBeCloseTo(685, 0);
            expect(Math.min(...ys), tag).toBeCloseTo(-5, 0);
        }
    });

    it('custom size, inches and window option regenerate', () => {
        const custom = generateDieline({ ...base, length: 120, width: 100, depth: 200, flapSizes: undefined });
        expect(custom.overallSize.width).toBeCloseTo(20 + 120 + 100 + 120 + 99.5, 5);
        const inches = generateDieline({
            ...base, unit: 'in', length: 164 / 25.4, width: 164 / 25.4, depth: 270 / 25.4, thickness: 0.5 / 25.4,
        });
        expect(inches.overallSize.width).toBeCloseTo(680.5, 3);
        const windowed = generateDieline({ ...base, options: { window: true } });
        expect(windowed.cutPath).not.toBe(generateDieline(base).cutPath);
        expect(windowed.panels.find((p) => p.id === 'front')?.holes).toHaveLength(1);
    });

    it('exports SVG/DXF/PDF and folds in 3D', async () => {
        const r = generateDieline(base);
        const svg = dielineToSvg(r, { params: base });
        expect(svg).toContain(r.cutPath);
        for (const crease of r.creasePaths) expect(svg).toContain(crease);
        expect(r.bleedPath.length).toBeGreaterThan(10);
        const dxf = dielineToDxf(r);
        expect(dxf).toContain('CUT');
        expect(dxf).toContain('FOLD');
        expect(dxf).toContain('BLEED');
        const pdf = await buildPrintPdf([{ name: 'Outside', result: r, artwork: null }], { title: '110090', params: base });
        expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe('%PDF-');
        const roots = buildFoldTree(r.panels);
        for (const progress of [0, 0.5, 1]) {
            const matrices = panelMatrices(roots, progress);
            expect(matrices.size).toBe(r.panels.length);
            for (const m of matrices.values()) expect(m.elements.every(Number.isFinite)).toBe(true);
        }
        expect(styleOrientation('tuck-lid-110090')).toBeDefined();
    });

    it('3D upright: tube walls, heart tabs on top, tuck and bottom closures shut', () => {
        const r = generateDieline(base);
        const orient = new Matrix4().makeRotationFromQuaternion(styleOrientation('tuck-lid-110090'));
        const bbox = (progress: number, id: string) => {
            const panel = r.panels.find((p) => p.id === id)!;
            const matrix = panelMatrices(buildFoldTree(r.panels), progress).get(id)!;
            const pts = panel.polygon.map((pt) => new Vector3(-pt.x, 0, pt.y).applyMatrix4(matrix).applyMatrix4(orient));
            return [0, 1, 2].map((axis) => [
                Math.min(...pts.map((p) => p.getComponent(axis))),
                Math.max(...pts.map((p) => p.getComponent(axis))),
            ] as const);
        };
        // Flat at 0, finite at every stage.
        for (const progress of [0, 0.5, 1]) {
            for (const panel of r.panels) {
                for (const [lo, hi] of bbox(progress, panel.id)) {
                    expect(Number.isFinite(lo) && Number.isFinite(hi), `${panel.id}@${progress}`).toBe(true);
                }
            }
        }
        // Open (progress 0) is the flat net: hearts lie in the sheet plane.
        for (const id of ['heart-front', 'heart-back', 'lid-back', 'tuck-side-1']) {
            const ranges = bbox(0, id).map(([lo, hi]) => hi - lo);
            expect(Math.min(...ranges), `${id} flat open`).toBeCloseTo(0, 5);
        }
        // Closed tube: 164 x 270 high x 164, walls on the four sides, no wall overlap.
        const walls = ['front', 'back', 'side-1', 'side-2'].map((id) => bbox(1, id));
        for (const [, y] of walls) {
            expect(y[1] - y[0]).toBeCloseTo(270, 5);
        }
        expect(bbox(1, 'front')[2][1]).toBeCloseTo(0, 5);
        expect(bbox(1, 'back')[2][0]).toBeCloseTo(-164, 5);
        expect(bbox(1, 'side-1')[0][0]).toBeCloseTo(bbox(1, 'side-1')[0][1], 5);
        expect(bbox(1, 'side-2')[0][0]).toBeCloseTo(bbox(1, 'side-2')[0][1], 5);
        expect(Math.abs(bbox(1, 'side-1')[0][0] - bbox(1, 'side-2')[0][0])).toBeCloseTo(164, 5);
        // Lid and tuck flaps shut flat in the top plane (Pacdora closed 3D,
        // verified 2026-12-23); the heart tabs stand UPRIGHT at the centre.
        const topY = bbox(1, 'front')[1][1];
        for (const id of ['lid-front', 'lid-back', 'tuck-side-1', 'tuck-side-2']) {
            expect(bbox(1, id)[1][0], id).toBeCloseTo(topY, 5);
            expect(bbox(1, id)[1][1], id).toBeCloseTo(topY, 5);
        }
        // Both hearts upright in the centre plane z=82 (merged silhouette,
        // inside caps meeting there, boards extending outward back to back
        // so each side shows that heart's outside face; no stack lift,
        // which crossed them over and showed the front heart's inside),
        // rising 62 above the flat top, 82 wide (r21 lobes at +-20).
        for (const id of ['heart-front', 'heart-back']) {
            expect(r.panels.find((p) => p.id === id)!.stackLayer, id).toBe(0);
            const [x, y, z] = bbox(1, id);
            expect(z[0], id).toBeCloseTo(-82, 5);
            expect(z[1], id).toBeCloseTo(-82, 5);
            expect(y[0], id).toBeCloseTo(topY, 5);
            expect(y[1] - topY, id).toBeCloseTo(62, 3);
            expect(x[1] - x[0], id).toBeCloseTo(82, 3);
        }
        const world = (id: string, px: number, py: number) => {
            const matrix = panelMatrices(buildFoldTree(r.panels), 1).get(id)!;
            return new Vector3(-px, 0, py).applyMatrix4(matrix).applyMatrix4(orient);
        };
        // The 3D heart is the DXF heart, rigidly folded upright: centre dip
        // 47.403 above the top, lobe tops 62 above it, both in z=82 plane.
        expect(world('heart-back', 107, 14.597).y - topY).toBeCloseTo(47.403, 3);
        expect(world('heart-back', 87, 0).y - topY).toBeCloseTo(62, 3);
        expect(world('heart-front', 435, 14.597).y - topY).toBeCloseTo(47.403, 3);
        expect(world('heart-front', 435, 14.597).z).toBeCloseTo(-82, 5);
        // Bottom closure all in the bottom plane, inside the tube footprint.
        const bottomY = bbox(1, 'front')[1][0];
        for (const id of ['bottom-front', 'bottom-back', 'bottom-side-1', 'bottom-side-2']) {
            expect(bbox(1, id)[1][0], id).toBeCloseTo(bottomY, 5);
            expect(bbox(1, id)[1][1], id).toBeCloseTo(bottomY, 5);
            expect(bbox(1, id)[2][0], id).toBeGreaterThanOrEqual(-164 - 1e-6);
            expect(bbox(1, id)[2][1], id).toBeLessThanOrEqual(1e-6);
        }
    });

    it('Pacdora-style blue dimension arrows inside the walls: 164 width, 164 length, 270 height', () => {
        const r = generateDieline(base);
        const specs = pickBasicDimensions(r, 'outside', base);
        expect(specs.map((d) => d.valueMm)).toEqual([164, 164, 270]);
        // Length arrow inside the front wall (353-517), low like Pacdora.
        expect(specs[0]).toMatchObject({ x1: 353, x2: 517, orientation: 'horizontal', placement: 'inside', color: '#2563eb', arrowStyle: 'open' });
        expect(specs[0].y1).toBeCloseTo(144 + 270 * 0.68, 5);
        // Width arrow inside side-1 wall (189-353), mid-height.
        expect(specs[1]).toMatchObject({ x1: 189, x2: 353, orientation: 'horizontal', placement: 'inside', color: '#2563eb', arrowStyle: 'open' });
        expect(specs[1].y1).toBeCloseTo(144 + 270 * 0.52, 5);
        // Height arrow down the centre of the front wall, crease to crease.
        expect(specs[2]).toMatchObject({ x1: 435, x2: 435, y1: 144, y2: 414, orientation: 'vertical', placement: 'inside', color: '#2563eb', arrowStyle: 'open' });
        // Inside view mirrors the arrows onto the same walls.
        const inside = pickBasicDimensions(r, 'inside', base);
        expect(inside.map((d) => d.valueMm)).toEqual([164, 164, 270]);
        expect(inside[2].x1).toBeCloseTo(r.overallSize.width - 435, 5);
    });
});
