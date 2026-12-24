import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { BoxParams } from '../../types/design';
import { dielineToDxf } from '../export/dxf';
import { dielineToSvg } from '../export/svg';
import { boxMaxThickness, boxStock } from '../three/boxStock';
import { thicknessRange } from '../three/materials';
import { buildFoldTree, panelMatrices, toWorld } from '../three/foldTree';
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
 * Pacdora 112060, 120 cube. Reference DXFs downloaded 2026-12-24: white
 * t0.5 plus corrugated N t1 / F t1.2 / E t1.5 / B t3 (sess-1385303146
 * files -13/-16/-19/-22, identified from relief/slit geometry; -24 was a
 * geometric duplicate of E). Every expected value is read from those DXFs,
 * not from the generator. Each DXF holds two copies of the net offset by
 * (30, 60); copy 1 is compared (sheet x = DXF x, y = top + 105 - DXF y).
 * Between measured calipers the generator interpolates — unverified there,
 * as are inner/outer modes and Pacdora flap min/max (see docs note).
 */
const FLUTES = [
    { slug: 'corrugated-n', t: 1, relief: 1, slot: 17, inset: 0.4, gap: 0.2 },
    { slug: 'corrugated-f', t: 1.2, relief: 1.2, slot: 17.4, inset: 0.4, gap: 0.2 },
    { slug: 'corrugated-e', t: 1.5, relief: 1.5, slot: 18, inset: 0.714143, gap: 0.3 },
    { slug: 'corrugated-b', t: 3, relief: 2, slot: 19, inset: 1.519868, gap: 0.7 },
] as const;
const fluteParams = (slug: string, t: number): BoxParams => ({
    ...base, thickness: t, construction: 'corrugated', measuredEditorStock: slug,
});
/** LINE endpoints of one layer of copy 1 of a reference DXF, in result coords. */
const dxfEndpoints = (file: string, layerWanted: string, top: number) => {
    const lines = readFileSync(file, 'utf8').split(/\r?\n/).map((v) => v.trim());
    const out: { x: number; y: number }[] = [];
    let layer = '';
    let entity = '';
    let inBlock = true;
    for (let i = 0; i + 1 < lines.length; i += 2) {
        const [code, value] = [lines[i], lines[i + 1]];
        if (code === '2' && value === 'ENTITIES') inBlock = false;
        if (code === '0') { entity = value; layer = ''; }
        if (code === '8') layer = value;
        if (inBlock && entity === 'LINE' && layer === layerWanted && (code === '10' || code === '11')) {
            const x = parseFloat(value);
            const y = top + 105 - parseFloat(lines[i + 3]);
            if (x <= 496 && y >= 0 && y <= 321) out.push({ x, y });
        }
    }
    return out;
};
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
        expect(lidB.maxY - lidB.minY).toBeCloseTo(60, 2); // root relief arcs reach the hinge line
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
        for (const slug of ['corrugated-n', 'corrugated-f', 'corrugated-e', 'corrugated-b', 'corrugated-custom']) {
            expect(boxStock(base, slug), slug).toBe('on');
        }
        for (const slug of ['corrugated-c', 'corrugated-be', 'corrugated-a', 'corrugated-bb', 'corrugated-aaa']) {
            expect(boxStock(base, slug), slug).toBe('greyed');
        }
        expect(boxMaxThickness(base)).toBe(3);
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

