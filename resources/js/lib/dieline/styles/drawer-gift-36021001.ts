import type { BoxParams, ChipboardPiece, DesignPartKey, DielineResult, Panel, Pt } from '../../../types/design';
import { resolveFlaps } from '../flaps';
import { bounds, polygonsToPath, pt, toMm, translate } from '../geometry';
import { buildDielineResult } from '../result';
import { dims } from './parts';

/**
 * Pacdora 36021001 Drawer Gift Box, from the signed-in DXF downloaded
 * 2026-12-24 at the default 185 x 133 x 100 mm on 2 mm board
 * (fixtures/dielines/drawer-gift-36021001-185x133x100-board-2mm-reference.dxf).
 *
 * Six rigid pieces, stacked as in the DXF: drawer board strip, drawer
 * front board, case board strip, case end board, drawer wrap, case wrap.
 *
 * Construction read from the DXF: the drawer is a board tube 185 mm long
 * whose four panels are depth/width/depth/width (100/133/100/133), closed
 * at the front by a 100 x 133 finger-jointed board and covered by a wrap
 * whose big flap folds over that front board. The case is a shorter board
 * tube (155 mm at defaults, i.e. length - 30, so the drawer front stands
 * proud of the case mouth when shut) whose panels are 6 mm larger each way
 * (106/139/106/139 = size + 2 x board + 2 clearance), closed at the back
 * by a 106 x 139 finger-jointed board under its own wrap.
 *
 * Finger joints: on the strip's end edge each panel is out for a quarter,
 * in (one board deep) for the middle half and out for a quarter, where a
 * quarter is floor(panel / 2) / 2 (25/50/25 on 100, 33/67/33 on 133,
 * 26.5/53/26.5 on 106, 34.5/70/34.5 on 139); the end board protrudes one
 * board in exactly those middle stretches. The strip's two short ends
 * carry seam teeth one board deep at a pitch of strip width / 5,
 * opposite phases at the two ends so they interlock.
 *
 * Wrap: central strip 0.6 mm wider than the board strip, panel rows the
 * board panels with 0.6 mm added after the first, a big end-cover flap
 * (panel - 0.4) on the second row, 15 mm side flaps with mitred ends on
 * the other rows of the same side, a 2.5 mm edge strip plus 20 mm glue
 * flaps (2 mm corner arcs) on the other side, and a 25 mm seam turn-in
 * trapezoid tapering at 10 degrees. The case wrap's mitres on the third
 * and fourth rows are shallower than the drawer's 45 degrees in the DXF
 * (measured ratios below); the drawer wrap's end flap also sits 0.5 mm
 * past its crease where the case wrap's sits 0.5 mm short of it.
 *
 * Only the default size/board is DXF-verified. Other sizes, boards and
 * flap edits follow the same formulas (see the reverse-engineering doc);
 * they are not claimed as Pacdora-measured.
 */
export const DRAWER_GIFT_36021001 = {
    id: 36021001,
    size: [185, 133, 100] as const,
    board: 2,
    /** Case tube length at defaults: the drawer stands 30 mm proud. */
    caseDepth: 155,
    /** Pieces in the order they stack on the sheet, top first (DXF order). */
    parts: ['drawer-board', 'drawer-front-board', 'case-board', 'case-end-board', 'drawer', 'case'] as DesignPartKey[],
    /** Cut size of each piece at defaults, in `parts` order. */
    partSizes: [
        [185, 466],
        [100, 133],
        [155, 490],
        [106, 139],
        [307.7, 492.8],
        [283.7, 516.8],
    ] as const,
};

type XY = [number, number];
type Kind = 'case' | 'drawer';

