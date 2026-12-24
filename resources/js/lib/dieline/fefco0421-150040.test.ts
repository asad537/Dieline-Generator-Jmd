import { describe, expect, it } from 'vitest';
import { pickBasicDimensions } from '@/components/editor/dielineAnnotations';
import { flapMarks } from '@/components/editor/flapAnnotations';
import type { BoxParams } from '../../types/design';
import { buildAssembly } from '../three/assembly';
import { boxStock } from '../three/boxStock';
import { foldedBounds } from '../three/foldShape';
import { buildFoldTree, styleOrientation } from '../three/foldTree';
import { catalogueMeasurement, isManufactureTemplate } from './catalogueMeasurements';
import { flapGroups, resolveFlaps } from './flaps';
import { bounds, generateDieline } from './index';
import { FEFCO_0421_150040_REFERENCE } from './styles/fefco-0421-150040';

// Pacdora 150040 FEFCO 0421, DXF 2026-12-24: 310 × 203.5 × 62 mm, E-flute t=1.5,
// bleed 5. Fixture: fefco-0421-150040-310x203.5x62-corrugated-e-1.5mm-reference.dxf
// (sheet x = DXF x − 30, sheet y = 629 − DXF y). Other stocks/thicknesses,
// greyed grades, size modes and flap bounds are unverified (see docs note).
const seed: BoxParams = {
    style: 'fefco-0421', length: 310, width: 203.5, depth: 62,
    thickness: 1.5, unit: 'mm', construction: 'corrugated',
};
const fresh = catalogueMeasurement(seed, 'fefco-0421-tray-hinged-lid')!;
const box = fresh.params;
const result = generateDieline(box);
const panel = (id: string) => result.panels.find((p) => p.id === id)!;
const boxOf = (id: string) => bounds([panel(id).polygon]);

