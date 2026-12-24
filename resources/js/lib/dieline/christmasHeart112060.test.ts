import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { BoxParams } from '../../types/design';
import { dielineToDxf } from '../export/dxf';
import { dielineToSvg } from '../export/svg';
import { boxStock } from '../three/boxStock';
import { buildFoldTree, panelMatrices } from '../three/foldTree';
import { catalogueMeasurement } from './catalogueMeasurements';
import { flapFields, flapGroups } from './flaps';
import { generateDieline } from './index';
import { CHRISTMAS_HEART_112060_REFERENCE } from './styles/christmas-heart-112060';

const seed: BoxParams = {
    style: 'christmas-heart-112060', length: 120, width: 120, depth: 120,
    thickness: 0.5, unit: 'mm', construction: 'folding',
};
const base = catalogueMeasurement(seed, 'christmas-heart-112060')!.params;

const boundsOf = (pts: { x: number; y: number }[]) => ({
    minX: Math.min(...pts.map((p) => p.x)), maxX: Math.max(...pts.map((p) => p.x)),
    minY: Math.min(...pts.map((p) => p.y)), maxY: Math.max(...pts.map((p) => p.y)),
});
const pathBounds = (path: string) => {
    const nums = [...path.matchAll(/-?\d+(?:\.\d+)?/g)].map((m) => parseFloat(m[0]));
    const xs = nums.filter((_, i) => i % 2 === 0);
    const ys = nums.filter((_, i) => i % 2 === 1);
    return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
};

/**
 * Pacdora 112060, 120 cube, white t0.5. Reference DXF downloaded 2026-12-24
 * (fixture below); every expected value is read from that DXF, not from the
 * generator. Other stocks/modes are unverified (see docs note).
 */
