import { describe, expect, it } from 'vitest';
import { extractPart, generateDieline, sheetBoxes } from '../../lib/dieline';
import type { BoxParams, BoxStyle } from '../../types/design';
import { buildOverallDimensionSpecs, formatDimension, pickBasicDimensions } from './dielineAnnotations';

describe('dielineAnnotations', () => {
    it('shows entered rigid drawer dimensions on the board fold lines', () => {
        const result = generateDieline({
            style: 'rigid-drawer',
            length: 220,
            width: 100,
            depth: 70,
            thickness: 2,
            unit: 'mm',
            construction: 'rigid',
            rigid: { boardThickness: 2, turnIn: 16, lidClearance: 1.5 },
        });
        const specs = pickBasicDimensions(result, 'outside');
        expect(specs.map((spec) => Math.round(spec.valueMm))).toEqual([220, 100, 70]);
    });
    it('labels 157080 renovate 150/60/60 inside main panels, updating with custom size', () => {
        for (const [length, width, depth] of [[150, 60, 60], [180, 80, 70]] as const) {
            const params: BoxParams = { style: 'flip-top-renovate', length, width, depth, thickness: 0.5, unit: 'mm', construction: 'folding' };
            const result = generateDieline(params);
            for (const side of ['outside', 'inside'] as const) {
                const specs = pickBasicDimensions(result, side, params);
                expect(specs.map((s) => [s.orientation, s.valueMm, s.placement])).toEqual([
                    ['horizontal', length, 'inside'],
                    ['vertical', width, 'inside'],
                    ['vertical', depth, 'inside'],
                ]);
                // Arrows lie inside the sheet/panels, spans equal the labelled size.
                for (const s of specs) {
                    expect(Math.hypot(s.x2 - s.x1, s.y2 - s.y1)).toBeCloseTo(s.valueMm, 6);
                    expect(Math.min(s.x1, s.x2)).toBeGreaterThanOrEqual(0);
                    expect(Math.max(s.x1, s.x2)).toBeLessThanOrEqual(result.overallSize.width);
                }
            }
        }
    });

    it('157080 piece overall labels equal piece bounds on every enabled grade/flute', () => {
        // Template calipers per enabled grade (kraft-120 and flutes past B greyed).
        const calipers = [0.27, 0.35, 0.42, 0.5, 0.55, 0.3, 0.4, 0.2, 0.32, 1, 1.2, 1.5, 3];
        for (const thickness of calipers) {
            const params: BoxParams = { style: 'flip-top-renovate', length: 150, width: 60, depth: 60, thickness, unit: 'mm', construction: 'folding' };
            const result = generateDieline(params);
            const pieces = sheetBoxes(result);
            expect(pieces.map((p) => p.part), `t=${thickness}`).toEqual(['sleeve', 'tray']);
            const labels = buildOverallDimensionSpecs(result).map((s) => s.valueMm);
            expect(labels, `t=${thickness}`).toEqual([
                pieces[0].width, pieces[0].height, pieces[1].width, pieces[1].height,
            ]);
            // Sleeve band is the 90mm flap; box height is the sheet height.
            expect(pieces[0].width).toBeCloseTo(90, 6);
            expect(pieces[1].height).toBeCloseTo(result.overallSize.height, 6);
            expect(pickBasicDimensions(result, 'outside', params).map((s) => s.valueMm)).toEqual([150, 60, 60]);
        }
        // User screenshot case, B-flute t=3: DXF 2026-12-24 B3: Sleeve 90 x 296, Box 284 x 406.85.
        const bFlute = generateDieline({ style: 'flip-top-renovate', length: 150, width: 60, depth: 60, thickness: 3, unit: 'mm', construction: 'folding' });
        expect(buildOverallDimensionSpecs(bFlute).map((s) => Math.round(s.valueMm * 100) / 100))
            .toEqual([90, 296, 284, 406.85]);
    });

    it('formats dimensions cleanly in mm and inches', () => {
        expect(formatDimension(220, 'mm')).toBe('220 mm');
        expect(formatDimension(5.56, 'mm')).toBe('5.56 mm');
        expect(formatDimension(120, 'in')).toBe('4.7244 in');
    });

    it('picks representative L, W, D arrows on tuck boxes without duplicate horizontal widths', () => {
        const result = generateDieline({
            style: 'reverse-tuck',
            length: 120,
            width: 60,
            depth: 160,
            thickness: 0.4,
            unit: 'mm',
            construction: 'folding',
        });

        const specs = pickBasicDimensions(result, 'outside');
        expect(specs).toHaveLength(3);
        const horiz = specs.filter((s) => s.orientation === 'horizontal').map((s) => Math.round(s.valueMm));
        const vert = specs.filter((s) => s.orientation === 'vertical').map((s) => Math.round(s.valueMm));
        expect(horiz).toEqual([120, 60]);
        expect(vert).toEqual([160]);
    });

    it('labels an octagon box with its side and height only', () => {
        const result = generateDieline({
            style: 'polygon',
            length: 42,
            width: 42,
            depth: 80,
            thickness: 0.4,
            unit: 'mm',
            construction: 'folding',
            options: { sides: 8 },
        });

        for (const side of ['outside', 'inside'] as const) {
            const specs = pickBasicDimensions(result, side);
            expect(specs.map((s) => [s.orientation, Math.round(s.valueMm * 10) / 10])).toEqual([
                ['horizontal', 42],
                ['vertical', 80],
            ]);
        }
    });

    it('labels the Open Tray as Pacdora does, not with its narrower front wall', () => {
        const params: BoxParams = { style: 'tray', length: 12.0472, width: 7.9134, depth: 2.0276, thickness: 0.0315, unit: 'in', construction: 'folding' };
        const result = generateDieline(params);
        for (const side of ['outside', 'inside'] as const) {
            expect(pickBasicDimensions(result, side, params).map((d) => formatDimension(d.valueMm, 'in'))).toEqual(['12.0472 in', '7.9134 in', '2.0276 in']);
        }
        // Pacdora writes 32.0866 × 11.9685 in.
        const [width, height] = buildOverallDimensionSpecs(result).map((d) => d.valueMm / 25.4);
        expect(width).toBeCloseTo(32.0866, 3);
        expect(height).toBeCloseTo(11.9685, 3);
    });

    const labelled: BoxStyle[] = ['tray', 'four-corner-tray', 'lid-base', 'drawer', 'carry-handle', 'flip-top', 'insert', 'shopping-bag', 'five-panel-folder', 'self-lock-tray', 'burger', 'hinged-lid-tray', 'sleeve', 'seal-end', 'reverse-tuck'];
    it.each(labelled)('labels the length, width and height of a %s box once each', (style) => {
        const params: BoxParams = { style, length: 210, width: 130, depth: 60, thickness: 0.4, unit: 'mm', construction: 'folding' };
        const sizes = pickBasicDimensions(generateDieline(params), 'outside', params).map((d) => Math.round(d.valueMm * 10) / 10);
        expect(sizes.sort((x, y) => y - x)).toEqual([210, 130, 60]);
    });

    it.each([
        ['drawer', 'drawer', 'sleeve'],
        ['lid-base', 'lid', 'base'],
    ] as const)('gives each part of a %s box its own overall size', (style, first, second) => {
        const result = generateDieline({ style, length: 150, width: 100, depth: 50, thickness: 0.5, unit: 'mm', construction: 'folding' });
        const size = (part: string) => {
            const { width, height } = extractPart(result, part).overallSize;
            return [width, height];
        };
        const round = (v: number) => Math.round(v * 100) / 100;
        const outside = buildOverallDimensionSpecs(result);
        expect(outside.map((d) => round(d.valueMm))).toEqual([...size(first), ...size(second)].map(round));
        // The heights are outside the sheet, left and right of it.
        expect(outside[1].x1).toBeLessThan(0);
        expect(outside[3].x1).toBeGreaterThan(result.overallSize.width);
        // Seen from the inside the parts swap sides, and their arrows with them.
        const inside = buildOverallDimensionSpecs(result, 'inside');
        expect(inside[1].x1).toBeGreaterThan(result.overallSize.width);
        expect(inside[3].x1).toBeLessThan(0);
    });

    it.each([306, 300])('marks the %s mm double snap-lock length vertically on the base in both units and sheet views', (length) => {
        const mm: BoxParams = { style: 'double-snap-lock', length, width: 201, depth: 61, thickness: 1.5, unit: 'mm', construction: 'folding' };
        const inches: BoxParams = { ...mm, length: length / 25.4, width: 201 / 25.4, depth: 61 / 25.4, thickness: 1.5 / 25.4, unit: 'in' };
        for (const params of [mm, inches]) {
            const result = generateDieline(params);
            for (const side of ['outside', 'inside'] as const) {
                const specs = pickBasicDimensions(result, side, params);
                expect(specs.map(({ valueMm, orientation }) => [Math.round(valueMm), orientation])).toEqual([[201, 'horizontal'], [length, 'vertical'], [61, 'vertical']]);
                expect(specs[1].y2 - specs[1].y1).toBeCloseTo(length, 3);
                expect(formatDimension(specs[1].valueMm, params.unit)).toBe(params.unit === 'mm' ? length + ' mm' : length === 306 ? '12.0472 in' : '11.811 in');
            }
        }
    });
    it('builds overall width and height dimension specs with witness lines', () => {
        const result = generateDieline({
            style: 'mailer',
            length: 220,
            width: 160,
            depth: 70,
            thickness: 1.5,
            unit: 'mm',
            construction: 'corrugated',
        });

        const overall = buildOverallDimensionSpecs(result);
        expect(overall).toHaveLength(2);
        expect(overall[0].valueMm).toBe(result.overallSize.width);
        expect(overall[1].valueMm).toBe(result.overallSize.height);
        expect(overall[0].witness).toHaveLength(2);
        expect(overall[1].witness).toHaveLength(2);
    });
});
