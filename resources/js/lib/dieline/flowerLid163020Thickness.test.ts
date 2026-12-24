import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { BoxParams } from '@/types/design';
import { buildAssembly } from '../three/assembly';
import { foldedBounds } from '../three/foldShape';
import { svgPathToPolylines } from './svgPath';
import { catalogueMeasurement } from './catalogueMeasurements';
import { generateDieline, newBoxParams } from './index';

/**
 * 163020 edge-to-edge at alternate stocks. Reference DXFs downloaded from Pacdora
 * 2026-12-24 (signed-in free download, no payment) at the 100.6 mm cube, Manufacture
 * mode: kraft-350g t=0.46, white-210g t=0.27, art-200g t=0.2. The t=0.5 white-350g
 * fixture is covered point by point in flowerLid163020Pacdora.test.ts.
 *
 * What these DXFs proved (and the generator now does): the lid is unchanged by
 * thickness and only shifts with the sheet; the base floor, walls and tips keep their
 * size; the outer flaps take (0.5-t) a side; and the clearances that read 0.5/1/2 mm
 * at t=0.5 are t/2t/4t (centre span-2t, side span-4t, tip span-6t, corner depth
 * 42-t, notch arc radius t). Bleed stays 3 mm: the base bleed lines match exactly,
 * the lid bleed is a Pacdora spline approximation of the 3 mm offset, so it is
 * checked to spline tolerance (0.11 mm DXF-to-generator; the generator's sharp offset
 * point at each concave lobe junction sits up to 0.21 mm from that spline).
 */
const slug = 'boxes-with-lid-flower-types';
const seed: BoxParams = { style: 'flower-lid-base', length: 100.6, width: 100.6, depth: 100.6, thickness: 0.5, unit: 'mm', construction: 'folding' };
const fresh = newBoxParams(catalogueMeasurement(seed, slug)!.params);

const cases = [
    ['kraft-350g', 0.46, 'flower-lid-163020-100.6x100.6x100.6-kraft-350g-0.46mm-reference.dxf', 818.88, 497.08],
    ['white-210g', 0.27, 'flower-lid-163020-100.6x100.6x100.6-white-210g-0.27mm-reference.dxf', 819.26, 497.46],
    ['art-200g', 0.2, 'flower-lid-163020-100.6x100.6x100.6-art-200g-0.2mm-reference.dxf', 819.4, 497.6],
] as const;

type Pt = { x: number; y: number };
type Path = { pts: Pt[]; closed?: boolean };

function parseDxf(file: string) {
    const lines = readFileSync(new URL(`../../fixtures/dielines/${file}`, import.meta.url), 'utf8').split(/\r?\n/);
    const ents: { type: string; layer: string; v: Record<string, number[]> }[] = [];
    let inEntities = false;
    let cur: (typeof ents)[number] | null = null;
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

const distSeg = (p: Pt, a: Pt, b: Pt) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
};

function distPaths(p: Pt, paths: Path[]) {
    let m = Infinity;
    for (const { pts, closed } of paths) {
        for (let i = 1; i < pts.length; i++) m = Math.min(m, distSeg(p, pts[i - 1], pts[i]));
        if (closed && pts.length > 2) m = Math.min(m, distSeg(p, pts[pts.length - 1], pts[0]));
    }
    return m;
}

/** Sample one DXF entity as a polyline in generator sheet coordinates (x-30, maxY-y). */
function entityPath(e: ReturnType<typeof parseDxf>[number], maxY: number): Pt[] {
    const map = (x: number, y: number): Pt => ({ x: x - 30, y: maxY - y });
    if (e.type === 'LINE') return [map(e.v['10'][0], e.v['20'][0]), map(e.v['11'][0], e.v['21'][0])];
    if (e.type === 'ARC') {
        const [cx, cy, r] = [e.v['10'][0], e.v['20'][0], e.v['40'][0]];
        let [a0, a1] = [e.v['50'][0], e.v['51'][0]];
        if (a1 < a0) a1 += 360;
        return Array.from({ length: 65 }, (_, i) => {
            const rad = ((a0 + ((a1 - a0) * i) / 64) * Math.PI) / 180;
            return map(cx + r * Math.cos(rad), cy + r * Math.sin(rad));
        });
    }
    if (e.type === 'SPLINE') {
        // Quadratic B-spline (degree 2, 3 control points in these exports): de Boor.
        const deg = e.v['71'][0];
        const knots = e.v['40'];
        const ctrl = e.v['10'].map((x, i) => ({ x, y: e.v['20'][i] }));
        const n = ctrl.length - 1;
        const pts: Pt[] = [];
        for (let s = 0; s <= 64; s++) {
            const u = knots[deg] + ((knots[n + 1] - knots[deg]) * s) / 64;
            let k = deg;
            while (k < n && u >= knots[k + 1]) k++;
            const d = ctrl.slice(k - deg, k + 1).map((c) => ({ ...c }));
            for (let r = 1; r <= deg; r++) {
                for (let j = deg; j >= r; j--) {
                    const i1 = k - deg + j;
                    const al = knots[i1 + deg - r + 1] === knots[i1] ? 0 : (u - knots[i1]) / (knots[i1 + deg - r + 1] - knots[i1]);
                    d[j] = { x: (1 - al) * d[j - 1].x + al * d[j].x, y: (1 - al) * d[j - 1].y + al * d[j].y };
                }
            }
            pts.push(map(d[deg].x, d[deg].y));
        }
        return pts;
    }
    return [];
}

