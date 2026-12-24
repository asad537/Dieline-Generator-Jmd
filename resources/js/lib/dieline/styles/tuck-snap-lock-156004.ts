import type { BoxParams, DielineResult, Panel, Pt } from '../../../types/design';
import { resolveFlaps, tuckSnapLock156004Defaults } from '../flaps';
import { pt, rect } from '../geometry';
import { buildDielineResult } from '../result';
import { clamp, dims, hinge } from './parts';

/**
 * Pacdora 156004 "Tuck end box snap lock"
 * https://www.pacdora.com/dielines-detail/tuck-end-box-snap-lock-dieline-156004
 *
 * Default 162.5 x 102 x 82 mm Manufacture, flap Details tuck 28 /
 * dust 22 / snap 15 / glue 15 (live Details; editing a field moves
 * its flap from the DXF default by the same delta).
 *
 * Reference DXFs (signed-in downloads 2026-12-24; each file holds a
 * duplicate net offset -30 x / -60 y, so the single-copy cut bounds
 * below are the main net). Sheet here is top-down, origin at the
 * main net's cut top-left:
 *   paper white-350g t=0.5: 365.6 x 495.2, bleed 3 (fixture
 *     resources/js/fixtures/dielines/tuck-snap-lock-156004-162.5x102x82-reference.dxf)
 *   corrugated bleed 5, N t=1: 364.5 x 494.5, F t=1.2: 363.9 x 494.3,
 *     E t=1.5: 364 x 493.5, B t=3: 361.5 x 490, C t=4: 359.5 x 488.5,
 *     BE t=4: 359.5 x 488.5 (identical net to C at t=4).
 * Enabled on Pacdora: corrugated N/F/E/B/C/BE + Custom; A and every
 * multiwall grade greyed (see boxStock). Kraft-120g greyed state was
 * not in the sweep evidence and keeps its previous greyed setting.
 *
 * Net structure (all DXFs): centre column 162.5 wide — tuck tab
 * (r9 top corners, fold at y=27, finger notch r9 in the lid edge),
 * lid 102 deep, front wall 82, base 102, back wall, snap flap with
 * r9 thumb notch and a snap tongue cut across the back/snap boundary
 * (tongue tip 60 below its fold). Ends: side walls hinged to the
 * front wall, dust flaps above them with a raised centre tab, snap
 * side flaps below them (54 deep, 34-wide slot on the crease that
 * the dust tab locks into), inner glue side panels hinged to the
 * back wall. Corrugated nets add a dust-flap crease and a slot
 * 1.5/3/3.5/5/9/12 deep (t=0.5..4), small relief arcs at the tuck
 * fold and snap crease gap ends, and an r5 relief arc where the
 * tongue meets the snap crease; the paper net has none of those.
 *
 * Every thickness-driven corrugated feature is piecewise-linear
 * through the measured points t=[0.5,1,1.2,1.5,3,4] (meas()), so
 * each flute is DXF-exact and an edited thickness between points
 * interpolates and regenerates 2D + 3D. Exact relations measured at
 * every point: relief = t/2, back/glue inset = t, glue width =
 * W - t, side-wall hinge ends at front/base hinge +/- t, slot width
 * 34 with centre sideW/2 + t/4, dust outer edge at x=t, dust tab
 * centre sideW/2 + t/2, snap side flap 54 deep, tongue length 60.
 * The paper path keeps its previous caliper response unchanged.
 *
 * Custom sizes (paper DXFs sess-1338815756 -1/-4/-7, fixtures
 * tuck-snap-lock-156004-{97.5x61.2x49.2,243.75x153x123}-reference.dxf):
 *   97.5x61.2x49.2 cut 219x296.2, 162.5x102x82 cut 365.6x495.2,
 *   243.75x153x123 cut 548.85x743.2; bleed 3 at every size.
 * No uniform scaling: the sheet is L+2W-0.9 wide (side panel W-0.45)
 * and tuckH+3W+2D-0.8 tall with tuckH = ceil(D/3)-2 (15/26/39).
 * Fitted size formulas (small/standard/large), each clamped:
 * tuck tab width clamp(33L/65-2.5,24,120)=47/80/120, tongue width
 * clamp(4L/13-4,16,70)=26/46/70 with corner r min(17,width/4)=
 * 6.5/11.5/17, tongue half-length clamp(30D/82,20,35)=20/30/35
 * (fold and tip equidistant from the snap hinge), snap side flap
 * clamp(ceil(54D/82),20,85)=33/54/81, lid corner r
 * clamp(4L/162.5,3,6)=3/4/6, tuck tab r clamp(floor(9L/162.5),4,13)
 * =5/9/13, thumb notch r clamp(floor(9L/162.5),6,10)=6/9/10,
 * finger notch r9 at every size. Dust tab/slot: one tab 19/33 wide
 * (slot +1) while the side panel is under 108, then tabs repeat on
 * a 54 pitch capped 30 wide each (two 30 tabs, 31 slots, at large).
 * Crease offsets (relief .25, inset .5, wall +-0.5, slot -1/+1.5,
 * dust tab 1.5 high, snap inset 1.5/step 1, glue +0.8/-0.5, back
 * D-0.3, snap flap W-0.5, glue panel W-0.5) are thickness-driven
 * constants, identical at all three sizes. Corrugated thickness
 * adjustments stay additive on top of the size formulas, so the
 * standard-size flute nets are unchanged.
 * Unverified: geometry between measured t points (interpolation),
 * BE above t=4 (clamped to the t=4 net), sizes between/beyond the
 * three measured (fitted formulas), corrugated at custom sizes,
 * inner/outer size-mode switching, flap min/max on Pacdora.
 */
