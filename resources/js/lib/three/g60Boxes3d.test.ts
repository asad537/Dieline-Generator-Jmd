import type { BoxParams } from '@/types/design';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { catalogueMeasurement } from '../dieline/catalogueMeasurements';
import { generateDieline, newBoxParams } from '../dieline/index';
import { buildAssembly, type AssemblyPiece } from './assembly';
import { clashesAt, foldClashes, rubbing, summariseClashes } from './foldCollisions';
import { foldShape } from './foldShape';
import { panelLayers, stackLift } from './layers';

// 3D audit g60 (2026-12-24): folded form of five Pacdora templates against their
// reference construction — 112100 handle rings + window, 36201105 drawer slide,
// 161013 lid over base with double ears, 156004 snap tongue, 106010 lid hinged
// on the front with the tuck at the back. World points include each panel's
// rendered stack lift, so inside/outside order is what the preview shows.

const CASES = {
    barbie: [
        'barbie-favor-box',
        { style: 'barbie-favor-112100', length: 150, width: 93, depth: 350, thickness: 0.5, unit: 'mm', construction: 'folding' },
    ],
    drawer: [
        'sleeve-drawer-perfume-box',
        {
            style: 'rigid-drawer',
            length: 170,
            width: 130,
            depth: 35,
            thickness: 2,
            unit: 'mm',
            construction: 'rigid',
            rigid: { boardThickness: 2, turnIn: 20, lidClearance: 1.5 },
        },
    ],
    ears: [
        'boxes-with-lid-double-ears',
        { style: 'double-ears-lid-base', length: 202.6, width: 201.6, depth: 40.6, thickness: 0.5, unit: 'mm', construction: 'folding' },
    ],
    snap: [
        'tuck-end-box-snap-lock',
        { style: 'tuck-snap-lock', length: 162.5, width: 102, depth: 82, thickness: 0.5, unit: 'mm', construction: 'folding' },
    ],
    backOpen: [
        'back-open-auto-lock',
        { style: 'back-open-auto-lock', length: 120.6, width: 60.6, depth: 161.6, thickness: 0.5, unit: 'mm', construction: 'folding' },
    ],
} as const satisfies Record<string, readonly [string, BoxParams]>;

function setup(key: keyof typeof CASES) {
    const [slug, seed] = CASES[key];
    const params = newBoxParams(catalogueMeasurement(seed, slug)!.params);
    return { params, result: generateDieline(params) };
}

function worldPoints(piece: AssemblyPiece, panelId: string, board: number): Vector3[] {
    const panel = piece.result.panels.find((p) => p.id === panelId)!;
    const lift = stackLift(panel, panelLayers(piece.result.panels).get(panelId) ?? 0, 1) * board;
    const shape = foldShape(piece.result.panels, piece.fold);
    const scale = piece.scale ?? [1, 1, 1];
    return panel.polygon.map((pt) => {
        const placed = shape.place(panelId, pt);
        const v = placed.point.clone().addScaledVector(placed.normal, lift);
        return v
            .set(v.x * scale[0], v.y * scale[1], v.z * scale[2])
            .applyQuaternion(piece.orientation)
            .add(new Vector3(...piece.position));
    });
}
const ext = (pts: Vector3[], axis: 'x' | 'y' | 'z') => [Math.min(...pts.map((p) => p[axis])), Math.max(...pts.map((p) => p[axis]))] as const;
const mid = (pts: Vector3[], axis: 'x' | 'y' | 'z') => (ext(pts, axis)[0] + ext(pts, axis)[1]) / 2;

