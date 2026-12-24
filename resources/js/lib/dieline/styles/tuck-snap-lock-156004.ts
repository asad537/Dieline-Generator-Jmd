import type { BoxParams, DielineResult, Panel, Pt } from '../../../types/design';
import { resolveFlaps } from '../flaps';
import { pt, rect } from '../geometry';
import { buildDielineResult } from '../result';
import { clamp, dims, hinge } from './parts';

/**
 * Pacdora 156004 "Tuck end box snap lock"
 * https://www.pacdora.com/dielines-detail/tuck-end-box-snap-lock-dieline-156004
 *
 * Reference DXF (signed-in download 2026-12-24, saved as fixture
 * resources/js/fixtures/dielines/tuck-snap-lock-156004-162.5x102x82-reference.dxf):
 * 162.5 x 102 x 82 mm, layers cuts/folds/bleeds, DXF x 30..395.6,
 * y 63..558.2 (y up). Cut bounds 365.6 x 495.2 mm, bleed bounds
 * 371.6 x 501.2 mm (3 mm paper bleed). Sheet here is top-down:
 * x = DXF x - 30, y = 558.2 - DXF y.
 *
 * Net read point-by-point from the DXF (sheet mm at defaults):
 * centre column x 101.55..264.05 (162.5 wide): tuck tab 80 wide,
 * top corners r9, fold 27 below its tip, finger notch r9 in the lid
 * edge below it; lid 102 deep with r4 top corners; front wall 82;
 * base 102; back wall 81.7 (inset 0.5 a side); snap flap 159.5 x
 * 101.5 with r9 thumb notch in its free edge and a 46-wide snap
 * tongue cut across the back/snap boundary (fold 50.7 into the back,
 * U tip r11.5 corners 30 into the snap flap, snap crease split
 * 40.75..121.75). Ends: side walls 101.8 x 81 hinged to the front
 * wall, dust flaps above them 101.05 wide x 82 with a 33-wide,
 * 1.5-raised centre tab (33.525 shoulders), snap side flaps below
 * them 53.5 deep with a 34 x 2.5 slot on the crease that the dust
 * tab locks into, and inner (glue) side panels 101.5 x 80.4 hinged
 * to the back wall. Relief diagonals 0.25/0.5 at the wall corners.
 *
 * Flap Details (task evidence): tuck 28 (tip to notch foot), dust
 * 22, snap 15, glue 15. Editing a field moves its flap from the
 * DXF default by the same delta (tuck tab depth, snap side-flap
 * depth, snap tongue length, inner glue panel width), so the
 * default sheet stays DXF-exact. Bleed paper 3 / corrugated 5.
 *
 * Only this one DXF was supplied: the material sweep, greyed list,
 * other calipers and thickness response follow the measured
 * snap-lock family already in this repo and are UNVERIFIED for
 * 156004. Thickness still moves trims/insets/slot/tongue/bleed so
 * every stock regenerates 2D + 3D.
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
} as const;

export function isTuckSnapLockCorrugated(params: BoxParams): boolean {
    if (params.measuredEditorStock) return params.measuredEditorStock.startsWith('corrugated-');
    return dims(params).t > 0.8;
}

export function tuckSnapLockBleed(params: BoxParams): number {
    return resolveFlaps(params).bleed;
}

/** Arc in sheet coordinates (y down): angles in degrees, 90 = downwards. */
function arc(cx: number, cy: number, r: number, from: number, to: number, steps = 16): Pt[] {
    return Array.from({ length: steps + 1 }, (_, i) => {
        const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
        return pt(cx + r * Math.cos(a), cy + r * Math.sin(a));
    });
}

