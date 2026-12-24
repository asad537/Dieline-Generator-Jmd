import { Box3, Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { BoxParams } from '../../types/design';
import { generateDieline } from '../dieline';
import { buildAssembly, type AssemblyPiece } from './assembly';
import { foldedBounds } from './foldShape';

// 3D audit 2026-12-24 (Pacdora known forms): 181600 lid telescopes over the
// body, 110080 thin envelope with the arch flap down the back, 157080 sleeve
// flush covering most of the length (oval lid hidden inside), 110090 heart
// tabs meeting upright over the flat top, 163020 cube with petals down.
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
        // Heart: 164 square tube, flat top at 270.5, hearts meeting above it.
        const heart = union(closed[3]);
        expect(size(heart).x).toBeCloseTo(164, 0);
        expect(heart.max.y).toBeCloseTo(332.5, 0);
        // Flower: near-cube, petal skirt reaching the ground.
        const flower = union(closed[4]);
        expect(size(flower).y).toBeCloseTo(100.6, 0);
        expect(flower.min.y).toBeLessThanOrEqual(0.6);
        expect(size(flower).x).toBeLessThan(106);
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
