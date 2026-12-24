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

    // Target positions of the reference sheet's upright lines (DXF x).
    const xs = [0, 30, 51.5, 130.5, 132, 133.5, 135, 181, 203, 210, 223, 255.5, 258, 283, 308, 310.5, 343, 356, 363, 385, 431, 432.5, 434, 435.5, 514.5, 536, 566];
    const xp = [
        0, rim, baseLeft - corner, baseLeft, baseLeft + relief, baseLeft + hingeOff, baseLeft + extInset,
        cx - handleW / 2 - 22, cx - handleW / 2, cx - handleW / 2 + 7, cx - holeW / 2,
        cx - tabW / 2 - 2.5, cx - tabW / 2, cx, cx + tabW / 2, cx + tabW / 2 + 2.5,
        cx + holeW / 2, cx + handleW / 2 - 7, cx + handleW / 2, cx + handleW / 2 + 22,
        baseRight - extInset, baseRight - hingeOff, baseRight - relief, baseRight,
        baseRight + corner, baseRight + D, sheetW,
    ];

    // Target positions of the reference sheet's level lines (DXF y, from
    // the extension panel's free edge at the bottom of the DXF).
    const spineCentre = inner + spine / 2 + fluteMeasured(t, [0, 0, 0, 2.5, 3.75, 5.25], 0);
    const frontTop = inner + spine + D;
    const baseTop = frontTop + W;
    const backTop = baseTop + D + fluteMeasured(t, [3, 3, 3, 4, 5, 6], 2 * t);
    const lidCrease = backTop + W + t;
    const lidFrontTop = lidCrease + D + fluteMeasured(t, [2, 1.8, 1.5, 1, 1, 1], t);
    const sheetH = lidFrontTop + tab;
    const ys = [5, 49.75, 80, 100, 104, 107, 124, 154.25, 200.5, 204.5, 212.538, 401.962, 410, 413, 507.5, 510.5, 513.5, 720.5, 768.75, 774.75, 822.5, 847.5];
    const yp = [
        0,
        spineCentre - handleH / 2,
        spineCentre - holeH / 2,
        inner,
        inner + spine,
        inner + spine + hingeOff,
        spineCentre + holeH / 2,
        spineCentre + handleH / 2,
        frontTop - fluteMeasured(t, [3, 3, 4, 4, 5, 6], spine),
        frontTop,
        frontTop + rim * (8.038 / 30),
        baseTop - rim * (8.038 / 30),
        baseTop,
        baseTop + hingeOff,
        backTop - fluteMeasured(t, [6, 6, 6, 8, 10, 12], 4 * t),
        backTop - hingeOff,
        backTop,
        lidCrease,
        lidCrease + D / 2 + fluteMeasured(t, [1, 1, 1, 0, -1, -2], t / 2 + 0.25) - slotH / 2,
        lidCrease + D / 2 + fluteMeasured(t, [1, 1, 1, 0, -1, -2], t / 2 + 0.25) + slotH / 2,
        lidFrontTop,
        sheetH,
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
    const arc = (cxr: number, cyr: number, r: number, a0: number, a1: number, n = 16): Pt[] =>
        Array.from({ length: n + 1 }, (_, i) => {
            const a = a0 + ((a1 - a0) * i) / n;
            return p(cxr + r * Math.cos(a), cyr + r * Math.sin(a));
        });

    const stage = (id: string): [number, number] => {
        if (id.includes('corner')) return [0.05, 0.25];
        if (id === 'left' || id === 'right') return [0.2, 0.45];
        if (id === 'front' || id === 'back') return [0.25, 0.5];
        if (id === 'front-spine' || id === 'front-inner') return [0.45, 0.62];
        if (id.includes('rim')) return [0.45, 0.65];
        if (id === 'handle') return [0.55, 0.78];
        if (id === 'lid') return [0.62, 0.88];
        if (id === 'lid-front') return [0.78, 0.95];
        return [0.88, 1];
    };
    const panel = (id: string, name: string, polygon: Pt[], parentId?: string, h?: [Pt, Pt], angle = 90): Panel => ({
        id, name, polygon, side: 'outside', foldAngle: parentId ? angle : 0,
        ...(parentId && h ? { parentId, hinge: hinge(h[0], h[1]), foldStage: stage(id) } : {}),
    });

    const handleOutline: Pt[] = [
        p(203, 154.25), p(363, 154.25), p(363, 124),
        ...arc(363, 102, 22, Math.PI / 2, -Math.PI / 2).slice(1),
        p(363, 49.75), p(203, 49.75), p(203, 80),
        ...arc(203, 102, 22, -Math.PI / 2, -Math.PI * 1.5).slice(1),
    ];
    const handHole = rect(223, 80, 343, 124);
    const panels: Panel[] = [
        // Base, with the lock receiver's thumb notch on its front edge.
        panel('base', 'Base', [
            p(130.5, 204.5), p(273, 204.5),
            ...arc(283, 204.5, 10, Math.PI, 0).slice(1, -1),
            p(293, 204.5), p(435.5, 204.5), p(435.5, 410), p(130.5, 410),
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
            // The handle strap rises out of the front wall and stands above
            // the closed lid front, through its slot.
            ...panel('handle', 'Handle', handleOutline, 'front', [p(203, 154.25), p(363, 154.25)], -10),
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
            return Array.from({ length: 129 }, (_, i) => {
                const a = startAngle + (sweep * i) / 128;
                return point({ x: center.x + radius * Math.cos(a), y: center.y + radius * Math.sin(a) });
            });
        }
        if (entity.type === 'SPLINE' && entity.controlPoints?.length === 3) {
            const [a, b, c] = entity.controlPoints;
            return Array.from({ length: 17 }, (_, i) => {
                const u = i / 16, v = 1 - u;
                return point({ x: v * v * a.x + 2 * v * u * b.x + u * u * c.x, y: v * v * a.y + 2 * v * u * b.y + u * u * c.y });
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
