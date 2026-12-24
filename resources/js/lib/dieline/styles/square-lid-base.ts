import type { BoxParams, DielineResult, Panel } from '../../../types/design';
import { resolveFlaps } from '../flaps';
import { arcPoints, pt, rect, round } from '../geometry';
import { buildDielineResult } from '../result';
import { dims, hinge } from './parts';

/**
 * Square box with lid (Pacdora 188260, 120 x 120 x 161 mm).
 *
 * Built from the Pacdora DXF exports (fixtures/dielines/square-lid-188260-*):
 * white-350g t=0.5 cut bounds 374.5 x 635.75, bleed 3 mm; corrugated
 * (N-flute t=1 and F-flute t=1.2, downloads -43/-46 identical and -48) cut
 * bounds 373 x 635, bleed 5 mm. The main board allowance is capped at 1 mm:
 * N and F share the 373 x 635 sheet, and only the divider/lining/gusset
 * relief detail moves between t=1 and t=1.2. Detail constants below are
 * interpolated between the measured t=0.5 and t=1 sheets (m()), with the
 * relief/diagonal detail interpolated on to t=1.2; thicknesses between the
 * measured points are unverified against Pacdora. One sheet: a hinged lid with a tuck flap
 * over the back wall, the square base, the front wall a board shorter than the back,
 * half side walls from front and back meeting mid-side, shaped dust flaps on the
 * half sides (shorter at the lid, full 60 mm at the base), a double divider panel
 * hinged on each left half side with a 16 mm glue flap to the right half side, the
 * floor lining between the dividers (V notch and diamond cut, centre crease), and
 * diagonal bottom gussets beside the base. Crease-to-crease sizes: the left half
 * sides are W/2 - a wide, the right W/2 - 2a (a = min(t, 1)), so thickness
 * regenerates the sheet up to the 1 mm cap.
 */
export const SQUARE_LID_188260 = {
    id: 188260,
    size: [120, 120, 161] as const,
    material: 'white-350g',
    thickness: 0.5,
    overall: [374.5, 635.75] as const,
};

const STAGES = {
    wall: [0.05, 0.3] as [number, number],
    side: [0.25, 0.45] as [number, number],
    divider: [0.4, 0.6] as [number, number],
    glue: [0.55, 0.7] as [number, number],
    gusset: [0.45, 0.65] as [number, number],
    gussetFold: [0.6, 0.8] as [number, number],
    lining: [0.55, 0.75] as [number, number],
    liningFold: [0.7, 0.85] as [number, number],
    dust: [0.5, 0.68] as [number, number],
    lid: [0.8, 0.95] as [number, number],
    tuck: [0.88, 1] as [number, number],
};

