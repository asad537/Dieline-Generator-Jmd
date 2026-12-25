import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { BoxParams } from '../../types/design';
import { buildAssembly } from '../three/assembly';
import { pieceWorldBounds } from '../three/cameraFraming';
import { dielineToDxf } from '../export/dxf';
import { flapMarks } from '../../components/editor/flapAnnotations';
import { catalogueMeasurement, isManufactureTemplate } from './catalogueMeasurements';
import { bounds } from './geometry';
import { extractPart, generateDieline, withBoard } from './index';
import { shoulderSizes } from './styles/rigid-shoulder';

const comparator = '../../../../scripts/compare-dieline-dxf.mjs';
const { compareDielineDxf } = await import(comparator);

/**
 * Pacdora 36018007 "Deep square perfume box", 230 × 220 × 60 mm Manufacture
 * dimensions, 2 mm greyboard. Every size below was measured from Pacdora's DXF
 * export (fixtures/dielines/deep-square-perfume-36018007-…-reference.dxf):
 * base board 230 × 220 with 60 mm walls, lid board 230 × 220 with 25 mm walls,
 * interior-frame boards 439.8 × 83 (panels 224.9 + 214.9), wraps with a
 * 230.7 × 220.7 face, walls +0.3, a board+0.5 rim strip and 20 mm turn-ins
 * (30 mm on the frame wraps), 3 mm bleed on the wraps only.
 */
const PARAMS: BoxParams = {
    style: 'rigid-shoulder',
    length: 230,
    width: 220,
    depth: 60,
    thickness: 2,
    unit: 'mm',
    construction: 'rigid',
    rigid: { boardThickness: 2, turnIn: 20, lidDepth: 25, shoulderHeight: 23 },
    rigidCoreProfile: 36018007,
};

// DXF sheet order and each sheet's cut-outline top edge (mm) in the export.
const SHEETS = [
    ['base', 63, 396.3, 386.3],
    ['lid', 539.3, 326.3, 316.3],
    ['sleeve-a', 945.6, 479.6, 115.5],
    ['sleeve-b', 1151.1, 439.3, 115.5],
    ['base-board', 1356.6, 350, 340],
    ['lid-board', 1786.6, 280, 270],
    ['sleeve-a-board', 2146.6, 439.8, 83],
    ['sleeve-b-board', 2319.6, 439.8, 83],
] as const;

const sheetSize = (result: ReturnType<typeof generateDieline>, part: string) =>
    bounds(result.panels.filter((p) => p.part === part).map((p) => p.polygon));

