import type { BoxParams, ChipboardPiece, DielineResult, Panel, Pt } from '../../../types/design';
import { bounds, pt, rect, round, toMm } from '../geometry';
import { buildDielineResult } from '../result';
import { hinge } from './parts';
import luxurySheets from '../reference/rigid-366010-180-editor.json';
import telescopeSheets from '../reference/rigid-366010-200-editor.json';
import handCreamSheets from '../reference/rigid-36601008-editor.json';
import perfumeSheets from '../reference/rigid-36001004-editor.json';
import { coreProfile, rigidCoreSheets } from './rigidCoreSheets';
import { rigidSizes } from './rigid';
import { sheetGrid } from './sheetGrid';
import reference from '../reference/square-double-opening-perfume.json';
import { referencePath, type ReferenceEntity } from './reference-paths';

/**
 * Rigid lid & base (telescope) box, matched to Pacdora's rigid "box with lid" (model 366010,
 * from its own dieline file at 180 × 100 × 40 mm, 2 mm board):
 *
 * - Base and lid: each a one-piece board tray (Pacdora's "hard board" sheet) covered by a wrap.
 *   The board's floor is the box's inside size; the long walls run past it by one board each end
 *   so they cover the short walls' ends, and the corners are simply cut away.
 * - The lid is a full-depth lid: one board taller than the base, so it covers the base to the
 *   ground and its top lies on the base's walls.
 * - The wrap: the bottom (top) in the middle, a wall on each side with a rim strip over the
 *   board's edge and a turn-in; the long walls carry corner ears that wrap round onto the short
 *   walls, each with its own shorter turn-in, a slot between it and the long wall's turn-in.
 *
 * Inputs are the base's inside size (L × W × D), as Pacdora's: its board floor is L × W and its
 * walls are D high.
 * The sizes come from rigidSizes; this file draws them.
 */

/** Pacdora's wrap is cut this much bigger than its board each side (bottom / top), mm: half its 0.15 mm paper. */
const WRAP_EDGE = 0.075;
/** …and this much longer than the board's wall on each wall, mm. */
const WRAP_WALL = 1.3;
/** The rim strip over the board's edge is the board plus this, mm. */
const RIM_EXTRA = 0.1;
/** Corner ear width (round the corner onto the short wall), mm. It drops half that to the corner. */
const EAR = 15;
/** Round relief at the bottom corner, where the ear and the short wall part: radius… */
const RELIEF_R = 1;
/** …and its centre, this far out from the bottom's corner along the long wall's edge (mm). */
const RELIEF_AT = 1.7;
/** The short wall's wrap stops RELIEF_R short of the long walls; its turn-in this short (mm), stepping in over one rim's width from this far past the wall. */
const TURN_IN_INSET = 1.5;
const TURN_IN_STEP = 0.5;
/** The slot between an ear's turn-in and the long wall's: half its width (mm)… */
const SLOT_HALF = 2;
/** …narrowing over this length (mm) to a round end of this radius, half a board past the wall. */
const SLOT_TAPER = 2;
const SLOT_TIP_R = 1;

const deg = (a: number) => (a * Math.PI) / 180;

/** Points of a circle round (cx, cy) from angle a0 to a1 (radians, sheet coordinates: y down). */
export function arc(cx: number, cy: number, r: number, a0: number, a1: number, steps = 6): Pt[] {
    const out: Pt[] = [];
    for (let i = 0; i <= steps; i++) {
        const a = a0 + ((a1 - a0) * i) / steps;
        out.push(pt(round(cx + r * Math.cos(a), 4), round(cy + r * Math.sin(a), 4)));
    }
    return out;
}

/** The angle (radians) of the point where a line from `from` touches the circle (c, r), on the side `sign` picks. */
export function tangentAngle(from: Pt, c: Pt, r: number, sign: 1 | -1): number {
    const dx = from.x - c.x;
    const dy = from.y - c.y;
    return Math.atan2(dy, dx) + sign * Math.acos(Math.min(1, r / Math.hypot(dx, dy)));
}

type Seg = { a: Pt; b: Pt };

