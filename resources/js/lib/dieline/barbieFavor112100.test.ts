import { describe, expect, it, vi } from 'vitest';

// Dieline offset/union work is slow on the shared VM.
vi.setConfig({ testTimeout: 60000 });
import type { BoxParams } from '@/types/design';
import { bounds } from './geometry';
import { generateDieline } from './index';
import { catalogueMeasurement, drawingForMaterial, isManufactureTemplate } from './catalogueMeasurements';
import { flapGroups, resolveFlaps } from './flaps';
import { boxMaxThickness, boxStock } from '../three/boxStock';
import { foldShape, foldedBounds } from '../three/foldShape';
import { thicknessRange } from '../three/materials';
import { pickerMaterialGroups } from '../../components/editor/pickerMaterialGroups';
import { BARBIE_FAVOR_112100_REFERENCE, generateBarbieFavor112100 } from './styles/barbie-favor-112100';

/**
 * Pacdora 112100 Barbie favor box, 150 x 93 x 350 mm, white 350g t=0.5.
 * Expected values are read from the reference DXF fixture
 * (fixtures/dielines/barbie-favor-112100-150x93x350-white-0.5mm-reference.dxf:
 * cuts x 30..531.5, y 63..631.5; bleeds x 27..518.5, y 60..634.5) and the
 * Details values G 16, K1 22, RW 56, W2 46, slot 3, bleed 3.
 * Corrugated evidence 2026-12-24 (signed-in DXFs, same size/Manufacture):
 * N-flute t=1 and F-flute t=1.2 are entity-identical, cuts x 30..531,
 * y 65..633.5 (501 x 568.5), bleeds x 25..520, y 60..638.5 (bleed 5,
 * glue unprinted). Live picker: corrugated enabled ONLY N/F/Custom;
 * E/B/C/BE/A and all multiwall greyed. Paper grades other than white
 * 350g and custom sizes remain UNVERIFIED.
 */
const seed: BoxParams = {
    style: 'barbie-favor-112100',
    length: 150, width: 93, depth: 350, thickness: 0.5,
    unit: 'mm', construction: 'folding',
    flapSizes: { standard: true }, measuredPaperPreset: true,
};