describe('g60 3D folded forms', () => {
    it('112100 barbie stands upright: window front, handle rings meeting above the top', { timeout: 120_000 }, () => {
        const { params, result } = setup('barbie');
        const [piece] = buildAssembly(params.style, result, 1, params.thickness);
        const front = worldPoints(piece, 'front', params.thickness);
        expect(ext(front, 'y')[1] - ext(front, 'y')[0]).toBeCloseTo(350, 0); // tall, not lying on the window
        expect(mid(front, 'z')).toBeGreaterThan(40); // window face towards the camera
        expect(result.panels.find((p) => p.id === 'front')!.holes).toHaveLength(1);
        for (const id of ['handle-front', 'handle-back']) {
            const ring = worldPoints(piece, id, params.thickness);
            expect(ext(ring, 'y')[0], id).toBeGreaterThan(345); // rings rise past the top crease
            expect(Math.abs(mid(ring, 'z')), id).toBeLessThan(2); // and meet back to back at the centre
        }
        expect(summariseClashes(foldClashes(result.panels, 0.02, rubbing(params)))).toEqual([]);
        // Pacdora live mid: window front, both handle rings upright and apart
        // (slotted flaps fold over them last, ring through the slot).
        const [midPiece] = buildAssembly(params.style, result, 0.5, params.thickness);
        const midPts = (id: string) => worldPoints(midPiece, id, params.thickness);
        expect(mid(midPts('front'), 'z')).toBeGreaterThan(40);
        for (const id of ['top-side-1', 'top-side-2']) {
            const flap = midPts(id);
            expect(ext(flap, 'y')[1], id).toBeGreaterThan(450); // still upright at mid
        }
        const ringZ = ['handle-front', 'handle-back'].map((id) => {
            const ring = midPts(id);
            expect(ext(ring, 'y')[1], id).toBeGreaterThan(380); // upright past the top
            return mid(ring, 'z');
        });
        expect(Math.abs(ringZ[0] - ringZ[1])).toBeGreaterThan(60); // apart at mid, merged only when closed
    });

    it('36201105 drawer sits inside the sleeve closed and slides out of the open end', { timeout: 120_000 }, () => {
        const { params, result } = setup('drawer');
        const closed = buildAssembly(params.style, result, 1, params.thickness);
        const open = buildAssembly(params.style, result, 0, params.thickness);
        const sleeve = closed.find((p) => p.key === 'sleeve')!;
        const drawer = closed.find((p) => p.key === 'drawer')!;
        const sleeveWall = worldPoints(sleeve, 'sleeve-face-3', params.thickness);
        const drawerBase = worldPoints(drawer, 'drawer-base', params.thickness);
        expect(ext(drawerBase, 'x')[1]).toBeLessThan(ext(sleeveWall, 'x')[1]); // tray inside the sleeve
        expect(ext(drawerBase, 'y')[0]).toBeGreaterThan(0);
        const travel = open.find((p) => p.key === 'drawer')!.position[0] - drawer.position[0];
        expect(travel).toBeGreaterThan(100); // slides out to the right, liner with it
        expect(open.find((p) => p.key === 'liner')!.position[0] - closed.find((p) => p.key === 'liner')!.position[0]).toBeCloseTo(travel, 6);
        // Pacdora live mid: the drawer is already half out (half its 170 length).
        const midTravel = Math.abs(buildAssembly(params.style, result, 0.5, params.thickness)
            .find((p) => p.key === 'drawer')!.position[0] - drawer.position[0]);
        expect(midTravel).toBeGreaterThan(78);
        expect(midTravel).toBeLessThan(92);
        expect(summariseClashes(clashesAt(result.panels, 1))).toEqual([]);
    });

    it('161013 lid wraps the base; ears sandwich the side walls, returns and tips inside', { timeout: 120_000 }, () => {
        const { params, result } = setup('ears');
        const pieces = buildAssembly(params.style, result, 1, params.thickness);
        const base = pieces.find((p) => p.key === 'base')!;
        const lid = pieces.find((p) => p.key === 'lid')!;
        const pts = (piece: AssemblyPiece, id: string) => worldPoints(piece, id, params.thickness);
        // Lid over base: lid wall outside the base wall, rim reaching the table, top above the base rim.
        expect(ext(pts(lid, 'lid-wall-left'), 'x')[0]).toBeLessThan(ext(pts(base, 'base-wall-right'), 'x')[0]);
        expect(ext(pts(lid, 'lid-wall-front'), 'y')[0]).toBeLessThan(2);
        expect(mid(pts(lid, 'lid'), 'y')).toBeGreaterThan(ext(pts(base, 'base-wall-front'), 'y')[1]);
        // Double ears lie along the side wall (not sticking past the corner), wall ear outside it,
        // return ear inside the side return; returns inside their walls, tips on the floor / under the lid top.
        const ear = pts(base, 'base-ear-back-left');
        expect(ext(ear, 'z')[0]).toBeGreaterThanOrEqual(ext(pts(base, 'base-wall-back'), 'z')[0] - 0.1);
        expect(mid(ear, 'x')).toBeGreaterThan(mid(pts(base, 'base-wall-left'), 'x'));
        expect(mid(pts(base, 'base-return-ear-back-left'), 'x')).toBeLessThan(mid(pts(base, 'base-return-left'), 'x'));
        expect(mid(pts(base, 'base-return-back'), 'z')).toBeGreaterThan(mid(pts(base, 'base-wall-back'), 'z'));
        expect(mid(pts(base, 'base-tip-back'), 'y')).toBeGreaterThan(mid(pts(base, 'base'), 'y'));
        expect(mid(pts(lid, 'lid-tip-back'), 'y')).toBeLessThan(mid(pts(lid, 'lid'), 'y'));
        // Pacdora live open: two flat nets side by side, base left, lid right.
        const open = buildAssembly(params.style, result, 0, params.thickness);
        const openBase = open.find((p) => p.key === 'base')!;
        const openLid = open.find((p) => p.key === 'lid')!;
        expect(openBase.fold).toBe(0);
        expect(openLid.fold).toBe(0);
        const baseNet = worldPoints(openBase, 'base', params.thickness);
        const lidNet = worldPoints(openLid, 'lid', params.thickness);
        expect(ext(lidNet, 'x')[0]).toBeGreaterThan(ext(baseNet, 'x')[1]); // beside, not overlapping
        expect(Math.abs(mid(lidNet, 'z') - mid(baseNet, 'z'))).toBeLessThan(5); // centres aligned
        expect(summariseClashes(clashesAt(result.panels, 1))).toEqual([]);
    });

    it('156004 snap flap wraps over the lid and the tongue locks inside under the tuck', { timeout: 120_000 }, () => {
        const { params, result } = setup('snap');
        const [piece] = buildAssembly(params.style, result, 1, params.thickness);
        const pts = (id: string) => worldPoints(piece, id, params.thickness);
        expect(mid(pts('snap-flap'), 'y')).toBeGreaterThan(mid(pts('top-lid'), 'y')); // over, not under, the lid
        const tongue = pts('snap-tongue');
        expect(ext(tongue, 'y')[1]).toBeLessThan(ext(pts('top-tuck'), 'y')[0]); // tongue below the tuck tip
        expect(ext(tongue, 'z')[0]).toBeGreaterThan(ext(pts('front'), 'z')[0]); // inside the box
        // Thumb notch in the snap flap's free edge, centred, reaching the front
        // edge of the closed top so it stays visible/correct (Pacdora live).
        const snapPanel = result.panels.find((p) => p.id === 'snap-flap')!;
        const sheetMaxY = Math.max(...snapPanel.polygon.map((q) => q.y));
        const snapCx = (Math.min(...snapPanel.polygon.map((r) => r.x)) + Math.max(...snapPanel.polygon.map((r) => r.x))) / 2;
        const notchDip = Math.min(...snapPanel.polygon.filter((q) => Math.abs(q.x - snapCx) < 1 && q.y > sheetMaxY - 12).map((q) => q.y));
        expect(sheetMaxY - notchDip).toBeGreaterThan(7); // r9 notch cut into the edge
        expect(ext(pts('snap-flap'), 'z')[1]).toBeGreaterThan(ext(pts('front'), 'z')[1] - 3);
        expect(summariseClashes(foldClashes(result.panels, 0.02, rubbing(params)))).toEqual([]);
    });

    it('106010 lid hinges on the front and tucks inside the back', { timeout: 120_000 }, () => {
        const { params, result } = setup('backOpen');
        const [piece] = buildAssembly(params.style, result, 1, params.thickness);
        const pts = (id: string) => worldPoints(piece, id, params.thickness);
        expect(mid(pts('front'), 'z')).toBeGreaterThan(0);
        expect(mid(pts('top-lid'), 'y')).toBeGreaterThan(160);
        const tuck = pts('top-tuck');
        expect(mid(tuck, 'z')).toBeGreaterThan(mid(pts('back'), 'z')); // inside the back wall
        expect(mid(tuck, 'z')).toBeLessThan(0); // at the back, not the front
        expect(ext(tuck, 'y')[0]).toBeGreaterThan(140); // hanging down from the lid
        expect(result.panels.find((p) => p.id === 'top-lid')!.parentId).toBe('front'); // hinged on the front
        expect(summariseClashes(foldClashes(result.panels, 0.02, rubbing(params)))).toEqual([]);
    });
});
