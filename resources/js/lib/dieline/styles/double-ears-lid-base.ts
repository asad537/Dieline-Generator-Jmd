import type { BoxParams, DielineResult, Panel, Pt } from '../../../types/design';
import { resolveFlaps } from '../flaps';
import { arcPoints, bounds, pt, rect, round, translate } from '../geometry';
import { buildDielineResult } from '../result';
import { dims, hinge } from './parts';

/**
 * Boxes with lid, double ears (Pacdora 161013, DXF downloaded 2026-12-24 at defaults:
 * 202.6 x 201.6 x 40.6 mm Manufacture on 350g white paperboard, t=0.5; fixture
 * double-ears-161013-202.6x201.6x40.6-white-350g-0.5mm-reference.dxf, cut bounds
 * 841 x 416, bleed 3 mm paper).
 *
 * Two double-walled trays on one sheet, base left, lid right, 20 mm apart, centres aligned:
 * - Base floor is the manufacture L x W; the lid floor is 5 mm longer and wider and its
 *   walls are 2 mm deeper (42.6 at defaults), so the closed lid wraps the whole base.
 * - Every wall is double: outer wall D deep (lid D+2), inner return D-t, then a fold-in
 *   tip that lies on the floor (15 mm at 0.6x, capped at 20 from the default size up).
 *   End (back/front) tips taper at 20 degrees, side tips chamfer the full tip depth at
 *   45 degrees (both read off the DXFs at 0.6x / 1x / 1.5x, fixtures
 *   double-ears-161013-{121.56x120.96x24.36,303.9x302.4x60.9}-...-reference.dxf,
 *   cut bounds 529 x 260.4 and 1206 x 598, spacing 20 and bleed 3 at both).
 * - "Double ears": each back/front wall carries an ear at both ends, and so does its inner
 *   return - two ears per corner. The wall ear (round(floor width/3): base
 *   40 / 67 / 101 mm and lid 42 / 69 / 102 at 0.6x / 1x / 1.5x) wraps
 *   outside the side wall, the return ear inside the side return, sandwiching the side
 *   wall. Ears are H-3-t tall (the 3 mm floor offset is fixed at every size) with outer
 *   corners of radius round(H/7) (base r3 / r6 / r9, lid r4 / r6 / r9); the inner corner runs diagonally,
 *   tangent to a radius-t arc at the slit end (all DXF-measured).
 * - Layer insets step by board thickness: end wall inset t a side, its return 2t, its tip
 *   hinge 1+2t; the side tip hinge sits a fixed 1 mm in. Those insets are the thickness
 *   model: every grade and edited thickness regenerates the geometry.
 * - Corrugated is N + Custom only (live sweep 2026-12-24; F/E/B/C/BE/A and multiwall
 *   greyed), capped at 0.8 mm: the signed-in N DXF (fixture ...-corrugated-n-0.8mm-...)
 *   has returns D-0.8 / lid 42.6-0.8, ear hinges inset 0.8 and 1.6, slit arcs r0.8,
 *   ears still 67/69, tips 20, spacing 20, bleed 5, cut bounds 839.8 x 415.4 - the
 *   same t-model at t=0.8, not the generic 1 mm N caliper. Which dimension each
 *   size formula keys off between the three uniformly scaled DXFs, and paper grade
 *   calipers beyond white-350g, remain unverified.
 */

// 3D stacking: returns, tips and ears sit on the far side of their wall from the
// sheet's inside normal, so their stack layers are negative (lift towards the
// cavity / outside the side wall). The wall ear folds +90 to wrap the side wall;
// at -90 it stuck out past the corner like a fin (g60 3D audit).
const STAGES = {
    sideWall: [0, 0.3] as [number, number],
    endWall: [0.15, 0.45] as [number, number],
    wallEar: [0.4, 0.62] as [number, number],
    sideReturn: [0.55, 0.8] as [number, number],
    endReturn: [0.68, 0.92] as [number, number],
    returnEar: [0.78, 0.96] as [number, number],
    tip: [0.85, 1] as [number, number],
};

type TraySpec = {
    part: 'base' | 'lid';
    /** Floor (crease to crease) length and width. */
    FL: number;
    FW: number;
    /** Outer wall depth. */
    H: number;
    /** Inner return depth. */
    R: number;
    /** Fold-in tip depth. */
    tip: number;
    /** Ear length, hinge to tip. */
    ear: number;
    t: number;
};

