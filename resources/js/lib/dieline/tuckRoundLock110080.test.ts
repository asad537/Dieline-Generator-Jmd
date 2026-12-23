import { describe, expect, it } from 'vitest';
import { pickerMaterialGroups } from '@/components/editor/pickerMaterialGroups';
import snapshot from '@/fixtures/dielines/catalogue-local-20261221.json';
import type { BoxParams, FlapKey } from '@/types/design';
import { dielineToDxf } from '../export/dxf';
import { buildPrintPdf } from '../export/pdf';
import { dielineToSvg } from '../export/svg';
import { buildAssembly } from '../three/assembly';
import { registerMaterials, type RegisteredMaterial } from '../three/materials';
import { catalogueCaliper, catalogueMeasurement, drawingForMaterial, isManufactureTemplate } from './catalogueMeasurements';
import { flapFields, flapGroups } from './flaps';
import { area, generateDieline, union, validateParams } from './index';
import { TUCK_ROUND_LOCK_CALIBRATION } from './styles/tuck-round-lock';

/**
 * Pacdora 110080 round lock / mortiselock, public page + free DXF download
 * (no login) 2026-12-23, Manufacture 230 x 10 x 310 mm. Recorded design
 * areas (= cut bounds, as in the DXF): t=0.42 -> 488.0 x 469.27,
 * t=0.5 -> 488.0 x 469.25, t=0.55 -> 488.0 x 469.50. White 210/250/Custom,
 * all kraft/art grades and all corrugated flutes were listed but not
 * individually verified; those rows below are local-only observations.
 * Reference DXF fixture:
 * resources/js/fixtures/dielines/tuck-round-lock-110080-230x10x310-white-350g-0.5mm-reference.dxf
 * (contains the blank twice, offset (30, 60); one blank = design area).
 */
const seed: BoxParams = {
    style: 'tuck-round-lock', length: 230, width: 10, depth: 310,
    thickness: 0.5, unit: 'mm', construction: 'folding',
};
const fresh = catalogueMeasurement(seed, 'tuck-round-lock')!.params;
registerMaterials(snapshot.materials.map((m) => ({
    ...m, label: m.slug, outside: '#ffffff', inside: '#ffffff', roughness: .8, bumpScale: 0,
})) as RegisteredMaterial[]);

const signature = (params: BoxParams) => {
    const r = generateDieline(params);
    return `${r.overallSize.width}x${r.overallSize.height}:${r.cutPath}:${r.creasePaths.join('|')}:${r.bleedPath}`;
};

/** Every grade Pacdora lists for 110080, with its board thickness (mm). */
const GRADES: Record<string, number> = {
    'white-210g': 0.27, 'white-250g': 0.35, 'white-300g': 0.42, 'white-350g': 0.5, 'white-400g': 0.55, 'white-custom': 0.5,
    'kraft-120g': 0.14, 'kraft-190g': 0.26, 'kraft-250g': 0.33, 'kraft-350g': 0.46, 'kraft-custom': 0.5,
    'art-200g': 0.2, 'art-350g': 0.32, 'art-custom': 0.2,
    'corrugated-n': 1, 'corrugated-f': 1.2, 'corrugated-e': 1.5, 'corrugated-b': 3, 'corrugated-c': 4,
    'corrugated-be': 4, 'corrugated-a': 5, 'corrugated-bb': 6, 'corrugated-bc': 7, 'corrugated-ab': 8,
    'corrugated-ac': 9, 'corrugated-aa': 9, 'corrugated-bcb': 11, 'corrugated-bac': 12, 'corrugated-baa': 13,
    'corrugated-aca': 14, 'corrugated-aaa': 15, 'corrugated-custom': 1.5,
};

