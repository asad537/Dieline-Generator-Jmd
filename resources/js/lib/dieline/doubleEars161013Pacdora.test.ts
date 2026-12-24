import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { BoxParams } from '@/types/design';
import { dielineToDxf } from '../export/dxf';
import { buildPrintPdf } from '../export/pdf';
import { dielineToSvg } from '../export/svg';
import { buildAssembly } from '../three/assembly';
import { boxMaxThickness, boxStock } from '../three/boxStock';
import { foldShape, foldedBounds } from '../three/foldShape';
import { thicknessRange, withMaterialBoard } from '../three/materials';
import { pickerMaterialGroups } from '../../components/editor/pickerMaterialGroups';
import { catalogueCaliper, catalogueMeasurement, drawingForMaterial, isManufactureTemplate } from './catalogueMeasurements';
import { extractPart, flapFields, generateDieline, newBoxParams, resolveFlaps } from './index';
import { svgPathToPolylines } from './svgPath';

// Pacdora 161013 boxes with lid, double ears. Evidence: DXFs downloaded 2026-12-24
// at defaults (202.6 x 201.6 x 40.6 mm Manufacture): 350g white t=0.5, cut bounds
// 841 x 416, bleed 3; at 0.6x (121.56 x 120.96 x 24.36, cut 529 x 260.4) and
// 1.5x (303.9 x 302.4 x 60.9, cut 1206 x 598), same stock; and signed-in
// N-flute, cut bounds 839.8 x 415.4, bleed 5,
// whose returns (D-0.8), ear-hinge insets (0.8/1.6) and slit arcs (r0.8) show the
// board is 0.8 mm - only N + Custom corrugated are enabled live, F/E/B/C/BE/A and
// multiwall greyed, so 0.8 is the box maximum. Flap bounds, paper grades beyond
// white-350g and the Pacdora 3D look are unverified; insets step by t.
const slug = 'boxes-with-lid-double-ears';
const seed: BoxParams = { style: 'double-ears-lid-base', length: 202.6, width: 201.6, depth: 40.6, thickness: 0.5, unit: 'mm', construction: 'folding' };
const fresh = newBoxParams(catalogueMeasurement(seed, slug)!.params);
const sheet = generateDieline(drawingForMaterial(fresh, 'white-350g'));
const nParams = withMaterialBoard(fresh, 'corrugated-n');
const nSheet = generateDieline(drawingForMaterial(nParams, 'corrugated-n'));

type Pt = { x: number; y: number };
/** DXF sheet -> generator sheet (y up onto y down): paper cut x 30..871, y 63..479. */
const paperMap = (x: number, y: number): Pt => ({ x: x - 30, y: 479 - y });
/** N cut x 30..869.8, y 65..480.4 onto 839.8 x 415.4. */
const nMap = (x: number, y: number): Pt => ({ x: x - 30, y: 480.4 - y });

function dxfEntities(file: string) {
    const text = readFileSync(new URL(`../../fixtures/dielines/${file}`, import.meta.url), 'utf8');
    const lines = text.split(/\r?\n/);
    type Ent = { type: string; layer: string; v: Record<string, number[]> };
    const ents: Ent[] = [];
    let inEntities = false;
    let cur: Ent | null = null;
    for (let i = 0; i + 1 < lines.length; i += 2) {
        const code = lines[i].trim();
        const value = lines[i + 1].trim();
        if (code === '2' && value === 'ENTITIES') inEntities = true;
        if (!inEntities) continue;
        if (code === '0') {
            if (value === 'ENDSEC') break;
            cur = { type: value, layer: '', v: {} };
            ents.push(cur);
            continue;
        }
        if (!cur) continue;
        if (code === '8') cur.layer = value;
        else (cur.v[code] ??= []).push(Number(value));
    }
    return ents;
}

/** Sampled points of one DXF entity, in generator coordinates. */
function entPoints(e: ReturnType<typeof dxfEntities>[number], map: (x: number, y: number) => Pt): Pt[] {
    if (e.type === 'LINE') {
        const a = map(e.v['10'][0], e.v['20'][0]);
        const b = map(e.v['11'][0], e.v['21'][0]);
        return [a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, b];
    }
    if (e.type === 'ARC') {
        const [cx, cy, r] = [e.v['10'][0], e.v['20'][0], e.v['40'][0]];
        let [a0, a1] = [e.v['50'][0], e.v['51'][0]];
        if (a1 < a0) a1 += 360;
        return Array.from({ length: 13 }, (_, i) => {
            const a = ((a0 + ((a1 - a0) * i) / 12) * Math.PI) / 180;
            return map(cx + r * Math.cos(a), cy + r * Math.sin(a));
        });
    }
    return [];
}