export function tuckSnapLock156004Panels(params: BoxParams): Panel[] {
    const { L, W, D, t } = dims(params);
    const f = resolveFlaps(params);
    const sx = L / 162.5;
    const sw = W / 102;
    const sd = D / 82;
    // Caliper response anchored at the DXF board (t=0.5 assumed white
    // 350g): thicker board trims the wrapping flaps and widens reliefs.
    const dt = clamp(t - 0.5, -0.3, 2.5);
    const relief = 0.25 + dt * 0.25; // 0.25 corner diagonal at defaults
    const inset = 0.5 + dt * 0.5; // back-wall side inset

    // Flap fields move their flap from the DXF default by the delta.
    const tuckH = Math.max(6, f.tuck - 2); // tab tip to lid edge (26)
    const dustDepth = Math.max(10, 53.5 * sd + (f.dust - 22)); // snap side flap
    const tongueLen = Math.max(15, 61 * sd + (f.lock - 15)); // snap tongue
    const glueW = Math.max(10, W - 0.5 + (f.glue - 15)); // inner glue panel

    const sideW = W - 0.45 - dt * 0.5; // 101.55: sheet half-width minus centre
    const x0 = sideW; // centre column left (101.55)
    const x1 = x0 + L; // centre column right (264.05)
    const cx = x0 + L / 2;
    const yLid = tuckH; // lid top edge (26)
    const yFront = yLid + W; // front wall top / lid hinge (128)
    const yBase = yFront + D; // base top / front hinge (210)
    const yBack = yBase + W; // back wall top / base hinge (312)
    const backH = D - 0.3 - dt * 0.5; // 81.7
    const ySnap = yBack + backH; // snap flap hinge (393.7)
    const snapH = W - 0.5 - dt; // 101.5
    const yEnd = ySnap + snapH; // sheet bottom (495.2)

    const panels: Panel[] = [];
    const add = (p: Panel) => panels.push(p);

    // Base (root): the 162.5 x 102 floor the loop folds around.
    add({
        id: 'base', name: 'Base', polygon: rect(x0, yBase, L, W),
        foldAngle: 0, side: 'outside',
    });
    // Front wall 162.5 x 82, hinged to the base.
    add({
        id: 'front', name: 'Front',
        polygon: [
            pt(x0 + relief, yFront + 0.5), pt(x0, yFront), pt(x1, yFront), pt(x1 - relief, yFront + 0.5),
            pt(x1 - relief, yBase - 0.5), pt(x1, yBase), pt(x0, yBase), pt(x0 + relief, yBase - 0.5),
        ],
        hinge: hinge(pt(x0, yBase), pt(x1, yBase)), parentId: 'base',
        foldAngle: 90, foldStage: [0.05, 0.3], side: 'outside',
        ...(params.options?.window ? { holes: [rect(x0 + L * 0.25, yFront + D * 0.3, L * 0.5, D * 0.35)] } : {}),
    });
    // Lid 162.5 x 102: r4 top corners, r9 finger notch in the top edge.
    const notchR = 9 * sx;
    const cornerR = 4 * sx;
    add({
        id: 'top-lid', name: 'Lid',
        polygon: [
            pt(x0, yLid + cornerR),
            ...arc(x0 + cornerR, yLid + cornerR, cornerR, 180, 270, 8).slice(1),
            pt(cx - 40 * sx, yLid), pt(cx - 40 * sx, yLid + 1),
            pt(cx - 23 * sx, yLid + 1), pt(cx - 23 * sx, yLid),
            pt(cx - notchR, yLid),
            ...arc(cx, yLid, notchR, 180, 0).slice(1),
            pt(cx + 23 * sx, yLid), pt(cx + 23 * sx, yLid + 1),
            pt(cx + 40 * sx, yLid + 1), pt(cx + 40 * sx, yLid),
            pt(x1 - cornerR, yLid),
            ...arc(x1 - cornerR, yLid + cornerR, cornerR, 270, 360, 8).slice(1),
            pt(x1, yFront), pt(x0, yFront),
        ],
        // Board is continuous across the tuck fold-zone steps.
        bends: [
            hinge(pt(cx - 23 * sx, yLid), pt(cx - 23 * sx, yLid + 1)),
            hinge(pt(cx + 23 * sx, yLid), pt(cx + 23 * sx, yLid + 1)),
        ],
        hinge: hinge(pt(x0, yFront), pt(x1, yFront)), parentId: 'front',
        foldAngle: 90, foldStage: [0.45, 0.7], side: 'outside',
    });
    // Tuck tab 80 wide, r9 top corners; fold 1 below the lid edge,
    // crease split by the finger notch (DXF fold segments).
    const tabHalf = 40 * sx - dt;
    const tabR = 9 * sx;
    add({
        id: 'top-tuck', name: 'Tuck Flap',
        polygon: [
            pt(cx - tabHalf, yLid + 2),
            pt(cx - tabHalf, tabR),
            ...arc(cx - tabHalf + tabR, tabR, tabR, 180, 270).slice(1),
            pt(cx + tabHalf - tabR, 0),
            ...arc(cx + tabHalf - tabR, tabR, tabR, 270, 360).slice(1),
            pt(cx + tabHalf, yLid + 2),
            pt(cx + tabHalf, yLid + 1), pt(cx + tabHalf, yLid + 2), pt(cx + 24 * sx, yLid + 2), pt(cx + 23 * sx, yLid),
            pt(cx - 23 * sx, yLid), pt(cx - 24 * sx, yLid + 2), pt(cx - tabHalf, yLid + 2), pt(cx - tabHalf, yLid + 1),
        ],
        hinge: hinge(pt(cx - tabHalf, yLid + 1), pt(cx + tabHalf, yLid + 1)),
        hingeGaps: [{ a: pt(cx - notchR - 14.5 * sx, yLid + 1), b: pt(cx + notchR + 14.5 * sx, yLid + 1) }],
        bends: [
            hinge(pt(cx - tabHalf, yLid + 2), pt(cx - 24 * sx, yLid + 2)),
            hinge(pt(cx + 24 * sx, yLid + 2), pt(cx + tabHalf, yLid + 2)),
        ],
        parentId: 'top-lid', foldAngle: 90, foldStage: [0.7, 0.9], side: 'outside',
    });
    // Back wall, inset a side, hinged to the base.
    add({
        id: 'back', name: 'Back', polygon: rect(x0 + inset, yBack, L - 2 * inset, backH),
        hinge: hinge(pt(x0, yBack), pt(x1, yBack)), parentId: 'base',
        foldAngle: 90, foldStage: [0.05, 0.3], side: 'outside',
    });
    // Snap flap: wraps over the lid; r9 thumb notch in the free edge,
    // tongue cutout in the hinge edge, crease split either side of it.
    const snapInset = 1.5 + dt;
    const tongueHalf = 23 * sx - dt * 0.5;
    const tongueFoldY = yBack + 50.7 * sd; // tongue cut top (362.7); its fold is 1 below
    const tongueTipY = tongueFoldY + tongueLen;
    const tongueR = 11.5 * sx;
    add({
        id: 'snap-flap', name: 'Snap Flap',
        polygon: [
            pt(x0 + snapInset, ySnap),
            pt(x0 + 40.75 * sx, ySnap),
            pt(x0 + 41.25 * sx, ySnap + 1),
            pt(cx - tongueHalf, ySnap + 1),
            pt(cx - tongueHalf, tongueTipY - tongueR),
            ...arc(cx - tongueHalf + tongueR, tongueTipY - tongueR, tongueR, 180, 90).slice(1),
            pt(cx + tongueHalf - tongueR, tongueTipY),
            ...arc(cx + tongueHalf - tongueR, tongueTipY - tongueR, tongueR, 90, 0).slice(1),
            pt(cx + tongueHalf, ySnap + 1),
            pt(x1 - 41.25 * sx, ySnap + 1),
            pt(x1 - 40.75 * sx, ySnap),
            pt(x1 - snapInset, ySnap),
            pt(x1 - snapInset, yEnd),
            pt(cx + notchR, yEnd),
            ...arc(cx, yEnd, notchR, 0, -180).slice(1),
            pt(x0 + snapInset, yEnd),
        ],
        hinge: hinge(pt(x0 + snapInset, ySnap), pt(x1 - snapInset, ySnap)),
        hingeGaps: [
            { a: pt(x0 + 40.75 * sx, ySnap), b: pt(cx - tongueHalf, ySnap) },
            { a: pt(cx + tongueHalf, ySnap), b: pt(x1 - 40.75 * sx, ySnap) },
        ],
        // Relief diagonals crossing the crease at the gap ends (DXF cuts).
        slits: [
            hinge(pt(x0 + 40.25 * sx, ySnap - 1), pt(x0 + 40.75 * sx, ySnap)),
            hinge(pt(x1 - 40.25 * sx, ySnap - 1), pt(x1 - 40.75 * sx, ySnap)),
        ],
        parentId: 'back', foldAngle: 90, foldStage: [0.6, 0.85], side: 'outside',
    });
    // Snap tongue, cut across the back/snap boundary, hinged in the back.
    add({
        id: 'snap-tongue', name: 'Snap Tongue',
        polygon: [
            pt(cx - tongueHalf, tongueFoldY + 1),
            pt(cx + tongueHalf, tongueFoldY + 1),
            pt(cx + tongueHalf, tongueTipY - tongueR),
            ...arc(cx + tongueHalf - tongueR, tongueTipY - tongueR, tongueR, 0, 90).slice(1),
            pt(cx - tongueHalf + tongueR, tongueTipY),
            ...arc(cx - tongueHalf + tongueR, tongueTipY - tongueR, tongueR, 90, 180).slice(1),
        ],
        hinge: hinge(pt(cx - tongueHalf, tongueFoldY + 1), pt(cx + tongueHalf, tongueFoldY + 1)),
        slits: [
            hinge(pt(cx - tongueHalf, tongueFoldY), pt(cx - tongueHalf, tongueFoldY + 1)),
            hinge(pt(cx + tongueHalf, tongueFoldY), pt(cx + tongueHalf, tongueFoldY + 1)),
        ],
        parentId: 'back', foldAngle: 90, foldStage: [0.65, 0.88], side: 'outside',
        stackLayer: 1,
    });

    // Ends: build the left end from the DXF coordinates, mirror it
    // about the centre for the right end.
    const wallTop = yFront + 0.5; // 128.5
    const wallBot = yBase - 0.5; // 209.5
    const slotHalf = 17 * sw + dt;
    const slotCx = x0 - (sideW / 2 - 0.125); // 50.9
    const dustShoulderY = wallTop - (D - dt); // 46.5
    const left: Panel[] = [
        {
            // Side wall 101.8 x 81, slot notch in its bottom edge,
            // 0.25 relief diagonals at the centre corners.
            id: 'side-1', name: 'Side 1',
            polygon: [
                pt(0, wallTop), pt(x0 + relief, wallTop), pt(x0 + relief, wallBot),
                pt(slotCx + slotHalf, wallBot), pt(slotCx + slotHalf, wallBot - 1),
                pt(slotCx - slotHalf, wallBot - 1), pt(slotCx - slotHalf, wallBot),
                pt(0, wallBot),
            ],
            hinge: hinge(pt(x0 + relief, wallTop), pt(x0 + relief, wallBot)), parentId: 'front',
            bends: [hinge(pt(slotCx - slotHalf, wallBot - 1), pt(slotCx + slotHalf, wallBot - 1))],
            foldAngle: 90, foldStage: [0.15, 0.4], side: 'outside',
        },
        {
            // Dust flap above the side wall: stepped top with a raised
            // centre tab 33 wide / 1.5 high on 33.525 shoulders.
            id: 'dust-1', name: 'Dust Flap 1',
            polygon: [
                pt(0, wallTop), pt(0.5, wallTop - 1.5), pt(0.5, dustShoulderY),
                pt(slotCx - 16.875 * sw, dustShoulderY),
                pt(slotCx - 16.375 * sw, dustShoulderY - 1.5),
                pt(slotCx + 16.625 * sw, dustShoulderY - 1.5),
                pt(slotCx + 17.125 * sw, dustShoulderY),
                pt(x0, dustShoulderY), pt(x0, wallTop),
            ],
            hinge: hinge(pt(0, wallTop), pt(x0 + relief, wallTop)), parentId: 'side-1',
            foldAngle: 90, foldStage: [0.35, 0.55], side: 'outside',
        },
        {
            // Snap side flap below the side wall; the 34 x 2.5 slot on
            // its crease receives the dust tab.
            id: 'snap-side-1', name: 'Snap Side Flap 1',
            polygon: [
                pt(0, wallBot),
                pt(slotCx - slotHalf, wallBot), pt(slotCx - slotHalf, wallBot + 1.5),
                pt(slotCx + slotHalf, wallBot + 1.5), pt(slotCx + slotHalf, wallBot),
                pt(x0 + relief, wallBot), pt(x0, wallBot + 0.5),
                pt(x0, wallBot + 0.5 + dustDepth),
                pt(relief, wallBot + 0.5 + dustDepth), pt(relief, wallBot + 0.5),
            ],
            hinge: hinge(pt(0, wallBot), pt(x0 + relief, wallBot)),
            hingeGaps: [{ a: pt(slotCx - slotHalf, wallBot), b: pt(slotCx + slotHalf, wallBot) }],
            parentId: 'side-1', foldAngle: 90, foldStage: [0.4, 0.6], side: 'outside',
        },
        {
            // Inner glue side panel hinged to the back wall.
            id: 'glue-1', name: 'Glue Side Panel 1',
            polygon: rect(x0 + inset - glueW, yBack + 0.8, glueW, D - 1.6 - dt),
            hinge: hinge(pt(x0 + inset, yBack + 0.8), pt(x0 + inset, ySnap)), parentId: 'back',
            foldAngle: 90, foldStage: [0.2, 0.45], side: 'inside',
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
