import { describe, expect, it } from 'vitest';
import { pickBasicDimensions, buildOverallDimensionSpecs } from '@/components/editor/dielineAnnotations';
import { flapMarks } from '@/components/editor/flapAnnotations';
import type { BoxParams } from '@/types/design';
import { dielineToDxf } from '../export/dxf';
import { buildPrintPdf } from '../export/pdf';
import { dielineToSvg } from '../export/svg';
import { buildFoldTree, panelMatrices, toWorld } from '../three/foldTree';
import { boxMaxThickness, boxStock } from '../three/boxStock';
import { thicknessRange } from '../three/materials';
import { catalogueCaliper, catalogueMeasurement, drawingForMaterial, isManufactureTemplate } from './catalogueMeasurements';
import { flapFields, flapGroups, resolveFlaps } from './flaps';
import { bounds } from './geometry';
import { generateDieline, validateParams } from './index';

/**
 * Pacdora 156004 tuck end box snap lock, signed-in DXF 2026-12-24
 * (fixture tuck-snap-lock-156004-162.5x102x82-reference.dxf):
 * 162.5x102x82 Manufacture, tuck 28 / dust 22 / snap 15 / glue 15,
 * cut 365.6x495.2, bleed 371.6x501.2 (3mm paper). Material sweep /
 * greyed list / other calipers were not supplied and stay unverified.
 */
const seed: BoxParams = { style: 'tuck-snap-lock', length: 162.5, width: 102, depth: 82, thickness: .5, unit: 'mm', construction: 'folding' };
const fresh = catalogueMeasurement(seed, 'tuck-end-box-snap-lock')!.params;
const at = (stock: string, thickness: number, extra: Partial<BoxParams> = {}) =>
    generateDieline({ ...drawingForMaterial(fresh, stock), thickness, ...extra });
const sig = (stock: string, thickness: number) => {
    const r = at(stock, thickness);
    return `${r.overallSize.width}x${r.overallSize.height}:${r.cutPath}:${r.creasePaths.join('|')}`;
};
const box = (r: ReturnType<typeof generateDieline>, id: string) =>
    bounds([r.panels.find((p) => p.id === id)!.polygon]);
