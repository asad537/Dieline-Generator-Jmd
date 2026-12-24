import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { BoxParams, Pt } from '@/types/design';
import { flapMarks } from '@/components/editor/flapAnnotations';
import { pickBasicDimensions } from '@/components/editor/dielineAnnotations';
import { dielineToDxf } from '../export/dxf';
import { buildPrintPdf } from '../export/pdf';
import { dielineToSvg } from '../export/svg';
import { pickerMaterialGroups } from '@/components/editor/pickerMaterialGroups';
import { buildAssembly } from '../three/assembly';
import { thicknessRange } from '../three/materials';
import { boxStock, hasBoxStock } from '../three/boxStock';
import { foldedBounds } from '../three/foldShape';
import { catalogueCaliper, catalogueMeasurement, drawingForMaterial } from './catalogueMeasurements';
import { flapFields, flapGroups, generateDieline, resolveFlaps } from './index';
import { bounds } from './geometry';
import { svgPathToPolylines } from './svgPath';

// Pacdora 181220 measured points: L60 H180 white board 0.5 mm and corrugated
// 1.0 mm (N/F/Custom downloads entity-identical, E+ greyed), DXF fixtures below.
// Paper grades, other sizes, thicknesses between the points, side counts and
// Pacdora's own 3D presentation are unverified.
const seed: BoxParams = {
    style: 'polygonal-lid-181220', length: 60, width: 60, depth: 180,
    thickness: 0.5, unit: 'mm', construction: 'folding',
};
const sheet = generateDieline(seed);
const corrugatedParams: BoxParams = { ...seed, thickness: 1, measuredEditorStock: 'corrugated-n' };
const corrugated = generateDieline(corrugatedParams);
const CORRUGATED_FIXTURE = 'polygonal-lid-181220-60x180-corrugated-1mm-reference.dxf';

type Seg = { a: Pt; b: Pt };

function dxfSegments(layer: string, fixture = 'polygonal-lid-181220-60x180-white-0.5mm-reference.dxf'): Seg[] {
    const text = readFileSync(new URL(`../../fixtures/dielines/${fixture}`, import.meta.url), 'utf8');
    const lines = text.split(/\r?\n/);
    const segs: Seg[] = [];
    let inEntities = false;
    let current: Record<string, string> = {};
    const flush = () => {
        if (current['8'] === layer && current['10'] !== undefined) {
            segs.push({
                a: { x: Number(current['10']), y: Number(current['20']) },
                b: { x: Number(current['11']), y: Number(current['21']) },
            });
        }
        current = {};
    };
    for (let i = 0; i + 1 < lines.length; i += 2) {
        const code = lines[i].trim();
        const value = lines[i + 1].trim();
        if (code === '2' && value === 'ENTITIES') inEntities = true;
        if (!inEntities) continue;
        if (code === '0') flush();
        else current[code] = value;
    }
    flush();
    // Normalise to the sheet: cut origin at (0,0), DXF y-up flipped to sheet y-down.
    const cuts = layer === 'cuts' ? segs : dxfSegmentsRaw('cuts', fixture);
    const minX = Math.min(...cuts.flatMap((s) => [s.a.x, s.b.x]));
    const maxY = Math.max(...cuts.flatMap((s) => [s.a.y, s.b.y]));
    return segs.map((s) => ({
        a: { x: s.a.x - minX, y: maxY - s.a.y },
        b: { x: s.b.x - minX, y: maxY - s.b.y },
    }));
}
function dxfSegmentsRaw(layer: string, fixture: string): Seg[] {
    const text = readFileSync(new URL(`../../fixtures/dielines/${fixture}`, import.meta.url), 'utf8');
    const lines = text.split(/\r?\n/);
    const segs: Seg[] = [];
    let inEntities = false;
    let current: Record<string, string> = {};
    const flush = () => {
        if (current['8'] === layer && current['10'] !== undefined) {
            segs.push({ a: { x: Number(current['10']), y: Number(current['20']) }, b: { x: Number(current['11']), y: Number(current['21']) } });
        }
        current = {};
    };
    for (let i = 0; i + 1 < lines.length; i += 2) {
        const code = lines[i].trim();
        const value = lines[i + 1].trim();
        if (code === '2' && value === 'ENTITIES') inEntities = true;
        if (!inEntities) continue;
        if (code === '0') flush();
        else current[code] = value;
    }
    flush();
    return segs;
}