it('163020 cut, crease and bleed match Pacdora edge to edge at kraft/white/art thicknesses', { timeout: 300_000 }, () => {
    for (const [stock, t, file, width, height] of cases) {
        const sheet = generateDieline({ ...fresh, thickness: t });
        expect(sheet.overallSize.width, stock).toBeCloseTo(width, 2);
        expect(sheet.overallSize.height, stock).toBeCloseTo(height, 2);

        const ents = parseDxf(file);
        let maxY = -Infinity;
        for (const e of ents) {
            if (e.layer !== 'cuts') continue;
            for (const y of [...(e.v['20'] ?? []), ...(e.v['21'] ?? [])]) maxY = Math.max(maxY, y);
        }
        const dxfPaths = (layer: string, type?: string): Path[] =>
            ents.filter((e) => e.layer === layer && (!type || e.type === type)).map((e) => ({ pts: entityPath(e, maxY) })).filter((p) => p.pts.length > 1);
        const gen: Record<string, Path[]> = {
            cuts: svgPathToPolylines(sheet.cutPath, { precise: true }),
            folds: sheet.creasePaths.flatMap((d) => svgPathToPolylines(d, { precise: true })),
            bleeds: svgPathToPolylines(sheet.bleedPath, { precise: true }),
        };

        // DXF -> generator: every sampled Pacdora point lies on the generator line.
        const worstToGen = (layer: string, type?: string) => {
            let worst = 0;
            for (const { pts } of dxfPaths(layer, type)) {
                const samples = pts.length === 2 ? [pts[0], pts[1], { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 }] : pts;
                for (const p of samples) worst = Math.max(worst, distPaths(p, gen[layer]));
            }
            return worst;
        };
        expect(worstToGen('cuts'), `${stock} cut`).toBeLessThan(0.04); // arc polyline sampling + 0.01 sheet rounding
        // One DXF fold is a zero-length degenerate point in the sheet gap; skip it by length.
        const foldEnts = ents.filter((e) => e.layer === 'folds' && Math.hypot(e.v['11'][0] - e.v['10'][0], e.v['21'][0] - e.v['20'][0]) > 0.01);
        let worstFold = 0;
        for (const e of foldEnts) {
            const pts = entityPath(e, maxY);
            for (const p of [pts[0], pts[1], { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 }]) {
                worstFold = Math.max(worstFold, distPaths(p, gen.folds));
            }
        }
        expect(worstFold, `${stock} crease`).toBeLessThan(0.06);
        expect(worstToGen('bleeds', 'LINE'), `${stock} base bleed`).toBeLessThan(0.01);
        expect(worstToGen('bleeds', 'SPLINE'), `${stock} lid bleed spline`).toBeLessThan(0.11);

        // Generator -> DXF: no stray cut/crease segments Pacdora does not draw
        // (segment midpoints; junction vertices of creases are not cut points).
        const worstMidpoint = (layer: string) => {
            const ref = dxfPaths(layer);
            let worst = 0;
            for (const { pts, closed } of gen[layer]) {
                const all = closed && pts.length > 2 ? [...pts, pts[0]] : pts;
                for (let i = 1; i < all.length; i++) {
                    const mid = { x: (all[i].x + all[i - 1].x) / 2, y: (all[i].y + all[i - 1].y) / 2 };
                    worst = Math.max(worst, distPaths(mid, ref));
                }
            }
            return worst;
        };
        expect(worstMidpoint('cuts'), `${stock} stray cut`).toBeLessThan(0.04);
        expect(worstMidpoint('folds'), `${stock} stray crease`).toBeLessThan(0.01);
        // Bleed back-check is looser at the concave lobe junctions (see header).
        expect(worstMidpoint('bleeds'), `${stock} stray bleed`).toBeLessThan(0.21);
    }
});

