import { measuredSnapLock, snap102010Profile, snapCustomCaliper } from './snap102010Editor';
import { cream10201103Profile } from './cream10201103';
import { measuredWindow100242, window100242Profile } from './window100242Editor';
import { hangingProfile, measuredHangingWindow } from './hanging100025Editor';
import { fitGiftTuck102610 } from './demoPanelProfiles';
import { gift102610Profile, measuredGift102610 } from './gift102610Editor';
import { measuredReverseTuck } from './measuredReverseTuck';
import { measuredMacaron } from './macaron10263003';
import { straightTuck102600 } from './straightTuck102600';
import type { BoxParams, DielineResult, Panel, Pt } from '../../../types/design';
import { asTuckEnd, resolveFlaps, type Flaps } from '../flaps';
import { arcPoints, pt, rect, round, signedArea } from '../geometry';
import { buildDielineResult } from '../result';
import { party112030Profile, measuredParty112030 } from './party112030Editor';
import { arc109020Profile, measuredArc109020 } from './arc109020Editor';
import { applyArcOverlapReference } from './arcOverlapReference';
import { autoLock105014, fitAutoLock105014 } from './autoLock105014';
import { backOpen106010Flaps } from './backOpen106010Flaps';
import { autoLockProfile, measuredAutoLock105014 } from './autoLock105014Editor';
import { applyPartyFavorReference } from './partyFavorReference';
import { hangingWindowScoreEnds, windowBleed, windowReferencePanels } from './windowReference';
import { bottomPanels, roundedRect, slot, withWindow } from './options';
import {
    AUTO_LOCK,
    AUTO_LOCK_TOP,
    autoLockDustFlap,
    autoLockGlueFlap,
    clamp,
    cornerRelief,
    dims,
    DOWN,
    edgeWithThumbNotch,
    fillet,
    type DustShape,
    flap,
    hinge,
    LEFT,
    pacdoraDustFlap,
    pacdoraLidPolygon,
    pacdoraTuckFlap,
    TUCK_DROP,
    TUCK_INSET,
    TUCK_NICK,
    tuckShoulderSlits,
    UP,
} from './parts';

