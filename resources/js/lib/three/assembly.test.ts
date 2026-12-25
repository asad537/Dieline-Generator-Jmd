import { Box3, Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { BoxParams } from '../../types/design';
import { generateDieline, rigidSizes } from '../dieline';
import { buildAssembly, LID_LIFT_EXTRA, MAGNETIC_OPEN_DEG, type AssemblyPiece } from './assembly';
import { foldedBounds } from './foldShape';

function worldBounds(piece: AssemblyPiece): Box3 {
    const local = foldedBounds(piece.result.panels, piece.fold, piece.orientation);
    return local.applyMatrix4(new Matrix4().makeTranslation(new Vector3(...piece.position)));
}

const rigid: BoxParams = {
    style: 'rigid-lid-base',
    length: 200,
    width: 150,
    depth: 60,
    thickness: 2,
    unit: 'mm',
    construction: 'rigid',
    rigid: { boardThickness: 2, turnIn: 18, lidDepth: 30, lidClearance: 1.5 },
};

describe('3D assembly', () => {
    it('folds the FEFCO 0300 trays and places the larger lid over the base', () => {
        const params: BoxParams = { style: 'fefco-0300', length: 300, width: 200, depth: 60, thickness: 1, unit: 'mm', construction: 'folding' };
        const result = generateDieline(params);
        const flat = buildAssembly(params.style, result, 0, params.thickness);
        const closed = buildAssembly(params.style, result, 1, params.thickness);
        expect(flat.map((piece) => piece.key)).toEqual(['base', 'lid']);
        expect(flat.map((piece) => piece.fold)).toEqual([0, 0]);
        expect(closed.map((piece) => piece.fold)).toEqual([1, 1]);
        const base = worldBounds(closed[0]);
        const lid = worldBounds(closed[1]);
        expect(lid.min.x).toBeLessThan(base.min.x);
        expect(lid.max.x).toBeGreaterThan(base.max.x);
        expect(lid.min.z).toBeLessThan(base.min.z);
        expect(lid.max.z).toBeGreaterThan(base.max.z);
        expect(lid.max.y).toBeCloseTo(base.max.y + 0.05, 3);
        expect(lid.min.y).toBeLessThan(base.max.y);
    });
    it('folding boxes are one centred piece standing on the ground', () => {
        const result = generateDieline({
            style: 'mailer',
            length: 220,
            width: 160,
            depth: 70,
            thickness: 1.5,
            unit: 'mm',
            construction: 'corrugated',
        });
        const [piece, ...rest] = buildAssembly('mailer', result, 1, 1.5);
        expect(rest).toHaveLength(0);
        const b = worldBounds(piece);
        // Centerline foldPlane puts the neutral plane at thickness / 2 so the outer bottom sits at y = 0.
        expect(b.min.y).toBeCloseTo(0.75, 3);
        expect((b.min.x + b.max.x) / 2).toBeCloseTo(0, 3);
        expect((b.min.z + b.max.z) / 2).toBeCloseTo(0, 3);
    });

    it('closes the rigid lid over the base and lifts it when opened', () => {
        const result = generateDieline(rigid);
        const s = rigidSizes(rigid);
        const closed = buildAssembly('rigid-lid-base', result, 1, s.board);
        expect(closed.map((p) => p.key)).toEqual(['base', 'lid']);

        const base = worldBounds(closed[0]);
        const lid = worldBounds(closed[1]);

        // Full-depth lid: round the base, its top board on the base's walls, down to the ground.
        expect(lid.min.x).toBeLessThan(base.min.x);
        expect(lid.max.z).toBeGreaterThan(base.max.z);
        expect(lid.max.y).toBeCloseTo(base.max.y + s.board, 3);
        expect(lid.min.y).toBeCloseTo(base.min.y, 3);
        // Inside the lid's board there is room for the wrapped base.
        expect(lid.max.x - lid.min.x - 2 * s.board).toBeGreaterThan(base.max.x - base.min.x);

        // A rigid box is always put together: opening only lifts the lid clear.
        const open = buildAssembly('rigid-lid-base', result, 0, s.board);
        expect(open.map((p) => p.fold)).toEqual([1, 1]);
        expect(open[0].position).toEqual(closed[0].position);
        expect(worldBounds(open[1]).min.y - lid.min.y).toBeCloseTo(lid.max.y - lid.min.y + LID_LIFT_EXTRA, 3);
    });

    it('slides the drawer and its liner through the open end of the sleeve (−X)', () => {
        const result = generateDieline({ ...rigid, style: 'rigid-drawer' });
        const closed = buildAssembly('rigid-drawer', result, 1, 2);
        const open = buildAssembly('rigid-drawer', result, 0, 2);
        expect(closed.map((p) => p.key)).toEqual(['sleeve', 'drawer', 'liner']);
        // The sleeve stays put; drawer and liner move together, along X only.
        expect(open[0].position).toEqual(closed[0].position);
        // The back wall closes the positive X end. Open, the drawer has slid most of
        // the way out but stays engaged in the sleeve (g60 3D audit).
        expect(open[1].position[0] - closed[1].position[0]).toBeLessThan(-100);
        expect(worldBounds(open[1]).max.x).toBeGreaterThan(worldBounds(open[0]).min.x);
        expect(worldBounds(open[1]).min.x).toBeLessThan(worldBounds(open[0]).min.x);
        expect(open[2].position[0] - closed[2].position[0]).toBeCloseTo(open[1].position[0] - closed[1].position[0], 6);
        expect(open[1].position[2]).toBeCloseTo(closed[1].position[2], 6);
        // Closed, the drawer is inside the sleeve (sides, floor and top).
        const sleeve = worldBounds(closed[0]);
        const drawer = worldBounds(closed[1]);
        expect(drawer.min.y).toBeGreaterThan(sleeve.min.y);
        expect(drawer.max.y).toBeLessThan(sleeve.max.y);
        expect(drawer.min.z).toBeGreaterThan(sleeve.min.z);
        expect(drawer.max.z).toBeLessThan(sleeve.max.z);
    });

    it('stands the two neck pieces on the base floor and shows a band of neck under the lid', () => {
        const result = generateDieline({ ...rigid, style: 'rigid-shoulder', rigid: { ...rigid.rigid!, shoulderHeight: 18 } });
        const pieces = buildAssembly('rigid-shoulder', result, 1, 2);
        expect(pieces.map((p) => p.key)).toEqual(['base', 'sleeve-a', 'sleeve-b', 'lid']);
        // The parts are designed together on one sheet: every piece is painted from it.
        expect(pieces.map((p) => p.surface)).toEqual(['main', 'main', 'main', 'main']);
        expect(pieces[0].result.overallSize).toEqual(result.overallSize);
        const base = worldBounds(pieces[0]);
        const neckA = worldBounds(pieces[1]);
        const neckB = worldBounds(pieces[2]);
        const lid = worldBounds(pieces[3]);
        // On the base floor (its inner face at y = board), inside the base walls, rising above them.
        for (const neck of [neckA, neckB]) {
            expect(neck.min.y).toBeCloseTo(2, 1);
            expect(neck.min.x).toBeGreaterThan(base.min.x);
            expect(neck.max.x).toBeLessThan(base.max.x);
            expect(neck.max.y).toBeGreaterThan(base.max.y);
        }
        // The lid covers the neck's top and leaves the set band of neck showing above the base.
        expect(lid.max.y).toBeGreaterThan(neckA.max.y);
        expect(lid.min.y - base.max.y).toBeCloseTo(18, 1);
        expect(lid.min.x).toBeLessThan(neckA.min.x);
        // Opening lifts the lid.
        expect(worldBounds(buildAssembly('rigid-shoulder', result, 0, 2)[3]).min.y).toBeGreaterThan(lid.min.y + 18);
    });

    it('wraps the book cover under, beside and over the tray, and opens only the front cover', () => {
        const result = generateDieline({ ...rigid, style: 'rigid-book' });
        const closed = buildAssembly('rigid-book', result, 1, 2);
        const open = buildAssembly('rigid-book', result, 0, 2);
        expect(closed.map((p) => p.key)).toEqual(['base', 'liner', 'lid']);
        const tray = worldBounds(closed[0]);
        const cover = worldBounds(closed[2]);
        // Bounds are board surfaces: the back board (0..2 mm) lies on the ground, its inner face at
        // 2 mm; the tray's outer bottom stands on it (its floor board 2..4 mm).
        expect(cover.min.y).toBeCloseTo(2, 1);
        expect(tray.min.y).toBeCloseTo(4, 1);
        expect(cover.max.y).toBeGreaterThan(tray.max.y);
        expect(cover.max.y - tray.max.y).toBeLessThan(5);
        // The tray sits within the cover's footprint.
        expect(tray.min.x).toBeGreaterThan(cover.min.x - 0.01);
        expect(tray.max.x).toBeLessThan(cover.max.x + 0.01);
        // Open: the tray stays, the front cover swings up well above the box.
        expect(open[0].position).toEqual(closed[0].position);
        expect(worldBounds(open[2]).max.y).toBeGreaterThan(cover.max.y + 100);
        expect(open[2].result.panels.find((p) => p.id === 'lid-spine')?.foldAngle).toBe(90);
    });

    it('swings the magnetic lid open on its hinge', () => {
        const result = generateDieline({ ...rigid, style: 'rigid-magnetic' });
        const magClosed = buildAssembly('rigid-magnetic', result, 1, 2);
        const magOpen = buildAssembly('rigid-magnetic', result, 0, 2);
        const closedLid = magClosed.find((p) => p.key === 'lid')!;
        const openLid = magOpen.find((p) => p.key === 'lid')!;
        expect(openLid.position).toEqual(closedLid.position);
        expect(magOpen.find((p) => p.key === 'base')?.position).toEqual(magClosed.find((p) => p.key === 'base')?.position);
        expect(closedLid.result.panels.find((p) => p.id === 'lid-bottom')?.parentId).toBeUndefined();
        expect(closedLid.result.panels.find((p) => p.id === 'lid-back')?.parentId).toBe('lid-bottom');
        expect(closedLid.result.panels.find((p) => p.id === 'lid-top')?.foldAngle).toBe(90);
        expect(openLid.result.panels.find((p) => p.id === 'lid-top')?.foldAngle).toBe(90 - MAGNETIC_OPEN_DEG);
    });

    // 3D audit 2026-12-24 (group 65): ground contact and clip checks at the
    // Pacdora default sizes. Bounds are panel planes; a plate hangs one
    // board below its plane, so a resting box's lowest plane is `board`.
    it('150083 flip rectangle: lock strips and tabs do not fin above the lid', () => {
        const params: BoxParams = { style: 'flip-top-rectangle-150083', length: 150, width: 150, depth: 80, thickness: 0.5, unit: 'mm', construction: 'folding' };
        const result = generateDieline(params);
        const [closed] = buildAssembly(params.style, result, 1, 0.5);
        const b = worldBounds(closed);
        expect(b.min.y).toBeCloseTo(0.5, 3);
        // Lid top plane at depth + board; nothing stands above it.
        expect(b.max.y).toBeLessThanOrEqual(80.5 + 0.01);
        expect(closed.result.panels.some((p) => p.id.endsWith('-lockstrip'))).toBe(true);
        expect(closed.result.panels.some((p) => p.id.endsWith('-locktab'))).toBe(true);
        // The 2D dieline itself is untouched by the 3D split.
        expect(result.panels.some((p) => p.id.includes('lock'))).toBe(false);
    });

    it('150040 FEFCO 0421: tray rests on its base, not floated on lock tab tips', () => {
        const params: BoxParams = { style: 'fefco-0421', length: 310, width: 203.5, depth: 62, thickness: 1.5, unit: 'mm', construction: 'corrugated' };
        const result = generateDieline(params);
        for (const progress of [0, 0.5, 1]) {
            const [piece] = buildAssembly(params.style, result, progress, 1.5);
            const b = worldBounds(piece);
            // Base plane on the table (board), lock tabs in their slots below it.
            expect(b.min.y).toBeGreaterThanOrEqual(1.5 - 0.01);
            if (progress === 1) {
                expect(b.max.y).toBeCloseTo(62 + 1.5, 1);
                expect(b.max.x - b.min.x).toBeCloseTo(203.5, 1);
            }
        }
    });

    it('112060 christmas heart: never sinks below the table while folding', () => {
        const params: BoxParams = { style: 'christmas-heart-112060', length: 120, width: 120, depth: 120, thickness: 0.5, unit: 'mm', construction: 'folding' };
        const result = generateDieline(params);
        for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
            const [piece] = buildAssembly(params.style, result, progress, 0.5);
            expect(worldBounds(piece).min.y).toBeGreaterThanOrEqual(0.5 - 0.01);
        }
        const [closed] = buildAssembly(params.style, result, 1, 0.5);
        const b = worldBounds(closed);
        expect(b.max.x - b.min.x).toBeCloseTo(120, 1);
        // Hearts stand upright over the lid (120 wall + 45 heart).
        expect(b.max.y).toBeCloseTo(165.5, 1);
    });

    it('360210 long sleeve drawer: drawer rests on the sleeve inner floor', () => {
        const params: BoxParams = {
            style: 'long-sleeve-drawer', length: 304, width: 84, depth: 84, thickness: 2, unit: 'mm',
            construction: 'rigid', rigid: { boardThickness: 2, turnIn: 30, lidClearance: 1 }, flapSizes: { standard: true },
        };
        const result = generateDieline(params);
        const closed = buildAssembly(params.style, result, 1, 2);
        const sleeve = worldBounds(closed.find((p) => p.key === 'sleeve')!);
        const drawer = worldBounds(closed.find((p) => p.key === 'drawer')!);
        expect(sleeve.min.y).toBeCloseTo(2, 3);
        // One board above the sleeve underside: on its inner floor, clear of
        // the sleeve top, centred across the sleeve.
        expect(drawer.min.y).toBeCloseTo(sleeve.min.y + 2, 3);
        expect(drawer.max.y).toBeLessThan(sleeve.max.y);
        expect((drawer.min.z + drawer.max.z) / 2).toBeCloseTo((sleeve.min.z + sleeve.max.z) / 2, 3);
        // Shut: 30 mm of drawer showing at the pull end, far ends flush.
        expect(drawer.max.x).toBeCloseTo(sleeve.max.x, 1);
        expect(sleeve.min.x - drawer.min.x).toBeCloseTo(30, 1);
        const open = buildAssembly(params.style, result, 0, 2);
        const openDrawer = worldBounds(open.find((p) => p.key === 'drawer')!);
        expect(openDrawer.max.x).toBeLessThan(sleeve.min.x + 80);
        expect(openDrawer.min.y).toBeCloseTo(drawer.min.y, 3);
    });

    it('181220 polygonal lid: lid rests on the table while flat, caps the base shut', () => {
        const params: BoxParams = { style: 'polygonal-lid-181220', length: 60, width: 60, depth: 180, thickness: 0.5, unit: 'mm', construction: 'folding' };
        const result = generateDieline(params);
        for (const progress of [0, 0.5, 1]) {
            const pieces = buildAssembly(params.style, result, progress, 0.5);
            for (const piece of pieces) {
                expect(worldBounds(piece).min.y).toBeGreaterThanOrEqual(0.5 - 0.01);
            }
        }
        const closed = buildAssembly(params.style, result, 1, 0.5);
        const base = worldBounds(closed.find((p) => p.key === 'base')!);
        const lid = worldBounds(closed.find((p) => p.key === 'lid')!);
        expect(base.min.y).toBeCloseTo(0.5, 3);
        expect(lid.max.y).toBeCloseTo(base.max.y + 0.5, 1);
        expect(lid.min.y).toBeLessThan(base.max.y);
        expect(lid.max.x - lid.min.x).toBeGreaterThan(base.max.x - base.min.x);
    });
});

