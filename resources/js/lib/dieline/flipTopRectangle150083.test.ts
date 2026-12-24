import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compareDielineDxf } from '../../../../scripts/compare-dieline-dxf.mjs';
import type { BoxParams } from '../../types/design';
import { dielineToDxf } from '../export/dxf';
import { boxStock } from '../three/boxStock';
import { foldedBounds } from '../three/foldShape';
import { thicknessRange } from '../three/materials';
import { catalogueMeasurement, isManufactureTemplate } from './catalogueMeasurements';
import { bounds } from './geometry';
import { flapFields, flapGroups, generateDieline, isStyleSupported, validateParams } from './index';
import {
    FLIP_TOP_RECTANGLE_150083_DEFAULTS,
    flipTopRectangle150083FlapSpecs,
    generateFlipTopRectangle150083,
} from './styles/flip-top-rectangle-150083';

/**
 * Pacdora 150083 flip top rectangle box, rebuilt from its DXF at the factory
 * default (Manufacture 150 x 150 x 80 mm, 350g white, t = 0.5, bleed 3).
 * The DXF comparison below is the measured evidence; per-grade/flute
 * geometry, greyed grades and custom-size proportions are unverified.
 */
const seed: BoxParams = {
    style: 'flip-top-rectangle-150083',
    length: FLIP_TOP_RECTANGLE_150083_DEFAULTS.length,
    width: FLIP_TOP_RECTANGLE_150083_DEFAULTS.width,
    depth: FLIP_TOP_RECTANGLE_150083_DEFAULTS.depth,
    thickness: FLIP_TOP_RECTANGLE_150083_DEFAULTS.thickness,
    unit: 'mm',
    construction: 'folding',
};

