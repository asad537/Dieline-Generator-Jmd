import { describe, expect, it } from 'vitest';
import { pickerMaterialGroups } from '@/components/editor/pickerMaterialGroups';
import snapshot from '@/fixtures/dielines/catalogue-local-20261221.json';
import { registerMaterials, type RegisteredMaterial } from '../three/materials';
import type { BoxParams, FlapKey } from '../../types/design';
import { dielineToDxf } from '../export/dxf';
import { buildPrintPdf } from '../export/pdf';
import { dielineToSvg } from '../export/svg';
import { buildFoldTree, panelMatrices, styleOrientation } from '../three/foldTree';
import { catalogueMeasurement, drawingForMaterial, isManufactureTemplate } from './catalogueMeasurements';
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

/** Every grade/flute the Pacdora menus list for 110090, with its caliper (mm). */
const GRADES: [string, number][] = [
    ['white-210g', 0.27], ['white-250g', 0.35], ['white-300g', 0.42], ['white-350g', 0.5], ['white-400g', 0.55],
    ['kraft-120g', 0.14], ['kraft-190g', 0.26], ['kraft-250g', 0.33], ['kraft-350g', 0.46], ['kraft-custom', 0.5],
    ['art-200g', 0.2], ['art-350g', 0.32], ['art-custom', 0.2],
    ['corrugated-n', 1], ['corrugated-f', 1.2], ['corrugated-e', 1.5], ['corrugated-b', 3],
    ['corrugated-c', 4], ['corrugated-be', 4], ['corrugated-a', 5], ['corrugated-bb', 6],
    ['corrugated-bc', 7], ['corrugated-ab', 8], ['corrugated-ac', 9], ['corrugated-aa', 9],
    ['corrugated-bcb', 11], ['corrugated-bac', 12], ['corrugated-baa', 13], ['corrugated-aca', 14],
    ['corrugated-aaa', 15], ['corrugated-custom', 1.5],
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
        expect(merged).toBeCloseTo(total, 0);
    });

    it('picker offers every listed grade, and no white-custom', () => {
        const offered = pickerMaterialGroups(base).flatMap((g) => g.items).filter((i) => !i.disabled).map((i) => i.value);
        for (const [slug] of GRADES) expect(offered, slug).toContain(slug);
        expect(offered).not.toContain('white-custom');
    });

    it('every grade one-by-one: design area fixed, cut geometry distinct per thickness', { timeout: 120_000 }, () => {
        const byThickness = new Map<number, string>();
        for (const [slug, t] of GRADES) {
            const params = drawingForMaterial({ ...base, thickness: t }, slug);
            expect(params.measuredEditorStock).toBe(slug);
            const r = generateDieline(params);
            // Reference behaviour: manufacture creases fixed, bounds never move.
            expect(r.overallSize.width, slug).toBeCloseTo(680.5, 5);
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
});
