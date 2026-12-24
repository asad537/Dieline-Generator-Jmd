import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { BoxParams } from '@/types/design';
import { dielineToDxf } from '../export/dxf';
import { buildPrintPdf } from '../export/pdf';
import { dielineToSvg } from '../export/svg';
import { buildAssembly } from '../three/assembly';
import { foldedBounds } from '../three/foldShape';
import { pickBasicDimensions } from '../../components/editor/dielineAnnotations';
import { flapMarks } from '../../components/editor/flapAnnotations';
import { catalogueMeasurement } from './catalogueMeasurements';
import { bounds } from './geometry';
import { svgPathToPolylines } from './svgPath';
import { extractPart, generateDieline, newBoxParams } from './index';

const seed: BoxParams = {
    style: 'rigid-open-gift', length: 184, width: 104, depth: 42, thickness: 2,
    unit: 'mm', construction: 'rigid', rigid: { boardThickness: 2, turnIn: 15 },
};
const fresh = newBoxParams(catalogueMeasurement(seed, 'open-gift-box')!.params);
const sheet = generateDieline(fresh);

// The six DXF sheets, bottom to top, with their cut bounds there.
const SHEETS = [
    { part: 'back-strip', minY: 63, maxY: 95.1, width: 180.7, height: 32.1 },
    { part: 'base', minY: 185.1, maxY: 264.9, width: 424.1, height: 79.8 },
    { part: 'liner', minY: 354.9, maxY: 532.458, width: 186, height: 177.558 },
    { part: 'lid', minY: 622.458, maxY: 973.283, width: 234.2, height: 350.825 },
    { part: 'base-board', minY: 1063.283, maxY: 1251.283, width: 268, height: 188 },
    { part: 'lid-board', minY: 1341.283, maxY: 1649.283, width: 190, height: 308 },
] as const;

type Pt = { x: number; y: number };
function dxfEntities() {
    const text = readFileSync(new URL('../../fixtures/dielines/open-gift-36011001-184x104x42-greyboard-2mm-reference.dxf', import.meta.url), 'utf8');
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

const distToSeg = (p: Pt, a: Pt, b: Pt) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const u = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p.x - a.x - u * dx, p.y - a.y - u * dy);
};
const distToPaths = (p: Pt, paths: { pts: Pt[]; closed?: boolean }[]) =>
    Math.min(...paths.flatMap(({ pts, closed }) => [...pts.slice(1).map((b, i) => distToSeg(p, pts[i], b)),
        ...(closed && pts.length > 2 ? [distToSeg(p, pts[pts.length - 1], pts[0])] : [])]));

it('36011001 catalogue preset opens at the DXF default on wrap paper', () => {
    const measured = catalogueMeasurement(seed, 'open-gift-box')!;
    expect(measured.material).toBe('wrap-paper');
    expect(measured.params.rigidCoreProfile).toBe(36011001);
    expect(sheet.parts).toEqual(['back-strip', 'base', 'liner', 'lid', 'base-board', 'lid-board']);
    for (const s of SHEETS) {
        const part = extractPart(sheet, s.part);
        expect(part.overallSize.width, s.part).toBeCloseTo(s.width, 2);
        expect(part.overallSize.height, s.part).toBeCloseTo(s.height, 2);
    }
});

