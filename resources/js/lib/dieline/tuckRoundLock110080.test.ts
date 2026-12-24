import { describe, expect, it } from 'vitest';
import { pickerMaterialGroups } from '@/components/editor/pickerMaterialGroups';
import snapshot from '@/fixtures/dielines/catalogue-local-20261221.json';
import type { BoxParams, FlapKey } from '@/types/design';
import { dielineToDxf } from '../export/dxf';
import { buildPrintPdf } from '../export/pdf';
import { dielineToSvg } from '../export/svg';
import { buildAssembly } from '../three/assembly';
import { foldedBounds } from '../three/foldShape';
import { buildFoldTree, panelMatrices, toWorld } from '../three/foldTree';
import { registerMaterials, type RegisteredMaterial } from '../three/materials';
import { catalogueCaliper, catalogueMeasurement, drawingForMaterial, isManufactureTemplate } from './catalogueMeasurements';
import { flapFields, flapGroups } from './flaps';
import { area, generateDieline, union, validateParams } from './index';
import { TUCK_ROUND_LOCK_CALIBRATION } from './styles/tuck-round-lock';

/**
 * Pacdora 110080 round lock / mortiselock, public page + free DXF download
 * (no login) 2026-12-23, Manufacture 230 x 10 x 310 mm. Recorded design
 * areas (= cut bounds, as in the DXF) from the exact per-grade sweep:
 * paper grades 488 wide, heights 469.25-469.5 by caliper; corrugated
 * N/F/E/B/Custom all 487 x 469.5. See DESIGN_AREAS below.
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

/** Enabled grades on Pacdora 110080 with sweep calipers (thickness on selection). */
const GRADES: Record<string, number> = {
    'white-210g': 0.27, 'white-250g': 0.35, 'white-300g': 0.42, 'white-350g': 0.5, 'white-400g': 0.55, 'white-custom': 0.5,
    'kraft-190g': 0.26, 'kraft-250g': 0.33, 'kraft-350g': 0.46, 'kraft-custom': 0.5,
    'art-200g': 0.2, 'art-350g': 0.32, 'art-custom': 0.2,
    'corrugated-n': 1, 'corrugated-f': 1.2, 'corrugated-e': 1.5, 'corrugated-b': 3, 'corrugated-custom': 1.5,
};
/** Exact design areas from the Pacdora sweep, per enabled grade. */
const DESIGN_AREAS: Record<string, [number, number]> = {
    'white-210g': [488, 469.37], 'white-250g': [488, 469.35], 'white-300g': [488, 469.27],
    'white-350g': [488, 469.25], 'white-400g': [488, 469.5], 'white-custom': [488, 469.25],
    'kraft-190g': [488, 469.36], 'kraft-250g': [488, 469.33], 'kraft-350g': [488, 469.26],
    'art-200g': [488, 469.4], 'art-350g': [488, 469.32],
    'corrugated-n': [487, 469.5], 'corrugated-f': [487, 469.5], 'corrugated-e': [487, 469.5],
    'corrugated-b': [487, 469.5], 'corrugated-custom': [487, 469.5],
};
/** Greyed out on Pacdora: shown disabled, never selectable. */
const GREYED = ['kraft-120g', 'corrugated-c', 'corrugated-be', 'corrugated-a', 'corrugated-bb',
    'corrugated-bc', 'corrugated-ab', 'corrugated-ac', 'corrugated-aa', 'corrugated-bcb',
    'corrugated-bac', 'corrugated-baa', 'corrugated-aca', 'corrugated-aaa'];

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

    it('matches the exact design-area sweep for every enabled grade', () => {
        for (const [stock, [width, height]] of Object.entries(DESIGN_AREAS)) {
            const caliper = catalogueCaliper(fresh, stock, GRADES[stock]) ?? GRADES[stock];
            const r = generateDieline(drawingForMaterial({ ...fresh, thickness: caliper }, stock));
            expect(r.overallSize.width, `${stock} width`).toBeCloseTo(width, 6);
            expect(r.overallSize.height, `${stock} height`).toBeCloseTo(height, 6);
        }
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


    it('matches DXF fixture coordinates point by point at defaults', () => {
        // DXF (y-up, one blank x 0..488, y 3..472.25) mapped to generator
        // coords (x, 472.25 - y). Every value below is read from the fixture.
        const r = generateDieline(fresh);
        const panel = (id: string) => r.panels.find((q) => q.id === id)!;
        const bb = (pts: { x: number; y: number }[]) => [
            Math.min(...pts.map((q) => q.x)), Math.min(...pts.map((q) => q.y)),
            Math.max(...pts.map((q) => q.x)), Math.max(...pts.map((q) => q.y)),
        ];
        expect(r.overallSize).toEqual({ width: 488, height: 469.25 });
        expect(bb(panel('front').polygon)).toEqual([248.5, 140, 478.5, 450]);
        expect(bb(panel('back').polygon)).toEqual([8.5, 140.5, 238.5, 449.5]); // 230 x 309
        expect(bb(panel('lid-wall').polygon)).toEqual([248.5, 129.5, 478.5, 140]);
        expect(bb(panel('arch-flap').polygon)).toEqual([248.5, 0, 478.5, 129.5]); // straight 52 + rise 77.5
        expect(bb(panel('arch-flap').holes![0])).toEqual([357.5, 40, 369.5, 85.5]); // slot 12 x 45.5
        expect(bb(panel('bottom-wall').polygon)).toEqual([248.5, 450, 478.5, 459.25]);
        expect(bb(panel('bottom-tuck').polygon)).toEqual([249, 459.25, 478, 469.25]);
        expect(panel('bottom-tuck').hinge).toEqual({ a: { x: 259.5, y: 459.25 }, b: { x: 467.5, y: 459.25 } });
        // Spine/side strips are split at the dust creases for 3D folding;
        // the union still spans the exact DXF outline (tips 13 past creases).
        const stripBb = (id: string) => bb(r.panels
            .filter((q) => q.id === id || q.id.startsWith(`${id}-dust-`))
            .flatMap((q) => q.polygon));
        expect(stripBb('spine')).toEqual([238.5, 127, 248.5, 463]);
        expect(stripBb('side-strip')).toEqual([478.5, 127, 488, 463]);
        // Glue taper 15 degrees: tip inset 8.5*tan(15) = 2.2776.
        const glue = panel('glue').polygon;
        expect(glue[1].x).toBe(0); expect(glue[1].y).toBeCloseTo(142.7776, 3);
        expect(glue[2].y).toBeCloseTo(447.2224, 3);
        // Round lock: slits span centres 118.5/128.5 +/- r21.5, relief arcs
        // reach 1.5 past the crease ends (lock centre y 207.5).
        const slits = panel('back').slits!.flatMap((q) => [q.a, q.b]);
        expect(bb(slits)).toEqual([97, 183, 150, 232]);
        expect(panel('back').creases).toEqual([
            { a: { x: 118.5, y: 186 }, b: { x: 118.5, y: 229 } },
            { a: { x: 128.5, y: 186 }, b: { x: 128.5, y: 229 } },
        ]);
        // Dust creases at front top/bottom +0.5/-0.5, partial spans as in
        // DXF; they are the dust panels' hinges now.
        const dust = ['spine-dust-top', 'spine-dust-bottom', 'side-strip-dust-top', 'side-strip-dust-bottom']
            .map((id) => panel(id).hinge!);
        expect(dust.map((q) => [q.a.x, q.a.y, q.b.x, q.b.y])).toEqual([
            [238.8, 140.5, 247.43, 140.5], [238.8, 449.5, 247.43, 449.5],
            [479.57, 140.5, 488, 140.5], [479.57, 449.5, 488, 449.5],
        ].map((row) => row.map((v) => expect.closeTo(v, 1))));
        // Bleed 3 around printable panels (glue excluded): DXF bleed bounds
        // x 5.5..491, y -3..472.25 in generator coords.
        const nums = [...r.bleedPath.matchAll(/-?\d+\.\d+|-?\d+/g)].map((m) => parseFloat(m[0]));
        const xs = nums.filter((_, i) => i % 2 === 0); const ys = nums.filter((_, i) => i % 2 === 1);
        expect(Math.min(...xs)).toBeCloseTo(5.5, 1);
        expect(Math.max(...xs)).toBeCloseTo(491, 1);
        expect(Math.min(...ys)).toBeCloseTo(-3, 1);
        expect(Math.max(...ys)).toBeCloseTo(472.25, 1);
    });

    it('every category and grade one-by-one changes the dieline geometry', { timeout: 120_000 }, () => {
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
            if (['white-210g', 'kraft-250g', 'art-350g', 'corrugated-b'].includes(stock)) categories.set(category, sig);
        }
        for (const stock of GREYED) {
            const item = byValue.get(stock);
            if (item) expect(item.disabled, stock).toBe(true);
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
        for (const t of [0.14, 0.27, 0.5, 1.5, 2.5, 3]) {
            const r = generateDieline({ ...fresh, thickness: t });
            const arch = r.panels.find((p) => p.id === 'arch-flap')!;
            expect(arch.holes).toHaveLength(1);
            const slot = arch.holes![0];
            const slotW = Math.max(...slot.map((q) => q.x)) - Math.min(...slot.map((q) => q.x));
            const slotH = Math.max(...slot.map((q) => q.y)) - Math.min(...slot.map((q) => q.y));
            // Paper DXF slot 12 x 45.5 at t=0.5; B-flute DXF 22 x 58 at t=3.
            expect(slotW, `t=${t}`).toBeCloseTo(t >= 1 ? 10 + 4 * t : 11.5 + t, 1);
            expect(slotH, `t=${t}`).toBeCloseTo(t >= 1 ? 43 + 5 * t : 45 + t, 1);
            const back = r.panels.find((p) => p.id === 'back')!;
            expect(back.creases).toHaveLength(2);
            const neck = Math.abs(back.creases![1].a.x - back.creases![0].a.x);
            expect(neck, `t=${t}`).toBeCloseTo(10, 6); // neck 10 in both DXFs
            const slitXs = back.slits!.flatMap((s) => [s.a.x, s.b.x]);
            expect(Math.max(...slitXs) - Math.min(...slitXs)).toBeCloseTo(53, 6); // r21.5 both DXFs
        }
    });

    it('matches corrugated B-flute t=3 DXF edge to edge (bleed/crease/cut)', () => {
        // Pacdora DXF 2026-12-24, fixture
        // tuck-round-lock-110080-230x10x310-corrugated-b-3mm-reference.dxf
        // (blank twice offset (30,60); one blank x 0..487, y 5..474.5 in DXF
        // coords, mapped to generator (x, 474.5 - y)). Design 487 x 469.5.
        const params = drawingForMaterial({ ...fresh, thickness: 3 }, 'corrugated-b');
        const r = generateDieline(params);
        const panel = (id: string) => r.panels.find((q) => q.id === id)!;
        const bb = (pts: { x: number; y: number }[]) => [
            Math.min(...pts.map((q) => q.x)), Math.min(...pts.map((q) => q.y)),
            Math.max(...pts.map((q) => q.x)), Math.max(...pts.map((q) => q.y)),
        ];
        expect(r.overallSize).toEqual({ width: 487, height: 469.5 });
        expect(bb(panel('front').polygon)).toEqual([248, 142.5, 478, 452.5]);
        expect(bb(panel('back').polygon)).toEqual([8, 144.25, 238, 450.75]); // glue 8, back 306.5
        expect(bb(panel('lid-wall').polygon)).toEqual([248, 129.5, 478, 142.5]); // lid wall 13 = W + t
        expect(bb(panel('arch-flap').polygon)).toEqual([248, 0, 478, 129.5]); // arch unchanged
        expect(bb(panel('arch-flap').holes![0])).toEqual([352, 22.5, 374, 80.5]); // slot 22 x 58
        expect(bb(panel('bottom-wall').polygon)).toEqual([248, 452.5, 478, 459.5]); // wall 7 = W - t
        expect(bb(panel('bottom-tuck').polygon)).toEqual([251, 459.5, 475, 469.5]); // tuck inset 3
        expect(panel('bottom-tuck').hinge).toEqual({ a: { x: 259, y: 459.5 }, b: { x: 467, y: 459.5 } });
        expect(panel('bottom-wall').slits).toEqual([
            { a: { x: 259, y: 456.5 }, b: { x: 259, y: 459.5 } },
            { a: { x: 467, y: 456.5 }, b: { x: 467, y: 459.5 } },
        ]);
        const stripBb = (id: string) => bb(r.panels
            .filter((q) => q.id === id || q.id.startsWith(`${id}-dust-`))
            .flatMap((q) => q.polygon));
        expect(stripBb('spine')).toEqual([238, 129.5, 248, 465.5]); // dust tips 13 past creases
        expect(stripBb('side-strip')).toEqual([478, 129.5, 487, 465.5]); // side strip 9
        const glue = panel('glue').polygon;
        expect(glue[1].x).toBe(0); expect(glue[1].y).toBeCloseTo(146.394, 3); // 8*tan15 taper
        expect(glue[2].y).toBeCloseTo(448.606, 3);
        // Lock unchanged: centres 118/128, r21.5, relief to 1.5 past creases.
        const slits = panel('back').slits!.flatMap((q) => [q.a, q.b]);
        expect(bb(slits)).toEqual([96.5, 185.5, 149.5, 234.5]);
        expect(panel('back').creases).toEqual([
            { a: { x: 118, y: 188.5 }, b: { x: 118, y: 231.5 } },
            { a: { x: 128, y: 188.5 }, b: { x: 128, y: 231.5 } },
        ]);
        // Dust creases offset 1.75 from front creases, DXF spans.
        const dust = ['spine-dust-top', 'spine-dust-bottom', 'side-strip-dust-top', 'side-strip-dust-bottom']
            .map((id) => panel(id).hinge!);
        expect(dust.map((q) => [q.a.x, q.a.y, q.b.x, q.b.y])).toEqual([
            [241, 144.25, 246.25, 144.25], [241, 450.75, 246.25, 450.75],
            [479.75, 144.25, 487, 144.25], [479.75, 450.75, 487, 450.75],
        ]);
        // Bleed 5 on corrugated (paper 3): DXF bleed bounds x 3..492,
        // y -4.962..474.5 (arch spline approx of the 5 offset).
        const nums = [...r.bleedPath.matchAll(/-?\d+\.\d+|-?\d+/g)].map((m) => parseFloat(m[0]));
        const xs = nums.filter((_, i) => i % 2 === 0); const ys = nums.filter((_, i) => i % 2 === 1);
        expect(Math.min(...xs)).toBeCloseTo(3, 1);
        expect(Math.max(...xs)).toBeCloseTo(492, 1);
        expect(Math.min(...ys)).toBeCloseTo(-5, 1);
        expect(Math.max(...ys)).toBeCloseTo(474.5, 1);
        // Flap defaults shown for corrugated are the DXF values.
        const fields = flapFields(params);
        expect(fields.roundLockGlue.value).toBe(8);
        expect(fields.roundLockSide.value).toBe(9);
        expect(fields.roundLockLidWall.value).toBe(13);
        expect(fields.roundLockSlotWidth.value).toBe(22);
        expect(fields.roundLockSlotHeight.value).toBe(58);
        expect(fields.roundLockBottom.value).toBe(17);
        expect(fields.bleed.value).toBe(5);
        // Edited B thickness 2.5: DXF-verified 2026-12-24 (see har-flute test).
        const edited = generateDieline(drawingForMaterial({ ...fresh, thickness: 2.5 }, 'corrugated-b'));
        expect(edited.overallSize).toEqual({ width: 487, height: 469.5 });
        const eArch = edited.panels.find((q) => q.id === 'arch-flap')!;
        expect(bb(eArch.holes![0])).toEqual([353, 26, 373, 81.5]);
        expect(bb(edited.panels.find((q) => q.id === 'lid-wall')!.polygon)).toEqual([248, 129.5, 478, 142]);
        expect(signature({ ...params, thickness: 2.5 })).not.toBe(signature(params));
    });

    it('matches every corrugated flute DXF edge to edge (N/F/E/B2.5/B3)', () => {
        // Pacdora DXFs 2026-12-24, one blank x 0..487 y 5..474.5 mapped to
        // generator (x, 474.5-y). Measured: back 308/307.6/307/306.5/306.5,
        // dust crease offset 1/1.2/1.5/1.75/1.75, slot (10+4t)x(43+5t),
        // lid 10+t, bottom wall 10-t, tuck inset/notch/slit t, bleed 5.
        const cases: [string, number, number, number][] = [
            ['corrugated-n', 1, 308, 1], ['corrugated-f', 1.2, 307.6, 1.2],
            ['corrugated-e', 1.5, 307, 1.5], ['corrugated-b', 2.5, 306.5, 1.75],
            ['corrugated-b', 3, 306.5, 1.75],
        ];
        for (const [stock, t, backH, dustOff] of cases) {
            const r = generateDieline(drawingForMaterial({ ...fresh, thickness: t }, stock));
            const panel = (id: string) => r.panels.find((q) => q.id === id)!;
            const bb = (pts: { x: number; y: number }[]) => [
                Math.min(...pts.map((q) => q.x)), Math.min(...pts.map((q) => q.y)),
                Math.max(...pts.map((q) => q.x)), Math.max(...pts.map((q) => q.y)),
            ];
            expect(r.overallSize, stock + t).toEqual({ width: 487, height: 469.5 });
            const back = bb(panel('back').polygon);
            expect(back[3] - back[1], `back ${t}`).toBeCloseTo(backH, 6);
            expect(bb(panel('lid-wall').polygon)[3] - bb(panel('lid-wall').polygon)[1]).toBeCloseTo(10 + t, 6);
            expect(bb(panel('bottom-wall').polygon)[3] - bb(panel('bottom-wall').polygon)[1]).toBeCloseTo(10 - t, 6);
            const slot = bb(panel('arch-flap').holes![0]);
            expect(slot[2] - slot[0]).toBeCloseTo(10 + 4 * t, 6);
            expect(slot[3] - slot[1]).toBeCloseTo(43 + 5 * t, 6);
            expect(bb(panel('bottom-tuck').polygon)[0]).toBeCloseTo(248 + t, 6);
            expect(panel('bottom-wall').slits![0].b.y - panel('bottom-wall').slits![0].a.y).toBeCloseTo(t, 6);
            const dust = panel('spine-dust-top').hinge!;
            expect(dust.a.y - bb(panel('front').polygon)[1]).toBeCloseTo(dustOff, 6);
            expect(dust.a.x).toBeCloseTo(238 + t, 6);
            expect(flapFields(drawingForMaterial({ ...fresh, thickness: t }, stock)).bleed.value).toBe(5);
            // 3D: open (0) is the flat blank, closed (1) thin envelope.
            const open = foldedBounds(r.panels, 0, buildAssembly('tuck-round-lock', r, 0, t)[0].orientation);
            const openSize = open.max.clone().sub(open.min);
            expect(Math.max(openSize.x, openSize.y, openSize.z)).toBeGreaterThan(400);
            const closed = foldedBounds(r.panels, 1, buildAssembly('tuck-round-lock', r, 1, t)[0].orientation);
            const size = closed.max.clone().sub(closed.min);
            expect(size.x, `3d x ${t}`).toBeCloseTo(230, 0);
            expect(size.y, `3d y ${t}`).toBeCloseTo(310, 0);
            expect(size.z, `3d z ${t}`).toBeLessThan(20);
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
        const tree = buildFoldTree(result.panels);
        for (const progress of [0, 0.5, 1]) {
            const pieces = buildAssembly('tuck-round-lock', result, progress, 0.5);
            expect(pieces.length).toBeGreaterThan(0);
            // Every panel transform is finite at every stage.
            for (const m of panelMatrices(tree, progress).values()) {
                expect(m.elements.every(Number.isFinite)).toBe(true);
            }
        }
        // Closed: back sits one width (10mm) behind the front, the arched
        // flap lies over the back, and its mortise slot lands on the round
        // lock centre in the back panel (both ~67mm below the top edge).
        const mats = panelMatrices(tree, 1);
        const centre = (id: string) => {
            const panel = result.panels.find((p) => p.id === id)!;
            const cx = panel.polygon.reduce((s, q) => s + q.x, 0) / panel.polygon.length;
            const cy = panel.polygon.reduce((s, q) => s + q.y, 0) / panel.polygon.length;
            return toWorld({ x: cx, y: cy }).applyMatrix4(mats.get(id)!);
        };
        expect(centre('back').y - centre('front').y).toBeCloseTo(10, 0);
        expect(centre('arch-flap').y).toBeGreaterThan(centre('back').y);
        const arch = result.panels.find((p) => p.id === 'arch-flap')!;
        const slot = arch.holes![0];
        const slotCentre = toWorld({
            x: slot.reduce((s, q) => s + q.x, 0) / slot.length,
            y: slot.reduce((s, q) => s + q.y, 0) / slot.length,
        }).applyMatrix4(mats.get('arch-flap')!);
        const back = result.panels.find((p) => p.id === 'back')!;
        const lockCentre = toWorld({
            x: back.creases!.reduce((s, c) => s + c.a.x + c.b.x, 0) / (back.creases!.length * 2),
            y: back.creases!.reduce((s, c) => s + c.a.y + c.b.y, 0) / (back.creases!.length * 2),
        }).applyMatrix4(mats.get('back')!);
        // Slot and lock coincide in the sheet plane (x/z), slot just above back.
        expect(Math.abs(slotCentre.x - lockCentre.x)).toBeLessThan(2);
        expect(Math.abs(slotCentre.z - lockCentre.z)).toBeLessThan(2);
        expect(slotCentre.y).toBeGreaterThan(lockCentre.y);
        expect(slotCentre.y - lockCentre.y).toBeLessThan(2);
        // Pacdora closed 3D (verified 2026-12-23): flat envelope
        // 230 x 310 x ~10, straight top edge, arched flap folded down
        // over the camera-facing lock face, slot centred in the upper
        // front, round lock hidden under the flap. The spine/side dust
        // tips fold in under the lid/bottom walls instead of sticking
        // out past the top/bottom edges (closed height was 336).
        const piece = buildAssembly('tuck-round-lock', result, 1, 0.5)[0];
        const box = foldedBounds(result.panels, 1, piece.orientation);
        const size = box.max.clone().sub(box.min);
        expect(size.x).toBeCloseTo(230, 0);
        expect(size.y).toBeCloseTo(310, 0);
        expect(size.z).toBeCloseTo(10.5, 0);
        const oriented = (v: typeof slotCentre) => v.clone().applyQuaternion(piece.orientation);
        const archC = oriented(centre('arch-flap'));
        const backC = oriented(centre('back'));
        const frontC = oriented(centre('front'));
        expect(archC.z).toBeGreaterThan(backC.z); // flap over the lock face
        expect(backC.z).toBeGreaterThan(frontC.z); // lock face toward camera
        const slotO = oriented(slotCentre);
        const lockO = oriented(lockCentre);
        expect(slotO.z).toBeGreaterThan(lockO.z); // lock hidden under flap
        expect(Math.abs(slotO.x - (box.min.x + box.max.x) / 2)).toBeLessThan(2);
        // Slot sits in the upper third of the closed front.
        expect(slotO.y).toBeGreaterThan(box.max.y - size.y / 3);
        expect(slotO.y).toBeLessThan(box.max.y);
    });

    it('arch flap folds down outside the back only after the lid wall closes', () => {
        const result = generateDieline(fresh);
        const arch = result.panels.find((p) => p.id === 'arch-flap')!;
        // External mortise flap, not a tuck tongue: no lid-following, or it
        // pre-bends flat into the back face while the lid wall is diagonal.
        expect(arch.foldFollow).toBeUndefined();
        expect(arch.foldStage).toEqual([0.75, 1]);
        const tree = buildFoldTree(result.panels);
        const orientation = buildAssembly('tuck-round-lock', result, 1, 0.5)[0].orientation;
        const centreAt = (id: string, progress: number) => {
            const panel = result.panels.find((p) => p.id === id)!;
            const cx = panel.polygon.reduce((s, q) => s + q.x, 0) / panel.polygon.length;
            const cy = panel.polygon.reduce((s, q) => s + q.y, 0) / panel.polygon.length;
            return toWorld({ x: cx, y: cy })
                .applyMatrix4(panelMatrices(tree, progress).get(id)!)
                .applyQuaternion(orientation);
        };
        // Lid wall still closing at 70%: arch rides straight with it, raised
        // above the top edge instead of already lying on the back face.
        expect(centreAt('arch-flap', 0.7).y).toBeGreaterThan(centreAt('back', 0.7).y + 150);
        // Swinging down at 85%: well clear of the back face it will cover.
        expect(centreAt('arch-flap', 0.85).z).toBeGreaterThan(centreAt('back', 0.85).z + 20);
        // Closed: flat over the back, one board proud of it, slot upper centre.
        const closedArch = centreAt('arch-flap', 1);
        const closedBack = centreAt('back', 1);
        expect(closedArch.z - closedBack.z).toBeCloseTo(0.5, 0);
        expect(Math.abs(closedArch.x - closedBack.x)).toBeLessThan(1);
    });
});
