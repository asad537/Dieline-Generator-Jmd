import type { BoxParams } from '@/types/design';
import { describe, expect, it } from 'vitest';
import { boxFlapPlaces } from '../../components/editor/boxFlapPlaces';
import { pickBasicDimensions } from '../../components/editor/dielineAnnotations';
import { pickerMaterialGroups } from '../../components/editor/pickerMaterialGroups';
import { buildAssembly } from '../three/assembly';
import { foldedBounds } from '../three/foldShape';
import { boxKind } from './boxKind';
import { catalogueMeasurement, isManufactureTemplate } from './catalogueMeasurements';
import { bounds } from './geometry';
import { extractPart, flapFields, flapGroups, generateDieline, resolveFlaps } from './index';
import { LOTION_LID_36601009 } from './styles/lotionLid36601009';

// Fixture: Pacdora DXF box_with_lid_body_lotion_box_180_100_40_mm.dxf
// (2026-12-24), 180 x 100 x 40 mm, 2 mm board, four parts. DXF clusters:
// base wrap cut x30..330.95 y63..283.95, lid wrap x30..340.75
// y373.95..604.7, base board x30..290 y694.7..874.7, lid board
// x30..299.8 y964.7..1154.5; wrap bleed 3 beyond the cut.
const box: BoxParams = {
    style: 'lotion-lid-36601009',
    construction: 'rigid',
    unit: 'mm',
    length: 180,
    width: 100,
    depth: 40,
    thickness: 2,
    rigid: { boardThickness: 2, turnIn: 15, lidClearance: 1.4 },
    flapSizes: { standard: true },
};
const sheet = generateDieline(box);
const panel = (id: string) => sheet.panels.find((p) => p.id === id)!;
const size = (id: string) => {
    const b = bounds([panel(id).polygon]);
    return [b.width, b.height];
};
const near = (got: number[], want: number[]) => got.forEach((v, i) => expect(Math.abs(v - want[i]), `${got} vs ${want}`).toBeLessThan(0.01));