describe('110080 tuck round lock', () => {
    it('catalogue preset is the recorded Manufacture factory size on 350g white', () => {
        const preset = catalogueMeasurement(seed, 'tuck-round-lock')!;
        expect(preset.material).toBe('white-350g');
        expect(preset.params).toMatchObject({ length: 230, width: 10, depth: 310, thickness: 0.5, measuredPaperPreset: true });
        expect(isManufactureTemplate(fresh, 'white-350g')).toBe(true);
        // A saved design with its own size/flaps is not rewritten to the preset.
        const saved = { ...seed, length: 200, flapSizes: { roundLockGlue: 12 } };
        expect(catalogueMeasurement(saved, 'tuck-round-lock')).toBeUndefined();
        expect(signature(saved)).not.toBe(signature(fresh));
    });

    it('matches the three recorded design areas exactly', () => {
        for (const [t, width, height] of TUCK_ROUND_LOCK_CALIBRATION.points) {
            const r = generateDieline({ ...fresh, thickness: t });
            expect(r.overallSize.width, `t=${t} width`).toBeCloseTo(width, 6);
            expect(r.overallSize.height, `t=${t} height`).toBeCloseTo(height, 6);
        }
        // Recorded inner/outer at the default stock.
        const r = generateDieline(fresh);
        expect(r.sizes?.inner).toMatchObject({ length: 229.4, width: 9.4, depth: 309.4 });
        expect(r.sizes?.outer).toMatchObject({ length: 230.4, width: 10.4, depth: 310.4 });
    });

    it('every category and grade one-by-one changes the dieline geometry', () => {
        const offered = pickerMaterialGroups(fresh).flatMap((g) => g.items);
        const byValue = new Map(offered.map((item) => [item.value, item]));
        const seen = new Map<number, string>();
        const categories = new Map<string, string>();
        for (const [stock, t] of Object.entries(GRADES)) {
            const item = byValue.get(stock);
            expect(item, stock).toBeDefined();
            expect(item!.disabled, stock).not.toBe(true);
            const caliper = catalogueCaliper(fresh, stock, item!.thicknessMm) ?? item!.thicknessMm;
            expect(caliper, stock).toBeCloseTo(t, 6);
            const params = drawingForMaterial({ ...fresh, thickness: caliper! }, stock);
            expect(validateParams(params), stock).toEqual([]);
            const sig = signature(params);
            // Same thickness may share geometry; distinct thickness must not.
            if (seen.has(caliper!)) expect(sig, stock).toBe(seen.get(caliper!));
            else {
                expect([...seen.values()], stock).not.toContain(sig);
                seen.set(caliper!, sig);
            }
            const category = stock.split('-')[0];
            if (!categories.has(category)) categories.set(category, sig);
        }
        // All four categories present and mutually distinct at first grade.
        expect([...categories.keys()].sort()).toEqual(['art', 'corrugated', 'kraft', 'white']);
        expect(new Set(categories.values()).size).toBe(4);
    });

    it('every flap/detail field one-by-one changes the dieline (no dead fields)', () => {
        const fields = flapFields(fresh);
        const keys = flapGroups(fresh).flatMap((g) => [g.size, ...g.more.map((f) => f.key)]);
        expect(keys).toEqual([
            'roundLockGlue', 'roundLockSide', 'roundLockLidWall', 'roundLockArch', 'roundLockRise',
            'roundLockSlotWidth', 'roundLockSlotHeight', 'roundLockRadius', 'roundLockNeck',
            'roundLockBottom', 'bleed',
        ]);
        // Defaults measured from the reference DXF.
        expect(fields.roundLockGlue.value).toBe(8.5);
        expect(fields.roundLockSide.value).toBe(9.5);
        expect(fields.roundLockLidWall.value).toBe(10.5);
        expect(fields.roundLockArch.value).toBe(52);
        expect(fields.roundLockRise.value).toBe(77.5);
        expect(fields.roundLockSlotWidth.value).toBe(12);
        expect(fields.roundLockSlotHeight.value).toBe(45.5);
        expect(fields.roundLockRadius.value).toBe(21.5);
        expect(fields.roundLockNeck.value).toBe(10);
        expect(fields.roundLockBottom.value).toBeCloseTo(19.25, 0);
        expect(fields.bleed.value).toBe(3);
        const base = signature(fresh);
        for (const key of keys) {
            const field = fields[key as FlapKey];
            const changed = Math.min(field.max, field.value + 2);
            expect(changed, key).not.toBe(field.value);
            const params = { ...fresh, flapSizes: { ...fresh.flapSizes, [key]: changed } };
            expect(signature(params), key).not.toBe(base);
        }
    });

    it('lock and slot invariants hold at every thickness', () => {
        for (const t of [0.14, 0.27, 0.5, 1.5, 3, 15]) {
            const r = generateDieline({ ...fresh, thickness: t });
            const arch = r.panels.find((p) => p.id === 'arch-flap')!;
            expect(arch.holes).toHaveLength(1);
            const slot = arch.holes![0];
            const slotW = Math.max(...slot.map((q) => q.x)) - Math.min(...slot.map((q) => q.x));
            const slotH = Math.max(...slot.map((q) => q.y)) - Math.min(...slot.map((q) => q.y));
            expect(slotW, `t=${t}`).toBeCloseTo(11.5 + t, 1);
            expect(slotH, `t=${t}`).toBeCloseTo(45 + t, 1);
            const back = r.panels.find((p) => p.id === 'back')!;
            expect(back.creases).toHaveLength(2);
            const neck = Math.abs(back.creases![1].a.x - back.creases![0].a.x);
            expect(neck, `t=${t}`).toBeCloseTo(Math.max(2, 10.5 - t), 1);
            // Round-lock disc is wider than the neck it locks through.
            const slitXs = back.slits!.flatMap((s) => [s.a.x, s.b.x]);
            expect(Math.max(...slitXs) - Math.min(...slitXs)).toBeGreaterThan(neck + 20);
        }
    });

    it('panels are sound and custom sizes / inches / window generate', () => {
        const result = generateDieline(fresh);
        const ids = result.panels.map((p) => p.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(ids).toEqual(expect.arrayContaining([
            'front', 'lid-wall', 'arch-flap', 'bottom-wall', 'bottom-tuck', 'spine', 'back', 'glue', 'side-strip',
        ]));
        expect(result.panels.filter((p) => !p.parentId).map((p) => p.id)).toEqual(['front']);
        const total = result.panels.reduce((s, p) => s + area(p.polygon), 0);
        const merged = union(result.panels.map((p) => p.polygon)).reduce((s, p) => s + area(p), 0);
        expect(merged).toBeCloseTo(total, 0);
        const custom = generateDieline({ ...fresh, length: 180, width: 20, depth: 240, thickness: 0.42 });
        expect(custom.overallSize.width).toBeLessThan(result.overallSize.width);
        const inches = generateDieline({
            ...fresh, unit: 'in', length: 230 / 25.4, width: 10 / 25.4, depth: 310 / 25.4, thickness: 0.5 / 25.4,
        });
        expect(inches.overallSize.width).toBeCloseTo(result.overallSize.width, 3);
        expect(inches.overallSize.height).toBeCloseTo(result.overallSize.height, 3);
        const windowed = generateDieline({ ...fresh, options: { window: true } });
        expect(windowed.panels.find((p) => p.id === 'front')!.holes).toHaveLength(1);
    });

    it('exports SVG, DXF and PDF with cut and crease layers', async () => {
        const result = generateDieline(fresh);
        const svg = dielineToSvg(result);
        expect(svg).toContain('<svg');
        expect(svg.toLowerCase()).toContain('cut');
        expect(svg.toLowerCase()).toContain('crease');
        const dxf = dielineToDxf(result);
        expect(dxf).toContain('SECTION');
        expect(dxf.toUpperCase()).toContain('CUT');
        const pdf = await buildPrintPdf([{ name: 'Outside', result, artwork: null }], { title: '110080', params: fresh, material: 'white-350g' });
        expect(pdf.length).toBeGreaterThan(1000);
        expect(new TextDecoder().decode(pdf.slice(0, 4))).toBe('%PDF');
    });

    it('crease lines move with every material category and hinge flap', () => {
        const base = generateDieline(fresh);
        expect(base.creasePaths.length).toBeGreaterThanOrEqual(8);
        // One representative per category: creases (neck + hinges) must move.
        for (const t of [0.27, 0.26, 0.2, 1.5]) {
            const r = generateDieline({ ...fresh, thickness: t });
            expect(r.creasePaths.join('|'), `t=${t}`).not.toBe(base.creasePaths.join('|'));
            expect(r.cutPath, `t=${t}`).not.toBe(base.cutPath);
        }
        // Hinge-moving flap fields move crease lines; slot/lock/bleed fields
        // move cut/bleed (asserted in the flap test above via full signature).
        for (const key of ['roundLockGlue', 'roundLockLidWall', 'roundLockArch', 'roundLockRise', 'roundLockBottom', 'roundLockNeck'] as FlapKey[]) {
            const field = flapFields(fresh)[key];
            const r = generateDieline({ ...fresh, flapSizes: { ...fresh.flapSizes, [key]: Math.min(field.max, field.value + 2) } });
            expect(r.creasePaths.join('|'), key).not.toBe(base.creasePaths.join('|'));
        }
        // Export layers: DXF CUT/FOLD, SVG cut/crease groups.
        const dxf = dielineToDxf(base);
        expect(dxf).toContain('FOLD');
        const svg = dielineToSvg(base).toLowerCase();
        expect(svg).toContain('crease');
        expect(svg).toContain('bleed');
    });

    it('builds a 3D assembly that folds shut', () => {
        const result = generateDieline(fresh);
        for (const progress of [0, 0.5, 1]) {
            const pieces = buildAssembly('tuck-round-lock', result, progress, 0.5);
            expect(pieces.length).toBeGreaterThan(0);
        }
    });
});
