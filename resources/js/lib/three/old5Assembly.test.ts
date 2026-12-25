import { Box3, Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { BoxParams } from '../../types/design';
import { generateDieline } from '../dieline';
import { buildAssembly, type AssemblyPiece } from './assembly';
import { foldShape, foldedBounds } from './foldShape';
import { panelLayers, stackLift } from './layers';

// 3D audit 2026-12-24 (Pacdora known forms): 181600 lid telescopes over the
// body, 110080 thin envelope with the arch flap down the back, 157080 sleeve
// flush covering most of the length (oval lid hidden inside), 110090 heart
// tabs meeting upright over the flat top, 163020 cube with petals down.
// Live compare 2026-12-25: 181600 halves separate at mid (telescope late),
// 110080 arch concealed closed, 157080 oval holes concealed closed, 110090
// heart slit diagonal, 163020 petals down + lid hovering at mid.
const boxes: [string, BoxParams][] = [
    ['181600-tree', { style: 'tree-holiday', length: 180, width: 200, depth: 60, thickness: 0.5, unit: 'mm', construction: 'folding' }],
    ['110080-round', { style: 'tuck-round-lock', length: 230, width: 10, depth: 310, thickness: 0.5, unit: 'mm', construction: 'folding' }],
    ['157080-renovate', { style: 'flip-top-renovate', length: 150, width: 60, depth: 60, thickness: 0.5, unit: 'mm', construction: 'folding' }],
    ['110090-heart', { style: 'tuck-lid-110090', length: 164, width: 164, depth: 270, thickness: 0.5, unit: 'mm', construction: 'folding' }],
    ['163020-flower', { style: 'flower-lid-base', length: 100.6, width: 100.6, depth: 100.6, thickness: 0.5, unit: 'mm', construction: 'folding' }],
];

function worldBounds(piece: AssemblyPiece): Box3 {
    const local = foldedBounds(piece.result.panels, piece.fold, piece.orientation);
    const s = piece.scale ?? [1, 1, 1];
    return local.applyMatrix4(
        new Matrix4().makeTranslation(new Vector3(...piece.position)).multiply(new Matrix4().makeScale(s[0], s[1], s[2])),
    );
}
const union = (pieces: AssemblyPiece[]) => pieces.map(worldBounds).reduce((a, b) => a.union(b), new Box3());
const size = (b: Box3) => b.getSize(new Vector3());

/** Rendered world points of one panel (fold plane + stack lift), as in the flower preview test. */
function panelPoints(piece: AssemblyPiece, panelId: string, board = 0.5): Vector3[] {
    const panel = piece.result.panels.find((p) => p.id === panelId)!;
    const lift = stackLift(panel, panelLayers(piece.result.panels).get(panelId) ?? 0, 1) * board;
    const shape = foldShape(piece.result.panels, piece.fold);
    const s = piece.scale ?? [1, 1, 1];
    return panel.polygon.map((pt) => {
        const placed = shape.place(panelId, pt);
        const v = placed.point.clone().addScaledVector(placed.normal, lift);
        return v.set(v.x * s[0], v.y * s[1], v.z * s[2]).applyQuaternion(piece.orientation).add(new Vector3(...piece.position));
    });
}
const extent = (pts: Vector3[], axis: 'x' | 'y' | 'z') =>
    [Math.min(...pts.map((v) => v[axis])), Math.max(...pts.map((v) => v[axis]))] as const;

describe('old five 3D assemblies', () => {
    it('never sink under the table open, mid-fold or closed', () => {
        for (const [, params] of boxes) {
            const result = generateDieline(params);
            for (const p of [0, 0.25, 0.5, 0.75, 1]) {
                expect(union(buildAssembly(params.style, result, p, 0.5)).min.y).toBeGreaterThanOrEqual(0);
            }
        }
    }, 180000);

    it('closed forms match the Pacdora silhouettes', () => {
        const closed = boxes.map(([, params]) => buildAssembly(params.style, generateDieline(params), 1, 0.5));
        // Tree: lid cap (233 x 30 x 182) telescopes over the body, top 0.5 proud.
        const tree = closed[0].map((piece) => [piece.key, worldBounds(piece)] as const);
        const body = union(closed[0].filter((piece) => !piece.key.startsWith('lid')));
        const lid = union(closed[0].filter((piece) => piece.key.startsWith('lid')));
        expect(tree.length).toBe(6);
        expect(size(body).y).toBeCloseTo(60, 0);
        expect(lid.min.x).toBeLessThan(body.min.x);
        expect(lid.max.x).toBeGreaterThan(body.max.x);
        expect(lid.min.y).toBeGreaterThan(body.min.y);
        expect(lid.max.y).toBeCloseTo(body.max.y + 0.5, 1);
        // Round lock: thin 230 x 310 envelope, ~10.5 thick with board.
        const round = size(union(closed[1]));
        expect(round.x).toBeCloseTo(230, 0);
        expect(round.y).toBeCloseTo(310, 0);
        expect(round.z).toBeLessThan(12);
        // Renovate: sleeve flush with the tray's left end, covering 90 of 150.
        const tray = worldBounds(closed[2].find((piece) => piece.key === 'tray')!);
        const sleeve = worldBounds(closed[2].find((piece) => piece.key === 'sleeve')!);
        expect(sleeve.min.x).toBeCloseTo(tray.min.x, 1);
        expect(size(sleeve).x).toBeCloseTo(90, 0);
        expect(sleeve.min.y).toBeLessThanOrEqual(tray.min.y);
        expect(sleeve.max.y).toBeGreaterThanOrEqual(tray.max.y);
        // Heart: 164 square tube corner-on (slit diagonal), flat top at
        // 270.5, hearts meeting above it; footprint is the tube diagonal.
        const heart = union(closed[3]);
        expect(size(heart).x).toBeCloseTo(164 * Math.SQRT2, 0);
        expect(size(heart).z).toBeCloseTo(164 * Math.SQRT2, 0);
        expect(heart.max.y).toBeCloseTo(332.5, 0);
        // Flower: near-cube, petal skirt reaching the ground.
        const flower = union(closed[4]);
        expect(size(flower).y).toBeCloseTo(100.6, 0);
        expect(flower.min.y).toBeLessThanOrEqual(0.6);
        expect(size(flower).x).toBeLessThan(106);
    }, 180000);

    it('live poses: separate halves / concealed flaps / diagonal slit / hovering petals', () => {
        const at = (i: number, p: number) => buildAssembly(boxes[i][1].style, generateDieline(boxes[i][1]), p, 0.5);

        // 181600: mid and three-quarter slider the lid is still a separate
        // half lifted clear of the body; telescoping happens only late.
        for (const p of [0.5, 0.75]) {
            const pieces = at(0, p);
            const body = union(pieces.filter((piece) => !piece.key.startsWith('lid')));
            const lid = union(pieces.filter((piece) => piece.key.startsWith('lid')));
            expect(lid.min.y, `tree lid separate at ${p}`).toBeGreaterThan(body.max.y + 10);
        }
        const treeClosed = at(0, 1);
        expect(union(treeClosed.filter((piece) => piece.key.startsWith('lid'))).min.y)
            .toBeLessThan(union(treeClosed.filter((piece) => !piece.key.startsWith('lid'))).max.y);

        // 110080 closed: plain front to camera (+z), arch flap concealed
        // behind it on the back face.
        const round = at(1, 1)[0];
        expect(extent(panelPoints(round, 'front'), 'z')[0]).toBeGreaterThan(0);
        expect(extent(panelPoints(round, 'arch-flap'), 'z')[1]).toBeLessThan(0);

        // 157080 closed: oval-holed lid sits a board inside the wall it
        // folds over (back face, -z), so wall + sleeve conceal the holes;
        // nothing holed reaches the front face.
        const renovate = at(2, 1);
        const tray = renovate.find((piece) => piece.key === 'tray')!;
        const lidZ = extent(panelPoints(tray, 'lid'), 'z')[0];
        const wallZ = extent(panelPoints(tray, 'wall-front'), 'z')[0];
        expect(lidZ).toBeLessThan(0);
        expect(lidZ - wallZ).toBeGreaterThan(1.25);
        expect(tray.result.panels.find((panel) => panel.id === 'lid')?.holes).toHaveLength(3);

        // 110090 closed: heart plane (and its slit) diagonal to the tube
        // faces — equal x/z extents, hinge running corner-to-corner.
        const heartPiece = at(3, 1)[0];
        const heartPts = panelPoints(heartPiece, 'heart-front');
        const heartX = extent(heartPts, 'x')[1] - extent(heartPts, 'x')[0];
        const heartZ = extent(heartPts, 'z')[1] - extent(heartPts, 'z')[0];
        expect(heartX).toBeGreaterThan(40);
        expect(heartX).toBeCloseTo(heartZ, 0);
        const hinge = heartPiece.result.panels.find((panel) => panel.id === 'heart-front')!.hinge!;
        const shape = foldShape(heartPiece.result.panels, 1);
        const hingePts = [hinge.a, hinge.b].map((pt) =>
            shape.place('heart-front', pt).point.applyQuaternion(heartPiece.orientation));
        expect(Math.abs(hingePts[1].x - hingePts[0].x)).toBeCloseTo(Math.abs(hingePts[1].z - hingePts[0].z), 0);
        expect(Math.abs(hingePts[1].x - hingePts[0].x)).toBeGreaterThan(20);

        // 163020 mid: petals already folded down, lid hovering centred
        // over the folded base, petal tips clear above its rim.
        const flower = at(4, 0.5);
        const flowerBase = flower.find((piece) => piece.key === 'base')!;
        const flowerLid = flower.find((piece) => piece.key === 'lid')!;
        expect(flowerLid.fold).toBe(1);
        const lidBounds = worldBounds(flowerLid);
        expect(lidBounds.min.y).toBeGreaterThan(worldBounds(flowerBase).max.y);
        const lidCentre = lidBounds.getCenter(new Vector3());
        expect(Math.abs(lidCentre.x)).toBeLessThan(5);
        expect(Math.abs(lidCentre.z)).toBeLessThan(5);
        const petal = panelPoints(flowerLid, 'lid-petal-front');
        expect(extent(petal, 'y')[1] - extent(petal, 'y')[0]).toBeGreaterThan(95);
        expect(extent(petal, 'z')[1] - extent(petal, 'z')[0]).toBeLessThan(1);
    }, 180000);

    it('tree stays folded when open, lid lifted clear of the body', () => {
        const params = boxes[0][1];
        const open = buildAssembly(params.style, generateDieline(params), 0, 0.5);
        expect(open.every((piece) => piece.fold === 1)).toBe(true);
        const body = union(open.filter((piece) => !piece.key.startsWith('lid')));
        const lid = union(open.filter((piece) => piece.key.startsWith('lid')));
        expect(lid.min.y).toBeGreaterThan(body.max.y);
        expect(size(union(open)).x).toBeLessThan(240);
    }, 120000);
});