describe('3D audit g70: 151240 / 36601009 / 36101109 / 311030 / 188260', () => {
    const scaledBounds = (piece: AssemblyPiece) => {
        const local = foldedBounds(piece.result.panels, piece.fold, piece.orientation);
        if (piece.scale) local.applyMatrix4(new Matrix4().makeScale(...piece.scale));
        return local.applyMatrix4(new Matrix4().makeTranslation(new Vector3(...piece.position)));
    };
    const gen = (params: BoxParams) => generateDieline(params);

    it('151240: halves lie side by side flat, then nest concentric one board apart', { timeout: 120_000 }, () => {
        const params: BoxParams = { style: 'four-sided-corner-flip-top', length: 120, width: 120, depth: 120, thickness: 0.5, unit: 'mm', construction: 'folding' };
        const result = gen(params);
        const open = buildAssembly(params.style, result, 0, 0.5).map(scaledBounds);
        // Flat halves do not overlap in x (neither hides the other).
        expect(open[0].max.x).toBeLessThan(open[1].min.x);
        const closed = buildAssembly(params.style, result, 1, 0.5);
        const [inner, outer] = closed.map(scaledBounds);
        // Nested: outer footprint one board beyond inner on every side, lids stacked.
        expect(outer.min.x).toBeCloseTo(inner.min.x - 0.5, 1);
        expect(outer.max.x).toBeCloseTo(inner.max.x + 0.5, 1);
        expect(outer.min.z).toBeCloseTo(inner.min.z + 0.5, 1);
        expect(outer.max.z).toBeCloseTo(inner.max.z + 1.5, 1);
        expect(outer.max.y).toBeCloseTo(inner.max.y + 0.5, 1);
        expect(inner.min.y).toBeCloseTo(0.5, 1);
        // Mid: tray and lid upright side by side, not yet nested.
        const mid = buildAssembly(params.style, result, 0.55, 0.5).map(scaledBounds);
        expect(mid[0].max.x).toBeLessThan(mid[1].min.x);
        expect(mid[0].max.y).toBeGreaterThan(60);
    });

    it('36601009: telescope lid covers the base to the ground closed, lifts clear open', { timeout: 120_000 }, () => {
        const params: BoxParams = { style: 'lotion-lid-36601009', length: 180, width: 100, depth: 40, thickness: 2, unit: 'mm', construction: 'rigid', rigid: { boardThickness: 2, turnIn: 15, lidClearance: 1.4 } };
        const result = gen(params);
        const closed = buildAssembly(params.style, result, 1, 2);
        const base = scaledBounds(closed.find((p) => p.key === 'base')!);
        const lid = scaledBounds(closed.find((p) => p.key === 'lid')!);
        expect(lid.min.y).toBeCloseTo(0, 1);
        expect(lid.max.y).toBeCloseTo(base.max.y + 2, 0);
        expect(lid.min.x).toBeLessThan(base.min.x);
        expect(lid.max.z).toBeGreaterThan(base.max.z);
        const open = buildAssembly(params.style, result, 0, 2);
        expect(scaledBounds(open.find((p) => p.key === 'lid')!).min.y).toBeGreaterThan(base.max.y);
        // Mid: lid still lifted clear above the base (Pacdora live).
        const mid = buildAssembly(params.style, result, 0.55, 2);
        expect(scaledBounds(mid.find((p) => p.key === 'lid')!).min.y).toBeGreaterThan(base.max.y);
    });

    it('36101109: flap drops down the front closed, top leans back open', { timeout: 120_000 }, () => {
        const params: BoxParams = { style: 'rigid-flip-magnetic', length: 184, width: 130, depth: 40.15, thickness: 2, unit: 'mm', construction: 'rigid', rigid: { boardThickness: 2, turnIn: 30.3, lidDepth: 44.65, lidClearance: 1.5, magnet: true } };
        const result = gen(params);
        const closed = buildAssembly(params.style, result, 1, 2);
        const lid = scaledBounds(closed.find((p) => p.key === 'lid')!);
        const flapLiner = scaledBounds(closed.find((p) => p.key === 'lid-liner-flap')!);
        // Flap liner flat against the tray front (z ~65.5), part-way down.
        expect(flapLiner.min.z).toBeCloseTo(65.5, 0);
        expect(flapLiner.min.y).toBeGreaterThan(5);
        expect(flapLiner.max.y).toBeCloseTo(lid.max.y, 0);
        const open = buildAssembly(params.style, result, 0, 2);
        expect(scaledBounds(open.find((p) => p.key === 'lid')!).min.z).toBeLessThan(-100);
    });

    it('311030: stepped double divider, straps folded back not floating across', { timeout: 120_000 }, () => {
        const params: BoxParams = { style: 'divider-folds', length: 202, width: 154, depth: 52, thickness: 3, unit: 'mm', construction: 'corrugated' };
        const result = gen(params);
        const [piece] = buildAssembly(params.style, result, 1, 3);
        const b = scaledBounds(piece);
        const size = b.getSize(new Vector3());
        expect(size.x).toBeCloseTo(396, 0);
        expect(size.y).toBeCloseTo(53.5, 0);
        expect(size.z).toBeCloseTo(154, 0);
        expect(b.min.y).toBeCloseTo(1.5, 1);
        for (const id of ['strap-front', 'strap-back']) {
            expect(piece.result.panels.find((p) => p.id === id)?.foldAngle).toBe(180);
        }
    });

    it('188260: tall square lid shut on top, nothing under the table mid-fold', { timeout: 120_000 }, () => {
        const params: BoxParams = { style: 'square-lid-base', length: 120, width: 120, depth: 161, thickness: 0.5, unit: 'mm', construction: 'folding' };
        const result = gen(params);
        const closed = scaledBounds(buildAssembly(params.style, result, 1, 0.5)[0]);
        expect(closed.max.y).toBeCloseTo(161.5, 0);
        expect(closed.max.x - closed.min.x).toBeCloseTo(120, 0);
        for (const p of [0, 0.3, 0.55, 0.8, 1]) {
            expect(scaledBounds(buildAssembly(params.style, result, p, 0.5)[0]).min.y).toBeGreaterThanOrEqual(0);
        }
    });
});

