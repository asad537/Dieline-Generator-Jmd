import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { flapMarks } from '@/components/editor/flapAnnotations';
import { pickerMaterialGroups } from '@/components/editor/pickerMaterialGroups';
import snapshot from '@/fixtures/dielines/catalogue-local-20261221.json';
import type { BoxParams, FlapKey } from '@/types/design';
import { dielineToDxf } from '../export/dxf';
import { buildPrintPdf } from '../export/pdf';
import { dielineToSvg } from '../export/svg';
import { buildAssembly } from '../three/assembly';
import { foldShape, foldedBounds } from '../three/foldShape';
import { clampThickness, registerMaterials, thicknessRange, type RegisteredMaterial } from '../three/materials';
import { catalogueCaliper, catalogueMeasurement, drawingForMaterial, isManufactureTemplate } from './catalogueMeasurements';
import { flapFields, flapGroups } from './flaps';
import { area, extractPart, generateDieline, union, validateParams } from './index';
import { RENOVATE_157080_CALIBRATION } from './styles/flip-top-renovate';

/**
 * Pacdora 157080 Packaging Renovate Box, public page + free DXF download
 * 2026-12-23 (no login): Manufacture 150 x 60 x 60 mm, 350g white t=0.5,
 * design area (= cut bounds in the DXF) 385.0 x 399.35 mm. Authoritative
 * sweep 2026-12-23 recorded exact design areas for every enabled grade
 * (see packagingRenovate157080Sweep.test.ts); window options not checked.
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
    'kraft-190g': 0.26, 'kraft-250g': 0.33, 'kraft-350g': 0.46, 'kraft-custom': 0.5,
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
            expect(r.overallSize.height, `t=${t} height`).toBeCloseTo(height, 2); // sweep display precision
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
        const kraft = generateDieline(drawingForMaterial({ ...fresh, thickness: 0.26 }, 'kraft-190g'));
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

    it('blue flap labels on the dieline match the Details fields, Pacdora style', () => {
        const r = generateDieline(fresh);
        const main = flapMarks(r, fresh, 'outside', null);
        expect(main.map((m) => [m.key, m.text])).toEqual([
            ['renovateWing', '69.5'], ['renovateLid', '84.9'], ['renovateSleeve', '90'],
            ['partGap', '6'], ['bleed', '3'],
        ]);
        expect(main.every((m) => m.reference)).toBe(true); // plain blue, no chip
        // Each arrow spans its flap: wing/sleeve/gap horizontal, lid vertical.
        const span = (key: string) => {
            const m = main.find((q) => q.key === key)!;
            return Math.hypot(m.line!.b.x - m.line!.a.x, m.line!.b.y - m.line!.a.y);
        };
        expect(span('renovateWing')).toBeCloseTo(69.5, 6);
        expect(span('renovateLid')).toBeCloseTo(84.853, 3);
        expect(span('renovateSleeve')).toBeCloseTo(90, 6);
        expect(span('partGap')).toBeCloseTo(6, 6);
        // Sub-fields appear when their group is open; values follow edits.
        const edited = { ...fresh, flapSizes: { standard: true, renovateTip: 23, renovateGlue: 23 } };
        const lidMarks = flapMarks(generateDieline(edited), edited, 'outside', 'renovateLid');
        expect(lidMarks.map((m) => [m.key, m.text])).toEqual([['renovateLid', '84.9'], ['renovateTip', '23']]);
        const sleeveMarks = flapMarks(generateDieline(edited), edited, 'outside', 'renovateSleeve');
        expect(sleeveMarks.map((m) => [m.key, m.text])).toEqual([['renovateSleeve', '90'], ['renovateGlue', '23']]);
        // Inside view mirrors onto the same flaps.
        const inside = flapMarks(r, fresh, 'inside', null);
        expect(inside.map((m) => m.key)).toEqual(main.map((m) => m.key));
        expect(inside[0].at.x).toBeCloseTo(r.overallSize.width - main[0].at.x, 6);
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
        // Closed (Pacdora 3D): horizontal long prism 150 x 60 x 60, sleeve
        // flush at one end covering the majority of the length, short
        // exposed end, oval holes concealed under the sleeve / at the back.
        const closed = buildAssembly('flip-top-renovate', result, 1, 0.5);
        const tray = closed.find((p) => p.key === 'tray')!;
        const sleeve = closed.find((p) => p.key === 'sleeve')!;
        const worldBox = (piece: typeof tray) => {
            const b = foldedBounds(piece.result.panels, 1, piece.orientation);
            return {
                min: [b.min.x + piece.position[0], b.min.y + piece.position[1], b.min.z + piece.position[2]],
                max: [b.max.x + piece.position[0], b.max.y + piece.position[1], b.max.z + piece.position[2]],
            };
        };
        const tb = worldBox(tray), sb = worldBox(sleeve);
        const size = (b: typeof tb) => b.max.map((v, i) => v - b.min[i]);
        // Tray is the 150-long prism with a ~60 x 60 cross-section (was
        // 150 x 94.4 x 120.5 with rigid wing/lid plates sticking out).
        expect(size(tb)[0]).toBeCloseTo(150, 1);
        expect(size(tb)[1]).toBeCloseTo(60, 1);
        expect(size(tb)[2]).toBeCloseTo(61, 1);
        // Whole closed assembly stays within the sleeve cross-section.
        const overall = [0, 1, 2].map((i) =>
            Math.max(tb.max[i], sb.max[i]) - Math.min(tb.min[i], sb.min[i]));
        expect(overall[0]).toBeCloseTo(150, 1);
        expect(overall[1]).toBeLessThan(63);
        expect(overall[2]).toBeLessThan(63);
        expect(Math.min(tb.min[1], sb.min[1])).toBeGreaterThanOrEqual(0);
        // Sleeve flush with the left end, covering 90 of the 150 length;
        // centres align in y/z so the band wraps the box body.
        expect(sb.min[0]).toBeCloseTo(tb.min[0], 1);
        expect(size(sb)[0]).toBeCloseTo(90, 1);
        expect(size(sb)[0] / size(tb)[0]).toBeGreaterThan(0.5);
        expect(tb.max[0] - sb.max[0]).toBeCloseTo(60, 1); // exposed short end
        // Exposed-end diagonal seams are OUTSIDE the end/top faces, not
        // buried in the wing core's board: gusset tails stack two layers
        // out over the end face, wing top strips one layer over the top.
        for (const id of ['wing-left-tail', 'wing-right-tail']) {
            expect(tray.result.panels.find((p) => p.id === id)!.stackLayer, id).toBe(2);
        }
        for (const id of ['wing-left-top', 'wing-right-top']) {
            expect(tray.result.panels.find((p) => p.id === id)!.stackLayer, id).toBe(-1);
        }
        expect(Math.abs((sb.min[1] + sb.max[1]) / 2 - (tb.min[1] + tb.max[1]) / 2)).toBeLessThan(1);
        expect(Math.abs((sb.min[2] + sb.max[2]) / 2 - (tb.min[2] + tb.max[2]) / 2)).toBeLessThan(1);
        // Oval holes sit on the back face (z < 0), never on the exposed
        // front; the two under the sleeve's x-range are covered by it.
        const shape = foldShape(tray.result.panels, 1);
        const lid = tray.result.panels.find((p) => p.id === 'lid')!;
        expect(lid.holes).toHaveLength(3);
        let covered = 0;
        for (const hole of lid.holes!) {
            const pts = hole.map((q) => shape.place('lid', q).point
                .applyQuaternion(tray.orientation)
                .add(new Vector3(...tray.position)));
            expect(Math.max(...pts.map((v) => v.z))).toBeLessThan(0);
            expect(Math.min(...pts.map((v) => v.y))).toBeGreaterThanOrEqual(tb.min[1] - 0.01);
            if (Math.min(...pts.map((v) => v.x)) >= sb.min[0]
                && Math.max(...pts.map((v) => v.x)) <= sb.max[0]) covered++;
        }
        expect(covered).toBe(2);
        // Nothing dips below the floor while folding either.
        for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
            for (const piece of buildAssembly('flip-top-renovate', result, progress, 0.5)) {
                const b = foldedBounds(piece.result.panels, piece.fold, piece.orientation);
                expect(b.min.y + piece.position[1]).toBeGreaterThanOrEqual(-0.01);
            }
        }
    });

    it('thickness is editable inside Pacdora range per grade and regenerates dieline + labels', () => {
        const ranges: Record<string, [number, number]> = {
            'corrugated-n': [0.8, 1], 'corrugated-f': [1, 1.2], 'corrugated-e': [1.1, 2],
            'corrugated-b': [2.5, 3], 'corrugated-custom': [0.8, 3],
            'white-custom': [0.2, 0.8], 'kraft-custom': [0.2, 0.8], 'art-custom': [0.2, 0.5],
            // Deployed-library slug variants must not lock the stepper.
            'corrugated-b-275': [2.5, 3], 'b-flute': [2.5, 3],
        };
        for (const [slug, [min, max]] of Object.entries(ranges)) {
            const range = thicknessRange(fresh, slug);
            expect(range, slug).toEqual({ min, max, fixed: false });
            expect(clampThickness(min - 1, range, slug)).toBeGreaterThanOrEqual(min);
            expect(clampThickness(max + 1, range, slug)).toBe(max);
            // Editing thickness inside the range regenerates geometry/labels.
            const thin = generateDieline(drawingForMaterial({ ...fresh, thickness: min }, slug.startsWith('corrugated') || slug.includes('flute') ? 'corrugated-b' : slug));
            const thick = generateDieline(drawingForMaterial({ ...fresh, thickness: max }, slug.startsWith('corrugated') || slug.includes('flute') ? 'corrugated-b' : slug));
            expect(thick.overallSize, slug).not.toEqual(thin.overallSize);
            expect(signature({ ...fresh, thickness: max })).not.toBe(signature({ ...fresh, thickness: min }));
        }
        // B-flute at Pacdora's 2.5 mm floor vs 3 mm top: overall labels move.
        const b25 = generateDieline({ ...fresh, thickness: 2.5 });
        const b30 = generateDieline({ ...fresh, thickness: 3 });
        expect(b30.overallSize.width).toBeCloseTo(384, 6); // sweep: B width drops below E
        expect(b30.overallSize.height).toBeGreaterThan(b25.overallSize.height);
    }, 30000);

    it('final audit: flap defaults/min/max clamp, bleed/safe, glue/slots, export dims, 3D board', () => {
        const fields = flapFields(fresh);
        const expectField = (k: string, v: number, min: number, max: number) => {
            const f = (fields as Record<string, {value:number;min:number;max:number}>)[k];
            expect(f, k).toBeTruthy();
            expect(f.value).toBeCloseTo(v, 3); expect(f.min).toBeCloseTo(min, 3); expect(f.max).toBeCloseTo(max, 3);
        };
        expectField('renovateWing', 69.5, 5, 90);
        expectField('renovateLid', 84.9, 30, 160);
        expectField('renovateTip', 13, 0, 60);
        expectField('renovateSleeve', 90, 10, 150);
        expectField('renovateGlue', 13, 0, 40);
        expectField('partGap', 6, 0, 80);
        expectField('bleed', 3, 0, 10);
        // Out-of-range flap values clamp to min/max geometry.
        const over = signature({ ...fresh, flapSizes: { renovateWing: 9999 } });
        const atMax = signature({ ...fresh, flapSizes: { renovateWing: 90 } });
        expect(over).toBe(atMax);
        const r = generateDieline(fresh);
        expect(r.bleed).toBe(3);
        expect(r.bleedPath).toBeTruthy();
        expect(r.safePath).toBeTruthy();
        expect(r.cutPath).toBeTruthy();
        expect(r.creasePaths.length).toBeGreaterThan(5);
        // Glue trapezoid + edge slots + oval lock holes present.
        expect(r.panels.some((p) => /glue/i.test(p.id + p.name))).toBe(true);
        expect(r.panels.find((p) => p.id === 'lid')!.holes).toHaveLength(3);
        expect(r.panels.filter((p) => p.id.includes('-tab-'))).toHaveLength(4); // 9.5 side tabs w/ edge slots in outline
        // Export dimensions carry the design area.
        const svg = dielineToSvg(r);
        expect(svg).toContain('385');
        const dxf = dielineToDxf(r);
        expect(dxf).toContain('385');
        // 3D board thickness lifts pieces; animation progress folds both.
        const thin = buildAssembly('flip-top-renovate', r, 1, 0.5);
        const thick = buildAssembly('flip-top-renovate', r, 1, 3);
        expect(thick[0].position[1]).not.toBeCloseTo(thin[0].position[1], 6);
        expect(buildAssembly('flip-top-renovate', r, 0.5, 0.5).every((x) => x.fold === 0.5)).toBe(true);
    }, 30000);
});
