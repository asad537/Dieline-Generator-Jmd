import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { BoxParams } from '../../types/design';
import { buildOverallDimensionSpecs, pickBasicDimensions } from '../../components/editor/dielineAnnotations';
import { flapMarks } from '../../components/editor/flapAnnotations';
import { formatSheetStatSize } from '../../components/editor/sheetStatSize';
import { dielineToDxf } from '../export/dxf';
import { buildPrintPdf } from '../export/pdf';
import { dielineToSvg } from '../export/svg';
import { buildAssembly } from '../three/assembly';
import { catalogueMeasurement, isManufactureTemplate } from './catalogueMeasurements';
import { editorDxf, sampleSvg } from './editorSvgReference';
import { flapFields, flapGroups, flapLabel } from './flaps';
import { bounds } from './geometry';
import { extractPart, generateDieline, withBoard } from './index';
import reference from './reference/rigid-36601008-editor.json';

const comparator = '../../../../scripts/compare-dieline-dxf.mjs';
const { compareDielineDxf } = await import(comparator);

/**
 * Pacdora 36601008 Hand cream box with lid (not 366010), from its DXF at
 * 180 x 120 x 55 mm, 2 mm greyboard
 * (fixtures/dielines/hand-cream-lid-36601008-180x120x55-greyboard-2mm-reference.dxf).
 * Four sheets: base board 290x230, base wrap 330.95x270.95,
 * lid board 299.8x239.8, lid wrap 340.75x280.76; bleed 3 mm on wraps only.
 */
const seed: BoxParams = {
    style: 'rigid-lid-base', length: 180, width: 120, depth: 55, thickness: 2,
    unit: 'mm', construction: 'rigid',
    rigid: { boardThickness: 2, turnIn: 15, lidClearance: 1.4 },
};
const fresh = catalogueMeasurement(seed, 'hand-cream-box-with-lid')!.params;
const result = generateDieline(fresh);
const SHEETS = [
    ['base-board', 290, 230],
    ['base', 330.95, 270.95],
    ['lid-board', 299.8, 239.8],
    ['lid', 340.75, 280.76],
] as const;

