import type { BoxParams, DielineResult, Panel, Pt } from '../../../types/design';
import { resolveFlaps } from '../flaps';
import reference from '../reference/flip-top-handle-156200.json';
import { buildDielineResult } from '../result';
import { dims, fluteMeasured, hinge } from './parts';

type ReferencePoint = { x: number; y: number };
type ReferenceEntity = {
    type: 'LINE' | 'ARC' | 'SPLINE';
    layer: 'cuts' | 'folds' | 'bleeds';
    vertices?: ReferencePoint[];
    center?: ReferencePoint;
    radius?: number;
    startAngle?: number;
    endAngle?: number;
    controlPoints?: ReferencePoint[];
};

/**
 * Pacdora 156200 "Flip top box with handle", 305 × 205.5 × 100.5 mm on
 * E-flute 1.5 mm (DXF downloaded 2026-12-24; the export's duplicate copy
 * offset by +30/+60 mm is dropped in the fixture/reference).
 *
 * One sheet: a 305 × 205.5 base, 100.5 walls all round, 30 mm rim flaps
 * on the side walls, corner flaps hinged on the front/back walls, a lid
 * hinged on the back wall (back wall 103.5, lid 207, lid front 102) with
 * a 160 × 6 handle slot and a 50 × 25 lock tab that meets the receiver
 * slot on the base/front crease, and a front extension panel (296 × 95)
 * carrying the lower half of the 160 × 104.5 handle strap (120 × 44 hand
 * hole) whose upper half is cut into the front wall. Cut sheet
 * 566 × 842.5, bleed 5 mm on corrugated (measured), 3 mm on paper
 * (the usual Pacdora paper bleed, unverified for this template).
 *
 * Parametric size (E-flute DXFs 2026-12-24 at 0.6× and 1.5×):
 * 183 × 123.3 × 60.3 cuts 339.6 × 515.3 and 457.5 × 308.25 × 150.75
 * cuts 819 × 1249 — not uniform scalings of 566 × 842.5. Rim, handle
 * width, hand hole, lock tab and handle side-bulge radius cap at
 * 30 / 160 / 120×44 / 50×25 / 22 from the standard size up (18 / 122 /
 * 92×34 / 46×23 / 11 at the small size); handle length is D+4 and the
 * corner flap panel round(0.4W) wide at every size; spine, relief,
 * hinge, receiver, notch and slot allowances stay fixed by thickness,
 * and bleed stays 5 mm. The flap formulas live in flapSpecs.ts; the
 * anchor tables below carry the same measured positions (including
 * bleed-only anchors at ±5 mm) so cut, crease and bleed all recalc.
 *
 * The cut/crease/bleed paths are the measured DXF entities mapped
 * piecewise, so they are exact at the default size/stock and move with
 * the box size, the flap Details and the board thickness. Per-flute DXFs
 * (2026-12-24, N/F/E/B/C/BE/A + custom) measured every allowance below:
 * overall stays 566 wide, height N843 F842.8 E842.5 B843 C/BE845 A846
 * because the inner panel/spine/back/lid-front allowances are capped on
 * thin flutes and step up on thick ones (fluteMeasured tables).
 */