describe('3D audit g55', () => {
    // 3D audit g55: the five Pacdora boxes at their catalogue defaults.
    const g55: [string, BoxParams][] = [
        ['36021001', { style: 'drawer-gift-36021001', length: 185, width: 133, depth: 100, thickness: 2, unit: 'mm', construction: 'rigid', rigid: { boardThickness: 2, turnIn: 25, lidClearance: 2 } }],
        ['36011001', { style: 'rigid-open-gift', length: 184, width: 104, depth: 42, thickness: 2, unit: 'mm', construction: 'rigid', rigid: { boardThickness: 2, turnIn: 15 }, rigidCoreProfile: 36011001, flapSizes: { standard: true } }],
        ['36601008', { style: 'rigid-lid-base', length: 180, width: 120, depth: 55, thickness: 2, unit: 'mm', construction: 'rigid', rigid: { boardThickness: 2, turnIn: 15, lidClearance: 1.4 }, rigidCoreProfile: 36601008 }],
        ['36018007', { style: 'rigid-shoulder', length: 230, width: 220, depth: 60, thickness: 2, unit: 'mm', construction: 'rigid', rigid: { boardThickness: 2, turnIn: 20, lidDepth: 25, shoulderHeight: 23 }, rigidCoreProfile: 36018007 }],
        ['156200', { style: 'flip-top-handle', length: 305, width: 205.5, depth: 100.5, thickness: 1.5, unit: 'mm', construction: 'corrugated' }],
    ];
    const g55Assembly = (index: number, progress: number) => {
        const [, params] = g55[index];
        return buildAssembly(params.style, generateDieline(params), progress, params.thickness);
    };

    it('36021001 rests on the ground and hides the wrap seam/side flaps', () => {
        for (const progress of [1, 0]) {
            const pieces = g55Assembly(0, progress);
            const caseWrap = pieces.find((p) => p.key === 'case')!;
            expect(worldBounds(caseWrap).min.y).toBeCloseTo(0, 1);
            for (const piece of pieces) {
                expect(piece.result.panels.some((panel) => /-(turnin|side-flap-\d+)$/.test(panel.id))).toBe(false);
            }
        }
        // Closed the drawer stands proud of the case mouth; open it slides out.
        const closed = g55Assembly(0, 1);
        const open = g55Assembly(0, 0);
        const drawerX = (pieces: AssemblyPiece[]) => worldBounds(pieces.find((p) => p.key === 'drawer')!).min.x;
        const caseX = worldBounds(closed.find((p) => p.key === 'case')!).min.x;
        expect(drawerX(closed)).toBeLessThan(caseX - 25);
        expect(drawerX(open)).toBeLessThan(drawerX(closed) - 100);
    });

    it('36011001 peaked flap lies over the tray front and swings open', () => {
        const closed = g55Assembly(1, 1);
        const tray = worldBounds(closed[0]);
        const cover = worldBounds(closed[1]);
        expect(cover.max.z).toBeGreaterThan(tray.max.z);
        expect(cover.max.y).toBeGreaterThan(tray.max.y);
        expect(worldBounds(g55Assembly(1, 0)[1]).max.y).toBeGreaterThan(cover.max.y + 100);
    });

    it('36601008 full-depth lid closes to the ground over the base', () => {
        const closed = g55Assembly(2, 1);
        const base = worldBounds(closed[0]);
        const lid = worldBounds(closed[1]);
        expect(lid.min.y).toBeCloseTo(0, 1);
        expect(lid.max.y).toBeCloseTo(base.max.y + 2, 1);
        expect(worldBounds(g55Assembly(2, 0)[1]).min.y).toBeGreaterThan(base.max.y);
    });

    it('36018007 lid seats over the frame, meeting the base top', () => {
        const closed = g55Assembly(3, 1);
        const base = worldBounds(closed[0]);
        const lid = worldBounds(closed[3]);
        expect(base.min.y).toBeCloseTo(0, 1);
        expect(lid.min.y).toBeGreaterThan(base.max.y);
        expect(lid.min.y).toBeLessThan(base.max.y + 5);
        expect(worldBounds(g55Assembly(3, 0)[3]).min.y).toBeGreaterThan(lid.max.y);
    });

    it('156200 closes with the handle standing above the lid front', () => {
        const [piece] = g55Assembly(4, 1);
        const box = worldBounds(piece);
        expect(box.min.y).toBeCloseTo(0.75, 1);
        expect(box.max.y).toBeGreaterThan(140);
        expect(box.max.x - box.min.x).toBeCloseTo(305, 0);
    });
});
