import { readFileSync } from 'node:fs';
import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { BoxParams, Panel, Pt } from '../../types/design';
import { buildAssembly } from '../three/assembly';
import { pieceWorldBounds } from '../three/cameraFraming';
import { extractPart, generateDieline } from './index';
import { generateLongSleeveDrawer360210, longSleeveDrawer360210Sizes } from './styles/long-sleeve-drawer-360210';

/**
 * Pacdora 360210 long sleeve gift drawer box, edge-for-edge against the
 * signed-in DXF at 304 x 84 x 84 mm, rigid board t = 2 mm
 * (reference/long-sleeve-drawer-360210-304x84x84-t2-reference.dxf).
 * Six DXF sheets: drawer wrap, sleeve wrap, drawer end piece, drawer board
 * strip, sleeve end piece, sleeve board strip.
 */
const PARAMS: BoxParams = {
    style: 'long-sleeve-drawer', length: 304, width: 84, depth: 84, thickness: 2,
    unit: 'mm', construction: 'rigid',
    rigid: { boardThickness: 2, turnIn: 30, lidClearance: 1 },
    flapSizes: { standard: true },
};
const result = generateLongSleeveDrawer360210(PARAMS);
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const partPanels = (part: string) => result.panels.filter((p) => p.part === part);
const boxOf = (ps: Panel[]) => {
    const pts = ps.flatMap((p) => p.polygon);
    const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y);
    return {
        minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys),
        w: r3(Math.max(...xs) - Math.min(...xs)), h: r3(Math.max(...ys) - Math.min(...ys)),
    };
};

/* ---------------------------------------------------------- DXF fixture */

