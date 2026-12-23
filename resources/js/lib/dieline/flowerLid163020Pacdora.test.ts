import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { BoxParams } from '@/types/design';
import { dielineToDxf } from '../export/dxf';
import { buildPrintPdf } from '../export/pdf';
import { dielineToSvg } from '../export/svg';
import { buildAssembly } from '../three/assembly';
import { foldShape, foldedBounds } from '../three/foldShape';
import { bounds } from './geometry';
import { svgPathToPolylines } from './svgPath';
import { catalogueMeasurement, drawingForMaterial } from './catalogueMeasurements';
import { extractPart, generateDieline, newBoxParams } from './index';

const slug = 'boxes-with-lid-flower-types';
const seed: BoxParams = { style: 'flower-lid-base', length: 100.6, width: 100.6, depth: 100.6, thickness: 0.5, unit: 'mm', construction: 'folding' };
const fresh = newBoxParams(catalogueMeasurement(seed, slug)!.params);
const sheet = generateDieline(drawingForMaterial(fresh, 'white-350g'));

/** Cut bounds of the free Pacdora DXF reference (defaults, white-350g), parsed as text. */
function dxfCutBounds() {
    const text = readFileSync(new URL('../../fixtures/dielines/flower-lid-163020-100.6x100.6x100.6-white-350g-0.5mm-reference.dxf', import.meta.url), 'utf8');
    const lines = text.split(/\r?\n/);
    let layer = '';
    let inEntities = false;
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i + 1 < lines.length; i += 2) {
        const code = lines[i].trim();
        const value = lines[i + 1].trim();
        if (code === '2' && value === 'ENTITIES') inEntities = true;
        if (!inEntities) continue;
        if (code === '8') layer = value;
        if (layer !== 'cuts') continue;
        if (code === '10' || code === '11') xs.push(Number(value));
        if (code === '20' || code === '21') ys.push(Number(value));
        if (code === '40') {
            // Arc radius: extend the last centre by the radius on both axes (bounds only).
            const r = Number(value);
            xs.push(xs[xs.length - 1] - r, xs[xs.length - 1] + r);
            ys.push(ys[ys.length - 1] - r, ys[ys.length - 1] + r);
        }
    }
    return { width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
}

it('163020 design area matches the Pacdora DXF cut bounds at defaults', { timeout: 120_000 }, () => {
    const reference = dxfCutBounds();
    expect(reference.width).toBeCloseTo(818.8, 1);
    expect(reference.height).toBeCloseTo(497.0, 1);
    expect(sheet.overallSize.width).toBeCloseTo(reference.width, 1);
    expect(sheet.overallSize.height).toBeCloseTo(reference.height, 1);
    // Exact swept Pacdora design areas at every enabled grade's thickness.
    for (const [t, w, h] of [[0.27, 819.26, 497.46], [0.35, 819.1, 497.3], [0.42, 818.96, 497.16], [0.5, 818.8, 497.0],
        [0.14, 819.52, 497.72], [0.26, 819.28, 497.48], [0.33, 819.14, 497.34], [0.46, 818.88, 497.08],
        [0.2, 819.4, 497.6], [0.32, 819.16, 497.36]] as const) {
        const result = generateDieline({ ...fresh, thickness: t });
        expect(result.overallSize.width).toBeCloseTo(w, 2);
        expect(result.overallSize.height).toBeCloseTo(h, 2);
    }
    expect(sheet.sizes!.inner).toEqual({ length: 100, width: 100, depth: 100 });
    expect(sheet.sizes!.outer.length).toBeCloseTo(106, 5);
});

