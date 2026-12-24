import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { boxFlapPlaces } from '@/components/editor/boxFlapPlaces';
import { pickBasicDimensions } from '@/components/editor/dielineAnnotations';
import type { BoxParams, Pt } from '@/types/design';
import { dielineToDxf } from '../export/dxf';
import { buildPrintPdf } from '../export/pdf';
import { dielineToSvg } from '../export/svg';
import { buildAssembly } from '../three/assembly';
import { boxStock } from '../three/boxStock';
import { foldedBounds } from '../three/foldShape';
import { thicknessRange } from '../three/materials';
import { catalogueCaliper, catalogueMeasurement, isManufactureTemplate } from './catalogueMeasurements';
import { flapFields, flapGroups, resolveFlaps } from './flaps';
import { bounds } from './geometry';
import { generateDieline, isStyleSupported, newBoxParams } from './index';
import { FOUR_SIDED_CORNER_151240_PANELS, FOUR_SIDED_CORNER_151240_REFERENCE } from './styles/four-sided-corner-flip-top';

// Pacdora 151240 measured from the signed-in DXFs at factory defaults
// (120 mm cube: white board t = 0.5, bleed 3; N-flute t = 0.8, bleed 5,
// half 358.4 x 543.9, sheet 388.4 x 603.9). Paper grades beyond the
// default, thickness interpolation, custom sizes and the live 3D pose
// remain unverified.
const slug = 'four-sided-corner-flip-top-box';
const seed: BoxParams = { style: 'four-sided-corner-flip-top', length: 120, width: 120, depth: 120, thickness: 0.5, unit: 'mm', construction: 'folding' };
const fresh = newBoxParams(catalogueMeasurement(seed, slug)!.params);
const sheet = generateDieline(fresh);
const panel = (id: string) => sheet.panels.find((p) => p.id === id)!;
const size = (id: string) => bounds([panel(id).polygon]);