/** A panel mirrored across x = cx and/or y = cy, its outline kept the same way round. */
export function mirrored(p: Panel, id: string, name: string, parentId: string | undefined, cx: number | null, cy: number | null): Panel {
    const f = (q: Pt) => pt(cx === null ? q.x : round(2 * cx - q.x, 4), cy === null ? q.y : round(2 * cy - q.y, 4));
    const flips = (cx === null ? 0 : 1) + (cy === null ? 0 : 1);
    const fs = (s: Seg) => ({ a: f(s.a), b: f(s.b) });
    const polygon = p.polygon.map(f);
    return {
        ...p,
        id,
        name,
        parentId,
        polygon: flips % 2 ? polygon.reverse() : polygon,
        ...(p.hinge ? { hinge: fs(p.hinge) } : {}),
        ...(p.creases ? { creases: p.creases.map(fs) } : {}),
        ...(p.bends ? { bends: p.bends.map(fs) } : {}),
        ...(p.hingeGaps ? { hingeGaps: p.hingeGaps.map(fs) } : {}),
    };
}

/**
 * One-piece board tray (Pacdora's "hard board paper"): the floor (or top) fL × fW, a wall `h` high
 * on each side; the long walls run `board` past the floor at each end. The corners are cut away.
 */
export function lidBaseTrayBoard(part: 'base' | 'lid', fL: number, fW: number, h: number, board: number, cornerEars = false): Panel[] {
    const p = `${part}-board` as const;
    const id = (name: string) => `${p}-${name}`;
    const label = (name: string) => `${part === 'base' ? 'Base' : 'Lid'} board ${name}`;
    const floor = id(part === 'base' ? 'floor' : 'top');
    const t = board;
    const wall = (name: string, polygon: Pt[], a: Pt, b: Pt): Panel => ({
        id: id(name),
        name: label(name),
        polygon,
        hinge: hinge(a, b),
        parentId: floor,
        foldAngle: 90,
        side: 'outside',
        part: p,
    });
    const backPolygon = cornerEars
        ? [pt(-h / 2, -h), pt(fL + h / 2, -h), pt(fL + h, -h / 2), pt(fL + h, 0), pt(fL, 0), pt(0, 0), pt(-h, 0), pt(-h, -h / 2)]
        : rect(-t, -h, fL + 2 * t, h);
    const frontPolygon = cornerEars
        ? backPolygon.map((q) => pt(q.x, round(fW - q.y, 4))).reverse()
        : rect(-t, fW, fL + 2 * t, h);
    return [
        { id: floor, name: label(part === 'base' ? 'floor' : 'top'), polygon: rect(0, 0, fL, fW), foldAngle: 0, side: 'outside', part: p },
        wall('back', backPolygon, pt(0, 0), pt(fL, 0)),
        wall('front', frontPolygon, pt(0, fW), pt(fL, fW)),
        wall('left', rect(-h, 0, h, fW), pt(0, 0), pt(0, fW)),
        wall('right', rect(fL, 0, h, fW), pt(fL, 0), pt(fL, fW)),
    ];
}

/**
 * The wrap of one board tray whose outside is Lo × Wo with walls `boardWall` high (Pacdora layout):
 * the bottom (top) in the middle, the long walls above and below it with their corner ears, the
 * short walls left and right.
 */
