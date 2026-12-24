import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compareDielineDxf } from '../../../../scripts/compare-dieline-dxf.mjs';
import type { BoxParams } from '../../types/design';
import { PDFDocument } from 'pdf-lib';
import { dielineToDxf } from '../export/dxf';
import { buildPrintPdf } from '../export/pdf';
import { dielineToSvg } from '../export/svg';
import { boxStock } from '../three/boxStock';
import { foldedBounds } from '../three/foldShape';
import { thicknessRange } from '../three/materials';
import { pickBasicDimensions } from '../../components/editor/dielineAnnotations';
import { flapMarks } from '../../components/editor/flapAnnotations';
import { catalogueCaliper, catalogueMeasurement, isManufactureTemplate } from './catalogueMeasurements';
import { bounds } from './geometry';
import { flapFields, flapGroups, generateDieline, isStyleSupported, validateParams } from './index';
import {
    FLIP_TOP_RECTANGLE_150083_DEFAULTS,
    flipTopRectangle150083FlapSpecs,
    generateFlipTopRectangle150083,
} from './styles/flip-top-rectangle-150083';

/**
 * Pacdora 150083 flip top rectangle box, rebuilt from its DXFs at the
 * factory default (Manufacture 150 x 150 x 80 mm, 350g white, t = 0.5,
 * bleed 3) and on corrugated N (t = 1) / F (t = 1.2), both 310 x 488 mm
 * cut with 5 mm bleed; E and above are greyed on Pacdora. The DXF
 * comparisons below are the measured evidence; edited thicknesses between
 * the measured points, other paper grades and custom-size proportions
 * are unverified.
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

    it.each([
        ['corrugated-n', 1, 'flip-top-rectangle-150083-150x150x80-corrugated-n-1mm-reference.dxf'],
        ['corrugated-f', 1.2, 'flip-top-rectangle-150083-150x150x80-corrugated-f-1.2mm-reference.dxf'],
    ])('matches the Pacdora %s DXF cut, crease and bleed edge-to-edge', { timeout: 60000 }, (_slug, t, fixture) => {
        const params = { ...seed, thickness: t, construction: 'corrugated' as const };
        const sheet = generateDieline(params);
        expect(sheet.overallSize).toEqual({ width: 310, height: 488 });
        expect(sheet.bleed).toBe(5);
        const report = compareDielineDxf(
            readFileSync(`resources/js/fixtures/dielines/${fixture}`, 'utf8'),
            dielineToDxf(sheet),
            0.02,
        );
        expect(report.layers).toMatchObject({
            cut: { status: 'sampled match' },
            crease: { status: 'sampled match' },
            bleed: { status: 'sampled match' },
        });
        // Flap Details follow the measured corrugated sheet.
        const fields = flapFields(params);
        expect(fields.lidFlap.value).toBe(27);
        expect(fields.innerWall.value).toBe(25.5);
        expect(fields.tuck.value).toBe(27);
        expect(fields.wing.value).toBe(28);
        expect(fields.bleed.value).toBe(5);
    });

    it('exports carry the corrugated design area (SVG/DXF/PDF)', { timeout: 60000 }, async () => {
        const params = { ...seed, thickness: 1.2, construction: 'corrugated' as const };
        const sheet = generateDieline(params);
        const svg = dielineToSvg(sheet, { params });
        expect(svg).toContain('width="346mm" height="524mm"'); // 310x488 + 18mm margins
        expect(svg).toContain('310 mm');
        expect(svg).toContain('488 mm');
        const doc = await PDFDocument.load(
            await buildPrintPdf([{ name: 'Outside', result: sheet, artwork: null }], { title: '150083 F', params }),
        );
        const pt = 72 / 25.4;
        expect(doc.getPage(0).getTrimBox()).toMatchObject({ width: 310 * pt, height: 488 * pt });
        expect(doc.getPage(0).getBleedBox().width).toBeCloseTo(320 * pt, 3); // +5mm bleed a side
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
        const thick = generateFlipTopRectangle150083({ ...seed, thickness: 1.2, construction: 'corrugated' });
        expect(thick.cutPath).not.toBe(base.cutPath);
        expect(thick.bleed).toBe(5);
        expect(thick.overallSize).toEqual({ width: 310, height: 488 });
        // Edited thickness inside a flute range moves the slit/chamfers
        // (interpolated between the measured N/F sheets, unverified).
        const nThin = generateFlipTopRectangle150083({ ...seed, thickness: 0.8, construction: 'corrugated' });
        const nFull = generateFlipTopRectangle150083({ ...seed, thickness: 1, construction: 'corrugated' });
        const fMid = generateFlipTopRectangle150083({ ...seed, thickness: 1.1, construction: 'corrugated' });
        expect(nThin.cutPath).not.toBe(nFull.cutPath);
        expect(fMid.cutPath).not.toBe(nFull.cutPath);
        expect(fMid.cutPath).not.toBe(thick.cutPath);
        expect(nThin.overallSize.height).toBeCloseTo(487.8, 6);
        expect(nFull.overallSize.height).toBe(488);
        expect(fMid.overallSize.height).toBe(488);
        const bigger = generateFlipTopRectangle150083({ ...seed, length: 200, width: 120, depth: 60 });
        expect(bigger.overallSize).toEqual({ width: 320, height: 380.5 }); // tuck round(60/3) = 20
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

    it('only N/F/custom corrugated are on; E and above are greyed', () => {
        expect(boxStock(seed, 'white-350g')).toBe('on');
        expect(boxStock(seed, 'kraft-120g')).toBe('greyed');
        for (const slug of ['corrugated-n', 'corrugated-f', 'corrugated-custom']) {
            expect(boxStock(seed, slug), slug).toBe('on');
        }
        for (const slug of ['corrugated-e', 'corrugated-b', 'corrugated-c', 'corrugated-be', 'corrugated-a',
            'corrugated-bb', 'corrugated-bc', 'corrugated-ab', 'corrugated-ac', 'corrugated-aa']) {
            expect(boxStock(seed, slug), slug).toBe('greyed');
        }
        expect(catalogueCaliper(seed, 'corrugated-n')).toBe(1);
        expect(catalogueCaliper(seed, 'corrugated-f')).toBe(1.2);
        expect(thicknessRange(seed, 'corrugated-n')).toEqual({ min: 0.8, max: 1, fixed: false });
        expect(thicknessRange(seed, 'corrugated-f')).toEqual({ min: 1, max: 1.2, fixed: false });
        expect(thicknessRange(seed, 'corrugated-custom')).toEqual({ min: 0.8, max: 1.2, fixed: false });
        expect(thicknessRange(seed, 'white-custom')).toEqual({ min: 0.2, max: 0.8, fixed: false });
    });

    it('corrugated 3D folds open and shut; labels and inside dimensions follow', { timeout: 60000 }, () => {
        const params = { ...seed, thickness: 1.2, construction: 'corrugated' as const };
        const r = generateFlipTopRectangle150083(params);
        const sizeAt = (progress: number) => {
            const b = foldedBounds(r.panels, progress);
            return [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z].sort((x, y) => x - y);
        };
        const flat = sizeAt(0);
        expect(flat[2]).toBeCloseTo(488, 0); // open flat sheet
        expect(flat[1]).toBeCloseTo(310, 0);
        const closed = sizeAt(1);
        expect(closed[0]).toBeGreaterThan(80);
        expect(closed[0]).toBeLessThan(84); // wall depth + lid/board offsets
        expect(closed[1]).toBeCloseTo(151, 0); // lid width L + 2a
        expect(closed[2]).toBeCloseTo(152, 0); // W + hinge c + tuck wrap c
        expect(sizeAt(0.5).every(Number.isFinite)).toBe(true);
        // Blue flap labels carry the corrugated values; inside arrows L/W/D.
        const marks = flapMarks(r, params, 'outside', null);
        expect(marks.map((m) => `${m.key}:${m.text}`)).toEqual(expect.arrayContaining(['lidFlap:27', 'tuck:27', 'bleed:5']));
        const focused = flapMarks(r, params, 'outside', 'lidFlap');
        expect(focused.map((m) => `${m.key}:${m.text}`)).toContain('innerWall:25.5');
        expect(pickBasicDimensions(r, 'outside', params).map((d) => d.valueMm)).toEqual([150, 150, 80]);
    });

    // Pacdora parametric DXFs (2026-12-24): flaps are integer-mm roundings
    // and dimension-dependent (tab splits in two at W = 225), not a uniform
    // scale of the 150 sheet. F = tuck wing width.
    it.each([
        // L, W, D, overall W, overall H, flap (lid/tuck), wing F, gusset diag, radius, tab, tabs
        [90, 90, 48, 186, 292.5, 16, 16.5, 23, 5, 34, 1, 'flip-top-rectangle-150083-90x90x48-reference.dxf'],
        [150, 150, 80, 310, 487.5, 27, 27.5, 38, 9, 58, 1, 'flip-top-rectangle-150083-150x150x80-white-350g-0.5mm-reference.dxf'],
        [225, 225, 120, 465, 730.5, 40, 40.5, 57, 13, 43, 2, 'flip-top-rectangle-150083-225x225x120-reference.dxf'],
    ])('matches the Pacdora DXF at %ix%ix%i (cut, crease, bleed)', { timeout: 60000 },
        (length, width, depth, overallW, overallH, flap, wing, diag, radius, tab, tabCount, fixture) => {
            const params = { ...seed, length, width, depth };
            const sheet = generateDieline(params);
            expect(sheet.overallSize).toEqual({ width: overallW, height: overallH });
            expect(sheet.bleed).toBe(3);
            const report = compareDielineDxf(
                readFileSync(`resources/js/fixtures/dielines/${fixture}`, 'utf8'),
                dielineToDxf(sheet),
                0.02,
            );
            expect(report.layers).toMatchObject({
                cut: { status: 'sampled match' },
                crease: { status: 'sampled match' },
                bleed: { status: 'sampled match' },
            });
            const fields = flapFields(params);
            expect(fields.lidFlap.value).toBe(flap);
            expect(fields.tuck.value).toBe(flap);
            expect(fields.wing.value).toBe(wing);
            expect(fields.cornerFlap.value).toBeCloseTo(diag / Math.SQRT2, 1);
            expect(fields.cornerRadius.value).toBe(radius);
            expect(fields.slotLength.value).toBe(tab);
            expect(flipTopRectangle150083FlapSpecs(params).innerWall[0]).toBe(flap - 0.75);
            // One slit/tab per side at 90/150, two per side at 225.
            const side = sheet.panels.find((p) => p.id === 'lid-side-left')!;
            expect(side.hingeGaps).toHaveLength(tabCount);
            const marks = flapMarks(sheet, params, 'outside', 'lidFlap');
            expect(marks.map((m) => `${m.key}:${m.text}`)).toContain(`slotLength:${tab}`);
        });

    it('window option cuts the lid', () => {
        const r = generateFlipTopRectangle150083({ ...seed, options: { window: true } });
        expect(r.panels.find((p) => p.id === 'lid')!.holes).toHaveLength(1);
    });
});