type Seg = { a: Pt; b: Pt };
const pathSegs = (path: string): Seg[] => {
    const pts = [...path.matchAll(/([MLZ])(?:(-?[\d.]+) (-?[\d.]+))?/g)]
        .map((m) => ({ cmd: m[1], x: +(m[2] ?? 0), y: +(m[3] ?? 0) }));
    const segs: Seg[] = [];
    let start: Pt | undefined;
    for (let i = 0; i < pts.length; i++) {
        if (pts[i].cmd === 'M') start = pts[i];
        else if (pts[i].cmd === 'L') segs.push({ a: pts[i - 1], b: pts[i] });
        else if (pts[i].cmd === 'Z' && start) segs.push({ a: pts[i - 1], b: start });
    }
    return segs;
};
const distToSeg = (p: Pt, s: Seg) => {
    const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y;
    const u = Math.max(0, Math.min(1, ((p.x - s.a.x) * dx + (p.y - s.a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p.x - s.a.x - u * dx, p.y - s.a.y - u * dy);
};
/** Worst distance from sampled points along `from` to the nearest segment in `to`. */
const worstGap = (from: Seg[], to: Seg[]) => {
    let worst = 0;
    let worstAt = '';
    for (const s of from) {
        const n = Math.max(2, Math.ceil(Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y) / 2));
        for (let i = 0; i <= n; i++) {
            const p = { x: s.a.x + ((s.b.x - s.a.x) * i) / n, y: s.a.y + ((s.b.y - s.a.y) * i) / n };
            const gap = Math.min(...to.map((q) => distToSeg(p, q)));
            if (gap > worst) { worst = gap; worstAt = JSON.stringify({ p, s }); }
        }
    }
    if (worst > 0.6) console.log('worstGap', worst, worstAt);
    return worst;
};

/** DXF LINE entities by layer, mapped into sheet coordinates (y flipped, cut top at 0). */
function dxfSegs(layer: string, file = 'pacdora-151240-120x120x120-white-0.5mm.dxf', top = 606): Seg[] {
    const lines = readFileSync(`tests/fixtures/${file}`, 'utf8').split(/\r?\n/);
    const segs: Seg[] = [];
    for (let i = 0; i + 1 < lines.length; i += 2) {
        if (lines[i].trim() !== '0' || !['LINE', 'SPLINE'].includes(lines[i + 1].trim())) continue;
        const d: Record<string, string[]> = {};
        for (let j = i + 2; j + 1 < lines.length && lines[j].trim() !== '0'; j += 2) (d[lines[j].trim()] ??= []).push(lines[j + 1].trim());
        if (d['8']?.[0] !== layer) continue;
        if (lines[i + 1].trim() === 'LINE') {
            segs.push({ a: { x: +d['10'][0], y: top - +d['20'][0] }, b: { x: +d['11'][0], y: top - +d['21'][0] } });
        } else {
            // Spline fillet at the lid hinge: its control polyline.
            const pts = d['10'].map((x, k) => ({ x: +x, y: top - +d['20'][k] }));
            for (let k = 1; k < pts.length; k++) segs.push({ a: pts[k - 1], b: pts[k] });
        }
    }
    return segs;
}

describe('151240 four-sided corner flip top (DXF-measured)', () => {
    it('preset opens at the 120 mm cube Manufacture size on white-350g', () => {
        expect(isStyleSupported('four-sided-corner-flip-top')).toBe(true);
        expect(catalogueMeasurement(seed, slug)?.material).toBe('white-350g');
        expect(fresh).toMatchObject({ length: 120, width: 120, depth: 120, thickness: 0.5, flapSizes: { standard: true } });
        expect(isManufactureTemplate(fresh, 'white-350g')).toBe(true);
    });

    it('two identical halves, overall cut and bleed exactly as the DXF', () => {
        expect(sheet.parts).toEqual(['base', 'lid']);
        for (const half of ['base', 'lid']) {
            expect(sheet.panels.filter((p) => p.part === half).map((p) => p.id))
                .toEqual(FOUR_SIDED_CORNER_151240_PANELS.map((n) => `${half}-${n}`));
        }
        expect(sheet.overallSize).toEqual(FOUR_SIDED_CORNER_151240_REFERENCE.overall);
        expect(size('base-center')).toMatchObject({ width: 120, height: 120 });
        expect(size('base-left').width).toBe(119.5); // D - t
        expect(size('base-front').height).toBe(119.5);
        expect(size('base-lid').width).toBeCloseTo(121, 5);
        expect(size('base-lid').height).toBeCloseTo(120.8, 5);
        expect(size('base-tuck').width).toBeCloseTo(121.4, 5);
        expect(size('base-tuck').height).toBeCloseTo(30.5, 5);
        expect(sheet.bleed).toBe(3);
        expect(sheet.dxfBleed).toBe(true);
        const bleedPts = [...sheet.bleedPath.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => ({ x: +m[1], y: +m[2] }));
        const bb = bounds([bleedPts]);
        expect(bb.width).toBeCloseTo(395, 1);
        expect(bb.height).toBeCloseTo(609, 1);
    });

    it('cut and crease edges match the DXF fixture both ways', () => {
        const cuts = pathSegs(sheet.cutPath);
        const creases = sheet.creasePaths.flatMap(pathSegs);
        // DXF spline fillets at the lid hinge are approximated by short chords.
        expect(worstGap(dxfSegs('cuts'), cuts)).toBeLessThan(0.6);
        expect(worstGap(cuts, dxfSegs('cuts'))).toBeLessThan(0.6);
        expect(worstGap(dxfSegs('folds'), creases)).toBeLessThan(0.05);
        expect(worstGap(creases, dxfSegs('folds'))).toBeLessThan(0.05);
        // Bleed outline stays on the DXF bleed envelope.
        const bleed = pathSegs(sheet.bleedPath);
        expect(worstGap(dxfSegs('bleeds'), bleed)).toBeLessThan(3.5);
    });

    it('N-flute t=0.8: half 358.4x543.9, sheet 388.4x603.9, bleed 5, edges match the DXF both ways', () => {
        const n = generateDieline({ ...fresh, thickness: 0.8 });
        expect(n.overallSize).toEqual(FOUR_SIDED_CORNER_151240_REFERENCE.nFlute.overall);
        const half = bounds(n.panels.filter((q) => q.part === 'base').map((q) => q.polygon));
        expect(half.width).toBeCloseTo(358.4, 5);
        expect(half.height).toBeCloseTo(543.9, 5);
        expect(resolveFlaps({ ...fresh, thickness: 0.8 })).toMatchObject({ cornerFlap: 17.5, tuck: 30.8, bleed: 5 });
        expect(n.bleed).toBe(5);
        const bleedPts = [...n.bleedPath.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => ({ x: +m[1], y: +m[2] }));
        const bb = bounds([bleedPts]);
        expect(bb.width).toBeCloseTo(398.4, 1);
        expect(bb.height).toBeCloseTo(613.9, 1);
        const at = (id: string) => bounds([n.panels.find((q) => q.id === id)!.polygon]);
        expect(at('base-left').width).toBeCloseTo(119.2, 5); // D - t
        expect(at('base-lid').width).toBeCloseTo(121.6, 5); // L + 2t
        expect(at('base-lid').height).toBeCloseTo(121.28, 5); // W + 1.6t (DXF rounds to 121.3)
        expect(at('base-tuck').height).toBeCloseTo(30.8, 5);
        expect(at('base-lock-strip').height).toBeCloseTo(32.3, 5); // strip 29.3 + tab 3
        expect(at('base-lid-wing-left').width).toBeCloseTo(30, 5);
        const file = 'pacdora-151240-120x120x120-n-0.8mm.dxf';
        const cuts = pathSegs(n.cutPath);
        const creases = n.creasePaths.flatMap(pathSegs);
        expect(worstGap(dxfSegs('cuts', file, 608.9), cuts)).toBeLessThan(0.6);
        expect(worstGap(cuts, dxfSegs('cuts', file, 608.9))).toBeLessThan(0.6);
        expect(worstGap(dxfSegs('folds', file, 608.9), creases)).toBeLessThan(0.05);
        expect(worstGap(creases, dxfSegs('folds', file, 608.9))).toBeLessThan(0.05);
        expect(worstGap(dxfSegs('bleeds', file, 608.9), pathSegs(n.bleedPath))).toBeLessThan(3.5);
    });

    it('thickness changes the geometry and corrugated bleed is 5 mm', () => {
        const thin = generateDieline({ ...fresh, thickness: 0.27 });
        const flute = generateDieline({ ...fresh, thickness: 1.5 });
        const wallW = (r: typeof sheet) => bounds([r.panels.find((p) => p.id === 'base-left')!.polygon]).width;
        expect(wallW(thin)).toBeCloseTo(119.73, 5);
        expect(wallW(flute)).toBeCloseTo(118.5, 5);
        expect(thin.bleed).toBe(3);
        expect(flute.bleed).toBe(5);
        expect(flute.overallSize.width).toBeCloseTo(387, 5);
        expect(generateDieline({ ...fresh, thickness: 1 }).overallSize).toEqual({ width: 388, height: 604.5 });
        const custom = generateDieline({ ...fresh, length: 200, width: 100, depth: 80 });
        expect(bounds([custom.panels.find((p) => p.id === 'base-center')!.polygon])).toMatchObject({ width: 200, height: 100 });
        expect(bounds([custom.panels.find((p) => p.id === 'base-front')!.polygon]).height).toBe(79.5);
    });

    it('cube DXFs 72/120/180: half, tuck D/4+t and locking strip scale exactly', () => {
        for (const cube of FOUR_SIDED_CORNER_151240_REFERENCE.cubes) {
            const s = generateDieline({ ...fresh, length: cube.size, width: cube.size, depth: cube.size });
            const half = bounds(s.panels.filter((q) => q.part === 'base').map((q) => q.polygon));
            expect(half.width, `half width ${cube.size}`).toBeCloseTo(cube.half.width, 5);
            expect(half.height, `half height ${cube.size}`).toBeCloseTo(cube.half.height, 5);
            expect(resolveFlaps({ ...fresh, length: cube.size, width: cube.size, depth: cube.size }).tuck)
                .toBeCloseTo(cube.tuck, 5);
            const at = (id: string) => bounds([s.panels.find((q) => q.id === id)!.polygon]);
            expect(at('base-tuck').height).toBeCloseTo(cube.tuck, 5);
            expect(at('base-lock-strip').height).toBeCloseTo(cube.lockStrip, 5); // strip + tabs = tuck + 1.5
            expect(at('base-lid-wing-left').width).toBeCloseTo(cube.tuck - 0.5, 5); // wing = tuck - t
        }
    });

    it('flap Details are editable and labelled on the sheet (blue flap places)', () => {
        expect(flapGroups(fresh).map((g) => g.size)).toEqual(['cornerFlap', 'tuck', 'bleed']);
        expect(resolveFlaps(fresh)).toMatchObject({ cornerFlap: 17.5, tuck: 30.5, bleed: 3 });
        const fields = flapFields(fresh);
        expect(fields.cornerFlap.value).toBe(17.5);
        expect(fields.tuck.value).toBe(30.5);
        const edited = generateDieline({ ...fresh, flapSizes: { cornerFlap: 25, tuck: 40, bleed: 4 } });
        expect(bounds([edited.panels.find((p) => p.id === 'base-corner-front-left')!.polygon]).height).toBe(25);
        expect(bounds([edited.panels.find((p) => p.id === 'base-tuck')!.polygon]).height).toBe(40);
        expect(edited.bleed).toBe(4);
        const places = boxFlapPlaces(sheet, fresh, 5, () => 10);
        for (const key of ['cornerFlap', 'tuck', 'bleed'] as const) {
            expect(places[key]?.()?.line, key).toBeDefined();
        }
    });

    it('dimension lines sit inside the floor and front wall with the asked sizes', () => {
        const dims = pickBasicDimensions(sheet, 'outside', fresh);
        expect(dims.map((d) => d.valueMm)).toEqual([120, 120, 120]);
        expect(dims.every((d) => d.placement === 'inside')).toBe(true);
        const custom = { ...fresh, length: 200, width: 100, depth: 80 };
        expect(pickBasicDimensions(generateDieline(custom), 'outside', custom).map((d) => d.valueMm)).toEqual([200, 100, 80]);
    });

    it('materials: N + custom corrugated only, F+ greyed, thickness ranges', () => {
        for (const on of ['white-210g', 'white-350g', 'white-400g', 'white-custom', 'kraft-190g', 'kraft-350g', 'art-200g', 'art-350g', 'corrugated-n', 'corrugated-custom']) {
            expect(boxStock(fresh, on), on).toBe('on');
        }
        for (const greyed of ['kraft-120g', 'corrugated-f', 'corrugated-e', 'corrugated-b', 'corrugated-c', 'corrugated-be', 'corrugated-a', 'corrugated-bb', 'corrugated-bc', 'corrugated-aaa']) {
            expect(boxStock(fresh, greyed), greyed).toBe('greyed');
        }
        // N-only calibration (as 181600): N/custom single 0.8 point, paper
        // customs editable in range; selecting N sets t = 0.8.
        expect(thicknessRange(fresh, 'corrugated-n')).toEqual({ min: 0.8, max: 0.8, fixed: false });
        expect(thicknessRange(fresh, 'corrugated-custom')).toEqual({ min: 0.8, max: 0.8, fixed: false });
        expect(thicknessRange(fresh, 'white-custom')).toEqual({ min: 0.2, max: 0.8, fixed: false });
        expect(thicknessRange(fresh, 'art-custom')).toEqual({ min: 0.2, max: 0.5, fixed: false });
        expect(catalogueCaliper(fresh, 'corrugated-n')).toBe(0.8);
        expect(catalogueCaliper(fresh, 'corrugated-custom')).toBe(0.8);
    });

    it('exports carry cut, crease and bleed layers', async () => {
        const dxf = dielineToDxf(sheet);
        expect(dxf).toContain('CUT');
        expect(dxf).toContain('FOLD');
        expect(dxf).toContain('BLEED');
        expect(dielineToSvg(sheet).length).toBeGreaterThan(1000);
        const pdf = await buildPrintPdf([{ name: 'Outside', result: sheet, artwork: null }], { title: '151240', params: fresh });
        expect(pdf.length).toBeGreaterThan(1000);
        const nSheet = generateDieline({ ...fresh, thickness: 0.8 });
        expect(dielineToDxf(nSheet)).toContain('BLEED');
        expect(dielineToSvg(nSheet).length).toBeGreaterThan(1000);
    });

    it('3D folds open to closed: two halves nested, lids flip from opposite sides', () => {
        const open = buildAssembly('four-sided-corner-flip-top', sheet, 0, 0.5);
        const closed = buildAssembly('four-sided-corner-flip-top', sheet, 1, 0.5);
        expect(open.map((p) => p.key)).toEqual(['base', 'lid']);
        expect(closed.map((p) => p.key)).toEqual(['base', 'lid']);
        const span = foldedBounds(sheet.panels.filter((p) => p.part === 'base'), 1).getSize(new Vector3());
        expect(Math.max(span.x, span.z)).toBeLessThan(123);
        expect(Math.min(span.x, span.z)).toBeGreaterThan(119);
        expect(span.y).toBeGreaterThan(115);
        expect(span.y).toBeLessThan(125);
        expect(panel('base-front').foldStage![1]).toBeLessThanOrEqual(panel('base-corner-front-left').foldStage![0] + 0.05);
        expect(panel('base-corner-front-left').foldStage![1]).toBeLessThan(panel('base-lid').foldStage![1]);
        expect(panel('base-lock-strip').foldAngle).toBe(180);
        // Same nested assembly on N-flute t = 0.8, open and closed, no float:
        // outer half sits exactly one board above the inner.
        const nSheet = generateDieline({ ...fresh, thickness: 0.8 });
        for (const prog of [0, 1]) {
            const asm = buildAssembly('four-sided-corner-flip-top', nSheet, prog, 0.8);
            expect(asm.map((a) => a.key)).toEqual(['base', 'lid']);
            expect(asm[1].position[1] - asm[0].position[1]).toBeCloseTo(0.8, 5);
        }
        const nSpan = foldedBounds(nSheet.panels.filter((p) => p.part === 'base'), 1).getSize(new Vector3());
        expect(nSpan.x).toBeCloseTo(122.24, 2);
        expect(nSpan.y).toBeCloseTo(121.5, 2);
        expect(nSpan.z).toBeCloseTo(121.6, 2);
    });
});
