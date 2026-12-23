import { describe, expect, it } from 'vitest';
import { pickerMaterialGroups } from '@/components/editor/pickerMaterialGroups';
import snapshot from '@/fixtures/dielines/catalogue-local-20261221.json';
import type { BoxParams, FlapKey } from '@/types/design';
import { dielineToDxf } from '../export/dxf';
import { buildPrintPdf } from '../export/pdf';
import { dielineToSvg } from '../export/svg';
import { buildAssembly } from '../three/assembly';
import { foldedBounds } from '../three/foldShape';
import { registerMaterials, type RegisteredMaterial } from '../three/materials';
import { catalogueCaliper, catalogueMeasurement, drawingForMaterial, isManufactureTemplate } from './catalogueMeasurements';
import { flapFields, flapGroups } from './flaps';
import { area, extractPart, generateDieline, union, validateParams } from './index';
import { RENOVATE_157080_CALIBRATION } from './styles/flip-top-renovate';

/**
 * Pacdora 157080 Packaging Renovate Box, public page + free DXF download
 * 2026-12-23 (no login): Manufacture 150 x 60 x 60 mm, 350g white t=0.5,
 * design area (= cut bounds in the DXF) 385.0 x 399.35 mm. Exact design
 * areas were recorded for art200/white210/art350/white350/N/F; white
 * 250/300/400 and kraft 190/250 exact areas were not retained, flutes
 * beyond F and window options were not checked. Those cases are
 * local-only observations, not parity.
 */
const seed: BoxParams = {
    style: 'flip-top-renovate', length: 150, width: 60, depth: 60,
    thickness: 0.5, unit: 'mm', construction: 'folding',
};
const fresh = catalogueMeasurement(seed, 'packaging-renovate-box')!.params;
registerMaterials(snapshot.materials.map((m) => ({
    ...m, label: m.slug, outside: '#ffffff', inside: '#ffffff', roughness: .8, bumpScale: 0,
})) as RegisteredMaterial[]);

/** Every grade offered locally for 157080, with this template's caliper. */
const GRADES: Record<string, number> = {
    'white-210g': 0.27, 'white-250g': 0.35, 'white-300g': 0.42, 'white-350g': 0.5, 'white-400g': 0.55, 'white-custom': 0.5,
    'kraft-190g': 0.3, 'kraft-250g': 0.4, 'kraft-350g': 0.5, 'kraft-custom': 0.5,
    'art-200g': 0.2, 'art-350g': 0.32, 'art-custom': 0.2,
    'corrugated-n': 1, 'corrugated-f': 1.2, 'corrugated-e': 1.5, 'corrugated-b': 3,
    'corrugated-custom': 1.5,
};
const signature = (p: BoxParams) => {
    const r = generateDieline(p);
    return `${r.overallSize.width}x${r.overallSize.height}:${r.cutPath}:${r.creasePaths.join('|')}:${r.bleedPath}`;
};

