import { expect, it } from 'vitest';
import { pickerMaterialGroups } from '@/components/editor/pickerMaterialGroups';
import snapshot from '@/fixtures/dielines/catalogue-local-20261221.json';
import { registerMaterials, type RegisteredMaterial } from '../three/materials';
registerMaterials(snapshot.materials.map((m) => ({ ...m, label: m.slug, outside: '#ffffff', inside: '#ffffff', roughness: .8, bumpScale: 0 })) as RegisteredMaterial[]);
import { useEditorStore } from '@/store/useEditorStore';
import type { BoxParams } from '@/types/design';
import { catalogueCaliper, catalogueMeasurement, drawingForMaterial, isManufactureTemplate } from './catalogueMeasurements';
import { resolveFlaps } from './flaps';
import { extractPart, generateDieline, newBoxParams } from './index';
import { sheetBoxes } from './result';

const slug = 'boxes-with-lid-flower-types';
const seed: BoxParams = { style: 'flower-lid-base', length: 100.6, width: 100.6, depth: 100.6, thickness: 0.5, unit: 'mm', construction: 'folding' };
const initial = catalogueMeasurement(seed, slug)!;
const fresh = newBoxParams(initial.params);
const sheet = generateDieline(drawingForMaterial(fresh, 'white-350g'));

it('163020 fresh preset is the 100.6 mm cube Manufacture box on white-350g', { timeout: 120_000 }, () => {
    expect(initial.material).toBe('white-350g');
    expect(fresh).toMatchObject({ style: 'flower-lid-base', length: 100.6, width: 100.6, depth: 100.6, thickness: 0.5, measuredPaperPreset: true });
    expect(isManufactureTemplate(fresh, 'white-350g')).toBe(true);
    expect(catalogueMeasurement(seed, 'unrelated')).toBeUndefined();
    expect(sheet.overallSize.width).toBeCloseTo(818.8, 5);
    expect(sheet.overallSize.height).toBeCloseTo(497.0, 5);
    expect(sheet.parts).toEqual(['lid', 'base']);
    const boxes = sheetBoxes(sheet);
    expect(boxes.map((b) => b.part)).toEqual(['lid', 'base']);
    expect(boxes[0].width).toBeCloseTo(301.8, 5);
    expect(boxes[0].height).toBeCloseTo(301.8, 5);
    expect(boxes[1].width).toBeCloseTo(497.0, 5);
    expect(boxes[1].height).toBeCloseTo(497.0, 5);
    expect(extractPart(sheet, 'lid').overallSize.width).toBeCloseTo(301.8, 5);
    expect(extractPart(sheet, 'base').overallSize.width).toBeCloseTo(497.0, 5);
    // Panel inventory: central top + 4 petals + 4 corner petals; base floor/walls/outers/tips/corners.
    const ids = sheet.panels.map((p) => p.id);
    for (const id of ['lid-top', 'lid-petal-back', 'lid-petal-right', 'lid-petal-front', 'lid-petal-left',
        'lid-corner-back-right-0', 'lid-corner-front-left-0', 'base', 'base-wall-back', 'base-outer-left',
        'base-tip-front', 'base-corner-back-left']) expect(ids).toContain(id);
});

it('163020 picker matches Pacdora: white 400g greyed, corrugated all disabled', { timeout: 120_000 }, () => {
    const groups = pickerMaterialGroups(fresh);
    const items = groups.flatMap((g) => g.items);
    expect(items.find((i) => i.value === 'white-400g')?.disabled).toBe(true);
    const corrugated = items.filter((i) => i.value.startsWith('corrugated-'));
    expect(corrugated.length).toBeGreaterThan(0);
    expect(corrugated.every((i) => i.disabled)).toBe(true);
    const enabled = items.filter((i) => !i.disabled).map((i) => i.value).sort();
    expect(enabled).toEqual([
        'art-200g', 'art-350g', 'art-custom',
        'kraft-120g', 'kraft-190g', 'kraft-250g', 'kraft-350g', 'kraft-custom',
        'white-210g', 'white-250g', 'white-300g', 'white-350g', 'white-custom',
    ].sort());
});

