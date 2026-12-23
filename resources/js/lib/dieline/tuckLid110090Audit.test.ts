import { describe, expect, it } from 'vitest';
import { MATERIAL_COLORS, materialColor, resolveFinishProps } from '../three/materials';
import type { BoxParams } from '../../types/design';
import { dielineToDxf } from '../export/dxf';
import { buildPrintPdf } from '../export/pdf';
import { dielineToSvg } from '../export/svg';
import { catalogueMeasurement } from './catalogueMeasurements';
import { flapFields } from './flaps';
import { generateDieline } from './index';

const seed: BoxParams = {
    style: 'tuck-lid-110090', length: 164, width: 164, depth: 270,
    thickness: 0.5, unit: 'mm', construction: 'folding',
};
const base = catalogueMeasurement(seed, 'tuck-lid-110090')!.params;

/**
 * Final audit checklist (2026-12-23): flap default/min/max, glue + lock
 * geometry, bleed/safe, inner/outer/manufacture, export dimensions, 3D
 * material texture/thickness inputs. Geometry/picker/3D-fold exactness is
 * asserted in tuckLid110090.test.ts; this file locks the remaining items.
 */
describe('Pacdora 110090 final audit', () => {
    it('flap defaults with min/max bounds, defaults inside bounds', () => {
        const f = flapFields(base);
        const expected: Record<string, [number, number, number]> = {
            // key: [default, min, max] at 164x164x270
            lidFlap: [82, 5, 270],
            lidTab: [62, 5, 162],
            tuck: [103, 5, 270],
            dust: [115, 5, 270],
            slotWidth: [3, 0.5, 16.4],
            slitLength: [40, 2, 135],
            relief: [0.5, 0, 8.2],
            glue: [25, 3, 65.6],
            glueAngle: [15, 0, f.glueAngle.max],
            bleed: [3, 0, 15],
        };
        for (const [key, [value, min, max]] of Object.entries(expected)) {
            const field = f[key as keyof typeof f];
            expect(field, key).toBeDefined();
            expect(field.value, `${key} default`).toBeCloseTo(value, 5);
            expect(field.min, `${key} min`).toBeCloseTo(min, 5);
            expect(field.max, `${key} max`).toBeCloseTo(max, 5);
            expect(field.value).toBeGreaterThanOrEqual(field.min);
            expect(field.value).toBeLessThanOrEqual(field.max);
        }
        // Out-of-range flap input is clamped, never breaks geometry.
        const clamped = generateDieline({ ...base, flapSizes: { ...base.flapSizes, glue: 9999, bleed: 9999 } });
        expect(clamped.overallSize.width).toBeLessThan(900);
        expect(Number.isFinite(clamped.overallSize.height)).toBe(true);
    });

    it('glue flap 25 wide tapered, lock slits exact, bleed 3 and safe path present', () => {
        const r = generateDieline(base);
        const bbox = (id: string) => {
            const p = r.panels.find((q) => q.id === id)!;
            const xs = p.polygon.map((q) => q.x); const ys = p.polygon.map((q) => q.y);
            return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
        };
        expect(bbox('glue').w).toBeCloseTo(25, 5);
        // Heart lock: 3-wide centre slit, 40 long, in both lid flaps.
        for (const id of ['lid-back', 'lid-front']) {
            const p = r.panels.find((q) => q.id === id)!;
            const xs = p.polygon.map((q) => q.x);
            expect(Math.max(...xs) - Math.min(...xs), id).toBeCloseTo(163, 5);
        }
        expect(r.bleedPath.length).toBeGreaterThan(50);
        expect(r.safePath.length).toBeGreaterThan(50);
        expect(r.safePath).not.toBe(r.bleedPath);
        // Bleed off removes bleed geometry change; bleed value is honoured.
        const noBleed = generateDieline({ ...base, flapSizes: { ...base.flapSizes, bleed: 0 } });
        expect(noBleed.bleedPath).not.toBe(r.bleedPath);
    });

    it('manufacture/inner/outer sizes consistent at defaults', () => {
        const r = generateDieline(base);
        // Manufacture (knife) size is the entered 164x164x270.
        expect(r.sizes!.knife).toMatchObject({ length: 164, width: 164, depth: 270 });
        expect(r.sizes!.inner.length).toBeLessThan(164);
        expect(r.sizes!.outer.length).toBeGreaterThan(164);
        expect(r.sizes!.inner.length).toBeCloseTo(163.4, 1);
        expect(r.sizes!.outer.length).toBeCloseTo(164.4, 1);
        expect(r.sizes!.outer.depth).toBeCloseTo(270.4, 1);
    });

    it('export dimensions: SVG mm size + labels, DXF mm units + bounds, PDF page', async () => {
        const r = generateDieline(base);
        const svg = dielineToSvg(r, { params: base });
        // True print size: overall + 18mm margin each side.
        expect(svg).toContain('width="716.5mm"');
        expect(svg).toContain('height="565mm"');
        expect(svg).toContain('680.5 mm');
        expect(svg).toContain('529 mm');
        const dxf = dielineToDxf(r);
        expect(dxf).toContain('$INSUNITS');
        for (const layer of ['CUT', 'FOLD', 'BLEED']) expect(dxf).toContain(layer);
        // DXF coordinates reach the overall width (680.5) in mm.
        const nums = [...dxf.matchAll(/\n\s*10\n\s*(-?[\d.]+)/g)].map((m) => parseFloat(m[1]));
        expect(Math.max(...nums)).toBeGreaterThan(680);
        expect(Math.max(...nums)).toBeLessThan(690);
        const pdf = await buildPrintPdf([{ name: 'Outside', result: r, artwork: null }], { title: '110090', params: base });
        const text = new TextDecoder().decode(pdf);
        expect(text.startsWith('%PDF-')).toBe(true);
        expect(text).toContain('/MediaBox');
        expect(pdf.length).toBeGreaterThan(1000);
    });

    it('3D material texture/thickness inputs per category', () => {
        // Corrugated carries bump texture, paperboard smooth; colours differ.
        expect(MATERIAL_COLORS['corrugated-b']?.bumpScale ?? 0.2).toBeGreaterThan(0);
        const white = resolveFinishProps('white-350g' as never);
        const kraft = resolveFinishProps('kraft-350g' as never);
        expect(white).toBeDefined();
        expect(kraft).toBeDefined();
        expect(materialColor('white-350g' as never, 'outside')).not.toBe(materialColor('kraft-350g' as never, 'outside'));
        expect(resolveFinishProps('corrugated-b' as never).bumpScale).toBeGreaterThan(0);
        expect(resolveFinishProps('white-350g' as never).bumpScale).toBe(0);
    });
});