describe('157080 packaging renovate', () => {
    it('catalogue preset is the recorded Manufacture factory size on 350g white', () => {
        const preset = catalogueMeasurement(seed, 'packaging-renovate-box')!;
        expect(preset.material).toBe('white-350g');
        expect(preset.params).toMatchObject({ length: 150, width: 60, depth: 60, thickness: 0.5, measuredPaperPreset: true });
        expect(isManufactureTemplate(fresh, 'white-350g')).toBe(true);
        const saved = { ...seed, length: 120, flapSizes: { renovateWing: 40 } };
        expect(catalogueMeasurement(saved, 'packaging-renovate-box')).toBeUndefined();
        expect(signature(saved)).not.toBe(signature(fresh));
    });

    it('matches every recorded exact design area', () => {
        for (const [t, width, height] of RENOVATE_157080_CALIBRATION.points) {
            const r = generateDieline({ ...fresh, thickness: t });
            expect(r.overallSize.width, `t=${t} width`).toBeCloseTo(width, 6);
            expect(r.overallSize.height, `t=${t} height`).toBeCloseTo(height, 6);
        }
        const r = generateDieline(fresh);
        expect(r.sizes!.inner).toEqual({ length: 148.9, width: 58.9, depth: 58.9 });
        expect(r.sizes!.outer.length).toBeCloseTo(150.9, 6);
    });

    it('every category, changed one by one, changes the dieline; kraft-120 greyed', () => {
        const offered = pickerMaterialGroups(fresh).flatMap((g) => g.items.map((i) => ({ ...i, group: g.group })));
        const byValue = new Map(offered.map((item) => [item.value, item]));
        // Pacdora lists kraft-120g (0.17mm) greyed out for this template.
        expect(byValue.get('kraft-120g')?.disabled).toBe(true);
        // Cloud-verified 2026-12-23: corrugated past B-flute is greyed out.
        for (const greyed of ['corrugated-c', 'corrugated-be', 'corrugated-a', 'corrugated-bb',
            'corrugated-bc', 'corrugated-ab', 'corrugated-ac', 'corrugated-aa',
            'corrugated-bcb', 'corrugated-bac', 'corrugated-baa', 'corrugated-aca', 'corrugated-aaa']) {
            expect(byValue.get(greyed)?.disabled, greyed).toBe(true);
        }
        expect(catalogueCaliper(fresh, 'kraft-120g')).toBe(0.17);

        const seen = new Map<number, string>();
        const byCategory = new Map<string, Set<string>>();
        for (const [stock, t] of Object.entries(GRADES)) {
            const item = byValue.get(stock);
            expect(item, stock).toBeDefined();
            expect(item!.disabled, stock).not.toBe(true);
            const caliper = catalogueCaliper(fresh, stock, item!.thicknessMm) ?? item!.thicknessMm;
            expect(caliper, stock).toBeCloseTo(t, 6);
            const params = drawingForMaterial({ ...fresh, thickness: caliper! }, stock);
            expect(validateParams(params), stock).toEqual([]);
            const sig = signature(params);
            // Same thickness may share a sheet; every distinct thickness differs.
            if (seen.has(caliper!)) expect(sig, stock).toBe(seen.get(caliper!));
            else {
                expect([...seen.values()], stock).not.toContain(sig);
                seen.set(caliper!, sig);
            }
            const cat = item!.group;
            byCategory.set(cat, (byCategory.get(cat) ?? new Set()).add(sig));
        }
        // Each selectable category produces multiple distinct dielines.
        for (const cat of ['White Paperboard', 'Kraft Paperboard', 'Art Paper', 'Corrugated Board']) {
            expect(byCategory.get(cat)?.size, cat).toBeGreaterThan(1);
        }
        // Switching category at a different caliper changes geometry + inner size.
        const white = generateDieline(drawingForMaterial({ ...fresh, thickness: 0.5 }, 'white-350g'));
        const art = generateDieline(drawingForMaterial({ ...fresh, thickness: 0.32 }, 'art-350g'));
        const kraft = generateDieline(drawingForMaterial({ ...fresh, thickness: 0.3 }, 'kraft-190g'));
        const flute = generateDieline(drawingForMaterial({ ...fresh, thickness: 1.2 }, 'corrugated-f'));
        const sigs = [white, art, kraft, flute].map((r) => r.cutPath);
        expect(new Set(sigs).size).toBe(4);
        expect(art.sizes!.inner.length).not.toBe(white.sizes!.inner.length);
        // Creasing lines update per category/thickness too.
        const creases = [white, art, kraft, flute].map((r) => r.creasePaths.join('|'));
        expect(new Set(creases).size).toBe(4);
        expect(white.creasePaths.length).toBeGreaterThan(10);
    });

    it('is a two-piece sheet (box + sleeve) with oval holes and sound panels', () => {
        const result = generateDieline(fresh);
        expect(result.parts).toEqual(['tray', 'sleeve']);
        expect(result.combinedSheet).toBe(true);
        expect(result.bleed).toBe(3);
        const ids = result.panels.map((p) => p.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(ids).toEqual(expect.arrayContaining([
            'base', 'wing-left', 'wing-right', 'wall-front', 'bottom-flap',
            'wall-back', 'wall-top', 'lid', 'lid-flap-left', 'lid-flap-right', 'tip-flap',
            'sleeve-glue', 'sleeve-1', 'sleeve-2', 'sleeve-3', 'sleeve-4',
        ]));
        expect(result.panels.find((p) => p.id === 'lid')!.holes).toHaveLength(3);
        const total = result.panels.reduce((s, p) => s + area(p.polygon), 0);
        const merged = union(result.panels.map((p) => p.polygon)).reduce((s, p) => s + area(p), 0);
        expect(merged).toBeCloseTo(total, 0);
        for (const part of ['tray', 'sleeve']) {
            const piece = extractPart(result, part);
            expect(piece.panels.length).toBeGreaterThan(0);
            expect(piece.panels.every((p) => p.part === part)).toBe(true);
            expect(piece.creasePaths.length).toBeGreaterThan(0);
        }
    });

    it('every flap field, changed one by one from default, changes the dieline', () => {
        const fields = flapFields(fresh);
        expect(flapGroups(fresh).map((g) => g.key)).toEqual([
            'renovateWing', 'renovateLid', 'renovateSleeve', 'partGap', 'bleed',
        ]);
        expect(fields.renovateWing.value).toBe(69.5);
        expect(fields.renovateLid.value).toBe(84.9); // display rounds 84.85; geometry is exact
        expect(fields.renovateTip.value).toBe(13);
        expect(fields.renovateSleeve.value).toBe(90);
        expect(fields.renovateGlue.value).toBe(13);
        expect(fields.partGap.value).toBe(6);
        expect(fields.bleed.value).toBe(3);
        const base = generateDieline(fresh);
        const baseSig = signature(fresh);
        const edits: [FlapKey, number][] = [
            ['renovateWing', 59.5], ['renovateLid', 94.85], ['renovateTip', 23],
            ['renovateSleeve', 80], ['renovateGlue', 23], ['partGap', 16], ['bleed', 5],
        ];
        for (const [key, value] of edits) {
            const changed = { ...fresh, flapSizes: { standard: true, [key]: value } };
            expect(signature(changed), key).not.toBe(baseSig);
            const r = generateDieline(changed);
            // Creasing lines move with every geometry flap; bleed alone must
            // move only the bleed outline, never cut/crease.
            if (key === 'bleed') {
                expect(r.bleed).toBe(5);
                expect(r.creasePaths).toEqual(base.creasePaths);
                expect(r.cutPath).toBe(base.cutPath);
                expect(r.bleedPath).not.toBe(base.bleedPath);
            } else {
                expect(r.creasePaths.join('|'), `${key} creases`).not.toBe(base.creasePaths.join('|'));
                expect(r.cutPath, `${key} cut`).not.toBe(base.cutPath);
            }
            if (key === 'renovateGlue') expect(r.panels.find((q) => q.id === 'sleeve-glue')!.polygon).not.toEqual(base.panels.find((q) => q.id === 'sleeve-glue')!.polygon); // geometry changes; centred sleeve keeps overall
            else if (key !== 'bleed') expect(
                r.overallSize.width !== base.overallSize.width || r.overallSize.height !== base.overallSize.height,
                `${key} design area`,
            ).toBe(true);
        }
    });


    it('matches the DXF fixture point by point at defaults', () => {
        // DXF transformed: x' = x - 30, y' = 462.353 - y (mm).
        const r = generateDieline(fresh);
        expect(r.overallSize.width).toBeCloseTo(385, 3);
        expect(r.overallSize.height).toBeCloseTo(399.353, 3);
        const panel = (id: string) => r.panels.find((q) => q.id === id)!;
        const has = (id: string, x: number, y: number) =>
            panel(id).polygon.some((q) => Math.abs(q.x - x) < 0.01 && Math.abs(q.y - y) < 0.01);
        // Sleeve x0..90, panels 62/62.5/62/62, glue trapezoid inset 3.483.
        expect(has('sleeve-1', 0, 34.603)).toBe(true);
        expect(has('sleeve-2', 90, 96.603)).toBe(true);
        expect(has('sleeve-4', 0, 283.103)).toBe(true);
        expect(has('sleeve-glue', 3.483, 296.103)).toBe(true);
        expect(has('sleeve-glue', 86.517, 296.103)).toBe(true);
        // Tip trapezoid + lid row + diamond flap tip/notches.
        expect(has('tip-flap', 168.983, 0)).toBe(true);
        expect(has('tip-flap', 312.017, 0)).toBe(true);
        expect(has('lid', 165.5, 13)).toBe(true);
        expect(has('lid', 315.5, 97.853)).toBe(true);
        expect(has('lid-flap-left', 123.074, 55.427)).toBe(true);
        expect(has('lid-flap-right', 357.926, 55.427)).toBe(true);
        expect(has('lid-flap-left', 151.594, 26.907)).toBe(true);
        // Oval holes: centres 195.5/240.5/285.5, rx15 ry18.371.
        const holes = panel('lid').holes!;
        expect(holes).toHaveLength(3);
        [195.5, 240.5, 285.5].forEach((cx, i) => {
            const xs = holes[i].map((q) => q.x), ys = holes[i].map((q) => q.y);
            expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(cx, 2);
            expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(30, 2);
            expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(36.742, 2);
            expect((Math.min(...ys) + Math.max(...ys)) / 2).toBeCloseTo(55.427, 2);
        });
        // Side tabs 9.5 wide; base row 61; wing/gusset outline + diagonals.
        expect(has('wall-top-tab-left', 156, 107.853)).toBe(true);
        expect(has('base', 165.5, 217.853)).toBe(true);
        expect(has('base', 315.5, 278.853)).toBe(true);
        expect(has('wing-left', 96, 218.853)).toBe(true);
        expect(has('wing-left', 96, 276.802)).toBe(true);
        expect(has('wing-left', 106, 279.353)).toBe(true);
        expect(has('wing-left', 165, 338.353)).toBe(true);
        expect(has('wing-right', 385, 218.853)).toBe(true);
        const wingCreases = panel('wing-left').creases!;
        expect(wingCreases).toHaveLength(3);
        expect(wingCreases[0].a.x).toBeCloseTo(106, 2);
        expect(wingCreases[0].a.y).toBeCloseTo(277.353, 2);
        expect(wingCreases[2].a.x).toBeCloseTo(135.25, 2);
        expect(wingCreases[2].a.y).toBeCloseTo(308.603, 2);
        // Stepped bottom flap exact points.
        expect(has('bottom-flap', 169.118, 399.353)).toBe(true);
        expect(has('bottom-flap', 311.882, 399.353)).toBe(true);
        expect(has('bottom-flap', 166, 376.603)).toBe(true);
        expect(has('bottom-flap', 167.218, 363.103)).toBe(true);
        // Bleed 3mm: DXF bleeds bounds -3..388 x -3..402.353.
        expect(r.bleed).toBe(3);
        expect(r.bleedPath).toContain('-3');
    });

    it('custom sizes, inches and the window option generate', () => {
        const custom = generateDieline({ ...fresh, length: 200, width: 80, depth: 40, thickness: 0.42 });
        expect(custom.overallSize.width).not.toBe(generateDieline(fresh).overallSize.width);
        const inches = generateDieline({
            ...fresh, unit: 'in', length: 150 / 25.4, width: 60 / 25.4, depth: 60 / 25.4, thickness: 0.5 / 25.4,
        });
        expect(inches.overallSize.width).toBeCloseTo(385, 3);
        expect(inches.overallSize.height).toBeCloseTo(399.353, 3);
        const windowed = generateDieline({ ...fresh, options: { window: true } });
        expect(windowed.panels.find((p) => p.id === 'lid')!.holes).toHaveLength(4);
        expect(signature({ ...fresh, options: { window: true } })).not.toBe(signature(fresh));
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
        expect(dxf.toUpperCase()).toContain('FOLD'); // crease layer
        expect(dxf.toUpperCase()).toContain('BLEED');
        expect(svg.toLowerCase()).toContain('bleed');
        const pdf = await buildPrintPdf([{ name: 'Outside', result, artwork: null }],
            { title: '157080', params: fresh, material: 'white-350g' });
        expect(pdf.length).toBeGreaterThan(1000);
        expect(new TextDecoder().decode(pdf.slice(0, 4))).toBe('%PDF');
    });

    it('builds a two-piece 3D assembly', () => {
        const result = generateDieline(fresh);
        // Lid carries the three oval holes into 3D; wings carry gusset creases.
        expect(result.panels.find((p) => p.id === 'lid')!.holes).toHaveLength(3);
        expect(result.panels.filter((p) => p.id.startsWith('wing-') && p.creases?.length)).toHaveLength(2);
        const sleeveX: number[] = [];
        for (const progress of [0, 0.5, 1]) {
            const pieces = buildAssembly('flip-top-renovate', result, progress, 0.5);
            expect(pieces.map((p) => p.key).sort()).toEqual(['sleeve', 'tray']);
            for (const piece of pieces) {
                // Progress folds BOTH pieces (not the generic always-folded drawer).
                expect(piece.fold).toBe(progress);
                expect(piece.position.every(Number.isFinite)).toBe(true);
                expect(Number.isFinite(piece.orientation.w)).toBe(true);
            }
            sleeveX.push(pieces.find((p) => p.key === 'sleeve')!.position[0]);
        }
        // Sleeve slides in along the box length as it closes.
        expect(sleeveX[0]).toBeGreaterThan(sleeveX[1]);
        expect(sleeveX[1]).toBeGreaterThan(sleeveX[2]);
        // Closed: sleeve band wraps the box, centred on it in x.
        const closed = buildAssembly('flip-top-renovate', result, 1, 0.5);
        const tray = closed.find((p) => p.key === 'tray')!;
        const sleeve = closed.find((p) => p.key === 'sleeve')!;
        const centre = (piece: typeof tray) => {
            const b = foldedBounds(piece.result.panels, 1, piece.orientation);
            return [(b.min.x + b.max.x) / 2 + piece.position[0],
                (b.min.y + b.max.y) / 2 + piece.position[1],
                (b.min.z + b.max.z) / 2 + piece.position[2]];
        };
        const tc = centre(tray), sc = centre(sleeve);
        expect(Math.abs(sc[0] - tc[0])).toBeLessThan(1);
        expect(Math.abs(sc[1] - tc[1])).toBeLessThan(1);
        expect(Math.abs(sc[2] - tc[2])).toBeLessThan(1);
    });
});