it('36011001 generator matches the DXF cut, crease and bleed point by point per sheet', { timeout: 120_000 }, () => {
    const ents = dxfEntities();
    expect(ents).toHaveLength(217);
    let checked = 0;
    for (const s of SHEETS) {
        const part = extractPart(sheet, s.part);
        const paths = {
            cuts: svgPathToPolylines(part.cutPath, { precise: true }),
            folds: part.creasePaths.flatMap((d) => svgPathToPolylines(d, { precise: true })),
            bleeds: part.bleedPath ? svgPathToPolylines(part.bleedPath, { precise: true }) : [],
        };
        const map = (x: number, y: number): Pt => ({ x: x - 30, y: s.maxY - y });
        const mine: Record<string, Pt[]> = { cuts: [], folds: [], bleeds: [] };
        for (const e of ents) {
            const ys = e.v['20'] ?? [];
            if (!ys.length) continue;
            const midY = ys.reduce((a, b) => a + b, 0) / ys.length;
            // Bleed outlines reach 3 mm past the cut bounds; sheets are far apart.
            if (midY < s.minY - 10 || midY > s.maxY + 10) continue;
            const target = paths[e.layer as keyof typeof paths];
            if (!target?.length) throw new Error(`${s.part} has no ${e.layer} path for a DXF entity`);
            const samples: Pt[] = [];
            if (e.type === 'LINE') {
                const a = map(e.v['10'][0], e.v['20'][0]);
                const b = map(e.v['11'][0], e.v['21'][0]);
                samples.push(a, b, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
            } else if (e.type === 'ARC') {
                const [cx, cy, r] = [e.v['10'][0], e.v['20'][0], e.v['40'][0]];
                let [a0, a1] = [e.v['50'][0], e.v['51'][0]];
                if (a1 < a0) a1 += 360;
                for (let i = 0; i <= 8; i++) {
                    const rad = ((a0 + (a1 - a0) * i / 8) * Math.PI) / 180;
                    samples.push(map(cx + r * Math.cos(rad), cy + r * Math.sin(rad)));
                }
            } else if (e.type === 'SPLINE') {
                const ctrl = e.v['10'].map((x, i) => map(x, e.v['20'][i]));
                for (let i = 0; i <= 4; i++) {
                    const u = i / 4;
                    samples.push({
                        x: (1 - u) ** 2 * ctrl[0].x + 2 * u * (1 - u) * ctrl[1].x + u ** 2 * ctrl[2].x,
                        y: (1 - u) ** 2 * ctrl[0].y + 2 * u * (1 - u) * ctrl[1].y + u ** 2 * ctrl[2].y,
                    });
                }
            }
            for (const p of samples) {
                expect(distToPaths(p, target), `${s.part} ${e.layer} ${JSON.stringify(p)}`).toBeLessThan(0.06);
                checked++;
            }
            mine[e.layer].push(...samples);
        }
        // Reverse: every vertex we draw sits on a DXF line of the same layer
        // (sampled DXF points are dense along lines; use segment distance via
        // the samples' own polyline per entity is overkill — vertices only).
        for (const layer of ['cuts', 'folds', 'bleeds'] as const) {
            if (!mine[layer].length) continue;
            const dxfPaths = [{ pts: mine[layer] }];
            for (const path of paths[layer]) {
                for (const p of path.pts) {
                    const near = Math.min(...mine[layer].map((q) => Math.hypot(p.x - q.x, p.y - q.y)));
                    expect(near, `${s.part} ${layer} extra vertex ${JSON.stringify(p)}`).toBeLessThan(2.5);
                    void dxfPaths;
                }
            }
        }
        if (s.part.endsWith('-board')) expect(part.bleedPath).toBe('');
        else {
            const bleed = bounds(svgPathToPolylines(part.bleedPath, { precise: true }).map((p) => p.pts));
            expect(bleed.minX, s.part).toBeCloseTo(-3, 2);
        }
    }
    expect(checked).toBeGreaterThan(600);
});

it('36011001 thickness is editable and changes the geometry; flap Details change it too', { timeout: 120_000 }, () => {
    for (const t of [1, 1.5, 2.5, 3]) {
        const result = generateDieline({ ...fresh, thickness: t, rigid: { boardThickness: t, turnIn: 15 } });
        const lid = extractPart(result, 'lid');
        const board = extractPart(result, 'lid-board');
        expect(board.overallSize.width).toBeCloseTo(184 + 2 * t + 2, 2);
        expect(lid.overallSize.width).toBeCloseTo(184 + 2 * t + 2 + 2 * (20 + t + 0.1), 2);
        expect(extractPart(result, 'base').overallSize.width).toBeCloseTo(30 + 2 * (104 + 0.35 * t) + 184 + 0.35 * t, 2);
    }
    const flapped = generateDieline({ ...fresh, flapSizes: { standard: true, giftTurnIn: 20, giftEar: 12, giftFlap: 30, giftMagnet: 5 } });
    expect(extractPart(flapped, 'base').overallSize.height).toBeCloseTo(20 + 42.7 + 12, 2);
    expect(extractPart(flapped, 'lid-board').overallSize.height).toBeCloseTo(30 + 21 + 109 + 47 + 109, 2);
});

it('36011001 exports SVG, DXF and PDF per part and combined', { timeout: 120_000 }, async () => {
    const svg = dielineToSvg(sheet, { params: fresh });
    expect(svg).toContain('Crease');
    const dxf = dielineToDxf(sheet);
    expect(dxf).toContain('CUT');
    expect(dxf).toContain('FOLD');
    expect(dxf).toContain('BLEED');
    for (const s of SHEETS) {
        const partDxf = dielineToDxf(extractPart(sheet, s.part));
        expect(partDxf, s.part).toContain('CUT');
        if (!s.part.endsWith('-board')) expect(partDxf, s.part).toContain('BLEED');
    }
    const bytes = await buildPrintPdf([{ name: 'Outside', result: sheet, artwork: null }], { title: 'Open gift box', params: fresh });
    expect(new TextDecoder('latin1').decode(bytes.slice(0, 5))).toBe('%PDF-');
});

it('36011001 dimension lines and blue flap labels are placed', () => {
    const dims = pickBasicDimensions(sheet, 'outside', fresh);
    expect(dims.map((d) => Math.round(d.valueMm))).toEqual([184, 104, 42]);
    const marks = flapMarks(sheet, fresh, 'outside', null);
    expect(marks.map((m) => m.key)).toEqual(expect.arrayContaining(['giftTurnIn', 'giftEar', 'glue', 'giftFlap', 'giftMagnet', 'bleed']));
});

it('36011001 3D tray and cover open and close', () => {
    for (const progress of [0, 0.5, 1]) {
        const pieces = buildAssembly('rigid-open-gift', sheet, progress, 2);
        expect(pieces.map((p) => p.key)).toEqual(['base-board', 'lid']);
        for (const piece of pieces) {
            const box = foldedBounds(piece.result.panels, piece.fold, piece.orientation);
            expect(piece.position[1] + box.min.y, `${piece.key} at ${progress}`).toBeGreaterThan(-1);
            expect(box.max.x - box.min.x).toBeGreaterThan(100);
        }
    }
    const shut = buildAssembly('rigid-open-gift', sheet, 1, 2);
    const lid = shut.find((p) => p.key === 'lid')!;
    const lidBox = foldedBounds(lid.result.panels, 1, lid.orientation);
    // Closed: cover footprint is the board face, top one spine above the back.
    expect(lidBox.max.x - lidBox.min.x).toBeCloseTo(190, 0);
    expect(lid.position[1] + lidBox.max.y).toBeCloseTo(2 + 47, 0);
    const open = buildAssembly('rigid-open-gift', sheet, 0, 2);
    const openLid = open.find((p) => p.key === 'lid')!;
    const openBox = foldedBounds(openLid.result.panels, 1, openLid.orientation);
    expect(openBox.max.y).toBeGreaterThan(lidBox.max.y + 40);
});
