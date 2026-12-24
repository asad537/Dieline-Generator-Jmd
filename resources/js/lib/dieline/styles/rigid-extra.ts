import type { BoxParams, ChipboardPiece, DielineResult, Panel } from '../../../types/design';
import { bounds, pt, translate } from '../geometry';
import { buildDielineResult } from '../result';
import { localRigidDxf } from './rigid-local-dxf';
import { rigidSizes } from './rigid';
import { rectangularDrawerSheets } from './rigidDrawer362011';
import { perfumeDrawerSheets } from './rigidDrawer36201105';
import { squareDrawerPaths as drawerPaths, squareDrawerSheets } from './rigidDrawer36201101';
import { dims } from './parts';

type Pt = ReturnType<typeof pt>;
type XY = [number, number];

const PAPER = { base: 0.7, wall: 0.3 };

const part = (name: string): Panel['part'] => name as Panel['part'];
const DRAWER = part('drawer');
const LINER = part('liner');
const SLEEVE = part('sleeve');
const DRAWER_BOARD = part('drawer-board');
const SLEEVE_BOARD = part('sleeve-board');

const cap = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);
const rectXY = (x: number, y: number, w: number, h: number): XY[] => [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
];

function arc(cx: number, cy: number, r: number, from: number, to: number, steps = 6): XY[] {
    const out: XY[] = [];
    for (let i = 0; i <= steps; i++) {
        const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
        out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
    return out;
}

interface Link {
    parent: string;
    a: XY;
    b: XY;
    fold?: number;
}

function mk(id: string, name: string, kind: Panel['part'], side: Panel['side'], poly: XY[], link?: Link): Panel {
    return {
        id,
        name,
        polygon: poly.map(([x, y]) => pt(x, y)),
        ...(link ? { parentId: link.parent, hinge: { a: pt(link.a[0], link.a[1]), b: pt(link.b[0], link.b[1]) } } : {}),
        foldAngle: link ? (link.fold ?? 90) : 0,
        side,
        part: kind,
    };
}

function mirror(panels: Panel[], axis: 'x' | 'y', c: number, swap: [string, string]): Panel[] {
    const [from, to] = swap;
    const rename = (id: string) => id.replace(from, to);
    const m = (p: Pt): Pt => (axis === 'x' ? pt(2 * c - p.x, p.y) : pt(p.x, 2 * c - p.y));
    return panels.map((p) => ({
        ...p,
        id: rename(p.id),
        name: p.name.replace(cap(from), cap(to)),
        polygon: p.polygon.map(m).reverse(),
        ...(p.parentId ? { parentId: rename(p.parentId) } : {}),
        ...(p.hinge ? { hinge: { a: m(p.hinge.a), b: m(p.hinge.b) } } : {}),
    }));
}

function linerPaperPanels(L: number, W: number): Panel[] {
    return [mk('liner-base', 'Liner Base', LINER, 'inside', rectXY(0, 0, Math.max(0.1, L), Math.max(0.1, W)))];
}

function drawerPaperPanels(L: number, W: number, H: number, board: number, measured = false, turnInTab?: number): Panel[] {
    const Lp = L + PAPER.base;
    const Wp = W + PAPER.base;
    const Hp = H + PAPER.wall;
    // Both measured drawers have a fixed wrap outline. Each additional half mm of
    // material moves the return crease and shortens the tab by that amount.
    const b = measured ? board + 0.5 : board;
    const r = measured ? board - 0.5 : Math.min(1.5, b);
    const inset = measured && board === 3 ? 1 : 0.5;
    const side = measured ? r + inset : 2;
    const corner = measured ? Math.max(2.5, board) : b;
    // Each return panel lines the inside of its wall. The reference cuts it
    // 2 mm shorter than the wall height, with a separate 5 mm floor tip.
    const tab = Math.max(0.1, turnInTab ?? H - (measured ? board : 2));
    const tip = 5;
    // Corner overlap measured from the supplied drawer box dieline.
    const flapW = measured ? 15 : 12;
    const P = (id: string, name: string, poly: XY[], link?: Link) => mk(id, name, DRAWER, 'outside', poly, link);

    const base = P('drawer-base', 'Drawer Base', rectXY(0, 0, Lp, Wp));

    const y0 = Wp + Hp;
    const y1 = y0 + b;
    const topWall = P('drawer-top-wall', 'Drawer Top Wall', rectXY(0, Wp, Lp, Hp), { parent: 'drawer-base', a: [0, Wp], b: [Lp, Wp] });
    const topGap = P(
        'drawer-top-gap',
        'Drawer Top Turn Edge',
        [[0, y0], [Lp, y0], ...arc(Lp - r, y1 - r, r, 0, 90), ...arc(r, y1 - r, r, 90, 180)],
        { parent: 'drawer-top-wall', a: [0, y0], b: [Lp, y0] },
    );
    const topTab = P('drawer-top-tab', 'Drawer Top Turn-in', [[r, y1], [Lp - r, y1], [Lp - r, y1 + tab], [r, y1 + tab]], {
        parent: 'drawer-top-gap',
        a: [r, y1],
        b: [Lp - r, y1],
    });
    // Both mirrored pairs bend back towards the floor under the liner.
    const topTip = P(
        'drawer-top-tip',
        'Drawer Top Turn-in Tip',
        [[r, y1 + tab], [Lp - r, y1 + tab], [Lp - r - tip, y1 + tab + tip], [r + tip, y1 + tab + tip]],
        { parent: 'drawer-top-tab', a: [r, y1 + tab], b: [Lp - r, y1 + tab], fold: -90 },
    );
    const topSet = [topWall, topGap, topTab, topTip];

    const xg = -Hp - b;
    const leftWall = P(
        'drawer-left-wall',
        'Drawer Left Wall',
        [[-Hp, inset], [-0.15 - inset, inset], [-0.15, 0], [0, 0], [0, Wp], [-0.15, Wp], [-0.15 - inset, Wp - inset], [-Hp, Wp - inset]],
        { parent: 'drawer-base', a: [0, 0], b: [0, Wp] },
    );
    const leftGap = P(
        'drawer-left-gap',
        'Drawer Left Turn Edge',
        [[-Hp, inset], [-Hp, Wp - inset], ...arc(xg + r, Wp - side, r, 90, 180), ...arc(xg + r, side, r, 180, 270)],
        { parent: 'drawer-left-wall', a: [-Hp, inset], b: [-Hp, Wp - inset] },
    );
    const leftTab = P('drawer-left-tab', 'Drawer Left Turn-in', [[xg, side], [xg, Wp - side], [xg - tab, Wp - side], [xg - tab, side]], {
        parent: 'drawer-left-gap',
        a: [xg, side],
        b: [xg, Wp - side],
    });
    const leftTip = P(
        'drawer-left-tip',
        'Drawer Left Turn-in Tip',
        [[xg - tab, side], [xg - tab, Wp - side], [xg - tab - tip, Wp - side - tip], [xg - tab - tip, side + tip]],
        { parent: 'drawer-left-tab', a: [xg - tab, side], b: [xg - tab, Wp - side], fold: -90 },
    );
    const leftSet = [leftWall, leftGap, leftTab, leftTip];

    const flapMain = P(
        'drawer-flap-top-left',
        'Drawer Corner Flap Top Left',
        [[-0.15, Wp], [-0.15 - corner, Wp + corner], [-flapW, Wp + corner], [-flapW, y0], [0, y0], [0, Wp]],
        { parent: 'drawer-top-wall', a: [0, Wp], b: [0, y0] },
    );
    const flapWedge = P(
        'drawer-flap-top-left-wedge',
        'Drawer Corner Flap Top Left Wedge',
        [[-flapW, y0], [0, y0], [0, y0 + inset], [measured ? -board : -2, y0 + (measured ? board : 2)]],
        { parent: 'drawer-flap-top-left', a: [-flapW, y0], b: [0, y0] },
    );
    const flapTL = [flapMain, flapWedge];
    const flapTR = mirror(flapTL, 'x', Lp / 2, ['left', 'right']);
    const flapBL = mirror(flapTL, 'y', Wp / 2, ['top', 'bottom']);
    const flapBR = mirror(flapTR, 'y', Wp / 2, ['top', 'bottom']);

    return [
        base,
        ...topSet,
        ...mirror(topSet, 'y', Wp / 2, ['top', 'bottom']),
        ...leftSet,
        ...mirror(leftSet, 'x', Lp / 2, ['left', 'right']),
        ...flapTL,
        ...flapTR,
        ...flapBL,
        ...flapBR,
    ];
}

// Only the measured 362011 and 36201101 presets use this tooling.
// The sleeve shoulders, tooth pitch and short side slots differ.
type SleeveTooling = { shoulder: number; pitch: number; slot: number };

function sleevePaperPanels(L: number, W: number, H: number, board: number, clearance: number, turnIn: number, tooling?: SleeveTooling, flaps?: { glue?: number; tuck?: number }): Panel[] {
    const measured = !!tooling;
    // Reference pattern allowances include a 2.5 mm board and 1.5 mm clearance.
    // Retain its paper offsets while changing its fit with the selected materials.
    const boardAdjustment = 2 * (board - (measured ? 2 : 2.5));
    const clearanceAdjustment = clearance - 1.5;
    const Ws = L + 3.6 + clearanceAdjustment + (measured ? board - 2 : 0);
    // Limit the paper overlaps on taller boxes, matching the proportions in
    // the supplied reference sizes while retaining the 25 mm DXF dimensions.
    const tabScale = Math.min(Math.SQRT2, Math.sqrt(H / 25));
    const f = [W + 6.3 + boardAdjustment + clearanceAdjustment, H + 6.3 + boardAdjustment + clearanceAdjustment, W + 6.3 + boardAdjustment + clearanceAdjustment, H + 6.9 + boardAdjustment + clearanceAdjustment];
    // On narrow sleeves reserve the middle half of the face between mitres.
    const shoulderScale = Math.min(2, H / 25, f[0] / 40);
    const ys = [0, f[0], f[0] + f[1], f[0] + f[1] + f[2], f[0] + f[1] + f[2] + f[3]];
    const b = measured ? board + 0.5 : board;
    const xt = Ws + b;
    // Keep the relief at the fold independent of the tab's reach.
    const tabRadius = measured ? board : Math.min(2, 2 * tabScale);
    const tabRootX = xt + tabRadius;
    const tabEndX = xt + (flaps?.glue ?? (measured ? 20 : 15 * tabScale));
    const sideDepth = tooling?.shoulder ?? 10 * shoulderScale;
    const wingW = H + 5.3 + boardAdjustment + clearanceAdjustment;
    const leftCorner = measured ? 0.5 : 0.5 * shoulderScale;
    const leftTransition = measured ? Math.SQRT1_2 / 2 : 0.354 * shoulderScale;
    const relief = measured ? Math.max(board, 2.5) : 2.5 * shoulderScale;
    const leftStep = measured ? relief - Math.SQRT1_2 + 0.5 : 2.293 * shoulderScale;
    const leftShoulder = measured ? sideDepth + Math.SQRT1_2 - 0.5 : 10.207 * shoulderScale;
    const wingInset = measured ? 0.5 : 0.7 * shoulderScale;
    // The top overlap spans both board edges plus the requested turn-in.
    const topFlapH = flaps?.tuck ?? (measured ? 20 : Math.max(0.1, turnIn + 2 * board));
    const topFlapDx = measured ? 3.52654 : Math.min(2.76, Ws / 4);
    const P = (id: string, name: string, poly: XY[], link?: Link) => mk(id, name, SLEEVE, 'outside', poly, link);
    const panels: Panel[] = [];

    for (let i = 0; i < 4; i++) {
        panels.push(
            P(
                `sleeve-face-${i + 1}`,
                `Sleeve Face ${i + 1}`,
                rectXY(0, ys[i], Ws, f[i]),
                i === 0 ? undefined : { parent: `sleeve-face-${i}`, a: [0, ys[i]], b: [Ws, ys[i]] },
            ),
        );
    }

    for (let i = 0; i < 4; i++) {
        const ya = ys[i];
        const yb = ys[i + 1];
        panels.push(
            {
                ...P(`sleeve-gap-${i + 1}`, `Sleeve Turn Edge ${i + 1}`, rectXY(Ws, ya, b, yb - ya), {
                    parent: `sleeve-face-${i + 1}`,
                    a: [Ws, ya],
                    b: [Ws, yb],
                }),
                bends: [
                    ...(i > 0 ? [{ a: pt(Ws, ya), b: pt(xt, ya) }] : []),
                    ...(i < 3 ? [{ a: pt(Ws, yb), b: pt(xt, yb) }] : []),
                ],
            },
            P(
                `sleeve-tab-${i + 1}`,
                `Sleeve Glue Tab ${i + 1}`,
                [
                    ...arc(tabRootX, ya, tabRadius, 180, 90, 4),
                    [tabEndX, ya + tabRadius],
                    [tabEndX, yb - tabRadius],
                    [tabRootX, yb - tabRadius],
                    ...arc(tabRootX, yb, tabRadius, 270, 180, 4),
                ],
                { parent: `sleeve-gap-${i + 1}`, a: [xt, ya], b: [xt, yb] },
            ),
        );
    }

    const y1 = ys[1];
    const y2 = ys[2];
    const y3 = ys[3];
    const y4 = ys[4];

    panels.push(
        P(
            'sleeve-left-1',
            'Sleeve Left Upper Shoulder',
            [
                [0, 0],
                [0, y1],
                [-leftCorner + leftTransition, y1 - leftTransition],
                [-sideDepth, y1 - leftShoulder],
                [-sideDepth, sideDepth],
            ],
            { parent: 'sleeve-face-1', a: [0, 0], b: [0, y1] },
        ),
        P(
            'sleeve-left-2',
            'Sleeve Left Upper Notched Section',
            [
                [0, y1],
                [0, y2],
                [-leftCorner + leftTransition, measured ? y2 - leftTransition : y2 + wingInset],
                [-leftStep, y2 - relief],
                [-sideDepth, y2 - relief],
                [-sideDepth, y1 + leftShoulder],
                [-leftCorner + leftTransition, y1 + leftTransition],
            ],
            { parent: 'sleeve-face-2', a: [0, y1], b: [0, y2] },
        ),
        P(
            'sleeve-wing',
            'Sleeve Side Wing',
            [
                [0, y2],
                [0, y3],
                [-leftCorner + leftTransition, y3 + leftTransition],
                [-leftCorner, y3 - leftCorner],
                [-wingW, y3 - leftCorner],
                [-wingW, y2 + wingInset],
                [-leftCorner + leftTransition, y2 + wingInset],
            ],
            { parent: 'sleeve-face-3', a: [0, y2], b: [0, y3] },
        ),
        P(
            'sleeve-left-4',
            'Sleeve Left Lower Shoulder',
            [
                [0, y3],
                [0, y4],
                [-sideDepth, y4 - sideDepth],
                [-sideDepth, y3 + relief],
                [-leftStep, y3 + relief],
                [-leftCorner + leftTransition, y3 + leftTransition],
            ],
            { parent: 'sleeve-face-4', a: [0, y3], b: [0, y4] },
        ),
        P(
            'sleeve-top-flap',
            'Sleeve Top Flap',
            [
                [0, 0],
                [topFlapDx, -topFlapH],
                [Ws - topFlapDx, -topFlapH],
                [Ws, 0],
            ],
            { parent: 'sleeve-face-1', a: [0, 0], b: [Ws, 0] },
        ),
    );

    return panels;
}

function drawerBoardPanels(L: number, W: number, H: number, measuredBoard?: number): Panel[] {
    const P = (id: string, name: string, poly: XY[], link?: Link) => mk(id, name, DRAWER_BOARD, 'outside', poly, link);

    const mapX = (x: number): number => {
        if (x <= 25) return (x / 25) * H;
        if (x <= 125) return H + ((x - 25) / 100) * L;
        return H + L + ((x - 125) / 25) * H;
    };

    const mapY = (y: number): number => {
        if (y <= 25) return (y / 25) * H;
        if (y <= 125) return H + ((y - 25) / 100) * W;
        return H + W + ((y - 125) / 25) * H;
    };

    const mapPoint = ([x, y]: XY): XY => [mapX(x), mapY(y)];
    const baseId = 'board-backdrop';
    const hinge = (a: XY, b: XY): Link => ({ parent: baseId, a: mapPoint(a), b: mapPoint(b) });

    const lerp = (a: XY, b: XY, t: number): XY => [
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
    ];

    // Approximate the reference's short outer cuts and bridges in millimetres.
    const tick = measuredBoard === 1.5 ? 3 : 4;
    const H_GAP: [number, number] = [tick, measuredBoard ? 2 * tick : 6];
    const V_GAP = H_GAP;

    // Backdrop: whole chamfered board. Gives the fill/label on every flap and the solid outer border.
    const backdrop = P(
        'board-backdrop',
        'Drawer Board',
        ([
            [12.5, 0],
            [137.5, 0],
            [150, 12.5],
            [150, 137.5],
            [137.5, 150],
            [12.5, 150],
            [0, 137.5],
            [0, 12.5],
        ] satisfies XY[]).map(mapPoint),
    );

    const foldTop = P('board-flap-top', 'Drawer Board Top Flap', ([[25, 25], [125, 25]] satisfies XY[]).map(mapPoint), hinge([25, 25], [125, 25]));
    const foldRight = P('board-flap-right', 'Drawer Board Right Flap', ([[125, 25], [125, 125]] satisfies XY[]).map(mapPoint), hinge([125, 25], [125, 125]));
    const foldBottom = P('board-flap-bottom', 'Drawer Board Bottom Flap', ([[25, 125], [125, 125]] satisfies XY[]).map(mapPoint), hinge([25, 125], [125, 125]));
    const foldLeft = P('board-flap-left', 'Drawer Board Left Flap', ([[25, 25], [25, 125]] satisfies XY[]).map(mapPoint), hinge([25, 25], [25, 125]));

    const cutLines: { line: [XY, XY]; gap: [number, number] }[] = [
        { line: [[0, 25], [25, 25]], gap: H_GAP },
        { line: [[150, 25], [125, 25]], gap: H_GAP },
        { line: [[0, 125], [25, 125]], gap: H_GAP },
        { line: [[150, 125], [125, 125]], gap: H_GAP },
        { line: [[25, 0], [25, 25]], gap: V_GAP },
        { line: [[125, 0], [125, 25]], gap: V_GAP },
        { line: [[25, 150], [25, 125]], gap: V_GAP },
        { line: [[125, 150], [125, 125]], gap: V_GAP },
    ];

    const cutSegments: [XY, XY][] = cutLines.flatMap(({ line: [outerPoint, innerPoint], gap: [gs, ge] }) => {
        const outer = mapPoint(outerPoint);
        const inner = mapPoint(innerPoint);
        const len = Math.hypot(inner[0] - outer[0], inner[1] - outer[1]);
        // Scale down only for walls too short to fit the fixed bridge.
        const scale = Math.min(1, len / (ge + 0.01));
        return [
            [outer, lerp(outer, inner, gs * scale / len)] as [XY, XY],
            [lerp(outer, inner, ge * scale / len), inner] as [XY, XY],
        ];
    });

    const lines = cutSegments.map(([a, b], index) =>
        P(`board-line-${index + 1}`, `Drawer Board Line ${index + 1}`, [a, b]),
    );

    // Backdrop first so the base, folds and cut lines draw on top of it.
    return [backdrop, foldTop, foldRight, foldBottom, foldLeft, ...lines];
}
/**
 * Sleeve board geometry matched to the supplied AI/DXF reference.
 * The top and bottom edges have two 2 mm-deep notches at 20-40 mm and 60-80 mm
 * across the 103 mm reference strip; their positions scale with the strip width.
 * The bottom notches face inward, matching the DXF outline.
 */
function sleeveBoardPanels(L: number, W: number, H: number, board: number, clearance: number, tooling?: SleeveTooling): Panel[] {
    const measured = !!tooling;
    const boardAdjustment = 2 * (board - (measured ? 2 : 2.5));
    const clearanceAdjustment = clearance - 1.5;
    const mainW = measured ? L + board + 1 : L + 2.9 + clearanceAdjustment;
    const faceH = W + (measured ? 6 : 5.9) + boardAdjustment + clearanceAdjustment;
    const sideH = H + 6 + boardAdjustment + clearanceAdjustment;
    const y1 = faceH;
    const y2 = faceH + sideH;
    const y3 = 2 * faceH + sideH;
    const total = 2 * faceH + 2 * sideH;
    const e = measured ? board : 2; // depth of every notch and indent
    const half = measured ? W / 4 : (W / 2 - 0.1) / 2; // half length of the face indents (49.9 at W = 100)
    const ins = tooling ? (sideH - tooling.slot) / 2 : Math.min(9, sideH / 3); // keep the indent inside short side panels

    const referenceStripWidth = 103;
    const notches: [number, number][] = tooling ? [[tooling.pitch, 2 * tooling.pitch], [3 * tooling.pitch, 4 * tooling.pitch]] : [
        [mainW * (20 / referenceStripWidth), mainW * (40 / referenceStripWidth)],
        [mainW * (60 / referenceStripWidth), mainW * (80 / referenceStripWidth)],
    ];

    // Left edge indents (start, end), top to bottom.
    const ind: [number, number][] = [
        [faceH / 2 - half, faceH / 2 + half],
        [y1 + ins, y2 - ins],
        [y2 + faceH / 2 - half, y2 + faceH / 2 + half],
        [y3 + ins, total - ins],
    ];
    const leftIndent = (i: number): XY[] => [[0, ind[i][1]], [e, ind[i][1]], [e, ind[i][0]], [0, ind[i][0]]];

    const topEdge: XY[] = [[0, 0]];
    for (const [a, b] of notches) topEdge.push([a, 0], [a, e], [b, e], [b, 0]);
    topEdge.push([mainW, 0]);

    // The measured closing edge has two projecting teeth.
    const bottom = measured ? total - e : total;
    const tooth = measured ? total : total - e;
    const bottomEdge: XY[] = [[mainW, bottom]];
    for (const [a, b] of [...notches].reverse()) bottomEdge.push([b, bottom], [b, tooth], [a, tooth], [a, bottom]);
    bottomEdge.push([0, bottom]);

    const face1: XY[] = [...topEdge, [mainW, y1], [0, y1], ...leftIndent(0)];
    const side1: XY[] = [[0, y1], [mainW, y1], [mainW, y2], [0, y2], ...leftIndent(1)];
    const face2: XY[] = [[0, y2], [mainW, y2], [mainW, y3], [0, y3], ...leftIndent(2)];
    const side2: XY[] = [[0, y3], [mainW, y3], ...bottomEdge, ...leftIndent(3)];

    // End piece: second face section, 20 mm left of the strip, same 2 mm steps and a centred tab notch.
    const endW = sideH;
    const ex0 = -(endW + 20);
    const ex1 = ex0 + endW;
    const nA = ex0 + e;
    const nB = ex0 + ins;
    const nC = ex1 - ins;
    const nD = ex1 - e;
    const endOutline: XY[] = [
        [nA, y2 + e], [nB, y2 + e], [nB, y2], [nC, y2], [nC, y2 + e], [nD, y2 + e],
        [nD, ind[2][0]], [ex1, ind[2][0]], [ex1, ind[2][1]], [nD, ind[2][1]],
        [nD, y3 - e], [nC, y3 - e], [nC, y3], [nB, y3], [nB, y3 - e], [nA, y3 - e],
        [nA, ind[2][1]], [ex0, ind[2][1]], [ex0, ind[2][0]], [nA, ind[2][0]],
    ];

    const P = (id: string, name: string, poly: XY[], link?: Link) => mk(id, name, SLEEVE_BOARD, 'outside', poly, link);
    const hinge = (parent: string, y: number): Link => ({ parent, a: [0, y], b: [mainW, y] });

    return [
        P('sboard-face-1', 'Sleeve Board Face 1', face1),
        P('sboard-side-1', 'Sleeve Board Side 1', side1, hinge('sboard-face-1', y1)),
        P('sboard-face-2', 'Sleeve Board Face 2', face2, hinge('sboard-side-1', y2)),
        P('sboard-side-2', 'Sleeve Board Side 2', side2, hinge('sboard-face-2', y3)),
        P('sboard-end', 'Sleeve Board End Piece', endOutline),
    ];
}

function piecesFor(kind: ChipboardPiece['part'], dims: [string, number, number, number][]): ChipboardPiece[] {
    return dims.map(([name, width, height, quantity]) => ({
        part: kind,
        name,
        width: Math.round(width * 10) / 10,
        height: Math.round(height * 10) / 10,
        quantity,
    }));
}

const DRAWER_SHEET_NAMES = ['Drawer · greyboard', 'Drawer · wrapping paper', 'Drawer · liner', 'Sleeve · greyboard', 'Sleeve · wrapping paper'];

/** Layout drawer components as two organized rows matching the magnetic-box sheet. */
function layoutRigidDrawer(groups: Panel[][]): { panels: Panel[]; labels: { text: string; x: number; y: number; width: number }[] } {
    const gapX = 56;
    const gapY = 56;
    const boxes = groups.map((group) => bounds(group.map((panel) => panel.polygon)));
    const widths = [0, 0, 0];
    const heights = [0, 0];
    boxes.forEach((box, index) => {
        const col = index < 3 ? index : index - 3;
        const row = index < 3 ? 0 : 1;
        widths[col] = Math.max(widths[col], box.width);
        heights[row] = Math.max(heights[row], box.height);
    });
    const xs = [0, widths[0] + gapX, widths[0] + gapX + widths[1] + gapX];
    const ys = [0, heights[0] + gapY];
    const panels: Panel[] = [];
    const labels: { text: string; x: number; y: number; width: number }[] = [];
    groups.forEach((group, index) => {
        const col = index < 3 ? index : index - 3;
        const row = index < 3 ? 0 : 1;
        const box = boxes[index];
        const dx = xs[col] - box.minX;
        const dy = ys[row] - box.minY;
        panels.push(...group.map((panel) => ({
            ...panel,
            polygon: translate(panel.polygon, dx, dy),
            hinge: panel.hinge ? { a: pt(panel.hinge.a.x + dx, panel.hinge.a.y + dy), b: pt(panel.hinge.b.x + dx, panel.hinge.b.y + dy) } : undefined,
            bends: panel.bends?.map(({ a, b }) => ({ a: pt(a.x + dx, a.y + dy), b: pt(b.x + dx, b.y + dy) })),
        })));
        labels.push({ text: DRAWER_SHEET_NAMES[index], x: xs[col], y: ys[row] - 8, width: box.width });
    });
    return { panels, labels };
}

export function generateRigidDrawer(params: BoxParams): DielineResult {
    const s = rigidSizes(params);
    // The reference drawer board uses the entered manufacture dimensions at its
    // fold lines; adding board thickness here also enlarges every other part.
    const { L, W, D: H } = dims(params);

    const rectangular = rectangularDrawerSheets(params);
    const perfume = perfumeDrawerSheets(params);
    // 36201105 keeps its measured tooling (shoulder 14, notch pitch 34, side
    // slot 18) when resized or re-boarded; only the default drawing is recorded.
    const perfumeProfile = params.rigidCoreProfile === 36201105;
    const sheets = rectangular ?? perfume ?? squareDrawerSheets(params);
    const measured = !!sheets || perfumeProfile;
    const tooling = rectangular ? { shoulder: 15, pitch: 36, slot: 23 }
        : perfumeProfile ? { shoulder: 14, pitch: 34, slot: 18 }
        : measured ? { shoulder: 20, pitch: 42, slot: 30 } : undefined;
    const flapMm = (v: number | undefined) => v === undefined || !Number.isFinite(v) ? undefined : params.unit === 'in' ? v * 25.4 : v;
    const { panels, labels } = layoutRigidDrawer([
        drawerBoardPanels(L, W, H, measured ? s.board : undefined),
        drawerPaperPanels(L, W, H, s.board, measured, perfumeProfile ? flapMm(params.flapSizes?.dust) : undefined),
        linerPaperPanels(L - 2 * s.board - 1, W - 2 * s.board - 1),
        sleeveBoardPanels(L, W, H, s.board, s.clearance, tooling),
        sleevePaperPanels(L, W, H, s.board, s.clearance, s.turnIn, tooling, perfumeProfile ? { glue: flapMm(params.flapSizes?.glue), tuck: flapMm(params.flapSizes?.tuck) } : undefined),
    ]);

    const chipboard: ChipboardPiece[] = [
        ...piecesFor('drawer', [['Drawer board (base, walls, corners)', L + 2 * H, W + 2 * H, 1]]),
        ...piecesFor('sleeve', measured ? [
            ['Sleeve board strip', L + s.board + 1, 2 * (W + H + 4 + 4 * s.board), 1],
            ['Sleeve board end piece', H + 2 + 2 * s.board, W + 2 + 2 * s.board, 1],
        ] : [
            ['Sleeve board strip', L + 2.9 + s.clearance - 1.5, 2 * (W + 5.9 + 2 * (s.board - 2.5) + s.clearance - 1.5) + 2 * (H + 6 + 2 * (s.board - 2.5) + s.clearance - 1.5), 1],
            ['Sleeve board end piece', H + 6 + 2 * (s.board - 2.5) + s.clearance - 1.5, W + 5.9 + 2 * (s.board - 2.5) + s.clearance - 1.5, 1],
        ]),
    ];

    const parts = ['drawer', 'liner', 'sleeve', 'drawer-board', 'sleeve-board'] as never;
    // Continue the wedge slope into the turn-in for bleed only. The small
    // relief between the two cut edges must stay on the cutting plate.
    const bleedPolygon = (panel: Panel) => {
        if (!panel.id.startsWith('drawer-flap-') || !panel.id.endsWith('-wedge')) return panel.polygon;
        if (!panel.hinge) return panel.polygon;
        const { a: outer, b: inner } = panel.hinge;
        const peak = panel.polygon.reduce((a, b) => Math.abs(a.y - outer.y) > Math.abs(b.y - outer.y) ? a : b);
        const x = inner.x + Math.sign(inner.x - outer.x) * 2;
        const y = outer.y + (peak.y - outer.y) * (x - outer.x) / (peak.x - outer.x);
        return [outer, pt(x, inner.y), pt(x, y)];
    };
    const result = { ...buildDielineResult(panels, { parts, combinedSheet: true, sheetLabels: labels, bleedPolygon, ...(perfumeProfile && flapMm(params.flapSizes?.bleed) !== undefined ? { bleed: flapMm(params.flapSizes?.bleed) } : {}) }), chipboard };
    if (sheets) {
        const drawing = drawerPaths(result, sheets);
        return rectangular || perfume ? { ...drawing, drawerOpensRight: true } : drawing;
    }
    const print = localRigidDxf(params);
    if (!print.dxfBleed) return perfumeProfile ? { ...result, drawerOpensRight: true as const } : result;

    // The generic drawer's individual print export needs the same wedge relief
    // as the combined drawing. Other pieces have ordinary margins or bare board.
    const { cutPath, creasePaths, bleedPath } = buildDielineResult(panels.filter(p => p.part === DRAWER), { bleedPolygon });
    return { ...result, ...print, ...(perfumeProfile ? { drawerOpensRight: true as const } : {}), partPaths: { drawer: { cutPath, creasePaths, bleedPath } } };
}