export function generateFlipTopHandle(params: BoxParams): DielineResult {
    const { L, W, D, t } = dims(params);
    const f = resolveFlaps(params);
    const rim = f.dust;
    const corner = f.cornerFlap;
    const inner = f.innerWall;
    const handleW = f.handleWidth;
    const handleH = f.handleHeight;
    const holeW = f.hangHoleWidth;
    const holeH = f.hangHoleHeight;
    const tab = f.tuck;
    const tabW = f.lidTabWidth;
    const slotH = f.slotHeight;
    const bleed = f.bleed;

    const relief = fluteMeasured(t, [1.5, 1.5, 1.5, 2, 2.5, 3], t);
    const hingeOff = fluteMeasured(t, [3, 3, 3, 4, 5, 6], 2 * t);
    const extInset = fluteMeasured(t, [4, 4.2, 4.5, 6, 7.5, 9], 3 * t);
    const spine = fluteMeasured(t, [2.5, 3, 4, 9, 12, 15], 2 * t + 1);
    const sheetW = 2 * (rim + D) + L;
    const cx = sheetW / 2;
    const baseLeft = rim + D;
    const baseRight = baseLeft + L;
    // Handle side-bulge radius and spine notch inset: measured 11/5 at
    // handle width 122, capped 22/7 from width 160 up.
    const handleR = Math.min(22, Math.max(2, 11 + (handleW - 122) * (11 / 38)));
    const notch = Math.min(7, Math.max(2, 5 + (handleW - 122) * (2 / 38)));

    // Target positions of the reference sheet's level lines (DXF y, from
    // the extension panel's free edge at the bottom of the DXF).
    const spineCentre = inner + spine / 2 + fluteMeasured(t, [0, 0, 0, 2.5, 3.75, 5.25], 0);
    const frontTop = inner + spine + D;
    const baseTop = frontTop + W;
    const backTop = baseTop + D + fluteMeasured(t, [3, 3, 3, 4, 5, 6], 2 * t);
    const lidCrease = backTop + W + t;
    const lidFrontTop = lidCrease + D + fluteMeasured(t, [2, 1.8, 1.5, 1, 1, 1], t);
    const sheetH = lidFrontTop + tab;
    const bulgeAtSpine = Math.sqrt(Math.max(0, handleR ** 2 - (inner + spine - spineCentre) ** 2));
    // Lock-tab spline offsets, measured at tab lengths 23 (small size)
    // and 25 (standard/large); interpolated between, held outside.
    const tabK = Math.min(26, Math.max(18, tab));
    const tabOff = (at23: number, at25: number) => at25 + (tabK - 25) * (at25 - at23) / 2;

    // Target positions of the reference sheet's upright lines (DXF x),
    // including bleed-only lines (±5 mm and the bleed spline offsets)
    // and the lock-tab spline control points, whose offsets from the
    // tab edges are fixed at every measured size.
    const xs = [-5, 0, 29.342, 30, 46.5, 51.5, 125.5, 128.429, 129.199, 130, 130.5, 132, 133.5, 135,
        181, 181.091, 203, 210, 223, 226, 250.934, 254.923, 255.5, 255.619, 255.888, 256.489, 258,
        259.804, 263.709, 273, 283, 293, 302.291, 306.196, 308, 309.511, 310.112, 310.381, 310.5, 311.077,
        315.066, 340, 343, 356, 363, 384.909, 385, 431, 432.5, 434, 435.5, 436, 436.801, 437.571,
        440.5, 514.5, 519.5, 536, 536.658, 566, 571];
    const xp = [
        -5, 0, rim - 0.658, rim, baseLeft - corner - 5, baseLeft - corner,
        baseLeft - 5, baseLeft - 2.071, baseLeft - 1.301, baseLeft - 0.5, baseLeft,
        baseLeft + relief, baseLeft + hingeOff, baseLeft + extInset,
        cx - handleW / 2 - handleR, cx - handleW / 2 - bulgeAtSpine,
        cx - handleW / 2, cx - handleW / 2 + notch, cx - holeW / 2, cx - holeW / 2 + 3,
        cx - tabW / 2 - tabOff(7.037, 7.066), cx - tabW / 2 - tabOff(3.102, 3.077), cx - tabW / 2 - 2.5,
        cx - tabW / 2 - tabOff(2.367, 2.381), cx - tabW / 2 - tabOff(2.102, 2.112),
        cx - tabW / 2 - tabOff(1.427, 1.511), cx - tabW / 2,
        cx - tabW / 2 + tabOff(1.756, 1.804), cx - tabW / 2 + tabOff(5.642, 5.709), cx - 10, cx, cx + 10,
        cx + tabW / 2 - tabOff(5.642, 5.709), cx + tabW / 2 - tabOff(1.756, 1.804), cx + tabW / 2,
        cx + tabW / 2 + tabOff(1.427, 1.511), cx + tabW / 2 + tabOff(2.102, 2.112),
        cx + tabW / 2 + tabOff(2.367, 2.381),
        cx + tabW / 2 + 2.5, cx + tabW / 2 + tabOff(3.102, 3.077), cx + tabW / 2 + tabOff(7.037, 7.066),
        cx + holeW / 2 - 3, cx + holeW / 2, cx + handleW / 2 - notch, cx + handleW / 2,
        cx + handleW / 2 + bulgeAtSpine, cx + handleW / 2 + handleR,
        baseRight - extInset, baseRight - hingeOff, baseRight - relief, baseRight,
        baseRight + 0.5, baseRight + 1.301, baseRight + 2.071, baseRight + 5,
        baseRight + corner, baseRight + corner + 5, sheetW - rim, sheetW - rim + 0.658,
        sheetW, sheetW + 5,
    ];

    const slotCentre = lidCrease + D / 2 + fluteMeasured(t, [1, 1, 1, 0, -1, -2], t / 2 + 0.25);
    // Level lines, likewise with bleed-only lines: bleed is 5 mm past
    // the cut at every size, and its rim diagonal keeps the cut
    // diagonal's slope (rise 8.038 over the 30 mm rim, pro-rata).
    const ys = [0, 5, 49.75, 77, 80, 93, 99.093, 100, 101.23, 102, 104, 107, 111, 124, 127,
        154.25, 199.5, 200.5, 204.5, 208.702, 212.538, 401.962, 405.798, 410, 413, 415,
        507.5, 510.5, 512.5, 513.5, 720.5, 768.75, 774.75, 821.5, 822.5, 824.612, 825,
        825.536, 827.5, 844.368, 845.452, 847.5, 852.5];
    const yp = [
        -5,
        0,
        spineCentre - handleH / 2,
        spineCentre - holeH / 2 - 3,
        spineCentre - holeH / 2,
        inner - notch,
        inner - 0.907,
        inner,
        spineCentre - 0.77,
        spineCentre,
        inner + spine,
        inner + spine + hingeOff,
        inner + spine + notch,
        spineCentre + holeH / 2,
        spineCentre + holeH / 2 + 3,
        spineCentre + handleH / 2,
        frontTop - 5,
        frontTop - fluteMeasured(t, [3, 3, 4, 4, 5, 6], spine),
        frontTop,
        frontTop + rim * (8.038 / 30) - 3.836,
        frontTop + rim * (8.038 / 30),
        baseTop - rim * (8.038 / 30),
        baseTop - rim * (8.038 / 30) + 3.836,
        baseTop,
        baseTop + hingeOff,
        baseTop + 5,
        backTop - fluteMeasured(t, [6, 6, 6, 8, 10, 12], 4 * t),
        backTop - hingeOff,
        backTop - 1,
        backTop,
        lidCrease,
        slotCentre - slotH / 2,
        slotCentre + slotH / 2,
        lidFrontTop - 1,
        lidFrontTop,
        lidFrontTop + tabOff(2.102, 2.112),
        lidFrontTop + 2.5,
        lidFrontTop + tabOff(3.046, 3.036),
        lidFrontTop + 5,
        sheetH - tabOff(3.052, 3.132),
        sheetH - tabOff(1.867, 2.048),
        sheetH,
        sheetH + 5,
    ];

    const interpolate = (v: number, from: number[], to: number[]) => {
        if (v <= from[0]) return to[0] + ((v - from[0]) * (to[1] - to[0])) / (from[1] - from[0]);
        for (let i = 1; i < from.length; i++) {
            if (v <= from[i]) return to[i - 1] + ((v - from[i - 1]) / (from[i] - from[i - 1])) * (to[i] - to[i - 1]);
        }
        const n = from.length;
        return to[n - 1] + ((v - from[n - 1]) * (to[n - 1] - to[n - 2])) / (from[n - 1] - from[n - 2]);
    };
    /** Reference DXF point -> editor sheet point (y down, cut outline from 0,0). */
    const point = (p: ReferencePoint): Pt => ({
        x: interpolate(p.x, xs, xp),
        y: sheetH - interpolate(p.y, ys, yp),
    });
    const p = (x: number, y: number) => point({ x, y });
    const poly = (...coords: [number, number][]) => coords.map(([x, y]) => p(x, y));
    const rect = (x0: number, y0: number, x1: number, y1: number) => poly([x0, y0], [x1, y0], [x1, y1], [x0, y1]);
    // Arcs are drawn directly in sheet coordinates: mapping the
    // reference arc points piecewise would stretch them into ellipses
    // whenever the x and y anchors move by different amounts (the
    // handle bulge is r11 at the small size, not r11 × r17).
    const arc = (centre: Pt, r: number, a0: number, a1: number, n = 16): Pt[] =>
        Array.from({ length: n + 1 }, (_, i) => {
            const a = a0 + ((a1 - a0) * i) / n;
            return { x: centre.x + r * Math.cos(a), y: centre.y - r * Math.sin(a) };
        });

    const stage = (id: string): [number, number] => {
        if (id.includes('corner')) return [0.05, 0.25];
        if (id === 'left' || id === 'right') return [0.2, 0.45];
        if (id === 'front' || id === 'back') return [0.25, 0.5];
        if (id === 'front-spine' || id === 'front-inner') return [0.45, 0.62];
        if (id.includes('rim')) return [0.45, 0.65];
        if (id === 'handle') return [0.45, 0.62];
        if (id === 'lid') return [0.62, 0.88];
        if (id === 'lid-front') return [0.78, 0.95];
        return [0.88, 1];
    };
    const panel = (id: string, name: string, polygon: Pt[], parentId?: string, h?: [Pt, Pt], angle = 90): Panel => ({
        id, name, polygon, side: 'outside', foldAngle: parentId ? angle : 0,
        ...(parentId && h ? { parentId, hinge: hinge(h[0], h[1]), foldStage: stage(id) } : {}),
    });

    const handleCentreY = sheetH - spineCentre;
    const handleOutline: Pt[] = [
        p(203, 154.25), p(363, 154.25),
        { x: cx + handleW / 2, y: handleCentreY - handleR },
        ...arc({ x: cx + handleW / 2, y: handleCentreY }, handleR, Math.PI / 2, -Math.PI / 2).slice(1),
        p(363, 49.75), p(203, 49.75),
        { x: cx - handleW / 2, y: handleCentreY + handleR },
        ...arc({ x: cx - handleW / 2, y: handleCentreY }, handleR, -Math.PI / 2, -Math.PI * 1.5).slice(1),
    ];
    const handHole = rect(223, 80, 343, 124);
    const panels: Panel[] = [
        // Base, with the lock receiver's thumb notch on its front edge.
        panel('base', 'Base', [
            p(130.5, 204.5), { x: cx - 10, y: sheetH - frontTop },
            ...arc({ x: cx, y: sheetH - frontTop }, 10, Math.PI, 0).slice(1, -1),
            { x: cx + 10, y: sheetH - frontTop }, p(435.5, 204.5), p(435.5, 410), p(130.5, 410),
        ]),
        panel('back', 'Back wall', rect(130.5, 410, 435.5, 513.5), 'base', [p(130.5, 410), p(435.5, 410)]),
        panel('lid', 'Lid', rect(130.5, 513.5, 435.5, 720.5), 'back', [p(130.5, 513.5), p(435.5, 513.5)]),
        {
            ...panel('lid-front', 'Lid front', rect(130.5, 720.5, 435.5, 822.5), 'lid', [p(130.5, 720.5), p(435.5, 720.5)]),
            holes: [rect(203, 768.75, 363, 774.75)],
        },
        panel('lock-tab', 'Lock tab', poly(
            [258, 822.5], [255.888, 824.612], [255.619, 825.536], [259.804, 844.368],
            [263.709, 847.5], [302.291, 847.5], [306.196, 844.368], [310.381, 825.536],
            [310.112, 824.612], [308, 822.5],
        ), 'lid-front', [p(258, 822.5), p(308, 822.5)]),
        // Front wall, notched where the handle strap's upper half is cut out
        // and where the lock receiver slot crosses its top edge.
        panel('front', 'Front wall', [
            p(130.5, 104), p(203, 104), p(203, 154.25), p(363, 154.25), p(363, 104),
            p(435.5, 104), p(435.5, 204.5), p(310.5, 204.5), p(310.5, 200.5),
            p(255.5, 200.5), p(255.5, 204.5), p(130.5, 204.5),
        ], 'base', [p(130.5, 204.5), p(435.5, 204.5)]),
        panel('front-spine', 'Front spine', rect(135, 100, 431, 104), 'front', [p(135, 104), p(431, 104)], 180),
        // Extension panel: folds up inside the front wall as its inner ply.
        panel('front-inner', 'Front inner panel', [
            p(135, 5), p(431, 5), p(431, 100), p(363, 100), p(363, 49.75),
            p(203, 49.75), p(203, 100), p(135, 100),
        ], 'front-spine', [p(135, 100), p(431, 100)], 0),
        {
            // Pacdora live (2026-12-25): closed, the handle is concealed —
            // it folds flat inside the box, under the lid, not standing
            // above the lid front. It is inside before the lid starts to
            // close (handle stage ends where the lid stage begins).
            ...panel('handle', 'Handle', handleOutline, 'front', [p(203, 154.25), p(363, 154.25)], 90),
            holes: [handHole],
            stackLayer: 3,
        },
        panel('left', 'Left wall', rect(30, 204.5, 130.5, 410), 'base', [p(130.5, 204.5), p(130.5, 410)]),
        panel('right', 'Right wall', rect(435.5, 204.5, 536, 410), 'base', [p(435.5, 410), p(435.5, 204.5)]),
        panel('left-rim', 'Left rim flap', poly([0, 212.538], [30, 204.5], [30, 410], [0, 401.962]),
            'left', [p(30, 204.5), p(30, 410)], 180),
        panel('right-rim', 'Right rim flap', poly([536, 204.5], [566, 212.538], [566, 401.962], [536, 410]),
            'right', [p(536, 410), p(536, 204.5)], 180),
        panel('front-left-corner', 'Front corner flap left', rect(51.5, 107, 133.5, 201.5),
            'front', [p(133.5, 107), p(133.5, 201.5)]),
        panel('front-right-corner', 'Front corner flap right', rect(432.5, 107, 514.5, 201.5),
            'front', [p(432.5, 201.5), p(432.5, 107)]),
        panel('back-left-corner', 'Back corner flap left', rect(51.5, 413, 133.5, 507.5),
            'back', [p(133.5, 413), p(133.5, 507.5)]),
        panel('back-right-corner', 'Back corner flap right', rect(432.5, 413, 514.5, 507.5),
            'back', [p(432.5, 507.5), p(432.5, 413)]),
    ];

    const base = buildDielineResult(panels, { bleed, foldPlane: 'center' });
    const pointsFor = (entity: ReferenceEntity): Pt[] => {
        if (entity.type === 'LINE') return (entity.vertices ?? []).map(point);
        if (entity.type === 'ARC' && entity.center && entity.radius !== undefined
            && entity.startAngle !== undefined && entity.endAngle !== undefined) {
            let sweep = entity.endAngle - entity.startAngle;
            while (sweep < 0) sweep += 2 * Math.PI;
            const { center, radius, startAngle } = entity;
            // Only the handle bulge (r22 in the reference) changes with
            // size; thumb notch r10, spine notch r2 and slot ends r3
            // are fixed. Drawn round about the mapped centre, as above.
            const r = radius === 22 ? handleR : radius;
            const c = point(center);
            return Array.from({ length: 129 }, (_, i) => {
                const a = startAngle + (sweep * i) / 128;
                return { x: c.x + r * Math.cos(a), y: c.y - r * Math.sin(a) };
            });
        }
        if (entity.type === 'SPLINE' && entity.controlPoints?.length === 3) {
            // Map the control points (they sit on the anchors), then
            // draw the quadratic in sheet coordinates; mapping curve
            // points piecewise would kink it between anchors.
            const [a, b, c] = entity.controlPoints.map(point);
            return Array.from({ length: 17 }, (_, i) => {
                const u = i / 16, v = 1 - u;
                return {
                    x: v * v * a.x + 2 * v * u * b.x + u * u * c.x,
                    y: v * v * a.y + 2 * v * u * b.y + u * u * c.y,
                };
            });
        }
        return [];
    };
    const path = (entity: ReferenceEntity) =>
        pointsFor(entity).map((v, i) => `${i ? 'L' : 'M'} ${v.x.toFixed(4)} ${v.y.toFixed(4)}`).join(' ');
    const entities = reference.entities as unknown as ReferenceEntity[];
    // The measured 5 mm bleed is Pacdora's own simplified outline; any
    // other bleed width is the panel outline grown by that much.
    const bleedPath = bleed === 0 ? ''
        : bleed === 5 ? entities.filter((e) => e.layer === 'bleeds').map(path).join(' ')
        : base.bleedPath;
    return {
        ...base,
        dxfBleed: bleed > 0,
        cutPath: entities.filter((e) => e.layer === 'cuts').map(path).join(' '),
        creasePaths: entities.filter((e) => e.layer === 'folds').map(path),
        bleedPath,
        overallSize: { width: sheetW, height: sheetH },
    };
}
