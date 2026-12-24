import type { BoxParams, DielineResult, Panel, Pt } from '../../../types/design';
import { resolveFlaps } from '../flaps';
import { arcPoints, pt, rect } from '../geometry';
import { buildDielineResult } from '../result';
import { clamp, dims, fluteMeasured, hinge } from './parts';

/**
 * Pacdora 150040 — FEFCO 0421 tray with self-locking end walls and a hinged lid.
 *
 * Reference evidence (2026-12-24): Pacdora DXF at 310 × 203.5 × 62 mm, E-flute
 * t=1.5 (fixture fefco-0421-150040-310x203.5x62-corrugated-e-1.5mm-reference.dxf).
 * Sheet x = DXF x − 30, sheet y = 629 − DXF y. Cut bounds 588.5 × 564 mm,
 * bleed 5 mm (bounds 598.5 × 574), 18 fold segments, no glue flap.
 *
 * Measured layout (mm, t=1.5): base 203.5 (W) × 310 (L) with two 41 × 3 lock
 * slots at each end (centres ±41 from the base centre, slot width 2t). Left
 * long wall D−t=60.5 deep, right long wall D=62 deep carrying the lid on its
 * top crease; both walls L−5=305 long (ends inset t+1). Corner dust flaps
 * 78 long on a 2t hinge band at each long-wall end, r=t corner reliefs.
 * End walls D−t=60.5, rim band 2t=3, inner end walls 200.5 (W−2t) × 59.75
 * (D−1.5t) with two 37-wide lock tabs protruding 3.75 (2.5t) into the base
 * slots (tab shoulders run t at the top end, 2 at the bottom end, as drawn).
 * Lid 202 (W−t) × 311.5 (L+t) with 45° hinge-end chamfers, front tuck flap
 * 60.5 (D−t) × 302.5 (L−5t) with r15 free corners. No lid ears, no thumb notch.
 *
 * Per-flute DXFs 2026-12-24 (N/F/E/B/C/BE/A + custom, multiwall greyed):
 * overall N590x563 F589.6x563.8 E588.5x564 B584x568 C/BE581x570 A578x572.
 * Wall depth D-max(1,t)-ish, rim 2t, inner depth and lock tab from the
 * fluteMeasured tables in flapSpecs; lid W-t, tuck D-t.
 *
 * Three-size DXFs 2026-12-24 (t=1.5, sess-1338815756): 186x122.1x37.2 ->
 * 351.3x340.8, 310x203.5x62 -> 588.5x564, 465x305.25x93 -> 885x843. The
 * sheet is NOT a uniform scale: corner-flap hinge-to-tip extent is
 * round(0.4W) (49/81/122), lock slot length and tab-centre offset are
 * round(0.2W) (24/41/61, tab width slot-4), and the tuck free-corner radius
 * is min(15, round(tuck/4)) (9/15/15, capped). Chamfer leg 3.957, shoulder
 * run 1.206, rim/tab/slot-width (t-based) stay fixed across sizes. The three
 * sizes scale L/W/D together, so which dimension drives each rounded term
 * is inferred from the structure; independent L/W/D variation, inner/outer
 * modes and flap min/max remain UNVERIFIED.
 */
export const FEFCO_0421_150040_REFERENCE = {
    id: 150040,
    size: [310, 203.5, 62] as const,
    thickness: 1.5,
    designArea: { width: 588.5, height: 564 },
    bleed: 5,
} as const;

/** Rounded-rectangle lock slot, length along x, width along y, centred on (cx, cy). */
function slotHole(cx: number, cy: number, length: number, width: number): Pt[] {
    const r = width / 2;
    const x0 = cx - length / 2 + r;
    const x1 = cx + length / 2 - r;
    return [
        pt(x0, cy - r), pt(x1, cy - r),
        ...arcPoints(pt(x1, cy), r, -Math.PI / 2, Math.PI / 2, 16).slice(1),
        pt(x0, cy + r),
        ...arcPoints(pt(x0, cy), r, Math.PI / 2, (3 * Math.PI) / 2, 16).slice(1, -1),
    ];
}

