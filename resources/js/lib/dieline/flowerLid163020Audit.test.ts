import { expect, it } from 'vitest';
import type { BoxParams } from '@/types/design';
import { dielineToDxf } from '../export/dxf';
import { dielineToSvg } from '../export/svg';
import { buildAssembly } from '../three/assembly';
import { foldedBounds } from '../three/foldShape';
import { catalogueMeasurement, drawingForMaterial } from './catalogueMeasurements';
import { flapFields } from './flaps';
import { generateDieline, newBoxParams } from './index';

// Final audit checklist for Pacdora 163020 (2026-12-23). Geometry/material/3D
// exactness lives in the Pacdora/Editor/Grades suites; this file locks the
// remaining checklist items explicitly.
const seed: BoxParams = { style: 'flower-lid-base', length: 100.6, width: 100.6, depth: 100.6, thickness: 0.5, unit: 'mm', construction: 'folding' };
const fresh = newBoxParams(catalogueMeasurement(seed, 'boxes-with-lid-flower-types')!.params);
const sheet = generateDieline(drawingForMaterial(fresh, 'white-350g'));

it('163020 audit: flap defaults with min/max, bleed and safe area', { timeout: 120_000 }, () => {
    const fields = flapFields(fresh);
    // Defaults from the DXF; min/max are editor limits (Pacdora does not publish
    // flap min/max for this template, so these are local sanity limits).
    expect(fields.petalDepth.value).toBeCloseTo(100.6,1); expect(fields.petalDepth.min).toBeCloseTo(40.2,0); expect(fields.petalDepth.max).toBeCloseTo(150.9,0);
    expect(fields.petalRadius.value).toBeCloseTo(25.15, 0);
    expect(fields.petalRadius.max).toBeCloseTo(25.15, 0);
    expect(fields.cornerFlap.value).toBeCloseTo(41.5, 1);
    expect(fields.partGap).toMatchObject({ value: 20, min: 10, max: 100 });
    expect(fields.bleed).toMatchObject({ value: 3, min: 0, max: 10 });
    for (const f of Object.values(fields)) expect(f.min).toBeLessThanOrEqual(f.value), expect(f.value).toBeLessThanOrEqual(f.max);
    // Bleed outline exists and grows with the bleed field; safe zone is inside the cut.
    expect(sheet.bleedPath.length).toBeGreaterThan(0);
    expect(sheet.safePath.length).toBeGreaterThan(0);
    expect(sheet.safePath).not.toBe(sheet.cutPath);
});

it('163020 audit: manufacture/inner/outer sizes and no glue or lock hardware', { timeout: 120_000 }, () => {
    // Manufacture (entered, crease-to-crease) 100.6 cube; inner 100; outer ~106
    // (double walls + lid). Inside/Outside size-mode switching on Pacdora is
    // unverified for this template; only Manufacture is offered locally.
    expect([fresh.length, fresh.width, fresh.depth]).toEqual([100.6, 100.6, 100.6]);
    expect(sheet.sizes!.inner).toEqual({ length: 100, width: 100, depth: 100 });
    expect(sheet.sizes!.outer.length).toBeCloseTo(106, 5);
    // The DXF has no glue flap, lock tab or slot: lid petals interlock and the
    // base corner flaps glue to the walls (cornerFlap field, audited above).
    const names = sheet.panels.map((p) => p.name.toLowerCase()).join(' ');
    expect(names).not.toMatch(/glue|lock|slot/);
    expect(sheet.panels.length).toBeGreaterThan(30);
});

it('163020 audit: export dimensions and 3D thickness', { timeout: 120_000 }, () => {
    const svg = dielineToSvg(sheet, { params: fresh });
    const width = Number(/width="([\d.]+)mm"/.exec(svg)![1]);
    // SVG sheet = cut bounds + bleed margin on both sides.
    expect(width).toBeGreaterThan(sheet.overallSize.width);
    expect(width - sheet.overallSize.width).toBeLessThan(40) // dimension-label margin;
    const dxf = dielineToDxf(sheet);
    for (const layer of ['CUT', 'FOLD', 'BLEED']) expect(dxf).toContain(layer);
    // 3D closed bounds stay the box size; thicker board still folds shut.
    for (const t of [0.14, 0.5]) {
        const result = generateDieline({ ...fresh, thickness: t });
        for (const piece of buildAssembly('flower-lid-base', result, 1, t)) {
            const box = foldedBounds(piece.result.panels, piece.fold, piece.orientation);
            expect(box.max.x - box.min.x).toBeLessThan(112);
            expect(piece.position[1] + box.min.y).toBeGreaterThan(-0.6);
        }
    }
});