describe('Pacdora 112060 Christmas heart (DXF-exact at defaults)', () => {
    it('catalogue preset resolves to the 120 cube, standard flaps', () => {
        expect(CHRISTMAS_HEART_112060_REFERENCE).toMatchObject({ id: 112060, size: [120, 120, 120], dxfVerified: true });
        expect(base).toMatchObject({ length: 120, width: 120, depth: 120, thickness: 0.5 });
        expect(base.flapSizes).toMatchObject({ standard: true });
    }, 60_000);

    it('cut bounds 495.5x321 and bleed bounds 485.5x327, glue unprinted', () => {
        const r = generateDieline(base);
        expect(r.overallSize.width).toBeCloseTo(495.5, 3);
        expect(r.overallSize.height).toBeCloseTo(321, 3);
        expect(r.bleed).toBe(3);
        const bleed = pathBounds(r.bleedPath);
        expect(bleed.minX).toBeCloseTo(13, 1);
        expect(bleed.maxX - bleed.minX).toBeCloseTo(485.5, 1);
        expect(bleed.maxY - bleed.minY).toBeCloseTo(327, 1);
        expect(r.safePath.length).toBeGreaterThan(50);
        expect(r.panels.map((p) => p.id)).toEqual([
            'back', 'side-1', 'front', 'side-2', 'glue',
            'lid-back', 'heart-back', 'tuck-side-1', 'lid-front', 'heart-front', 'tuck-side-2',
            'bottom-back', 'bottom-side-1', 'bottom-front', 'bottom-side-2',
        ]);
    }, 60_000);

    it('every DXF cut line endpoint is a generated panel vertex (edge-to-edge)', () => {
        const dxf = readFileSync(
            'resources/js/fixtures/dielines/christmas-heart-112060-120x120x120-white-0.5mm-reference.dxf', 'utf8');
        const lines = dxf.split(/\r?\n/).map((s) => s.trim());
        const endpoints: { x: number; y: number }[] = [];
        let layer = '';
        let entity = '';
        let inEntities = false;
        for (let i = 0; i + 1 < lines.length; i += 2) {
            const [code, value] = [lines[i], lines[i + 1]];
            if (code === '2' && value === 'ENTITIES') inEntities = true;
            if (code === '0' && value === 'ENDSEC') inEntities = false;
            if (code === '0') { entity = value; layer = ''; }
            if (code === '8') layer = value;
            if (inEntities && entity === 'LINE' && layer === 'cuts' && (code === '10' || code === '11')) {
                const y = parseFloat(lines[i + 3]);
                endpoints.push({ x: parseFloat(value) - 30, y: 384 - y });
            }
        }
        expect(endpoints.length).toBeGreaterThan(100);
        const r = generateDieline(base);
        const vertices = r.panels.flatMap((p) => p.polygon);
        const missing = endpoints.filter((e) =>
            !vertices.some((v) => Math.abs(v.x - e.x) < 0.02 && Math.abs(v.y - e.y) < 0.02));
        expect(missing).toEqual([]);
    }, 60_000);

    it('heart, slit, tuck and bottom geometry at DXF sizes', () => {
        const r = generateDieline(base);
        const panel = (id: string) => r.panels.find((p) => p.id === id)!;
        const heart = boundsOf(panel('heart-front').polygon);
        expect(heart.maxY - heart.minY).toBeCloseTo(45, 2);
        expect(heart.maxX - heart.minX).toBeCloseTo(58, 2);
        const dip = panel('heart-front').polygon
            .reduce((a, p) => (Math.abs(p.x - (heart.minX + heart.maxX) / 2) < Math.abs(a.x - (heart.minX + heart.maxX) / 2) ? p : a));
        expect(dip.y - heart.minY).toBeCloseTo(9.615, 2);
        const lid = panel('lid-front');
        const lidB = boundsOf(lid.polygon);
        expect(lidB.maxY - lidB.minY).toBeCloseTo(59.5, 2);
        const slitPts = lid.polygon.filter((p) => Math.abs(p.x - (lidB.minX + lidB.maxX) / 2) <= 8.01 && p.y > lidB.minY);
        expect(Math.max(...slitPts.map((p) => p.y)) - lidB.minY).toBeCloseTo(30.5, 2);
        const tuck = panel('tuck-side-1');
        const tuckB = boundsOf(tuck.polygon);
        expect(tuckB.maxY - tuckB.minY).toBeCloseTo(75, 2);
        expect(tuck.creases).toHaveLength(2);
        expect(tuck.creases![0].a.y).toBeCloseTo(tuckB.minY + 15, 2);
        const bottomFront = boundsOf(panel('bottom-front').polygon);
        expect(bottomFront.maxY - bottomFront.minY).toBeCloseTo(96, 2);
        const bottomSide = boundsOf(panel('bottom-side-1').polygon);
        expect(bottomSide.maxY - bottomSide.minY).toBeCloseTo(60, 2);
        expect(boundsOf(panel('glue').polygon).maxX).toBeCloseTo(16, 2);
        expect(panel('bottom-front').creases).toHaveLength(1);
    }, 60_000);

    it('flap Details defaults at DXF sizes, blue groups present, editable', () => {
        const f = flapFields(base);
        const expected: Record<string, number> = {
            lidFlap: 60, lidTab: 45, tuck: 75, dust: 96, slotWidth: 16,
            slitLength: 30.5, relief: 0.5, glue: 16, glueAngle: 15, bleed: 3,
        };
        for (const [key, value] of Object.entries(expected)) {
            const field = f[key as keyof typeof f];
            expect(field, key).toBeDefined();
            expect(field.value, key).toBeCloseTo(value, 5);
            expect(field.value).toBeGreaterThanOrEqual(field.min);
            expect(field.value).toBeLessThanOrEqual(field.max);
        }
        expect(flapGroups(base).map((g) => g.key)).toContain('lidFlap');
        const taller = generateDieline({ ...base, flapSizes: { standard: true, lidTab: 65 } });
        expect(taller.overallSize.height).toBeCloseTo(341, 2);
        expect(generateDieline({ ...base, flapSizes: { standard: true, bleed: 0 } }).bleedPath)
            .not.toBe(generateDieline(base).bleedPath);
    }, 60_000);

    it('materials: family picker, greyed stays greyed, thickness regenerates', () => {
        expect(boxStock(base, 'white-350g')).toBe('on');
        expect(boxStock(base, 'kraft-120g')).toBe('greyed');
        expect(boxStock(base, 'kraft-350g')).toBe('on');
        expect(boxStock(base, 'corrugated-b')).toBe('on');
        expect(boxStock(base, 'corrugated-a')).toBe('greyed');
        expect(boxStock(base, 'corrugated-aaa')).toBe('greyed');
        const paper = generateDieline(base);
        const corrugated = generateDieline({
            ...base, thickness: 3, construction: 'corrugated', measuredEditorStock: 'corrugated-b',
        });
        expect(corrugated.bleed).toBe(5);
        expect(corrugated.overallSize.width).toBeCloseTo(495, 2);
        expect(corrugated.cutPath).not.toBe(paper.cutPath);
        expect(generateDieline({ ...base, thickness: 0.3 }).cutPath).not.toBe(paper.cutPath);
        expect(generateDieline({ ...base, thickness: 2.5, measuredEditorStock: 'corrugated-b' }).cutPath)
            .not.toBe(corrugated.cutPath);
    }, 60_000);

    it('exports carry mm dimensions; 3D folds open to closed, hearts upright', () => {
        const r = generateDieline(base);
        const svg = dielineToSvg(r, { params: base });
        expect(svg).toContain('495.5 mm');
        expect(svg).toContain('321 mm');
        const dxf = dielineToDxf(r);
        expect(dxf).toContain('$INSUNITS');
        for (const layer of ['CUT', 'FOLD', 'BLEED']) expect(dxf).toContain(layer);
        for (const id of ['heart-front', 'heart-back']) {
            const heart = r.panels.find((p) => p.id === id)!;
            expect(heart.foldAngle).toBe(-90);
            expect(heart.stackLayer).toBe(0);
        }
        const roots = buildFoldTree(r.panels);
        for (const progress of [0, 0.5, 1]) {
            const matrices = panelMatrices(roots, progress);
            expect(matrices.size).toBe(r.panels.length);
            for (const m of matrices.values()) expect(m.elements.every(Number.isFinite)).toBe(true);
        }
        expect(r.sizes?.knife).toEqual({ length: 120, width: 120, depth: 120 });
    }, 60_000);
});