export function squareLidBasePanels(params: BoxParams): Panel[] {
    const { L, W, D, t } = dims(params);
    const a = Math.min(t, 1); // main allowance, capped at 1 mm (N/F sheets are one size)
    const k = Math.max(0, Math.min(1, (a - 0.5) / 0.5)); // 0 at paper t=0.5, 1 at corrugated t=1
    const m = (paper: number, corrugated: number) => paper + (corrugated - paper) * k;
    const beyond = Math.max(0, Math.min(1, (t - 1) / 0.2)); // F-flute detail, t=1 -> 1.2
    const f = resolveFlaps(params);
    const G = f.glue;
    const T = f.tuck;
    const F = f.dust;

    // Columns: glue | divider (L) | left half side (W/2 - a) | wall (L) | right half side (W/2 - 2a).
    const x1 = G;
    const x2 = x1 + L;
    const x3 = x2 + W / 2 - a;
    const x4 = x3 + L;
    const x5 = x4 + W / 2 - 2 * a;
    // Rows: tuck | lid (W) | back (D) | base (W) | front (D - a) | dust (F).
    const yLidTop = T;
    const yLidBot = yLidTop + W;
    const ySideTop = yLidBot + a;
    const yBaseTop = yLidBot + D;
    const yBaseBot = yBaseTop + W;
    const yFrontBot = yBaseBot + D - a;
    const yMid = (yBaseTop + yBaseBot) / 2;

    const panels: Panel[] = [];
    const add = (p: Panel) => panels.push(p);

    // Base (root), back and front walls.
    add({ id: 'base', name: 'Base', polygon: rect(x3, yBaseTop, L, W), foldAngle: 0, side: 'outside' });
    add({
        id: 'back', name: 'Back Wall', polygon: rect(x3, yLidBot, L, D),
        hinge: hinge(pt(x3, yBaseTop), pt(x4, yBaseTop)), parentId: 'base',
        foldAngle: 90, foldStage: STAGES.wall, side: 'outside',
    });
    add({
        id: 'front', name: 'Front Wall', polygon: rect(x3, yBaseBot, L, D - a),
        hinge: hinge(pt(x3, yBaseBot), pt(x4, yBaseBot)), parentId: 'base',
        foldAngle: 90, foldStage: STAGES.wall, side: 'outside',
    });

    // Lid hinged on the back wall; its top edge steps down to the tuck crease
    // (0.75 mm paper / 1 mm corrugated below the lid edge, inset 8 mm a side)
    // with the lock slits running 0.5 / 1 mm past the crease into the lid.
    const creaseInset = 8;
    const step = m(0.75, 1);
    const slit = m(0.5, 1);
    const tuckR = Math.min(8, Math.max(2, T * 0.6));
    add({
        id: 'lid', name: 'Lid', parentId: 'back',
        polygon: [
            pt(x3, yLidTop), pt(x3 + creaseInset, yLidTop), pt(x3 + creaseInset, yLidTop + step),
            pt(x4 - creaseInset, yLidTop + step), pt(x4 - creaseInset, yLidTop), pt(x4, yLidTop),
            pt(x4, yLidBot), pt(x3, yLidBot),
        ],
        hinge: hinge(pt(x3, yLidBot), pt(x4, yLidBot)),
        slits: [
            { a: pt(x3 + creaseInset, yLidTop + step), b: pt(x3 + creaseInset, yLidTop + step + slit) },
            { a: pt(x4 - creaseInset, yLidTop + step), b: pt(x4 - creaseInset, yLidTop + step + slit) },
        ],
        foldAngle: 90, foldStage: STAGES.lid, side: 'outside',
    });
    add({
        id: 'tuck', name: 'Tuck Flap', parentId: 'lid',
        polygon: [
            pt(x3 + creaseInset, yLidTop + step), pt(x4 - creaseInset, yLidTop + step),
            pt(x4 - creaseInset, yLidTop), pt(x4 - a, yLidTop), pt(x4 - a, tuckR),
            ...arcPoints(pt(x4 - m(8.5, 9), tuckR), tuckR, 0, -Math.PI / 2, 12).slice(1),
            pt(x3 + m(8.5, 9), 0),
            ...arcPoints(pt(x3 + m(8.5, 9), tuckR), tuckR, -Math.PI / 2, -Math.PI, 12).slice(1),
            pt(x3 + a, yLidTop), pt(x3 + creaseInset, yLidTop),
        ],
        hinge: hinge(pt(x3 + creaseInset, yLidTop + step), pt(x4 - creaseInset, yLidTop + step)),
        foldAngle: 90, foldStage: STAGES.tuck, foldFollow: 'tuck', side: 'inside',
    });

    // Half side walls. The back pair carries the small relief arc where the lid
    // hinge corner meets the dust flap (r 0.65 paper / 1.2 corrugated); the left
    // pair the corner relief arcs where divider, lining and gusset meet
    // (r 0.5, centre 0.3 past the base edge, at t <= 1; r 1, centre 0.7, at F t=1.2).
    const hingeR = m(0.65, 1.2);
    const hingeEnd = hingeR + Math.sqrt(Math.max(0, hingeR * hingeR - a * a)); // 1.065 / 1.863
    const reliefR = 0.5 + 0.5 * beyond;
    const reliefC = 0.3 + 0.4 * beyond;
    const reliefDx = Math.sqrt(reliefR * reliefR - reliefC * reliefC); // 0.4 / 0.714
    const reliefEnd = reliefR - reliefC; // fold stops 0.2 / 0.3 short of the base edge
    const relief = (cx: number, cy: number, a0: number, a1: number) =>
        arcPoints(pt(cx, cy), reliefR, a0, a1, 8).slice(1, -1);
    add({
        id: 'side-back-left', name: 'Left Side Wall (back half)', parentId: 'back',
        polygon: [
            pt(x2, ySideTop), pt(x3 - hingeEnd, ySideTop),
            ...arcPoints(pt(x3 - hingeR, yLidBot), hingeR, Math.atan2(a, -(hingeEnd - hingeR)), 0, 8).slice(1),
            pt(x3, yBaseTop), pt(x2 + reliefDx, yBaseTop),
            ...relief(x2, yBaseTop + reliefC, Math.atan2(-reliefC, reliefDx), -Math.PI / 2),
            pt(x2, yBaseTop - reliefEnd),
        ],
        hinge: hinge(pt(x3, yLidBot), pt(x3, yBaseTop)),
        foldAngle: 90, foldStage: STAGES.side, side: 'outside',
    });
    add({
        id: 'side-front-left', name: 'Left Side Wall (front half)', parentId: 'front',
        polygon: [
            pt(x2, yBaseBot + reliefEnd),
            ...relief(x2, yBaseBot - reliefC, Math.PI / 2, Math.atan2(reliefC, reliefDx)),
            pt(x2 + reliefDx, yBaseBot), pt(x3, yBaseBot), pt(x3, yFrontBot), pt(x2, yFrontBot),
        ],
        hinge: hinge(pt(x3, yBaseBot), pt(x3, yFrontBot)),
        foldAngle: 90, foldStage: STAGES.side, side: 'outside',
    });
    add({
        id: 'side-back-right', name: 'Right Side Wall (back half)', parentId: 'back',
        polygon: [
            pt(x4, yLidBot),
            ...arcPoints(pt(x4 + hingeR, yLidBot), hingeR, Math.PI, Math.atan2(a, hingeEnd - hingeR), 8).slice(1),
            pt(x5, ySideTop), pt(x5, yBaseTop), pt(x4, yBaseTop),
        ],
        hinge: hinge(pt(x4, yLidBot), pt(x4, yBaseTop)),
        foldAngle: 90, foldStage: STAGES.side, side: 'outside',
    });
    add({
        id: 'side-front-right', name: 'Right Side Wall (front half)', parentId: 'front',
        polygon: rect(x4, yBaseBot, x5 - x4, D - a),
        hinge: hinge(pt(x4, yBaseBot), pt(x4, yFrontBot)),
        foldAngle: 90, foldStage: STAGES.side, side: 'outside',
    });

    // Shaped dust flaps on the half sides: r16 rounded tip, shoulders 3.5 mm
    // paper / 4 mm corrugated. The lid pair is shorter (F - 3.316) than the
    // base pair (F). Arc centres/shoulders are the DXF points, m()-interpolated.
    const dustR = 16;
    const shoulder = m(3.5, 4);
    const notch = m(0.3, 1);
    const notchShoulder = m(3.3, 4);
    const topTipY = ySideTop - (F - 3.316);
    const topArcY = ySideTop - (F - 19.316);
    const topSideY = ySideTop - (F - 15.717);
    const botTipY = yFrontBot + F;
    const botArcY = yFrontBot + F - dustR;
    const botSideY = yFrontBot + F - 15.717;
    add({
        id: 'dust-back-left', name: 'Dust Flap (back left)', parentId: 'side-back-left',
        polygon: [
            pt(x2, ySideTop), pt(x2 + shoulder, ySideTop - shoulder), pt(x2 + m(4.222, 4.719), topSideY),
            ...arcPoints(pt(x2 + m(19.812, 20.309), topArcY), dustR, Math.atan2(topSideY - topArcY, m(4.222, 4.719) - m(19.812, 20.309)), -Math.PI / 2, 16).slice(1),
            pt(x3 - m(19.497, 19.997), topTipY),
            ...arcPoints(pt(x3 - m(19.497, 19.997), topArcY), dustR, -Math.PI / 2, Math.atan2(-0.283, 15.997), 16).slice(1),
            pt(x3 - shoulder, ySideTop - shoulder), pt(x3 - hingeEnd, ySideTop),
        ],
        hinge: hinge(pt(x2, ySideTop), pt(x3 - hingeEnd, ySideTop)),
        foldAngle: 90, foldStage: STAGES.dust, side: 'inside',
    });
    add({
        id: 'dust-back-right', name: 'Dust Flap (back right)', parentId: 'side-back-right',
        polygon: [
            pt(x4 + hingeEnd, ySideTop), pt(x4 + m(4.15, 5.2), ySideTop - shoulder), pt(x4 + m(4.872, 5.919), topSideY),
            ...arcPoints(pt(x4 + m(20.462, 21.509), topArcY), dustR, Math.atan2(topSideY - topArcY, m(4.872, 5.919) - m(20.462, 21.509)), -Math.PI / 2, 16).slice(1),
            pt(x5 - m(19.497, 19.997), topTipY),
            ...arcPoints(pt(x5 - m(19.497, 19.997), topArcY), dustR, -Math.PI / 2, Math.atan2(-0.283, 15.997), 16).slice(1),
            pt(x5 - shoulder, ySideTop - shoulder), pt(x5, ySideTop),
        ],
        hinge: hinge(pt(x4 + hingeEnd, ySideTop), pt(x5, ySideTop)),
        foldAngle: 90, foldStage: STAGES.dust, side: 'inside',
    });
    add({
        id: 'dust-front-left', name: 'Dust Flap (front left)', parentId: 'side-front-left',
        polygon: [
            pt(x2, yFrontBot), pt(x2 + shoulder, yFrontBot + shoulder), pt(x2 + m(4.222, 4.719), botSideY),
            ...arcPoints(pt(x2 + m(20.219, 20.717), botArcY), dustR, Math.atan2(botSideY - botArcY, m(4.222, 4.719) - m(20.219, 20.717)), Math.PI / 2, 16).slice(1),
            pt(x3 - m(27.801, 28.501), botTipY),
            ...arcPoints(pt(x3 - m(27.801, 28.501), botArcY), dustR, Math.PI / 2, Math.atan2(3.599, 15.59), 16).slice(1),
            pt(x3 - notchShoulder, yFrontBot + 9), pt(x3 - notch, yFrontBot + 6), pt(x3 - notch, yFrontBot), pt(x3, yFrontBot),
        ],
        hinge: hinge(pt(x2, yFrontBot), pt(x3 - notch, yFrontBot)),
        foldAngle: 90, foldStage: STAGES.dust, side: 'inside',
    });
    add({
        id: 'dust-front-right', name: 'Dust Flap (front right)', parentId: 'side-front-right',
        polygon: [
            pt(x4, yFrontBot), pt(x4 + notch, yFrontBot), pt(x4 + notch, yFrontBot + 6),
            pt(x4 + notchShoulder, yFrontBot + 9), pt(x4 + m(12.211, 12.911), yFrontBot + F - 12.401),
            ...arcPoints(pt(x4 + m(27.801, 28.501), botArcY), dustR, Math.atan2(3.599, -15.59), Math.PI / 2, 16).slice(1),
            pt(x5 - m(19.719, 19.717), botTipY),
            ...arcPoints(pt(x5 - m(19.719, 19.717), botArcY), dustR, Math.PI / 2, Math.atan2(0.283, 15.997), 16).slice(1),
            pt(x5 - 3, yFrontBot + shoulder), pt(x5, yFrontBot),
        ],
        hinge: hinge(pt(x4 + notch, yFrontBot), pt(x5, yFrontBot)),
        foldAngle: 90, foldStage: STAGES.dust, side: 'inside',
    });

    // Double divider hinged on the left half sides, glue flap to the right side.
    // Chamfered glue ends drop G * tan(15 deg) = 4.287 mm at G = 16.
    const chamfer = G * Math.tan(Math.PI / 12);
    const divider = (id: string, name: string, parentId: string, y0: number, y1: number, backHalf: boolean): Panel => ({
        id, name, parentId,
        polygon: backHalf ? [
            pt(x1, y0), pt(x2, y0), pt(x2, y1 - reliefEnd),
            ...arcPoints(pt(x2, y1 + reliefC), reliefR, -Math.PI / 2, Math.atan2(-reliefC, -reliefDx), 8).slice(1),
            pt(x1, y1),
        ] : [
            pt(x1, y1), pt(x2, y1), pt(x2, y0 + reliefEnd),
            ...arcPoints(pt(x2, y0 - reliefC), reliefR, Math.PI / 2, Math.atan2(reliefC, -reliefDx), 8).slice(1),
            pt(x1, y0),
        ],
        hinge: backHalf ? hinge(pt(x2, y0), pt(x2, y1 - reliefEnd)) : hinge(pt(x2, y0 + reliefEnd), pt(x2, y1)),
        ...(backHalf ? {} : { creases: [{ a: pt(x1, y0), b: pt(x2 - reliefDx, y0) }] }),
        foldAngle: 90, foldStage: STAGES.divider, side: 'inside', stackLayer: backHalf ? 1 : 2,
    });
    add(divider('divider-back', 'Divider (back)', 'side-back-left', ySideTop, yBaseTop, true));
    add(divider('divider-front', 'Divider (front)', 'side-front-left', yBaseBot, yFrontBot, false));
    const glue = (id: string, parentId: string, y0: number, y1: number): Panel => ({
        id, name: 'Glue Flap', parentId,
        polygon: [pt(x1, y0), pt(0, y0 + chamfer), pt(0, y1 - chamfer), pt(x1, y1)],
        hinge: hinge(pt(x1, y0), pt(x1, y1)),
        foldAngle: 90, foldStage: STAGES.glue, side: 'inside',
    });
    add(glue('divider-back-glue', 'divider-back', ySideTop, yBaseTop));
    add(glue('divider-front-glue', 'divider-front', yBaseBot, yFrontBot));

    // Floor lining between the dividers: V notch on the glue side, diamond cut on
    // the gusset side, centre crease. It folds down onto the base floor.
    add({
        id: 'lining-back', name: 'Floor Lining (back)', parentId: 'divider-back',
        polygon: [pt(x1, yBaseTop), pt(x2 - reliefDx, yBaseTop), pt(x2 - 12, yMid), pt(x1 + 12, yMid)],
        hinge: hinge(pt(x1, yBaseTop), pt(x2 - reliefDx, yBaseTop)),
        foldAngle: 90, foldStage: STAGES.lining, side: 'inside', stackLayer: 1,
    });
    add({
        id: 'lining-front', name: 'Floor Lining (front)', parentId: 'lining-back',
        polygon: [pt(x1 + 12, yMid), pt(x2 - 12, yMid), pt(x2 - reliefDx, yBaseBot), pt(x1, yBaseBot)],
        hinge: hinge(pt(x1 + 12, yMid), pt(x2 - 12, yMid)),
        foldAngle: 180, foldStage: STAGES.liningFold, side: 'inside', stackLayer: 2,
    });

    // Diagonal bottom gussets beside the base: a middle panel hinged to the base
    // side, with a triangle above and below folding on the 45 deg creases. The
    // outer edge is the diamond cut (left, against the lining) / V cut (right).
    const diag = W / 2 - m(15.564, 15.885) - 0.236 * beyond; // 44.436 paper / 44.115 N / 43.879 F at W = 120
    const gusset = (sideName: 'left' | 'right') => {
        const left = sideName === 'left';
        const innerX = left ? x3 : x4;
        const diagX = innerX + (left ? -diag : diag);
        const tipX = left ? x2 + m(19.8, 19.7) : x5 - m(19.3, 18.7);
        const cutTopX = left ? x2 + reliefDx : x5;
        const mid: Panel = {
            id: `gusset-${sideName}`, name: `Bottom Gusset (${sideName})`, parentId: 'base',
            polygon: [
                pt(innerX, yBaseTop), pt(innerX, yBaseBot),
                pt(diagX, yBaseBot - diag), pt(tipX, yMid), pt(diagX, yBaseTop + diag),
            ],
            hinge: hinge(pt(innerX, yBaseTop), pt(innerX, yBaseBot)),
            foldAngle: 180, foldStage: STAGES.gusset, side: 'inside', stackLayer: 0,
        };
        const tri = (half: 'back' | 'front'): Panel => {
            const backHalf = half === 'back';
            const yEdge = backHalf ? yBaseTop : yBaseBot;
            const diagPt = pt(diagX, backHalf ? yBaseTop + diag : yBaseBot - diag);
            return {
                id: `gusset-${sideName}-${half}`, name: `Bottom Gusset (${sideName} ${half})`, parentId: mid.id,
                polygon: [pt(cutTopX, yEdge), pt(innerX, yEdge), diagPt],
                hinge: hinge(pt(innerX, yEdge), diagPt),
                creases: [{ a: pt(cutTopX, yEdge), b: pt(innerX, yEdge) }],
                foldAngle: 180, foldStage: STAGES.gussetFold, side: 'inside', stackLayer: 1,
            };
        };
        add(mid);
        add(tri('back'));
        add(tri('front'));
    };
    gusset('left');
    gusset('right');

    return panels;
}

export function generateSquareLidBase(params: BoxParams): DielineResult {
    const { L, W, D, t } = dims(params);
    const f = resolveFlaps(params);
    const size = (length: number, width: number, depth: number) =>
        ({ length: round(length), width: round(width), depth: round(depth) });
    const result = buildDielineResult(squareLidBasePanels(params), {
        bleed: f.bleed,
        bleedIncludesGlue: true, // Pacdora DXF bleed wraps the divider glue flaps too
        sizes: {
            inner: size(L - 2 * t, W - 2 * t, D - t),
            knife: size(L, W, D),
            outer: size(L + 2 * t, W + 2 * t, D + t),
            foldOffset: round(t),
        },
    });
    result.dxfBleed = f.bleed > 0;
    return result;
}