export const TUCK_SNAP_LOCK_156004 = {
    id: 156004,
    size: [162.5, 102, 82] as const,
    material: 'white-350g',
    thickness: 0.5,
    paperBleed: 3,
    corrugatedBleed: 5,
    flaps: { tuck: 28, dust: 22, snap: 15, glue: 15 },
    cutBounds: { width: 365.6, height: 495.2 },
    bleedBounds: { width: 371.6, height: 501.2 },
    corrugatedCutBounds: {
        'corrugated-n': { width: 364.5, height: 494.5 },
        'corrugated-f': { width: 363.9, height: 494.3 },
        'corrugated-e': { width: 364, height: 493.5 },
        'corrugated-b': { width: 361.5, height: 490 },
        'corrugated-c': { width: 359.5, height: 488.5 },
        'corrugated-be': { width: 359.5, height: 488.5 },
    },
} as const;

export function isTuckSnapLockCorrugated(params: BoxParams): boolean {
    if (params.measuredEditorStock) return params.measuredEditorStock.startsWith('corrugated-');
    return dims(params).t > 0.8;
}

export function tuckSnapLockBleed(params: BoxParams): number {
    return resolveFlaps(params).bleed;
}

const MEAS_T = [0.5, 1, 1.2, 1.5, 3, 4];
/** Piecewise-linear through DXF-measured values at MEAS_T; clamped outside. */
function meas(t: number, v: number[]): number {
    if (t <= MEAS_T[0]) return v[0];
    for (let i = 1; i < MEAS_T.length; i++) {
        if (t <= MEAS_T[i]) return v[i - 1] + ((v[i] - v[i - 1]) * (t - MEAS_T[i - 1])) / (MEAS_T[i] - MEAS_T[i - 1]);
    }
    return v[v.length - 1];
}

/** Arc in sheet coordinates (y down): angles in degrees, 90 = downwards. */
function arc(cx: number, cy: number, r: number, from: number, to: number, steps = 16): Pt[] {
    return Array.from({ length: steps + 1 }, (_, i) => {
        const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
        return pt(cx + r * Math.cos(a), cy + r * Math.sin(a));
    });
}

/** Polyline segments along an arc, for relief cuts drawn as slits. */
function arcSlits(cx: number, cy: number, r: number, from: number, to: number) {
    const pts = arc(cx, cy, r, from, to, 8);
    return pts.slice(1).map((b, i) => hinge(pts[i], b));
}

