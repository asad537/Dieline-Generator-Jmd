import type { BoxParams, ChipboardPiece, DielineResult, Panel, Pt } from '../../../types/design';
import { pt, rect, round, toMm } from '../geometry';
import { buildDielineResult } from '../result';
import { circle } from './options';
import { dims, hinge } from './parts';
import { arc, mirrored } from './rigid-lid-base';
import giftSheets from '../reference/rigid-36101102-editor.json';
import { coreProfile, rigidCoreSheets } from './rigidCoreSheets';
import { sheetGrid } from './sheetGrid';

/**
 * Magnetic gift box, from Pacdora's 36101102 (its .ai sheet: 302 × 215 × 76 mm manufacture size,
 * 298 × 211 × 73.85 inside, 2 mm board). A tray stands on the bottom of a one-piece cover: bottom, spine,
 * top and a front flap that magnets hold to the tray's front.
 *
 * - Interior box: a one-piece board tray with seats for the magnets, its wrap and the paper on its floor.
 * - Cover box: the board, its wrap, and the paper inside the flap and the top, a little way down the spine.
 *
 * Inputs are the inside size (L × W × D), like the other rigid boxes.
 */

/** The tray's wrap is cut this much bigger than its board: across the floor, and up each wall (mm)… */
const TRAY_WRAP = { floor: 0.7, wall: 0.3 };
/** …and the cover's, over its length and on its two ends. */
const COVER_WRAP = { length: 0.6, end: 0.3 };
/** The rim over a board's edge is the board plus this (mm). */
const RIM = 0.4;
/** The tray's turn-ins line its walls to this far above the floor; the glue edge past that lies on the floor. */
const LINING_GAP = 0.15;
const GLUE_EDGE = 5;
/** Corner ear width (mm). */
const EAR = 20;
/** The papers on the floor and inside the cover are this much smaller than the room for them (mm). */
const FLOOR_PLAY = 1;
const COVER_PLAY = 9.4;
/** The paper inside the cover starts this far from the flap's edge and runs this far down the spine (mm). */
const FLAP_MARGIN = 7.7;
const SPINE_PAPER = 30;
/** Magnet seats in the tray's front wall: how far their centres are from its ends and from the floor (mm). */
const MAGNET = { radius: 7.5, inset: 27.5, up: 22.5 };
/** Where the flap's magnets go: short marks this far from its edge (mm). */
const MARK = { from: 14, long: 4 };
/** Creases in the cover's board stop this far from its ends, and the tray's cut corners hold on by as much (mm). */
const BRIDGE = 4;
/** The long turn-ins' ends taper (degrees). */
const TAPER = Math.tan((10 * Math.PI) / 180);

export type MagneticGiftSizes = {
    board: number;
    /** The tray's board: its floor and the height of its walls, outside. */
    tray: { length: number; width: number; height: number };
    /** The cover's board, flap edge to bottom edge. */
    cover: { length: number; flap: number; top: number; spine: number; bottom: number };
    /** How far the cover's wrap goes past the board's edge, its thickness included. */
    turn: number;
    /** Magnet seat centre height above the tray floor (mm); default near the floor (36101102). */
    magnetUp?: number;
    /** Magnet centres across the tray floor (mm from its left edge); cover marks centre on these. */
    magnetXs?: number[];
};

function measuredGift(params: BoxParams) {
    return params.rigidCoreProfile === 36101102 && params.style === 'rigid-magnetic-gift'
        && params.length === 302 && params.width === 215 && params.depth + params.thickness === 76
        && params.rigid?.turnIn === 30 && params.rigid.lidClearance === 1.5 && params.rigid.magnet === true
        && params.unit === 'mm' && params.rigid.boardThickness === params.thickness && params.thickness in giftSheets
        && !params.options && !params.flapSizes;
}

export function magneticGiftSizes(params: BoxParams): MagneticGiftSizes {
    const { L, W, D, t } = dims(params);
    const mm = (v: number | undefined, fallback: number) => (v === undefined || v === null || Number.isNaN(Number(v)) ? fallback : toMm(Number(v), params.unit));
    const board = mm(params.rigid?.boardThickness, t || 2);
    const play = Math.max(0.3, mm(params.rigid?.lidClearance, 1.5));
    const tray = { length: L, width: W, height: D + board };
    const top = tray.width + 2 * board + play;
    // On 36101102 all four board drawings retain a 308 mm cover length.
    const length = measuredGift(params) ? 308 : tray.length + 2 * board + play + 0.5;
    const cover = { length, flap: tray.height + board + play - 1, top, spine: tray.height + 2 * board + play, bottom: top };
    const turnIn = Math.max(6, mm(params.rigid?.turnIn, 30));
    return { board, tray, cover, turn: board + Math.min(turnIn, cover.length * 0.45, cover.top * 0.45) };
}