describe('112100 Barbie favor (DXF defaults)', () => {
    it('matches the DXF cut and bleed bounds', () => {
        const r = generateBarbieFavor112100(seed);
        expect(r.overallSize).toEqual(BARBIE_FAVOR_112100_REFERENCE.cutBounds);
        expect(r.overallSize).toEqual({ width: 501.5, height: 568.5 });
        // Bleed path bounds: 491.5 x 574.5, starting 3 mm left of the sheet
        // (glue unprinted) and 3 mm above the tall flap.
        const nums = [...r.bleedPath.matchAll(/-?\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
        const xs = nums.filter((_, i) => i % 2 === 0);
        const ys = nums.filter((_, i) => i % 2 === 1);
        expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(491.5, 1);
        expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(574.5, 1);
        expect(Math.min(...xs)).toBeCloseTo(-3, 1);
        expect(r.bleed).toBe(3);
        expect(r.dxfBleed).toBe(true);
    });

    it('has the DXF net: walls, window, handles, slotted tops, bottom, glue', () => {
        const r = generateBarbieFavor112100(seed);
        const panel = (id: string) => r.panels.find((p) => p.id === id)!;
        // Sheet is shifted so the tall flap top is y=0; walls sit at y 150..500.
        const wall = (id: string) => bounds([panel(id).polygon]);
        expect(wall('side-1')).toMatchObject({ minX: 0, width: 92.5, minY: 150, height: 350 });
        expect(wall('front')).toMatchObject({ minX: 92.5, width: 150 });
        expect(wall('side-2')).toMatchObject({ minX: 242.5, width: 93 });
        expect(wall('back')).toMatchObject({ minX: 335.5, width: 150 });
        expect(wall('glue')).toMatchObject({ minX: 485.5, width: 16 });
        // Front window 120 x 310.
        const win = bounds(panel('front').holes!);
        expect(win).toMatchObject({ minX: 107.5, minY: 170, width: 120, height: 310 });
        // Handle ring outer r56: 112 wide, top 103.2 above the wall crease.
        const handle = bounds([panel('handle-front').polygon]);
        expect(handle.width).toBeCloseTo(112, 1);
        expect(handle.minY).toBeCloseTo(150 - 103.2, 1);
        // Tall slotted flap: 150 deep, slot 3 wide.
        const tall = bounds([panel('top-side-1').polygon]);
        expect(tall).toMatchObject({ minY: 0, height: 149.5 });
        const slot = bounds(panel('top-side-1').holes!);
        expect(slot.width).toBeCloseTo(3, 1);
        expect(slot.height).toBeCloseTo(112.5, 1);
        // Bottom flaps reach 68.5 below the wall crease.
        expect(bounds([panel('bottom-front').polygon]).maxY).toBeCloseTo(500 + 68.5, 1);
        expect(r.cutPath.length).toBeGreaterThan(0);
        expect(r.creasePaths.length).toBeGreaterThan(10);
    });

    it('carries the Details flap sizes G/K1/RW/W2/slot/bleed', () => {
        const f = resolveFlaps(seed);
        expect(f.glue).toBe(16);
        expect(f.notchDepth).toBe(22);
        expect(f.handleRadius).toBe(56);
        expect(f.lidFlap).toBe(46);
        expect(f.slotWidth).toBe(3);
        expect(f.bleed).toBe(3);
        const labels = flapGroups(seed).map((g) => g.label);
        expect(labels).toContain('G Glue flap');
        expect(labels).toContain('W2 Handle flap');
        expect(labels).toContain('K1 Bottom notch');
    });

    it('is registered and catalogue-seeded at the Pacdora defaults', () => {
        expect(generateDieline(seed).overallSize).toEqual({ width: 501.5, height: 568.5 });
        const preset = catalogueMeasurement({ ...seed, flapSizes: undefined, measuredPaperPreset: undefined }, 'barbie-favor-box');
        expect(preset?.material).toBe('white-350g');
        expect(preset?.params).toMatchObject({ length: 150, width: 93, depth: 350, thickness: 0.5 });
        expect(isManufactureTemplate(seed)).toBe(true);
    });

    it('carries 3D assembly: hinge tree, handles upright last', () => {
        const r = generateBarbieFavor112100(seed);
        const ids = new Set(r.panels.map((p) => p.id));
        for (const p of r.panels) {
            if (p.id === 'front') {
                expect(p.foldAngle).toBe(0);
                continue;
            }
            expect(ids.has(p.parentId!), p.id).toBe(true);
            expect(p.hinge, p.id).toBeDefined();
            expect(p.foldStage![0]).toBeLessThan(p.foldStage![1]);
            expect(p.foldStage![1]).toBeLessThanOrEqual(1);
        }
        // Handle base shuts flat, ring folds back up; tall flaps shut over.
        expect(r.panels.find((p) => p.id === 'handle-base-front')!.foldAngle).toBe(90);
        const handle = r.panels.find((p) => p.id === 'handle-front')!;
        expect(handle.foldAngle).toBe(-90);
        expect(handle.foldStage![1]).toBe(1);
        expect(r.panels.find((p) => p.id === 'top-side-1')!.foldAngle).toBe(90);
    });

    it('thickness stays editable and regenerates the dieline', () => {
        const thin = generateBarbieFavor112100({ ...seed, thickness: 0.3 });
        const thick = generateBarbieFavor112100({ ...seed, thickness: 0.8 });
        // First-wall trim follows the paper caliper, so the sheet width moves.
        expect(thin.overallSize.width).toBeCloseTo(501.7, 1);
        expect(thick.overallSize.width).toBeCloseTo(501.2, 1);
        expect(thick.cutPath).not.toBe(thin.cutPath);
    });
});

describe('112100 Barbie favor corrugated (N/F DXFs 2026-12-24)', () => {
    const flute = (stock: string, thickness: number) =>
        generateDieline(drawingForMaterial({ ...seed, thickness, construction: 'corrugated' }, stock));

    it('overall is exactly 501 x 568.5 at N t=1 and F t=1.2, bleed 5', () => {
        for (const [stock, t] of [['corrugated-n', 1], ['corrugated-f', 1.2]] as const) {
            const r = flute(stock, t);
            expect(r.overallSize, stock).toEqual({ width: 501, height: 568.5 });
            expect(r.bleed, stock).toBe(5);
            // Bleed bounds 495 x 578.5 starting 5 mm left of the sheet
            // (DXF bleeds x 25..520, y 60..638.5; glue unprinted).
            const nums = [...r.bleedPath.matchAll(/-?\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
            const xs = nums.filter((_, i) => i % 2 === 0);
            const ys = nums.filter((_, i) => i % 2 === 1);
            expect(Math.min(...xs), stock).toBeCloseTo(-5, 1);
            expect(Math.max(...xs) - Math.min(...xs), stock).toBeCloseTo(495, 1);
            expect(Math.max(...ys) - Math.min(...ys), stock).toBeCloseTo(578.5, 1);
        }
        // The two DXFs are entity-identical: same net at both calipers.
        expect(flute('corrugated-f', 1.2).cutPath).toBe(flute('corrugated-n', 1).cutPath);
        // Paper stays 501.5 x 568.5 with bleed 3.
        const paper = generateBarbieFavor112100(seed);
        expect(paper.overallSize).toEqual({ width: 501.5, height: 568.5 });
        expect(paper.bleed).toBe(3);
    });

    it('matches the corrugated DXF net: walls, slot, handle, bottom', () => {
        const r = flute('corrugated-n', 1);
        const panel = (id: string) => r.panels.find((p) => p.id === id)!;
        // Sheet shifted so the tall flap top is y=0; walls y 150..500.
        expect(bounds([panel('side-1').polygon])).toMatchObject({ minX: 0, width: 92, minY: 150, height: 350 });
        expect(bounds([panel('front').polygon])).toMatchObject({ minX: 92, width: 150 });
        expect(bounds([panel('side-2').polygon])).toMatchObject({ minX: 242, width: 93 });
        expect(bounds([panel('back').polygon])).toMatchObject({ minX: 335, width: 150 });
        expect(bounds([panel('glue').polygon])).toMatchObject({ minX: 485, width: 16 });
        // Window unchanged: 120 x 310, inset 15/20.
        expect(bounds(panel('front').holes!)).toMatchObject({ minX: 107, minY: 170, width: 120, height: 310 });
        // Handle base edge 46 deep (fillet points 1 past it), ring r56
        // top 103 above the wall crease.
        expect(bounds([panel('handle-base-front').polygon]).minY).toBeCloseTo(150 - 47, 1);
        const handle = bounds([panel('handle-front').polygon]);
        expect(handle.width).toBeCloseTo(112, 1);
        expect(handle.minY).toBeCloseTo(150 - 103, 1);
        // Slot 5 wide, extreme ends 18.5..131 above the crease (112.5 tall),
        // side-1 slot centred at x=46 (flap centre is 45.5).
        const slot = bounds(panel('top-side-1').holes!);
        expect(slot.width).toBeCloseTo(5, 1);
        expect(slot.height).toBeCloseTo(112.5, 1);
        expect(slot.minX + slot.width / 2).toBeCloseTo(46, 1);
        expect(bounds(panel('top-side-2').holes!).width).toBeCloseTo(5, 1);
        // Tall flap roots inset by relief 1; bottom still 68.5 deep,
        // back neck 56 wide.
        expect(bounds([panel('top-side-2').polygon])).toMatchObject({ minX: 243, maxX: 334 });
        expect(bounds([panel('bottom-front').polygon]).maxY).toBeCloseTo(500 + 68.5, 1);
        const backBottom = panel('bottom-back').polygon;
        expect(Math.max(...backBottom.map((p) => p.x)) - Math.min(...backBottom.map((p) => p.x))).toBeCloseTo(149.2, 1);
        const neckXs = backBottom.filter((p) => Math.abs(p.y - (500 + 46.5)) < 0.01).map((p) => p.x);
        expect(Math.max(...neckXs) - Math.min(...neckXs)).toBeCloseTo(56, 1);
    });

    it('greyed exact: only N, F and Custom corrugated enabled', () => {
        for (const on of ['corrugated-n', 'corrugated-f', 'corrugated-custom']) {
            expect(boxStock(seed, on), on).toBe('on');
        }
        for (const greyed of ['corrugated-e', 'corrugated-b', 'corrugated-c', 'corrugated-be',
            'corrugated-a', 'corrugated-bb', 'corrugated-bc', 'corrugated-ab', 'corrugated-ac',
            'corrugated-aa', 'corrugated-bcb', 'corrugated-bac', 'corrugated-baa',
            'corrugated-aca', 'corrugated-aaa']) {
            expect(boxStock(seed, greyed), greyed).toBe('greyed');
        }
        // Picker shows the greyed flutes disabled, N/F/Custom selectable.
        const items = pickerMaterialGroups(seed).flatMap((g) => g.items);
        const byValue = new Map(items.map((i) => [i.value, i]));
        for (const on of ['corrugated-n', 'corrugated-f', 'corrugated-custom']) {
            expect(byValue.get(on)?.disabled, on).toBeFalsy();
        }
        for (const greyed of ['corrugated-e', 'corrugated-b', 'corrugated-c', 'corrugated-be', 'corrugated-a']) {
            expect(byValue.get(greyed)?.disabled, greyed).toBe(true);
        }
    });

    it('thickness editable in range at N and F, regenerates sizes/3D', () => {
        expect(boxMaxThickness(seed)).toBe(1.2);
        expect(thicknessRange(seed, 'corrugated-n')).toMatchObject({ min: 0.8, max: 1, fixed: false });
        expect(thicknessRange(seed, 'corrugated-f')).toMatchObject({ min: 1, max: 1.2, fixed: false });
        expect(thicknessRange(seed, 'corrugated-custom')?.fixed).toBe(false);
        // Edited caliper inside the flute range: 2D net is the DXF net
        // (N/F identical), inner/outer sizes still move with thickness.
        const edited = flute('corrugated-f', 1.1);
        expect(edited.overallSize).toEqual({ width: 501, height: 568.5 });
        expect(edited.sizes.inner.width).toBeCloseTo(93 - 2.2, 5);
        expect(edited.sizes.outer.width).toBeCloseTo(93 + 1.1, 5);
    });

    it('3D closed form at corrugated thickness: handles meet, window front', () => {
        const r = flute('corrugated-f', 1.2);
        const b = foldedBounds(r.panels, 1);
        const extents = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z].sort((a, c) => a - c);
        // Closed tube 93 x 150, height 350 plus the upright handle ring.
        expect(extents[0]).toBeCloseTo(93, 0);
        expect(extents[1]).toBeCloseTo(150, 0);
        expect(extents[2]).toBeGreaterThan(350 + 40);
        expect(extents[2]).toBeLessThan(350 + 65);
        const shape = foldShape(r.panels, 1);
        const centroid = (id: string) => {
            const p = r.panels.find((q) => q.id === id)!;
            const pts = p.polygon.map((q) => shape.place(id, q).point);
            return {
                x: pts.reduce((s, q) => s + q.x, 0) / pts.length,
                y: pts.reduce((s, q) => s + q.y, 0) / pts.length,
                z: pts.reduce((s, q) => s + q.z, 0) / pts.length,
            };
        };
        const hf = centroid('handle-front');
        const hb = centroid('handle-back');
        // The two handle rings meet back to back at the top centre.
        expect(Math.hypot(hf.x - hb.x, hf.y - hb.y, hf.z - hb.z)).toBeLessThan(6);
        // Window stays in the front wall plane.
        const front = r.panels.find((p) => p.id === 'front')!;
        const wallPts = front.polygon.map((q) => shape.place('front', q).point);
        const winPts = front.holes![0].map((q) => shape.place('front', q).point);
        for (const axis of ['x', 'y', 'z'] as const) {
            const wallSpread = Math.max(...wallPts.map((q) => q[axis])) - Math.min(...wallPts.map((q) => q[axis]));
            if (wallSpread < 1) {
                const winSpread = Math.max(...winPts.map((q) => q[axis])) - Math.min(...winPts.map((q) => q[axis]));
                expect(winSpread).toBeLessThan(1);
            }
        }
    });
});
