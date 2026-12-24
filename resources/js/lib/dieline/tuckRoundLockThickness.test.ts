import { describe, expect, it } from 'vitest';
import type { BoxParams } from '@/types/design';
import { clampThickness, thicknessRange } from '../three/materials';
import { catalogueMeasurement, drawingForMaterial } from './catalogueMeasurements';
import { generateDieline } from './index';

const seed: BoxParams = {
    style: 'tuck-round-lock', length: 230, width: 10, depth: 310,
    thickness: 0.5, unit: 'mm', construction: 'folding',
};
const fresh = catalogueMeasurement(seed, 'tuck-round-lock')!.params;

/** Pacdora 110080 sweep ranges 2026-12-23: editable, never locked. */
const RANGES: Record<string, [number, number]> = {
    'white-custom': [.2, .8], 'kraft-custom': [.2, .8], 'art-custom': [.2, .5],
    'corrugated-n': [.8, 1], 'corrugated-f': [1, 1.2], 'corrugated-e': [1.1, 2],
    'corrugated-b': [2.5, 3], 'corrugated-custom': [.8, 3],
};

describe('110080 thickness editable within Pacdora range', () => {
    it('every custom/flute stock has an unlocked range', () => {
        for (const [stock, [min, max]] of Object.entries(RANGES)) {
            expect(thicknessRange(fresh, stock), stock).toEqual({ min, max, fixed: false });
            expect(clampThickness(min - 1, thicknessRange(fresh, stock), stock)).toBeGreaterThanOrEqual(min);
            expect(clampThickness(max + 1, thicknessRange(fresh, stock), stock)).toBe(max);
        }
    });

    it('editing thickness inside the range regenerates the dieline', () => {
        for (const [stock, [min, max]] of Object.entries(RANGES)) {
            const at = (t: number) => generateDieline(drawingForMaterial({ ...fresh, thickness: t }, stock));
            const lo = at(min);
            const hi = at(max);
            expect(`${lo.cutPath}|${lo.creasePaths.join('|')}`, stock)
                .not.toBe(`${hi.cutPath}|${hi.creasePaths.join('|')}`);
        }
    });
});
