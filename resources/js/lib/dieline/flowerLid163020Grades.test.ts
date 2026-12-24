import { expect, it } from 'vitest';
import { pickerMaterialGroups } from '@/components/editor/pickerMaterialGroups';
import snapshot from '@/fixtures/dielines/catalogue-local-20261221.json';
import { clampThickness, registerMaterials, thicknessRange, type RegisteredMaterial } from '../three/materials';
registerMaterials(snapshot.materials.map((m) => ({ ...m, label: m.slug, outside: '#ffffff', inside: '#ffffff', roughness: .8, bumpScale: 0 })) as RegisteredMaterial[]);
import type { BoxParams } from '@/types/design';
import { catalogueCaliper, catalogueMeasurement, drawingForMaterial } from './catalogueMeasurements';
import { generateDieline, newBoxParams } from './index';
import { FLOWER_LID_CALIBRATION } from './styles/flower-lid-base';

const slug = 'boxes-with-lid-flower-types';
const seed: BoxParams = { style: 'flower-lid-base', length: 100.6, width: 100.6, depth: 100.6, thickness: 0.5, unit: 'mm', construction: 'folding' };
const fresh = newBoxParams(catalogueMeasurement(seed, slug)!.params);
const choices = pickerMaterialGroups(fresh).flatMap((g) => g.items).filter((i) => !i.disabled);

/** Every selectable grade on Pacdora 163020, with its board thickness. Corrugated is disabled there. */
const GRADES: [string, number][] = [
    ['white-210g', 0.27], ['white-250g', 0.35], ['white-300g', 0.42], ['white-350g', 0.5], ['white-custom', 0.5],
    ['kraft-120g', 0.14], ['kraft-190g', 0.26], ['kraft-250g', 0.33], ['kraft-350g', 0.46], ['kraft-custom', 0.5],
    ['art-200g', 0.2], ['art-350g', 0.32], ['art-custom', 0.2],
];

it('163020 picker offers exactly the selectable Pacdora grades', { timeout: 120_000 }, () => {
    expect(choices.map((c) => c.value).sort()).toEqual(GRADES.map(([name]) => name).sort());
});

it.each(GRADES)('163020 %s (t=%s) one-by-one: caliper, design area and geometry', { timeout: 60_000 }, (name, t) => {
    const choice = choices.find((c) => c.value === name)!;
    const caliper = catalogueCaliper(fresh, name, choice.thicknessMm) ?? choice.thicknessMm!;
    expect(caliper).toBeCloseTo(t, 5);
    const params = { ...fresh, thickness: caliper };
    const result = generateDieline(drawingForMaterial(params, name));
    // Measured rule: design area shrinks 2 mm per mm of board on both axes at factory size.
    expect(result.overallSize.width).toBeCloseTo(819.8 - 2 * t, 5);
    expect(result.overallSize.height).toBeCloseTo(498 - 2 * t, 5);
    // Every enabled grade has a swept Pacdora design area; it must match exactly.
    const exact = FLOWER_LID_CALIBRATION.designArea.find((row) => row.stock === name);
    expect(exact, name).toBeDefined();
    expect(exact!.t).toBeCloseTo(t, 5);
    expect(result.overallSize.width).toBeCloseTo(exact!.width, 2);
    expect(result.overallSize.height).toBeCloseTo(exact!.height, 2);
});

it('163020 every category and every distinct thickness changes the geometry', { timeout: 120_000 }, () => {
    const byThickness = new Map<number, string>();
    for (const [name, t] of GRADES) {
        const result = generateDieline(drawingForMaterial({ ...fresh, thickness: t }, name));
        const seen = byThickness.get(t);
        // Same thickness (custom = its default grade) may share geometry; a thickness change must not.
        if (seen !== undefined) expect(result.cutPath).toBe(seen);
        else {
            expect([...byThickness.values()]).not.toContain(result.cutPath);
            byThickness.set(t, result.cutPath);
        }
    }
    // One representative per category, changed one-by-one from the white-350g default.
    const base = generateDieline(drawingForMaterial(fresh, 'white-350g'));
    for (const [name, t] of [['white-210g', 0.27], ['kraft-120g', 0.14], ['art-350g', 0.32]] as const) {
        const changed = generateDieline(drawingForMaterial({ ...fresh, thickness: t }, name));
        expect(changed.cutPath, name).not.toBe(base.cutPath);
        expect(changed.creasePaths, name).not.toEqual(base.creasePaths);
        expect(changed.bleedPath, name).not.toBe(base.bleedPath);
        expect(changed.overallSize.width, name).toBeGreaterThan(base.overallSize.width);
        expect(changed.sizes!.inner.length, name).toBeGreaterThan(base.sizes!.inner.length);
        expect(changed.sizes!.outer.length, name).toBeLessThan(base.sizes!.outer.length);
    }
    // Corrugated is not selectable for this box (all disabled in the picker test).
    const corrugated = pickerMaterialGroups(fresh).flatMap((g) => g.items).filter((i) => i.value.startsWith('corrugated-'));
    expect(corrugated.length).toBeGreaterThan(0);
    expect(corrugated.every((i) => i.disabled)).toBe(true);
});

it('163020 thickness is editable within the Pacdora 0.1-0.5 range, not locked to the grade', { timeout: 120_000 }, () => {
    for (const [name] of GRADES) {
        // Sweep: white/kraft/art custom all range 0.1-0.5; 0.5 is the box maximum.
        expect(thicknessRange(fresh, name), name).toEqual({ min: .1, max: .5, fixed: false });
    }
    expect(clampThickness(2, thicknessRange(fresh, 'white-custom'), 'white-custom')).toBe(.5);
    expect(clampThickness(.05, thicknessRange(fresh, 'art-custom'), 'art-custom')).toBe(.1);
    expect(clampThickness(.05, thicknessRange(fresh, 'kraft-custom'), 'kraft-custom')).toBe(.1);
    // Editing thickness regenerates the dieline at the edited caliper.
    const edited = generateDieline(drawingForMaterial({ ...fresh, thickness: .1 }, 'white-custom'));
    const base = generateDieline(drawingForMaterial(fresh, 'white-350g'));
    expect(edited.overallSize.width).toBeCloseTo(819.8 - 2 * .1, 5);
    expect(edited.overallSize.height).toBeCloseTo(498 - 2 * .1, 5);
    expect(edited.cutPath).not.toBe(base.cutPath);
    expect(edited.creasePaths).not.toEqual(base.creasePaths);
});