describe('Pacdora 150040 FEFCO 0421 tray with hinged lid', () => {
    it('fresh catalogue selection is the 310×203.5×62 E-flute preset', () => {
        expect(fresh.material).toBe('corrugated-e');
        expect(box).toMatchObject({ length: 310, width: 203.5, depth: 62, thickness: 1.5, flapSizes: { standard: true } });
        expect(isManufactureTemplate(box, 'corrugated-e')).toBe(true);
        expect(FEFCO_0421_150040_REFERENCE.designArea).toEqual({ width: 588.5, height: 564 });
    });

    it('matches the DXF cut bounds, bleed and panel layout exactly', () => {
        expect(result.overallSize).toEqual({ width: 588.5, height: 564 });
        expect(result.bleed).toBe(5);
        expect(result.dxfBleed).toBe(true);
        expect(result.bleedPath).not.toBe('');
        expect(result.panels.map((p) => p.id)).toEqual([
            'base', 'left', 'right',
            'corner-left-top', 'corner-left-bottom', 'corner-right-top', 'corner-right-bottom',
            'end-top', 'rim-top', 'inner-top', 'end-bottom', 'rim-bottom', 'inner-bottom',
            'lid', 'lid-tuck',
        ]);
        // No glue flap, no lid ears: the inner end walls lock into base slots.
        expect(result.panels.some((p) => p.id.includes('glue') || p.id.includes('ear'))).toBe(false);
        const expectBox = (id: string, x: number, y: number, w: number, h: number) => {
            const b = boxOf(id);
            expect([b.minX, b.minY, b.width, b.height], id).toEqual([x, y, w, h]);
        };
        expectBox('base', 60.5, 127, 203.5, 310);
        expectBox('left', 0, 128, 60.5, 308); // incl. r1.5 corner reliefs
        expectBox('right', 264, 128, 62, 308);
        expectBox('corner-left-top', 0, 48.5, 59, 81);
        expectBox('corner-right-top', 265.5, 48.5, 59.5, 81);
        expectBox('end-top', 60.5, 66.5, 203.5, 60.5);
        expectBox('rim-top', 60.5, 63.5, 203.5, 3);
        expectBox('inner-top', 62, 0, 200.5, 63.5);
        expectBox('inner-bottom', 62, 500.5, 200.5, 63.5);
        expectBox('lid', 326, 126.25, 202, 311.5);
        expectBox('lid-tuck', 528, 130.75, 60.5, 302.5);
    });

    it('has the DXF lock slots and tabs', () => {
        const holes = panel('base').holes!;
        expect(holes).toHaveLength(4);
        const holeBoxes = holes.map((h) => bounds([h]));
        expect(holeBoxes.map((b) => [b.minX, b.minY, b.width, b.height])).toEqual([
            [100.75, 127, 41, 3], [182.75, 127, 41, 3],
            [100.75, 434, 41, 3], [182.75, 434, 41, 3],
        ]);
        // 37-wide tabs centred on the slots (±41 from the base centre 162.25).
        const inner = panel('inner-top').polygon;
        expect(inner).toContainEqual({ x: 102.75, y: 0 });
        expect(inner).toContainEqual({ x: 139.75, y: 0 });
        expect(inner).toContainEqual({ x: 101.25, y: 3.75 }); // shoulder run t
        const innerBottom = panel('inner-bottom').polygon;
        expect(innerBottom).toContainEqual({ x: 100.75, y: 560.25 }); // shoulder run 2, as drawn
    });

    it('has exactly the 18 DXF fold segments', () => {
        expect(result.creasePaths).toHaveLength(18);
        const creases = result.panels.flatMap((p) => (p.hinge ? [[p.hinge.a, p.hinge.b]] : []));
        expect(creases).toContainEqual([{ x: 60.5, y: 128 }, { x: 60.5, y: 436 }]);
        expect(creases).toContainEqual([{ x: 264, y: 128 }, { x: 264, y: 436 }]);
        expect(creases).toContainEqual([{ x: 326, y: 130.5 }, { x: 326, y: 433.5 }]);
        expect(creases).toContainEqual([{ x: 528, y: 130.75 }, { x: 528, y: 433.25 }]);
        expect(creases).toContainEqual([{ x: 0, y: 129.5 }, { x: 59, y: 129.5 }]);
        expect(creases).toContainEqual([{ x: 265.5, y: 129.5 }, { x: 325, y: 129.5 }]);
        expect(result.cutPath).not.toMatch(/NaN|Infinity/);
    });

    it('flap Details default to the DXF sizes with blue labels on the flaps', () => {
        const f = resolveFlaps(box);
        expect(f).toMatchObject({
            cornerFlap: 78, lidDepth: 202, tuck: 60.5, innerBody: 59.75,
            tab: 3.75, slotLength: 41, slotWidth: 3, foldOffset: 3, bleed: 5,
        });
        expect(flapGroups(box).map((g) => g.key)).toEqual(
            ['cornerFlap', 'lidDepth', 'tuck', 'innerBody', 'foldOffset', 'bleed']);
        const marks = flapMarks(result, box, 'outside', null);
        expect(marks.map((m) => [m.key, m.text])).toEqual([
            ['cornerFlap', '78'], ['lidDepth', '202'], ['tuck', '60.5'],
            ['innerBody', '59.8'], ['foldOffset', '3'], ['bleed', '5'],
        ]);
        expect(marks.every((m) => m.reference && m.thin)).toBe(true);
    });

    it('dimension lines sit inside the panels at L/W/D', () => {
        const dims = pickBasicDimensions(result, 'outside', box);
        expect(dims.map((d) => d.valueMm)).toEqual([203.5, 310, 62]);
        expect(dims.every((d) => d.placement === 'inside')).toBe(true);
    });

    it('thickness and flap edits regenerate the sheet', { timeout: 60000 }, () => {
        const thin = generateDieline({ ...box, thickness: 1 });
        const thick = generateDieline({ ...box, thickness: 3 });
        expect(thin.overallSize).not.toEqual(result.overallSize);
        expect(thick.overallSize).not.toEqual(result.overallSize);
        expect(thick.overallSize.height).toBeGreaterThan(result.overallSize.height);
        expect(resolveFlaps({ ...box, thickness: 3 }).foldOffset).toBe(6);
        for (const [key, value] of [['cornerFlap', 60], ['lidDepth', 190], ['tuck', 40],
            ['innerBody', 50], ['tab', 6], ['foldOffset', 5], ['slotLength', 35], ['bleed', 8]] as const) {
            const edited = generateDieline({ ...box, flapSizes: { standard: true, [key]: value } });
            expect(edited.cutPath === result.cutPath && edited.bleedPath === result.bleedPath, key).toBe(false);
        }
        const noBleed = generateDieline({ ...box, flapSizes: { standard: true, bleed: 0 } });
        expect(noBleed.bleed).toBe(0);
        expect(noBleed.dxfBleed).toBe(false);
    });

    it('3D fold tree closes tray, doubled ends, lid and tuck in order', () => {
        const roots = buildFoldTree(result.panels);
        expect(roots.map((r) => r.panel.id)).toEqual(['base']);
        const byId = new Map(result.panels.map((p) => [p.id, p]));
        expect(byId.get('lid')!.parentId).toBe('right');
        expect(byId.get('lid-tuck')!.parentId).toBe('lid');
        expect(byId.get('lid-tuck')!.foldFollow).toBe('tuck');
        expect(byId.get('inner-top')!.parentId).toBe('rim-top');
        expect(byId.get('corner-left-top')!.parentId).toBe('left');
        for (const p of result.panels) {
            if (!p.parentId) continue;
            expect(p.hinge, p.id).toBeDefined();
            expect(p.foldStage?.[0], p.id).toBeGreaterThanOrEqual(0);
            expect(p.foldStage?.[1], p.id).toBeLessThanOrEqual(1);
        }
        // Lid shuts last, after the inner end walls lock.
        expect(byId.get('lid')!.foldStage![0]).toBeGreaterThan(byId.get('inner-top')!.foldStage![0]);
    });

    it('is parametric in size and unit', () => {
        const small = generateDieline({ ...box, length: 200, width: 150, depth: 50 });
        expect(small.overallSize.width).toBeLessThan(result.overallSize.width);
        expect(small.overallSize.height).toBeLessThan(result.overallSize.height);
        const inches = generateDieline({
            ...box, length: 310 / 25.4, width: 203.5 / 25.4, depth: 62 / 25.4, thickness: 1.5 / 25.4, unit: 'in',
        });
        expect(inches.overallSize.width).toBeCloseTo(588.5, 1);
        expect(inches.overallSize.height).toBeCloseTo(564, 1);
    });

    it('matches the three-size Pacdora DXFs without uniform scaling (sess-1338815756)', () => {
        // Fixtures fefco-0421-150040-{186x122.1x37.2,310x203.5x62,465x305.25x93}
        // -corrugated-e-1.5mm-reference.dxf. Corner extent round(0.4W),
        // slot/offset round(0.2W), tuck radius min(15, round(tuck/4)).
        const cases = [
            // L, W, D, overallW, overallH, cornerBody, cornerExtent, slot, tab, radius, holeX, holeY, tuckArcX, tuckY0, chamferX, lidY0
            [186, 122.1, 37.2, 351.3, 340.8, 46, 49, 24, 20, 9, 60.75, 77.4, 342.3, 81.15, 199.664, 76.65],
            [310, 203.5, 62, 588.5, 564, 78, 81, 41, 37, 15, 100.75, 127, 573.5, 130.75, 330.664, 126.25],
            [465, 305.25, 93, 885, 843, 119, 122, 61, 57, 15, 152.625, 189, 870, 192.75, 494.414, 188.25],
        ] as const;
        for (const [length, width, depth, overallW, overallH, cornerBody, cornerExtent,
            slot, tab, radius, holeX, holeY, tuckArcX, tuckY0, chamferX, lidY0] of cases) {
            const sized = { ...box, length, width, depth };
            const sheet = generateDieline(sized);
            const at = (id: string) => sheet.panels.find((p) => p.id === id)!;
            expect(sheet.overallSize, `${length}x${width}x${depth}`).toEqual({ width: overallW, height: overallH });
            expect(sheet.bleed).toBe(5);
            expect(sheet.creasePaths).toHaveLength(18);
            const flaps = resolveFlaps(sized);
            expect(flaps.cornerFlap).toBe(cornerBody);
            expect(flaps.slotLength).toBe(slot);
            // Corner panel height is body + 2t hinge band = round(0.4W).
            expect(bounds([at('corner-left-top').polygon]).height).toBeCloseTo(cornerExtent, 9);
            expect(bounds([at('corner-right-bottom').polygon]).height).toBeCloseTo(cornerExtent, 9);
            // First lock slot: length round(0.2W), centred round(0.2W) off centre.
            const hole = bounds([at('base').holes![0]]);
            expect([hole.minX, hole.minY, hole.width, hole.height]).toEqual([holeX, holeY, slot, 3]);
            // Lock tab tip is slot-4 wide, centred on the slot.
            const tipY = Math.min(...at('inner-top').polygon.map((p) => p.y));
            const tipXs = at('inner-top').polygon.filter((p) => p.y === tipY).map((p) => p.x).sort((a, b) => a - b);
            expect(tipXs[1] - tipXs[0]).toBeCloseTo(tab, 9);
            expect((tipXs[0] + tipXs[1]) / 2).toBeCloseTo(holeX + slot / 2, 9);
            // Tuck radius 9/15/15: capped at 15, never scaled up to 22.5.
            expect(at('lid-tuck').polygon).toContainEqual({ x: tuckArcX, y: tuckY0 });
            expect(bounds([at('lid-tuck').polygon]).maxX - tuckArcX).toBeCloseTo(radius, 9);
            // Lid hinge chamfer leg stays 3.957 at every size (no uniform scale).
            expect(at('lid').polygon).toContainEqual({ x: chamferX, y: lidY0 });
        }
    });

    it('matches Pacdora overall on every flute (DXFs 2026-12-24)', { timeout: 60000 }, () => {
        for (const [thickness, width, height] of [
            [1, 590, 563], [1.2, 589.6, 563.8], [1.5, 588.5, 564], [3, 584, 568],
            [4, 581, 570], [4, 581, 570], [5, 578, 572],
        ] as const) {
            const sheet = generateDieline({ ...box, thickness });
            expect(sheet.overallSize.width, `t${thickness}`).toBeCloseTo(width, 6);
            expect(sheet.overallSize.height, `t${thickness}`).toBeCloseTo(height, 6);
            expect(sheet.bleed).toBe(5);
            expect(sheet.creasePaths).toHaveLength(18);
            for (const progress of [0, 0.5, 1]) {
                const b = foldedBounds(sheet.panels, progress, styleOrientation(box.style));
                expect([b.min.x, b.max.x, b.min.y, b.max.y, b.min.z, b.max.z].every(Number.isFinite)).toBe(true);
                for (const piece of buildAssembly(box.style, sheet, progress, thickness)) {
                    const pb = foldedBounds(piece.result.panels, piece.fold, piece.orientation);
                    expect(pb.min.y + piece.position[1]).toBeGreaterThanOrEqual(-0.01);
                }
            }
        }
        for (const slug of ['corrugated-n', 'corrugated-f', 'corrugated-e', 'corrugated-b',
            'corrugated-c', 'corrugated-be', 'corrugated-a', 'corrugated-custom']) {
            expect(boxStock(box, slug), slug).toBe('on');
        }
        for (const slug of ['corrugated-bb', 'corrugated-bc', 'corrugated-ab', 'corrugated-ac', 'corrugated-aa']) {
            expect(boxStock(box, slug), slug).not.toBe('on');
        }
    });
});