export function lidBaseTrayWrap(part: 'base' | 'lid', Lo: number, Wo: number, boardWall: number, board: number, turnIn: number, earWidth = EAR): Panel[] {
    const A = Lo + 2 * WRAP_EDGE;
    const B = Wo + 2 * WRAP_EDGE;
    const h = boardWall + WRAP_WALL;
    const r = board + RIM_EXTRA;
    const T = turnIn;
    const E = Math.max(SLOT_HALF + 2, Math.min(earWidth, B * 0.35, h - 1));
    const id = (name: string) => `${part}-${name}`;
    const label = (name: string) => `${part === 'lid' ? 'Lid' : 'Base'} ${name}`;
    const face = id(part === 'lid' ? 'top' : 'bottom');

    // The back wall's left end, from which the rest is mirrored. Sheet y runs down: the back wall is at y < 0.
    const relief = pt(-RELIEF_AT, 0);
    const tip = pt(-RELIEF_AT + RELIEF_R, 0);
    const earCorner = pt(-E, -E / 2);
    const earArc = arc(relief.x, relief.y, RELIEF_R, tangentAngle(earCorner, relief, RELIEF_R, 1), 0);
    const ear: Pt[] = [pt(0, 0), pt(0, -h), pt(-E, -h), earCorner, ...earArc];

    // The slot on the corner line x = 0: straight down to just past the rim, then narrowing to its round end.
    const rimY = -(h + r);
    const slotTipY = -(h + board / 2);
    const slotStart = pt(-SLOT_HALF, slotTipY - SLOT_TAPER);
    const slotC = pt(0, slotTipY - SLOT_TIP_R);
    // The touching point is on the lower left of the round end: between 90° and 180°.
    let slotLeft = tangentAngle(slotStart, slotC, SLOT_TIP_R, -1);
    if (slotLeft < deg(90)) slotLeft += 2 * Math.PI;
    /** The slot's left side, from the round end up to where it runs straight. */
    const slotLeftSide = arc(slotC.x, slotC.y, SLOT_TIP_R, deg(90), slotLeft, 4);
    const slotTangent = slotLeftSide[slotLeftSide.length - 1];
    /** Half the slot's width at the rim crease (it is on the straight taper there). */
    const atRim = slotStart.x + ((rimY - slotStart.y) / (slotTangent.y - slotStart.y)) * (slotTangent.x - slotStart.x);
    const rimHalf = -atRim;

    const earTop = -(h + T);
    const earTab: Pt[] = [pt(0, -h), pt(0, slotTipY), ...slotLeftSide.slice(1), slotStart, pt(-SLOT_HALF, earTop), pt(-E, earTop), pt(-E, -h)];

    const top = rimY - T;
    const slotRightSide = slotLeftSide.map((q) => pt(-q.x, q.y)).reverse(); // tangent → round end, at x = 0
    const backTurnIn: Pt[] = [
        pt(0, -h),
        pt(A, -h),
        pt(A, slotTipY),
        // The slot on the corner line x = A: its left side, from the round end up.
        ...slotLeftSide.slice(1).map((q) => pt(round(A + q.x, 4), q.y)),
        pt(A + slotStart.x, slotStart.y),
        pt(A - SLOT_HALF, top),
        pt(SLOT_HALF, top),
        pt(SLOT_HALF, slotStart.y),
        ...slotRightSide.slice(0, -1),
        pt(0, slotTipY),
    ];

    // The short wall (left) and its turn-in.
    const leftWall: Pt[] = [
        pt(0, 0),
        pt(0, B),
        ...arc(relief.x, B, RELIEF_R, 0, deg(-90)),
        pt(-h, B - RELIEF_R),
        pt(-h, RELIEF_R),
        ...arc(relief.x, 0, RELIEF_R, deg(90), 0),
    ].filter((q, i, all) => i === 0 || q.x !== all[i - 1].x || q.y !== all[i - 1].y);
    const leftTurnIn: Pt[] = [
        pt(-h, RELIEF_R),
        pt(-h, B - RELIEF_R),
        pt(-h - TURN_IN_STEP, B - RELIEF_R),
        pt(-h - TURN_IN_STEP - r, B - TURN_IN_INSET),
        pt(-h - r - T, B - TURN_IN_INSET),
        pt(-h - r - T, TURN_IN_INSET),
        pt(-h - TURN_IN_STEP - r, TURN_IN_INSET),
        pt(-h - TURN_IN_STEP, RELIEF_R),
    ];
    /** How far in the turn-in's side is where the rim's far crease meets it. */
    const rimInset = round(RELIEF_R + ((TURN_IN_INSET - RELIEF_R) * Math.max(0, r - TURN_IN_STEP)) / r, 4);

    const back: Panel = {
        id: id('back'),
        name: label('Back'),
        polygon: rect(0, -h, A, h),
        hinge: hinge(pt(0, 0), pt(A, 0)),
        parentId: face,
        foldAngle: 90,
        side: 'outside',
        part,
    };
    const left: Panel = {
        id: id('left'),
        name: label('Left'),
        polygon: leftWall,
        hinge: hinge(pt(0, 0), pt(0, B)),
        parentId: face,
        foldAngle: 90,
        side: 'outside',
        // Paper goes on round the corner between the short wall and the ear: no cut there.
        bends: [
            { a: pt(0, 0), b: tip },
            { a: pt(0, B), b: pt(tip.x, B) },
        ],
        part,
    };
    const backTurnInPanel: Panel = {
        id: id('turnin-back'),
        name: label('Turn-in back'),
        polygon: backTurnIn,
        hinge: hinge(pt(0, -h), pt(A, -h)),
        parentId: back.id,
        // Over the rim and down the inside of the wall: one 180° turn in 3D, the rim crease drawn.
        foldAngle: 180,
        side: 'inside',
        creases: [{ a: pt(rimHalf, rimY), b: pt(A - rimHalf, rimY) }],
        // Below the slot's round end the paper is whole, ear tab to turn-in.
        bends: [
            { a: pt(0, -h), b: pt(0, slotTipY) },
            { a: pt(A, -h), b: pt(A, slotTipY) },
        ],
        part,
    };
    const leftTurnInPanel: Panel = {
        id: id('turnin-left'),
        name: label('Turn-in left'),
        polygon: leftTurnIn,
        hinge: hinge(pt(-h, RELIEF_R), pt(-h, B - RELIEF_R)),
        parentId: left.id,
        foldAngle: 180,
        side: 'inside',
        creases: [{ a: pt(-h - r, rimInset), b: pt(-h - r, B - rimInset) }],
        part,
    };
    const earPanel: Panel = {
        id: id('ear-back-left'),
        name: label('Corner ear back left'),
        polygon: ear,
        hinge: hinge(pt(0, 0), pt(0, -h)),
        parentId: back.id,
        foldAngle: 90,
        side: 'inside',
        part,
    };
    const earTabPanel: Panel = {
        id: id('ear-back-left-tab'),
        name: label('Corner ear back left turn-in'),
        polygon: earTab,
        hinge: hinge(pt(-E, -h), pt(0, -h)),
        parentId: earPanel.id,
        foldAngle: 180,
        side: 'inside',
        creases: [{ a: pt(-E, rimY), b: pt(-rimHalf, rimY) }],
        part,
    };

    const midX = A / 2;
    const midY = B / 2;
    const panels: Panel[] = [
        { id: face, name: label(part === 'lid' ? 'Top' : 'Bottom'), polygon: rect(0, 0, A, B), foldAngle: 0, side: 'outside', part },
        back,
        mirrored(back, id('front'), label('Front'), face, null, midY),
        left,
        mirrored(left, id('right'), label('Right'), face, midX, null),
        backTurnInPanel,
        mirrored(backTurnInPanel, id('turnin-front'), label('Turn-in front'), id('front'), null, midY),
        leftTurnInPanel,
        mirrored(leftTurnInPanel, id('turnin-right'), label('Turn-in right'), id('right'), midX, null),
    ];
    const corners: [string, string, number | null, number | null][] = [
        ['back-left', 'back', null, null],
        ['back-right', 'back', midX, null],
        ['front-left', 'front', null, midY],
        ['front-right', 'front', midX, midY],
    ];
    for (const [key, wall, cx, cy] of corners) {
        const earId = id(`ear-${key}`);
        const name = key.replace('-', ' ');
        panels.push(mirrored(earPanel, earId, label(`Corner ear ${name}`), id(wall), cx, cy));
        panels.push(mirrored(earTabPanel, `${earId}-tab`, label(`Corner ear ${name} turn-in`), earId, cx, cy));
    }
    return panels;
}

