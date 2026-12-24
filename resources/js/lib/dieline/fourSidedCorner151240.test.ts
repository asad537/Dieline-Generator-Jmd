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
import { catalogueMeasurement, isManufactureTemplate } from './catalogueMeasurements';
import { flapFields, flapGroups, resolveFlaps } from './flaps';
import { bounds } from './geometry';
import { generateDieline, isStyleSupported, newBoxParams } from './index';
import { FOUR_SIDED_CORNER_151240_PANELS, FOUR_SIDED_CORNER_151240_REFERENCE } from './styles/four-sided-corner-flip-top';

// Pacdora 151240 measured from the signed-in DXF at factory defaults
// (120 mm cube, white board t = 0.5, bleed 3). Greyed materials, thickness
// interpolation, custom sizes and the live 3D pose remain unverified.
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
function dxfSegs(layer: string): Seg[] {
    const lines = readFileSync('tests/fixtures/pacdora-151240-120x120x120-white-0.5mm.dxf', 'utf8').split(/\r?\n/);
    const segs: Seg[] = [];
    for (let i = 0; i + 1 < lines.length; i += 2) {
        if (lines[i].trim() !== '0' || lines[i + 1].trim() !== 'LINE') continue;
        const d: Record<string, string> = {};
        for (let j = i + 2; j + 1 < lines.length && lines[j].trim() !== '0'; j += 2) d[lines[j].trim()] = lines[j + 1].trim();
        if (d['8'] !== layer) continue;
        segs.push({ a: { x: +d['10'], y: 606 - +d['20'] }, b: { x: +d['11'], y: 606 - +d['21'] } });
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

    it('thickness changes the geometry and corrugated bleed is 5 mm', () => {
        const thin = generateDieline({ ...fresh, thickness: 0.27 });
        const flute = generateDieline({ ...fresh, thickness: 1.5 });
        const wallW = (r: typeof sheet) => bounds([r.panels.find((p) => p.id === 'base-left')!.polygon]).width;
        expect(wallW(thin)).toBeCloseTo(119.73, 5);
        expect(wallW(flute)).toBeCloseTo(118.5, 5);
        expect(thin.bleed).toBe(3);
        expect(flute.bleed).toBe(5);
        expect(flute.overallSize.width).toBeCloseTo(387, 5);
        const custom = generateDieline({ ...fresh, length: 200, width: 100, depth: 80 });
        expect(bounds([custom.panels.find((p) => p.id === 'base-center')!.polygon])).toMatchObject({ width: 200, height: 100 });
        expect(bounds([custom.panels.find((p) => p.id === 'base-front')!.polygon]).height).toBe(79.5);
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

    it('materials: inferred greyed list, thickness editable in range (unverified)', () => {
        for (const on of ['white-210g', 'white-350g', 'white-400g', 'white-custom', 'kraft-190g', 'kraft-350g', 'art-200g', 'art-350g', 'corrugated-n', 'corrugated-f', 'corrugated-e', 'corrugated-b', 'corrugated-custom']) {
            expect(boxStock(fresh, on), on).toBe('on');
        }
        for (const greyed of ['kraft-120g', 'corrugated-c', 'corrugated-be', 'corrugated-a', 'corrugated-bb', 'corrugated-bc', 'corrugated-aaa']) {
            expect(boxStock(fresh, greyed), greyed).toBe('greyed');
        }
        expect(thicknessRange(fresh, 'corrugated-b')).toEqual({ min: 2.5, max: 3, fixed: false });
        expect(thicknessRange(fresh, 'corrugated-custom')).toMatchObject({ max: 3, fixed: false });
        expect(thicknessRange(fresh, 'white-custom')).toEqual({ min: 0.2, max: 0.8, fixed: false });
        expect(thicknessRange(fresh, 'art-custom')).toEqual({ min: 0.2, max: 0.5, fixed: false });
    });

    it('exports carry cut, crease and bleed layers', async () => {
        const dxf = dielineToDxf(sheet);
        expect(dxf).toContain('CUT');
        expect(dxf).toContain('FOLD');
        expect(dxf).toContain('BLEED');
        expect(dielineToSvg(sheet).length).toBeGreaterThan(1000);
        const pdf = await buildPrintPdf([{ name: 'Outside', result: sheet, artwork: null }], { title: '151240', params: fresh });
        expect(pdf.length).toBeGreaterThan(1000);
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
    });
});
