import { convertFlaps, flapGroups, generateDieline } from '@/lib/dieline';
import type { BoxParams, BoxStyle } from '@/types/design';
import { describe, expect, it } from 'vitest';
import { flapMarks, type FlapMark } from './flapAnnotations';

const box = (style: BoxStyle, length: number, width: number, depth: number, thickness: number, options?: BoxParams['options']): BoxParams => ({
    ...{ style, length, width, depth, thickness, unit: 'mm', construction: 'folding', options },
});
const BOXES: [string, BoxParams][] = [
    ['full overlap', box('full-overlap', 434, 214, 282, 3)],
    ['half slotted', box('half-slotted', 434, 214, 274, 3)],
    ['shipping box', box('rsc', 300, 200, 150, 3)],
    ['five panel folder', box('five-panel-folder', 400, 120, 80, 3)],
    ['four corner tray', box('four-corner-tray', 180, 120, 50, 1.5)],
    ['seal end', box('seal-end', 120, 80, 150, 0.4)],
    ['popcorn', box('popcorn', 64, 64, 106, 0.5)],
    ['flip top gift', box('flip-top-gift', 304, 304, 101, 1.5)],
    ['square mailer', box('square-mailer', 150, 150, 50, 1.5)],
    ['cake box with window', box('cake-gable', 220, 110, 120, 0.5)],
    ['flip top with insert', box('flip-top-insert', 313, 202, 62, 1.5)],
    ['double door open luxury', { ...box('rigid-double-door-open', 120, 100, 40, 1.5), construction: 'rigid' }],
    ['hexagon with lid', box('hex-lid-base', 61.6, 61.6, 45.6, 0.5)],
    ['board game', box('roll-lid-base', 361, 261, 52, 1.5)],
    ['gift sleeve', box('gift-sleeve', 200.6, 110.6, 51, 0.5)],
    ['box with lid', box('lock-lid-base', 302, 302, 251, 1.5)],
    ['easy flip top', box('flip-top-easy', 100.6, 150.6, 101.1, 0.5)],
    ['cake bag', box('cake-bag', 160, 100.6, 100.6, 0.5)],
    ['cube', box('cube', 100.6, 100.6, 91.6, 0.5)],
    ['roofing cord', box('cord-gable', 70, 50, 60, 0.5)],
    ['auto bottom', box('auto-bottom', 100, 60, 140, 0.4)],
    ['bakery', box('hinged-lid-tray', 200, 150, 51, 0.5, { window: true })],
    ['hanging window', box('reverse-tuck', 100, 40, 140, 0.4, { hangTab: true, window: true })],
    ['heart lid 110090', box('tuck-lid-110090', 164, 164, 270, 0.5)],
    ['christmas heart 112060', box('christmas-heart-112060', 120, 120, 120, 0.5)],
    ['flower lid 163020', box('flower-lid-base', 100.6, 100.6, 100.6, 0.5)],
    ['barbie favor 112100', box('barbie-favor-112100', 150, 93, 350, 0.5)],
    ['double ears lid 161013', box('double-ears-lid-base', 202.6, 201.6, 40.6, 0.5)],
];
const inches = (p: BoxParams): BoxParams => {
    const to = (v: number) => Math.round((v / 25.4) * 10000) / 10000;
    return { ...p, unit: 'in', length: to(p.length), width: to(p.width), depth: to(p.depth), thickness: to(p.thickness), ...(p.flapSizes ? { flapSizes: convertFlaps(p.flapSizes, 'mm', 'in') } : {}) };
};

/** Pairs of numbers that lie over each other. */
function overlaps(marks: FlapMark[], font: number): string[] {
    const size = (m: FlapMark) => ({ w: m.text.length * 0.58 * font + 0.9 * font, h: font * 1.45 });
    const out: string[] = [];
    marks.forEach((a, i) =>
        marks.slice(i + 1).forEach((b) => {
            const [p, q] = [size(a), size(b)];
            if (Math.abs(a.at.x - b.at.x) < (p.w + q.w) / 2 - 0.5 && Math.abs(a.at.y - b.at.y) < (p.h + q.h) / 2 - 0.5) out.push(`${a.key} × ${b.key}`);
        }),
    );
    return out;
}

describe.each(BOXES)('numbers on the dieline: %s', (_name, mm) => {
    it.each(['mm', 'in'] as const)('shows every size, none over another (%s)', { timeout: 120_000 }, (unit) => {
        const p = unit === 'mm' ? mm : inches(mm);
        const result = generateDieline(p);
        const { width, height } = result.overallSize;
        const font = Math.max(6, Math.max(width, height) * 0.029);
        for (const side of ['outside', 'inside'] as const) {
            for (const focus of [null, ...flapGroups(p).map((g) => g.key)]) {
                const marks = flapMarks(result, p, side, focus);
                const group = flapGroups(p).find((g) => g.key === focus);
                expect(marks.map((m) => m.key)).toEqual(group ? [group.size, ...group.more.map((f) => f.key)] : flapGroups(p).map((g) => g.size));
                for (const m of marks) {
                    for (const q of [m.at, m.to, m.line?.a, m.line?.b]) if (q) expect(Number.isFinite(q.x) && Number.isFinite(q.y), m.key).toBe(true);
                    // On the sheet, or just beside it.
                    expect(m.at.x, m.key).toBeGreaterThan(-font * 7);
                    expect(m.at.x, m.key).toBeLessThan(width + font * 7);
                    expect(m.at.y, m.key).toBeGreaterThan(-font * 3);
                    expect(m.at.y, m.key).toBeLessThan(height + font * 3);
                }
                expect(overlaps(marks, font), `${side} ${focus}`).toEqual([]);
            }
        }
    });

    it('mirrors the inside', () => {
        const result = generateDieline(mm);
        for (const g of flapGroups(mm).filter((v) => !['tuck', 'dust'].includes(v.key))) {
            const [out, inside] = (['outside', 'inside'] as const).map((side) => flapMarks(result, mm, side, g.key)[0]);
            expect(inside.at.x).toBeCloseTo(result.overallSize.width - out.at.x, 1);
        }
    });
});