describe('Pacdora 36601008 hand cream box with lid', () => {
    it('routes only the fresh seed to its own profile, distinct from 366010', { timeout: 60_000 }, () => {
        expect(fresh.rigidCoreProfile).toBe(36601008);
        expect(catalogueMeasurement(seed, 'hand-cream-box-with-lid')?.material).toBe('wrap-paper');
        expect(isManufactureTemplate(fresh)).toBe(true);
        expect(catalogueMeasurement({ ...seed, width: 100, depth: 40 }, 'hand-cream-box-with-lid')).toBeUndefined();
        expect(catalogueMeasurement(seed, 'luxury-box-with-lid')).toBeUndefined();
        const fixture = readFileSync(new URL('../../fixtures/dielines/hand-cream-lid-36601008-180x120x55-greyboard-2mm-reference.dxf', import.meta.url), 'utf8');
        for (const layer of ['cuts', 'folds', 'bleeds']) expect(fixture).toContain(layer);
    });

    it('lays out four named sheets at the DXF sizes', { timeout: 60_000 }, () => {
        expect(result.parts).toEqual(['base-board', 'base', 'lid-board', 'lid']);
        expect(result.sheetLabels?.map((l) => l.text)).toEqual([
            'Hard board paper of bottom box', 'Wrapping paper of bottom box',
            'Hard board paper of top box', 'Wrapping paper of top box',
        ]);
        for (const [part, w, h] of SHEETS) {
            const sheet = extractPart(result, part);
            expect(sheet.overallSize.width, part).toBeCloseTo(w, 2);
            expect(sheet.overallSize.height, part).toBeCloseTo(h, 2);
            expect(formatSheetStatSize('hand-cream-box-with-lid', sheet.overallSize)).toBe(`${w} × ${h}`);
            // Large overall dimension lines carry the same figures.
            expect(buildOverallDimensionSpecs(sheet).map((d) => +d.valueMm.toFixed(2))).toEqual([w, h]);
        }
        expect(result.bleed).toBe(3);
        expect(result.dxfBleed).toBe(true);
    });

    it('matches the DXF cut, crease and bleed two-way at 0.02 mm on every sheet', { timeout: 60_000 }, () => {
        const sheets = reference['2'] as Record<string, { cut: string; folds: string; bleed: string }>;
        for (const [part] of SHEETS) {
            const ref = sheets[part];
            const folds = ref.folds ? ref.folds.split(' ').map((s) => s.split(',').map(Number)) : [];
            const pair = compareDielineDxf(
                editorDxf(sampleSvg(ref.cut), folds, ref.bleed ? sampleSvg(ref.bleed) : [], 3),
                dielineToDxf(extractPart(result, part)), 0.02,
            );
            for (const name of ['cut', 'crease', 'bleed']) {
                const absent = name === 'bleed' && part.endsWith('-board');
                expect(pair.layers[name].status, `${part} ${name}`).toBe(absent ? 'absent in both; not checked' : 'sampled match');
            }
        }
    });

    it('draws the measured panels parametrically too (no overlay)', { timeout: 60_000 }, () => {
        const plain = generateDieline({ ...fresh, rigidCoreProfile: undefined });
        const size = (id: string) => {
            const b = bounds([plain.panels.find((p) => p.id === id)!.polygon]);
            return [+b.width.toFixed(2), +b.height.toFixed(2)];
        };
        expect(size('base-board-floor')).toEqual([180, 120]);
        expect(size('base-board-back')).toEqual([184, 55]);
        expect(size('base-bottom')).toEqual([184.15, 124.15]);
        expect(size('lid-board-top')).toEqual([185.8, 125.8]);
        expect(size('lid-board-back')).toEqual([189.8, 57]);
        expect(size('lid-top')).toEqual([189.95, 129.95]); // +0.01 face width is on the measured profile
        for (const [part, w, h] of SHEETS) {
            const sheet = extractPart(plain, part);
            expect([+sheet.overallSize.width.toFixed(2), +sheet.overallSize.height.toFixed(2)], part)
                .toEqual([w, part === 'lid' ? 280.75 : h]);
        }
    });

    it('marks 180 x 120 x 55 inside the base board panels', { timeout: 60_000 }, () => {
        expect(pickBasicDimensions(result, 'outside', fresh).map((d) => +d.valueMm.toFixed(2))).toEqual([180, 120, 55]);
    });

    it('regenerates on edited board thickness, thinner and thicker', { timeout: 60_000 }, () => {
        for (const [t, lidTop, baseBack] of [[1.5, 184.8, 183], [2.5, 186.8, 185], [3, 187.8, 186]] as const) {
            const p = { ...fresh, ...withBoard(fresh, t) };
            const box = generateDieline(p);
            const top = bounds([box.panels.find((q) => q.id === 'lid-board-top')!.polygon]);
            const back = bounds([box.panels.find((q) => q.id === 'base-board-back')!.polygon]);
            const floor = bounds([box.panels.find((q) => q.id === 'base-board-floor')!.polygon]);
            expect(+top.width.toFixed(2), `t=${t}`).toBe(lidTop);
            expect(+back.width.toFixed(2), `t=${t}`).toBe(baseBack);
            expect([floor.width, floor.height]).toEqual([180, 120]);
            expect(box.cutPath).not.toBe(result.cutPath);
            expect(extractPart(box, 'lid').bleedPath).not.toBe('');
            expect(extractPart(box, 'lid-board').bleedPath).toBe('');
        }
    });

    it('exposes Flap Details with blue labels, and edits move the wrap', { timeout: 60_000 }, () => {
        expect(flapGroups(fresh).map((g) => g.label)).toEqual(['Wrap turn-in', 'Bleed']);
        const fields = flapFields(fresh);
        expect([fields.handCreamTurnIn.value, fields.handCreamEar.value, fields.bleed.value]).toEqual([15, 15, 3]);
        expect(flapLabel(fresh, 'handCreamEar')).toBe('Wrap turn-in: Corner ear width');
        for (const side of ['outside', 'inside'] as const) {
            const marks = flapMarks(result, fresh, side, null);
            expect(marks.map((m) => [m.key, m.text])).toEqual([['handCreamTurnIn', '15'], ['bleed', '3']]);
            expect(marks.every((m) => m.reference)).toBe(true); // plain blue, no chip
            const focused = flapMarks(result, fresh, side, 'handCreamTurnIn');
            expect(focused.map((m) => [m.key, m.text])).toEqual([['handCreamTurnIn', '15'], ['handCreamEar', '15']]);
            for (const m of focused) {
                const len = Math.hypot(m.line!.b.x - m.line!.a.x, m.line!.b.y - m.line!.a.y);
                expect(len, m.key).toBeCloseTo(15, 2);
            }
        }
        const edited = generateDieline({ ...fresh, flapSizes: { handCreamTurnIn: 20, handCreamEar: 20, bleed: 5 } });
        const base = extractPart(edited, 'base');
        expect(+base.overallSize.width.toFixed(2)).toBe(340.95);
        expect(+base.overallSize.height.toFixed(2)).toBe(280.95);
        expect(edited.bleed).toBe(5);
        expect(base.bleedPath).not.toBe(extractPart(result, 'base').bleedPath);
        expect(flapFields({ ...fresh, flapSizes: { handCreamTurnIn: 20 } }).handCreamTurnIn.value).toBe(20);
    });

    it('lifts the lid open and closes it over the base in 3D', { timeout: 60_000 }, () => {
        const states = [0, 0.5, 1].map((p) => buildAssembly(fresh.style, result, p, 2));
        const bases = states.map((s) => s.find((i) => i.key === 'base')!);
        const lids = states.map((s) => s.find((i) => i.key === 'lid')!);
        expect(bases.every((b) => b.position.join() === bases[0].position.join())).toBe(true);
        // Pacdora live: mid-slider the lid has lifted off clear (same
        // height as open); it descends only near the closed end.
        expect(lids[1].position[1]).toBeCloseTo(lids[0].position[1], 6);
        expect(lids[1].position[1]).toBeGreaterThan(lids[2].position[1]);
        const descending = buildAssembly(fresh.style, result, 0.85, 2).find((i) => i.key === 'lid')!;
        expect(descending.position[1]).toBeLessThan(lids[0].position[1]);
        expect(descending.position[1]).toBeGreaterThan(lids[2].position[1]);
        expect(lids.every((l) => l.skin === 'outside')).toBe(true);
    });

    it('exports SVG, DXF and PDF at the sheet sizes', { timeout: 60_000 }, async () => {
        for (const [part, w, h] of SHEETS) {
            const sheet = extractPart(result, part);
            const svg = dielineToSvg(sheet);
            expect(svg, part).toContain(`>${w} mm</text>`);
            expect(svg, part).toContain(`>${h} mm</text>`);
            const dxf = dielineToDxf(sheet);
            expect(dxf).toContain('CUT');
            expect(dxf).toContain('FOLD');
            expect(dxf.includes('BLEED'), part).toBe(!part.endsWith('-board'));
        }
        const sheets = result.parts!.map((part) => ({ name: part, result: extractPart(result, part), artwork: null }));
        const pdf = await buildPrintPdf(sheets, { title: 'Hand Cream Box with Lid', params: fresh });
        expect(new TextDecoder('latin1').decode(pdf.slice(0, 5))).toBe('%PDF-');
    });

    it('resizes parametrically away from the measured preset', { timeout: 60_000 }, () => {
        const bigger = generateDieline({ ...fresh, length: 200, width: 140, depth: 60 });
        const floor = bounds([bigger.panels.find((p) => p.id === 'base-board-floor')!.polygon]);
        expect([floor.width, floor.height]).toEqual([200, 140]);
        expect(bigger.cutPath).not.toBe(result.cutPath);
    });
});
