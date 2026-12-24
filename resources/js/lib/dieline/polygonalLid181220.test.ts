import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { BoxParams, Pt } from '@/types/design';
import { flapMarks } from '@/components/editor/flapAnnotations';
import { pickBasicDimensions } from '@/components/editor/dielineAnnotations';
import { dielineToDxf } from '../export/dxf';
import { dielineToSvg } from '../export/svg';
import { buildAssembly } from '../three/assembly';
import { boxStock, hasBoxStock } from '../three/boxStock';
import { foldedBounds } from '../three/foldShape';
import { catalogueMeasurement } from './catalogueMeasurements';
import { flapFields, flapGroups, generateDieline, resolveFlaps } from './index';
import { bounds } from './geometry';
import { svgPathToPolylines } from './svgPath';

// Pacdora 181220 reference point only: L60 H180, white board 0.5 mm, DXF fixture below.
// Materials/greyed, other sizes, thicknesses, side counts and 3D are unverified.
const seed: BoxParams = {
    style: 'polygonal-lid-181220', length: 60, width: 60, depth: 180,
    thickness: 0.5, unit: 'mm', construction: 'folding',
};
const sheet = generateDieline(seed);

type Seg = { a: Pt; b: Pt };

function dxfSegments(layer: string): Seg[] {
    const text = readFileSync(new URL('../../fixtures/dielines/polygonal-lid-181220-60x180-white-0.5mm-reference.dxf', import.meta.url), 'utf8');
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
    const cuts = layer === 'cuts' ? segs : dxfSegmentsRaw('cuts');
    const minX = Math.min(...cuts.flatMap((s) => [s.a.x, s.b.x]));
    const maxY = Math.max(...cuts.flatMap((s) => [s.a.y, s.b.y]));
    return segs.map((s) => ({
        a: { x: s.a.x - minX, y: maxY - s.a.y },
        b: { x: s.b.x - minX, y: maxY - s.b.y },
    }));
}
function dxfSegmentsRaw(layer: string): Seg[] {
    const text = readFileSync(new URL('../../fixtures/dielines/polygonal-lid-181220-60x180-white-0.5mm-reference.dxf', import.meta.url), 'utf8');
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

    it('leaves material availability unknown instead of inventing a greyed list', () => {
        expect(hasBoxStock(seed)).toBe(false);
        for (const slug of ['white-350g', 'white-400g', 'kraft-120g', 'art-200g', 'corrugated-n', 'corrugated-e', 'corrugated-custom']) {
            expect(boxStock(seed, slug), slug).toBeNull();
        }
    });

    it('is seeded in the catalogue at the reference size and exports cut/fold/bleed', () => {
        const preset = catalogueMeasurement(seed, 'variable-quantity-polygonal-box-with-lid');
        expect(preset?.material).toBe('white-350g');
        expect(preset?.params).toMatchObject({ style: 'polygonal-lid-181220', length: 60, width: 60, depth: 180, thickness: 0.5 });
        const dxf = dielineToDxf(sheet);
        expect(dxf).toContain('CUT');
        expect(dxf).toContain('FOLD');
        expect(dxf).toContain('BLEED');
        expect(dielineToSvg(sheet, { params: seed })).toContain(sheet.cutPath);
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
    });
});