const magnetRadius = (wall: number) => Math.min(MAGNET.radius, Math.max(2, wall / 2 - 3));

/** Magnets along the front, from its left end: three, or fewer when the box is too short for them. */
export function magneticMagnetXs(length: number, radius: number): number[] {
    const inset = Math.min(MAGNET.inset, length / 4);
    const apart = length / 2 - inset;
    if (2 * apart < 2 * radius + 8) return [length / 2];
    return apart < 2 * radius + 8 ? [inset, length - inset] : [inset, length / 2, length - inset];
}

export const magneticPanelOf = (part: Panel['part'], id: string, name: string, polygon: Pt[], more: Partial<Panel> = {}): Panel => ({
    ...{ id, name, polygon, foldAngle: 0, side: 'outside', part },
    ...more,
});

/**
 * The tray's board in one piece: the floor with a wall on each side. Its corners are cut free of the walls
 * but for a bridge near the sheet's edge, so the sheet stays whole until it is folded.
 */
export function magneticTrayBoard(sizes: MagneticGiftSizes): Panel[] {
    const { tray } = sizes;
    const { length: L, width: W, height: H } = tray;
    const p = 'base-board';
    const radius = magnetRadius(H);
    const up = sizes.magnetUp ?? Math.min(MAGNET.up, H / 2);
    const seats = (sizes.magnetXs ?? magneticMagnetXs(L, radius)).map((x) => circle(x, W + up, radius));
    const wall = (name: string, polygon: Pt[], a: Pt, b: Pt, more: Partial<Panel> = {}) =>
        magneticPanelOf(p, `${p}-${name}`, `Tray board ${name}`, polygon, { hinge: hinge(a, b), parentId: `${p}-floor`, foldAngle: 90, ...more });
    const bridge = Math.min(BRIDGE, H / 4);
    const corner = magneticPanelOf(p, `${p}-corner-back-left`, 'Tray board corner back left', [pt(0, 0), pt(-H, 0), pt(-H, -H / 2), pt(-H / 2, -H), pt(0, -H)], {
        bends: [
            { a: pt(0, -H + bridge), b: pt(0, -H + 2 * bridge) },
            { a: pt(-H + bridge, 0), b: pt(-H + 2 * bridge, 0) },
        ],
    });
    const at = (name: string, cx: number | null, cy: number | null) => mirrored(corner, `${p}-corner-${name}`, `Tray board corner ${name.replace('-', ' ')}`, undefined, cx, cy);
    return [
        magneticPanelOf(p, `${p}-floor`, 'Tray board floor', rect(0, 0, L, W)),
        wall('back', rect(0, -H, L, H), pt(0, 0), pt(L, 0)),
        wall('front', rect(0, W, L, H), pt(0, W), pt(L, W), { holes: seats }),
        wall('left', rect(-H, 0, H, W), pt(0, 0), pt(0, W)),
        wall('right', rect(L, 0, H, W), pt(L, 0), pt(L, W)),
        ...[corner, at('back-right', L / 2, null), at('front-left', null, W / 2), at('front-right', L / 2, W / 2)],
    ];
}