const distToSeg = (p: Pt, a: Pt, b: Pt) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
};
const distToPaths = (p: Pt, paths: { pts: Pt[]; closed?: boolean }[]) =>
    Math.min(...paths.flatMap(({ pts, closed }) => [
        ...pts.slice(1).map((b, i) => distToSeg(p, pts[i], b)),
        ...(closed && pts.length > 2 ? [distToSeg(p, pts[pts.length - 1], pts[0])] : []),
    ]));

/** Worst cut/crease distances (mm) between a generated sheet and a DXF fixture, both ways. */
function dxfDiffs(result: typeof sheet, file: string, map: (x: number, y: number) => Pt) {
    const ents = dxfEntities(file);
    const cutPaths = svgPathToPolylines(result.cutPath, { precise: true });
    const creasePaths = result.creasePaths.flatMap((d) => svgPathToPolylines(d, { precise: true }));
    let worstCut = 0;
    let worstCrease = 0;
    for (const e of ents) {
        if (e.layer === 'cuts') for (const p of entPoints(e, map)) worstCut = Math.max(worstCut, distToPaths(p, cutPaths));
        // The DXF also carries a zero-length marker fold in the gap between the pieces.
        if (e.layer === 'folds' && e.type === 'LINE' && Math.hypot(e.v['11'][0] - e.v['10'][0], e.v['21'][0] - e.v['20'][0]) > 0.01)
            for (const p of entPoints(e, map)) worstCrease = Math.max(worstCrease, distToPaths(p, creasePaths));
    }
    const dxfCut = ents.filter((e) => e.layer === 'cuts').map((e) => ({ pts: entPoints(e, map) }));
    const dxfFold = ents.filter((e) => e.layer === 'folds').map((e) => ({ pts: entPoints(e, map) }));
    let worstBack = 0;
    for (const path of cutPaths) for (const p of path.pts) worstBack = Math.max(worstBack, distToPaths(p, dxfCut));
    let worstFoldBack = 0;
    for (const path of creasePaths) for (const p of path.pts) worstFoldBack = Math.max(worstFoldBack, distToPaths(p, dxfFold));
    const bleed = svgPathToPolylines(result.bleedPath, { precise: true }).flatMap((p) => p.pts);
    return {
        worstCut, worstCrease, worstBack, worstFoldBack,
        bleedWidth: Math.max(...bleed.map((p) => p.x)) - Math.min(...bleed.map((p) => p.x)),
        bleedHeight: Math.max(...bleed.map((p) => p.y)) - Math.min(...bleed.map((p) => p.y)),
    };
}