/** Tangent point from P to the circle centre C radius r, on the side the DXF diagonal takes. */
function tangentPoint(p: Pt, c: Pt, r: number): Pt {
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    const d2 = dx * dx + dy * dy;
    const d = Math.sqrt(d2);
    const a = (r * r) / d;
    const h = (r * Math.sqrt(Math.max(0, d2 - r * r))) / d;
    const xm = c.x + (a * dx) / d;
    const ym = c.y + (a * dy) / d;
    // Two tangent points; the DXF diagonal touches the arc on its outer-upper side.
    const t1 = pt(xm - (h * dy) / d, ym + (h * dx) / d);
    const t2 = pt(xm + (h * dy) / d, ym - (h * dx) / d);
    return t1.x < t2.x ? t1 : t2;
}

/**
 * One ear in (u, v) corner coordinates: u out along the end wall towards the corner and
 * beyond, v out from the floor edge towards the end wall. The hinge is the segment
 * u=hingeU, v in [vHinge0, vHinge1]; the ear body spans v in [vInner, vOuter] and reaches
 * ear mm past the hinge, with outer corners of the given radius and the tangent diagonal
 * at its inner corner ending in a radius-t arc at (hingeU+t, vArc).
 */
function earPolygon(hingeU: number, ear: number, vInner: number, vOuter: number, vArc: number, t: number, radius: number): Pt[] {
    const r = Math.max(0.5, Math.min(radius, (vOuter - vInner) / 2, ear / 2));
    const tipU = hingeU + ear;
    const arcC = pt(hingeU + t, vArc);
    const diagFrom = pt(hingeU + 3, vInner);
    const touch = tangentPoint(diagFrom, arcC, Math.max(t, 0.05));
    const start = Math.atan2(touch.y - arcC.y, touch.x - arcC.x);
    // Sweep from the tangent point round to the arc end directly inside the centre.
    let end = -Math.PI / 2;
    while (end < start) end += 2 * Math.PI;
    const arc = arcPoints(arcC, Math.max(t, 0.05), start, end, 8);
    return [
        pt(hingeU, vOuter),
        pt(tipU - r, vOuter),
        ...arcPoints(pt(tipU - r, vOuter - r), r, Math.PI / 2, 0, 12).slice(1),
        pt(tipU, vInner + r),
        ...arcPoints(pt(tipU - r, vInner + r), r, 0, -Math.PI / 2, 12).slice(1),
        diagFrom,
        touch,
        ...arc.slice(1),
        pt(hingeU, vArc),
    ];
}