const pathSegments = (path: string): Seg[] =>
    svgPathToPolylines(path).flatMap(({ pts, closed }) =>
        pts.slice(1).map((b, i) => ({ a: pts[i], b })).concat(closed && pts.length > 2 ? [{ a: pts[pts.length - 1], b: pts[0] }] : []));

function distToSeg(p: Pt, s: Seg): number {
    const dx = s.b.x - s.a.x;
    const dy = s.b.y - s.a.y;
    const len2 = dx * dx + dy * dy;
    const u = len2 ? Math.max(0, Math.min(1, ((p.x - s.a.x) * dx + (p.y - s.a.y) * dy) / len2)) : 0;
    return Math.hypot(p.x - (s.a.x + dx * u), p.y - (s.a.y + dy * u));
}

/** Worst sampled distance from segments `from` to the nearest segment in `to`. */
function worstCover(from: Seg[], to: Seg[]): number {
    let worst = 0;
    for (const s of from) {
        const len = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
        const steps = Math.max(2, Math.ceil(len / 5));
        for (let i = 0; i <= steps; i++) {
            const p = { x: s.a.x + ((s.b.x - s.a.x) * i) / steps, y: s.a.y + ((s.b.y - s.a.y) * i) / steps };
            worst = Math.max(worst, Math.min(...to.map((t) => distToSeg(p, t))));
        }
    }
    return worst;
}

