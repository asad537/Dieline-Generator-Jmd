import { flapFields, flapGroups, flapLabel, generateDieline } from '@/lib/dieline';
import type { BoxParams, FlapKey } from '@/types/design';
import { describe, expect, it } from 'vitest';
import { flapMarks } from './flapAnnotations';

/** Pacdora 110080 Details tab: clear flap fields, blue numbers at each flap. */
const seed: BoxParams = {
    style: 'tuck-round-lock', length: 230, width: 10, depth: 310,
    thickness: 0.5, unit: 'mm', construction: 'folding', measuredPaperPreset: true,
};
const KEYS: FlapKey[] = [
    'roundLockGlue', 'roundLockSide', 'roundLockLidWall', 'roundLockArch', 'roundLockRise',
    'roundLockSlotWidth', 'roundLockSlotHeight', 'roundLockRadius', 'roundLockNeck',
    'roundLockBottom', 'bleed',
];

describe('110080 flap details + blue flap labels', () => {
    it('fields have clear names, DXF defaults and mm units', () => {
        const fields = flapFields(seed);
        const defaults: Partial<Record<FlapKey, number>> = {
            roundLockGlue: 8.5, roundLockSide: 9.5, roundLockLidWall: 10.5,
            roundLockArch: 52, roundLockRise: 77.5, roundLockSlotWidth: 12,
            roundLockSlotHeight: 45.5, roundLockRadius: 21.5, roundLockNeck: 10,
            roundLockBottom: 19.3, bleed: 3,
        };
        for (const key of KEYS) {
            expect(flapLabel(seed, key), key).not.toBe('');
            expect(fields[key].unit, key).toBe('mm');
            expect(fields[key].value, key).toBeCloseTo(defaults[key]!, 1);
            expect(fields[key].min, key).toBeLessThanOrEqual(fields[key].value);
            expect(fields[key].max, key).toBeGreaterThanOrEqual(fields[key].value);
        }
        expect(flapGroups(seed).flatMap((g) => [g.size, ...g.more.map((f) => f.key)])).toEqual(KEYS);
    });

    it('every flap has a blue label at its flap, both sides, focus filters', () => {
        const result = generateDieline(seed);
        for (const side of ['outside', 'inside'] as const) {
            const marks = flapMarks(result, seed, side, null);
            expect([...marks.map((m) => m.key)].sort()).toEqual([...KEYS].sort());
            for (const m of marks) {
                expect(m.reference, m.key).toBe(true); // blue #008cff, no chip
                expect(m.text, m.key).toContain('mm');
                expect(m.line ?? m.to, m.key).toBeTruthy();
                expect(Number.isFinite(m.at.x) && Number.isFinite(m.at.y), m.key).toBe(true);
            }
        }
        const out = flapMarks(result, seed, 'outside', null);
        const inside = flapMarks(result, seed, 'inside', null);
        out.forEach((m, i) => expect(inside[i].at.x).toBeCloseTo(result.overallSize.width - m.at.x, 6));
        expect(flapMarks(result, seed, 'outside', 'roundLockGlue').map((m) => m.key))
            .toEqual(['roundLockGlue', 'roundLockSide']);
        expect(flapMarks(result, seed, 'outside', 'roundLockLidWall').map((m) => m.key))
            .toEqual(['roundLockRise', 'roundLockArch', 'roundLockLidWall']);
    });

    it('labels update when flap fields change', () => {
        const changed: BoxParams = {
            ...seed,
            flapSizes: { roundLockGlue: 14, roundLockSide: 16, roundLockLidWall: 18, roundLockArch: 70, roundLockBottom: 28, bleed: 5 },
        };
        const marks = flapMarks(generateDieline(changed), changed, 'outside', null);
        const text = (key: FlapKey) => marks.find((m) => m.key === key)!.text;
        expect(text('roundLockGlue')).toBe('14 mm');
        expect(text('roundLockSide')).toBe('16 mm');
        expect(text('roundLockLidWall')).toBe('18 mm');
        expect(text('roundLockArch')).toBe('70 mm');
        expect(text('roundLockBottom')).toBe('28 mm');
        expect(text('bleed')).toBe('5 mm');
        // The measured line spans the new size too.
        const glue = marks.find((m) => m.key === 'roundLockGlue')!;
        expect(Math.abs(glue.line!.b.x - glue.line!.a.x)).toBeCloseTo(14, 6);
        const bottom = marks.find((m) => m.key === 'roundLockBottom')!;
        expect(Math.abs(bottom.line!.b.y - bottom.line!.a.y)).toBeCloseTo(28, 6);
    });
});