describe('110090 Flap Details blue labels', () => {
    const p = box('tuck-lid-110090', 164, 164, 270, 0.5);
    const result = generateDieline(p);

    it('lists every flap field in Details, Pacdora order', () => {
        expect(flapGroups(p).map((g) => [g.label, g.size, ...g.more.map((f) => f.key)])).toEqual([
            ['Lid flap', 'lidFlap', 'lidTab'],
            ['Tuck flap', 'tuck'],
            ['Bottom flap', 'dust'],
            ['Centre slit width', 'slotWidth', 'slitLength'],
            ['Flap relief', 'relief'],
            ['Glue flap', 'glue', 'glueAngle'],
            ['Bleed', 'bleed'],
        ]);
    });

    it('shows plain blue numbers on their own flaps, angle with °', () => {
        const all = flapGroups(p).flatMap((g) => flapMarks(result, p, 'outside', g.key));
        expect(Object.fromEntries(all.map((m) => [m.key, m.text]))).toEqual({
            lidFlap: '82', lidTab: '62', tuck: '103', dust: '115', slotWidth: '3',
            slitLength: '40', relief: '0.5', glue: '25', glueAngle: '15°', bleed: '3',
        });
        // reference = plain blue text, no chip (flapMarkObjects), thin blue arrows.
        for (const m of all) expect([m.reference, m.thin], m.key).toEqual([true, true]);
        const at = Object.fromEntries(all.map((m) => [m.key, m.at]));
        expect(at.lidTab.y).toBeLessThan(62); // on the heart, above the lid
        expect(at.lidFlap.y).toBeGreaterThan(62); // on the lid flap below it
        expect(at.tuck.y).toBeLessThan(144); // top tuck row
        expect(at.dust.y).toBeGreaterThan(414); // bottom closure row
        expect(at.glue.x).toBeLessThan(25); // inside the glue flap
        expect(at.bleed.x).toBeGreaterThan(result.overallSize.width); // beside the sheet edge
    });
});
describe('112100 Flap Details blue labels', () => {
    it('shows plain blue G/W2/RW/K1/slot/bleed numbers on their own flaps', { timeout: 120_000 }, () => {
        const p = box('barbie-favor-112100', 150, 93, 350, 0.5);
        const result = generateDieline(p);
        const all = flapGroups(p).flatMap((g) => flapMarks(result, p, 'outside', g.key));
        expect(Object.fromEntries(all.map((m) => [m.key, m.text]))).toEqual({
            glue: '16', glueAngle: '15°', lidFlap: '46', handleRadius: '56',
            notchDepth: '22', slotWidth: '3', bleed: '3',
        });
        for (const m of all) expect([m.reference, m.thin], m.key).toEqual([true, true]);
        const at = Object.fromEntries(all.map((m) => [m.key, m.at]));
        expect(at.handleRadius.y).toBeLessThan(150); // on the handle ring, above the walls
        expect(at.lidFlap.y).toBeLessThan(150); // on the handle base flap
        expect(at.slotWidth.x).toBeLessThan(92.5); // on the tall side flap
        expect(at.notchDepth.y).toBeGreaterThan(500); // bottom closure row
        expect(at.glue.x).toBeGreaterThan(485.5); // inside the glue flap
    });
});
describe('flower lid 163020 flap details labels', () => {
    it('shows petal depth/radius, corner flap, gap and bleed with arrows spanning the set sizes', { timeout: 120_000 }, () => {
        const p = box('flower-lid-base', 100.6, 100.6, 100.6, 0.5);
        const marks = flapMarks(generateDieline(p), p, 'outside', null);
        expect(marks.map((m) => [m.key, m.text])).toEqual([
            ['petalDepth', '100.6 mm'], ['petalRadius', 'R 25.1 mm'], ['cornerFlap', '41.5 mm'],
            ['partGap', '20 mm'], ['bleed', '3 mm'],
        ]);
        const span = (key: string) => {
            const m = marks.find((q) => q.key === key)!;
            return Math.hypot(m.line!.b.x - m.line!.a.x, m.line!.b.y - m.line!.a.y);
        };
        expect(span('petalDepth')).toBeCloseTo(100.6, 4);
        expect(span('petalRadius')).toBeCloseTo(25.15, 4);
        expect(span('cornerFlap')).toBeCloseTo(41.5, 4);
        expect(span('partGap')).toBeCloseTo(20, 4);
        expect(span('bleed')).toBeCloseTo(3, 4);
        // Changing a flap size in Details moves its label arrow with the geometry.
        const changed = { ...p, flapSizes: { petalDepth: 80, partGap: 35 } };
        const moved = flapMarks(generateDieline(changed), changed, 'outside', null);
        const movedSpan = (key: string) => {
            const m = moved.find((q) => q.key === key)!;
            return Math.hypot(m.line!.b.x - m.line!.a.x, m.line!.b.y - m.line!.a.y);
        };
        expect(movedSpan('petalDepth')).toBeCloseTo(80, 4);
        expect(movedSpan('partGap')).toBeCloseTo(35, 4);
    });
});
