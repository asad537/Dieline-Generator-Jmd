import { describe, expect, it } from 'vitest';
import { Box3, Vector3 } from 'three';
import type { BoxParams } from '@/types/design';
import previewSource from '../../components/preview3d/Preview3D.tsx?raw';
import { catalogueMeasurement } from '../dieline/catalogueMeasurements';
import { generateDieline, newBoxParams } from '../dieline/index';
import { buildAssembly, FLOWER_LID_STEPS, type AssemblyPiece } from './assembly';
import { computeFitDistance, pieceWorldBounds } from './cameraFraming';
import { foldShape } from './foldShape';
import { panelLayers, stackLift } from './layers';
import { materialColor, resolveFinishProps } from './materials';

// Pacdora 163020 closed 3D (verified 2026-12-23): 100.6 mm cube, plain square top, flower
// petals folded DOWN the four sides for the full height with the scalloped edge at the
// bottom, corner fans pleating round the corners, base tray hidden inside the wrap.
// These assertions measure the rendered planes, including each panel's stack lift and the
// board thickness direction, which the folded-bounds checks in the dieline suites cannot see.
const seed: BoxParams = { style: 'flower-lid-base', length: 100.6, width: 100.6, depth: 100.6, thickness: 0.5, unit: 'mm', construction: 'folding' };
const fresh = newBoxParams(catalogueMeasurement(seed, 'boxes-with-lid-flower-types')!.params);

/** World points of one panel's fold plane, shifted by its rendered stack lift. */
const layerCache = new WeakMap<AssemblyPiece, Map<string, number>>();
function worldPoints(piece: AssemblyPiece, panelId: string, board: number): Vector3[] {
    const panel = piece.result.panels.find((p) => p.id === panelId)!;
    let layers = layerCache.get(piece);
    if (!layers) layerCache.set(piece, (layers = panelLayers(piece.result.panels)));
    const lift = stackLift(panel, layers.get(panelId) ?? 0, 1) * board;
    const shape = foldShape(piece.result.panels, piece.fold);
    const scale = piece.scale ?? [1, 1, 1];
    return panel.polygon.map((pt) => {
        const placed = shape.place(panelId, pt);
        const v = placed.point.clone().addScaledVector(placed.normal, lift);
        return v.set(v.x * scale[0], v.y * scale[1], v.z * scale[2]).applyQuaternion(piece.orientation).add(new Vector3(...piece.position));
    });
}

const extent = (pts: Vector3[], axis: 'x' | 'y' | 'z') => [Math.min(...pts.map((v) => v[axis])), Math.max(...pts.map((v) => v[axis]))] as const;