type Seg = { layer: string; a: Pt; b: Pt };
function dxfSegments(): Seg[] {
    const text = readFileSync(new URL('./reference/long-sleeve-drawer-360210-304x84x84-t2-reference.dxf', import.meta.url), 'utf8');
    const lines = text.split(/\r?\n/);
    const pairs: [string, string][] = [];
    for (let i = 0; i + 1 < lines.length; i += 2) pairs.push([lines[i].trim(), lines[i + 1].trim()]);
    const segs: Seg[] = [];
    let inEntities = false;
    let cur: { type: string; data: [string, string][] } | null = null;
    const flush = () => {
        if (!cur || (cur.type !== 'LINE' && cur.type !== 'ARC')) return;
        const get = (code: string) => cur!.data.filter(([c]) => c === code).map(([, v]) => v);
        const layer = get('8')[0] ?? '?';
        if (cur.type === 'LINE') {
            segs.push({
                layer,
                a: { x: Number(get('10')[0]), y: Number(get('20')[0]) },
                b: { x: Number(get('11')[0]), y: Number(get('21')[0]) },
            });
        } else {
            const cx = Number(get('10')[0]), cy = Number(get('20')[0]), r = Number(get('40')[0]);
            let a1 = Number(get('50')[0]), a2 = Number(get('51')[0]);
            while (a2 < a1) a2 += 360;
            const steps = 24;
            let prev: Pt | null = null;
            for (let i = 0; i <= steps; i++) {
                const a = ((a1 + ((a2 - a1) * i) / steps) * Math.PI) / 180;
                const q = { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
                if (prev) segs.push({ layer, a: prev, b: q });
                prev = q;
            }
        }
    };
    for (const [code, value] of pairs) {
        if (code === '2' && value === 'ENTITIES') { inEntities = true; continue; }
        if (!inEntities) continue;
        if (code === '0') { flush(); cur = { type: value, data: [] }; }
        else if (cur) cur.data.push([code, value]);
    }
    flush();
    return segs;
}

/** DXF sheets clustered by y (they are stacked with wide gaps), top sheet first in file order. */
function dxfSheets(): Seg[][] {
    const segs = dxfSegments().sort((a, b) => Math.min(a.a.y, a.b.y) - Math.min(b.a.y, b.b.y));
    const sheets: Seg[][] = [];
    let cur: Seg[] = [], maxY = -Infinity;
    for (const s of segs) {
        const lo = Math.min(s.a.y, s.b.y), hi = Math.max(s.a.y, s.b.y);
        if (cur.length && lo > maxY + 10) { sheets.push(cur); cur = []; maxY = -Infinity; }
        cur.push(s); maxY = Math.max(maxY, hi);
    }
    if (cur.length) sheets.push(cur);
    return sheets;
}

const distToSeg = (q: Pt, s: Seg) => {
    const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y;
    const len2 = dx * dx + dy * dy || 1;
    const u = Math.max(0, Math.min(1, ((q.x - s.a.x) * dx + (q.y - s.a.y) * dy) / len2));
    return Math.hypot(q.x - (s.a.x + u * dx), q.y - (s.a.y + u * dy));
};
const sampleSeg = (s: Seg, step = 2): Pt[] => {
    const len = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
    const n = Math.max(1, Math.ceil(len / step));
    return Array.from({ length: n + 1 }, (_, i) => ({
        x: s.a.x + ((s.b.x - s.a.x) * i) / n,
        y: s.a.y + ((s.b.y - s.a.y) * i) / n,
    }));
};
/** Worst distance from sampled points of `from` to the polyline set `to`. */
const worstGap = (from: Seg[], to: Seg[]) =>
    Math.max(0, ...from.flatMap((s) => sampleSeg(s)).map((q) => Math.min(...to.map((t) => distToSeg(q, t)))));

/**
 * Generated sheet edges in DXF orientation (y up, origin at cut min corner):
 * cut edges are panel edges that are not hinges; folds are the hinges.
 */
function generatedSheet(panels: Panel[]): { cuts: Seg[]; folds: Seg[] } {
    const b = boxOf(panels);
    const map = (q: Pt): Pt => ({ x: q.x - b.minX, y: q.y - b.minY });
    const key = (a: Pt, c: Pt) => [a, c].map((q) => `${r3(q.x)},${r3(q.y)}`).sort().join('|');
    const hingeKeys = new Set(panels.flatMap((p) => (p.hinge ? [key(map(p.hinge.a), map(p.hinge.b))] : [])));
    const cuts: Seg[] = [], folds: Seg[] = [];
    const seen = new Set<string>();
    for (const p of panels) {
        p.polygon.forEach((q, i) => {
            const a = map(q), c = map(p.polygon[(i + 1) % p.polygon.length]);
            const k = key(a, c);
            if (seen.has(k)) return;
            seen.add(k);
            // Every panel edge that is not a hinge is a cut, including the
            // slits between stacked turn-in gap strips in the DXF.
            if (!hingeKeys.has(k)) cuts.push({ layer: 'cuts', a, b: c });
        });
        if (p.hinge) folds.push({ layer: 'folds', a: map(p.hinge.a), b: map(p.hinge.b) });
    }
    return { cuts, folds };
}

function dxfSheet(sheet: Seg[], layer: string): Seg[] {
    const cuts = sheet.filter((s) => s.layer === 'cuts');
    const minX = Math.min(...cuts.flatMap((s) => [s.a.x, s.b.x]));
    const minY = Math.min(...cuts.flatMap((s) => [s.a.y, s.b.y]));
    // Band 1 sits at the DXF sheet's low-y end and at the editor sheet's top;
    // relative positions within each band agree, so overlay by min corner.
    return sheet.filter((s) => s.layer === layer).map((s) => ({
        layer,
        a: { x: s.a.x - minX, y: s.a.y - minY },
        b: { x: s.b.x - minX, y: s.b.y - minY },
    }));
}

describe('360210 long sleeve drawer: DXF edge-for-edge', () => {
    const sheets = dxfSheets();
    // DXF order: drawer wrap, sleeve wrap, drawer end, drawer strip, sleeve end, sleeve strip.
    const boardPanels = (part: string, end: boolean) =>
        partPanels(part).filter((p) => p.id.endsWith('-board-end') === end);

    it('fixture has six sheets with the measured cut sizes', () => {
        expect(sheets).toHaveLength(6);
        const sizes = sheets.map((sheet) => {
            const cuts = dxfSheet(sheet, 'cuts');
            const xs = cuts.flatMap((s) => [s.a.x, s.b.x]), ys = cuts.flatMap((s) => [s.a.y, s.b.y]);
            return [r3(Math.max(...xs)), r3(Math.max(...ys))];
        });
        expect(sizes).toEqual([
            [420.7, 360.8], [396.7, 384.8], [84, 84], [304, 336], [90, 90], [274, 360],
        ]);
    });

    it.each([
        ['drawer wrap', 0, () => partPanels('drawer')],
        ['sleeve wrap', 1, () => partPanels('sleeve')],
        ['drawer board end', 2, () => boardPanels('drawer-board', true)],
        ['drawer board strip', 3, () => boardPanels('drawer-board', false)],
        ['sleeve board end', 4, () => boardPanels('sleeve-board', true)],
        ['sleeve board strip', 5, () => boardPanels('sleeve-board', false)],
    ] as const)('%s cuts and folds match the DXF', (_name, index, panels) => {
        const gen = generatedSheet(panels());
        const cuts = dxfSheet(sheets[index], 'cuts');
        const folds = dxfSheet(sheets[index], 'folds');
        // Arc sampling: generated arcs are polylines, DXF arcs sampled at 24 steps.
        expect(worstGap(cuts, gen.cuts), JSON.stringify(cuts.map((s) => [s, worstGap([s], gen.cuts)]).sort((a, b) => (b[1] as number) - (a[1] as number))[0])).toBeLessThan(0.05);
        expect(worstGap(gen.cuts, cuts)).toBeLessThan(0.05);
        expect(worstGap(folds, gen.folds)).toBeLessThan(0.01);
        expect(worstGap(gen.folds, folds)).toBeLessThan(0.01);
    });

    it('wrap bleed is 3 mm on both printed sheets, board sheets have none', { timeout: 60000 }, () => {
        for (const [index, part] of [[0, 'drawer'], [1, 'sleeve']] as const) {
            const bleed = dxfSheet(sheets[index], 'bleeds');
            const xs = bleed.flatMap((s) => [s.a.x, s.b.x]), ys = bleed.flatMap((s) => [s.a.y, s.b.y]);
            // DXF bleed outline sits 3 mm outside the cut outline on every side.
            expect(r3(Math.min(...xs))).toBe(-3);
            expect(r3(Math.min(...ys))).toBe(-3);
            const extracted = extractPart(result, part);
            expect(extracted.bleed).toBe(3);
            expect(extracted.bleedPath).toContain('M');
            const cut = boxOf(partPanels(part));
            expect(r3(Math.max(...xs) - Math.min(...xs))).toBe(r3(cut.w + 6));
            expect(r3(Math.max(...ys) - Math.min(...ys))).toBe(r3(cut.h + 6));
        }
        expect(extractPart(result, 'drawer-board').bleedPath).toBe('');
        expect(result.dxfBleed).toBe(true);
        expect(result.bleed).toBe(3);
    });
});

describe('360210 long sleeve drawer: construction', () => {
    it('is wired into the catalogue generator with six labelled sheets', { timeout: 60000 }, () => {
        const viaIndex = generateDieline(PARAMS);
        expect(viaIndex.parts).toEqual(['drawer', 'sleeve', 'drawer-board', 'sleeve-board']);
        expect(viaIndex.combinedSheet).toBe(true);
        expect(viaIndex.sheetLabels?.map((l) => l.text)).toEqual([
            'Drawer · wrapping paper', 'Sleeve · wrapping paper', 'Drawer · greyboard', 'Sleeve · greyboard',
        ]);
        expect(boxOf(partPanels('drawer'))).toMatchObject({ w: 420.7, h: 360.8 });
        expect(boxOf(partPanels('sleeve'))).toMatchObject({ w: 396.7, h: 384.8 });
        expect(result.chipboard?.map((c) => [c.name, c.width, c.height])).toEqual([
            ['Drawer board strip', 304, 336],
            ['Drawer board end piece', 84, 84],
            ['Sleeve board strip', 274, 360],
            ['Sleeve board end piece', 90, 90],
        ]);
        expect(result.sizes?.knife).toEqual({ length: 304, width: 84, depth: 84 });
    });

    it('sleeve is 30 shorter and 2t+2 larger in cross-section; thickness moves the dieline', { timeout: 60000 }, () => {
        const s = longSleeveDrawer360210Sizes(PARAMS);
        expect(s).toMatchObject({ sleeveLength: 274, sleeveW: 90, sleeveD: 90, turnIn: 30, wing: 20, seam: 23 });
        for (const t of [1.5, 2.5, 3]) {
            const other = generateLongSleeveDrawer360210({
                ...PARAMS, thickness: t, rigid: { boardThickness: t, turnIn: 30, lidClearance: 1 },
            });
            const sleeve = other.panels.filter((p) => p.part === 'sleeve');
            // Sleeve cross grows with the board, so its wrap sheet grows too.
            expect(boxOf(sleeve).h).toBeCloseTo(384.8 + 8 * (t - 2), 3);
            expect(longSleeveDrawer360210Sizes({ ...PARAMS, thickness: t, rigid: { boardThickness: t, turnIn: 30 } }).sleeveW)
                .toBe(84 + 2 * t + 2);
        }
    });

    it('flap sizes override sleeve length, turn-in, wing, seam and bleed', { timeout: 60000 }, () => {
        const custom = generateLongSleeveDrawer360210({
            ...PARAMS, flapSizes: { outerLength: 260, tab: 24, wing: 16, glue: 18, bleed: 4 },
        });
        const at = (id: string) => custom.panels.find((p) => p.id === id)!;
        expect(boxOf([at('sleeve-face-3')]).w).toBe(260.6);
        expect(boxOf([at('drawer-turnin-2')]).w).toBe(24);
        expect(boxOf([at('drawer-wing-1')]).w).toBe(16);
        expect(boxOf([at('drawer-seam')]).h).toBe(18);
        expect(custom.bleed).toBe(4);
    });

    it('every panel is hinged inside its own part, ids unique, inches work', { timeout: 60000 }, () => {
        const ids = result.panels.map((p) => p.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const p of result.panels) {
            if (!p.parentId) continue;
            const parent = result.panels.find((q) => q.id === p.parentId)!;
            expect(parent.part, p.id).toBe(p.part);
            expect(p.hinge, p.id).toBeDefined();
        }
        const inches = generateLongSleeveDrawer360210({
            ...PARAMS, length: 12, width: 3.5, depth: 3.5, thickness: 0.08, unit: 'in',
            rigid: { boardThickness: 0.08, turnIn: 1.2 },
        });
        expect(inches.sizes?.knife.length).toBeCloseTo(304.8, 1);
        expect(() => generateLongSleeveDrawer360210({ ...PARAMS, depth: 0 })).toThrow(RangeError);
    });
});

describe('360210 long sleeve drawer: 3D open/close slide', () => {
    it('closed: sleeve covers the drawer with 30 showing; open: drawer slides clear', () => {
        const closed = buildAssembly('long-sleeve-drawer', result, 1, 2);
        expect(closed.map((p) => p.key)).toEqual(['sleeve', 'drawer']);
        const sleeve = pieceWorldBounds(closed[0]);
        const drawer = pieceWorldBounds(closed[1]);
        const size = (b: Box3) => b.getSize(new Vector3());
        // Tubes along x: drawer 304.6 wrap length, sleeve 274.6, cross 84.6 / 90.6.
        expect(size(drawer).x).toBeCloseTo(304.6, 0);
        expect(size(sleeve).x).toBeCloseTo(274.6, 0);
        expect(size(sleeve).y).toBeGreaterThan(size(drawer).y);
        expect(size(sleeve).z).toBeGreaterThan(size(drawer).z);
        // Closed ends flush at +x, pull end exposed at -x by the length difference.
        expect(drawer.max.x).toBeCloseTo(sleeve.max.x, 0);
        expect(sleeve.min.x - drawer.min.x).toBeCloseTo(30, 0);
        // Drawer centred inside the sleeve cross-section.
        expect(Math.abs((drawer.min.y + drawer.max.y) - (sleeve.min.y + sleeve.max.y))).toBeLessThan(6.1);
        expect(Math.abs((drawer.min.z + drawer.max.z) - (sleeve.min.z + sleeve.max.z))).toBeLessThan(6);

        const open = buildAssembly('long-sleeve-drawer', result, 0, 2);
        const openDrawer = pieceWorldBounds(open[1]);
        const openSleeve = pieceWorldBounds(open[0]);
        expect(openSleeve.min.x).toBeCloseTo(sleeve.min.x, 3);
        // Slid out towards -x, most of the drawer clear of the sleeve mouth.
        expect(openDrawer.max.x).toBeLessThan(openSleeve.min.x + 80);
        expect(openDrawer.min.x).toBeLessThan(drawer.min.x - 150);
        const half = buildAssembly('long-sleeve-drawer', result, 0.5, 2);
        const halfDrawer = pieceWorldBounds(half[1]);
        expect(halfDrawer.min.x).toBeLessThan(drawer.min.x);
        expect(halfDrawer.min.x).toBeGreaterThan(openDrawer.min.x);
    });
});