it('163020 material switch in the editor changes thickness and geometry, and restores exactly', { timeout: 120_000 }, () => {
    const store = useEditorStore.getState();
    store.loadDesign({ ...store.design, material: 'white-350g', source: { kind: 'parametric', params: fresh } });
    for (const name of ['kraft-120g', 'art-350g', 'white-300g', 'white-350g']) {
        const choice = pickerMaterialGroups(fresh).flatMap((g) => g.items).find((i) => i.value === name)!;
        store.setMaterial(name, catalogueCaliper(fresh, name, choice.thicknessMm) ?? choice.thicknessMm!);
        const { source, material } = useEditorStore.getState().design;
        if (source.kind !== 'parametric') throw new Error('Expected a parametric box');
        expect(material).toBe(name);
        expect(isManufactureTemplate(source.params, material)).toBe(true);
        const result = generateDieline(drawingForMaterial(source.params, material));
        if (name === 'white-350g') expect(result).toEqual(sheet);
        else {
            expect(result.cutPath).not.toBe(sheet.cutPath);
            expect(result.creasePaths).not.toEqual(sheet.creasePaths);
            expect(result.overallSize.width).toBeGreaterThan(sheet.overallSize.width);
        }
    }
});

it('163020 every flap field changes the dieline (no dead fields)', { timeout: 120_000 }, () => {
    const defaults = resolveFlaps(fresh);
    expect(defaults).toMatchObject({ petalDepth: 100.6, petalRadius: 25.15, cornerFlap: 41.5, partGap: 20, bleed: 3 });
    const edits: [string, Record<string, number>][] = [
        ['petalDepth', { petalDepth: defaults.petalDepth + 10 }],
        ['petalRadius', { petalRadius: defaults.petalRadius - 5 }],
        ['cornerFlap', { cornerFlap: defaults.cornerFlap + 10 }],
        ['partGap', { partGap: defaults.partGap + 10 }],
    ];
    for (const [name, flapSizes] of edits) {
        const changed = generateDieline({ ...fresh, flapSizes: { ...fresh.flapSizes, ...flapSizes } });
        expect(changed.cutPath, name).not.toBe(sheet.cutPath);
        expect(changed.panels, name).not.toEqual(sheet.panels);
        // Crease lines move/update with flap fields; the corner flap's fold line itself stays on
        // the wall edge (only its cut outline grows), which is the correct crease behaviour.
        if (name === 'cornerFlap') expect(changed.creasePaths.length).toBe(sheet.creasePaths.length);
        else expect(changed.creasePaths, name).not.toEqual(sheet.creasePaths);
    }
    // Bleed changes the bleed outline, not the knife.
    const bled = generateDieline({ ...fresh, flapSizes: { ...fresh.flapSizes, bleed: 5 } });
    expect(bled.bleedPath).not.toBe(sheet.bleedPath);
    expect(bled.cutPath).toBe(sheet.cutPath);
});

it('163020 custom size, inches and saved designs keep their geometry', { timeout: 120_000 }, () => {
    const custom = generateDieline({ ...fresh, length: 140, width: 90, depth: 70, measuredPaperPreset: undefined });
    expect(custom.overallSize.width).toBeGreaterThan(0);
    expect(custom.cutPath).not.toBe(sheet.cutPath);
    const inch: BoxParams = { ...fresh, unit: 'in', length: 3.9606, width: 3.9606, depth: 3.9606, thickness: 0.0197 };
    expect(generateDieline(inch).overallSize.width).toBeCloseTo(sheet.overallSize.width, 0);
    // Saved design without the fresh-preset flag generates identically (no silent change).
    const saved = { ...fresh, measuredPaperPreset: undefined, measuredEditorStock: undefined };
    expect(generateDieline(drawingForMaterial(saved, 'white-350g'))).toEqual(generateDieline(saved));
});
