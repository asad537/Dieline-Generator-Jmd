import { describe, expect, it } from 'vitest';
import type { BoxParams } from '@/types/design';
import { catalogueCaliper, catalogueMeasurement, drawingForMaterial } from './catalogueMeasurements';
import { extractPart, generateDieline } from './index';

/**
 * Pacdora 157080 authoritative design-area sweep, 2026-12-23: every enabled
 * grade selected one by one at Manufacture 150 x 60 x 60. Overall sheet,
 * Box piece and Sleeve piece must match per grade (E/B width was previously
 * extrapolated to 393/420; Pacdora shows 387/384).
 */
const seed: BoxParams = {
    style: 'flip-top-renovate', length: 150, width: 60, depth: 60,
    thickness: 0.5, unit: 'mm', construction: 'folding',
};
const fresh = catalogueMeasurement(seed, 'packaging-renovate-box')!.params;

// [stock, caliper, sheet width, sheet height]
const SWEEP: [string, number, number, number][] = [
    ['white-210g', 0.27, 385.46, 398.66],
    ['white-250g', 0.35, 385.3, 398.9],
    ['white-300g', 0.42, 385.16, 399.11],
    ['white-350g', 0.5, 385, 399.35],
    ['white-custom', 0.5, 385, 399.35],
    ['white-400g', 0.55, 384.9, 399.5],
    ['kraft-190g', 0.26, 385.48, 398.63],
    ['kraft-250g', 0.33, 385.34, 398.84],
    ['kraft-350g', 0.46, 385.08, 399.23],
    ['kraft-custom', 0.5, 385, 399.35],
    ['art-200g', 0.2, 385.6, 398.45],
    ['art-350g', 0.32, 385.36, 398.81],
    ['art-custom', 0.2, 385.6, 398.45],
    ['corrugated-n', 1, 384, 400.85],
    ['corrugated-f', 1.2, 387.6, 401.45],
    ['corrugated-e', 1.5, 387, 402.35],
    ['corrugated-b', 3, 384, 406.85],
    ['corrugated-custom', 1.5, 387, 402.35],
];

describe('157080 design-area sweep calibration', () => {
    it('every enabled grade: exact caliper, sheet, Box and Sleeve piece sizes', () => {
        for (const [stock, t, width, height] of SWEEP) {
            expect(catalogueCaliper(fresh, stock), stock).toBeCloseTo(t, 6);
            const params = drawingForMaterial({ ...fresh, thickness: t }, stock);
            const r = generateDieline(params);
            expect(r.overallSize.width, `${stock} sheet width`).toBeCloseTo(width, 6);
            expect(r.overallSize.height, `${stock} sheet height`).toBeCloseTo(height, 2); // sweep display precision
            // Piece labels recalc from the same geometry: Box = sheet minus
            // sleeve band (90) and gap (6); Sleeve = 90 x (259.5 + 4t).
            const box = extractPart(r, 'tray').overallSize;
            expect(box.width, `${stock} box width`).toBeCloseTo(width - 96, 6);
            expect(box.height, `${stock} box height`).toBeCloseTo(height, 2);
            const sleeve = extractPart(r, 'sleeve').overallSize;
            expect(sleeve.width, `${stock} sleeve width`).toBeCloseTo(90, 6);
            expect(sleeve.height, `${stock} sleeve height`).toBeCloseTo(259.5 + 4 * t, 6);
        }
    });

    it('B-flute piece labels are Box 288x406.85, Sleeve 90x271.5 (not 324 wide)', () => {
        const r = generateDieline(drawingForMaterial({ ...fresh, thickness: 3 }, 'corrugated-b'));
        expect(extractPart(r, 'tray').overallSize.width).toBeCloseTo(288, 6);
        expect(extractPart(r, 'tray').overallSize.height).toBeCloseTo(406.85, 2);
        expect(extractPart(r, 'sleeve').overallSize).toEqual({ width: 90, height: 271.5 });
    });
});
