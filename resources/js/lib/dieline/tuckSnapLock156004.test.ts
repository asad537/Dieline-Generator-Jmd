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
 * Pacdora 156004 tuck end box snap lock, signed-in DXFs 2026-12-24
 * (paper fixture tuck-snap-lock-156004-162.5x102x82-reference.dxf;
 * corrugated downloads sess-1385303146 -25/-28/-30/-31/-33/-36):
 * 162.5x102x82 Manufacture, tuck 28 / dust 22 / snap 15 / glue 15.
 * Paper white-350g t=.5 cut 365.6x495.2 bleed 3; corrugated bleed 5
 * with cut N 364.5x494.5, F 363.9x494.3, E 364x493.5, B 361.5x490,
 * C 359.5x488.5, BE 359.5x488.5. Enabled N/F/E/B/C/BE + Custom;
 * A + multiwall greyed. Between-point thickness interpolates.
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
    'corrugated-n': 1, 'corrugated-f': 1.2, 'corrugated-e': 1.5, 'corrugated-b': 3,
    'corrugated-c': 4, 'corrugated-be': 4, 'corrugated-custom': 1.5,
};
const GREYED = ['kraft-120g', 'corrugated-a', 'corrugated-bb',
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
        expect(boxMaxThickness(fresh)).toBe(4); // BE bottom
    }, 60000);

    it('bleed is paper 3 / corrugated 5 and geometry moves with thickness on every flute', () => {
        expect(at('white-350g', .5).bleed).toBe(3);
        for (const [stock, t] of [['corrugated-n', 1], ['corrugated-f', 1.2], ['corrugated-e', 1.5], ['corrugated-b', 3], ['corrugated-c', 4], ['corrugated-be', 4]] as const) {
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
        expect(thicknessRange(fresh, 'corrugated-c')).toEqual({ min: 3.5, max: 4, fixed: false });
        expect(thicknessRange(fresh, 'corrugated-be')).toEqual({ min: 4, max: 4, fixed: false });
        expect(thicknessRange(fresh, 'corrugated-custom')).toEqual({ min: .8, max: 4, fixed: false });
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

    it('every flute overall + bleed bounds are DXF-exact', () => {
        const FLUTES: Record<string, [number, number, number]> = {
            'corrugated-n': [1, 364.5, 494.5], 'corrugated-f': [1.2, 363.9, 494.3],
            'corrugated-e': [1.5, 364, 493.5], 'corrugated-b': [3, 361.5, 490],
            'corrugated-c': [4, 359.5, 488.5], 'corrugated-be': [4, 359.5, 488.5],
        };
        for (const [stock, [t, w, h]] of Object.entries(FLUTES)) {
            const r = at(stock, t);
            expect(r.overallSize, stock).toEqual({ width: w, height: h });
            expect(r.bleed, stock).toBe(5);
            const bleed = pathBounds(r.bleedPath);
            expect(bleed.maxX - bleed.minX, stock).toBeCloseTo(w + 10, 1);
            expect(bleed.maxY - bleed.minY, stock).toBeCloseTo(h + 10, 1);
            const overall = buildOverallDimensionSpecs(r);
            expect(overall.map((d) => Math.round(d.valueMm * 100) / 100), stock)
                .toEqual(expect.arrayContaining([w, h]));
        }
        // C and BE are the same net at t=4 in the DXFs.
        expect(sig('corrugated-c', 4)).toBe(sig('corrugated-be', 4));
    }, 120000);

    it('corrugated panels/creases sit at the DXF coordinates per flute', () => {
        const PANELS: Record<string, [number, Record<string, [number, number, number, number]>]> = {
            'corrugated-n': [1, {
                'top-tuck': [143.25, 0, 221.25, 28], 'top-lid': [101, 25.5, 263.5, 128],
                'side-1': [0, 129, 101.5, 209], 'dust-1': [0, 44.5, 101.5, 129],
                'snap-side-1': [0, 209, 101.5, 263], 'back': [101, 312, 263.5, 393.5],
                'snap-flap': [104, 393.5, 260.5, 494.5], 'snap-tongue': [159.75, 363.5, 204.75, 423.5],
                'glue-1': [1, 313.5, 102, 393.5],
            }],
            'corrugated-f': [1.2, {
                'side-1': [0, 129.2, 101.3, 208.8], 'dust-1': [0, 44.8, 101.3, 129.2],
                'snap-side-1': [0, 208.8, 101.3, 262.8], 'back': [100.7, 312, 263.2, 393.5],
                'snap-flap': [104.2, 393.5, 259.7, 494.3], 'snap-tongue': [159.45, 363.5, 204.45, 423.5],
                'glue-1': [1.1, 313.7, 101.9, 393.5],
            }],
            'corrugated-e': [1.5, {
                'side-1': [0, 129.5, 101.5, 208.5], 'dust-1': [0, 44, 101.5, 129.5],
                'snap-side-1': [0, 208.5, 101.5, 262.5], 'back': [100.75, 312, 263.25, 393],
                'snap-flap': [105.75, 393, 258.25, 493.5], 'snap-tongue': [160, 363, 204, 423],
                'glue-1': [1.75, 314.5, 102.25, 393],
            }],
            'corrugated-b': [3, {
                'top-tuck': [145.25, 0, 216.25, 29], 'top-lid': [99.5, 23, 262, 127],
                'side-1': [0, 130, 101, 206], 'dust-1': [0, 43.5, 101, 130],
                'snap-side-1': [0, 206, 101, 260], 'back': [99.5, 311, 262, 391],
                'snap-flap': [109.5, 391, 252, 490], 'snap-tongue': [160.75, 361, 200.75, 421],
                'glue-1': [3.5, 316, 102.5, 391],
            }],
            'corrugated-c': [4, {
                'side-1': [0, 131, 100.5, 205], 'dust-1': [0, 43.5, 100.5, 131],
                'snap-side-1': [0, 205, 100.5, 259], 'back': [98.5, 311, 261, 390.5],
                'snap-flap': [111.75, 390.5, 247.75, 488.5], 'snap-tongue': [160.75, 360.5, 198.75, 420.5],
                'glue-1': [4.5, 317.5, 102.5, 390.5],
            }],
        };
        for (const [stock, [t, want]] of Object.entries(PANELS)) {
            const r = at(stock, t);
            for (const [id, boundsWant] of Object.entries(want)) {
                const b = box(r, id);
                expect([b.minX, b.minY, b.maxX, b.maxY].map((v) => Math.round(v * 100) / 100), `${stock} ${id}`)
                    .toEqual(boundsWant);
            }
        }
        // B-flute DXF fold segments: dust crease, split tuck/snap
        // creases, tongue fold, slot gap in the snap-side hinge.
        const creases = at('corrugated-b', 3).creasePaths.join(' ');
        for (const seg of [
            'M3 121 L99.5 121', 'M262 121 L358.5 121',
            'M99.5 127 L262 127', 'M99.5 209 L262 209', 'M99.5 311 L262 311',
            'M145.25 27 L161.25 27', 'M200.25 27 L216.25 27',
            'M109.5 391 L145.75 391', 'M215.75 391 L252 391',
            'M160.75 361 L200.75 361', 'M160.75 391 L200.75 391',
            'M0 206 L33.5 206', 'M67.5 206 L101 206',
            'M102.5 316 L102.5 391', 'M101 130 L101 206',
        ]) expect(creases, seg).toContain(seg);
    }, 120000);

    it('edited thickness between measured points interpolates and regenerates', () => {
        // B-flute at its range bottom t=2.5, between E (1.5) and B (3).
        const r = at('corrugated-b', 2.5);
        expect(r.overallSize.width).toBeCloseTo(362.33, 1);
        expect(r.overallSize.height).toBeCloseTo(491.17, 1);
        expect(sig('corrugated-b', 2.5)).not.toBe(sig('corrugated-b', 3));
        expect(sig('corrugated-c', 3.5)).not.toBe(sig('corrugated-c', 4));
        expect(sig('corrugated-custom', 2)).not.toBe(sig('corrugated-custom', 3.5));
        // Flap Details/blue labels stay put on corrugated, bleed reads 5.
        const params = { ...drawingForMaterial(fresh, 'corrugated-b'), thickness: 3 };
        const fields = flapFields(params);
        expect([fields.glue.value, fields.tuck.value, fields.dust.value, fields.lock.value, fields.bleed.value])
            .toEqual([15, 28, 22, 15, 5]);
        const marks = flapMarks(at('corrugated-b', 3), params, 'outside', null);
        expect(marks.map((m) => m.key)).toEqual(expect.arrayContaining(['glue', 'tuck', 'dust', 'lock', 'bleed']));
        expect(marks.every((m) => m.reference)).toBe(true);
        expect(marks.map((m) => m.text)).toEqual(expect.arrayContaining(['15 mm', '28 mm', '22 mm', '5 mm']));
    }, 120000);

    it('3D at B t=3: flat sheet is the DXF net, closed box assembles', () => {
        const r = at('corrugated-b', 3);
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
        expect(flat.x).toBeCloseTo(361.5, 0);
        expect(flat.z).toBeCloseTo(490, 0);
        const closed = world(1);
        expect(closed.x).toBeGreaterThan(160);
        expect(closed.x).toBeLessThan(175);
        expect(closed.y).toBeGreaterThan(78);
        expect(closed.y).toBeLessThan(92);
        expect(closed.z).toBeGreaterThan(98);
        expect(closed.z).toBeLessThan(112);
        // Every panel folds (no panel left flat at progress 1).
        const stage = (id: string) => r.panels.find((p) => p.id === id)!.foldStage!;
        expect(stage('snap-flap')[1]).toBeLessThanOrEqual(.85);
        expect(stage('top-tuck')[1]).toBeLessThanOrEqual(.9);
    }, 60000);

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