describe('150083 flip top rectangle (DXF default)', () => {
    it('matches the Pacdora DXF cut, crease and bleed edge-to-edge', { timeout: 60000 }, () => {
        const sheet = generateDieline(seed);
        const report = compareDielineDxf(
            readFileSync('resources/js/fixtures/dielines/flip-top-rectangle-150083-150x150x80-white-350g-0.5mm-reference.dxf', 'utf8'),
            dielineToDxf(sheet),
            0.02,
        );
        expect(report.layers).toMatchObject({
            cut: { status: 'sampled match' },
            crease: { status: 'sampled match' },
            bleed: { status: 'sampled match' },
        });
    });

    it('has the DXF overall size, bleed and panel layout', { timeout: 60000 }, () => {
        const r = generateFlipTopRectangle150083(seed);
        expect(r.overallSize).toEqual({ width: 310, height: 487.5 });
        expect(r.bleed).toBe(3);
        expect(r.dxfBleed).toBe(true);
        const panel = (id: string) => r.panels.find((p) => p.id === id)!;
        expect(bounds([panel('base').polygon])).toMatchObject({ width: 150, height: 150 });
        expect(bounds([panel('front').polygon]).height).toBe(80);
        expect(bounds([panel('lid').polygon]).width).toBe(151);
        expect(bounds([panel('tuck').polygon]).height).toBe(27);
        expect(bounds([panel('lid-side-left').polygon]).width).toBe(28);
        expect(bounds([panel('lid-return-left').polygon]).width).toBe(28.5);
        const gusset = panel('gusset-front-left');
        expect(bounds([gusset.polygon]).width).toBeCloseTo(19 * Math.SQRT2, 2);
        const diag = gusset.creases![0];
        expect(Math.hypot(diag.b.x - diag.a.x, diag.b.y - diag.a.y)).toBeCloseTo(38, 2);
        expect(r.panels.filter((p) => !p.parentId).map((p) => p.id)).toEqual(['base']);
        for (const p of r.panels) {
            if (p.parentId) expect(r.panels.some((q) => q.id === p.parentId)).toBe(true);
        }
        expect(panel('lid').foldAngle).toBe(90);
        expect(panel('lid-return-left').foldAngle).toBe(180);
        expect(panel('tuck').foldStage).toEqual([0.88, 1]);
        // Closed 3D: tray footprint plus lid/tuck wrap, wall height plus lid.
        const closed = foldedBounds(r.panels, 1);
        const size = [closed.max.x - closed.min.x, closed.max.y - closed.min.y, closed.max.z - closed.min.z].sort((a, b) => a - b);
        expect(size[0]).toBeCloseTo(81.5, 0); // wall 80 + lid/board fold-plane offsets
        expect(size[1]).toBeCloseTo(151, 0);
        expect(size[2]).toBeCloseTo(151, 0);
    });

    it('is registered, catalogued at the factory preset and Manufacture-sized', () => {
        expect(isStyleSupported(seed.style)).toBe(true);
        expect(validateParams(seed)).toEqual([]);
        const preset = catalogueMeasurement(seed, 'flip-top-rectangle-150083')!;
        expect(preset.material).toBe('white-350g');
        expect(preset.params).toMatchObject({ length: 150, width: 150, depth: 80, thickness: 0.5 });
        expect(isManufactureTemplate(seed)).toBe(true);
        expect(generateDieline(seed).sizes?.knife).toEqual({ length: 150, width: 150, depth: 80 });
    });

    it('every Flap Details field moves the dieline', { timeout: 60000 }, () => {
        const base = generateFlipTopRectangle150083(seed);
        expect(flapGroups(seed).map((g) => g.key)).toEqual(['cornerFlap', 'lidFlap', 'tuck', 'bleed']);
        const fields = flapFields(seed);
        expect(fields.cornerFlap.value).toBeCloseTo(19 * Math.SQRT2, 1);
        expect(fields.lidFlap.value).toBe(27);
        expect(fields.tuck.value).toBe(27);
        expect(fields.bleed.value).toBe(3);
        for (const key of ['cornerFlap', 'cornerRadius', 'lidFlap', 'innerWall', 'slotLength', 'tuck', 'wing', 'bleed'] as const) {
            const changed = generateFlipTopRectangle150083({
                ...seed,
                flapSizes: { [key]: fields[key].value + (key === 'cornerRadius' ? -3 : 4) },
            });
            expect(changed.cutPath !== base.cutPath || changed.bleedPath !== base.bleedPath, `${key} should move geometry`).toBe(true);
        }
        expect(flipTopRectangle150083FlapSpecs(seed).bleed).toEqual([3, 0, 10]);
        expect(generateFlipTopRectangle150083({ ...seed, flapSizes: { bleed: 99 } }).bleed).toBe(10);
    });

    it('thickness and custom sizes move the sheet; bleed follows the stock family', { timeout: 60000 }, () => {
        const base = generateFlipTopRectangle150083(seed);
        const thick = generateFlipTopRectangle150083({ ...seed, thickness: 1.5, construction: 'corrugated' });
        expect(thick.cutPath).not.toBe(base.cutPath);
        expect(thick.bleed).toBe(5);
        expect(thick.overallSize.height).toBe(488.5);
        const bigger = generateFlipTopRectangle150083({ ...seed, length: 200, width: 120, depth: 60 });
        expect(bigger.overallSize).toEqual({ width: 320, height: 380.75 });
        const inch = generateFlipTopRectangle150083({
            ...seed,
            length: 150 / 25.4,
            width: 150 / 25.4,
            depth: 80 / 25.4,
            thickness: 0.5 / 25.4,
            unit: 'in',
        });
        expect(inch.overallSize.width).toBeCloseTo(310, 4);
        expect(inch.overallSize.height).toBeCloseTo(487.5, 4);
    });

    it('materials follow the closest flip-top pattern (greyed list unverified)', () => {
        expect(boxStock(seed, 'white-350g')).toBe('on');
        expect(boxStock(seed, 'kraft-120g')).toBe('greyed');
        expect(boxStock(seed, 'corrugated-e')).toBe('on');
        expect(boxStock(seed, 'corrugated-a')).toBe('on');
        expect(boxStock(seed, 'corrugated-bb')).toBe('none');
        expect(thicknessRange(seed, 'corrugated-b')).toEqual({ min: 2.5, max: 3, fixed: false });
        expect(thicknessRange(seed, 'white-custom')).toEqual({ min: 0.2, max: 0.8, fixed: false });
    });

    it('window option cuts the lid', () => {
        const r = generateFlipTopRectangle150083({ ...seed, options: { window: true } });
        expect(r.panels.find((p) => p.id === 'lid')!.holes).toHaveLength(1);
    });
});