describe('polygonal-lid-181220 (Pacdora 181220, L60 H180 white 0.5)', () => {
    it('matches the DXF cut, fold and bleed edges segment by segment', () => {
        expect(sheet.overallSize.width).toBeCloseTo(465.95636736332375, 3);
        expect(sheet.overallSize.height).toBeCloseTo(518.8002932549743, 3);
        expect(sheet.parts).toEqual(['lid', 'base']);
        expect(sheet.combinedSheet).toBe(true);
        expect(sheet.panels).toHaveLength(22);
        expect(sheet.bleed).toBe(3);

        const cut = pathSegments(sheet.cutPath);
        const dxfCut = dxfSegments('cuts');
        expect(dxfCut).toHaveLength(50);
        expect(worstCover(dxfCut, cut)).toBeLessThan(0.01);
        expect(worstCover(cut, dxfCut)).toBeLessThan(0.01);

        const folds = sheet.creasePaths.flatMap(pathSegments);
        // The DXF carries one extra 0.001 mm fold artifact; the 20 real creases match.
        const dxfFolds = dxfSegments('folds').filter((s) => Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y) > 0.01);
        expect(dxfFolds).toHaveLength(20);
        expect(worstCover(dxfFolds, folds)).toBeLessThan(0.01);
        expect(worstCover(folds, dxfFolds)).toBeLessThan(0.01);

        const bleed = pathSegments(sheet.bleedPath);
        const dxfBleed = dxfSegments('bleeds');
        expect(dxfBleed).toHaveLength(38);
        expect(worstCover(dxfBleed, bleed)).toBeLessThan(0.05);
        expect(worstCover(bleed, dxfBleed)).toBeLessThan(0.05);
    });

    it('has the DXF wall, cap, flap and glue sizes', () => {
        const panel = (id: string) => sheet.panels.find((p) => p.id === id)!;
        const box = (id: string) => bounds([panel(id).polygon]);
        // Pentagon side from apothem: base 87.185, lid 90.091 (apothem 62).
        expect(box('base-wall-2').width).toBeCloseTo(87.185102359, 3);
        expect(box('base-wall-4').width).toBeCloseTo(86.685102359, 3); // last wall trimmed by t
        expect(box('base-wall-2').height).toBeCloseTo(180, 6);
        expect(box('lid-wall-2').width).toBeCloseTo(90.091273473, 3);
        expect(box('lid-wall-4').width).toBeCloseTo(89.591273473, 3);
        expect(box('lid-wall-2').height).toBeCloseTo(36, 6);
        expect(panel('base-cap').polygon).toHaveLength(5);
        expect(panel('lid-cap').polygon).toHaveLength(5);
        expect(box('base-flap-0').height).toBe(27);
        expect(box('lid-flap-0').height).toBe(28);
        expect(box('base-glue').width).toBe(16);
        expect(box('lid-glue').width).toBe(16);
        // Pieces centred, 30 mm gap between lid strip foot and base strip top.
        const lid = bounds(sheet.panels.filter((p) => p.part === 'lid').map((p) => p.polygon));
        const base = bounds(sheet.panels.filter((p) => p.part === 'base').map((p) => p.polygon));
        expect((lid.minX + lid.maxX) / 2).toBeCloseTo((base.minX + base.maxX) / 2, 6);
        expect(box('base-wall-0').minY - box('lid-wall-0').maxY).toBeCloseTo(30, 6);
        expect(sheet.sizes?.knife).toEqual({ length: 60, width: 60, depth: 180 });
    });

    it('matches the measured min/max DXFs and interpolates between them', () => {
        // sess-1338815756 DXFs: min 291.59x324.47 glue/dust 16/16,
        // default 465.96x518.8 glue/dust 16/27, max 692.92x760.96 glue/dust 25/41.
        const at = (length: number, depth: number) => {
            const params = { ...seed, length, width: length, depth };
            return { params, sheet: generateDieline(params), flaps: resolveFlaps(params) };
        };
        const min = at(36, 108);
        expect(min.sheet.overallSize.width).toBeCloseTo(291.59, 2);
        expect(min.sheet.overallSize.height).toBeCloseTo(324.47, 2);
        expect(min.flaps).toMatchObject({ glue: 16, dust: 16, lidFlap: 17, lidDepth: 21 });
        const max = at(90, 270);
        expect(max.sheet.overallSize.width).toBeCloseTo(692.92, 2);
        expect(max.sheet.overallSize.height).toBeCloseTo(760.96, 2);
        expect(max.flaps).toMatchObject({ glue: 25, dust: 41, lidFlap: 42, lidDepth: 54 });
        // Piecewise-linear between the measured points, clamped outside them.
        expect(at(48, 144).flaps).toMatchObject({ glue: 16, dust: 21.5, lidDepth: 28.5 });
        expect(at(75, 225).flaps).toMatchObject({ glue: 20.5, dust: 34, lidDepth: 45 });
        expect(at(20, 60).flaps).toMatchObject({ glue: 16, dust: 16, lidDepth: 21 });
        expect(at(120, 360).flaps).toMatchObject({ glue: 25, dust: 41, lidDepth: 54 });
        // Measured defaults sit inside their flap-field limits at min and max.
        for (const { params } of [min, max]) {
            const fields = flapFields(params);
            for (const key of ['lidDepth', 'lidFlap', 'dust', 'glue'] as const) {
                expect(fields[key].value, key).toBeGreaterThanOrEqual(fields[key].min);
                expect(fields[key].value, key).toBeLessThanOrEqual(fields[key].max);
            }
        }
    });

    it('exposes flap details with blue labels and inside dimension lines', () => {
        const fields = flapFields(seed);
        expect(fields.polygonSides).toMatchObject({ value: 5, min: 3, max: 12 });
        expect(fields.lidDepth.value).toBe(36);
        expect(fields.lidFlap.value).toBe(28);
        expect(fields.dust.value).toBe(27);
        expect(fields.glue.value).toBe(16);
        expect(fields.glueAngle.value).toBe(15);
        expect(fields.telescopeFit.value).toBe(2);
        expect(fields.partGap.value).toBe(30);
        expect(fields.bleed.value).toBe(3);
        expect(flapGroups(seed).map((g) => g.size)).toEqual(
            ['polygonSides', 'lidDepth', 'lidFlap', 'dust', 'glue', 'telescopeFit', 'partGap', 'bleed']);
        for (const side of ['outside', 'inside'] as const) {
            const marks = flapMarks(sheet, seed, side, null);
            expect(marks.map((m) => m.key)).toEqual(
                ['polygonSides', 'lidDepth', 'lidFlap', 'dust', 'glue', 'telescopeFit', 'partGap', 'bleed']);
            expect(marks.every((m) => m.reference)).toBe(true); // plain blue #008cff, no chip
        }
        const dims = pickBasicDimensions(sheet, 'outside', seed);
        expect(dims.map((d) => Math.round(d.valueMm * 1000) / 1000)).toEqual([87.185, 180, 36, 60]);
        expect(dims.every((d) => d.placement === 'inside' && d.color === '#008cff')).toBe(true);
    });

    it('regenerates for edited sides, flaps and thickness (local extrapolation)', () => {
        const hex = generateDieline({ ...seed, flapSizes: { polygonSides: 6 } });
        expect(hex.panels.find((p) => p.id === 'base-cap')!.polygon).toHaveLength(6);
        expect(hex.panels).toHaveLength(26);
        const edited = generateDieline({ ...seed, flapSizes: { lidDepth: 50, glue: 20 } });
        expect(bounds([edited.panels.find((p) => p.id === 'lid-wall-0')!.polygon]).height).toBe(50);
        expect(bounds([edited.panels.find((p) => p.id === 'lid-glue')!.polygon]).width).toBe(20);
        const thick = generateDieline({ ...seed, thickness: 1.5, construction: 'corrugated' });
        expect(resolveFlaps({ ...seed, thickness: 1.5, construction: 'corrugated' }).bleed).toBe(5);
        expect(thick.overallSize.width).toBeGreaterThan(sheet.overallSize.width);
        const inches = generateDieline({ ...seed, length: 60 / 25.4, width: 60 / 25.4, depth: 180 / 25.4, thickness: 0.5 / 25.4, unit: 'in' });
        expect(inches.overallSize.width).toBeCloseTo(sheet.overallSize.width, 1);
        expect(flapFields({ ...seed, unit: 'in' }).polygonSides.value).toBe(5);
    });

    it('matches the corrugated DXF cut, fold and bleed edges segment by segment (N/F/Custom sheet)', () => {
        expect(corrugated.overallSize.width).toBeCloseTo(479.9872, 3);
        expect(corrugated.overallSize.height).toBeCloseTo(523.2724, 3);
        expect(corrugated.bleed).toBe(5);
        const panel = (id: string) => bounds([corrugated.panels.find((p) => p.id === id)!.polygon]);
        // Lid apothem 64 (wall 92.997, last 91.997); base wall 87.185, last 86.185.
        expect(panel('lid-wall-2').width).toBeCloseTo(92.9974, 3);
        expect(panel('lid-wall-4').width).toBeCloseTo(91.9974, 3);
        expect(panel('base-wall-2').width).toBeCloseTo(87.1851, 3);
        expect(panel('base-wall-4').width).toBeCloseTo(86.1851, 3);
        expect(panel('lid-flap-0').height).toBe(29);
        expect(panel('base-flap-0').height).toBe(27);
        expect(panel('lid-wall-2').height).toBe(36);
        expect(panel('base-wall-2').height).toBe(180);
        const fields = flapFields(corrugatedParams);
        expect(fields.lidFlap.value).toBe(29);
        expect(fields.dust.value).toBe(27);
        expect(fields.telescopeFit.value).toBe(4);
        expect(fields.bleed.value).toBe(5);
        for (const side of ['outside', 'inside'] as const) {
            const marks = flapMarks(corrugated, corrugatedParams, side, null);
            expect(marks.map((m) => m.key)).toEqual(
                ['polygonSides', 'lidDepth', 'lidFlap', 'dust', 'glue', 'telescopeFit', 'partGap', 'bleed']);
            expect(marks.every((m) => m.reference)).toBe(true);
        }
        const dims = pickBasicDimensions(corrugated, 'outside', corrugatedParams);
        expect(dims.map((d) => Math.round(d.valueMm * 1000) / 1000)).toEqual([87.185, 180, 36, 60]);
        expect(dims.every((d) => d.placement === 'inside' && d.color === '#008cff')).toBe(true);

        const cut = pathSegments(corrugated.cutPath);
        const dxfCut = dxfSegments('cuts', CORRUGATED_FIXTURE);
        expect(dxfCut).toHaveLength(50);
        expect(worstCover(dxfCut, cut)).toBeLessThan(0.01);
        expect(worstCover(cut, dxfCut)).toBeLessThan(0.01);
        const folds = corrugated.creasePaths.flatMap(pathSegments);
        const dxfFolds = dxfSegments('folds', CORRUGATED_FIXTURE).filter((s) => Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y) > 0.01);
        expect(dxfFolds).toHaveLength(20);
        expect(worstCover(dxfFolds, folds)).toBeLessThan(0.01);
        expect(worstCover(folds, dxfFolds)).toBeLessThan(0.01);
        const bleed = pathSegments(corrugated.bleedPath);
        const dxfBleed = dxfSegments('bleeds', CORRUGATED_FIXTURE);
        expect(dxfBleed).toHaveLength(38);
        expect(worstCover(dxfBleed, bleed)).toBeLessThan(0.05);
        expect(worstCover(bleed, dxfBleed)).toBeLessThan(0.05);
    });

    it('enables only N/F/Custom corrugated, greys E and thicker, caps board at 1 mm', () => {
        expect(hasBoxStock(seed)).toBe(true);
        for (const slug of ['corrugated-n', 'corrugated-f', 'corrugated-custom']) {
            expect(boxStock(seed, slug), slug).toBe('on');
            expect(catalogueCaliper(seed, slug, 1.2), slug).toBe(1);
            expect(drawingForMaterial(seed, slug).measuredEditorStock).toBe(slug);
        }
        for (const slug of ['corrugated-e', 'corrugated-b', 'corrugated-c', 'corrugated-be', 'corrugated-a',
            'corrugated-bb', 'corrugated-bc', 'corrugated-ab', 'corrugated-ac', 'corrugated-aa',
            'corrugated-bcb', 'corrugated-bac', 'corrugated-baa', 'corrugated-aca', 'corrugated-aaa']) {
            expect(boxStock(seed, slug), slug).toBe('greyed');
        }
        const items = pickerMaterialGroups(seed).flatMap((g) => g.items);
        const item = (slug: string) => items.find((i) => i.value === slug);
        for (const slug of ['corrugated-n', 'corrugated-f', 'corrugated-custom']) expect(item(slug)?.disabled, slug).toBeFalsy();
        for (const slug of ['corrugated-e', 'corrugated-b', 'corrugated-a']) expect(item(slug)?.disabled, slug).toBe(true);
        // Thickness stays editable inside each enabled stock's range.
        expect(thicknessRange(seed, 'corrugated-n')).toEqual({ min: 0.8, max: 1, fixed: false });
        expect(thicknessRange(seed, 'corrugated-f')).toEqual({ min: 1, max: 1, fixed: false });
        expect(thicknessRange(seed, 'corrugated-custom')).toEqual({ min: 0.8, max: 1, fixed: false });
        expect(thicknessRange(seed, 'white-custom')).toEqual({ min: 0.2, max: 0.8, fixed: false });
    });

    it('regenerates the corrugated sheet when thickness is edited down and up', () => {
        const thin = generateDieline({ ...corrugatedParams, thickness: 0.8 });
        expect(thin.bleed).toBe(5); // still corrugated stock at 0.8
        expect(thin.overallSize.width).toBeLessThan(corrugated.overallSize.width);
        expect(thin.overallSize.height).toBeLessThan(corrugated.overallSize.height);
        expect(resolveFlaps({ ...corrugatedParams, thickness: 0.8 }).telescopeFit).toBeCloseTo(3.2, 6);
        const paperThin = generateDieline({ ...seed, thickness: 0.35, measuredEditorStock: 'white-250g' });
        expect(paperThin.bleed).toBe(3);
        expect(paperThin.overallSize.width).toBeLessThan(sheet.overallSize.width);
        const paperThick = generateDieline({ ...seed, thickness: 0.8, measuredEditorStock: 'white-custom' });
        expect(paperThick.bleed).toBe(3);
        expect(paperThick.overallSize.width).toBeGreaterThan(sheet.overallSize.width);
        expect(paperThick.overallSize.height).toBeGreaterThan(sheet.overallSize.height);
    });

    it('is seeded in the catalogue at the reference size and exports cut/fold/bleed', async () => {
        const preset = catalogueMeasurement(seed, 'variable-quantity-polygonal-box-with-lid');
        expect(preset?.material).toBe('white-350g');
        expect(preset?.params).toMatchObject({ style: 'polygonal-lid-181220', length: 60, width: 60, depth: 180, thickness: 0.5 });
        const dxf = dielineToDxf(sheet);
        expect(dxf).toContain('CUT');
        expect(dxf).toContain('FOLD');
        expect(dxf).toContain('BLEED');
        expect(dielineToSvg(sheet, { params: seed })).toContain(sheet.cutPath);
        const corrDxf = dielineToDxf(corrugated);
        for (const layer of ['CUT', 'FOLD', 'BLEED']) expect(corrDxf).toContain(layer);
        expect(dielineToSvg(corrugated, { params: corrugatedParams })).toContain(corrugated.cutPath);
        const pdf = await buildPrintPdf([{ name: 'Outside', result: corrugated, artwork: null }],
            { title: 'Polygonal lid 181220', params: corrugatedParams });
        expect(new TextDecoder('latin1').decode(pdf.slice(0, 5))).toBe('%PDF-');
    });

    it('folds into a pentagonal tube with the lid over the base (3D unverified vs Pacdora)', () => {
        const base = { ...sheet, panels: sheet.panels.filter((p) => p.part === 'base') };
        const lid = { ...sheet, panels: sheet.panels.filter((p) => p.part === 'lid') };
        const baseBox = foldedBounds(base.panels, 1);
        const lidBox = foldedBounds(lid.panels, 1);
        // Folded footprint is the pentagon bbox; heights are wall + cap plane.
        expect(baseBox.max.y - baseBox.min.y).toBeCloseTo(180, 3);
        expect(lidBox.max.y - lidBox.min.y).toBeCloseTo(36, 3);
        expect(lidBox.max.x - lidBox.min.x).toBeGreaterThan(baseBox.max.x - baseBox.min.x);
        const closed = buildAssembly(seed.style, sheet, 1, 0.5);
        expect(closed.map((p) => p.key)).toEqual(['base', 'lid']);
        const open = buildAssembly(seed.style, sheet, 0, 0.5);
        expect(open.map((p) => p.key)).toEqual(['base', 'lid']);
        // Closed lid rim sits over the base top, lid top above it.
        const lidPiece = closed[1];
        const lidWorld = foldedBounds(lidPiece.result.panels, lidPiece.fold, lidPiece.orientation);
        expect(lidPiece.position[1] + lidWorld.max.y).toBeGreaterThan(180);
        expect(lidPiece.position[1] + lidWorld.min.y).toBeGreaterThan(180 - 36 - 2);
        expect(lidPiece.position[1] + lidWorld.min.y).toBeLessThan(180);
        // Corrugated board: same telescope, lid clears the base all round.
        const corrClosed = buildAssembly(seed.style, corrugated, 1, 1);
        const corrLid = foldedBounds(corrClosed[1].result.panels, corrClosed[1].fold, corrClosed[1].orientation);
        const corrBase = foldedBounds(corrClosed[0].result.panels, corrClosed[0].fold, corrClosed[0].orientation);
        expect(corrLid.max.x - corrLid.min.x).toBeGreaterThan(corrBase.max.x - corrBase.min.x);
        expect(corrLid.max.z - corrLid.min.z).toBeGreaterThan(corrBase.max.z - corrBase.min.z);
        expect(corrClosed[1].position[1] + corrLid.max.y).toBeGreaterThan(180);
        expect(corrClosed[1].position[1] + corrLid.min.y).toBeLessThan(180);
        expect(corrClosed[1].position[1] + corrLid.min.y).toBeGreaterThan(180 - 36 - 2);
        const corrOpen = buildAssembly(seed.style, corrugated, 0, 1);
        expect(corrOpen.map((p) => p.key)).toEqual(['base', 'lid']);
        // Open lid stands beside the base, not floating over it.
        expect(corrOpen[1].position[0]).toBeLessThan(corrOpen[0].position[0]);
    });
});