const round05 = (value: number) => Math.round(value * 20 + 1e-9) / 20;
const lerpTable = (table: readonly (readonly [number, number])[], x: number) => {
    if (x <= table[0][0]) return table[0][1] * (x / table[0][0]);
    for (let i = 1; i < table.length; i++) {
        const [x0, y0] = table[i - 1], [x1, y1] = table[i];
        if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
    return table[table.length - 1][1];
};
/** Pacdora's lock cut offset (Y1) below 0.5 mm board, read off 100010 at 0.27 / 0.35 / 0.42 / 0.5 mm. */
const THIN_DROP = [[0.27, 0.4], [0.35, 0.5], [0.42, 0.65], [0.5, 0.75]] as const;

/**
 * How Pacdora's tuck end carton (100010, manufacture size mode) sizes its board-dependent
 * details at caliper `t`. Measured on its 120 × 60 × 160 mm sheet at 0.27, 0.35, 0.42, 0.5,
 * 0.55, 0.8, 1, 1.2, 1.5, 1.6, 1.7, 2, 2.5 and 3 mm (docs/pacdora-reverse-engineering/
 * reverse-tuck-100010.md); the same rule holds on Body Lotion 10001029 and Buttonhole Face
 * Cream 10201103. The rule is stepped, not linear. Length, width, the long walls' height, the
 * glue flap, the tuck's length from its crease and the dust flap's length do not move.
 */
export function pacdoraTuckBoard(t: number) {
    const paper = t <= 0.5;
    /** The lid's crease above the side walls' creases; the side walls are this much lower than the long ones. */
    const raise = t < 0.3 ? 0 : t <= 1.5 ? t : Math.max(1, t - 1);
    const drop = paper ? lerpTable(THIN_DROP, t) : t;
    const lidGap = 3 + t;
    return {
        raise,
        /** What the last side wall is narrower by. Not measured between 0.55 and 0.8 mm. */
        trim: t < 0.8 ? 0.5 : 1,
        tuckGap: t,
        lockRadius: t,
        lockOffset: drop,
        lockNotch: drop,
        dustGap: paper ? round05(0.6 * t) : t,
        dustRelief: t < 0.3 ? 0 : paper ? round05(1.3 * t) : round05(Math.min(1.2 * t, 1.5 + 0.5 * t)),
        dustLidGap: lidGap,
        dustLidFoot: lidGap,
        dustLidTop: lidGap + (t > 1.5 ? 2 : 1),
    };
}
const BOARD_050 = pacdoraTuckBoard(0.5);

/** Linear between measured calipers, clamped outside them (106010 tables below). */
const clampTable = (table: readonly (readonly [number, number])[], x: number) => {
    if (x <= table[0][0]) return table[0][1];
    for (let i = 1; i < table.length; i++) {
        const [x0, y0] = table[i - 1], [x1, y1] = table[i];
        if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
    return table[table.length - 1][1];
};

/**
 * Pacdora 106010 board details beyond pacdoraTuckBoard, from its DXFs at
 * t = 0.5 (white 350g), 1 (N), 1.2 (F), 1.5 (E) and 3 (B), Manufacture
 * 120.6 x 60.6 x 161.6: overall 377.9 x 284.75 on paper and 377.4 wide
 * on corrugated, 284.5 / 284.3 / 284 / 282.5 high. The bottom-corner
 * relief arc (radius, centre below the bottom crease) and the dust
 * crease's inset from the back corner are tabled at the measured
 * calipers and interpolated between them (unverified between points).
 * The glue tab's 45-degree crease sits half a board off the V relief
 * (notchOffset along both axes) and its foot shifts with the board
 * less the bottom gap's growth (creaseShift).
 */
export function backOpen106010Board(t: number) {
    const bottomReliefRadius = clampTable([[0.5, 0.5], [1.2, 0.5], [1.5, 1], [3, 2]], t);
    const bottomReliefCentre = clampTable([[0.5, 0.3], [1.2, 0.3], [1.5, 0.7], [3, 1.3]], t);
    const bottomGap = Math.sqrt(Math.max(0, bottomReliefRadius ** 2 - bottomReliefCentre ** 2));
    return {
        ...pacdoraTuckBoard(t),
        bottomReliefRadius,
        bottomReliefCentre,
        /** Where the relief arc meets the bottom crease: the bottom flaps' corner gap. */
        bottomGap,
        dustCreaseInset: clampTable([[0.5, 0.4204], [1, 1.415], [1.2, 1.7339], [1.5, 2.2395], [3, 3.7639]], t),
        creaseShift: t <= 0.5 ? 0 : Math.SQRT1_2 * (t - 0.5) - (bottomGap - 0.4),
        notchOffset: Math.max(t, 0.5) * Math.SQRT1_2 / 2,
    };
}

/** Pacdora's crease step between neighbouring walls on its corrugated-capable nets (109020). */
const boardStep = (t: number) => (t <= 1.5 ? t : Math.max(1, t - 1));

/**
 * Tuck end cartons (folding boxboard). Inside size: length (front panel width),
 * width (side panel width) and depth (height). Layout, origin at the back panel's top-left:
 *
 *            [top tuck]
 *            [top lid ] [dust]            [dust]
 *    [glue]  [  back  ] [side 1] [ front ] [side 2]
 *            [bot lid*]  [dust]  [bot lid*] [dust]
 *
 * Reverse tuck: top lid on the back, bottom lid on the front.
 * Straight tuck: both lids on the front.
 *
 * Options: `bottom` swaps the tuck bottom for a snap lock or auto lock bottom; `hangTab`
 * grows a two-ply hang tab with a euro slot out of the back panel (the top lid moves to the
 * front); `window` cuts a window in the front panel.
 *
 * `flapSizes` sets the flaps' sizes and gives them Pacdora's shapes; without it they
 * are drawn as before, so saved designs stay as they are.
 */
export function tuckEndPanels(params: BoxParams, mode: 'reverse' | 'straight', measuredFlaps?: Partial<Flaps>): Panel[] {
    const measured = measuredFlaps !== undefined;
    if (!measured && mode === 'reverse' && params.options?.window) {
        const reference = windowReferencePanels(params);
        if (reference) return reference.map(withTiming('tuck', !!params.options.hangTab));
    }
    const { L, W, t, ...size } = dims(params);
    const options = params.options ?? {};
    const bottom = options.bottom ?? 'tuck';
    const hang = !!options.hangTab;
    // Pacdora 100010: 14 saved Manufacture measurements on this standard tuck net.
    // Keep custom flaps, other box variants and the separate measured 2D route unchanged.
    const reverse100010 = !measured && params.style === 'reverse-tuck' && mode === 'reverse' && bottom === 'tuck'
        && params.construction === 'folding' && Math.abs(L - 120) < .001 && Math.abs(W - 60) < .001 && Math.abs(size.D - 160) < .001
        && t >= .27 - 1e-9 && t <= 3 + 1e-9
        && !Object.entries(options).some(([key, value]) => key !== 'bottom' && !!value)
        && (!params.flapSizes || (params.flapSizes.standard === true
            && !Object.entries(params.flapSizes).some(([key, value]) => key !== 'standard' && value !== undefined)));
    const bodyLotion = !measured && mode === 'reverse' && !hang && !options.window && bottom === 'tuck'
        && !!options.bodyLotion && !!params.flapSizes;
    const buttonhole = !measured && mode === 'reverse' && !hang && !options.window && bottom === 'snap-lock'
        && !!options.buttonholeFaceCream && !!params.flapSizes && L >= 30 && W >= 30 && size.D >= 20;

    // The auto lock bottom box follows Pacdora's auto lock dieline all round (AUTO_LOCK_TOP).
    const pac = bottom === 'auto-lock';
    // 106010 back-open auto-lock: board moves raise/drop/trim like the measured tuck family.
    const backOpen = params.style === 'back-open-auto-lock' && pac && mode === 'straight';
    const backBoard = backOpen ? backOpen106010Board(t) : null;
    // 106010 parametric flap sizes from its three size DXFs (min/max table).
    const backFlaps = backOpen ? backOpen106010Flaps(L, W, size.D) : null;
    /** 106010: a board-sized detail the customer has not edited follows the board. */
    const backField = (key: string) => backOpen && (params.flapSizes as Record<string, unknown> | undefined)?.[key] === undefined;
    const auto105014 = pac && !measured && mode === 'reverse' ? autoLock105014(params) : undefined;
    // Pacdora's "Double Tray" (100242 / 100010): a plain tuck TOP with a crash / auto-lock BOTTOM.
    // Gated behind options.doubleTray so it never touches other tuck boxes; the top path stays the
    // plain tuck (pac is left false) and only the bottom closure becomes the auto-lock one.
    // The catalogue's standard marker must not switch a window box back to
    // two tuck ends when a different board or size is selected.
    const standardWindow = options.window && bottom === 'tuck' && params.flapSizes?.standard === true
        && !Object.entries(params.flapSizes).some(([key, value]) => key !== 'standard' && value !== undefined);
    const doubleTray = !pac && !measured && (!params.flapSizes || standardWindow) && mode === 'reverse' && !hang
        && !options.partyFavor && !options.arcOverlap && !options.buttonholeFaceCream && !options.cosmeticsJar
        && !!(options as Record<string, unknown>).doubleTray;
    // An unedited Straight Tuck catalogue/draft carries only the standard marker.
    // Use the board-reactive plain net rather than treating it as manual flap geometry.
    const standardStraight = !measured && params.style === 'straight-tuck' && mode === 'straight' && bottom === 'tuck'
        && !Object.entries(options).some(([key, value]) => key !== 'bottom' && !!value)
        && params.flapSizes?.standard === true
        && !Object.entries(params.flapSizes).some(([key, value]) => key !== 'standard' && value !== undefined);
    const base = measured || (params.flapSizes && !standardStraight && !doubleTray) || options.cosmeticsJar || reverse100010
        ? {
            ...resolveFlaps(reverse100010 ? { ...params, flapSizes: { standard: true } } : params),
            ...measuredFlaps,
            ...(options.buttonholeFaceCream
                ? { lockNotch: params.flapSizes?.lockNotch ?? 0.5, lockRadius: params.flapSizes?.lockRadius ?? 0.5 }
                : {}),
        }
        : null;
    // The board's caliper moves the details Pacdora moves with it (pacdoraTuckBoard), as an
    // offset from the 0.5 mm sheet these sizes were taken from, so 0.5 mm stays as it was. Only the
    // reverse tuck nets it was measured on (100010, 10001029, 10201103) follow it.
    const follows = !!base && !measured && mode === 'reverse' && !pac && params.style !== 'macaron' && !hang
        && !options.partyFavor && !options.arcOverlap && !options.cosmeticsJar && Math.abs(t - 0.5) > 1e-9;
    const profile = follows ? pacdoraTuckBoard(t) : null;
    const drop10201103 = buttonhole && profile && t < .5
        ? round05(lerpTable([[.2, .3], [.26, .4], [.27, .4], [.32, .5], [.33, .5], [.35, .5], [.42, .65], [.46, .7], [.5, .75]], t)) : null;
    const board = profile && drop10201103 !== null
        ? { ...profile, lockOffset: drop10201103, lockNotch: drop10201103 } : profile;
    const moved = (key: Exclude<keyof typeof BOARD_050, 'raise' | 'trim'>) => Math.max(0, base![key] + board![key] - BOARD_050[key]);
    const boardRaise = board ? Math.max(-base!.dustOffset, board.raise - BOARD_050.raise) : 0;
    // Even without flapSizes, a plain reverse or straight tuck follows the board the way Pacdora does:
    // the body — and so the overall sheet height — shrinks 1 mm per mm of board, from 0.5 mm board up.
    // Measured on Tuck End Window 100242 at 0.5, 0.8, 1, 1.5 and 2 mm (docs/pacdora-reverse-engineering/
    // tuck-window-100242.md); the 2.5–3 mm reads were dropped for Pacdora's redraw lag but fit the same
    // −1 mm/mm line, and the parent's 3 mm reference (535.0) sits on it too. The flap shapes stay as they
    // are drawn and only this height moves, so 0.5 mm board keeps today's geometry. Pacdora also narrows
    // the last side wall by 0.5 mm, which is not applied here (its dust flap keeps the full width, so the
    // overall width is unchanged). The specials that own their board rule (auto lock, macaron, hang tab,
    // party favor, arc overlap, buttonhole, cosmetics jar) and the flapSizes/measured paths are excluded.
    const plain = !base && !pac && !measured && params.style !== 'macaron' && !hang
        && !options.partyFavor && !options.arcOverlap && !options.buttonholeFaceCream && !options.cosmeticsJar
        && (mode === 'reverse' || mode === 'straight');
    const plainBoard = plain ? Math.max(0, t - 0.5) : 0;
    const set = base && board
        ? (() => {
            const dustOffset = base.dustOffset + boardRaise;
            const tuckGap = moved('tuckGap');
            return {
                ...base,
                dustOffset,
                tuckGap,
                lockOffset: Math.min(moved('lockOffset'), Math.max(0, base.tuck - 1)),
                lockNotch: buttonhole && t >= 1 ? base.lockNotch + t - BOARD_050.lockRadius : moved('lockNotch'),
                lockRadius: Math.min(moved('lockRadius'), Math.max(0, base.lock - tuckGap)),
                dustGap: moved('dustGap'),
                // The round relief has to reach the lowered crease.
                dustRelief: dustOffset > 0 ? Math.max(moved('dustRelief'), dustOffset + 0.05) : 0,
                dustLidGap: moved('dustLidGap'),
                dustLidFoot: moved('dustLidFoot'),
                dustLidTop: moved('dustLidTop'),
            };
        })()
        : base;
    const shaped = pac || !!set;
    const glue = options.partyFavor ? Math.max(1, set?.glue ?? 25) : set ? set.glue : backFlaps ? backFlaps.glue : pac ? clamp(W * AUTO_LOCK_TOP.glue, 8, 16) : clamp(W * 0.3, 8, 16);
    // Pacdora's allowances: the lid's crease sits a little above the other walls' tops, and the
    // last side wall is a little narrower so the glue joint does not bulge.
    const raise = auto105014?.raise ?? (backBoard ? backBoard.raise : set ? set.dustOffset : pac ? AUTO_LOCK_TOP.lidRaise : 0);
    // The macaron box's height is that of its front, between the lids' creases: the other walls are lower.
    const macaron = params.style === 'macaron';
    // Pacdora keeps the body (long walls) at the full depth D and takes the board off the end
    // flaps instead; measured on 100242 (body = D at 0.5 and 1.5 mm) and on its square default
    // (body 300.6 ≈ D 301.1). So the plain-board shrink comes off the top tuck (below), not here.
    // On the Body Lotion reference, the 120 mm body is measured between the raised lid crease
    // and the opposing side crease (119.5 mm between side creases on 0.5 mm board).
    const D = macaron ? size.D - 2 * raise : (buttonhole || bodyLotion || reverse100010 || auto105014 || backOpen) ? size.D - raise : size.D - (measured ? t : 0) - boardRaise;
    /** How far the creases beside the front run on past the side walls' ends, to the lids'. */
    const frontOver = macaron ? raise : 0;
    // Party Favor 112030: the last wall is 0.5 mm narrower, 1 mm from 0.8 mm board up (measured at 0.5 and 1–3 mm).
    // Plain straight tuck (Pacdora 102600): the last side wall is 0.5 mm narrower so the overall width is
    // W − 0.5 (59.5 at W = 60, 99.5 at W = 100), live-measured on Pacdora 102600 via the Chrome extension
    // (2026-12-20): 120×60×160 t0.5 = 375.5×309.25; 120×100×160 = 455.5×389.25. The trim is a constant 0.5 mm
    // (not board-scaled), so the overall width does not move with the board — matching tuckBoardReactivity.
    // 102010 Manufacture. The 16 mm bottom tongue and 15 mm top tuck
    // were measured at this box size. Leave edited flaps and variants alone.
    const snap102010 = plain && mode === 'reverse' && bottom === 'snap-lock' && params.style === 'reverse-tuck'
        && !Object.entries(options).some(([key, value]) => key !== 'bottom' && !!value)
        && Math.abs(L - 120.6) < .001 && Math.abs(W - 60.6) < .001 && Math.abs(size.D - 161.1) < .001;
    const plainStraightTrim = plain && mode === 'straight' ? 0.5 : 0;
    // A bare plain reverse tuck (Pacdora 100010): a tuck-bottom reverse tuck with no window and no
    // double-tray bottom. Only this box follows Pacdora's last-wall trim and constant tuck reach; the
    // window box, the double-tray (100242 / 100010) and the snap-lock/auto-lock bottoms keep their own
    // geometry (they set options, so they are not the measured 100010 sheet).
    const plainReverse = plain && mode === 'reverse' && bottom === 'tuck' && !options.window && !doubleTray;
    // Plain reverse tuck (Pacdora 100010): the last side wall is likewise 0.5 mm narrower, so the
    // overall width is W − 0.5 (59.5 at W = 60, 99.5 at W = 100), live-measured on Pacdora 100010 via
    // the Chrome extension (2026-12-20): 120×60×160 t0.5 = 375.5×309; 120×100×160 = 455.5×389. The trim
    // is a constant 0.5 mm (not board-scaled), matching the straight path and tuckBoardReactivity.
    const plainReverseTrim = plainReverse ? 0.5 : 0;
    const plainTrim = snap102010 ? pacdoraTuckBoard(t).trim : plainStraightTrim || plainReverseTrim;
    const W2 = (buttonhole || bodyLotion || reverse100010) ? W - pacdoraTuckBoard(t).trim : macaron ? W - clamp(t, 0.3, 1) : pac ? W - (auto105014?.trim ?? backBoard?.trim ?? AUTO_LOCK_TOP.side2Trim)
        : W - (measured ? t : 0) - (board ? board.trim - BOARD_050.trim : 0) - (options.partyFavor ? (t >= 0.8 ? 1 : 0.5) : 0) - plainTrim;
    const glueTaper = options.partyFavor ? Math.min(W * 15 / 160, D / 4) : set ? glue * Math.tan((set.glueAngle * Math.PI) / 180) : Math.min(glue * 0.25, D / 8);
    // Plain straight tuck (Pacdora 102600): each end closure is the lid (= W) plus a tuck of a constant
    // 14.625 mm, so the closure is W + 14.625 at any W (74.625 at W = 60, 114.625 at W = 100) — live-measured
    // on Pacdora 102600 via the Chrome extension (2026-12-20): 120×60×160 t0.5 = 375.5×309.25; 120×100×160 =
    // 455.5×389.25. The tuck is not proportional to W (same 14.625 at W = 60 and W = 100). The board still
    // shrinks the top tuck 1 mm/mm above the 0.5 mm sheet via tuckHeight's plainBoard term (reactivity kept).
    // Plain reverse tuck (Pacdora 100010): each end closure is the lid (= W) plus a tuck of a constant
    // 14.5 mm, so the closure is W + 14.5 at any W (74.5 at W = 60, 114.5 at W = 100) — live-measured on
    // Pacdora 100010 via the Chrome extension (2026-12-20): 120×60×160 t0.5 = 375.5×309; 120×100×160 =
    // 455.5×389. The tuck is not proportional to W (same 14.5 at W = 60 and W = 100). The board still
    // shrinks the top tuck 1 mm/mm above the 0.5 mm sheet via tuckHeight's plainBoard term.
    const tuck = set ? set.tuck : backFlaps ? backFlaps.tuck : pac ? Math.min(clamp(W * AUTO_LOCK_TOP.tuck, 8, 15), D / 2)
        : plain && mode === 'straight' ? Math.min(14.625, D / 2)
            : plainReverse ? Math.min(14.5, D / 2) : Math.min(clamp(W * 0.25, 8, 25), D / 2);
    const shoulder = set ? set.lock : backFlaps ? backFlaps.lock : pac ? Math.min(AUTO_LOCK_TOP.shoulder, L * 0.08) : Math.min(6, L * 0.07);
    const snapDrop = t <= .5 ? round05(lerpTable([[.2,.3],[.26,.4],[.27,.4],[.32,.5],[.35,.5],[.42,.65],[.46,.7],[.5,.75]], t)) : t;
    const drop = snap102010 ? snapDrop : backBoard && backField('lockOffset') ? backBoard.lockOffset : set ? set.lockOffset : pac ? (auto105014?.drop ?? AUTO_LOCK_TOP.drop) : TUCK_DROP;
    // 106010 DXFs: the shoulder nick runs one board past the tuck crease.
    const nick = backField('lockNotch') ? Math.max(t, 0.5) : set ? set.lockNotch : pac ? AUTO_LOCK_TOP.nick : TUCK_NICK;
    const tuckRadius = set ? set.tuckRadius : backFlaps ? backFlaps.tuckRadius : pac ? Math.min(AUTO_LOCK_TOP.radius, tuck * 0.55) : Math.min(11, tuck * 0.7);
    // Pacdora measures the tuck from its crease; pacdoraTuckFlap from the lid's top edge.
    const tuckHeight = snap102010 ? Math.max(1, 15 - drop) : shaped ? tuck - drop : Math.max(0, tuck - plainBoard);
    const dust = set ? set.dust : backFlaps ? backFlaps.dust : pac ? Math.min(W * AUTO_LOCK_TOP.dust, L * 0.45) : Math.min(L * 0.45, W * 0.9);
    // Custom calipers without an exact stock drawing keep the 102010 dust reach.
    const dustHeight = snap102010 && snapCustomCaliper(params, params.measuredEditorStock ?? '') !== undefined
        ? 38 : dust * .85;
    // 106010: the dust relief radius grows with the board (0.65 at t=0.5,
    // 1.2/1.45/1.8/3 on N/F/E/B); a fixed 0.65 made asin(raise/r) NaN on
    // corrugated, emptying the dust flaps and the overall size.
    const backRelief = backField('dustRelief') ? backBoard!.dustRelief : set?.dustRelief ?? 0.65;
    const corner = backOpen ? cornerRelief(backRelief, raise) : set ? cornerRelief(set.dustRelief, set.dustOffset) : { standOff: AUTO_LOCK_TOP.dustRelief, dip: [] };
    const dustShape: DustShape | undefined = backOpen && !set
        ? {
            angle: 13, radius: backFlaps!.dustRadius, gap: backBoard!.dustGap, foot: backFlaps!.dustFoot,
            shoulder: pt(3, 3), lidFoot: pt(backBoard!.dustLidFoot, backBoard!.dustLidFoot), lidTop: backBoard!.dustLidTop,
            standOff: corner.standOff,
        }
        : set
        ? {
            angle: set.dustAngle,
            radius: set.dustRadius,
            gap: backField('dustGap') ? backBoard!.dustGap : set.dustGap,
            foot: set.dustFoot,
            shoulder: pt(set.dustShoulderWidth, set.dustShoulderHeight),
            lidFoot: backOpen
                ? pt(backField('dustLidGap') ? backBoard!.dustLidFoot : set.dustLidGap,
                    backField('dustLidFoot') ? backBoard!.dustLidFoot : set.dustLidFoot)
                : pt(set.dustLidGap, buttonhole ? set.dustLidGap : set.dustLidFoot),
            lidTop: backField('dustLidTop') ? backBoard!.dustLidTop
                : buttonhole ? set.dustLidFoot + (board ? board.dustLidTop - board.dustLidFoot - 1 : 0) : set.dustLidTop,
            standOff: corner.standOff,
        }
        : undefined;
    const backLockRadius = backField('lockRadius') ? backBoard!.lockRadius : set?.lockRadius ?? backBoard?.lockRadius;
    const backTuckGap = backField('tuckGap') ? backBoard!.tuckGap : set?.tuckGap ?? backBoard?.tuckGap ?? TUCK_INSET;
    /** 106010: wall creases stop at the bottom relief arc's top. */
    const wallCreaseEnd = backBoard ? D - (backBoard.bottomReliefRadius - backBoard.bottomReliefCentre) : D;
    const dustGap = dustShape?.gap ?? backBoard?.dustGap ?? AUTO_LOCK_TOP.dustGap;
    const tab = set?.hangTab ?? clamp(D * 0.3, 25, 50);
    const euro = { width: set?.hangHoleWidth ?? Math.min(L * 0.4, 32), height: set?.hangHoleHeight ?? 8 };

    const xBack = 0;
    const xSide1 = L;
    const xFront = L + W;
    const xSide2 = 2 * L + W;

    // Straight tuck (and hang-tab reverse tuck) places the top lid on the front panel, matching Pacdora.
    const topParent = hang || mode === 'straight' ? 'front' : 'back';
    const xTop = topParent === 'front' ? xFront : xBack;
    const lidY = -raise;
    // Reverse tuck: the bottom lid is on the other long panel from the top lid; straight: the same one.
    const bottomOn = mode === 'reverse' ? (topParent === 'back' ? 'front' : 'back') : topParent;
    /** A long wall, carried on to the creases of the lids it has. */
    const longWall = (id: 'back' | 'front', x: number) => {
        const top = topParent === id ? lidY : 0;
        return rect(x, top, L, D - top + (set && bottom === 'tuck' && bottomOn === id ? raise : 0));
    };
    /** Whether side wall `n`'s corner at the lid's end of its dust flap is next to that lid's wall. */
    const nextToLid = (n: string, lidOn: 'back' | 'front') => !(n === '2' && lidOn === 'back');
    const lidAtStart = (n: string, lidOn: 'back' | 'front') => (lidOn === 'back') === (n === '1');
    /** A side wall, with the round reliefs at the corners next to the lids. */
    const sideWall = (n: '1' | '2', x: number, w: number): Pt[] => {
        const bite = (lidOn: 'back' | 'front', start: boolean) =>
            nextToLid(n, lidOn) && lidAtStart(n, lidOn) === start
                ? (backOpen && lidOn === topParent && backRelief > raise
                    ? arcPoints(pt(backRelief, -raise), backRelief, Math.PI, Math.asin(raise / backRelief), 12)
                    : measured && set ? arcPoints(pt(set.dustRelief, -raise), set.dustRelief, Math.PI, Math.asin(raise / set.dustRelief), 30) : corner.dip)
                    .map((q) => pt(start ? x + q.x : x + w - q.x, q.y))
                : [];
        const low = (points: Pt[]) => (bottom === 'tuck' ? points.map((q) => pt(q.x, D - q.y)) : []);
        if (measured) {
            const end = (points: Pt[], fallback: Pt) => points.length ? points : [fallback];
            return [
                ...end(bite(topParent, true), pt(x, 0)),
                ...end(bite(topParent, false).reverse(), pt(x + w, 0)),
                ...end(low(bite(bottomOn, false)), pt(x + w, D)),
                ...end(low(bite(bottomOn, true)).reverse(), pt(x, D)),
            ];
        }
        return [
            ...[pt(x, 0), ...bite(topParent, true), ...bite(topParent, false).reverse(), pt(x + w, 0)],
            ...[pt(x + w, D), ...low(bite(bottomOn, false)), ...low(bite(bottomOn, true)).reverse(), pt(x, D)],
        ];
    };

    const back: Panel = {
        id: 'back',
        name: 'Back',
        polygon: hang ? rect(xBack, -tab, L, D + tab + (set && bottom === 'tuck' && bottomOn === 'back' ? raise : 0)) : longWall('back', xBack),
        hinge: hinge(pt(xSide1, measured || buttonhole ? -raise : 0), pt(xSide1, backOpen ? wallCreaseEnd : D)),
        parentId: 'side-1',
        foldAngle: 90,
        side: 'outside',
    };
    if (hang) {
        back.holes = [slot(xBack + L / 2, -tab / 2, euro.width, euro.height)];
    }

    const panels: Panel[] = [
        back,
        {
            id: 'side-1',
            name: 'Side 1',
            polygon: sideWall('1', xSide1, W),
            hinge: hinge(pt(xFront, backOpen ? -raise : -frontOver), pt(xFront, backOpen ? wallCreaseEnd : D + frontOver + (measured ? t : 0))),
            parentId: 'front',
            foldAngle: 90,
            side: 'outside',
        },
        {
            id: 'front',
            name: 'Front',
            polygon: options.buttonholeFaceCream && topParent !== 'front'
                ? [...edgeWithThumbNotch(pt(xFront, 0), pt(xFront + L, 0), DOWN, 9, buttonhole ? 48 : 24), pt(xFront + L, D), pt(xFront, D)]
                : longWall('front', xFront),
            foldAngle: 0,
            side: 'outside',
        },
        {
            id: 'side-2',
            name: 'Side 2',
            polygon: sideWall('2', xSide2, W2),
            hinge: hinge(pt(xSide2, backOpen ? -raise : -frontOver), pt(xSide2, backOpen ? wallCreaseEnd : D + frontOver + (measured ? t : 0))),
            parentId: 'front',
            foldAngle: 90,
            side: 'outside',
        },
        {
            id: 'glue',
            name: 'Glue Flap',
            polygon: pac ? autoLockGlueFlap(glue, D, set?.glueAngle, backOpen ? Math.round(glue * AUTO_LOCK_TOP.glueFootRadius) : undefined) : flap(pt(0, 0), pt(0, D), LEFT, glue, glueTaper),
            hinge: pac ? hinge(pt(0, 0), pt(0, backOpen ? wallCreaseEnd : D - AUTO_LOCK_TOP.glueFoot)) : hinge(pt(0, 0), pt(0, D)),
            parentId: 'back',
            foldAngle: 90,
            side: 'inside',
        },
        {
            id: 'top-lid',
            name: 'Top Lid',
            polygon: pacdoraLidPolygon(pt(xTop, lidY), pt(xTop + L, lidY), UP, W, shoulder, drop, backOpen ? backLockRadius : set?.lockRadius ?? backBoard?.lockRadius, buttonhole),
            hinge: hinge(pt(xTop, lidY), pt(xTop + L, lidY)),
            parentId: topParent,
            foldAngle: 90,
            side: 'outside',
            slits: tuckShoulderSlits(pt(xTop, lidY - W), pt(xTop + L, lidY - W), UP, shoulder, drop, nick, backOpen ? backLockRadius : set?.lockRadius ?? backBoard?.lockRadius),
        },
        {
            id: 'top-tuck',
            name: 'Top Tuck',
            polygon: pacdoraTuckFlap(
                ...([pt(xTop, lidY - W), pt(xTop + L, lidY - W), UP, tuckHeight, tuckRadius] as const),
                ...([backOpen ? backTuckGap : set?.tuckGap ?? backBoard?.tuckGap ?? TUCK_INSET, shoulder, drop, set?.tuckAngle ?? 0, backOpen ? backLockRadius : set?.lockRadius ?? backBoard?.lockRadius, measured || buttonhole ? 36 : undefined, buttonhole] as const),
            ),
            hinge: hinge(pt(xTop + shoulder, lidY - W + drop), pt(xTop + L - shoulder, lidY - W + drop)),
            parentId: 'top-lid',
            foldAngle: 90,
            side: 'inside',
        },
    ];

    /** A dust flap in Pacdora's shape on side wall `n`, off the crease at `y`; `lidOn` is the wall the lid there hangs on. */
    const shapedDust = (n: string, y: number, out: Pt, lidOn: 'back' | 'front'): Pick<Panel, 'polygon' | 'hinge'> => {
        const x = n === '1' ? xSide1 : xSide2;
        const w = n === '2' ? W2 : W;
        const lidAtA = lidAtStart(n, lidOn);
        // The lid's end of the flap stands off the wall corner when the lid's wall is next to it.
        const standOff = nextToLid(n, lidOn);
        const relief = standOff ? corner.standOff : 0;
        // The macaron box's narrower last wall already leaves its dust flap's gap.
        // 106010: dust-2's far end is the sheet (glue-joint) edge, no gap.
        const gap = (measured && n === '2' && lidAtA) || (backOpen && n === '2') ? 0 : macaron ? Math.max(0, dustGap - (W - w)) : dustGap;
        const shape = ((measured || macaron || backOpen) && dustShape) ? { ...dustShape, gap } : dustShape;
        return {
            polygon: autoLockDustFlap(pt(x, y), pt(x + w, y), out, dust, lidAtA, standOff, shape,
                backOpen ? { radius: backRelief, rise: raise }
                    : (measured || (buttonhole && set && set.dustRelief > 0)) ? { radius: set!.dustRelief, rise: raise } : undefined),
            // 106010 DXF crease extents: dust-1 runs dustCreaseInset in
            // from the back corner to the relief stand-off from the front
            // corner; dust-2 (glue-joint side) from the stand-off to the
            // sheet edge. Both grow with the board.
            hinge: backOpen
                ? (n === '1' ? hinge(pt(x + backBoard!.dustCreaseInset, y), pt(x + w - corner.standOff, y)) : hinge(pt(x + corner.standOff, y), pt(x + w, y)))
                : lidAtA ? hinge(pt(x + relief, y), pt(x + w - gap, y)) : hinge(pt(x + gap, y), pt(x + w - relief, y)),
        };
    };

    const walls = { back: xBack, side1: xSide1, front: xFront, side2: xSide2 };
    const tuckShape = set ? { reach: tuck, radius: tuckRadius, shoulder, drop, nick, inset: set.tuckGap, lean: set.tuckAngle, slitRadius: set.lockRadius, raise, capSteps: measured ? 36 : undefined } : undefined;
    const autoShape = auto105014
        ? { ...AUTO_LOCK, gap: auto105014.gap, hook: 18, hookRadius: AUTO_LOCK.r, tabRadius: AUTO_LOCK.r }
        : backOpen
            ? {
                hook: set?.autoHook ?? backFlaps!.autoHook,
                hookRadius: set?.autoRadius ?? AUTO_LOCK.r,
                step: set?.autoStep ?? AUTO_LOCK.step,
                lean: set?.autoAngle ?? AUTO_LOCK.lean,
                gap: backField('autoGap') ? backBoard!.bottomGap : set?.autoGap ?? AUTO_LOCK.gap,
                tabEdge: set?.autoTabGap ?? backFlaps!.autoTabGap,
                tabRadius: set?.autoTabRadius ?? AUTO_LOCK.r,
                sideLean: set?.autoSideAngle ?? AUTO_LOCK.sideLean,
                notch: set?.autoRelief ?? backFlaps!.autoRelief,
                exact106010: true,
                bottomReliefRadius: backBoard!.bottomReliefRadius,
                bottomReliefCentre: backBoard!.bottomReliefCentre,
                creaseShift: backBoard!.creaseShift,
                notchOffset: backBoard!.notchOffset,
            }
        : set && pac
            ? {
                hook: set.autoHook,
                hookRadius: set.autoRadius,
                step: set.autoStep,
                lean: set.autoAngle,
                gap: set.autoGap,
                tabEdge: set.autoTabGap,
                tabRadius: set.autoTabRadius,
                sideLean: set.autoSideAngle,
                notch: set.autoRelief,
            }
            : undefined;
    const bottomKind = doubleTray ? 'auto-lock' : bottom;
    // Plain straight tuck: the bottom tuck reaches the same constant 14.625 mm past the lid as the top
    // (keeps the two ends symmetric), and the last side wall's bottom dust flap narrows with the 0.5 mm
    // last-wall trim so no dust flap extends past the trimmed last wall (Pacdora 102600, see above).
    // Plain reverse tuck: the bottom tuck reaches the same constant 14.5 mm past the lid as the top
    // (keeps the two ends symmetric), and the last side wall's bottom dust flap narrows with the 0.5 mm
    // last-wall trim so no dust flap extends past the trimmed last wall (Pacdora 100010, see above).
    const plainStraightBottomReach = plain && mode === 'straight' ? Math.min(14.625, D / 2) : undefined;
    const plainReverseBottomReach = plainReverse ? Math.min(14.5, D / 2) : undefined;
    const plainBottomReach = plainStraightBottomReach ?? plainReverseBottomReach;
    const bottoms = bottomPanels(bottomKind, walls, L, W, D, t, bottomOn, W2, snap102010 ? 16 : options.partyFavor ? W * 32 / 160 : undefined, tuckShape, autoShape, !!(options.buttonholeFaceCream || options.partyFavor), options.partyFavor ? W * 21 / 160 : undefined, options.partyFavor ? W * 8 / 160 : undefined, plainBottomReach, buttonhole, !!options.partyFavor, snap102010 ? W2 : undefined).map((panel) =>
        !panel.id.startsWith('bottom-dust-')
            ? panel
            : set
                ? { ...panel, ...shapedDust(panel.id.slice(-1), D, DOWN, bottomOn) }
                : (() => {
                    const trimX = (x: number) => plainTrim && panel.id === 'bottom-dust-2' ? xSide2 + (x - xSide2) * (W2 / W) : x;
                    return {
                        ...panel,
                        polygon: panel.polygon.map((p) => pt(trimX(p.x), D + (p.y - D) * 0.85)),
                        hinge: panel.hinge ? hinge(pt(trimX(panel.hinge.a.x), panel.hinge.a.y), pt(trimX(panel.hinge.b.x), panel.hinge.b.y)) : panel.hinge,
                    };
                })(),
    );
    if (bottomKind === 'tuck') {
        // Keep the original panel order (lid, tuck, then dust flaps after the top ones).
        panels.push(...bottoms.filter((p) => !p.id.startsWith('bottom-dust')));
    }

    // Dust flaps on both side panels, top and bottom.
    for (const [sideId, x] of [
        ['side-1', xSide1],
        ['side-2', xSide2],
    ] as const) {
        const n = sideId.slice(-1);
        const lidAtA = (topParent === 'back' && n === '1') || (topParent === 'front' && n === '2');
        // Plain straight/reverse tuck: the last side wall's top dust flap narrows with the 0.5 mm last-wall
        // trim, so it does not reach past the trimmed last wall edge (Pacdora 102600 / 100010, see above).
        const dustW = plainTrim && n === '2' ? W2 : W;
        panels.push({
            id: `top-dust-${n}`,
            name: `Top Dust Flap ${n}`,
            ...(shaped
                ? shapedDust(n, 0, UP, topParent)
                : {
                    polygon: pacdoraDustFlap(pt(x, 0), pt(x + dustW, 0), UP, dustHeight, lidAtA, hang ? 1.5 : 0),
                    hinge: hinge(pt(x, 0), pt(x + dustW, 0)),
                }),
            parentId: sideId,
            foldAngle: auto105014 || (snap102010 && params.snapLock102010) ? 90 : 92,
            side: 'inside',
        });
        if (bottomKind === 'tuck') panels.push(bottoms.find((p) => p.id === `bottom-dust-${n}`)!);
    }
    if (bottomKind !== 'tuck') panels.push(...bottoms);

    if (hang) {
        // Second ply of the hang tab, folded down behind the first and glued.
        panels.push({
            id: 'hang-tab',
            name: 'Hang Tab (inner ply)',
            polygon: rect(xBack, -2 * tab, L, tab),
            hinge: hinge(pt(xBack, -tab), pt(xBack + L, -tab)),
            parentId: 'back',
            foldAngle: 180,
            side: 'inside',
            holes: [slot(xBack + L / 2, -1.5 * tab, euro.width, euro.height)],
        });
    }

    if (buttonhole && set) alignButtonholeRoots(panels, L, W, W2, D, t, glue, glueTaper, raise, set.dustRelief);
    if (auto105014) fitAutoLock105014(panels, auto105014);
    const timed = panels.map(withTiming(bottom, hang));
    // 105014 White 350. HBR/FBR rest 1.8° below their long flaps when
    // closed. Keep the glued linkage intact while the carton collapses.
    if (auto105014?.t === 0.5 && params.white350Pose) {
        for (const panel of timed) {
            if (panel.foldLink?.role === 'tab-in') panel.foldLink.closedBiasDeg = -1.8;
        }
    }
    if (macaron) {
        // A sixth of the front's width and a ninth of its height in from its edges.
        const window = roundedRect(xFront + L / 6, lidY + size.D / 9, (L * 2) / 3, (size.D * 7) / 9, 2);
        return timed.map((p) => (p.id === 'front' ? { ...p, holes: [window] } : p));
    }
    return withWindow(timed, 'front', options.window);
}

/** Pacdora-aligned 0–25% tube stages when paired with a snap-lock bottom (bottom spans 25–75%). */
const SNAP_LOCK_TUCK_STAGES: Record<string, [number, number]> = {
    'side-1': [0, 0.08],
    back: [0.05, 0.14],
    front: [0.05, 0.14],
    glue: [0.12, 0.2],
    'side-2': [0.17, 0.25],
    'top-dust-1': [0.75, 0.875],
    'top-dust-2': [0.75, 0.875],
    'top-tuck': [0.83, 0.91],
    'top-lid': [0.875, 1],
};

/**
 * Auto lock (crash lock) bottom box, assembled the way the real carton is made and used, seen from
 * below with the front wall on top:
 *
 *   0–15%    the walls fold into a tube;
 *   16–26%   the front long flap folds right in, flat against the inside of its wall;
 *   26–36%   the back long flap the same;
 *   36–42%   each long flap's glue tab folds back on its 45° crease, where the glue goes;
 *   42–47%   both side flaps fold right in against their walls;
 *   48–57%   the tube is folded flat (the back and side 2 creases fold right over, the other two
 *            open out), pressing each side flap onto the glue tab next to it: the flat carton;
 *   60–73%   the flat carton is opened: the bottom swings down from inside and locks by itself;
 *   75–100%  the top closes (dust flaps, tuck, lid).
 *
 * From the flat carton on the bottom follows the corners (`Panel.foldLink`, crashLockAngles in
 * three/foldTree.ts). The four walls share one stage so they stay a closed tube while flattening.
 */
export const AUTO_LOCK_TIMES = {
    tube: 0.15,
    glue: { front: [0.16, 0.26], back: [0.26, 0.36], tabs: [0.36, 0.42], sides: [0.42, 0.47] },
    flatten: [0.48, 0.57],
    open: [0.6, 0.73],
} as const;

const AUTO_LOCK_WALL_STAGE: [number, number] = [0, AUTO_LOCK_TIMES.open[1]];

/** Where global time `t` falls in a stage's eased progress (keyframes of a foldCurve). */
const easedAt = ([start, end]: readonly [number, number], t: number) => {
    const x = Math.max(0, Math.min(1, (t - start) / (end - start)));
    return x * x * (3 - 2 * x);
};

/** A wall: shut into the tube over [from, to], then flattened to `flat` and opened again. */
function autoLockWall(from: number, to: number, flat: number): Pick<Panel, 'foldStage' | 'foldCurve'> {
    const at = (t: number) => easedAt(AUTO_LOCK_WALL_STAGE, t);
    const [f0, f1] = AUTO_LOCK_TIMES.flatten;
    return {
        foldStage: [...AUTO_LOCK_WALL_STAGE],
        foldCurve: [
            ...(from > 0 ? [{ at: at(from), angle: 0 }] : []),
            { at: at(to), angle: 90 },
            { at: at(f0), angle: 90 },
            { at: at(f1), angle: flat },
            { at: at(AUTO_LOCK_TIMES.open[0]), angle: flat },
        ],
    };
}

const [FLAT_FROM, FLAT] = AUTO_LOCK_TIMES.flatten;
type LinkRole = NonNullable<Panel['foldLink']>['role'];
/** Driven by the corner's linkage once the carton is flat (and while it is opened). */
const linked = (corner: string, role: LinkRole, from: number = FLAT) => ({ foldLink: { corner, role, from } });

const { glue: GLUE } = AUTO_LOCK_TIMES;
/** A long flap folded right in, its glue tab folded back after, its hook flat with it. */
const longFlap = (id: 'front' | 'back', corner: string): Record<string, Partial<Panel>> => ({
    [`bottom-${id}`]: { foldStage: [...GLUE[id]], foldAngle: 180, ...linked(corner, 'flap-in') },
    [`bottom-${id}-glue-tab`]: { foldStage: [...GLUE.tabs], foldAngle: -180, ...linked(corner, 'tab-in') },
    [`bottom-${id}-hook`]: { foldStage: [...GLUE[id]], ...linked(corner, 'hook', FLAT_FROM) },
});

const AUTO_LOCK_MOTION: Record<string, Partial<Panel>> = {
    ...Object.fromEntries(Object.entries(SNAP_LOCK_TUCK_STAGES).map(([id, stage]) => [id, { foldStage: stage }])),
    // The back and side 2 creases fold right over when the tube is flattened, side 1's and the glue
    // joint open out straight.
    'side-1': autoLockWall(0, 0.05, 0),
    back: autoLockWall(0.03, 0.09, 180),
    glue: autoLockWall(0.07, 0.12, 0),
    'side-2': autoLockWall(0.1, 0.15, 180),
    ...longFlap('front', 'side-2'),
    ...longFlap('back', 'back'),
    'bottom-side-1': { foldStage: [...GLUE.sides], foldAngle: 180, ...linked('back', 'side-in') },
    'bottom-side-2': { foldStage: [...GLUE.sides], foldAngle: 180, ...linked('side-2', 'side-in') },
};

/**
 * Fold timing for the panels the shared tuck stages (TUCK_STAGES) do not cover: the hang tab's
 * second ply is glued down at the factory while the sheet is still flat, and a self-locking
 * bottom closes in 25%–75% (Pacdora 102010 snap lock, Pacdora auto lock).
 */
function withTiming(bottom: string, hang: boolean) {
    return (p: Panel): Panel => {
        if (p.id === 'hang-tab') return { ...p, foldStage: [0, 0.08], foldBiasDeg: -0.3 };
        if (hang && p.id === 'top-tuck') return { ...p, foldFollow: 'tuck', foldBiasDeg: 0.45 };
        if (p.id === 'top-tuck' || p.id === 'bottom-tuck') return { ...p, foldFollow: 'tuck-insert' };
        if (bottom === 'snap-lock') {
            return SNAP_LOCK_TUCK_STAGES[p.id] ? { ...p, foldStage: [...SNAP_LOCK_TUCK_STAGES[p.id]] } : p;
        }
        if (bottom === 'auto-lock') {
            return AUTO_LOCK_MOTION[p.id] ? { ...p, ...structuredClone(AUTO_LOCK_MOTION[p.id]) } : p;
        }
        return p;
    };
}

// Where the dust flaps reach the opposite wall, guide the tongue all
// the way to it. The lid stops short by the distance from its shoulder
// to the tuck score. Hold this allowance until the last degree of travel.
export function guideTuckInsertion(panels: Panel[], width: number) {
    for (const end of ['top', 'bottom']) {
        const tuck = panels.find(p => p.id === end + '-tuck');
        const lid = panels.find(p => p.id === end + '-lid');
        if (!tuck?.hinge || !lid?.hinge || !tuck.foldFollow || tuck.tuckInsertionClearance !== undefined) continue;
        const gap = width - Math.abs(tuck.hinge.a.y - lid.hinge.a.y);
        if (gap <= 1e-7) continue;
        tuck.tuckInsertionClearance = gap;
        tuck.tuckInsertionRelease = .01;
    }
}

function tuckEnd(params: BoxParams, mode: 'reverse' | 'straight'): DielineResult {
    const bleed = params.flapSizes?.bleed === undefined ? undefined : resolveFlaps(params).bleed;
    if (mode === 'reverse' && params.options?.doubleTray && params.options.window) {
        const measured = window100242Profile(params);
        if (measured) return measuredWindow100242(measured, bleed);
    }
    if (mode === 'reverse' && params.options?.partyFavor) {
        const measured = party112030Profile(params);
        if (measured) return measuredParty112030(tuckEndPanels(params, mode), measured, bleed);
    }
    if (mode === 'reverse' && params.options?.arcOverlap) {
        const measured = arc109020Profile(params);
        if (measured) return measuredArc109020(measured, bleed);
    }
    if (mode === 'reverse' && params.options?.buttonholeFaceCream) {
        const measured = cream10201103Profile(params, bleed);
        if (measured) return measuredSnapLock(tuckEndPanels({ ...params, flapSizes: undefined }, mode), measured, 10201103, bleed);
    }
    if (mode === 'reverse' && params.snapLock102010) {
        const measured = snap102010Profile(params);
        if (measured) return measuredSnapLock(tuckEndPanels({ ...params, flapSizes: undefined }, mode), measured, 102010, bleed);
    }
    if (mode === 'reverse' && params.autoLock105014) {
        const measured = autoLockProfile(params);
        if (measured) return measuredAutoLock105014(tuckEndPanels({ ...params, flapSizes: undefined }, mode), measured, bleed);
    }
    if (mode === 'reverse' && params.options?.hangTab && params.options.window) {
        const measured = hangingProfile(params);
        if (measured) {
            const base = { ...params, flapSizes: { standard: true } };
            return measuredHangingWindow(base, tuckEndPanels(base, mode), measured, bleed ?? measured.bleedMm);
        }
    }
    const panels = tuckEndPanels(params, mode);
    if (mode === 'straight') {
        const measured = gift102610Profile(params);
        if (measured) return measuredGift102610(panels, measured, bleed);
        fitGiftTuck102610(params, panels);
    }
    if (mode === 'reverse' && (params.reverseTuck100010 || (params.measuredPaperPreset && params.options?.bodyLotion))) {
        const measured = measuredReverseTuck(params, panels, bleed);
        if (measured) return measured;
    }
    if (mode === 'straight' && params.straightTuck102600) {
        const measured = straightTuck102600(params, panels, bleed);
        if (measured) return measured;
    }
    if (params.options?.arcOverlap) {
        // Pacdora 109020, measured on its 163.5 × 62 × 208 mm sheet at 0.8–3 mm board
        // (docs/pacdora-reverse-engineering/arc-overlap-109020.md): the front is one caliper
        // narrower than the back and so is the last side; the front's creases sit one step
        // inside the back's and the sides' two steps; the flaps shorten as the board thickens.
        const { L, W, D, t } = dims(params);
        const walls = ['back', 'side-1', 'front', 'side-2'] as const;
        const step = Math.min(boardStep(t), D / 8);
        const Lf = Math.max(1, L - t), Ws = Math.max(1, W - t);
        const widths = [L, W, Lf, Ws], starts = [0, L, L + W, L + W + Lf];
        /** How far each wall's creases sit inside the back's. */
        const sink = [0, 2 * step, step, 2 * step];
        const frontReach = Math.max(1, t < .8 ? W - 1 : t < 1.5 ? W - 0.5 - t : Math.min(W - 1 - t, W + 1 - 2 * t));
        // 109020 paper stock: the outer arc, rather than the inset front
        // flap, sets the net height. Existing corrugated profiles start at .8.
        const paperArc = t < .35 ? W - 1 : W - 1 - t;
        const backReach = Math.max(1, t < .8 ? paperArc : Math.min(W - 2, frontReach));
        const sideInset = (w: number) => Math.min(3 + t, w / 4);
        const net = panels.filter(p => ['back', 'side-1', 'front', 'side-2', 'glue'].includes(p.id)).map((p) => {
            const i = walls.indexOf(p.id as typeof walls[number]);
            const fold = (x: number) => hinge(pt(x, 2 * step), pt(x, D - 2 * step));
            if (p.id === 'back') return { ...p, polygon: rect(0, 0, L, D), hinge: fold(starts[1]) };
            if (p.id === 'side-1') return { ...p, polygon: rect(starts[1], sink[1], W, D - 2 * sink[1]), hinge: fold(starts[2]) };
            if (p.id === 'front') return { ...p, polygon: rect(starts[2], sink[2], Lf, D - 2 * sink[2]) };
            if (p.id === 'side-2') {
                const left = starts[3], right = left + Ws, inset = sideInset(Ws), rise = Math.min(inset, D / 4), top = sink[i];
                return { ...p, hinge: fold(left), polygon: [pt(left, top), pt(right - inset, top), pt(right, top + rise), pt(right, D - top - rise), pt(right - inset, D - top), pt(left, D - top)] };
            }
            // GT is the 5 mm end taper, not the width of this full-height flap.
            const reach = Math.max(1, t <= 1.5 ? W - 3 : W - 2 - 2 * step);
            const taper = Math.min(5, D / 4), radius = Math.min(6, reach / 2);
            const outline = [pt(0, 0), pt(-reach, taper), pt(-reach, D - taper), pt(0, D)];
            return { ...p, hinge: hinge(pt(0, 0), pt(0, D)), polygon: fillet(fillet(outline, 2, radius, 8), 1, radius, 8) };
        });
        for (let i = 0; i < walls.length; i++) for (const upper of [true, false]) {
            const x = starts[i], w = widths[i], y = upper ? sink[i] : D - sink[i], sign = upper ? -1 : 1;
            const reach = i === 0 ? backReach : i === 2 ? frontReach : W * 55 / 62;
            const inset = i === 0 ? 0 : i === 2 ? Math.min(1, w / 4) : sideInset(w);
            const left = x + inset, right = x + w - inset;
            let polygon: Pt[] = [pt(left, y)];
            if (i === 0) {
                const r = Math.min(reach, w / 2);
                for (let j = 0; j <= 10; j++) { const a = Math.PI - j * Math.PI / 20; polygon.push(pt(x + r + r * Math.cos(a), y + sign * r * Math.sin(a))); }
                for (let j = 0; j <= 10; j++) { const a = Math.PI / 2 - j * Math.PI / 20; polygon.push(pt(x + w - r + r * Math.cos(a), y + sign * r * Math.sin(a))); }
            } else polygon.push(pt(left, y + sign * reach), pt(right, y + sign * reach));
            polygon.push(pt(right, y));
            if (i !== 0) {
                const radius = Math.min(i === 2 ? 3 : 6, reach / 2, (right - left) / 4);
                polygon = fillet(fillet(polygon, 2, radius, 8), 1, radius, 8);
            }
            net.push({ id: `arc-${upper ? 'top' : 'bottom'}-${i}`, name: i === 0 ? 'Curved end flap' : 'End flap', polygon, parentId: walls[i], hinge: hinge(pt(left,y),pt(right,y)), foldAngle:90, side:'outside' });
        }
        // The cuts between adjacent flaps finish in a round relief just inside the wall.
        // Suppress the straight wall edge across each relief and add the curved cut instead.
        const flapInset = (index: number) => index === 0 ? 0 : index === 2 ? Math.min(1, widths[index] / 4) : sideInset(widths[index]);
        for (let i = 1; i < walls.length; i++) for (const upper of [true, false]) {
            // Every joint has a side wall on one side: the relief sits on that wall's crease.
            const joint = starts[i], y = upper ? 2 * step : D - 2 * step, direction = upper ? 1 : -1;
            const left = joint - flapInset(i - 1), right = joint + flapInset(i);
            const radius = (right - left) / 2, centre = (right + left) / 2;
            const curve = Array.from({ length: 13 }, (_, j) => {
                const angle = Math.PI - Math.PI * j / 12;
                return pt(centre + radius * Math.cos(angle), y + direction * radius * Math.sin(angle));
            });
            const prev = net.find(p => p.id === walls[i - 1])!, next = net.find(p => p.id === walls[i])!;
            const side = i === 2 ? prev : next;
            if (left < joint && prev === side) prev.bends = [...(prev.bends ?? []), { a: pt(left, y), b: pt(joint, y) }];
            if (right > joint && next === side) next.bends = [...(next.bends ?? []), { a: pt(joint, y), b: pt(right, y) }];
            next.slits = [...(next.slits ?? []), ...curve.slice(1).map((b, j) => ({ a: curve[j], b }))];
        }
        return applyArcOverlapReference(buildDielineResult(net, { bleed: bleed ?? 5, tidyBleed: true }), params);
    }
    if (params.options?.partyFavor) {
        const { L, W, t } = dims(params);
        const walls = ['back', 'side-1', 'front', 'side-2'] as const;
        // Pacdora 112030 live manufacture geometry: at 160 mm, each heart rises
        // 200 - 1.25*t from the wall, while the fold is 80 - t/2. Keep
        // those independent so switching stock redraws the cut and fold.
        const partyShoulder = (w: number) => Math.max(1, w * .5 - t / 2);
        const partyRise = (w: number, radius: number) => Math.max(partyShoulder(w) + radius, w * 1.25 - t * 1.25);
        const widths = [L, W, L, W - (t >= 0.8 ? 1 : 0.5)];
        const starts = [0, L, L + W, 2 * L + W];
        const top = panels.filter(p => !p.id.startsWith('top-'));
        walls.forEach((wall, i) => {
            const x = starts[i], w = widths[i], shoulder = partyShoulder(w);
            // The circular lobes extend slightly past their endpoints. Reserve
            // room for that overhang as well as a visible gap between panels.
            const gap = Math.min(3, w * .025), tilt = 0.25, halfLobe = (w - 2 * gap) / 4;
            const radius = halfLobe / Math.cos(tilt);
            const rise = partyRise(w, radius);
            const centerY = -rise + radius;
            const edgeY = centerY + radius * Math.sin(tilt);
            const slitHalf = Math.min(Math.max(Math.min(1, w * .01), t + 0.25), w * .05), mid = x + w / 2;
            let polygon: Pt[] = [pt(x, 0), pt(x + w * .25, -shoulder), pt(x + gap, edgeY)];
            for (let j = 1; j <= 64; j++) {
                const a = Math.PI - tilt + Math.PI * j / 64;
                const px = x + gap + halfLobe + radius * Math.cos(a);
                if (i % 2 && px > mid - slitHalf) continue;
                polygon.push(pt(px, centerY + radius * Math.sin(a)));
            }
            const valleyY = centerY - radius * Math.sin(tilt), slitEnd = -w * .69;
            if (i % 2) {
                polygon.push(pt(mid - slitHalf, valleyY));
                polygon.push(pt(mid - slitHalf, slitEnd - slitHalf));
                for (let j = 0; j <= 12; j++) {
                    const a = Math.PI - Math.PI * j / 12;
                    polygon.push(pt(mid + slitHalf * Math.cos(a), slitEnd - slitHalf + slitHalf * Math.sin(a)));
                }
                polygon.push(pt(mid + slitHalf, valleyY));
            }
            for (let j = 0; j <= 64; j++) {
                const a = Math.PI + tilt + Math.PI * j / 64;
                if (i % 2 && j === 0) continue;
                const px = x + gap + 3 * halfLobe + radius * Math.cos(a);
                if (i % 2 && px < mid + slitHalf) continue;
                polygon.push(pt(px, centerY + radius * Math.sin(a)));
            }
            polygon.push(pt(x + w * .75, -shoulder), pt(x + w, 0));
            // Smooth the two joins where each outer arc meets its sloping side.
            polygon = fillet(polygon, polygon.length - 3, Math.min(3, w * .02), 8);
            polygon = fillet(polygon, 2, Math.min(3, w * .02), 8);
            const cornerRadius = Math.min(0.8, w * .005);
            polygon = fillet(polygon, polygon.length - 2, cornerRadius, 6);
            polygon = fillet(polygon, 1, cornerRadius, 6);
            top.push({ id: `party-heart-${i}`, name: 'Heart closure', polygon, hinge: hinge(pt(x, 0), pt(x + w, 0)), parentId: wall, foldAngle: 90, side: 'outside', creases: [{ a: pt(x + w * .25 + cornerRadius, -shoulder), b: pt(x + w * .75 - cornerRadius, -shoulder) }], ...(i % 2 ? {} : { holes: [roundedRect(mid - slitHalf, -w * .8, slitHalf * 2, w * .6, slitHalf, 8)] }) });
        });
        // The diamonds between the hearts are board too. Their boundary stays a
        // cut, so they are separate faces rather than extra fold lines.
        for (let i = 0; i < 3; i++) {
            const joint = starts[i + 1], left = widths[i], right = widths[i + 1];
            const edge = (w: number) => {
                const gap = Math.min(3, w * .025), tilt = .25;
                const radius = (w - 2 * gap) / (4 * Math.cos(tilt));
                const rise = partyRise(w, radius);
                return { gap, y: -rise + radius * (1 + Math.sin(tilt)) };
            };
            const a = edge(left), b = edge(right);
            top.push({ id: `party-between-${i}`, name: 'Board between heart flaps', polygon: [pt(joint, 0), pt(joint - left * .25, -partyShoulder(left)), pt(joint - a.gap, a.y), pt(joint + b.gap, b.y), pt(joint + right * .25, -partyShoulder(right))], bends: [{ a: pt(joint - a.gap, a.y), b: pt(joint + b.gap, b.y) }], parentId: walls[i + 1], foldAngle: 0, side: 'outside' });
        }
        return applyPartyFavorReference(buildDielineResult(top, { bleed: bleed ?? 3, tidyBleed: true }), params);
    }
    const { W, D } = dims(params);
    guideTuckInsertion(panels, W);
    // When the half-width lock flaps reach the full wall height, the
    // opposing hooks need to stay bent until the tube has opened farther.
    if (params.options?.bottom === 'auto-lock' && W / 2 >= D) {
        for (const p of panels) {
            if (p.foldLink?.role === 'hook') p.foldLink.hookReleaseDeg = 15;
        }
    }
    const result = buildDielineResult(panels, { bleed, tidyBleed: bleed !== undefined,
        creaseHoleEdges: mode === 'reverse' ? hangingWindowScoreEnds(params) : undefined });
    const measuredBleed = mode === 'reverse' && bleed === undefined && windowBleed(params);
    return measuredBleed ? { ...result, ...measuredBleed } : result;
}

export const generateReverseTuck = (params: BoxParams): DielineResult => tuckEnd(params, 'reverse');

export const generateStraightTuck = (params: BoxParams): DielineResult => tuckEnd(params, 'straight');

/** Tuck top, auto (crash) lock bottom: Pacdora's auto lock bottom box (10501002). */
export const generateAutoBottom = (params: BoxParams): DielineResult => tuckEnd(asTuckEnd(params), 'reverse');

/**
 * Macaron box (Pacdora 10263003, from its 60 × 60 × 180 mm sheet in 0.5 mm board: 252.5 × 324.5 mm flat): a
 * straight tuck end carton with a long window in its front. Inside and outside as Pacdora gives them.
 */
export function generateMacaron(asked: BoxParams): DielineResult {
    const params = asTuckEnd(asked);
    const { L, W, D, t } = dims(params);
    const bleed = resolveFlaps(params).bleed;
    const size = (wall: number, height = wall) => ({ length: round(L + wall), width: round(W + wall), depth: round(D + height) });
    const panels = tuckEndPanels(params, 'straight');
    const sizes = { inner: size(-t - 0.1, -3 * t - 0.1), knife: size(0), outer: size(t - 0.1), foldOffset: round(resolveFlaps(params).dustOffset) };
    const measured = measuredMacaron(asked, panels, sizes, bleed);
    if (measured) return measured;
    guideTuckInsertion(panels, W);
    return buildDielineResult(panels, {
        bleed,
        tidyBleed: asked.flapSizes?.bleed !== undefined,
        sizes,
    });
}


/** Bottom tooling reliefs for the Buttonhole Face Cream profile (Pacdora 10201103).
 * Keep the manufacturing contours and folding faces on the same physical panels.
 * Stock-dependent dimensions are based on the .5, 1.5 and 3 mm reference cases.
 */
function alignButtonholeRoots(panels: Panel[], L: number, W: number, W2: number, D: number, t: number, glue: number, taper: number, raise: number, dustR: number) {
    const r = t <= .5 ? .5 : t <= 1.5 ? 1 : 2;
    const z = t <= .5 ? .3 : t <= 1.5 ? .7 : 1.3;
    const a = Math.asin(z / r);
    const s = Math.sqrt(r * r - z * z);
    const cut = (cx: number, aa: number, bb: number) => arcPoints(pt(cx, D + z), r, aa, bb, 36);
    const edge = (x: number, left: boolean) => cut(x, -Math.PI / 2, left ? -a : -Math.PI + a);
    const join = (x: number, left: boolean) => cut(x, left ? -a : -Math.PI + a, left ? 0 : -Math.PI);
    const b = 0, s1 = L, f = L + W, s2 = 2 * L + W, end = s2 + W2;
    const panel = (id: string) => panels.find((p) => p.id === id)!;
    for (const [i, id] of ['back', 'side-1', 'front', 'side-2'].entries()) {
        const A = [b, s1, f, s2][i], B = [s1, f, s2, end][i], p = panel(id);
        const old = p.polygon.slice(0, -2);
        if (id === 'side-1') {
            const upper = dustR > 0 ? arcPoints(pt(s1 + dustR, -raise), dustR, Math.PI, Math.asin(Math.min(1, raise / dustR)), 44) : [pt(s1, 0)];
            p.polygon = [...upper, pt(B, 0), ...edge(B, false), ...edge(A, true).reverse()];
        } else {
            p.polygon = [...old, ...(i === 3 ? [pt(B, D)] : edge(B, false)), ...edge(A, true).reverse()];
        }
        if (p.hinge) p.hinge = { ...p.hinge, b: pt(p.hinge.b.x, D + z - r) };
    }
    const g = panel('glue');
    g.polygon = [pt(0, 0), pt(-glue, taper), pt(-glue, D + z - r - taper), pt(0, D + z - r)];
    g.hinge = hinge(pt(0, 0), pt(0, D + z - r));
    for (const [id, A, B, i] of [['bottom-back', b, s1, 0], ['bottom-side-1', s1, f, 1], ['bottom-front', f, s2, 2], ['bottom-side-2', s2, end, 3]] as const) {
        const p = panel(id);
        const hingeL = pt(A + s, D), hingeR = pt(i === 3 ? B : B - s, D);
        p.hinge = hinge(hingeL, hingeR);
        if (i === 0) {
            p.polygon = [...join(B, false), ...p.polygon.slice(1, -1), ...join(A, true).reverse()];
        } else if (i === 2) {
            p.polygon = [hingeR, ...p.polygon.slice(1, -1), hingeL];
        } else {
            const frontOnLeft = i === 3;
            const x = (u: number) => frontOnLeft ? A + u : B - u;
            const w = B - A;
            const foot = Math.max(1, W / 2 - (t >= 1.5 ? 2 : 2.5));
            const step = Math.max(0, foot - (t >= 3 ? 9 : 10));
            const tipR = Math.min(5, foot - step, foot / 2, W / 4);
            const local = [...arcPoints(pt(0, z), r, -a, 0, 32), pt(r, foot), ...arcPoints(pt(W / 2 - tipR, foot - tipR), tipR, Math.PI / 2, 0, 40), pt(W / 2, step), pt(frontOnLeft ? w : w - s, 0)];
            const placed = local.map((q) => pt(x(q.x), D + q.y));
            p.polygon = signedArea(placed) < 0 ? placed.reverse() : placed;
        }
    }
}
