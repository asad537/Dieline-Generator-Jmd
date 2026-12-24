import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { BoxParams } from '@/types/design';
import { dielineToDxf } from '../export/dxf';
import { buildPrintPdf } from '../export/pdf';
import { dielineToSvg } from '../export/svg';
import { buildAssembly } from '../three/assembly';
import { boxStock } from '../three/boxStock';
import { foldShape, foldedBounds } from '../three/foldShape';
import { pickerMaterialGroups } from '../../components/editor/pickerMaterialGroups';
import { catalogueMeasurement, drawingForMaterial, isManufactureTemplate } from './catalogueMeasurements';
import { extractPart, generateDieline, newBoxParams } from './index';
import { svgPathToPolylines } from './svgPath';

// Pacdora 161013 boxes with lid, double ears. Evidence: DXF downloaded at defaults
// 2026-12-24 (202.6 x 201.6 x 40.6 mm Manufacture, 350g white, t=0.5, cut bounds
// 841 x 416, bleed 3). Greyed materials, alternate-stock DXFs, flap bounds and the
// Pacdora 3D look are unverified; the thickness model steps layer insets by t.
const slug = 'boxes-with-lid-double-ears';
const seed: BoxParams = { style: 'double-ears-lid-base', length: 202.6, width: 201.6, depth: 40.6, thickness: 0.5, unit: 'mm', construction: 'folding' };
const fresh = newBoxParams(catalogueMeasurement(seed, slug)!.params);
const sheet = generateDieline(drawingForMaterial(fresh, 'white-350g'));

type Pt = { x: number; y: number };
/** DXF sheet -> generator sheet: cut x 30..871, y 63..479 (y up) onto 841 x 416 (y down). */
const map = (x: number, y: number): Pt => ({ x: x - 30, y: 479 - y });

function dxfEntities() {
    const text = readFileSync(new URL('../../fixtures/dielines/double-ears-161013-202.6x201.6x40.6-white-350g-0.5mm-reference.dxf', import.meta.url), 'utf8');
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
function entPoints(e: ReturnType<typeof dxfEntities>[number]): Pt[] {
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

    it('generator matches the DXF fixture point by point, cut and crease, both ways', { timeout: 120_000 }, () => {
        const ents = dxfEntities();
        const cutPaths = svgPathToPolylines(sheet.cutPath, { precise: true });
        const creasePaths = sheet.creasePaths.flatMap((d) => svgPathToPolylines(d, { precise: true }));
        let worstCut = 0;
        let worstCrease = 0;
        for (const e of ents) {
            if (e.layer === 'cuts') for (const p of entPoints(e)) worstCut = Math.max(worstCut, distToPaths(p, cutPaths));
            // The DXF also carries a zero-length marker fold in the gap between the pieces.
            if (e.layer === 'folds' && e.type === 'LINE' && Math.hypot(e.v['11'][0] - e.v['10'][0], e.v['21'][0] - e.v['20'][0]) > 0.01)
                for (const p of entPoints(e)) worstCrease = Math.max(worstCrease, distToPaths(p, creasePaths));
        }
        expect(worstCut).toBeLessThan(0.05);
        expect(worstCrease).toBeLessThan(0.05);
        // Reverse: every generator cut/crease vertex lies on a DXF entity of its layer.
        const dxfCut = ents.filter((e) => e.layer === 'cuts').map((e) => ({ pts: entPoints(e) }));
        const dxfFold = ents.filter((e) => e.layer === 'folds').map((e) => ({ pts: entPoints(e) }));
        let worstBack = 0;
        for (const path of cutPaths) for (const p of path.pts) worstBack = Math.max(worstBack, distToPaths(p, dxfCut));
        expect(worstBack).toBeLessThan(0.05);
        let worstFoldBack = 0;
        for (const path of creasePaths) for (const p of path.pts) worstFoldBack = Math.max(worstFoldBack, distToPaths(p, dxfFold));
        expect(worstFoldBack).toBeLessThan(0.05);
        // Bleed bounds: DXF bleeds span 847 x 422, 3 mm round the cut.
        const bleed = svgPathToPolylines(sheet.bleedPath, { precise: true }).flatMap((p) => p.pts);
        expect(Math.max(...bleed.map((p) => p.x)) - Math.min(...bleed.map((p) => p.x))).toBeCloseTo(847, 0);
        expect(Math.max(...bleed.map((p) => p.y)) - Math.min(...bleed.map((p) => p.y))).toBeCloseTo(422, 0);
    });

    it('every grade and edited thickness regenerates the geometry; bleed 3 paper, 5 corrugated', { timeout: 300_000 }, () => {
        // Sheet = 843-4t wide, 417-2t tall under the t-stepped inset model.
        for (const t of [0.14, 0.2, 0.26, 0.27, 0.32, 0.33, 0.35, 0.42, 0.46, 0.5, 0.55, 0.8, 1, 1.2]) {
            const result = generateDieline({ ...fresh, thickness: t });
            expect(result.overallSize.width, `t=${t}`).toBeCloseTo(843 - 4 * t, 1);
            expect(result.overallSize.height, `t=${t}`).toBeCloseTo(417 - 2 * t, 1);
        }
        const paper = generateDieline(drawingForMaterial({ ...fresh, thickness: 0.27 }, 'white-210g'));
        expect(paper.bleed).toBe(3);
        const flute = generateDieline(drawingForMaterial({ ...fresh, thickness: 1.2 }, 'corrugated-f'));
        expect(flute.bleed).toBe(5);
        const bleed = svgPathToPolylines(flute.bleedPath, { precise: true }).flatMap((p) => p.pts);
        expect(Math.max(...bleed.map((p) => p.x)) - Math.min(...bleed.map((p) => p.x))).toBeCloseTo(flute.overallSize.width + 10, 0);
        // Provisional stock list (greyed unverified): thin flute on, thicker flutes greyed.
        expect(boxStock(fresh, 'corrugated-n')).toBe('on');
        expect(boxStock(fresh, 'corrugated-f')).toBe('on');
        expect(boxStock(fresh, 'corrugated-e')).toBe('greyed');
        expect(boxStock(fresh, 'corrugated-b')).toBe('greyed');
        const groups = pickerMaterialGroups(fresh);
        const corrugated = groups.find((g) => g.group === 'Corrugated Board')!;
        expect(corrugated.items.find((i) => i.value === 'corrugated-e')?.disabled).toBe(true);
        expect(corrugated.items.find((i) => i.value === 'corrugated-f')?.disabled).toBeFalsy();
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
