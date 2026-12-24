import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compareDielineDxf } from '../../../../scripts/compare-dieline-dxf.mjs';
import { boxFlapPlaces } from '../../components/editor/boxFlapPlaces';
import type { BoxParams } from '../../types/design';
import { dielineToDxf } from '../export/dxf';
import { dielineToSvg } from '../export/svg';
import { buildAssembly } from '../three/assembly';
import { boxStock } from '../three/boxStock';
import { foldedBounds } from '../three/foldShape';
import { buildFoldTree, panelMatrices, styleOrientation, toWorld } from '../three/foldTree';
import { catalogueMeasurement } from './catalogueMeasurements';
import { flapFields, flapGroups } from './flaps';
import { bounds, centroid } from './geometry';
import { generateDieline } from './index';
import { generateFlipTopHandle } from './styles/flip-top-handle';

// Pacdora 156200 default: 305 × 205.5 × 100.5 mm, E-flute 1.5 mm.
const params: BoxParams = {
    style: 'flip-top-handle', construction: 'corrugated', length: 305, width: 205.5,
    depth: 100.5, thickness: 1.5, unit: 'mm', flapSizes: { standard: true },
};

describe('flip top box with handle 156200', () => {
    it('matches the Pacdora DXF cut, crease and bleed layers both ways', { timeout: 30000 }, () => {
        const sheet = generateDieline(params);
        const report = compareDielineDxf(
            readFileSync('resources/js/fixtures/dielines/flip-top-handle-156200-305x205.5x100.5-e-flute-1.5mm-reference.dxf', 'utf8'),
            dielineToDxf(sheet),
            0.02,
        );
        expect(report.layers).toMatchObject({
            cut: { status: 'sampled match' },
            crease: { status: 'sampled match' },
            bleed: { status: 'sampled match' },
        });
        expect(sheet.overallSize).toEqual({ width: 566, height: 842.5 });
        expect(sheet.creasePaths).toHaveLength(24);
    });

    it('opens from the catalogue preset at the measured size and stock', () => {
        const preset = catalogueMeasurement(
            { ...params, flapSizes: undefined }, 'flip-top-box-with-handle-156200',
        )!;
        expect(preset.material).toBe('corrugated-e');
        expect(preset.params).toMatchObject({ length: 305, width: 205.5, depth: 100.5, thickness: 1.5 });
        const base = bounds([generateDieline(preset.params).panels.find((p) => p.id === 'base')!.polygon]);
        expect(base.width).toBeCloseTo(305);
        expect(base.height).toBeCloseTo(205.5);
    });

    it('shows the flap Details with blue-label arrows on their features', () => {
        const result = generateFlipTopHandle(params);
        const places = boxFlapPlaces(result, params, 4, () => 2);
        const fields = flapFields(params);
        expect(flapGroups(params).map((g) => g.label)).toContain('Handle');
        for (const key of ['handleWidth', 'handleHeight', 'hangHoleWidth', 'hangHoleHeight', 'slotHeight',
            'tuck', 'lidTabWidth', 'cornerFlap', 'dust', 'innerWall', 'bleed'] as const) {
            const line = places[key]!()!.line!;
            expect(Math.hypot(line.b.x - line.a.x, line.b.y - line.a.y), key).toBeCloseTo(fields[key].value, 1);
        }
        expect(fields.handleWidth.value).toBe(160);
        expect(fields.bleed.value).toBe(5);
    });

    it.each([
        ['handleWidth', 140], ['handleHeight', 90], ['hangHoleWidth', 100], ['hangHoleHeight', 36],
        ['slotHeight', 8], ['tuck', 30], ['lidTabWidth', 60], ['cornerFlap', 70], ['dust', 25], ['innerWall', 85],
    ] as const)('regenerates the cut when %s changes', (key, value) => {
        const changed = generateFlipTopHandle({ ...params, flapSizes: { standard: true, [key]: value } });
        expect(changed.cutPath).not.toBe(generateFlipTopHandle(params).cutPath);
    });

    it('regenerates on thickness decreased and increased, and on paper bleed', () => {
        const sheet = (thickness: number, stock?: string) =>
            generateFlipTopHandle({ ...params, thickness, measuredEditorStock: stock });
        expect(sheet(1.1).overallSize.height).not.toBeCloseTo(sheet(1.5).overallSize.height);
        expect(sheet(2).overallSize.height).toBeGreaterThan(sheet(1.5).overallSize.height);
        expect(sheet(0.5, 'white-350g').bleed).toBe(3);
        expect(sheet(1.5, 'corrugated-e').bleed).toBe(5);
        const noBleed = generateFlipTopHandle({ ...params, flapSizes: { standard: true, bleed: 0 } });
        expect(noBleed.bleedPath).toBe('');
        expect(dielineToDxf(noBleed)).not.toContain('\n8\nBLEED\n');
    });

    it('greys out stock like the similar flip-top boxes', () => {
        for (const slug of ['white-210g', 'white-400g', 'white-custom', 'kraft-190g', 'kraft-350g',
            'kraft-custom', 'art-200g', 'art-350g', 'art-custom',
            'corrugated-n', 'corrugated-f', 'corrugated-e', 'corrugated-b', 'corrugated-c',
            'corrugated-be', 'corrugated-a', 'corrugated-custom']) {
            expect(boxStock(params, slug), slug).toBe('on');
        }
        expect(boxStock(params, 'kraft-120g')).toBe('greyed');
        expect(boxStock(params, 'corrugated-bb')).toBe('none');
    });

    it('folds shut with the handle standing above the lid front', () => {
        const result = generateFlipTopHandle(params);
        const tree = buildFoldTree(result.panels);
        const at = (id: string, progress: number) => {
            const panel = result.panels.find((p) => p.id === id)!;
            return toWorld(centroid(panel.polygon)).applyMatrix4(panelMatrices(tree, progress).get(id)!);
        };
        expect(at('handle', 0).y).toBeCloseTo(0);
        expect(at('lid', 0).y).toBeCloseTo(0);
        // Closed: lid on top of the box, handle above the front wall top.
        expect(at('lid', 1).y).toBeGreaterThan(params.depth - 5);
        expect(at('handle', 1).y).toBeGreaterThan(params.depth);
        expect(at('front-inner', 1).y).toBeGreaterThan(0);
        expect(at('front-inner', 1).y).toBeLessThan(params.depth);
        const [piece] = buildAssembly(params.style, result, 1, params.thickness);
        const box = foldedBounds(piece.result.panels, piece.fold, piece.orientation);
        expect([box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z].every(Number.isFinite)).toBe(true);
    });

    it('exports SVG and DXF at the sheet size', () => {
        const sheet = generateDieline(params);
        expect(dielineToSvg(sheet)).toContain('566');
        const dxf = dielineToDxf(sheet);
        expect(dxf).toContain('\n8\nBLEED\n');
        expect(dxf).toContain('842.5');
    });

    it('matches Pacdora overall on every flute (DXFs 2026-12-24)', () => {
        // N/F/E/B/C/BE/A + custom(E thickness): 566 wide, heights below.
        for (const [thickness, height] of [[1, 843], [1.2, 842.8], [1.5, 842.5], [3, 843], [4, 845], [4, 845], [5, 846]] as const) {
            const sheet = generateFlipTopHandle({ ...params, thickness });
            expect(sheet.overallSize.width, `t${thickness}`).toBeCloseTo(566, 6);
            expect(sheet.overallSize.height, `t${thickness}`).toBeCloseTo(height, 6);
            expect(sheet.bleed).toBe(5);
            const flat = foldedBounds(sheet.panels, 0, styleOrientation(params.style));
            const closed = foldedBounds(sheet.panels, 1, styleOrientation(params.style));
            expect([flat, closed].every((b) => [b.min.x, b.max.x, b.min.y, b.max.y].every(Number.isFinite))).toBe(true);
        }
        for (const slug of ['corrugated-bb', 'corrugated-bc', 'corrugated-ab', 'corrugated-ac', 'corrugated-aa']) {
            expect(boxStock(params, slug), slug).not.toBe('on');
        }
    });
});