const arc = (cx: number, cy: number, r: number, fromDeg: number, toDeg: number, steps = 8): XY[] => {
    const out: XY[] = [];
    for (let i = 0; i <= steps; i++) {
        const a = ((fromDeg + ((toDeg - fromDeg) * i) / steps) * Math.PI) / 180;
        out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
    return out;
};

/** A quarter of a finger-jointed panel, as Pacdora cuts it. */
const quarter = (panel: number) => Math.floor(panel / 2) / 2;

interface Link {
    parent: string;
    a: XY;
    b: XY;
    fold?: number;
}

function mk(id: string, name: string, part: DesignPartKey, poly: XY[], link?: Link): Panel {
    return {
        id,
        name,
        polygon: poly.map(([x, y]) => pt(x, y)),
        ...(link ? { parentId: link.parent, hinge: { a: pt(link.a[0], link.a[1]), b: pt(link.b[0], link.b[1]) } } : {}),
        foldAngle: link ? (link.fold ?? 90) : 0,
        side: 'outside',
        part,
    };
}

const rect = (x: number, y: number, w: number, h: number): XY[] => [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
];

/** Seam teeth along a strip's short end, left to right at height `y`, stepping `dir` into the strip. */
function seamTeeth(width: number, y: number, dir: 1 | -1, t: number, phase = 0): XY[] {
    const pitch = width / 5;
    const pts: XY[] = [[0, y]];
    for (let i = 0; i < 5; i++) {
        const recessed = (i + phase) % 2 === 1;
        const x0 = i * pitch;
        const x1 = (i + 1) * pitch;
        if (recessed) pts.push([x0, y + dir * t], [x1, y + dir * t], [x1, y]);
        else pts.push([x1, y]);
    }
    return pts;
}

/**
 * One board tube strip: four panels stacked down the sheet, finger teeth
 * on the end edge (`teeth` side), the other long edge straight, seam
 * teeth on both short ends.
 */
function boardStrip(kind: Kind, part: DesignPartKey, width: number, panels: number[], t: number, teeth: 'left' | 'right'): Panel[] {
    const ys = [0];
    for (const p of panels) ys.push(ys[ys.length - 1] + p);
    const total = ys[4];
    const label = kind === 'case' ? 'Case' : 'Drawer';
    return panels.map((panel, i) => {
        const y0 = ys[i];
        const y1 = ys[i + 1];
        const a = quarter(panel);
        const left: XY[] = teeth === 'left'
            ? [[0, y1], [0, y1 - a], [t, y1 - a], [t, y0 + a], [0, y0 + a], [0, y0]]
            : [[0, y1], [0, y0]];
        const right: XY[] = teeth === 'right'
            ? [[width, y0], [width, y0 + a], [width - t, y0 + a], [width - t, y1 - a], [width, y1 - a], [width, y1]]
            : [[width, y0], [width, y1]];
        const top: XY[] = i === 0 ? seamTeeth(width, 0, 1, t, 1) : [[0, y0], [width, y0]];
        // The two short ends carry opposite seam-tooth phases so they interlock.
        const bottom: XY[] = i === 3 ? seamTeeth(width, total, -1, t).reverse() : [[width, y1], [0, y1]];
        // Trace clockwise from the top-left corner without repeating corners.
        // A recessed seam segment at a corner leaves no spike to the corner:
        // the long edge stops at the recess, as the DXF cuts it.
        const traced: XY[] = [...top, ...right.slice(1), ...bottom.slice(1), ...left.slice(1, -1)];
        const poly = traced.filter(([x, y], index) => {
            const corner = (x === 0 || x === width) && (y === 0 || y === total);
            if (!corner) return true;
            const prev = traced[(index + traced.length - 1) % traced.length];
            const next = traced[(index + 1) % traced.length];
            return !(prev[0] === x && next[0] === x);
        });
        return mk(
            `${kind}-board-face-${i + 1}`,
            `${label} Board Face ${i + 1}`,
            part,
            poly,
            i === 0 ? undefined : { parent: `${kind}-board-face-${i}`, a: [0, y0], b: [width, y0] },
        );
    });
}

/** An end board: protrudes one board in the middle stretch of every edge. */
function endBoard(id: string, name: string, part: DesignPartKey, w: number, h: number, t: number): Panel {
    const a = quarter(w);
    const b = quarter(h);
    const poly: XY[] = [
        [t, t], [a, t], [a, 0], [w - a, 0], [w - a, t], [w - t, t],
        [w - t, b], [w, b], [w, h - b], [w - t, h - b], [w - t, h - t],
        [w - a, h - t], [w - a, h], [a, h], [a, h - t], [t, h - t],
        [t, h - b], [0, h - b], [0, b], [t, b],
    ];
    return mk(id, name, part, poly);
}

type WrapOpts = {
    /** Big end-cover flap width as drawn on this piece. */
    endFlap: number;
    sideFlap: number;
    glue: number;
    turnIn: number;
    bleed: number;
};

/**
 * One wrap sheet. The case wrap has its end-cover flap on the left and
 * glue flaps on the right; the drawer wrap is the mirror image, with the
 * two measured 0.5 mm asymmetries noted in the header.
 */
function wrapSheet(kind: Kind, part: DesignPartKey, stripWidth: number, panels: number[], opts: WrapOpts): { panels: Panel[]; bleed: XY[] } {
    const isCase = kind === 'case';
    const label = isCase ? 'Case' : 'Drawer';
    const central = stripWidth + 0.6;
    const ys = [0, panels[0]];
    for (let i = 1; i < 4; i++) ys.push(ys[i] + panels[i] + 0.6);
    // Central strip creases. Case: end flap | central | edge strip | glue.
    // Drawer: glue | edge strip | central | end flap.
    const cx0 = isCase ? opts.endFlap : opts.glue + 2.5;
    const cx1 = cx0 + central;
    const glueCrease = isCase ? cx1 + 2.5 : cx0 - 2.5;
    const glueEdge = isCase ? glueCrease + opts.glue : glueCrease - opts.glue;
    const endCrease = isCase ? cx0 : cx1;
    const endEdge = isCase ? 0 : cx1 + 0.5 + opts.endFlap;
    const sideEdge = isCase ? cx0 - opts.sideFlap : cx1 + opts.sideFlap;
    const s = isCase ? -1 : 1; // direction from the central strip to the end/side flaps
    const g = -s; // direction to the glue flaps
    const out: Panel[] = [];

    for (let i = 0; i < 4; i++) {
        out.push(mk(
            `${kind}-face-${i + 1}`,
            `${label} Face ${i + 1}`,
            part,
            rect(cx0, ys[i], central, ys[i + 1] - ys[i]),
            i === 0 ? undefined : { parent: `${kind}-face-${i}`, a: [cx0, ys[i]], b: [cx1, ys[i]] },
        ));
        // The 2.5 mm edge strip the glue flaps fold over the board edge on.
        const stripX = isCase ? cx1 : glueCrease;
        out.push(mk(
            `${kind}-edge-${i + 1}`,
            `${label} Edge Strip ${i + 1}`,
            part,
            rect(stripX, ys[i], 2.5, ys[i + 1] - ys[i]),
            { parent: `${kind}-face-${i + 1}`, a: [isCase ? cx1 : cx0, ys[i]], b: [isCase ? cx1 : cx0, ys[i + 1]] },
        ));
        // Glue flap with 2 mm corner arcs at both creases.
        const arcCx = glueCrease + g * 2;
        const gluePoly: XY[] = [
            [glueCrease, ys[i]],
            ...arc(arcCx, ys[i], 2, isCase ? 180 : 0, isCase ? 90 : 90).slice(1),
            [glueEdge, ys[i] + 2],
            [glueEdge, ys[i + 1] - 2],
            [arcCx, ys[i + 1] - 2],
            ...arc(arcCx, ys[i + 1], 2, 270, isCase ? 180 : 360).slice(1),
        ];
        out.push(mk(
            `${kind}-glue-${i + 1}`,
            `${label} Glue Flap ${i + 1}`,
            part,
            gluePoly,
            { parent: `${kind}-edge-${i + 1}`, a: [glueCrease, ys[i]], b: [glueCrease, ys[i + 1]] },
        ));
    }

    // Big end-cover flap on the second row, 0.5 mm clear of both creases.
    const flapRoot = isCase ? cx0 - 0.5 : cx1 + 0.5;
    const endPoly: XY[] = isCase
        ? [
            [0, ys[1] + 0.5],
            [flapRoot, ys[1] + 0.5],
            ...arc(flapRoot, ys[1], 0.5, 90, 0).slice(1),
            [cx0, ys[2]],
            ...arc(flapRoot, ys[2], 0.5, 0, -90).slice(1),
            [0, ys[2] - 0.5],
        ]
        : [
            [endEdge, ys[1] + 0.5],
            [flapRoot, ys[1] + 0.5],
            ...arc(flapRoot, ys[1], 0.5, 90, 180).slice(1),
            [cx1, ys[2]],
            ...arc(flapRoot, ys[2], 0.5, 180, 270).slice(1),
            [endEdge, ys[2] - 0.5],
        ];
    out.push(mk(`${kind}-end-flap`, `${label} End Cover Flap`, part, endPoly, {
        parent: `${kind}-face-2`,
        a: [endCrease, ys[1]],
        b: [endCrease, ys[2]],
    }));

    // Side flaps on the other three rows. The notch where a side flap
    // meets a crease steps 2.5 mm in, then runs at 45 degrees to a 0.5 mm
    // arc on the crease; the long mitres are 45 degrees on the drawer
    // wrap and shallower on the case wrap (DXF ratios).
    const notch = 2.5;
    const arcPt = (y: number, dir: 1 | -1): XY => [endCrease + s * 0.1464, y + dir * 0.3536];
    const notchPt = (y: number, dir: 1 | -1): XY => [endCrease + s * (notch - 0.2071), y + dir * notch];
    const mitre = (row: number, at: 'top' | 'bottom') => {
        // Vertical run of the mitre, from the side edge to the arc point.
        const dx = opts.sideFlap - 0.1464;
        if (!isCase) return dx;
        if (row === 2 && at === 'bottom') return dx * (14.4393 / 14.8536);
        if (row === 3 && at === 'top') return dx * (10.4602 / 14.8536);
        return dx;
    };
    for (const i of [0, 2, 3]) {
        const y0 = ys[i];
        const y1 = ys[i + 1];
        const top: XY[] = i === 0
            ? [[endCrease, y0], [sideEdge, y0 + opts.sideFlap]]
            : [
                [endCrease, y0],
                ...arc(endCrease + s * 0.5, y0, 0.5, isCase ? 0 : 180, isCase ? 45 : 135).slice(1),
                notchPt(y0, 1),
                [sideEdge, y0 + notch],
            ];
        const bottom: XY[] = i === 3
            ? [
                [sideEdge, y1 - (isCase ? opts.sideFlap / Math.SQRT2 : opts.sideFlap)],
                [endCrease, y1],
            ]
            : [
                [sideEdge, y1 - notch],
                notchPt(y1, -1),
                arcPt(y1, -1),
                ...arc(endCrease + s * 0.5, y1, 0.5, isCase ? -45 : 225, isCase ? 0 : 180).slice(1),
            ];
        // Rows 2 and 3 meet at a crease with a long mitre on both sides
        // instead of the 2.5 mm notch: rebuild those ends.
        if (i === 2) {
            bottom.splice(0, bottom.length,
                [sideEdge, y1 - 0.3536 - mitre(2, 'bottom')],
                arcPt(y1, -1),
                ...arc(endCrease + s * 0.5, y1, 0.5, isCase ? -45 : 225, isCase ? 0 : 180).slice(1));
        }
        if (i === 3) {
            top.splice(0, top.length,
                [endCrease, y0],
                ...arc(endCrease + s * 0.5, y0, 0.5, isCase ? 0 : 180, isCase ? 45 : 135).slice(1),
                [sideEdge, y0 + 0.3536 + mitre(3, 'top')]);
        }
        out.push(mk(
            `${kind}-side-flap-${i + 1}`,
            `${label} Side Flap ${i + 1}`,
            part,
            [...top, ...bottom],
            { parent: `${kind}-face-${i + 1}`, a: [endCrease, y0], b: [endCrease, y1] },
        ));
    }

    // Seam turn-in trapezoid below the fourth row, tapering at 10 degrees.
    const taper = opts.turnIn * Math.tan((10 * Math.PI) / 180);
    out.push(mk(
        `${kind}-turnin`,
        `${label} Seam Turn-in`,
        part,
        [[cx0, ys[4]], [cx1, ys[4]], [cx1 - taper, ys[4] + opts.turnIn], [cx0 + taper, ys[4] + opts.turnIn]],
        { parent: `${kind}-face-4`, a: [cx0, ys[4]], b: [cx1, ys[4]] },
    ));

    // Bleed outline, vertex by vertex from the DXF: Pacdora offsets the
    // wrap outline with mitred joins, runs the glue side straight past its
    // crease notches, and cuts the glue-flap arc corners with the two
    // short segments below (2.80/2.18 mm from the glue crease at 3 mm
    // bleed, scaled with the bleed). Diagonal vertices are the offset
    // lines of the flap mitres and turn-in slopes, intersected with the
    // bleed edges.
    const b = opts.bleed;
    const k = b / 3;
    const H = ys[4] + opts.turnIn;
    type Line = { a: number; b: number; c: number };
    const offsetLine = (p: XY, q: XY, hint: XY): Line => {
        const dx = q[0] - p[0];
        const dy = q[1] - p[1];
        const length = Math.hypot(dx, dy) || 1;
        let nx = -dy / length;
        let ny = dx / length;
        if (nx * hint[0] + ny * hint[1] < 0) { nx = -nx; ny = -ny; }
        return { a: nx, b: ny, c: nx * p[0] + ny * p[1] + b };
    };
    const meet = (l: Line, m: Line): XY => {
        const det = l.a * m.b - m.a * l.b;
        return [(l.c * m.b - m.c * l.b) / det, (l.a * m.c - m.a * l.c) / det];
    };
    const atX = (l: Line, x: number): XY => [x, (l.c - l.a * x) / l.b];
    const atY = (l: Line, y: number): XY => [(l.c - l.b * y) / l.a, y];
    const diag0 = offsetLine([endCrease, 0], [sideEdge, opts.sideFlap], [s, -1]);
    const diag2 = offsetLine([sideEdge, ys[3] - 0.3536 - mitre(2, 'bottom')], arcPt(ys[3], -1), [s, 1]);
    const diag3Top = offsetLine(arcPt(ys[3], 1), [sideEdge, ys[3] + 0.3536 + mitre(3, 'top')], [s, -1]);
    const diag3Bottom = offsetLine(
        [sideEdge, ys[4] - (isCase ? opts.sideFlap / Math.SQRT2 : opts.sideFlap)],
        [endCrease, ys[4]],
        [s, 1],
    );
    const slopeLeft = offsetLine([cx0, ys[4]], [cx0 + taper, H], [-1, 0]);
    const slopeRight = offsetLine([cx1, ys[4]], [cx1 - taper, H], [1, 0]);
    const sideBleedX = sideEdge + s * b;
    const glueBleedX = glueEdge + g * b;
    const bleed: XY[] = isCase
        ? [
            [glueCrease + 2.8 * k, -1.09 * k],
            [glueCrease + 2.18 * k, -b],
            atY(diag0, -b),
            atX(diag0, sideBleedX),
            [sideBleedX, ys[1] - (b - 0.5)],
            [-b, ys[1] - (b - 0.5)],
            [-b, ys[2] + (b - 0.5)],
            [sideBleedX, ys[2] + (b - 0.38)],
            atX(diag2, sideBleedX),
            [cx0 - 4.51 * k, ys[3] - 0.24 * k],
            atX(diag3Top, sideBleedX),
            atX(diag3Bottom, sideBleedX),
            meet(diag3Bottom, slopeLeft),
            atY(slopeLeft, H + b),
            atY(slopeRight, H + b),
            atY(slopeRight, ys[4] + b),
            [glueCrease + 2.18 * k, ys[4] + b],
            [glueCrease + 2.8 * k, ys[4] + 1.09 * k],
            [glueBleedX, ys[4] + 0.98 * k],
            [glueBleedX, -0.98 * k],
        ]
        : [
            [glueBleedX, -0.98 * k],
            [glueBleedX, ys[4] + 0.98 * k],
            [glueCrease - 2.8 * k, ys[4] + 1.09 * k],
            [glueCrease - 2.18 * k, ys[4] + b],
            atY(slopeLeft, ys[4] + b),
            atY(slopeLeft, H + b),
            atY(slopeRight, H + b),
            meet(slopeRight, diag3Bottom),
            atX(diag3Bottom, sideBleedX),
            atX(diag3Top, sideBleedX),
            [cx1 + 4.12 * k, ys[3] - 0.09 * k],
            atX(diag2, sideBleedX),
            [sideBleedX, ys[2] + (b - 0.5)],
            [endEdge + b, ys[2] + (b - 0.5)],
            [endEdge + b, ys[1] - (b - 0.5)],
            [sideBleedX, ys[1] - (b - 0.38)],
            atX(diag0, sideBleedX),
            atY(diag0, -b),
            [glueCrease - 2.18 * k, -b],
            [glueCrease - 2.8 * k, -1.09 * k],
        ];
    return { panels: out, bleed };
}

export function generateDrawerGift36021001(params: BoxParams): DielineResult {
    const { L, W, D } = dims(params);
    const board = params.rigid?.boardThickness !== undefined
        ? toMm(params.rigid.boardThickness, params.unit)
        : toMm(params.thickness, params.unit);
    const turnIn = params.rigid?.turnIn !== undefined ? toMm(params.rigid.turnIn, params.unit) : 25;
    const clearance = params.rigid?.lidClearance !== undefined ? toMm(params.rigid.lidClearance, params.unit) : 2;
    const f = resolveFlaps(params);
    const fit = 2 * board + clearance;
    const caseDepth = f.drawerGiftCaseDepth;
    const drawerPanels = [D, W, D, W];
    const casePanels = [D + fit, W + fit, D + fit, W + fit];
    const wrapOpts = (kind: Kind): WrapOpts => ({
        endFlap: kind === 'case' ? f.drawerGiftEndFlap + fit : f.drawerGiftEndFlap - 0.5,
        sideFlap: f.drawerGiftSideFlap,
        glue: f.drawerGiftGlue,
        turnIn,
        bleed: f.bleed,
    });

    const caseWrap = wrapSheet('case', 'case', caseDepth, casePanels, wrapOpts('case'));
    const drawerWrap = wrapSheet('drawer', 'drawer', L, drawerPanels, wrapOpts('drawer'));
    // The formulas above trace each piece from its first row down; the
    // DXF (y up) shows them the other way up, turn-in at the top, stacked
    // drawer board first. Flip every piece so the sheet, the part exports
    // and the DXF all agree edge to edge.
    const flip = (panels: Panel[], bleed?: XY[]) => {
        const h = bounds(panels.map((panel) => panel.polygon)).height;
        return {
            panels: panels.map((panel) => ({
                ...panel,
                polygon: panel.polygon.map((point) => pt(point.x, h - point.y)),
                hinge: panel.hinge
                    ? { a: pt(panel.hinge.a.x, h - panel.hinge.a.y), b: pt(panel.hinge.b.x, h - panel.hinge.b.y) }
                    : undefined,
            })),
            bleed: bleed?.map(([x, y]): XY => [x, h - y]),
        };
    };
    const pieces: { part: DesignPartKey; label: string; panels: Panel[]; bleed?: XY[] }[] = [
        { part: 'drawer-board', label: 'Drawer · greyboard', ...flip(boardStrip('drawer', 'drawer-board', L, drawerPanels, board, 'right')) },
        { part: 'drawer-front-board', label: 'Drawer · front board', ...flip([endBoard('drawer-front-board', 'Drawer Front Board', 'drawer-front-board', D, W, board)]) },
        { part: 'case-board', label: 'Case · greyboard', ...flip(boardStrip('case', 'case-board', caseDepth, casePanels, board, 'left')) },
        { part: 'case-end-board', label: 'Case · end board', ...flip([endBoard('case-end-board', 'Case End Board', 'case-end-board', D + fit, W + fit, board)]) },
        { part: 'drawer', label: 'Drawer · wrapping paper', ...flip(drawerWrap.panels, drawerWrap.bleed) },
        { part: 'case', label: 'Case · wrapping paper', ...flip(caseWrap.panels, caseWrap.bleed) },
    ];

    const bleedMm = f.bleed;
    const partPaths: NonNullable<DielineResult['partPaths']> = {};
    for (const piece of pieces) {
        const single = buildDielineResult(piece.panels, { bleed: 0 });
        partPaths[piece.part] = {
            cutPath: single.cutPath,
            creasePaths: single.creasePaths,
            bleedPath: piece.bleed && bleedMm > 0
                ? polygonsToPath([piece.bleed.map(([x, y]) => pt(x, y))])
                : '',
        };
    }

    // Stack the six pieces down one sheet in DXF order, as Pacdora lays
    // them out, with room between them for the overall dimension arrows.
    const gap = 96;
    const laid: Panel[] = [];
    const labels: { text: string; x: number; y: number; width: number }[] = [];
    const editorStack: NonNullable<DielineResult['editorStack']> = [];
    const bleedPaths: string[] = [];
    let y = 0;
    for (const piece of pieces) {
        const b = bounds(piece.panels.map((p) => p.polygon));
        const dx = -b.minX;
        const dy = y - b.minY;
        for (const panel of piece.panels) {
            laid.push({
                ...panel,
                polygon: translate(panel.polygon, dx, dy),
                hinge: panel.hinge ? { a: pt(panel.hinge.a.x + dx, panel.hinge.a.y + dy), b: pt(panel.hinge.b.x + dx, panel.hinge.b.y + dy) } : undefined,
            });
        }
        if (piece.bleed && bleedMm > 0) {
            bleedPaths.push(polygonsToPath([piece.bleed.map(([px, py]) => pt(px + dx, py + dy))]));
        }
        labels.push({ text: piece.label, x: 0, y: y - 8, width: b.width });
        editorStack.push({ part: piece.part, x: 0, y, width: b.width, height: b.height });
        y += b.height + gap;
    }

    const chipboard: ChipboardPiece[] = [
        { part: 'case-board', name: 'Case board strip', width: caseDepth, height: 2 * (W + D + 2 * fit), quantity: 1 },
        { part: 'case-end-board', name: 'Case end board', width: D + fit, height: W + fit, quantity: 1 },
        { part: 'drawer-board', name: 'Drawer board strip', width: L, height: 2 * (W + D), quantity: 1 },
        { part: 'drawer-front-board', name: 'Drawer front board', width: D, height: W, quantity: 1 },
    ];

    const result = buildDielineResult(laid, {
        parts: [...DRAWER_GIFT_36021001.parts],
        combinedSheet: true,
        sheetLabels: labels,
        bleed: 0,
    });
    return {
        ...result,
        bleed: bleedMm,
        dxfBleed: true,
        bleedPath: bleedPaths.filter(Boolean).join(' '),
        partPaths,
        editorStack,
        chipboard,
    };
}
