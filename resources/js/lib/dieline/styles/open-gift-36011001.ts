import type { BoxParams, ChipboardPiece, DesignPartKey, DielineResult, Panel, Pt } from '../../../types/design';
import { resolveFlaps } from '../flaps';
import { arcPoints, polygonToPath, pt, rect, round } from '../geometry';
import { buildDielineResult } from '../result';
import { dims, hinge } from './parts';
import { sheetGrid } from './sheetGrid';

/**
 * Open gift box (Pacdora 36011001), from its DXF at the default
 * 184 x 104 x 42 mm on 2 mm greyboard (fixture
 * open-gift-36011001-184x104x42-greyboard-2mm-reference.dxf, 2026-12-24).
 *
 * Six sheets, in the DXF's order (bottom to top there):
 * - back-strip: 180.7 x 32.1 wrap strip, two 15 mm faces round a 2.1 groove.
 * - base: the tray's side wrap band — glue 15, walls 104.7 / 184.7 / 104.7,
 *   glue 15; wall height 42.7, a 17.1 turn-in over the rim (notched at every
 *   corner, creased at 15) and 20 mm ears under the floor. Its bleed is the
 *   rectangle round the turn-in and walls only, not the ears.
 * - liner: 186 wide; a peaked flap, the 109 face and a 30 turn-in.
 * - lid: the cover wrap, 234.2 wide — 20 turn-ins round 2.1 grooves and the
 *   190 cover (peaked flap, 109 front, 47 spine, 109 back, chamfered turn-in).
 * - base-board: the tray board cross, floor 184 x 104, walls 42, a 15 mm
 *   magnet hole in the front wall. No bleed (board).
 * - lid-board: the cover board, 190 wide — peaked flap (22 + 21 peak, magnet
 *   hole), 109 front, 47 spine, 109 back. No bleed (board).
 *
 * Wrap sheets carry 3 mm bleed. Board thickness t is editable: the grooves
 * are t + 0.1, the cover is L + 2t + 2 by W + 2t + 1 with a D + 2t + 1 spine,
 * and the band walls carry 0.35t of wrap allowance, so every thickness
 * changes the cut, crease and bleed geometry. Only the default thickness is
 * measured; other thicknesses follow those formulas (unverified live).
 */
export const OPEN_GIFT_PARTS = ['back-strip', 'base', 'liner', 'lid', 'base-board', 'lid-board'] as const;

type Seg = { a: Pt; b: Pt };
const seg = (ax: number, ay: number, bx: number, by: number): Seg => ({ a: pt(ax, ay), b: pt(bx, by) });