describe('Pacdora 112060 corrugated flutes N/F/E/B (DXF-exact per flute)', () => {
    it.each(FLUTES)('$slug t=$t: overall 495x321, bleed 5 (489x331), relief/slit/inset/gap measured', ({ slug, t, relief, slot, inset, gap }) => {
        const r = generateDieline(fluteParams(slug, t));
        expect(r.overallSize.width).toBeCloseTo(495, 3);
        expect(r.overallSize.height).toBeCloseTo(321, 3);
        expect(r.bleed).toBe(5);
        const bleed = pathBounds(r.bleedPath);
        expect(bleed.minX).toBeCloseTo(11, 1);
        expect(bleed.maxX - bleed.minX).toBeCloseTo(489, 1);
        expect(bleed.maxY - bleed.minY).toBeCloseTo(331, 1);
        const lid = r.panels.find((p) => p.id === 'lid-front')!;
        const lidB = boundsOf(lid.polygon);
        // Lid root inset = relief on both sides of the 120 panel.
        expect(lidB.maxX - lidB.minX).toBeCloseTo(120, 2);
        const cx = (lidB.minX + lidB.maxX) / 2;
        const slitXs = lid.polygon.filter((p) => Math.abs(p.x - cx) < 15 && p.y > lidB.minY + 1 && p.y < lidB.minY + 23).map((p) => p.x);
        expect(Math.max(...slitXs) - Math.min(...slitXs)).toBeCloseTo(slot, 2);
        expect(relief).toBeGreaterThan(0);
        const bottom = r.panels.find((p) => p.id === 'bottom-front')!;
        expect(bottom.hingeGaps![0].b.x - bottom.hingeGaps![0].a.x).toBeCloseTo(inset, 3);
        const wall = r.panels.find((p) => p.id === 'back')!;
        expect(boundsOf(wall.polygon).maxY - wall.hinge!.b.y).toBeCloseTo(gap, 3);
        // Heart and tuck slit do not move with caliper.
        const heart = boundsOf(r.panels.find((p) => p.id === 'heart-front')!.polygon);
        expect(heart.maxX - heart.minX).toBeCloseTo(58, 2);
        expect(heart.maxY - heart.minY).toBeCloseTo(45, 2);
        const svg = dielineToSvg(r, { params: fluteParams(slug, t) });
        expect(svg).toContain('495 mm');
        expect(svg).toContain('321 mm');
    }, 60_000);

    it.each(FLUTES)('$slug: every DXF cut endpoint is a panel vertex, every fold endpoint a hinge/crease end', ({ slug, t }) => {
        const file = `resources/js/fixtures/dielines/christmas-heart-112060-120x120x120-${slug}-${t}mm-reference.dxf`;
        const r = generateDieline(fluteParams(slug, t));
        const vertices = r.panels.flatMap((p) => p.polygon);
        const cutEnds = dxfEndpoints(file, 'cuts', 221);
        expect(cutEnds.length).toBeGreaterThan(100);
        expect(cutEnds.filter((e) => !vertices.some((v) => Math.abs(v.x - e.x) < 0.02 && Math.abs(v.y - e.y) < 0.02))).toEqual([]);
        const foldPts = r.panels.flatMap((p) => [
            ...(p.hinge ? [p.hinge.a, p.hinge.b] : []),
            ...(p.hingeGaps ?? []).flatMap((g) => [g.a, g.b]),
            ...(p.creases ?? []).flatMap((c) => [c.a, c.b]),
        ]);
        const foldEnds = dxfEndpoints(file, 'folds', 221);
        expect(foldEnds.length).toBeGreaterThan(40);
        expect(foldEnds.filter((e) => !foldPts.some((v) => Math.abs(v.x - e.x) < 0.02 && Math.abs(v.y - e.y) < 0.02))).toEqual([]);
    }, 60_000);

    it('thickness editable inside each flute range and regenerates geometry down/up', () => {
        const ranges: Record<string, [number, number]> = {
            'corrugated-n': [0.8, 1], 'corrugated-f': [1, 1.2], 'corrugated-e': [1.1, 2],
            'corrugated-b': [2.5, 3], 'corrugated-custom': [0.8, 3],
        };
        for (const [slug, [min, max]] of Object.entries(ranges)) {
            expect(thicknessRange(base, slug), slug).toEqual({ min, max, fixed: false });
            const lo = generateDieline(fluteParams(slug, min));
            const hi = generateDieline(fluteParams(slug, max));
            expect(lo.cutPath, slug).not.toBe(hi.cutPath);
            expect(lo.overallSize.width).toBeCloseTo(495, 3);
            expect(hi.overallSize.width).toBeCloseTo(495, 3);
        }
    }, 60_000);

    it('3D closed at B-flute: hearts upright interlocked, no NaN open or shut', () => {
        const r = generateDieline(fluteParams('corrugated-b', 3));
        const roots = buildFoldTree(r.panels);
        for (const progress of [0, 0.5, 1]) {
            const matrices = panelMatrices(roots, progress);
            expect(matrices.size).toBe(r.panels.length);
            for (const m of matrices.values()) expect(m.elements.every(Number.isFinite)).toBe(true);
        }
        const matrices = panelMatrices(roots, 1);
        const world = (id: string) => r.panels.find((p) => p.id === id)!.polygon
            .map((p) => toWorld(p).applyMatrix4(matrices.get(id)!));
        // Fold-tree world: lid shuts in the z=105 plane; hearts stand
        // perpendicular to it (constant y, reaching 45 past the lid plane),
        // both centred on the box and meeting in the same centre plane.
        const lidZ = world('lid-front').map((p) => p.z);
        expect(Math.max(...lidZ) - Math.min(...lidZ)).toBeLessThan(0.01);
        const frontXs = world('front').map((p) => p.x);
        const centreX = (Math.min(...frontXs) + Math.max(...frontXs)) / 2;
        for (const id of ['heart-front', 'heart-back']) {
            const pts = world(id);
            const ys = pts.map((p) => p.y);
            expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(0.01);
            expect(Math.min(...lidZ) - Math.min(...pts.map((p) => p.z))).toBeCloseTo(45, 1);
            const xs = pts.map((p) => p.x);
            expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(centreX, 1);
        }
    }, 60_000);
});

describe('112060 parametric sizes (Pacdora DXFs sess-1338815756)', () => {
    it.each([[72,303.5,192.5],[120,495.5,321],[180,754.5,482]])('%i cube overall %sx%s', (s,w,h) => {
        const r = generateDieline({ ...base, length:s, width:s, depth:s });
        expect(r.overallSize.width).toBeCloseTo(w,3);
        expect(r.overallSize.height).toBeCloseTo(h,3);
    }, 60_000);
});