describe('box with lid, body lotion 36601009 (DXF-verified rigid)', () => {
    it('is verified rigid at 180 x 100 x 40 on 2 mm board', () => {
        expect(LOTION_LID_36601009).toMatchObject({ verified: true, size: [180, 100, 40], thickness: 2, material: 'wrap-paper' });
        expect(boxKind(box)).toBe('rigid');
        expect(isManufactureTemplate(box)).toBe(true);
    });

    it('fresh catalogue selection opens at the DXF defaults', () => {
        const fresh = catalogueMeasurement({ ...box, flapSizes: undefined }, 'box-with-lid-body-lotion');
        expect(fresh?.material).toBe('wrap-paper');
        expect(fresh?.params).toMatchObject({ length: 180, width: 100, depth: 40, thickness: 2, rigidCoreProfile: 366010 });
        expect(fresh?.params.flapSizes).toEqual({ standard: true });
    });

    it('lays out the four DXF parts at their exact sheet sizes', () => {
        expect(sheet.parts).toEqual(['base-board', 'base', 'lid-board', 'lid']);
        expect(sheet.sheetLabels?.map((l) => l.text)).toEqual([
            'Hard board paper of bottom box',
            'Wrapping paper of bottom box',
            'Hard board paper of top box',
            'Wrapping paper of top box',
        ]);
        const sheets = sheet.parts.map((part) => extractPart(sheet, part).overallSize);
        near(
            sheets.flatMap((s) => [s.width, s.height]),
            [260, 180, 300.95, 220.95, 269.8, 189.8, 310.75, 230.75],
        );
        expect(sheet.chipboard?.map((c) => [c.width, c.height])).toEqual([
            [260, 180],
            [269.8, 189.8],
        ]);
    });

    it('matches the DXF boards, wrap faces, walls, rim and turn-in', () => {
        near(size('base-board-floor'), [180, 100]);
        near(size('base-board-back'), [184, 40]);
        near(size('base-board-left'), [40, 100]);
        near(size('lid-board-top'), [185.8, 105.8]); // +1.4 clearance, +2 board walls
        near(size('lid-board-back'), [189.8, 42]);
        near(size('lid-board-left'), [42, 105.8]);
        near(size('base-bottom'), [184.15, 104.15]); // board face + 0.15 wrap
        near(size('lid-top'), [189.95, 109.95]);
        near(size('base-back'), [184.15, 41.3]); // wall + 1.3
        near(size('lid-back'), [189.95, 43.3]);
        near(size('base-ear-back-left'), [15, 41.3]);
        // Turn-in panel spans rim 2.1 + turn-in 15 past the wall.
        expect(size('base-turnin-back')[1]).toBeCloseTo(17.1, 2);
        expect(sheet.creasePaths.length).toBeGreaterThan(20);
        expect(sheet.cutPath.length).toBeGreaterThan(0);
    });

    it('bleed is 3 on the wraps, editable, and exports per part', () => {
        expect(sheet.bleed).toBe(3);
        expect(sheet.dxfBleed).toBe(true);
        expect(sheet.bleedPath.length).toBeGreaterThan(0);
        for (const part of sheet.parts) {
            const one = extractPart(sheet, part);
            expect(one.cutPath.length, part).toBeGreaterThan(0);
            expect(one.creasePaths.length, part).toBeGreaterThan(0);
        }
        expect(extractPart(sheet, 'base').bleedPath.length).toBeGreaterThan(0);
        const wide = generateDieline({ ...box, flapSizes: { standard: true, bleed: 5 } });
        expect(wide.bleed).toBe(5);
        expect(wide.bleedPath).not.toBe(sheet.bleedPath);
        expect(wide.overallSize).toEqual(sheet.overallSize);
    });

    it('board thickness and custom sizes change the geometry both ways', () => {
        const thin = generateDieline({ ...box, thickness: 1.5, rigid: { boardThickness: 1.5, turnIn: 15, lidClearance: 1.4 } });
        const thick = generateDieline({ ...box, thickness: 3, rigid: { boardThickness: 3, turnIn: 15, lidClearance: 1.4 } });
        const lidTop = (r: typeof sheet) => bounds([r.panels.find((p) => p.id === 'lid-board-top')!.polygon]).width;
        expect(lidTop(thin)).toBeCloseTo(180 + 2 * (1.5 + 0.2) + 1.4);
        expect(lidTop(thick)).toBeCloseTo(180 + 2 * (3 + 0.2) + 1.4);
        const custom = generateDieline({ ...box, length: 200, width: 120, depth: 50 });
        near(
            [
                bounds([custom.panels.find((p) => p.id === 'base-board-floor')!.polygon]).width,
                bounds([custom.panels.find((p) => p.id === 'base-board-back')!.polygon]).height,
            ],
            [200, 50],
        );
    }, 30000);

    it('materials are the rigid wrap papers, no paperboard/corrugated picker', () => {
        const groups = pickerMaterialGroups(box);
        const values = groups.flatMap((g) => g.items.map((i) => i.value));
        expect(values).toContain('wrap-paper');
        expect(values.some((v) => v.startsWith('corrugated-'))).toBe(false);
    });

    it('flap Details (turn-in, bleed) have blue label places; turn-in edits move the wrap', () => {
        expect(flapGroups(box).map((g) => g.key)).toEqual(['innerWall', 'bleed']);
        const fields = flapFields(box);
        expect(fields.innerWall.value).toBe(15);
        expect(fields.bleed.value).toBe(3);
        expect(resolveFlaps(box).innerWall).toBe(15);
        const places = boxFlapPlaces(sheet, box, 4, () => 4);
        expect(places.innerWall?.()?.line).toBeTruthy();
        expect(places.bleed?.()?.line).toBeTruthy();
        const deep = generateDieline({ ...box, flapSizes: { standard: true, innerWall: 20 } });
        expect(extractPart(deep, 'base').overallSize.width).toBeCloseTo(extractPart(sheet, 'base').overallSize.width + 10, 2);
    }, 30000);

    it('dimension lines sit inside the base board: 180, 100, 40', () => {
        const dims = pickBasicDimensions(sheet, 'outside', box);
        expect(dims.map((d) => +d.valueMm.toFixed(2))).toEqual([180, 100, 40]);
        expect(dims.every((d) => d.placement === 'inside')).toBe(true);
    });

    it('3D folds board + wrap trays; lid lifts open and lowers shut over the base', () => {
        const closed = buildAssembly(box.style, sheet, 1, box.thickness);
        const open = buildAssembly(box.style, sheet, 0.7, box.thickness);
        expect(closed.map((p) => p.key)).toEqual(expect.arrayContaining(['base', 'lid']));
        const lidY = (pieces: typeof closed) => pieces.find((p) => p.key === 'lid')!.position[1];
        expect(lidY(open)).toBeGreaterThan(lidY(closed));
        const baseFolded = foldedBounds(
            sheet.panels.filter((p) => p.part === 'base'),
            1,
        );
        expect(baseFolded.max.y - baseFolded.min.y).toBeCloseTo(41.3, 0);
        const lidFolded = foldedBounds(
            sheet.panels.filter((p) => p.part === 'lid'),
            1,
        );
        expect(lidFolded.max.y - lidFolded.min.y).toBeCloseTo(43.3, 0);
    });
});