export function generateOpenGift36011001(params: BoxParams): DielineResult {
    const { L, W, D } = dims(params);
    const t = params.rigid?.boardThickness !== undefined
        ? (params.unit === 'in' ? params.rigid.boardThickness * 25.4 : params.rigid.boardThickness)
        : dims(params).t;
    const f = resolveFlaps(params);
    const bleed = f.bleed ?? 3;
    const turnIn = f.giftTurnIn ?? 15 + 1.05 * t;
    const ear = f.giftEar ?? 20;
    const flapStraight = f.giftFlap ?? 22;
    const magnetR = f.giftMagnet ?? 7.5;
    const glue = f.glue ?? 15;

    const groove = t + 0.1;
    const coverL = L + 2 * t + 2;
    const face = W + 2 * t + 1;
    const spine = D + 2 * t + 1;
    const peakSlope = 21 / 95;
    const hole = (cx: number, cy: number): Pt[][] => [arcPoints(pt(cx, cy), magnetR, 0, Math.PI * 2, 48)];

    const panel = (part: DesignPartKey, id: string, name: string, polygon: Pt[], more: Partial<Panel> = {}): Panel => ({
        id, name, polygon, foldAngle: 0, side: 'outside', part, ...more,
    });

    /* ---------------------------------------------------------- back strip */
    const stripL = L - 1.65 * t;
    const stripFace = 15;
    const backStrip: Panel[] = [
        panel('back-strip', 'back-strip-groove', 'Back Strip Groove', rect(0, stripFace, stripL, groove)),
        panel('back-strip', 'back-strip-top', 'Back Strip Top', rect(0, 0, stripL, stripFace),
            { parentId: 'back-strip-groove', hinge: hinge(pt(0, stripFace), pt(stripL, stripFace)), foldAngle: 90 }),
        panel('back-strip', 'back-strip-bottom', 'Back Strip Bottom', rect(0, stripFace + groove, stripL, stripFace),
            { parentId: 'back-strip-groove', hinge: hinge(pt(0, stripFace + groove), pt(stripL, stripFace + groove)), foldAngle: 90 }),
    ];

    /* ------------------------------------------------------------- base band */
    const wallH = D + 0.35 * t;
    const segW = [glue, W + 0.35 * t, L + 0.35 * t, W + 0.35 * t, glue];
    const segNames = ['glue-left', 'left', 'front', 'right', 'glue-right'];
    const xs = [0];
    segW.forEach((w) => xs.push(xs[xs.length - 1] + w));
    const bandW = xs[xs.length - 1];
    const earInset = 19.5;
    const base: Panel[] = [];
    segNames.forEach((name, i) => {
        const [x0, x1] = [xs[i], xs[i + 1]];
        const wallId = `base-wall-${name}`;
        const isGlue = i === 0 || i === segNames.length - 1;
        // Turn-in with half the corner notch on each internal side: the slit
        // drops from the top edge to turnIn - 1 at the corner crease.
        const notch = (x: number, dir: 1 | -1): Pt[] => [
            pt(x + dir * 2, 0), pt(x + dir * 2, turnIn - 3), pt(x + dir * 1.325, turnIn - 2.1),
            pt(x + dir * 0.8, turnIn - 1.4),
            // The DXF spline into the slit bottom, sampled as its quadratic Bezier.
            ...[0.25, 0.5, 0.75, 1].map((u) => pt(
                x + dir * (0.8 * (1 - u) ** 2 + 2 * 0.5 * u * (1 - u)),
                turnIn - 1.4 * (1 - u) ** 2 - 2 * u * (1 - u) - u ** 2,
            )),
        ];
        const leftNotch = i > 0 ? notch(x0, 1) : [pt(x0, 0)];
        const rightNotch = i < segNames.length - 1 ? notch(x1, -1).reverse() : [pt(x1, 0)];
        base.push(panel('base', `base-turnin-${name}`, `Base Turn-in ${name}`,
            [...leftNotch, pt(x0, turnIn), pt(x1, turnIn), ...rightNotch],
            {
                parentId: wallId, hinge: hinge(pt(x0, turnIn), pt(x1, turnIn)), foldAngle: 180, side: 'inside',
                creases: [seg(x0 + (i > 0 ? 1.325 : 0), turnIn - 2.1, x1 - (i < segNames.length - 1 ? 1.325 : 0), turnIn - 2.1)],
            }));
        base.push(panel('base', wallId, `Base Wall ${name}`, rect(x0, turnIn, x1 - x0, wallH),
            i === 2 ? {} : {
                parentId: i < 2 ? `base-wall-${segNames[i + 1]}` : `base-wall-${segNames[i - 1]}`,
                hinge: hinge(pt(i < 2 ? x1 : x0, turnIn), pt(i < 2 ? x1 : x0, turnIn + wallH)),
                foldAngle: 90,
            }));
        const earPoly = isGlue
            ? (i === 0
                ? [pt(x0, turnIn + wallH), pt(x1, turnIn + wallH), pt(x1, turnIn + wallH + 0.5), pt(x0, turnIn + wallH + ear - 4.5)]
                : [pt(x0, turnIn + wallH), pt(x1, turnIn + wallH), pt(x1, turnIn + wallH + ear - 4.5), pt(x0, turnIn + wallH + 0.5)])
            : [pt(x0, turnIn + wallH), pt(x1, turnIn + wallH), pt(x1, turnIn + wallH + 0.5), pt(x1 - earInset, turnIn + wallH + ear), pt(x0 + earInset, turnIn + wallH + ear), pt(x0, turnIn + wallH + 0.5)];
        base.push(panel('base', `base-ear-${name}`, `Base Ear ${name}`, earPoly,
            { parentId: wallId, hinge: hinge(pt(x0, turnIn + wallH), pt(x1, turnIn + wallH)), foldAngle: 90, side: 'inside' }));
    });

    /* ---------------------------------------------------------------- liner */
    const linerW = L + t;
    const linerPeak = (linerW / 2) * peakSlope;
    const linerFlap = linerPeak + 18;
    const liner: Panel[] = [
        panel('liner', 'liner-face', 'Liner Face', rect(0, linerFlap, linerW, face)),
        panel('liner', 'liner-flap', 'Liner Flap',
            [pt(0, linerFlap), pt(0, linerPeak), pt(linerW / 2, 0), pt(linerW, linerPeak), pt(linerW, linerFlap)],
            { parentId: 'liner-face', hinge: hinge(pt(0, linerFlap), pt(linerW, linerFlap)), foldAngle: 90 }),
        panel('liner', 'liner-turnin', 'Liner Turn-in', rect(0, linerFlap + face, linerW, 30),
            { parentId: 'liner-face', hinge: hinge(pt(0, linerFlap + face), pt(linerW, linerFlap + face)), foldAngle: 180, side: 'inside' }),
    ];

    /* ------------------------------------------------------------ lid wrap */
    const sideTurnIn = 20;
    const cx0 = sideTurnIn + groove;
    const cx1 = cx0 + coverL;
    const lidW = cx1 + groove + sideTurnIn;
    const midX = lidW / 2;
    // Flap row: the peaked flap reaches flapStraight + 19.725 above its fold
    // at defaults (the wrap overhangs the board flap); shoulders slope at the
    // board peak angle, notched at the centre.
    const lidFlapH = flapStraight + 41.725 + (t - 2) * 0.35;
    const shoulderY = ((midX - 8.634) - (cx0 - 7.895)) * peakSlope;
    const notchY = lidFlapH - 45.151;
    const frontY = lidFlapH;
    const spineY = frontY + face;
    const backY = spineY + spine;
    const backEndY = backY + face;
    const chamfer = 39.493;
    const lid: Panel[] = [];
    const lidFlapPoly: Pt[] = [
        pt(cx0, frontY), pt(cx0, frontY - 22), pt(cx0 - 0.453, frontY - 24.05), pt(cx0 + 0.307, frontY - 25.243),
        pt(cx0 - 7.895, shoulderY), pt(midX - 8.634, 0), pt(midX, notchY), pt(midX + 8.634, 0),
        pt(cx1 + 7.895, shoulderY), pt(cx1 - 0.307, frontY - 25.243), pt(cx1 + 0.453, frontY - 24.05),
        pt(cx1, frontY - 22), pt(cx1, frontY),
    ];
    lid.push(panel('lid', 'lid-back', 'Lid Back',
        [pt(cx0, backY), pt(cx1, backY), pt(cx1, backEndY + 4.707), pt(cx1 - (chamfer - groove - sideTurnIn), backEndY + groove + sideTurnIn),
            pt(cx0 + (chamfer - groove - sideTurnIn), backEndY + groove + sideTurnIn), pt(cx0, backEndY + 4.707)],
        { creases: [seg(cx0, backEndY, cx1, backEndY), seg(cx0, backEndY + groove, cx1, backEndY + groove)] }));
    lid.push(panel('lid', 'lid-spine', 'Lid Spine', rect(cx0, spineY, coverL, spine),
        { parentId: 'lid-back', hinge: hinge(pt(cx0, backY), pt(cx1, backY)), foldAngle: 90 }));
    lid.push(panel('lid', 'lid-front', 'Lid Front', rect(cx0, frontY, coverL, face),
        { parentId: 'lid-spine', hinge: hinge(pt(cx0, spineY), pt(cx1, spineY)), foldAngle: 90 }));
    lid.push(panel('lid', 'lid-flap', 'Lid Flap', lidFlapPoly,
        {
            parentId: 'lid-front', hinge: hinge(pt(cx0, frontY), pt(cx1, frontY)), foldAngle: 90,
            creases: [
                seg(cx0 - 0.453, frontY - 24.05, midX, notchY),
                seg(midX, notchY, cx1 + 0.453, frontY - 24.05),
                seg(midX, notchY, midX, notchY + 2.151),
                seg(cx0, frontY - 22, midX, notchY + 2.151),
                seg(midX, notchY + 2.151, cx1, frontY - 22),
            ],
        }));
    // Side turn-ins and grooves: one strip each side, running the whole
    // cover and into the chamfered bottom turn-in.
    for (const side of ['left', 'right'] as const) {
        const gx0 = side === 'left' ? sideTurnIn : cx1;
        const gx1 = side === 'left' ? cx0 : cx1 + groove;
        const tx0 = side === 'left' ? 0 : cx1 + groove;
        const tx1 = side === 'left' ? sideTurnIn : lidW;
        const top = frontY - 22;
        const groovePoly = side === 'left'
            ? [pt(gx0, top), pt(gx1, top), pt(gx1, backEndY + 4.707), pt(gx0, backEndY + 2.607)]
            : [pt(gx0, top), pt(gx1, top), pt(gx1, backEndY + 2.607), pt(gx0, backEndY + 4.707)];
        const turnPoly = side === 'left'
            ? [pt(tx0, top), pt(tx1, top), pt(tx1, backEndY + 2.607), pt(tx0, backEndY - (chamfer - groove - sideTurnIn))]
            : [pt(tx0, top), pt(tx1, top), pt(tx1, backEndY - (chamfer - groove - sideTurnIn)), pt(tx0, backEndY + 2.607)];
        lid.push(panel('lid', `lid-groove-${side}`, `Lid Groove ${side}`, groovePoly,
            {
                parentId: 'lid-front',
                hinge: hinge(pt(side === 'left' ? gx1 : gx0, top), pt(side === 'left' ? gx1 : gx0, backEndY)),
                foldAngle: 90, side: 'inside',
                creases: [
                    seg(gx0, frontY, gx1, frontY), seg(gx0, spineY, gx1, spineY), seg(gx0, backY, gx1, backY),
                    seg(side === 'left' ? gx0 - 2.607 : gx0, backEndY, side === 'left' ? gx1 : gx1 + 2.607, backEndY),
                    seg(side === 'left' ? gx1 : gx0, backEndY, side === 'left' ? gx1 : gx0, backEndY + 4.707),
                    seg(side === 'left' ? gx0 - 0.507 : gx0, backEndY + groove, side === 'left' ? gx1 : gx1 + 0.507, backEndY + groove),
                ],
                bends: [seg(side === 'left' ? gx0 : gx1, backEndY, side === 'left' ? gx0 : gx1, backEndY + 2.607)],
            }));
        lid.push(panel('lid', `lid-turnin-${side}`, `Lid Turn-in ${side}`, turnPoly,
            {
                parentId: `lid-groove-${side}`,
                hinge: hinge(pt(side === 'left' ? tx1 : tx0, top), pt(side === 'left' ? tx1 : tx0, backEndY)),
                foldAngle: 180, side: 'inside',
                creases: [seg(tx0, frontY, tx1, frontY), seg(tx0, spineY, tx1, spineY), seg(tx0, backY, tx1, backY),
                    seg(side === 'left' ? tx1 : tx0, backEndY, side === 'left' ? tx1 : tx0, backEndY + 2.607)],
            }));
    }

    /* ----------------------------------------------------------- base board */
    const baseBoard: Panel[] = [
        panel('base-board', 'base-board-floor', 'Base Board Floor', rect(D, D, L, W)),
        panel('base-board', 'base-board-back', 'Base Board Back', rect(D, 0, L, D),
            { parentId: 'base-board-floor', hinge: hinge(pt(D, D), pt(D + L, D)), foldAngle: 90 }),
        panel('base-board', 'base-board-front', 'Base Board Front', rect(D, D + W, L, D),
            {
                parentId: 'base-board-floor', hinge: hinge(pt(D, D + W), pt(D + L, D + W)), foldAngle: 90,
                holes: hole(D + L / 2, D + W + D / 2),
            }),
        panel('base-board', 'base-board-left', 'Base Board Left', rect(0, D, D, W),
            { parentId: 'base-board-floor', hinge: hinge(pt(D, D), pt(D, D + W)), foldAngle: 90 }),
        panel('base-board', 'base-board-right', 'Base Board Right', rect(D + L, D, D, W),
            { parentId: 'base-board-floor', hinge: hinge(pt(D + L, D), pt(D + L, D + W)), foldAngle: 90 }),
    ];

    /* ------------------------------------------------------------ lid board */
    const boardPeak = (coverL / 2) * peakSlope;
    const boardFlapH = flapStraight + boardPeak;
    const lidBoard: Panel[] = [
        panel('lid-board', 'lid-board-back', 'Lid Board Back', rect(0, boardFlapH + face + spine, coverL, face)),
        panel('lid-board', 'lid-board-spine', 'Lid Board Spine', rect(0, boardFlapH + face, coverL, spine),
            { parentId: 'lid-board-back', hinge: hinge(pt(0, boardFlapH + face + spine), pt(coverL, boardFlapH + face + spine)), foldAngle: 90 }),
        panel('lid-board', 'lid-board-front', 'Lid Board Front', rect(0, boardFlapH, coverL, face),
            { parentId: 'lid-board-spine', hinge: hinge(pt(0, boardFlapH + face), pt(coverL, boardFlapH + face)), foldAngle: 90 }),
        panel('lid-board', 'lid-board-flap', 'Lid Board Flap',
            [pt(0, boardFlapH), pt(0, boardPeak), pt(coverL / 2, 0), pt(coverL, boardPeak), pt(coverL, boardFlapH)],
            {
                parentId: 'lid-board-front', hinge: hinge(pt(0, boardFlapH), pt(coverL, boardFlapH)), foldAngle: 90,
                holes: hole(coverL / 2, boardFlapH - 17.5),
            }),
    ];

    /* ------------------------------------------------- bleed outlines (DXF) */
    const b = bleed;
    const bleedPolys: Record<string, Pt[]> = {
        'back-strip': rect(-b, -b, stripL + 2 * b, stripFace * 2 + groove + 2 * b),
        // Round the turn-in and walls only; the ears carry no bleed.
        base: rect(-b, -b, bandW + 2 * b, turnIn + wallH + 2 * b),
        liner: [
            pt(-b, linerPeak - b * 0.803), pt(linerW / 2, -b - 0.072), pt(linerW + b, linerPeak - b * 0.803),
            pt(linerW + b, linerFlap + face + 30 + b), pt(-b, linerFlap + face + 30 + b),
        ],
        lid: [
            pt(-b, frontY - 25), pt(cx0 - 10.895, shoulderY - 3), pt(midX - 5.634, -b), pt(midX, notchY - 6),
            pt(midX + 5.634, -b), pt(cx1 + 10.895, shoulderY - 3), pt(lidW + b, frontY - 25),
            pt(lidW + b, backEndY - (chamfer - groove - sideTurnIn) + b), pt(cx1 - (chamfer - groove - sideTurnIn) + b, backEndY + groove + sideTurnIn + b),
            pt(cx0 + (chamfer - groove - sideTurnIn) - b, backEndY + groove + sideTurnIn + b), pt(-b, backEndY - (chamfer - groove - sideTurnIn) + b),
        ],
        'base-board': [],
        'lid-board': [],
    };
    // At the measured default the liner/lid bleed vertices above are the DXF's
    // own (3 mm); other bleed widths scale the offset from the cut outline.
    const groups: [DesignPartKey, string, Panel[]][] = [
        ['back-strip', 'Back strip · wrapping paper', backStrip],
        ['base', 'Tray · wrapping paper', base],
        ['liner', 'Liner · wrapping paper', liner],
        ['lid', 'Cover · wrapping paper', lid],
        ['base-board', 'Tray · greyboard', baseBoard],
        ['lid-board', 'Cover · greyboard', lidBoard],
    ];
    const partPaths: NonNullable<DielineResult['partPaths']> = {};
    for (const [part, , panels] of groups) {
        const local = buildDielineResult(panels, { bleed });
        partPaths[part] = {
            cutPath: local.cutPath,
            creasePaths: local.creasePaths,
            bleedPath: bleedPolys[part].length ? polygonToPath(bleedPolys[part]) : '',
        };
    }
    const { panels, labels } = sheetGrid([
        groups.slice(0, 3).map(([, name, group]) => [name, group] as [string, Panel[]]),
        groups.slice(3).map(([, name, group]) => [name, group] as [string, Panel[]]),
    ]);
    const r = (v: number) => round(v, 3);
    const chipboard: ChipboardPiece[] = [
        { part: 'base-board', name: 'Tray board (one piece, V-grooved)', width: r(L + 2 * D), height: r(W + 2 * D), quantity: 1 },
        { part: 'lid-board', name: 'Cover board (one piece, V-grooved)', width: r(coverL), height: r(boardFlapH + 2 * face + spine), quantity: 1 },
    ];
    return {
        ...buildDielineResult(panels, {
            parts: [...OPEN_GIFT_PARTS],
            combinedSheet: true,
            sheetLabels: labels,
            bleed,
            sizes: {
                inner: { length: L, width: W, depth: D },
                knife: { length: L, width: W, depth: D },
                outer: { length: coverL, width: face, depth: spine },
                foldOffset: 0,
            },
        }),
        partPaths,
        dxfBleed: true,
        chipboard,
    };
}
