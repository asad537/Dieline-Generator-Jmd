import { describe, expect, it, vi } from 'vitest';

// Dieline offset/union work is slow on the shared VM.
vi.setConfig({ testTimeout: 60000 });
import type { BoxParams } from '@/types/design';
import { bounds } from './geometry';
import { generateDieline } from './index';
import { catalogueMeasurement, isManufactureTemplate } from './catalogueMeasurements';
import { flapGroups, resolveFlaps } from './flaps';
import { BARBIE_FAVOR_112100_REFERENCE, generateBarbieFavor112100 } from './styles/barbie-favor-112100';

/**
 * Pacdora 112100 Barbie favor box, 150 x 93 x 350 mm, white 350g t=0.5.
 * Expected values are read from the reference DXF fixture
 * (fixtures/dielines/barbie-favor-112100-150x93x350-white-0.5mm-reference.dxf:
 * cuts x 30..531.5, y 63..631.5; bleeds x 27..518.5, y 60..634.5) and the
 * Details values G 16, K1 22, RW 56, W2 46, slot 3, bleed 3.
 * Material picker/greyed grades, other calipers and custom sizes are
 * UNVERIFIED for 112100 (only the default DXF was supplied).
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
        const corrugated = generateBarbieFavor112100({
            ...seed, thickness: 1.5, construction: 'corrugated', measuredEditorStock: 'corrugated-e',
        });
        // First-wall trim follows the caliper, so the sheet width moves.
        expect(thin.overallSize.width).toBeCloseTo(501.7, 1);
        expect(thick.overallSize.width).toBeCloseTo(501.2, 1);
        expect(corrugated.bleed).toBe(5);
        expect(corrugated.cutPath).not.toBe(thin.cutPath);
    });
});