function trayPanels({ part, FL, FW, H, R, tip, ear, t }: TraySpec): Panel[] {
    const label = part === 'lid' ? 'Lid' : 'Base';
    const prefix = part === 'lid' ? 'lid-' : 'base-';
    const root = part === 'lid' ? 'lid' : 'base';
    const panels: Panel[] = [{
        id: root, name: part === 'lid' ? 'Lid Top' : 'Base Bottom',
        polygon: rect(-FL / 2, -FW / 2, FL, FW), foldAngle: 0, side: 'outside', part,
    }];
    const earH = Math.max(4, H - 3 - t);
    // Ear corner radius round(H/7): base r3/r6/r9 and lid r4/r6/r9 at 0.6x/1x/1.5x.
    const earRadius = Math.max(1, Math.round(H / 7));
    const tipTaper = tip * Math.tan((20 * Math.PI) / 180);
    // Tip-hinge insets from the floor edge, measured at t=0.5 and t=0.8 (the two
    // DXFs coincide with 4t/2t only at t=0.5): the end tip hinge sits 1+2t in
    // (2.0 paper, 2.6 N), the side tip hinge a fixed 1 mm in at both.
    const endTipInset = 1 + 2 * t;
    const sideTipInset = 1;

    // Back and front walls, with their returns, tips and double ears.
    for (const sy of [-1, 1] as const) {
        const end = sy < 0 ? 'back' : 'front';
        const name = `${label} ${end[0].toUpperCase() + end.slice(1)}`;
        const y0 = (sy * FW) / 2;
        const y1 = sy * (FW / 2 + H);
        const y2 = sy * (FW / 2 + H + R);
        const y3 = sy * (FW / 2 + H + R + tip);
        // Hinge direction runs clockwise round the floor so every wall folds up at +90.
        const dir = sy < 0 ? 1 : -1;
        const seg = (half: number, y: number) => hinge(pt(-dir * half, y), pt(dir * half, y));
        const wallId = `${prefix}wall-${end}`;
        const returnId = `${prefix}return-${end}`;
        panels.push({
            id: wallId, name: `${name} Wall`,
            polygon: rect(-(FL / 2 - t), Math.min(y0, y1), FL - 2 * t, H),
            hinge: seg(FL / 2, y0),
            // The t-long stubs of the wall's side edges past the ear hinges are inside the
            // board (Pacdora draws no cut there), so they are joined edges.
            bends: [-1, 1].flatMap((sx) => [
                { a: pt(sx * (FL / 2 - t), y1), b: pt(sx * (FL / 2 - t), y1 - sy * t) },
                { a: pt(sx * (FL / 2 - t), y0 + sy * t), b: pt(sx * (FL / 2 - t), y0) },
                { a: pt(sx * (FL / 2 - t), y1), b: pt(sx * (FL / 2 - 2 * t), y1) },
            ]),
            parentId: root, foldAngle: 90, foldStage: STAGES.endWall, side: 'outside', part,
        });
        panels.push({
            id: returnId, name: `${name} Inner Wall`,
            polygon: rect(-(FL / 2 - 2 * t), Math.min(y1, y2), FL - 4 * t, R),
            hinge: seg(FL / 2 - 2 * t, y1),
            bends: [-1, 1].map((sx) => ({ a: pt(sx * (FL / 2 - 2 * t), y2), b: pt(sx * (FL / 2 - endTipInset), y2) })),
            parentId: wallId, foldAngle: 180, foldStage: STAGES.endReturn, stackLayer: -1, side: 'inside', part,
        });
        panels.push({
            id: `${prefix}tip-${end}`, name: `${name} Fold-in Flap`,
            polygon: [
                pt(-(FL / 2 - endTipInset), y2), pt(FL / 2 - endTipInset, y2),
                pt(FL / 2 - endTipInset - tipTaper, y3), pt(-(FL / 2 - endTipInset - tipTaper), y3),
            ],
            hinge: seg(FL / 2 - endTipInset, y2),
            parentId: returnId, foldAngle: -90, foldStage: STAGES.tip, stackLayer: -1, side: 'inside', part,
        });
        for (const sx of [-1, 1] as const) {
            const sideName = sx < 0 ? 'Left' : 'Right';
            const place = (poly: Pt[]) => poly.map((q) => pt(sx * q.x, sy * q.y));
            // Wall ear: hinge inset t, body between 3 mm off the floor edge and t off the
            // wall/return fold; wraps outside the side wall.
            const wallEarU = FL / 2 - t;
            panels.push({
                id: `${prefix}ear-${end}-${sx < 0 ? 'left' : 'right'}`,
                name: `${name} Ear ${sideName}`,
                polygon: place(earPolygon(wallEarU, ear, FW / 2 + 3, FW / 2 + 3 + earH, FW / 2 + t, t, earRadius)),
                hinge: hinge(pt(sx * wallEarU, sy * (FW / 2 + H - t)), pt(sx * wallEarU, sy * (FW / 2 + t))),
                parentId: wallId, foldAngle: 90, foldStage: STAGES.wallEar, stackLayer: -2, side: 'outside', part,
            });
            // Return ear: hinge inset 2t on the return, body from 3 mm past the wall/return
            // fold to the return's free edge; wraps inside the side return.
            const returnEarU = FL / 2 - 2 * t;
            panels.push({
                id: `${prefix}return-ear-${end}-${sx < 0 ? 'left' : 'right'}`,
                name: `${name} Inner Ear ${sideName}`,
                polygon: place(earPolygon(returnEarU, ear, FW / 2 + H + 3, FW / 2 + H + 3 + earH, FW / 2 + H, t, earRadius)),
                hinge: hinge(pt(sx * returnEarU, sy * (FW / 2 + H + R)), pt(sx * returnEarU, sy * (FW / 2 + H))),
                // Pacdora cuts the return ear's outer edge 2t past its hinge, up to the
                // tip hinge start (the slit between ear and tip).
                slits: [{ a: pt(sx * returnEarU, y2), b: pt(sx * (FL / 2 - endTipInset), y2) }],
                parentId: returnId, foldAngle: -90, foldStage: STAGES.returnEar, stackLayer: -1, side: 'inside', part,
            });
        }
    }

    // Left and right walls: plain double walls, no ears of their own.
    for (const sx of [-1, 1] as const) {
        const side = sx < 0 ? 'left' : 'right';
        const name = `${label} ${side[0].toUpperCase() + side.slice(1)}`;
        const x0 = (sx * FL) / 2;
        const x1 = sx * (FL / 2 + H);
        const x2 = sx * (FL / 2 + H + R);
        const x3 = sx * (FL / 2 + H + R + tip);
        const dir = sx > 0 ? 1 : -1;
        const seg = (x: number, half: number) => hinge(pt(x, -dir * half), pt(x, dir * half));
        const wallId = `${prefix}wall-${side}`;
        const returnId = `${prefix}return-${side}`;
        panels.push({
            id: wallId, name: `${name} Wall`,
            polygon: rect(Math.min(x0, x1), -FW / 2, H, FW),
            hinge: seg(x0, FW / 2),
            parentId: root, foldAngle: 90, foldStage: STAGES.sideWall, side: 'outside', part,
        });
        panels.push({
            id: returnId, name: `${name} Inner Wall`,
            polygon: rect(Math.min(x1, x2), -FW / 2, R, FW),
            hinge: seg(x1, FW / 2),
            parentId: wallId, foldAngle: 180, foldStage: STAGES.sideReturn, stackLayer: -1, side: 'inside', part,
        });
        // Side tips chamfer the full tip depth at 45 degrees (15 at 0.6x, 20 at 1x/1.5x).
        const chamfer = Math.min(tip, FW / 2 - sideTipInset - 1);
        panels.push({
            id: `${prefix}tip-${side}`, name: `${name} Fold-in Flap`,
            polygon: [
                pt(x2, -(FW / 2 - sideTipInset)), pt(x2, FW / 2 - sideTipInset),
                pt(x3, FW / 2 - sideTipInset - chamfer), pt(x3, -(FW / 2 - sideTipInset - chamfer)),
            ],
            hinge: seg(x2, FW / 2 - sideTipInset),
            parentId: returnId, foldAngle: -90, foldStage: STAGES.tip, stackLayer: -1, side: 'inside', part,
        });
    }
    return panels;
}