/** The tray's wrap: its turn-ins line the walls and are glued to the floor; the long walls' ears go round the corners. */
export function magneticTrayWrap({ board: t, tray }: MagneticGiftSizes): Panel[] {
    const [A, B, h] = [tray.length + TRAY_WRAP.floor, tray.width + TRAY_WRAP.floor, tray.height + TRAY_WRAP.wall];
    const rim = t + RIM;
    const deep = rim + Math.max(2, tray.height - t - LINING_GAP);
    const E = Math.min(EAR, B * 0.35);
    /** A lining's corner is rounded over the rim, so it is this much narrower than its wall. */
    const r = Math.min(1.5, rim * 0.625);
    const glue = Math.min(GLUE_EDGE, A / 4, B / 4);
    const P = 'base';

    const back = magneticPanelOf(P, 'base-back', 'Tray Back', rect(0, -h, A, h), { hinge: hinge(pt(0, 0), pt(A, 0)), parentId: 'base-bottom', foldAngle: 90 });
    const left = magneticPanelOf(
        P,
        'base-left',
        'Tray Left',
        [pt(0, 0), pt(0, B), pt(-0.15, B), pt(-0.65, B - 0.5), pt(-h, B - 0.5), pt(-h, 0.5), pt(-0.65, 0.5), pt(-0.15, 0)],
        { hinge: hinge(pt(0, 0), pt(0, B)), parentId: 'base-bottom', foldAngle: 90, bends: [{ a: pt(0, 0), b: pt(-0.15, 0) }, { a: pt(0, B), b: pt(-0.15, B) }] },
    );
    const start = Math.max(0.1, rim - r);
    const backLining = magneticPanelOf(
        P,
        'base-lining-back',
        'Tray Lining back',
        [
            ...[pt(0, -h), pt(A, -h), ...arc(A - r, -h - start, r, 0, -Math.PI / 2)],
            ...[pt(A - r, -h - deep), pt(r, -h - deep)],
            ...arc(r, -h - start, r, -Math.PI / 2, -Math.PI),
        ],
        {
            ...{ hinge: hinge(pt(0, -h), pt(A, -h)), parentId: 'base-back', foldAngle: 180, side: 'inside' },
            creases: [{ a: pt(r, -h - rim), b: pt(A - r, -h - rim) }, { a: pt(0, -h), b: pt(0, -h - 0.5) }, { a: pt(A, -h), b: pt(A, -h - 0.5) }],
        },
    );
    const backGlue = magneticPanelOf(P, 'base-glue-back', 'Tray Glue edge back', [pt(r, -h - deep), pt(A - r, -h - deep), pt(A - r - glue, -h - deep - glue), pt(r + glue, -h - deep - glue)], {
        ...{ hinge: hinge(pt(r, -h - deep), pt(A - r, -h - deep)), parentId: 'base-lining-back', foldAngle: -90, side: 'inside' },
    });
    // The short walls' linings start half a millimetre in from the corners, as the walls do.
    const n = 0.5 + r;
    const leftLining = magneticPanelOf(
        P,
        'base-lining-left',
        'Tray Lining left',
        [
            ...[pt(-h, B - 0.5), pt(-h, 0.5), ...arc(-h - start, n, r, -Math.PI / 2, -Math.PI)],
            ...[pt(-h - deep, n), pt(-h - deep, B - n)],
            ...arc(-h - start, B - n, r, Math.PI, Math.PI / 2),
        ],
        { hinge: hinge(pt(-h, 0.5), pt(-h, B - 0.5)), parentId: 'base-left', foldAngle: 180, side: 'inside', creases: [{ a: pt(-h - rim, n), b: pt(-h - rim, B - n) }] },
    );
    const leftGlue = magneticPanelOf(P, 'base-glue-left', 'Tray Glue edge left', [pt(-h - deep, B - n), pt(-h - deep, n), pt(-h - deep - glue, n + glue), pt(-h - deep - glue, B - n - glue)], {
        ...{ hinge: hinge(pt(-h - deep, n), pt(-h - deep, B - n)), parentId: 'base-lining-left', foldAngle: -90, side: 'inside' },
    });
    const relief = Math.min(t + 0.5, h / 4);
    const ear = magneticPanelOf(P, 'base-ear-back-left', 'Tray Corner ear back left', [pt(0, 0), pt(0, -h), pt(-E, -h), pt(-E, -relief), pt(-0.15 - relief, -relief), pt(-0.15, 0)], {
        ...{ hinge: hinge(pt(0, 0), pt(0, -h)), parentId: 'base-back', foldAngle: 90, side: 'inside' },
    });
    const earTab = magneticPanelOf(P, 'base-ear-back-left-tab', 'Tray Corner ear back left rim', [pt(0, -h), pt(0, -h - 0.5), pt(-2, -h - 2), pt(-E, -h)], {
        ...{ hinge: hinge(pt(-E, -h), pt(0, -h)), parentId: 'base-ear-back-left', foldAngle: 90, side: 'inside' },
    });

    const [cx, cy] = [A / 2, B / 2];
    const panels = [magneticPanelOf(P, 'base-bottom', 'Tray Bottom', rect(0, 0, A, B))];
    for (const panel of [back, backLining, backGlue]) {
        const front = (v: string) => v.replace('back', 'front').replace('Back', 'Front');
        panels.push(panel, mirrored(panel, front(panel.id), front(panel.name), front(panel.parentId!), null, cy));
    }
    for (const panel of [left, leftLining, leftGlue]) {
        const right = (v: string) => v.replace('left', 'right').replace('Left', 'Right');
        panels.push(panel, mirrored(panel, right(panel.id), right(panel.name), right(panel.parentId!), cx, null));
    }
    for (const [key, wall, mx, my] of [['back-left', 'back', null, null], ['back-right', 'back', cx, null], ['front-left', 'front', null, cy], ['front-right', 'front', cx, cy]] as const) {
        const name = `Tray Corner ear ${key.replace('-', ' ')}`;
        panels.push(mirrored(ear, `base-ear-${key}`, name, `base-${wall}`, mx, my), mirrored(earTab, `base-ear-${key}-tab`, `${name} rim`, `base-ear-${key}`, mx, my));
    }
    return panels;
}