/** The sheets in Pacdora's order: each board, then the paper that wraps it. */
export const LID_BASE_PARTS = ['base-board', 'base', 'lid-board', 'lid'] as const;

function measuredTelescope(params: BoxParams) {
    if (params.rigidCoreProfile !== 366010 || params.style !== 'rigid-lid-base'
        || params.rigid?.reference || params.rigid?.lidClearance !== 1.4) return;
    const { length, width, depth, rigid } = params;
    if (length === 180 && width === 100 && depth === 40 && rigid.turnIn === 15 && rigid.lidDepth === undefined)
        return coreProfile(params, luxurySheets);
    if (length === 200 && width === 150 && depth === 60 && rigid.turnIn === 20 && rigid.lidDepth === 30)
        return coreProfile(params, telescopeSheets);
}

export function generateRigidLidBase(params: BoxParams): DielineResult {
    const s = rigidSizes(params);
    const { board } = s;
    // Pacdora 36601008 (hand cream box with lid), DXF at 180 x 120 x 55 mm, 2 mm board:
    // a distinct template from 366010, measured on its own file. Its wrap turn-in is
    // 15 mm and corner ears 15 mm; both are Flap Details fields on this profile.
    const handCream = params.rigidCoreProfile === 36601008 && params.style === 'rigid-lid-base' && !params.rigid?.reference;
    const flapMm = (v: number | undefined, fallback: number, min: number, max: number) =>
        v === undefined ? fallback : Math.max(min, Math.min(max, toMm(v, params.unit)));
    const turnIn = handCream ? flapMm(params.flapSizes?.handCreamTurnIn, s.turnIn, 6, 50) : s.turnIn;
    const ear = handCream ? flapMm(params.flapSizes?.handCreamEar, EAR, 4, 40) : EAR;
    const bleedMm = handCream ? flapMm(params.flapSizes?.bleed, 3, 0, 15) : undefined;
    const perfumeReference = params.rigid?.reference === 'square-double-opening-perfume';
    // Measured on Pacdora 36001004 at 0.5–4 mm board (docs/pacdora-reverse-engineering/
    // square-double-opening-perfume-36001004.md): the base board's walls stay D high at every
    // caliper and the lid board's are D + board; the wrap faces are the board face + 0.7 mm, the
    // wrap walls the board wall + 0.3 mm (base) / + 0.5 mm (lid), the rim strip board + 0.1 mm.
    const baseBoardWall = s.base.height;
    const lidBoardWall = s.lid.height;
    const measured = measuredTelescope(params) ?? (handCream && params.length === 180 && params.width === 120 && params.depth === 55
        && params.rigid?.turnIn === 15 && params.rigid?.lidClearance === 1.4 && params.rigid?.lidDepth === undefined
        ? coreProfile(params, handCreamSheets) : undefined);
    // 366010 wrap walls exceed the board walls by 1.1, 1.3, 1.5 or
    // 1.7 mm at the four recorded cores. The larger lid's short face
    // also measures 0.01 mm wider below 3 mm.
    const extra = measured ? 0.4 * (board - 2) : 0;
    const faceWidth = (measured && params.length === 200 && board < 3) || (handCream && board === 2 && params.length === 180 && params.width === 120 && params.depth === 55) ? 0.01 : 0;
    const perfumeFace = 0.7 - 2 * WRAP_EDGE;
    const baseWrap = perfumeReference
        ? lidBaseTrayWrap('base', s.base.length - 2 * board + perfumeFace, s.base.width - 2 * board + perfumeFace, baseBoardWall - 1, board, turnIn)
        : lidBaseTrayWrap('base', s.base.length, s.base.width, s.base.height + extra, board, turnIn, ear);
    const lidWrap = perfumeReference
        ? lidBaseTrayWrap('lid', s.lid.length - 2 * board + perfumeFace, s.lid.width - 2 * board + perfumeFace, lidBoardWall - 0.8, board, turnIn)
        : lidBaseTrayWrap('lid', s.lid.length, s.lid.width + faceWidth, s.lid.height + extra, board, turnIn, ear);
    const { panels, labels } = sheetGrid([
        [
            ['Hard board paper of bottom box', lidBaseTrayBoard('base', s.base.length - 2 * board, s.base.width - 2 * board, baseBoardWall, board, perfumeReference)],
            ['Wrapping paper of bottom box', baseWrap],
        ],
        [
            ['Hard board paper of top box', lidBaseTrayBoard('lid', s.lid.length - 2 * board, s.lid.width - 2 * board, lidBoardWall, board, perfumeReference)],
            ['Wrapping paper of top box', lidWrap],
        ],
    ]);

    const r = (v: number) => round(v, 1);
    const piece = (part: ChipboardPiece['part'], name: string, width: number, height: number): ChipboardPiece => ({
        part,
        name,
        width: r(width),
        height: r(height),
        quantity: 1,
    });
    // One-piece trays: the floor / top with the four walls round it, the corners cut away.
    const chipboard: ChipboardPiece[] = [
        piece('base-board', 'Base board (one piece)', s.base.length - 2 * board + 2 * baseBoardWall, s.base.width - 2 * board + 2 * baseBoardWall),
        piece('lid-board', 'Lid board (one piece)', s.lid.length - 2 * board + 2 * lidBoardWall, s.lid.width - 2 * board + 2 * lidBoardWall),
    ];
    const result = { ...buildDielineResult(panels, { parts: [...LID_BASE_PARTS], combinedSheet: true, sheetLabels: labels, ...(bleedMm !== undefined ? { bleed: bleedMm } : {}) }), chipboard };
    if (!perfumeReference) {
        const exact = rigidCoreSheets(result, measured);
        // previewTemplate marks 36601008 for the 3D assembly (its lid lifts
        // clear at mid-slider, unlike the generic lid-and-base).
        if (exact) return handCream ? { ...exact, previewTemplate: 36601008 as const } : exact;
        // Edited thickness / size / flaps on 36601008: parametric sheets, bleed still exported.
        return handCream ? { ...result, previewTemplate: 36601008 as const, dxfBleed: true, bleed: bleedMm ?? 3, ...(bleedMm === 0 ? { bleedPath: '' } : {}) } : result;
    }
    // Preserve the native 2 mm CAD. Other captured cores have distinct
    // corner cuts and relief widths which do not follow a scaled DXF.
    if (params.rigidCoreProfile === 36001004 && params.style === 'rigid-lid-base' && board !== 2
        && params.length === 230 && params.width === 220 && params.depth === 60 && turnIn === 20 && params.rigid?.lidClearance === 1.9) {
        const measured = rigidCoreSheets(result, coreProfile(params, perfumeSheets));
        if (measured) return measured;
    }

    // Use the supplied DXF's actual cut, fold, and bleed entities for this product. The four
    // source layouts are mapped independently to their matching generated sheets so edited sizes
    // continue to resize the board and wrap drawings together.
    const source = reference.entities as ReferenceEntity[];
    const regions = [
        {
            part: 'base', core: 'base-bottom', minX: 30, minY: 63, maxX: 425.5, maxY: 448.5,
            coreMinX: 112.4, coreMinY: 145.4, coreMaxX: 343.1, coreMaxY: 366.1,
            wallMinX: 52.1, rimMinX: 50, wallMaxX: 403.4, rimMaxX: 405.5,
            wallMinY: 85.1, rimMinY: 83, wallMaxY: 426.4, rimMaxY: 428.5,
        },
        {
            part: 'lid', core: 'lid-top', minX: 30, minY: 538.5, maxX: 436.2, maxY: 934.7,
            coreMinX: 114.6, coreMinY: 623.1, coreMaxX: 351.6, coreMaxY: 850.1,
            wallMinX: 52.1, rimMinX: 50, wallMaxX: 414.1, rimMaxX: 416.2,
            wallMinY: 560.6, rimMinY: 558.5, wallMaxY: 912.6, rimMaxY: 914.7,
        },
        { part: 'base-board', core: 'base-board-floor', minX: 30, minY: 1024.7, maxX: 380, maxY: 1364.7, coreMinX: 90, coreMinY: 1084.7, coreMaxX: 320, coreMaxY: 1304.7 },
        { part: 'lid-board', core: 'lid-board-top', minX: 30, minY: 1454.7, maxX: 390.3, maxY: 1805, coreMinX: 92, coreMinY: 1516.7, coreMaxX: 328.3, coreMaxY: 1743 },
    ] as const;
    const regionFor = (entity: ReferenceEntity) => {
        const points = entity.vertices ?? (entity.center ? [entity.center] : []);
        const y = points.length ? points.reduce((sum, p) => sum + p.y, 0) / points.length : 0;
        return regions[y < 500 ? 0 : y < 1000 ? 1 : y < 1400 ? 2 : 3];
    };
    const targetBounds = new Map(regions.map(({ part, core }) => {
        const matching = result.panels.filter((panel) => panel.part === part);
        const corePanel = result.panels.find((panel) => panel.id === core);
        if (!corePanel) throw new Error(`Missing reference anchor panel ${core}`);
        const panelBounds = (id: string) => {
            const panel = result.panels.find((item) => item.id === id);
            if (!panel) throw new Error(`Missing reference fold panel ${id}`);
            return bounds([panel.polygon]);
        };
        const creaseAt = (id: string, axis: 'x' | 'y') => {
            const crease = result.panels.find((item) => item.id === id)?.creases?.[0];
            if (!crease) throw new Error(`Missing reference crease ${id}`);
            return crease.a[axis];
        };
        const isWrap = part === 'base' || part === 'lid';
        return [part, {
            outer: bounds(matching.map((panel) => panel.polygon)),
            core: bounds([corePanel.polygon]),
            wallMinX: isWrap ? panelBounds(`${part}-left`).minX : 0,
            rimMinX: isWrap ? creaseAt(`${part}-turnin-left`, 'x') : 0,
            wallMaxX: isWrap ? panelBounds(`${part}-right`).maxX : 0,
            rimMaxX: isWrap ? creaseAt(`${part}-turnin-right`, 'x') : 0,
            wallMinY: isWrap ? panelBounds(`${part}-back`).minY : 0,
            rimMinY: isWrap ? creaseAt(`${part}-turnin-back`, 'y') : 0,
            wallMaxY: isWrap ? panelBounds(`${part}-front`).maxY : 0,
            rimMaxY: isWrap ? creaseAt(`${part}-turnin-front`, 'y') : 0,
        }] as const;
    }));
    const mapEntity = (entity: ReferenceEntity, local = false) => {
        const sourceRegion = regionFor(entity);
        const target = targetBounds.get(sourceRegion.part)!;
        // Match the source's measured face, wall, rim, and turn-in edges to their live panel
        // counterparts. Keeping these as separate anchors prevents a shorter wall from shrinking
        // the fixed turn-in, which previously carried its cut edge outside the material face.
        const remap = (value: number, source: number[], destination: number[]) => {
            for (let i = 1; i < source.length; i++) {
                if (value <= source[i]) {
                    const t = (value - source[i - 1]) / (source[i] - source[i - 1]);
                    return destination[i - 1] + t * (destination[i] - destination[i - 1]);
                }
            }
            const i = source.length - 1;
            const t = (value - source[i - 1]) / (source[i] - source[i - 1]);
            return destination[i - 1] + t * (destination[i] - destination[i - 1]);
        };
        const sx = [sourceRegion.minX, ...(sourceRegion.part === 'base' || sourceRegion.part === 'lid' ? [sourceRegion.rimMinX, sourceRegion.wallMinX] : []), sourceRegion.coreMinX, sourceRegion.coreMaxX, ...(sourceRegion.part === 'base' || sourceRegion.part === 'lid' ? [sourceRegion.wallMaxX, sourceRegion.rimMaxX] : []), sourceRegion.maxX];
        const sy = [sourceRegion.minY, ...(sourceRegion.part === 'base' || sourceRegion.part === 'lid' ? [sourceRegion.rimMinY, sourceRegion.wallMinY] : []), sourceRegion.coreMinY, sourceRegion.coreMaxY, ...(sourceRegion.part === 'base' || sourceRegion.part === 'lid' ? [sourceRegion.wallMaxY, sourceRegion.rimMaxY] : []), sourceRegion.maxY];
        const tx = [target.outer.minX, ...(sourceRegion.part === 'base' || sourceRegion.part === 'lid' ? [target.rimMinX, target.wallMinX] : []), target.core.minX, target.core.maxX, ...(sourceRegion.part === 'base' || sourceRegion.part === 'lid' ? [target.wallMaxX, target.rimMaxX] : []), target.outer.maxX];
        const ty = [target.outer.maxY, ...(sourceRegion.part === 'base' || sourceRegion.part === 'lid' ? [target.rimMaxY, target.wallMaxY] : []), target.core.maxY, target.core.minY, ...(sourceRegion.part === 'base' || sourceRegion.part === 'lid' ? [target.wallMinY, target.rimMinY] : []), target.outer.minY];
        const map = (p: Pt): Pt => ({
            x: remap(p.x, sx, tx) - (local ? target.outer.minX : 0),
            // DXF coordinates grow upward, while the editor's sheet coordinates grow downward.
            y: remap(p.y, sy, ty) - (local ? target.outer.minY : 0),
        });
        return referencePath(entity, map);
    };
    // Extracting a single board or wrap must keep its native slots and crease
    // endpoints. Rebuilding from the preview panels loses those details.
    const paths = (entities: ReferenceEntity[], local: boolean) => {
        const path = (entity: ReferenceEntity) => mapEntity(entity, local);
        return {
            cutPath: entities.filter(e => e.layer === 'cuts').map(path).join(' '),
            creasePaths: entities.filter(e => e.layer === 'folds').map(path),
            bleedPath: entities.filter(e => e.layer === 'bleeds').map(path).join(' '),
        };
    };
    const partPaths = Object.fromEntries(regions.map(region => [
        region.part, paths(source.filter(entity => regionFor(entity) === region), true),
    ]));
    return { ...result, ...paths(source, false), partPaths, dxfBleed: true, bleed: 3 };
}