describe('deep square perfume box, matched to Pacdora 36018007', () => {
    it('exports every one of the eight sheets exactly as Pacdora\'s DXF', { timeout: 120000 }, () => {
        const dxf = readFileSync(
            'resources/js/fixtures/dielines/deep-square-perfume-36018007-230x220x60-greyboard-2mm-reference.dxf',
            'utf8',
        ).replaceAll('\r', '');
        const [header, records] = dxf.split('\nENTITIES\n');
        const entities = records.split('  0\nENDSEC')[0].split(/(?=  0\n(?:LINE|ARC)\n)/);
        expect(entities).toHaveLength(379);
        const result = generateDieline(PARAMS);
        expect(result.dxfBleed).toBe(true);
        expect(result.bleed).toBe(3);
        let compared = 0;
        SHEETS.forEach(([part, start, width, height], i) => {
            const selected = entities.filter((entity) => {
                const y = Number(entity.match(/\n 20\n([^\n]+)/)![1]);
                return y >= start - 3.001 && y < (SHEETS[i + 1]?.[1] ?? Infinity) - 3.001;
            });
            compared += selected.length;
            const native = header + '\nENTITIES\n' + selected.join('') + '  0\nENDSEC\n  0\nEOF\n';
            const local = extractPart(result, part);
            expect(local.overallSize.width, part).toBeCloseTo(width, 3);
            expect(local.overallSize.height, part).toBeCloseTo(height, 3);
            const { layers } = compareDielineDxf(native, dielineToDxf(local), 0.02);
            for (const key of ['cut', 'crease', 'bleed']) {
                const absent = key === 'bleed' && part.endsWith('-board');
                expect(layers[key].status, `${part} ${key} ${JSON.stringify(layers[key])}`)
                    .toBe(absent ? 'absent in both; not checked' : 'sampled match');
            }
        });
        expect(compared).toBe(379);
    });

    it('shows the eight sheets together with Pacdora\'s names, in order', () => {
        const result = generateDieline(PARAMS);
        expect(result.parts).toEqual([
            'base-board', 'base', 'lid-board', 'lid',
            'sleeve-a-board', 'sleeve-a', 'sleeve-b-board', 'sleeve-b',
        ]);
        expect(result.sheetLabels?.map((l) => l.text)).toEqual([
            'Hard board paper of bottom box',
            'Wrapping paper of bottom box',
            'Hard board paper of top box',
            'Wrapping paper of top box',
            'Left - Hard board paper of interior frame',
            'Left - wrapping paper of interior frame',
            'Right - Hard board paper of interior frame',
            'Right - wrapping paper of interior frame',
        ]);
        // Parametric panels carry the same sheet sizes as the DXF overlay.
        for (const [part, , width, height] of SHEETS) {
            const size = sheetSize(result, part);
            expect(size.width, part).toBeCloseTo(width, 2);
            expect(size.height, part).toBeCloseTo(height, 2);
        }
        const sizes = shoulderSizes(PARAMS);
        expect(sizes.base).toEqual({ length: 230, width: 220, height: 60 });
        expect(sizes.lid).toEqual({ length: 230, width: 220, height: 25 });
        expect(sizes.neck.long).toBeCloseTo(224.9, 6);
        expect(sizes.neck.short).toBeCloseTo(214.9, 6);
        expect(sizes.neck.height).toBe(83);
        expect(sizes.neck.turnIn).toBe(30);
    });

    it('regenerates with board thickness: rim and frame move, manufacture size stays', { timeout: 120000 }, () => {
        const defaultCut = generateDieline(PARAMS).cutPath;
        for (const t of [0.5, 1, 1.5, 2.5, 3, 4]) {
            const params = { ...PARAMS, ...withBoard(PARAMS, t, 'manufacture') };
            expect([params.length, params.width, params.depth]).toEqual([230, 220, 60]);
            const result = generateDieline(params);
            const sizes = shoulderSizes(params);
            expect(sizes.neck.long).toBeCloseTo(230 - 2 * t - 1.1, 6);
            expect(sizes.neck.short).toBeCloseTo(220 - 2 * t - 1.1, 6);
            // Base wrap: face 230.7, wall 60.3, rim t+0.5, turn-in 20 each side.
            expect(sheetSize(result, 'base').width).toBeCloseTo(230.7 + 2 * (60.3 + t + 0.5 + 20), 2);
            expect(sheetSize(result, 'base-board').width).toBeCloseTo(350, 2);
            expect(sheetSize(result, 'sleeve-a-board').width).toBeCloseTo(2 * (230 - 2 * t - 1.1 + 220 - 2 * t - 1.1) / 2, 2);
            expect(result.cutPath).not.toBe(defaultCut);
        }
    });

    it('follows a custom size and edited Details fields', () => {
        const params: BoxParams = {
            ...PARAMS, length: 180, width: 150, depth: 45,
            rigid: { boardThickness: 2, turnIn: 15, lidDepth: 20, shoulderHeight: 10 },
        };
        const result = generateDieline(params);
        const sizes = shoulderSizes(params);
        expect(sizes.base).toEqual({ length: 180, width: 150, height: 45 });
        expect(sizes.lid.height).toBe(20);
        expect(sizes.neck).toMatchObject({ height: 55, turnIn: 22.5 });
        expect(sizes.neck.long).toBeCloseTo(174.9, 6);
        expect(sheetSize(result, 'base-board').width).toBeCloseTo(180 + 90, 2);
        expect(sheetSize(result, 'lid-board').height).toBeCloseTo(150 + 40, 2);
    });

    it('is wired from the catalogue seed as a Manufacture template', () => {
        const seed: BoxParams = { ...PARAMS };
        delete seed.rigidCoreProfile;
        const selected = catalogueMeasurement(seed, 'deep-square-perfume-box');
        expect(selected?.material).toBe('wrap-paper');
        expect(selected?.params.rigidCoreProfile).toBe(36018007);
        expect(isManufactureTemplate(selected!.params, selected!.material)).toBe(true);
    });

    it('marks the Details sizes in blue on the sheets', () => {
        const marks = flapMarks(generateDieline(PARAMS), PARAMS, 'outside', null);
        expect(marks.map((m) => m.text)).toEqual([
            'Turn-in 20 mm', 'Lid depth 25 mm', 'Neck band 23 mm', 'Bleed 3 mm',
        ]);
        expect(marks.every((m) => m.reference)).toBe(true);
    });

    it('assembles in 3D: frame stands in the base, lid lifts off to open', () => {
        const result = generateDieline(PARAMS);
        const closed = buildAssembly(PARAMS.style, result, 1, 2);
        const open = buildAssembly(PARAMS.style, result, 0, 2);
        expect(closed.map((p) => p.key)).toEqual(['base', 'sleeve-a', 'sleeve-b', 'lid']);
        const top = (pieces: typeof closed, key: string) =>
            pieceWorldBounds(pieces.find((p) => p.key === key)!).max.y;
        const bottom = (pieces: typeof closed, key: string) =>
            pieceWorldBounds(pieces.find((p) => p.key === key)!).min.y;
        // Base 60.3 high on the ground; the 83 mm frame stands on its floor.
        expect(top(closed, 'base')).toBeCloseTo(60.3, 1);
        expect(top(closed, 'sleeve-a')).toBeGreaterThan(83);
        // Closed (Pacdora live), the lid rim sits a neck band (23) above
        // the base top with the chamfered frame showing between them;
        // open, it lifts clear by its own depth plus the standard extra.
        expect(bottom(closed, 'lid') - top(closed, 'base')).toBeCloseTo(23, 1);
        expect(top(closed, 'sleeve-a')).toBeGreaterThan(bottom(closed, 'lid'));
        expect(bottom(open, 'lid')).toBeGreaterThan(bottom(closed, 'lid') + 60);
        // Footprint stays the manufacture footprint (wrap face 230.7 × 220.7).
        const base = pieceWorldBounds(closed[0]);
        expect(base.max.x - base.min.x).toBeCloseTo(230.7, 1);
        expect(base.max.z - base.min.z).toBeCloseTo(220.7, 1);
    });
});