/** The cover's four faces down the sheet: where each starts, and the last one ends. */
function faces(flap: number, top: number, spine: number, bottom: number): number[] {
    return [flap, top, spine, bottom].reduce((at, size) => [...at, at[at.length - 1] + size], [0]);
}

export function magneticCoverBoard(sizes: MagneticGiftSizes): Panel[] {
    const { cover, tray } = sizes;
    const L = cover.length;
    const [y0, y1, y2, y3, y4] = faces(cover.flap, cover.top, cover.spine, cover.bottom);
    const p = 'lid-board';
    const end = Math.min(BRIDGE, L / 10);
    const groove = (y: number) => hinge(pt(end, y), pt(L - end, y));
    const from = Math.min(MARK.from, cover.flap / 4);
    const markXs = sizes.magnetXs ? sizes.magnetXs.map((x) => x + (cover.length - tray.length) / 2) : magneticMagnetXs(L, magnetRadius(tray.height));
    const slits = markXs.map((x) => ({ a: pt(x, from), b: pt(x, from + MARK.long) }));
    return [
        magneticPanelOf(p, `${p}-bottom`, 'Cover board bottom', rect(0, y3, L, y4 - y3)),
        magneticPanelOf(p, `${p}-spine`, 'Cover board spine', rect(0, y2, L, y3 - y2), { hinge: groove(y3), parentId: `${p}-bottom`, foldAngle: 90 }),
        magneticPanelOf(p, `${p}-top`, 'Cover board top', rect(0, y1, L, y2 - y1), { hinge: groove(y2), parentId: `${p}-spine`, foldAngle: 90 }),
        magneticPanelOf(p, `${p}-flap`, 'Cover board front flap', rect(0, y0, L, y1), { hinge: groove(y1), parentId: `${p}-top`, foldAngle: 90, slits }),
    ];
}

/** The cover's wrap: its four faces, with a turn-in on each free edge. */
export function magneticCoverWrap({ board: t, cover, turn }: MagneticGiftSizes): Panel[] {
    const A = cover.length + COVER_WRAP.length;
    const y = faces(cover.flap + COVER_WRAP.end, cover.top, cover.spine, cover.bottom + COVER_WRAP.end);
    const rim = t + RIM;
    const deep = turn - rim;
    const P = 'lid';
    const names = [['flap', 'Front Flap'], ['top', 'Top'], ['spine', 'Spine'], ['bottom', 'Bottom']] as const;
    const panels: Panel[] = [];
    names.forEach(([key, name], i) => {
        const [a, b] = [y[i], y[i + 1]];
        const parent = names[i + 1]?.[0];
        panels.unshift(magneticPanelOf(P, `lid-${key}`, name, rect(0, a, A, b - a), parent ? { hinge: hinge(pt(0, b), pt(A, b)), parentId: `lid-${parent}`, foldAngle: 90 } : {}));
    });
    names.forEach(([key, name], i) => {
        const [a, b] = [y[i], y[i + 1]];
        // At the board's corners the paper is cut at 45°, then tapers.
        const slope = deep * TAPER;
        const first = i === 0 ? [pt(0, a), pt(0, a - rim), pt(-rim, a), pt(-turn, a + slope)] : [pt(0, a), pt(-turn, a)];
        const last = i === 3 ? [pt(-turn, b - slope), pt(-rim, b), pt(0, b + rim), pt(0, b)] : [pt(-turn, b), pt(0, b)];
        const creases = [{ a: pt(-rim, a), b: pt(-rim, b) }];
        creases.push({ a: pt(i === 0 ? -rim : -turn, a), b: pt(0, a) });
        creases.push({ a: pt(i === 3 ? -rim : -turn, b), b: pt(0, b) });
        const left = magneticPanelOf(P, `lid-turnin-${key}-left`, `${name} Turn-in left`, [...first, ...last], {
            ...{ hinge: hinge(pt(0, a), pt(0, b)), parentId: `lid-${key}`, foldAngle: 180, side: 'inside', creases },
        });
        panels.push(left, mirrored(left, `lid-turnin-${key}-right`, `${name} Turn-in right`, `lid-${key}`, A / 2, null));
    });
    const edge = (id: string, name: string, parentId: string, at: number, way: 1 | -1) =>
        magneticPanelOf(P, id, name, [pt(0, at), pt(0, at + way * rim), pt(deep, at + way * turn), pt(A - deep, at + way * turn), pt(A, at + way * rim), pt(A, at)], {
            ...{ hinge: hinge(pt(0, at), pt(A, at)), parentId, foldAngle: 180, side: 'inside' },
            creases: [{ a: pt(0, at + way * rim), b: pt(A, at + way * rim) }],
        });
    return [...panels, edge('lid-turnin-flap', 'Front Flap Turn-in', 'lid-flap', y[0], -1), edge('lid-turnin-bottom', 'Bottom Turn-in', 'lid-bottom', y[4], 1)];
}