it('163020 exports SVG, DXF and PDF with cut/crease layers, per part too', { timeout: 120_000 }, async () => {
    const svg = dielineToSvg(sheet, { params: fresh });
    expect(svg).toContain(sheet.cutPath);
    expect(svg).toContain('Crease');
    expect(sheet.creasePaths.length).toBeGreaterThan(20);
    const dxf = dielineToDxf(sheet);
    expect(dxf).toContain('CUT');
    expect(dxf).toContain('FOLD');
    expect(dxf).toContain('BLEED');
    const lidDxf = dielineToDxf(extractPart(sheet, 'lid'));
    expect(lidDxf).toContain('CUT');
    const bytes = await buildPrintPdf([{ name: 'Outside', result: sheet, artwork: null }], { title: 'Flower lid', params: fresh });
    expect(new TextDecoder('latin1').decode(bytes.slice(0, 5))).toBe('%PDF-');
    expect(new TextDecoder('latin1').decode(bytes)).toContain('/Separation /Crease');
});

it('163020 generator matches the DXF fixture point by point at defaults', { timeout: 120_000 }, () => {
    // DXF sheet -> generator sheet: x - 30, 560 - y (cut bounds 818.8 x 497, lid left, base right).
    const text = readFileSync(new URL('../../fixtures/dielines/flower-lid-163020-100.6x100.6x100.6-white-350g-0.5mm-reference.dxf', import.meta.url), 'utf8');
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
    const map = (x: number, y: number) => ({ x: x - 30, y: 560 - y });
    const distToSeg = (p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) => {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
        return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
    };
    const distToPaths = (p: { x: number; y: number }, paths: { pts: { x: number; y: number }[]; closed?: boolean }[]) =>
        Math.min(...paths.flatMap(({ pts, closed }) => [...pts.slice(1).map((b, i) => distToSeg(p, pts[i], b)),
            ...(closed && pts.length > 2 ? [distToSeg(p, pts[pts.length - 1], pts[0])] : [])]));
    const cutPaths = svgPathToPolylines(sheet.cutPath, { precise: true });
    const creasePaths = sheet.creasePaths.flatMap((d) => svgPathToPolylines(d, { precise: true }));
    let checked = 0;
    for (const e of ents) {
        if (e.layer === 'cuts' && e.type === 'LINE') {
            const a = map(e.v['10'][0], e.v['20'][0]);
            const b = map(e.v['11'][0], e.v['21'][0]);
            for (const p of [a, b, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }]) {
                expect(distToPaths(p, cutPaths), `cut ${JSON.stringify(p)}`).toBeLessThan(0.06);
                checked++;
            }
        } else if (e.layer === 'cuts' && e.type === 'ARC') {
            const [cx, cy, r] = [e.v['10'][0], e.v['20'][0], e.v['40'][0]];
            let [a0, a1] = [e.v['50'][0], e.v['51'][0]];
            if (a1 < a0) a1 += 360;
            for (let i = 0; i <= 4; i++) {
                const rad = ((a0 + (a1 - a0) * i / 4) * Math.PI) / 180;
                const p = map(cx + r * Math.cos(rad), cy + r * Math.sin(rad));
                expect(distToPaths(p, cutPaths), `arc ${JSON.stringify(p)}`).toBeLessThan(0.12);
                checked++;
            }
        } else if (e.layer === 'folds' && e.type === 'LINE') {
            const a = map(e.v['10'][0], e.v['20'][0]);
            const b = map(e.v['11'][0], e.v['21'][0]);
            if (Math.hypot(a.x - b.x, a.y - b.y) < 0.01) continue;
            for (const p of [a, b, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }]) {
                expect(distToPaths(p, creasePaths), `fold ${JSON.stringify(p)}`).toBeLessThan(0.06);
                checked++;
            }
        }
    }
    expect(checked).toBeGreaterThan(400);
    // 16 corner wedges, split outer wings/tips/corner flaps, 3 mm bleed all round.
    expect(sheet.panels.filter((p) => p.id.startsWith('lid-corner-'))).toHaveLength(16);
    for (const id of ['base-outer-back-left', 'base-outer-front-right', 'base-tip-left', 'base-tip-right', 'base-corner-back-left']) {
        expect(sheet.panels.some((p) => p.id === id), id).toBe(true);
    }
    const bleed = bounds(svgPathToPolylines(sheet.bleedPath, { precise: true }).map((p) => p.pts));
    expect(bleed.width).toBeCloseTo(818.8 + 6, 0);
    expect(bleed.height).toBeCloseTo(497 + 6, 0);
});

