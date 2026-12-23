import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { BoxParams } from '@/types/design';
import { dielineToDxf } from '../export/dxf';
import { buildPrintPdf } from '../export/pdf';
import { dielineToSvg } from '../export/svg';
import { buildAssembly } from '../three/assembly';
import { catalogueMeasurement, drawingForMaterial } from './catalogueMeasurements';
import { extractPart, generateDieline, newBoxParams } from './index';

const slug = 'boxes-with-lid-flower-types';
const seed: BoxParams = { style: 'flower-lid-base', length: 100.6, width: 100.6, depth: 100.6, thickness: 0.5, unit: 'mm', construction: 'folding' };
const fresh = newBoxParams(catalogueMeasurement(seed, slug)!.params);
const sheet = generateDieline(drawingForMaterial(fresh, 'white-350g'));

/** Cut bounds of the free Pacdora DXF reference (defaults, white-350g), parsed as text. */
function dxfCutBounds() {
    const text = readFileSync(new URL('../../fixtures/dielines/flower-lid-163020-100.6x100.6x100.6-white-350g-0.5mm-reference.dxf', import.meta.url), 'utf8');
    const lines = text.split(/\r?\n/);
    let layer = '';
    let inEntities = false;
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i + 1 < lines.length; i += 2) {
        const code = lines[i].trim();
        const value = lines[i + 1].trim();
        if (code === '2' && value === 'ENTITIES') inEntities = true;
        if (!inEntities) continue;
        if (code === '8') layer = value;
        if (layer !== 'cuts') continue;
        if (code === '10' || code === '11') xs.push(Number(value));
        if (code === '20' || code === '21') ys.push(Number(value));
        if (code === '40') {
            // Arc radius: extend the last centre by the radius on both axes (bounds only).
            const r = Number(value);
            xs.push(xs[xs.length - 1] - r, xs[xs.length - 1] + r);
            ys.push(ys[ys.length - 1] - r, ys[ys.length - 1] + r);
        }
    }
    return { width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
}

it('163020 design area matches the Pacdora DXF cut bounds at defaults', { timeout: 120_000 }, () => {
    const reference = dxfCutBounds();
    expect(reference.width).toBeCloseTo(818.8, 1);
    expect(reference.height).toBeCloseTo(497.0, 1);
    expect(sheet.overallSize.width).toBeCloseTo(reference.width, 1);
    expect(sheet.overallSize.height).toBeCloseTo(reference.height, 1);
    // Exact browser design areas at the five recorded thicknesses.
    for (const [t, w, h] of [[0.14, 819.52, 497.72], [0.26, 819.28, 497.48], [0.33, 819.14, 497.34], [0.42, 818.96, 497.16], [0.5, 818.8, 497.0]] as const) {
        const result = generateDieline({ ...fresh, thickness: t });
        expect(result.overallSize.width).toBeCloseTo(w, 2);
        expect(result.overallSize.height).toBeCloseTo(h, 2);
    }
    expect(sheet.sizes!.inner).toEqual({ length: 100, width: 100, depth: 100 });
    expect(sheet.sizes!.outer.length).toBeCloseTo(106, 5);
});

it('163020 exports SVG, DXF and PDF with cut/crease layers, per part too', { timeout: 120_000 }, async () => {
    const svg = dielineToSvg(sheet, { params: fresh });
    expect(svg).toContain(sheet.cutPath);
    expect(svg).toContain('Crease');
    expect(sheet.creasePaths.length).toBeGreaterThan(20);
    const dxf = dielineToDxf(sheet);
    expect(dxf).toContain('CUT');
    expect(dxf).toContain('FOLD');
    expect(dxf).toContain('BLEED');
    const lidDxf = dielineToDxf(extractPart(sheet, 'lid'));
    expect(lidDxf).toContain('CUT');
    const bytes = await buildPrintPdf([{ name: 'Outside', result: sheet, artwork: null }], { title: 'Flower lid', params: fresh });
    expect(new TextDecoder('latin1').decode(bytes.slice(0, 5))).toBe('%PDF-');
    expect(new TextDecoder('latin1').decode(bytes)).toContain('/Separation /Crease');
});

it('163020 3D assembly folds petals over the base at open, partial and shut', { timeout: 120_000 }, () => {
    for (const progress of [0, 0.5, 1]) {
        const pieces = buildAssembly('flower-lid-base', sheet, progress, fresh.thickness);
        expect(pieces.map((p) => p.key).sort()).toEqual(['base', 'lid']);
        for (const piece of pieces) {
            expect(Number.isFinite(piece.fold)).toBe(true);
            expect(piece.position.every(Number.isFinite)).toBe(true);
        }
    }
});