export function tuckSnapLock156004Panels(params: BoxParams): Panel[] {
    const { L, W, D, t } = dims(params);
    const f = resolveFlaps(params);
    const corr = isTuckSnapLockCorrugated(params);
    // Paper caliper response anchored at the DXF board (t=0.5 white
    // 350g), unchanged from the paper-only build.
    const dt = clamp(t - 0.5, -0.3, 2.5);
    const m = (v: number[]) => meas(t, v);
    // Size formulas fitted to the small/standard/large DXFs (header).
    const def = tuckSnapLock156004Defaults(L, W, D);
    const tabWidth = Math.min(clamp((33 * L) / 65 - 2.5, 24, 120), Math.max(12, L - 12));
    const tongueWidth = Math.min(clamp((4 * L) / 13 - 4, 16, 70), Math.max(10, L - 16));
    const tongueHalfLen = clamp((30 * D) / 82, 20, 35); // snap hinge to tongue fold / tip

    // Flap fields move their flap from the size default by the delta.
    const tuckDelta = f.tuck - def.tuck;
    const tuckH = Math.max(6, def.tuck - 2 + (corr ? m([26, 26, 26, 26, 25, 25]) - 26 : 0) + tuckDelta); // lid top edge
    const snapSideDepth = Math.max(10, clamp(Math.ceil((54 * D) / 82), 20, 85) + (f.dust - def.dust)); // snap side flap
    const tongueLen = Math.max(15, 2 * tongueHalfLen + (f.lock - def.lock)); // snap tongue, fold to tip
    const glueW = Math.max(10, (corr ? W - t : W - 0.5) + (f.glue - def.glue)); // inner glue panel

    const relief = corr ? t / 2 : 0.25 + dt * 0.25; // side-wall hinge offset from centre column
    const inset = corr ? t : 0.5 + dt * 0.5; // back-wall / glue hinge inset
    // Corrugated allowances are additive offsets from W/D (measured at
    // the standard size), not proportions of it.
    const sideW = corr ? W - (102 - m([101.55, 101, 100.7, 100.75, 99.5, 98.5]))
        : W - 0.45 - dt * 0.5; // sheet half-width minus centre half (101.55 at standard)
    const x0 = sideW; // centre column left
    const x1 = x0 + L; // centre column right
    const cx = x0 + L / 2;
    const yLid = tuckH; // lid top edge
    const yFront = yLid + W; // front wall top / lid hinge
    const yBase = yFront + D; // base top / front hinge
    const yBack = yBase + W; // back wall top / base hinge
    const backH = corr ? D - (82 - m([81.7, 81.5, 81.5, 81, 80, 79.5])) : D - 0.3 - dt * 0.5;
    const ySnap = yBack + backH; // snap flap hinge
    const snapH = corr ? W - (102 - m([101.5, 101, 100.8, 100.5, 99, 98])) : W - 0.5 - dt;
    const yEnd = ySnap + snapH; // sheet bottom

    const panels: Panel[] = [];
    const add = (p: Panel) => panels.push(p);

    // Base (root): the 162.5 x 102 floor the loop folds around.
    add({
        id: 'base', name: 'Base', polygon: rect(x0, yBase, L, W),
        foldAngle: 0, side: 'outside',
    });
    // Front wall 162.5 x 82, hinged to the base, relief diagonals to
    // the side-wall hinge ends.
    const wallTop = corr ? yFront + t : yFront + 0.5;
    const wallBot = corr ? yBase - t : yBase - 0.5;
    add({
        id: 'front', name: 'Front',
        polygon: [
            pt(x0 + relief, wallTop), pt(x0, yFront), pt(x1, yFront), pt(x1 - relief, wallTop),
            pt(x1 - relief, wallBot), pt(x1, yBase), pt(x0, yBase), pt(x0 + relief, wallBot),
        ],
        hinge: hinge(pt(x0, yBase), pt(x1, yBase)), parentId: 'base',
        foldAngle: 90, foldStage: [0.05, 0.3], side: 'outside',
        ...(params.options?.window ? { holes: [rect(x0 + L * 0.25, yFront + D * 0.3, L * 0.5, D * 0.35)] } : {}),
    });
    // Lid: rounded top corners (r3/4/6 by size), r9 finger notch in
    // the top edge at every size. On corrugated the notch sits on
    // the tuck fold line (lid edge +1) and the lid edge steps up to
    // the tuck step line either side of it, joined by the small
    // relief arc; on paper the notch is in the lid edge itself.
    const fingerR = Math.min(9, Math.max(3, tabWidth / 2 - 2));
    const thumbR = clamp(Math.floor((9 * L) / 162.5), 6, 10); // snap flap thumb notch, 6/9/10
    const cornerR = clamp((4 * L) / 162.5, 3, 6) + (corr ? m([4, 5, 5, 5, 6, 6]) - 4 : 0);
    const tabHalf = tabWidth / 2 + (corr ? m([40, 39, 39, 38, 35.5, 34]) - 40 : -dt);
    const tongueHalf = tongueWidth / 2 + (corr ? m([23, 22.5, 22.5, 22, 20, 19]) - 23 : -dt * 0.5);
    const gapHalf = tongueWidth / 2 + 0.5 + (corr ? m([23.5, 22.75, 22.5, 21.5, 19.5, 18]) - 23.5 : 0);
    const lidInner = corr ? gapHalf : tongueHalf;
    // Fold-zone lines hang off the paper lid edge (tuck-2) even on
    // corrugated, whose lid edge itself drops 1 at B/C (DXF fold 27).
    const tuckBaseY = f.tuck - 2;
    const notchCy = corr ? tuckBaseY + 1 : yLid;
    const stepY = corr ? tuckBaseY + (m([27, 25.5, 25, 24, 23, 22]) - 26) : yLid + 1;
    const tabBotY = corr ? tuckBaseY + (m([28, 28, 28, 28, 29, 29]) - 26) : yLid + 2;
    add({
        id: 'top-lid', name: 'Lid',
        polygon: [
            pt(x0, yLid + cornerR),
            ...arc(x0 + cornerR, yLid + cornerR, cornerR, 180, 270, 8).slice(1),
            pt(cx - tabHalf, yLid), pt(cx - tabHalf, stepY),
            pt(cx - lidInner, stepY),
            ...(corr
                ? arc(cx - lidInner, (stepY + notchCy) / 2, (notchCy - stepY) / 2, 270, 90, 8).slice(1)
                : [pt(cx - lidInner, notchCy)]),
            pt(cx - fingerR, notchCy),
            ...arc(cx, notchCy, fingerR, 180, 0).slice(1),
            pt(cx + lidInner, notchCy),
            ...(corr
                ? arc(cx + lidInner, (stepY + notchCy) / 2, (notchCy - stepY) / 2, 90, -90, 8).slice(1)
                : [pt(cx + lidInner, stepY)]),
            pt(cx + tabHalf, stepY), pt(cx + tabHalf, yLid),
            pt(x1 - cornerR, yLid),
            ...arc(x1 - cornerR, yLid + cornerR, cornerR, 270, 360, 8).slice(1),
            pt(x1, yFront), pt(x0, yFront),
        ],
        // Board is continuous across the tuck fold-zone steps; on
        // corrugated the step line only cuts between the gap ends.
        bends: corr ? [
            hinge(pt(cx - tabHalf, stepY), pt(cx - gapHalf, stepY)),
            hinge(pt(cx + gapHalf, stepY), pt(cx + tabHalf, stepY)),
        ] : [
            hinge(pt(cx - lidInner, yLid), pt(cx - lidInner, yLid + 1)),
            hinge(pt(cx + lidInner, yLid), pt(cx + lidInner, yLid + 1)),
        ],
        hinge: hinge(pt(x0, yFront), pt(x1, yFront)), parentId: 'front',
        foldAngle: 90, foldStage: [0.62, 0.76], side: 'outside',
    });
    // Tuck tab, top corners r5/9/13 by size; fold split by the
    // finger notch (DXF fold segments tab edge to gap end).
    const tabR = Math.min(def.tuckRadius, tabHalf - 1);
    const tuckFoldY = corr ? tuckBaseY + 1 : yLid + 1;
    add({
        id: 'top-tuck', name: 'Tuck Flap',
        polygon: corr ? [
            pt(cx - tabHalf, tabBotY),
            pt(cx - tabHalf, tabR),
            ...arc(cx - tabHalf + tabR, tabR, tabR, 180, 270).slice(1),
            pt(cx + tabHalf - tabR, 0),
            ...arc(cx + tabHalf - tabR, tabR, tabR, 270, 360).slice(1),
            pt(cx + tabHalf, tabBotY),
            pt(cx + gapHalf, tabBotY), pt(cx + gapHalf, notchCy),
            ...arc(cx + gapHalf, (stepY + notchCy) / 2, (notchCy - stepY) / 2, 90, -90, 8).slice(1),
            pt(cx - gapHalf, stepY),
            ...arc(cx - gapHalf, (stepY + notchCy) / 2, (notchCy - stepY) / 2, 270, 90, 8).slice(1),
            pt(cx - gapHalf, tabBotY),
        ] : [
            pt(cx - tabHalf, yLid + 2),
            pt(cx - tabHalf, tabR),
            ...arc(cx - tabHalf + tabR, tabR, tabR, 180, 270).slice(1),
            pt(cx + tabHalf - tabR, 0),
            ...arc(cx + tabHalf - tabR, tabR, tabR, 270, 360).slice(1),
            pt(cx + tabHalf, yLid + 2),
            pt(cx + tabHalf, yLid + 1), pt(cx + tabHalf, yLid + 2), pt(cx + tongueHalf + 1, yLid + 2), pt(cx + tongueHalf, yLid),
            pt(cx - tongueHalf, yLid), pt(cx - tongueHalf - 1, yLid + 2), pt(cx - tabHalf, yLid + 2), pt(cx - tabHalf, yLid + 1),
        ],
        hinge: corr
            ? hinge(pt(cx - tabHalf, tuckFoldY), pt(cx - gapHalf, tuckFoldY))
            : hinge(pt(cx - tabHalf, tuckFoldY), pt(cx + tabHalf, tuckFoldY)),
        ...(corr
            ? { creases: [hinge(pt(cx + gapHalf, tuckFoldY), pt(cx + tabHalf, tuckFoldY))] }
            : { hingeGaps: [{ a: pt(cx - gapHalf, tuckFoldY), b: pt(cx + gapHalf, tuckFoldY) }] }),
        bends: corr ? [
            hinge(pt(cx - tabHalf, tabBotY), pt(cx - gapHalf, tabBotY)),
            hinge(pt(cx + gapHalf, tabBotY), pt(cx + tabHalf, tabBotY)),
            hinge(pt(cx - gapHalf, notchCy), pt(cx - gapHalf, tabBotY)),
            hinge(pt(cx + gapHalf, notchCy), pt(cx + gapHalf, tabBotY)),
        ] : [
            hinge(pt(cx - tabHalf, yLid + 2), pt(cx - tongueHalf - 1, yLid + 2)),
            hinge(pt(cx + tongueHalf + 1, yLid + 2), pt(cx + tabHalf, yLid + 2)),
        ],
        parentId: 'top-lid', foldAngle: 90, foldStage: [0.76, 0.88], side: 'outside',
        // Slides down inside the back wall as the lid seats, instead of swinging through it.
        foldFollow: 'tuck', tuckInsertionClearance: 1, tuckInsertionRelease: 0.01,
    });
    // Back wall, inset a side, hinged to the base. On corrugated its
    // corners chamfer to the glue panel top/bottom edges (DXF
    // diagonals); paper keeps the plain rectangle.
    const glueTopY = yBack + (corr ? m([0.8, 1.5, 1.7, 2.5, 5, 6.5]) : 0.8);
    const glueBotY = corr ? ySnap - t : yBack + 0.8 + (D - 1.6 - dt);
    add({
        id: 'back', name: 'Back',
        polygon: corr ? [
            pt(x0, yBack), pt(x1, yBack), pt(x1 - inset, glueTopY), pt(x1 - inset, ySnap),
            pt(x0 + inset, ySnap), pt(x0 + inset, glueTopY),
        ] : rect(x0 + inset, yBack, L - 2 * inset, backH),
        hinge: hinge(pt(x0, yBack), pt(x1, yBack)), parentId: 'base',
        foldAngle: 90, foldStage: [0.05, 0.3], side: 'outside',
    });
    // Snap flap: wraps over the lid; thumb notch (r6/9/10) in the
    // free edge, tongue cutout in the hinge edge, crease split
    // either side of it. The crease gap ends 0.5 outside the tuck
    // tab edge at every size (corrugated adds its measured extra).
    const snapInset = corr ? m([1.5, 3, 3.5, 5, 10, 13.25]) : 1.5 + dt;
    const gapEnd = cx - tabHalf - 0.5 + (corr ? m([0, 0.25, 0.5, 1, 1, 1.5]) : 0);
    const snapStepY = ySnap + (corr ? m([1, 1.5, 2, 3, 4, 5]) : 1);
    const tongueFoldY = ySnap - tongueHalfLen;
    const tongueCutTopY = tongueFoldY + (corr ? m([-1, -1, -1, -1, -2, -2]) : -1);
    const tongueTipY = tongueFoldY + tongueLen;
    const tongueR = Math.min(17, tongueWidth / 4) + (corr ? m([11.5, 11.5, 11.5, 11, 10, 9.5]) - 11.5 : 0);
    const reliefR = clamp((5 * L) / 162.5, 3, 5); // corrugated tongue relief arc
    add({
        id: 'snap-flap', name: 'Snap Flap',
        polygon: [
            pt(x0 + snapInset, ySnap),
            pt(gapEnd, ySnap),
            ...(corr
                ? arc(gapEnd, (ySnap + snapStepY) / 2, (snapStepY - ySnap) / 2, 270, 90, 8).slice(1)
                : [pt(gapEnd + 0.5, snapStepY)]),
            pt(cx - tongueHalf, snapStepY),
            pt(cx - tongueHalf, tongueTipY - tongueR),
            ...arc(cx - tongueHalf + tongueR, tongueTipY - tongueR, tongueR, 180, 90).slice(1),
            pt(cx + tongueHalf - tongueR, tongueTipY),
            ...arc(cx + tongueHalf - tongueR, tongueTipY - tongueR, tongueR, 90, 0).slice(1),
            pt(cx + tongueHalf, snapStepY),
            ...(corr
                ? [pt(2 * cx - gapEnd, snapStepY),
                    ...arc(2 * cx - gapEnd, (ySnap + snapStepY) / 2, (snapStepY - ySnap) / 2, 90, -90, 8).slice(1)]
                : [pt(2 * cx - gapEnd - 0.5, snapStepY), pt(2 * cx - gapEnd, ySnap)]),
            pt(x1 - snapInset, ySnap),
            pt(x1 - snapInset, yEnd),
            pt(cx + thumbR, yEnd),
            ...arc(cx, yEnd, thumbR, 0, -180).slice(1),
            pt(x0 + snapInset, yEnd),
        ],
        hinge: corr
            ? hinge(pt(x0 + snapInset, ySnap), pt(gapEnd, ySnap))
            : hinge(pt(x0 + snapInset, ySnap), pt(x1 - snapInset, ySnap)),
        ...(corr ? {
            creases: [
                hinge(pt(cx - tongueHalf, ySnap), pt(cx + tongueHalf, ySnap)),
                hinge(pt(2 * cx - gapEnd, ySnap), pt(x1 - snapInset, ySnap)),
            ],
        } : {
            hingeGaps: [
                { a: pt(gapEnd, ySnap), b: pt(cx - tongueHalf, ySnap) },
                { a: pt(cx + tongueHalf, ySnap), b: pt(2 * cx - gapEnd, ySnap) },
            ],
        }),
        ...(corr ? {
            bends: [
                hinge(pt(cx - tongueHalf - reliefR, ySnap), pt(cx - tongueHalf, ySnap)),
                hinge(pt(cx + tongueHalf, ySnap), pt(cx + tongueHalf + reliefR, ySnap)),
            ],
        } : {}),
        // Relief cuts at the crease gap ends: paper diagonal, on
        // corrugated the small semicircle plus the r5 arc where the
        // tongue side meets the crease.
        slits: corr ? [
            ...arcSlits(cx - tongueHalf, ySnap, reliefR, 180, 270),
            ...arcSlits(cx + tongueHalf, ySnap, reliefR, 270, 360),
        ] : [
            hinge(pt(gapEnd - 0.5, ySnap - 1), pt(gapEnd + 0.5, snapStepY)),
            hinge(pt(2 * cx - gapEnd + 0.5, ySnap - 1), pt(2 * cx - gapEnd - 0.5, snapStepY)),
        ],
        parentId: 'back', foldAngle: 90, foldStage: [0.5, 1], side: 'outside',
        // Held folded back out of the lid's path, then wraps over the seated lid last.
        foldCurve: [{ at: 0.24, angle: -70 }, { at: 0.76, angle: -70 }, { at: 1, angle: 90 }],
        // Wraps OVER the seated lid: negative layer lifts it outward, above the lid plane.
        stackLayer: -2,
    });
    // Snap tongue, cut across the back/snap boundary, hinged in the back.
    add({
        id: 'snap-tongue', name: 'Snap Tongue',
        polygon: [
            pt(cx - tongueHalf, tongueFoldY),
            pt(cx + tongueHalf, tongueFoldY),
            pt(cx + tongueHalf, tongueTipY - tongueR),
            ...arc(cx + tongueHalf - tongueR, tongueTipY - tongueR, tongueR, 0, 90).slice(1),
            pt(cx - tongueHalf + tongueR, tongueTipY),
            ...arc(cx - tongueHalf + tongueR, tongueTipY - tongueR, tongueR, 90, 180).slice(1),
        ],
        hinge: hinge(pt(cx - tongueHalf, tongueFoldY), pt(cx + tongueHalf, tongueFoldY)),
        slits: [
            hinge(pt(cx - tongueHalf, tongueCutTopY), pt(cx - tongueHalf, tongueFoldY)),
            hinge(pt(cx + tongueHalf, tongueCutTopY), pt(cx + tongueHalf, tongueFoldY)),
        ],
        parentId: 'back', foldAngle: 90, foldStage: [0.4, 0.52], side: 'outside',
        stackLayer: 1,
    });

    // Ends: build the left end from the DXF coordinates, mirror it
    // about the centre for the right end.
    // Dust tabs and their slots repeat on a 54 pitch once the side
    // panel reaches 108 (two tabs at 243.75x153x123); a lone tab is
    // clamp(floor(33W/102),12,33) wide, each repeated tab at most
    // 30, and every slot is 1 wider than its tab.
    const tabCount = clamp(Math.floor(sideW / 54), 1, 4);
    const dustTabWidth = Math.min(clamp(Math.floor((33 * W) / 102), 12, 33), tabCount > 1 ? 30 : 33);
    const slotHalf = (dustTabWidth + 1) / 2 + (corr ? 0 : dt);
    const slotCx = corr ? sideW / 2 + t / 4 : sideW / 2 + 0.125;
    const slotCentres = Array.from({ length: tabCount }, (_, i) => slotCx + (i - (tabCount - 1) / 2) * 54);
    const creaseOff = corr ? m([1.5, 3, 3.5, 5, 9, 12]) : 1.5; // dust crease / slot depth
    const slotTopY = corr ? wallBot : wallBot - 1;
    const slotBotY = wallBot + creaseOff;
    const dustShoulderY = corr ? wallTop - D - (m([82, 82, 81.9, 82.5, 82, 82]) - 82)
        : wallTop - (D - dt);
    const dustTabHalf = dustTabWidth / 2 + (corr ? m([16.5, 16, 15.75, 15.5, 14, 13]) - 16.5 : 0);
    const dustTabH = corr ? m([1.5, 2.5, 2.5, 3, 4.5, 5.5]) : 1.5;
    const dustTabCx = corr ? sideW / 2 + t / 2 : slotCx + 0.125;
    const dustTabCentres = slotCentres.map((c) => c + (dustTabCx - slotCx));
    const dustOuterX = corr ? t : 0.5;
    const dustDiag = corr ? t : 0.5;
    const left: Panel[] = [
        {
            // Side wall hinged to the front wall; on paper the slot
            // notches its bottom edge, on corrugated the slot sits
            // wholly in the snap side flap below the crease.
            id: 'side-1', name: 'Side 1',
            polygon: corr ? [
                pt(0, wallTop), pt(x0 + relief, wallTop), pt(x0 + relief, wallBot), pt(0, wallBot),
            ] : [
                pt(0, wallTop), pt(x0 + relief, wallTop), pt(x0 + relief, wallBot),
                ...[...slotCentres].reverse().flatMap((c) => [
                    pt(c + slotHalf, wallBot), pt(c + slotHalf, slotTopY),
                    pt(c - slotHalf, slotTopY), pt(c - slotHalf, wallBot),
                ]),
                pt(0, wallBot),
            ],
            hinge: hinge(pt(x0 + relief, wallTop), pt(x0 + relief, wallBot)), parentId: 'front',
            bends: corr ? [] : slotCentres.map((c) => hinge(pt(c - slotHalf, slotTopY), pt(c + slotHalf, slotTopY))),
            foldAngle: 90, foldStage: [0.12, 0.34], side: 'outside',
        },
        {
            // Dust flap above the side wall: stepped top with raised
            // tab(s); corrugated board carries an extra crease
            // creaseOff above the hinge (DXF fold line).
            id: 'dust-1', name: 'Dust Flap 1',
            polygon: [
                pt(0, wallTop), pt(dustOuterX, wallTop - creaseOff), pt(dustOuterX, dustShoulderY),
                ...dustTabCentres.flatMap((c) => [
                    pt(c - dustTabHalf - dustDiag, dustShoulderY),
                    pt(c - dustTabHalf, dustShoulderY - dustTabH),
                    pt(c + dustTabHalf, dustShoulderY - dustTabH),
                    pt(c + dustTabHalf + dustDiag, dustShoulderY),
                ]),
                pt(x0, dustShoulderY),
                ...(corr ? [pt(x0, yFront), pt(x0 + relief, wallTop)] : [pt(x0, wallTop)]),
            ],
            hinge: hinge(pt(0, wallTop), pt(x0 + relief, wallTop)), parentId: 'side-1',
            ...(corr ? { creases: [hinge(pt(dustOuterX, wallTop - creaseOff), pt(x0, wallTop - creaseOff))] } : {}),
            foldAngle: 90, foldStage: [0.52, 0.62], side: 'outside',
        },
        {
            // Snap side flap below the side wall; the slot(s) on its
            // crease receive the dust tab(s).
            id: 'snap-side-1', name: 'Snap Side Flap 1',
            polygon: [
                pt(0, wallBot),
                ...slotCentres.flatMap((c) => [
                    pt(c - slotHalf, wallBot), pt(c - slotHalf, slotBotY),
                    pt(c + slotHalf, slotBotY), pt(c + slotHalf, wallBot),
                ]),
                pt(x0 + relief, wallBot), pt(x0, yBase),
                pt(x0, wallBot + snapSideDepth),
                pt(relief, wallBot + snapSideDepth), pt(relief, yBase),
            ],
            hinge: corr
                ? hinge(pt(0, wallBot), pt(slotCentres[0] - slotHalf, wallBot))
                : hinge(pt(0, wallBot), pt(x0 + relief, wallBot)),
            ...(corr
                ? {
                    creases: [
                        ...slotCentres.slice(0, -1).map((c, i) =>
                            hinge(pt(c + slotHalf, wallBot), pt(slotCentres[i + 1] - slotHalf, wallBot))),
                        hinge(pt(slotCentres[slotCentres.length - 1] + slotHalf, wallBot), pt(x0 + relief, wallBot)),
                    ],
                }
                : { hingeGaps: slotCentres.map((c) => ({ a: pt(c - slotHalf, wallBot), b: pt(c + slotHalf, wallBot) })) }),
            parentId: 'side-1', foldAngle: 90, foldStage: [0.36, 0.52], side: 'outside',
        },
        {
            // Inner glue side panel hinged to the back wall.
            id: 'glue-1', name: 'Glue Side Panel 1',
            polygon: corr ? [
                pt(x0 + inset - glueW, glueTopY), pt(x0 + inset, glueTopY), pt(x0 + inset, ySnap),
                pt(x0, glueBotY), pt(x0 + inset - glueW, glueBotY),
            ] : rect(x0 + inset - glueW, glueTopY, glueW, glueBotY - glueTopY),
            hinge: hinge(pt(x0 + inset, glueTopY), pt(x0 + inset, ySnap)), parentId: 'back',
            foldAngle: 90, foldStage: [0.34, 0.5], side: 'inside',
        },
    ];
    const mirrorPt = (q: Pt): Pt => pt(2 * cx - q.x, q.y);
    for (const panel of left) {
        panels.push(panel);
        panels.push({
            ...panel,
            id: panel.id.replace('-1', '-2'),
            name: panel.name.replace(' 1', ' 2'),
            polygon: panel.polygon.map(mirrorPt).reverse(),
            hinge: panel.hinge ? hinge(mirrorPt(panel.hinge.a), mirrorPt(panel.hinge.b)) : undefined,
            hingeGaps: panel.hingeGaps?.map((g) => hinge(mirrorPt(g.a), mirrorPt(g.b))),
            bends: panel.bends?.map((g) => hinge(mirrorPt(g.a), mirrorPt(g.b))),
            creases: panel.creases?.map((g) => hinge(mirrorPt(g.a), mirrorPt(g.b))),
            slits: panel.slits?.map((g) => hinge(mirrorPt(g.a), mirrorPt(g.b))),
            parentId: panel.parentId?.replace('-1', '-2'),
        });
    }
    return panels;
}

export function generateTuckSnapLock(params: BoxParams): DielineResult {
    const { L, W, D, t } = dims(params);
    const f = resolveFlaps(params);
    const result = buildDielineResult(tuckSnapLock156004Panels(params), {
        bleed: clamp(f.bleed, 0, 15),
        tidyBleed: true,
        sizes: {
            inner: { length: Math.max(1, L - t), width: Math.max(1, W - t), depth: Math.max(1, D - t) },
            knife: { length: L, width: W, depth: D },
            outer: { length: L + t, width: W + t, depth: D + t },
            foldOffset: t,
        },
    });
    return { ...result, dxfBleed: result.bleedPath.length > 0 };
}