describe('161013 double ears lid', () => {
    it('preset is Manufacture 202.6 x 201.6 x 40.6 on white-350g', () => {
        expect(fresh).toMatchObject({ length: 202.6, width: 201.6, depth: 40.6, thickness: 0.5, measuredPaperPreset: true });
        expect(isManufactureTemplate(fresh, 'white-350g')).toBe(true);
        expect(sheet.overallSize.width).toBeCloseTo(841, 2);
        expect(sheet.overallSize.height).toBeCloseTo(416, 2);
        expect(sheet.bleed).toBe(3);
        expect(sheet.parts).toEqual(['base', 'lid']);
        expect(sheet.panels).toHaveLength(42);
    });

    it('generator matches the paper DXF fixture point by point, cut and crease, both ways', { timeout: 120_000 }, () => {
        const d = dxfDiffs(sheet, 'double-ears-161013-202.6x201.6x40.6-white-350g-0.5mm-reference.dxf', paperMap);
        expect(d.worstCut).toBeLessThan(0.05);
        expect(d.worstCrease).toBeLessThan(0.05);
        expect(d.worstBack).toBeLessThan(0.05);
        expect(d.worstFoldBack).toBeLessThan(0.05);
        // Bleed bounds: DXF bleeds span 847 x 422, 3 mm round the cut.
        expect(d.bleedWidth).toBeCloseTo(847, 0);
        expect(d.bleedHeight).toBeCloseTo(422, 0);
    });

    it('parametric at 0.6x and 1.5x: ears, lid, fold-in, spacing, crease and bleed match the DXFs', { timeout: 300_000 }, () => {
        // size, cut bounds, base/lid ears, fold-in tip, lid depth, fixture, DXF y-flip top
        const cases = [
            { size: [121.56, 120.96, 24.36], cut: [529, 260.4], ears: [40, 42], tip: 15, lidDepth: 26.36, bleed: [535, 266.4],
              file: 'double-ears-161013-121.56x120.96x24.36-white-350g-0.5mm-reference.dxf', top: 323.4 },
            { size: [202.6, 201.6, 40.6], cut: [841, 416], ears: [67, 69], tip: 20, lidDepth: 42.6, bleed: [847, 422],
              file: 'double-ears-161013-202.6x201.6x40.6-white-350g-0.5mm-reference.dxf', top: 479 },
            { size: [303.9, 302.4, 60.9], cut: [1206, 598], ears: [101, 102], tip: 20, lidDepth: 62.9, bleed: [1212, 604],
              file: 'double-ears-161013-303.9x302.4x60.9-white-350g-0.5mm-reference.dxf', top: 661 },
        ] as const;
        for (const c of cases) {
            const params = { ...fresh, length: c.size[0], width: c.size[1], depth: c.size[2] };
            const result = generateDieline(params);
            const f = resolveFlaps(params);
            // Formulas: ear round(W/3), lid ear round((W+5)/3), lid depth D+2, returns one
            // board short, fold-in min(20, round(min(L,W)/8)), spacing 20, bleed 3.
            expect(f.cornerFlap, `${c.size}`).toBe(c.ears[0]);
            expect(f.lidCornerFlap).toBe(c.ears[1]);
            expect(f.tab).toBe(c.tip);
            expect(f.lidTab).toBe(c.tip);
            expect(f.lidDepth).toBeCloseTo(c.lidDepth, 2);
            expect(f.innerWall).toBeCloseTo(c.size[2] - 0.5, 2);
            expect(f.lidInnerWall).toBeCloseTo(c.lidDepth - 0.5, 2);
            expect(f.partGap).toBe(20);
            expect(f.bleed).toBe(3);
            expect(result.overallSize.width).toBeCloseTo(c.cut[0], 2);
            expect(result.overallSize.height).toBeCloseTo(c.cut[1], 2);
            expect(result.bleed).toBe(3);
            // Editor min/max contain every default at every measured size.
            const fields = flapFields(params);
            for (const key of ['cornerFlap', 'lidCornerFlap', 'innerWall', 'lidDepth', 'lidInnerWall', 'tab', 'lidTab', 'partGap', 'bleed'] as const) {
                expect(fields[key].min, `${c.size} ${key} min`).toBeLessThanOrEqual(fields[key].value);
                expect(fields[key].max, `${c.size} ${key} max`).toBeGreaterThanOrEqual(fields[key].value);
            }
            // Cut and crease point by point, both ways (covers ear radius
            // r3/r4, r6, r9, the fixed 3 mm ear offset and every fold line).
            const d = dxfDiffs(result, c.file, (x, y) => ({ x: x - 30, y: c.top - y }));
            expect(d.worstCut, `${c.size} cut`).toBeLessThan(0.05);
            expect(d.worstCrease, `${c.size} crease`).toBeLessThan(0.05);
            expect(d.worstBack, `${c.size} cut back`).toBeLessThan(0.05);
            expect(d.worstFoldBack, `${c.size} crease back`).toBeLessThan(0.05);
            expect(d.bleedWidth).toBeCloseTo(c.bleed[0], 0);
            expect(d.bleedHeight).toBeCloseTo(c.bleed[1], 0);
        }
    });

    it('N-flute is 0.8 mm board: overall 839.8 x 415.4, bleed 5, matches the signed-in DXF', { timeout: 120_000 }, () => {
        // Selecting N sets 0.8 mm (the DXF insets), not the generic 1 mm caliper.
        expect(catalogueCaliper(fresh, 'corrugated-n', 1)).toBe(0.8);
        expect(catalogueCaliper(fresh, 'corrugated-custom', null)).toBe(0.8);
        expect(nParams.thickness).toBe(0.8);
        expect(boxMaxThickness(fresh)).toBe(0.8);
        expect(thicknessRange(fresh, 'corrugated-n')).toEqual({ min: 0.8, max: 0.8, fixed: false });
        expect(thicknessRange(fresh, 'corrugated-custom')).toEqual({ min: 0.8, max: 0.8, fixed: false });
        expect(nSheet.overallSize.width).toBeCloseTo(839.8, 2);
        expect(nSheet.overallSize.height).toBeCloseTo(415.4, 2);
        expect(nSheet.bleed).toBe(5);
        const d = dxfDiffs(nSheet, 'double-ears-161013-202.6x201.6x40.6-corrugated-n-0.8mm-reference.dxf', nMap);
        expect(d.worstCut).toBeLessThan(0.05);
        expect(d.worstCrease).toBeLessThan(0.05);
        expect(d.worstBack).toBeLessThan(0.05);
        expect(d.worstFoldBack).toBeLessThan(0.05);
        // Bleed bounds: DXF bleeds span 849.8 x 425.4, 5 mm round the cut.
        expect(d.bleedWidth).toBeCloseTo(849.8, 0);
        expect(d.bleedHeight).toBeCloseTo(425.4, 0);
        // Edge to edge at N: ears 67/69, lid height 42.6, returns D-0.8 / 42.6-0.8,
        // tips 20, base-to-lid spacing 20 (all read off the DXF folds above).
        const span = (id: string, axis: 'x' | 'y') => {
            const pts = nSheet.panels.find((q) => q.id === id)!.polygon.map((q) => q[axis]);
            return Math.max(...pts) - Math.min(...pts);
        };
        expect(span('base-ear-back-left', 'x')).toBeCloseTo(67, 2);
        expect(span('lid-ear-back-left', 'x')).toBeCloseTo(69, 2);
        expect(span('lid-wall-back', 'y')).toBeCloseTo(42.6, 2);
        expect(span('base-return-back', 'y')).toBeCloseTo(39.8, 2);
        expect(span('lid-return-back', 'y')).toBeCloseTo(41.8, 2);
        expect(span('base-tip-back', 'y')).toBeCloseTo(20, 2);
        expect(span('lid-tip-back', 'y')).toBeCloseTo(20, 2);
        const baseMaxX = Math.max(...nSheet.panels.filter((q) => q.part === 'base').flatMap((q) => q.polygon.map((r) => r.x)));
        const lidMinX = Math.min(...nSheet.panels.filter((q) => q.part === 'lid').flatMap((q) => q.polygon.map((r) => r.x)));
        expect(lidMinX - baseMaxX).toBeCloseTo(20, 2);
    });

    it('every grade and edited thickness regenerates; only N + Custom corrugated enabled', { timeout: 300_000 }, () => {
        // Sheet = 843-4t wide, 417-2t tall under the t-stepped inset model
        // (measured at t=0.5 paper and t=0.8 N; 0.8 is the thickest board).
        for (const t of [0.14, 0.2, 0.26, 0.27, 0.32, 0.33, 0.35, 0.42, 0.46, 0.5, 0.55, 0.8]) {
            const result = generateDieline({ ...fresh, thickness: t });
            expect(result.overallSize.width, `t=${t}`).toBeCloseTo(843 - 4 * t, 1);
            expect(result.overallSize.height, `t=${t}`).toBeCloseTo(417 - 2 * t, 1);
        }
        // Bleed keys off the stock: paper stays 3 even at 0.8 mm custom.
        const paper = generateDieline(drawingForMaterial({ ...fresh, thickness: 0.8 }, 'white-custom'));
        expect(paper.bleed).toBe(3);
        expect(paper.overallSize.width).toBeCloseTo(839.8, 2);
        // Custom paper thickness stays editable inside its range.
        expect(thicknessRange(fresh, 'white-custom')).toEqual({ min: 0.2, max: 0.8, fixed: false });
        // Live greyed sweep 2026-12-24: corrugated N + Custom on, every other
        // flute and multiwall grade shown greyed, none selectable.
        expect(boxStock(fresh, 'corrugated-n')).toBe('on');
        expect(boxStock(fresh, 'corrugated-custom')).toBe('on');
        for (const f of ['f', 'e', 'b', 'c', 'be', 'a', 'bb', 'bc', 'ab', 'ac', 'aa', 'bcb', 'bac', 'baa', 'aca', 'aaa'])
            expect(boxStock(fresh, `corrugated-${f}`), f).toBe('greyed');
        const groups = pickerMaterialGroups(fresh);
        const corrugated = groups.find((g) => g.group === 'Corrugated Board')!;
        expect(corrugated.items.filter((i) => !i.disabled).map((i) => i.value).sort())
            .toEqual(['corrugated-custom', 'corrugated-n']);
        for (const f of ['f', 'e', 'b', 'c', 'be', 'a'])
            expect(corrugated.items.find((i) => i.value === `corrugated-${f}`)?.disabled, f).toBe(true);
        expect(corrugated.items.some((i) => i.disabled && /^corrugated-(bb|bc|ab)$/.test(i.value))).toBe(true);
    });

    it('exports SVG, DXF and PDF with cut/crease/bleed layers, per part too', { timeout: 120_000 }, async () => {
        const svg = dielineToSvg(sheet, { params: fresh });
        expect(svg).toContain(sheet.cutPath);
        expect(svg).toContain('Crease');
        expect(sheet.creasePaths.length).toBeGreaterThan(30);
        const dxf = dielineToDxf(sheet);
        expect(dxf).toContain('CUT');
        expect(dxf).toContain('FOLD');
        expect(dxf).toContain('BLEED');
        for (const part of ['base', 'lid']) {
            expect(dielineToDxf(extractPart(sheet, part))).toContain('CUT');
        }
        const bytes = await buildPrintPdf([{ name: 'Outside', result: sheet, artwork: null }], { title: 'Double ears lid', params: fresh });
        expect(new TextDecoder('latin1').decode(bytes.slice(0, 5))).toBe('%PDF-');
        expect(new TextDecoder('latin1').decode(bytes)).toContain('/Separation /Crease');
    });

    it('3D folds open to closed: ears wrap the side walls, lid wraps the base', { timeout: 120_000 }, () => {
        for (const p of [0, 0.5, 1]) {
            const pieces = buildAssembly('double-ears-lid-base', sheet, p, 0.5);
            expect(pieces.map((q) => q.key)).toEqual(['base', 'lid']);
            for (const piece of pieces) {
                const b = foldedBounds(piece.result.panels, piece.fold, piece.orientation);
                expect(Number.isFinite(b.min.x + b.max.y + b.min.z)).toBe(true);
            }
        }
        // Folded base alone: walls up to D, ears lying along the side wall planes.
        const base = extractPart(sheet, 'base');
        const shape = foldShape(base.panels, 1);
        const wallEar = base.panels.find((q) => q.id === 'base-ear-back-left')!;
        const earPts = wallEar.polygon.map((q) => shape.place(wallEar.id, q).point);
        const xs = earPts.map((v) => v.x);
        expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(2); // one vertical plane
        expect(Math.abs(xs[0])).toBeGreaterThan(202.6 / 2 - 2);
        expect(Math.abs(xs[0])).toBeLessThan(202.6 / 2 + 2);
        const bounds3d = foldedBounds(base.panels, 1);
        expect(bounds3d.max.y - bounds3d.min.y).toBeCloseTo(40.6, 0);
        // Closed assembly: lid top over the base rim, lid rim down at the table.
        const pieces = buildAssembly('double-ears-lid-base', sheet, 1, 0.5);
        const lid = pieces.find((q) => q.key === 'lid')!;
        const lidBounds = foldedBounds(lid.result.panels, lid.fold, lid.orientation);
        expect(lid.position[1] + lidBounds.max.y).toBeGreaterThan(40.6);
        expect(lid.position[1] + lidBounds.min.y).toBeLessThan(3);
        // Same assembly on N board (0.8 mm): open, half and closed all finite,
        // base walls still D tall, closed lid wraps it with rim at the table.
        for (const p of [0, 0.5, 1]) {
            const nPieces = buildAssembly('double-ears-lid-base', nSheet, p, 0.8);
            expect(nPieces.map((q) => q.key)).toEqual(['base', 'lid']);
            for (const piece of nPieces) {
                const b = foldedBounds(piece.result.panels, piece.fold, piece.orientation);
                expect(Number.isFinite(b.min.x + b.max.y + b.min.z)).toBe(true);
            }
        }
        const nBase = foldedBounds(extractPart(nSheet, 'base').panels, 1);
        // Folded bounds include the board: wall depth D plus one thickness.
        expect(nBase.max.y - nBase.min.y).toBeCloseTo(40.6 + 0.8, 1);
        const nLid = buildAssembly('double-ears-lid-base', nSheet, 1, 0.8).find((q) => q.key === 'lid')!;
        const nLidBounds = foldedBounds(nLid.result.panels, nLid.fold, nLid.orientation);
        expect(nLid.position[1] + nLidBounds.max.y).toBeGreaterThan(40.6);
        expect(nLid.position[1] + nLidBounds.min.y).toBeLessThan(3);
        // Lid footprint clears the base footprint on both axes when closed.
        expect(nLidBounds.max.x - nLidBounds.min.x).toBeGreaterThan(nBase.max.x - nBase.min.x);
        expect(nLidBounds.max.z - nLidBounds.min.z).toBeGreaterThan(nBase.max.z - nBase.min.z);
    });

    it('custom size and flap edits regenerate', { timeout: 300_000 }, () => {
        const bigger = generateDieline({ ...fresh, length: 300, width: 200, depth: 60 });
        expect(bigger.overallSize.width).toBeGreaterThan(sheet.overallSize.width);
        const ears = generateDieline({ ...fresh, flapSizes: { standard: true, cornerFlap: 40, lidCornerFlap: 42 } });
        const ear = ears.panels.find((q) => q.id === 'base-ear-back-left')!;
        const xs = ear.polygon.map((q) => q.x);
        expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(40, 0);
    });
});