it('163020 thickness changes the base geometry, not just the overall size', { timeout: 300_000 }, () => {
    const cache = new Map<number, ReturnType<typeof generateDieline>>();
    const at = (t: number) => cache.get(t) ?? cache.set(t, generateDieline({ ...fresh, thickness: t })).get(t)!;
    const cornerTop = (t: number) => Math.min(...at(t).panels.find((p) => p.id === 'base-corner-back-left')!.polygon.map((p) => p.y));
    // Corner flap free edge: 154.2 at every thickness in sheet coordinates, because the
    // flap depth grows (0.5-t) while the sheet grows 2(0.5-t); its depth from the floor
    // fold (195.7 + (0.5-t)) is 42-t.
    for (const t of [0.5, 0.46, 0.27, 0.2]) {
        expect(cornerTop(t)).toBeCloseTo(154.2, 2);
        expect(195.7 + (0.5 - t) - cornerTop(t)).toBeCloseTo(42 - t, 2);
    }
    // Cut length grows as board thins (outer flaps and spans grow).
    const cutLen = (t: number) =>
        svgPathToPolylines(at(t).cutPath, { precise: true }).reduce((sum, { pts, closed }) => {
            const all = closed && pts.length > 2 ? [...pts, pts[0]] : pts;
            return sum + all.slice(1).reduce((a, b, i) => a + Math.hypot(b.x - all[i].x, b.y - all[i].y), 0);
        }, 0);
    expect(cutLen(0.2)).toBeGreaterThan(cutLen(0.5) + 2);
});

it('163020 3D open flower fan, petals folding, closed cube', { timeout: 300_000 }, () => {
    const sheet = generateDieline({ ...fresh, thickness: 0.27 });
    // Radial pleat creases: 16 corner wedges, creases fanning from each lid-top corner
    // at 22.5 degree steps, junctions 75.45 from the corner (DXF at defaults).
    const wedges = sheet.panels.filter((p) => p.id.startsWith('lid-corner-'));
    expect(wedges).toHaveLength(16);
    const top = sheet.panels.find((p) => p.id === 'lid-top')!;
    const corners = top.polygon;
    for (const wedge of wedges) {
        expect(wedge.creases).toHaveLength(1);
        const crease = wedge.creases![0];
        const corner = corners.reduce((best, c) => (Math.hypot(c.x - crease.a.x, c.y - crease.a.y) < Math.hypot(best.x - crease.a.x, best.y - crease.a.y) ? c : best));
        expect(Math.hypot(corner.x - crease.a.x, corner.y - crease.a.y)).toBeLessThan(0.01);
        expect(Math.hypot(crease.b.x - crease.a.x, crease.b.y - crease.a.y)).toBeCloseTo(75.45, 1);
    }

    const pieceBox = (progress: number, key: string) => {
        const piece = buildAssembly('flower-lid-base', sheet, progress, 0.27).find((p) => p.key === key)!;
        const box = foldedBounds(piece.result.panels, piece.fold, piece.orientation);
        return { piece, box, size: { x: box.max.x - box.min.x, y: box.max.y - box.min.y, z: box.max.z - box.min.z } };
    };
    // Open: lid is a flat flower (301.8 across, no height), base is a flat net.
    const openLid = pieceBox(0, 'lid');
    expect(Math.max(openLid.size.x, openLid.size.z)).toBeGreaterThan(290);
    expect(openLid.size.y).toBeLessThan(2);
    const openBase = pieceBox(0, 'base');
    expect(Math.max(openBase.size.x, openBase.size.z)).toBeGreaterThan(480);
    // Partial: petals are folding down, lid height between flat and shut, nothing under the table.
    const midLid = pieceBox(0.5, 'lid');
    expect(midLid.size.y).toBeGreaterThan(10);
    expect(midLid.size.y).toBeLessThan(101);
    for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
        for (const key of ['lid', 'base']) {
            const { piece, box } = pieceBox(progress, key);
            expect(piece.position[1] + box.min.y, `${key} at ${progress}`).toBeGreaterThan(-0.6);
        }
    }
    // Closed: plain-top cube, petals down the four sides, footprint under 105, height 101.1.
    const shutLid = pieceBox(1, 'lid');
    expect(shutLid.size.x).toBeLessThan(105);
    expect(shutLid.size.z).toBeLessThan(105);
    expect(shutLid.piece.position[1] + shutLid.box.max.y).toBeCloseTo(101.1, 0);
    expect(shutLid.piece.position[1] + shutLid.box.min.y).toBeLessThan(2);
    const shutBase = pieceBox(1, 'base');
    expect(shutBase.size.y).toBeCloseTo(90.6, 0);
});