describe('163020 flower lid 3D preview', () => {
    it.each([0.14, 0.5])('closed cube at board %s mm: plain top, petals down all four sides, base hidden', { timeout: 120_000 }, (board) => {
        const sheet = generateDieline({ ...fresh, thickness: board });
        const pieces = buildAssembly('flower-lid-base', sheet, 1, board);
        const lid = pieces.find((p) => p.key === 'lid')!;
        const base = pieces.find((p) => p.key === 'base')!;

        // Plain square top: flat, 100.6 x 100.6, one petal depth above the ground.
        const top = worldPoints(lid, 'lid-top', board);
        expect(extent(top, 'x')[1] - extent(top, 'x')[0]).toBeCloseTo(100.6, 1);
        expect(extent(top, 'z')[1] - extent(top, 'z')[0]).toBeCloseTo(100.6, 1);
        expect(extent(top, 'y')[1] - extent(top, 'y')[0]).toBeLessThan(0.01);
        expect(extent(top, 'y')[0]).toBeCloseTo(100.6 + board, 0);

        // Petals: vertical planes on all four sides, hinge at the top, scallop lobes
        // reaching the ground. They stack in sequence round the corners, so the innermost
        // side sits 3 boards inside the top's edge; no side may sit further in than that.
        const petalPlanes: number[] = [];
        for (const [id, axis] of [['lid-petal-back', 'z'], ['lid-petal-front', 'z'], ['lid-petal-left', 'x'], ['lid-petal-right', 'x']] as const) {
            const pts = worldPoints(lid, id, board);
            const [lo, hi] = extent(pts, axis);
            expect(hi - lo, id).toBeLessThan(0.01); // one vertical plane
            petalPlanes.push(Math.abs(lo));
            expect(extent(pts, 'y')[1], id).toBeCloseTo(100.6 + board, 0);
            expect(extent(pts, 'y')[0], id).toBeLessThan(2); // scalloped edge at the bottom
            // The scallop notch between the two lobes sits ~75 mm below the top
            // (petal depth 100.6 less lobe radius 25.15), well above the lobe tips.
            const notch = Math.max(...pts.filter((v) => Math.abs(v[axis === 'x' ? 'z' : 'x']) < 1).map((v) => v.y));
            expect(notch, id).toBeGreaterThan(15);
            expect(notch, id).toBeLessThan(40);
        }
        expect(Math.min(...petalPlanes)).toBeCloseTo(50.3 - 3 * board, 1);
        expect(Math.max(...petalPlanes)).toBeCloseTo(50.3, 1);

        // Corner fans: 16 pleat wedges wrapping the corners, bulging just past the petal
        // planes at the corner itself, none reaching the top face or the ground.
        const wedges = lid.result.panels.filter((p) => p.id.startsWith('lid-corner-'));
        expect(wedges).toHaveLength(16);
        for (const wedge of wedges) {
            const pts = worldPoints(lid, wedge.id, board);
            expect(Math.max(...pts.map((v) => Math.abs(v.x))), wedge.id).toBeLessThan(53);
            expect(Math.max(...pts.map((v) => Math.abs(v.z))), wedge.id).toBeLessThan(53);
            expect(extent(pts, 'y')[0], wedge.id).toBeGreaterThan(5);
        }
        const cornerBulge = Math.max(...wedges.flatMap((w) => worldPoints(lid, w.id, board).map((v) => Math.max(Math.abs(v.x), Math.abs(v.z)))));
        expect(cornerBulge).toBeGreaterThan(50.3);

        // Base hidden: every rendered base panel (outer flaps included, with their stack
        // lift) stays inside the innermost petal plane. Fitting the base to the lid top
        // alone left it poking through three petals by up to 1.5 mm at 0.5 mm board.
        const innermost = Math.min(...petalPlanes);
        for (const panel of base.result.panels) {
            const pts = worldPoints(base, panel.id, board);
            expect(Math.max(...pts.map((v) => Math.abs(v.x))), panel.id).toBeLessThan(innermost);
            expect(Math.max(...pts.map((v) => Math.abs(v.z))), panel.id).toBeLessThan(innermost);
        }
        // And its rim stays under the lid top, so nothing shows through the scallop notches.
        expect(pieceWorldBounds(base).max.y).toBeLessThan(100.6);
    });

    it('open/close animation stays grounded and tucks the base before the lid descends', { timeout: 120_000 }, () => {
        const board = 0.5;
        const sheet = generateDieline({ ...fresh, thickness: board });
        for (let i = 0; i <= 20; i++) {
            const p = i / 20;
            for (const piece of buildAssembly('flower-lid-base', sheet, p, board)) {
                // Nothing under the table, and the folding base no longer floats on a timed lift.
                expect(pieceWorldBounds(piece).min.y, `${piece.key} at ${p}`).toBeGreaterThan(board - 0.6);
                if (piece.key === 'base' && p <= FLOWER_LID_STEPS.over[1]) {
                    expect(pieceWorldBounds(piece).min.y, `base grounded at ${p}`).toBeLessThan(board + 0.6);
                }
            }
        }
        // By the time the lid starts down, the base is already tucked inside the petal wrap:
        // its outer flaps clear the innermost petal plane for the whole descent.
        for (const p of [FLOWER_LID_STEPS.close[0], 0.95, 1]) {
            const base = buildAssembly('flower-lid-base', sheet, p, board).find((piece) => piece.key === 'base')!;
            const outer = worldPoints(base, 'base-outer-front', board);
            expect(Math.max(...outer.map((v) => Math.abs(v.z))), `base tucked at ${p}`).toBeLessThan(50.3 - 3 * board);
        }
    });

    it('camera fit covers the flat sheet and the closed cube at the default front view', { timeout: 120_000 }, () => {
        const sheet = generateDieline({ ...fresh, thickness: 0.5 });
        const dir = new Vector3(0.35, 0.45, 1).normalize(); // Preview3D 'front' preset
        const fitAt = (p: number, aspect: number) => {
            const box = new Box3();
            for (const piece of buildAssembly('flower-lid-base', sheet, p, 0.5)) box.union(pieceWorldBounds(piece));
            return computeFitDistance(box, dir, { fovDeg: 35, aspect, fillX: 0.78, fillY: 0.72 });
        };
        // The flat two-piece sheet needs ~4.7x the closed cube's distance, which is why the
        // shared preview must follow this style through open/close (like hex/roll/lock lids)
        // and why the zoom-out limit must follow the assembly, not the closed extent.
        expect(fitAt(0, 1.2)).toBeGreaterThan(fitAt(1, 1.2) * 4);
        expect(fitAt(0, 0.8)).toBeGreaterThan(100.6 * 20); // past the old extent*20 clamp
        expect(previewSource).toContain("style === 'flower-lid-base'");
        expect(previewSource).toMatch(/follow=\{[^}]*flower-lid-base/);
        expect(previewSource).toContain('maxDistance={Math.max(extent * 20, frameExtent * 3)}');
        // Drag rotate + scroll zoom are the OrbitControls defaults; nothing disables them.
        expect(previewSource).not.toMatch(/enableRotate=\{false\}|enableZoom=\{false\}/);
    });

    it('plain kraft and white grades render without the admin library', () => {
        // Built-in specs (LibrarySeeder values): white stays plain, kraft keeps its colour
        // and grain, instead of the slug being used as a colour until the library registers.
        for (const slug of ['white-210g', 'white-250g', 'white-300g', 'white-350g', 'white-400g']) {
            expect(materialColor(slug, 'outside'), slug).toBe('#f8fafc');
            expect(resolveFinishProps(slug).bumpScale, slug).toBe(0);
        }
        for (const slug of ['kraft-120g', 'kraft-190g', 'kraft-250g', 'kraft-350g', 'kraft-custom']) {
            expect(materialColor(slug, 'outside'), slug).toBe('#c8a27a');
            expect(materialColor(slug, 'inside'), slug).toBe('#b98f63');
            expect(resolveFinishProps(slug).bumpScale, slug).toBeGreaterThan(0);
            expect(resolveFinishProps(slug).roughness, slug).toBeGreaterThan(0.85);
        }
        // And the preview re-reads the spec when the library does register.
        expect(previewSource).toContain('useMaterialsVersion()');
    });
});