const pathBounds = (path: string) => {
    const nums = [...path.matchAll(/-?\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
    const xs = nums.filter((_, i) => i % 2 === 0), ys = nums.filter((_, i) => i % 2 === 1);
    return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
};

const GRADES: Record<string, number> = {
    'white-210g': .27, 'white-250g': .35, 'white-300g': .42, 'white-350g': .5, 'white-400g': .55, 'white-custom': .5,
    'kraft-190g': .26, 'kraft-250g': .33, 'kraft-350g': .46, 'kraft-custom': .5,
    'art-200g': .2, 'art-350g': .32, 'art-custom': .2,
    'corrugated-n': 1, 'corrugated-f': 1.2, 'corrugated-e': 1.5, 'corrugated-b': 3, 'corrugated-custom': 1.5,
};
const GREYED = ['kraft-120g', 'corrugated-c', 'corrugated-be', 'corrugated-a', 'corrugated-bb',
    'corrugated-bc', 'corrugated-ab', 'corrugated-ac', 'corrugated-aa', 'corrugated-bcb',
    'corrugated-bac', 'corrugated-baa', 'corrugated-aca', 'corrugated-aaa'];

describe('156004 tuck end box snap lock (DXF 162.5x102x82)', () => {
    it('preset is Manufacture 162.5x102x82 with DXF cut/bleed bounds', () => {
        expect(fresh).toMatchObject({ length: 162.5, width: 102, depth: 82, thickness: .5, measuredPaperPreset: true, flapSizes: { standard: true } });
        expect(isManufactureTemplate(fresh)).toBe(true);
        expect(validateParams(fresh)).toEqual([]);
        const r = generateDieline(fresh);
        expect(r.overallSize).toEqual({ width: 365.6, height: 495.2 });
        expect(r.bleed).toBe(3);
        const bleed = pathBounds(r.bleedPath);
        expect(bleed.maxX - bleed.minX).toBeCloseTo(371.6, 1);
        expect(bleed.maxY - bleed.minY).toBeCloseTo(501.2, 1);
        expect(r.sizes).toMatchObject({ knife: { length: 162.5, width: 102, depth: 82 }, inner: { length: 162 }, outer: { length: 163 } });
        expect(r.panels.map((p) => p.id)).toEqual(expect.arrayContaining([
            'base', 'front', 'top-lid', 'top-tuck', 'back', 'snap-flap', 'snap-tongue',
            'side-1', 'side-2', 'dust-1', 'dust-2', 'snap-side-1', 'snap-side-2', 'glue-1', 'glue-2',
        ]));
    }, 30000);

    it('panels sit at the DXF coordinates (sheet top-down)', () => {
        const r = generateDieline(fresh);
        const near = (id: string, want: [number, number, number, number]) => {
            const b = box(r, id);
            expect([b.minX, b.minY, b.maxX, b.maxY].map((v) => Math.round(v * 100) / 100), id).toEqual(want);
        };
        near('top-tuck', [142.8, 0, 222.8, 28]);
        near('top-lid', [101.55, 26, 264.05, 128]);
        near('front', [101.55, 128, 264.05, 210]);
        near('base', [101.55, 210, 264.05, 312]);
        near('back', [102.05, 312, 263.55, 393.7]);
        near('snap-flap', [103.05, 393.7, 262.55, 495.2]);
        near('snap-tongue', [159.8, 363.7, 205.8, 423.7]);
        near('side-1', [0, 128.5, 101.8, 209.5]);
        near('side-2', [263.8, 128.5, 365.6, 209.5]);
        near('dust-1', [0, 45, 101.55, 128.5]);
        near('snap-side-1', [0, 209.5, 101.8, 263.5]);
        near('glue-1', [0.55, 312.8, 102.05, 393.2]);
        near('glue-2', [263.55, 312.8, 365.05, 393.2]);
        // DXF fold segments: lid/front/base/back hinges, split tuck and snap creases, slot gap.
        const creases = r.creasePaths.join(' ');
        for (const seg of [
            'M101.55 128 L264.05 128', 'M101.55 210 L264.05 210', 'M101.55 312 L264.05 312',
            'M142.8 27 L159.3 27', 'M206.3 27 L222.8 27',
            'M103.05 393.7 L142.3 393.7', 'M223.3 393.7 L262.55 393.7',
            'M159.8 363.7 L205.8 363.7', 'M159.8 393.7 L205.8 393.7', 'M0 209.5 L33.9 209.5', 'M67.9 209.5 L101.8 209.5',
        ]) expect(creases, seg).toContain(seg);
    }, 30000);

    it('flap Details are tuck 28 / dust 22 / snap 15 / glue 15 with blue labels', () => {
        expect(flapGroups(fresh).map((g) => g.key)).toEqual(['glue', 'tuck', 'dust', 'snap', 'bleed']);
        const fields = flapFields(fresh);
        expect([fields.glue.value, fields.tuck.value, fields.dust.value, fields.lock.value, fields.bleed.value])
            .toEqual([15, 28, 22, 15, 3]);
        const r = generateDieline(fresh);
        const marks = flapMarks(r, fresh, 'outside', null);
        expect(marks.map((m) => m.key)).toEqual(expect.arrayContaining(['glue', 'tuck', 'dust', 'lock', 'bleed']));
        expect(marks.every((m) => m.reference)).toBe(true); // blue #008cff, no chip
        expect(marks.map((m) => m.text)).toEqual(expect.arrayContaining(['15 mm', '28 mm', '22 mm', '3 mm']));
        // Editing each flap moves the dieline.
        const base = generateDieline(fresh);
        for (const edit of [{ tuck: 20 }, { dust: 30 }, { lock: 10 }, { glue: 25 }]) {
            const edited = generateDieline({ ...fresh, flapSizes: { standard: true, ...edit } });
            expect(edited.cutPath, JSON.stringify(edit)).not.toBe(base.cutPath);
        }
        expect(generateDieline({ ...fresh, flapSizes: { standard: true, tuck: 20 } }).overallSize.height)
            .toBeCloseTo(495.2 - 8, 5);
    }, 30000);

    it('every enabled grade/flute generates, greyed stay greyed, calipers set', () => {
        for (const [stock, t] of Object.entries(GRADES)) {
            expect(boxStock(fresh, stock), stock).toBe('on');
            if (!stock.startsWith('white-') || stock === 'white-custom') {
                expect(catalogueCaliper(fresh, stock), stock).toBe(t);
            }
            expect(at(stock, t).panels.length, stock).toBeGreaterThan(10);
        }
        for (const stock of GREYED) expect(boxStock(fresh, stock), stock).toBe('greyed');
        expect(boxMaxThickness(fresh)).toBe(3);
    }, 60000);

    it('bleed is paper 3 / corrugated 5 and geometry moves with thickness on every flute', () => {
        expect(at('white-350g', .5).bleed).toBe(3);
        for (const [stock, t] of [['corrugated-n', 1], ['corrugated-f', 1.2], ['corrugated-e', 1.5], ['corrugated-b', 3]] as const) {
            expect(at(stock, t).bleed, stock).toBe(5);
            expect(resolveFlaps({ ...drawingForMaterial(fresh, stock), thickness: t }).bleed, stock).toBe(5);
        }
        expect(sig('corrugated-b', 2.5)).not.toBe(sig('corrugated-b', 3));
        expect(sig('corrugated-e', 1.1)).not.toBe(sig('corrugated-e', 2));
        expect(sig('corrugated-n', .8)).not.toBe(sig('corrugated-n', 1));
        expect(sig('white-custom', .2)).not.toBe(sig('white-custom', .8));
        expect(generateDieline({ ...fresh, flapSizes: { standard: true, bleed: 4 } }).bleed).toBe(4);
    }, 60000);

    it('thickness stays editable inside each stock range, never locked', () => {
        expect(thicknessRange(fresh, 'white-custom')).toEqual({ min: .2, max: .8, fixed: false });
        expect(thicknessRange(fresh, 'art-custom')).toEqual({ min: .2, max: .5, fixed: false });
        expect(thicknessRange(fresh, 'corrugated-n')).toEqual({ min: .8, max: 1, fixed: false });
        expect(thicknessRange(fresh, 'corrugated-b')).toEqual({ min: 2.5, max: 3, fixed: false });
        expect(thicknessRange(fresh, 'corrugated-custom')).toEqual({ min: .8, max: 3, fixed: false });
    });

    it('inside dimension lines read 162.5/82/102 and overall lines read the sheet', () => {
        const r = generateDieline(fresh);
        const dims = pickBasicDimensions(r, 'outside', fresh);
        expect(dims.map((d) => d.valueMm)).toEqual([162.5, 82, 102]);
        expect(dims.every((d) => d.placement === 'inside')).toBe(true);
        const overall = buildOverallDimensionSpecs(r);
        expect(overall.map((d) => Math.round(d.valueMm * 100) / 100)).toEqual(expect.arrayContaining([365.6, 495.2]));
    }, 30000);

    it('3D folds open to closed: walls, ends, lid, snap flap, tuck', () => {
        const r = generateDieline(fresh);
        const stage = (id: string) => r.panels.find((p) => p.id === id)!.foldStage!;
        expect(stage('front')[1]).toBeLessThanOrEqual(.3);
        expect(stage('side-1')[0]).toBeGreaterThanOrEqual(.15);
        expect(stage('top-lid')[0]).toBeGreaterThanOrEqual(.45);
        expect(stage('snap-flap')[1]).toBeLessThanOrEqual(.85);
        expect(stage('top-tuck')[1]).toBeLessThanOrEqual(.9);
        // Closed form extents from the fold tree at progress 1.
        const roots = buildFoldTree(r.panels);
        const world = (progress: number) => {
            const matrices = panelMatrices(roots, progress);
            const pts = r.panels.flatMap((p) => p.polygon.map((q) => toWorld(q).applyMatrix4(matrices.get(p.id)!)));
            return {
                x: Math.max(...pts.map((p) => p.x)) - Math.min(...pts.map((p) => p.x)),
                y: Math.max(...pts.map((p) => p.y)) - Math.min(...pts.map((p) => p.y)),
                z: Math.max(...pts.map((p) => p.z)) - Math.min(...pts.map((p) => p.z)),
            };
        };
        const flat = world(0);
        expect(flat.x).toBeCloseTo(365.6, 0);
        expect(flat.z).toBeCloseTo(495.2, 0);
        const closed = world(1);
        // Closed box is about 162.5 long, 82 tall, 102 deep (flaps overlap the top/ends).
        expect(closed.x).toBeGreaterThan(160);
        expect(closed.x).toBeLessThan(175);
        expect(closed.y).toBeGreaterThan(78);
        expect(closed.y).toBeLessThan(92);
        expect(closed.z).toBeGreaterThan(98);
        expect(closed.z).toBeLessThan(112);
    }, 30000);

    it('custom size and window option regenerate', () => {
        const big = generateDieline({ ...fresh, length: 200, width: 120, depth: 90 });
        expect(big.overallSize.width).toBeGreaterThan(365.6);
        expect(big.sizes?.knife).toEqual({ length: 200, width: 120, depth: 90 });
        const win = generateDieline({ ...fresh, options: { window: true } });
        expect(win.panels.find((p) => p.id === 'front')!.holes?.length).toBeGreaterThan(0);
    }, 30000);

    it('SVG, DXF and PDF exports carry the same sheet', async () => {
        const r = generateDieline(fresh);
        expect(dielineToSvg(r)).toContain('<svg');
        const dxf = dielineToDxf(r);
        expect(dxf).toContain('BLEED');
        expect(dxf).toContain('365.6 mm');
        expect(dxf).toContain('495.2 mm');
        const pdf = await buildPrintPdf([{ name: 'Outside', result: r, artwork: null }], { title: '156004', params: fresh });
        expect(pdf.length).toBeGreaterThan(1000);
        expect(new TextDecoder().decode(pdf.slice(0, 4))).toBe('%PDF');
    }, 60000);
});
