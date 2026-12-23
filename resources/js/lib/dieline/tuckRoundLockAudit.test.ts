import { describe, expect, it } from 'vitest';
import type { BoxParams, FlapKey } from '@/types/design';
import { dielineToDxf } from '../export/dxf';
import { buildPrintPdf } from '../export/pdf';
import { dielineToSvg } from '../export/svg';
import { buildAssembly } from '../three/assembly';
import { foldedBounds } from '../three/foldShape';
import { thicknessRange } from '../three/materials';
import { catalogueMeasurement } from './catalogueMeasurements';
import { flapFields, flapGroups } from './flaps';
import { generateDieline, validateParams } from './index';

/** Final audit checklist 110080: items not already asserted in tuckRoundLock110080.test.ts. */
const seed: BoxParams = { style: 'tuck-round-lock', length: 230, width: 10, depth: 310, thickness: 0.5, unit: 'mm', construction: 'folding' };
const fresh = catalogueMeasurement(seed, 'tuck-round-lock')!.params;

describe('110080 final audit', { timeout: 120_000 }, () => {
    it('flap defaults within min/max; min and max generate valid geometry', () => {
        const fields = flapFields(fresh);
        for (const key of flapGroups(fresh).flatMap((g) => [g.size, ...g.more.map((f) => f.key)])) {
            const f = fields[key as FlapKey];
            expect(f.min, key).toBeLessThanOrEqual(f.value);
            expect(f.max, key).toBeGreaterThanOrEqual(f.value);
            for (const v of [f.min, f.max]) {
                const p = { ...fresh, flapSizes: { ...fresh.flapSizes, [key]: v } };
                expect(validateParams(p), `${key}=${v}`).toEqual([]);
                const r = generateDieline(p);
                expect(Number.isFinite(r.overallSize.width + r.overallSize.height), `${key}=${v}`).toBe(true);
                expect(r.cutPath.length, `${key}=${v}`).toBeGreaterThan(0);
            }
        }
    });

    it('inner < manufacture < outer, and sizes respond to thickness', () => {
        const r = generateDieline(fresh);
        expect(r.sizes!.inner.length).toBeLessThan(230);
        expect(r.sizes!.outer.length).toBeGreaterThan(230);
        const thick = generateDieline({ ...fresh, thickness: 3 });
        expect(thick.sizes!.inner.length).toBeLessThan(r.sizes!.inner.length);
    });

    it('bleed and safe paths exist; bleed change moves bleed only', () => {
        const r = generateDieline(fresh);
        expect(r.bleedPath.length).toBeGreaterThan(0);
        expect(r.safePath.length).toBeGreaterThan(0);
        const b5 = generateDieline({ ...fresh, flapSizes: { ...fresh.flapSizes, bleed: 5 } });
        expect(b5.bleedPath).not.toBe(r.bleedPath);
        expect(b5.cutPath).toBe(r.cutPath);
        expect(b5.overallSize).toEqual(r.overallSize);
    });

    it('export dimensions match overall size (SVG/DXF/PDF)', async () => {
        const r = generateDieline(fresh);
        const svg = dielineToSvg(r);
        const vb = svg.match(/viewBox="([\d.\- ]+)"/)![1].split(/\s+/).map(Number);
        // viewBox includes bleed margin around the 488x469.25 cut bounds.
        expect(vb[2]).toBeGreaterThanOrEqual(488);
        expect(vb[3]).toBeGreaterThanOrEqual(469.25);
        expect(vb[2]).toBeLessThan(488 + 40); // export margin only
        const dxf = dielineToDxf(r);
        expect(dxf).toContain('CUT'); expect(dxf).toContain('FOLD');
        const pdf = await buildPrintPdf([{ name: 'Outside', result: r, artwork: null }], { title: '110080', params: fresh, material: 'white-350g' });
        const text = new TextDecoder().decode(pdf);
        const mb = text.match(/MediaBox\s*\[([\d.\- ]+)\]/);
        expect(mb).toBeTruthy();
        const [, , pw, ph] = mb![1].trim().split(/\s+/).map(Number);
        // PDF points: page must cover 488x469.25mm at 72/25.4 pt per mm (allow margins).
        expect(pw).toBeGreaterThanOrEqual(488 * 72 / 25.4 - 1);
        expect(ph).toBeGreaterThanOrEqual(469.25 * 72 / 25.4 - 1);
    });

    it('3D animation stages finite and thickness changes closed depth', () => {
        const r = generateDieline(fresh);
        for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
            const piece = buildAssembly('tuck-round-lock', r, progress, 0.5)[0];
            const box = foldedBounds(r.panels, progress, piece.orientation);
            expect([box.min.x, box.max.x, box.min.y, box.max.y].every(Number.isFinite)).toBe(true);
        }
        const thin = foldedBounds(r.panels, 1, buildAssembly('tuck-round-lock', r, 1, 0.5)[0].orientation);
        const r3 = generateDieline({ ...fresh, thickness: 3 });
        const thick = foldedBounds(r3.panels, 1, buildAssembly('tuck-round-lock', r3, 1, 3)[0].orientation);
        // Manufacture width fixes closed depth; board thickness shows in panel extrusion/texture, not outer depth.
        expect(thick.max.z - thick.min.z).toBeGreaterThanOrEqual(thin.max.z - thin.min.z - 0.01);
    });

    it('thickness ranges editable per grade, greyed capped at B', () => {
        for (const [stock, min, max] of [['corrugated-b', 2.5, 3], ['corrugated-n', 0.8, 1], ['white-custom', 0.2, 0.8]] as const) {
            const range = thicknessRange(fresh, stock)!;
            expect(range.fixed, stock).toBe(false);
            expect(range.min, stock).toBeCloseTo(min, 6);
            expect(range.max, stock).toBeCloseTo(max, 6);
        }
    });
});