it('163020 3D assembly folds petals over the base at open, partial and shut', { timeout: 120_000 }, () => {
    for (const progress of [0, 0.5, 1]) {
        const pieces = buildAssembly('flower-lid-base', sheet, progress, fresh.thickness);
        expect(pieces.map((p) => p.key).sort()).toEqual(['base', 'lid']);
        for (const piece of pieces) {
            expect(Number.isFinite(piece.fold)).toBe(true);
            expect(piece.position.every(Number.isFinite)).toBe(true);
            const box = foldedBounds(piece.result.panels, piece.fold, piece.orientation);
            // Nothing sinks under the table while folding.
            expect(piece.position[1] + box.min.y, `${piece.key} at ${progress}`).toBeGreaterThan(-0.6);
        }
    }
    const shut = buildAssembly('flower-lid-base', sheet, 1, fresh.thickness);
    const base = shut.find((p) => p.key === 'base')!;
    const lid = shut.find((p) => p.key === 'lid')!;
    const baseBox = foldedBounds(base.result.panels, 1, base.orientation);
    const lidBox = foldedBounds(lid.result.panels, 1, lid.orientation);
    // Base tray folds to its floor footprint and wall height; the pleated flower lid
    // wraps it, petal tips on the ground, top one petal-depth above it.
    expect(baseBox.max.x - baseBox.min.x).toBeLessThan(107);
    expect(baseBox.max.z - baseBox.min.z).toBeLessThan(107);
    expect(baseBox.max.y - baseBox.min.y).toBeCloseTo(90.6, 0);
    expect(lidBox.max.x - lidBox.min.x).toBeLessThan(106);
    expect(lidBox.max.z - lidBox.min.z).toBeLessThan(106);
    expect(lid.position[1] + lidBox.min.y).toBeCloseTo(0.5, 0);
    expect(lid.position[1] + lidBox.max.y).toBeCloseTo(101.1, 0);
    // Pacdora closed 3D: plain square top, petals folded DOWN the four sides over the base
    // (no interlock on top), scalloped edge toward the bottom, base hidden inside the wrap.
    const world = (piece: typeof lid, id: string) => {
        const panel = piece.result.panels.find((p) => p.id === id)!;
        const shape = foldShape(piece.result.panels, piece.fold);
        return panel.polygon.map((pt) => {
            const v = shape.place(id, pt).point;
            const s = piece.scale ?? [1, 1, 1];
            return v.set(v.x * s[0], v.y * s[1], v.z * s[2]).applyQuaternion(piece.orientation)
                .add({ x: piece.position[0], y: piece.position[1], z: piece.position[2] } as never);
        });
    };
    const topPts = world(lid, 'lid-top');
    expect(Math.max(...topPts.map((v) => v.y)) - Math.min(...topPts.map((v) => v.y))).toBeLessThan(0.01);
    expect(topPts[0].y).toBeCloseTo(101.1, 0);
    const baseHalfX = Math.max(...world(base, 'base').map((v) => Math.abs(v.x)));
    const baseHalfZ = Math.max(...world(base, 'base').map((v) => Math.abs(v.z)));
    for (const [id, axis, half] of [['lid-petal-front', 'z', baseHalfZ], ['lid-petal-back', 'z', baseHalfZ], ['lid-petal-right', 'x', baseHalfX], ['lid-petal-left', 'x', baseHalfX]] as const) {
        const pts = world(lid, id);
        // Vertical side plane outside the base, spanning nearly the full height.
        expect(Math.min(...pts.map((v) => Math.abs(v[axis]))), id).toBeGreaterThan(half);
        expect(Math.max(...pts.map((v) => v.y)), id).toBeCloseTo(101.1, 0);
        expect(Math.min(...pts.map((v) => v.y)), id).toBeLessThan(2);
    }
    // Closed cube: footprint about the 100.6 top (corner pleats bulge a little), height 101.1.
    expect(lidBox.max.x - lidBox.min.x).toBeLessThan(105);
    expect(lidBox.max.z - lidBox.min.z).toBeLessThan(105);
});