/** The paper inside the cover: over the flap and the top, ending on the spine. */
export function magneticCoverPaper({ tray, cover }: MagneticGiftSizes): Panel[] {
    const L = Math.max(5, tray.length - COVER_PLAY);
    const flap = Math.max(5, cover.flap - FLAP_MARGIN);
    const down = Math.min(SPINE_PAPER, cover.spine * 0.6);
    const P = 'lid-liner';
    const [a, b] = [flap, flap + cover.top];
    return [
        magneticPanelOf(P, `${P}-top`, 'Top lining', rect(0, a, L, b - a)),
        magneticPanelOf(P, `${P}-flap`, 'Front Flap lining', rect(0, 0, L, flap), { hinge: hinge(pt(0, a), pt(L, a)), parentId: `${P}-top`, foldAngle: 90 }),
        magneticPanelOf(P, `${P}-spine`, 'Spine lining', rect(0, b, L, down), { hinge: hinge(pt(0, b), pt(L, b)), parentId: `${P}-top`, foldAngle: 90 }),
    ];
}

/** The sheets, in Pacdora's order. */
export const MAGNETIC_GIFT_PARTS = ['base-board', 'base', 'liner', 'lid-board', 'lid', 'lid-liner'] as const;

export function generateRigidMagneticGift(params: BoxParams): DielineResult {
    const s = magneticGiftSizes(params);
    const { board, tray, cover } = s;
    const inside = (v: number) => Math.max(5, v - 2 * board - FLOOR_PLAY);
    const { panels, labels } = sheetGrid([
        [
            ['Hard board paper of interior box', magneticTrayBoard(s)],
            ['Outside - Wrapping paper of interior box', magneticTrayWrap(s)],
            ['Inside - Wrapping paper of interior box', [magneticPanelOf('liner', 'liner-floor', 'Tray Floor lining', rect(0, 0, inside(tray.length), inside(tray.width)))]],
        ],
        [
            ['Hard board paper of cover box', magneticCoverBoard(s)],
            ['Outside - Wrapping paper of cover box', magneticCoverWrap(s)],
            ['Inside - Wrapping paper of cover box', magneticCoverPaper(s)],
        ],
    ]);
    const r = (v: number) => round(v, 1);
    const piece = (part: ChipboardPiece['part'], name: string, width: number, height: number): ChipboardPiece => ({ part, name, width: r(width), height: r(height), quantity: 1 });
    const chipboard = [
        piece('base-board', 'Tray board (one piece, V-grooved)', tray.length + 2 * tray.height, tray.width + 2 * tray.height),
        piece('lid-board', 'Cover board (one piece, V-grooved)', cover.length, cover.flap + cover.top + cover.spine + cover.bottom),
    ];
    const result = { ...buildDielineResult(panels, { parts: [...MAGNETIC_GIFT_PARTS], combinedSheet: true, sheetLabels: labels }), chipboard };
    return measuredGift(params) ? rigidCoreSheets(result, coreProfile(params, giftSheets)) ?? result : result;
}