export function doubleEarsLidBasePanels(params: BoxParams): Panel[] {
    const { L, W, D, t } = dims(params);
    const f = resolveFlaps(params);
    const base = trayPanels({
        part: 'base', FL: L, FW: W, H: D, R: f.innerWall, tip: f.tab, ear: f.cornerFlap, t,
    });
    const lid = trayPanels({
        part: 'lid', FL: L + 5, FW: W + 5, H: f.lidDepth, R: f.lidInnerWall, tip: f.lidTab, ear: f.lidCornerFlap, t,
    });
    const [a, b] = [base, lid].map((g) => bounds(g.map((p) => p.polygon)));
    const dx = a.maxX + f.partGap - b.minX;
    const dy = (a.minY + a.maxY) / 2 - (b.minY + b.maxY) / 2;
    const moved = lid.map((p) => ({
        ...p,
        polygon: translate(p.polygon, dx, dy),
        ...(p.hinge ? { hinge: { a: pt(p.hinge.a.x + dx, p.hinge.a.y + dy), b: pt(p.hinge.b.x + dx, p.hinge.b.y + dy) } } : {}),
        ...(p.slits ? { slits: p.slits.map((c) => ({ a: pt(c.a.x + dx, c.a.y + dy), b: pt(c.b.x + dx, c.b.y + dy) })) } : {}),
        ...(p.bends ? { bends: p.bends.map((c) => ({ a: pt(c.a.x + dx, c.a.y + dy), b: pt(c.b.x + dx, c.b.y + dy) })) } : {}),
    }));
    return [...base, ...moved];
}

export function generateDoubleEarsLidBase(params: BoxParams): DielineResult {
    const { L, W, D, t } = dims(params);
    const f = resolveFlaps(params);
    const size = (length: number, width: number, depth: number) => ({ length: round(length), width: round(width), depth: round(depth) });
    const panels = doubleEarsLidBasePanels(params);
    const [base, lid] = ['base', 'lid'].map((part) => bounds(panels.filter((p) => p.part === part).map((p) => p.polygon)));
    const result = buildDielineResult(panels, {
        parts: ['base', 'lid'],
        combinedSheet: true,
        sheetLabels: [
            { text: 'Base', x: base.minX, y: base.minY - 8, width: base.width },
            { text: 'Lid', x: lid.minX, y: lid.minY - 8, width: lid.width },
        ],
        bleed: f.bleed,
        sizes: {
            // From the DXF geometry: the base cavity loses the double walls, the closed
            // box is the lid outside (floor +5, walls D+2). Pacdora's own inner/outer
            // readouts are unverified for this template.
            inner: size(L - 4 * t, W - 4 * t, D - t),
            knife: size(L, W, D),
            outer: size(L + 5 + 2 * t, W + 5 + 2 * t, f.lidDepth + 2 * t),
            foldOffset: round(t),
        },
    });
    result.dxfBleed = f.bleed > 0;
    return result;
}