export function generateFefco0421_150040(params: BoxParams): DielineResult {
    const raw = dims(params);
    const L = Math.max(60, raw.L);
    const W = Math.max(60, raw.W);
    const D = Math.max(15, raw.D);
    const t = clamp(raw.t, 0.1, 12);
    const f = resolveFlaps(params);

    const dust = f.cornerFlap; // 78 at the reference size
    const lidDepth = f.lidDepth; // W − t = 202
    const tuck = f.tuck; // D − t = 60.5
    const tab = f.tab; // 2.5t = 3.75
    const rim = f.foldOffset; // 2t = 3
    const innerDepth = f.innerBody; // D − 1.5t = 59.75
    const slotWidth = f.slotWidth; // 2t = 3
    // Tab centres ±round(0.2W): 24/41/61 at W=122.1/203.5/305.25 in the
    // three-size DXFs, matching the slot length. The W/4 cap only guards
    // degenerate widths so the two tabs and slots never meet.
    const tabOffset = Math.max(5, Math.min(Math.round(W * 0.2), W * 0.25));
    const slotLength = Math.min(f.slotLength, tabOffset * 2 - 2); // 41
    const tabWidth = Math.max(5, slotLength - fluteMeasured(t, [3, 2.25, 4, 7, 9, 11], 4)); // 38/38.75/37/34/32/30

    const wallDepth = D - fluteMeasured(t, [1, 1, 1.5, 3, 4, 5], t); // left/end walls, capped thin
    const x0 = wallDepth; // base left crease: 60.5
    const x1 = x0 + W; // base right crease: 264
    const lidX0 = x1 + D; // lid hinge (right wall is D deep): 326
    const lidX1 = lidX0 + lidDepth; // tuck crease: 528
    const endRun = tab + innerDepth + rim + wallDepth; // 127
    const y0 = endRun; // base top crease
    const y1 = y0 + L; // base bottom crease: 437
    const wallY0 = y0 + t + 1; // long-wall ends inset t+1: 129.5
    const wallY1 = y1 - t - 1; // 434.5
    const innerInset = fluteMeasured(t, [1, 1.2, 1.5, 2, 2.5, 3], t);
    const cx = x0 + W / 2;
    const tabCentres = [cx - tabOffset, cx + tabOffset];

    const panels: Panel[] = [
        {
            id: 'base', name: 'Base', polygon: rect(x0, y0, W, L), foldAngle: 0, side: 'outside',
            holes: [
                ...tabCentres.map((c) => slotHole(c, y0 + slotWidth / 2, slotLength, slotWidth)),
                ...tabCentres.map((c) => slotHole(c, y1 - slotWidth / 2, slotLength, slotWidth)),
            ],
        },
        {
            // North/south edges end in the r=t semicircular corner reliefs.
            id: 'left', name: 'Left wall',
            polygon: [
                pt(0, wallY0), pt(x0 - t, wallY0),
                ...arcPoints(pt(x0 - t, y0 + 1), t, Math.PI / 2, 0, 6).slice(1),
                pt(x0, y1 - 1),
                ...arcPoints(pt(x0 - t, y1 - 1), t, 0, -Math.PI / 2, 6).slice(1),
                pt(0, wallY1),
            ],
            hinge: hinge(pt(x0, y0 + 1), pt(x0, y1 - 1)),
            parentId: 'base', foldAngle: 90, foldStage: [0, 0.3], side: 'outside',
        },
        {
            id: 'right', name: 'Right wall (lid hinge)',
            polygon: [
                pt(x1, y0 + 1),
                ...arcPoints(pt(x1 + t, y0 + 1), t, Math.PI, Math.PI / 2, 6).slice(1),
                pt(lidX0 - 1, wallY0),
                ...arcPoints(pt(lidX0, wallY0), 1, Math.PI, Math.PI / 2, 4).slice(1),
                pt(lidX0, wallY1 - 1),
                ...arcPoints(pt(lidX0, wallY1), 1, -Math.PI / 2, -Math.PI, 4).slice(1, -1),
                pt(lidX0 - 1, wallY1), pt(x1 + t, wallY1),
                ...arcPoints(pt(x1 + t, y1 - 1), t, -Math.PI / 2, -Math.PI, 6).slice(1),
            ],
            hinge: hinge(pt(x1, y0 + 1), pt(x1, y1 - 1)),
            parentId: 'base', foldAngle: 90, foldStage: [0, 0.3], side: 'outside',
        },
    ];

    // Corner dust flaps on the long-wall ends, trapped inside the doubled end
    // walls. Body is `dust` long past a 2t hinge band; r=t relief at the base
    // corner. Left flaps sit t in from the wall's free edge and 2t from the
    // base crease; right flaps 2t from the base crease and 1 from the lid hinge.
    const dustPanel = (id: string, parentId: 'left' | 'right', top: boolean): Panel => {
        const s = top ? -1 : 1; // away from the base along y
        const hingeY = top ? wallY0 : wallY1;
        const bodyNearY = hingeY + s * 2 * t;
        const farY = bodyNearY + s * dust;
        const reliefY = (top ? y0 : y1) - s * 1; // arc centre line, 1 inside the base end
        let polygon: Pt[];
        let hingeSeg: { a: Pt; b: Pt };
        if (parentId === 'left') {
            const arcC = pt(wallDepth - t, reliefY);
            const dustEdge = wallDepth - fluteMeasured(t, [3, 3, 3, 4, 5, 6], 2 * t);
            polygon = [
                pt(0, hingeY), pt(t, bodyNearY), pt(t, farY), pt(dustEdge, farY),
                pt(dustEdge, reliefY),
                ...arcPoints(arcC, t, Math.PI, top ? Math.PI / 2 : (3 * Math.PI) / 2, 6).slice(1),
            ];
            hingeSeg = hinge(pt(0, hingeY), pt(wallDepth - t, hingeY));
        } else {
            const arcC = pt(x1 + t, reliefY); // centre x1+t, r=t
            const dustLeft = x1 + fluteMeasured(t, [3, 3, 3, 4, 5, 6], 2 * t);
            const dustRight = lidX0 - fluteMeasured(t, [0.5, 0.6, 1, 2, 2.5, 3], 1);
            polygon = [
                pt(dustLeft, farY), pt(dustRight, farY), pt(dustRight, hingeY),
                pt(x1 + t, hingeY),
                ...arcPoints(arcC, t, top ? Math.PI / 2 : -Math.PI / 2, 0, 6).slice(1),
                pt(dustLeft, bodyNearY),
            ];
            hingeSeg = hinge(pt(x1 + t, hingeY), pt(dustRight, hingeY));
        }
        return {
            id, name: `Corner dust flap ${parentId} ${top ? 'top' : 'bottom'}`, polygon,
            hinge: hingeSeg, parentId, foldAngle: 90, foldStage: [0.25, 0.45],
            side: 'inside', stackLayer: 1,
        };
    };
    panels.push(
        dustPanel('corner-left-top', 'left', true), dustPanel('corner-left-bottom', 'left', false),
        dustPanel('corner-right-top', 'right', true), dustPanel('corner-right-bottom', 'right', false),
    );

    // Doubled end walls: outer wall, rim band, inner wall whose lock tabs drop
    // into the base slots. Inner wall is inset t from each base side.
    for (const top of [true, false]) {
        const s = top ? -1 : 1;
        const name = top ? 'top' : 'bottom';
        const baseY = top ? y0 : y1;
        const rimOuterY = baseY + s * wallDepth;
        const rimInnerY = rimOuterY + s * rim;
        const innerFreeY = rimInnerY + s * innerDepth;
        const tabTipY = innerFreeY + s * tab;
        const shoulder = top ? t : 2; // as drawn in the DXF
        const inner: Pt[] = [pt(x0 + innerInset, rimInnerY), pt(x0 + innerInset, innerFreeY)];
        for (const c of tabCentres) {
            inner.push(
                pt(c - tabWidth / 2 - shoulder, innerFreeY), pt(c - tabWidth / 2, tabTipY),
                pt(c + tabWidth / 2, tabTipY), pt(c + tabWidth / 2 + shoulder, innerFreeY),
            );
        }
        inner.push(pt(x1 - innerInset, innerFreeY), pt(x1 - innerInset, rimInnerY));
        panels.push(
            {
                id: `end-${name}`, name: `End wall ${name}`,
                polygon: rect(x0, Math.min(baseY, rimOuterY), W, wallDepth),
                hinge: hinge(pt(x0, baseY), pt(x1, baseY)),
                parentId: 'base', foldAngle: 90, foldStage: [0.35, 0.55], side: 'outside',
            },
            {
                id: `rim-${name}`, name: `End rim ${name}`,
                polygon: [pt(x0, rimOuterY), pt(x1, rimOuterY), pt(x1 - innerInset, rimInnerY), pt(x0 + innerInset, rimInnerY)],
                hinge: hinge(pt(x0, rimOuterY), pt(x1, rimOuterY)),
                parentId: `end-${name}`, foldAngle: 90, foldStage: [0.5, 0.68], side: 'outside',
            },
            {
                id: `inner-${name}`, name: `Inner end wall ${name} (lock tabs)`, polygon: inner,
                hinge: hinge(pt(x0 + innerInset, rimInnerY), pt(x1 - innerInset, rimInnerY)),
                parentId: `rim-${name}`, foldAngle: 90, foldStage: [0.6, 0.82],
                side: 'outside', stackLayer: 2,
            },
        );
    }

    // Hinged lid off the right wall: L+t long (t/2 overhang each end), 45°
    // chamfers at the hinge ends, diagonal shoulders into the tuck crease.
    const lidY0 = y0 - t / 2; // 126.25
    const lidY1 = y1 + t / 2; // 437.75
    const tuckY0 = lidY0 + 3 * t; // 130.75
    const tuckY1 = lidY1 - 3 * t; // 433.25
    const chamfer = 3.957; // measured 45° leg at t=1.5
    const shoulderRun = 1.206; // measured diagonal run into the tuck crease
    panels.push({
        id: 'lid', name: 'Lid',
        polygon: [
            pt(lidX0, wallY0 + 1),
            ...arcPoints(pt(lidX0, wallY0), 1, Math.PI / 2, Math.PI / 4, 3).slice(1),
            pt(lidX0 + 0.707 + chamfer, lidY0),
            pt(lidX1 - shoulderRun, lidY0), pt(lidX1, tuckY0),
            pt(lidX1, tuckY1), pt(lidX1 - shoulderRun, lidY1),
            pt(lidX0 + 0.707 + chamfer, lidY1),
            pt(lidX0 + 0.707, wallY1 - 0.707),
            ...arcPoints(pt(lidX0, wallY1), 1, -Math.PI / 4, -Math.PI / 2, 3).slice(1),
        ],
        hinge: hinge(pt(lidX0, wallY0 + 1), pt(lidX0, wallY1 - 1)),
        parentId: 'right', foldAngle: 90, foldStage: [0.8, 0.96], side: 'outside',
    });

    // Front tuck flap: folds down outside the left wall. Free-corner radius
    // min(15, round(tuck/4)): 9 at tuck=35.7, capped at 15 for 60.5/91.5.
    const r = Math.max(0, Math.min(15, Math.round(tuck / 4), tuck / 2, (tuckY1 - tuckY0) / 2));
    panels.push({
        id: 'lid-tuck', name: 'Lid tuck flap',
        polygon: [
            pt(lidX1, tuckY0), pt(lidX1 + tuck - r, tuckY0),
            ...arcPoints(pt(lidX1 + tuck - r, tuckY0 + r), r, -Math.PI / 2, 0, 20).slice(1),
            pt(lidX1 + tuck, tuckY1 - r),
            ...arcPoints(pt(lidX1 + tuck - r, tuckY1 - r), r, 0, Math.PI / 2, 20).slice(1),
            pt(lidX1, tuckY1),
        ],
        hinge: hinge(pt(lidX1, tuckY0), pt(lidX1, tuckY1)),
        parentId: 'lid', foldAngle: 90, foldStage: [0.88, 1], foldFollow: 'tuck',
        side: 'inside', stackLayer: 1,
    });

    const result = buildDielineResult(panels, {
        bleed: f.bleed,
        sizes: {
            // Cavity between the inner end walls and inside the long walls.
            inner: { length: L - 2 * rim, width: W - 2 * t, depth: D - t },
            knife: { length: L, width: W, depth: D },
            outer: { length: L + 2 * t, width: W + 2 * t, depth: D + t },
            foldOffset: rim,
        },
    });
    return { ...result, dxfBleed: f.bleed > 0 };
}
