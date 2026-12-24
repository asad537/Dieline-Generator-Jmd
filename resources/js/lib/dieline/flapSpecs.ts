import { folder151011Stock } from './styles/folder151011Stock';
import { publicRscProfile } from './styles/rsc200010';
import { editorCartonGrade, publicHscProfile } from './styles/editorCartonProfile';
import { giftSleeve128022Grade } from './styles/giftSleeve128022Profile';
import { divider310260Stock } from './styles/divider310260Profile';
import { support310140Row } from './styles/support310140Profile';
import { snap153080Row } from './styles/snap153080Profile';
import { cake11229001Row } from './styles/cake11229001Profile';
import { gift15001103Row } from './styles/gift15001103Profile';
import { flipInsert150170Details } from './styles/flipInsert150170Profile';
import { squareStock } from './styles/square15001001Stock';
import { game160160Stock } from './styles/game160160Profile';
import { lockLid160024Grade } from './styles/lockLid160024Profile';
import { bakery156221Flaps } from './styles/bakery156221Editor';
import { house113000Profile } from './styles/house113000Profile';
import { hex161080Profile } from './styles/hex161080Profile';
import { easy152210Stock } from './styles/easy152210Profile';
import { roof112047Stock } from './styles/roof112047Profile';
import { flipCoverProfile, flipCoverRim } from './flipCoverBoard';
import type { BoxParams, FlapKey } from '../../types/design';
import { dims, fluteMeasured } from './styles/parts';
import { sealEndProfile } from './styles/sealEnd116011';
import { measuredCakeBag } from './styles/cakeBag18022001';
import { measured0409Stock } from './styles/fefco0409-profile';
import { fourCorner120100Grade, isFourCorner120100 } from './styles/fourCorner120100Profile';

/**
 * The flap sizes of the boxes other than the tuck end cartons: which there are, how large each is when
 * the customer has set none, and how far each can go on this box. The generators draw from these same
 * numbers (resolveFlaps), so a box nobody has touched looks as it always did.
 *
 * Names and groups follow Pacdora's Details tab on the same box, in plain words. Pacdora has no such
 * tab on its bakery and hang tab boxes: there the parts people ask about are offered.
 */

/** `code`: what Pacdora calls the size, which has only codes for the smaller ones. */
export type FlapField = { key: FlapKey; label: string; code?: string; readOnly?: boolean };
export type FlapGroup = { key: string; label: string; size: FlapKey; more: FlapField[] };
/** Sets a size's limits (mm, degrees) and gives the size the box has: the customer's, or `base`. */
export type TakeFlap = (key: FlapKey, base: number, min: number, max: number) => number;
export type FlapSpec = { groups: (params: BoxParams) => FlapGroup[]; solve: (params: BoxParams, take: TakeFlap) => void };

const DEG = Math.PI / 180;
/** How much longer and wider the board game box's lid is than its base: the double walls of both, and room between them. */
export const rollLidGrowth = (t: number) => 9 * t + 0.5;
/** How much longer and wider the lid with lock tabs is than its base, crease to crease: the base's end flaps are outside its side walls. */
export const lockLidGrowth = (t: number, offset = t) => ({ length: 4 * t + 2 * (offset - t), width: 5 * t });
/** How much longer than its lock tabs that box's slits are, at each end. */
export const lockSlitRoom = (t: number, lidHeight: number) => Math.min(Math.max(1, t), 4, lidHeight * 0.1);
/** The insert of the flip top box 150170: its panel, as long as the box and as wide, and how deep its flaps are. */
export function linerPanel(params: BoxParams) {
    const { L, W, D, t } = dims(params);
    const height = W - t;
    // Deeper flaps would not swing in past the back wall.
    return { length: L - 12 * t, height, deep: flipInsert150170Details(params)?.linerDepth ?? Math.min(D - (5 / 3) * t, height * 0.7) };
}
/** The cake box's roof (11229001): how long its slopes are, how high it rises, and how far in from the ends the ridge stops. */
export function cakeGableRoof(params: BoxParams, f: { closureAngle: number; tabAngle: number }) {
    const { W, t } = dims(params);
    // The two handles stand back to back in the middle: thicker board leaves the slopes less to span.
    const half = W / 2 - Math.max(0, t - 0.5);
    const rise = half * Math.tan(f.closureAngle * DEG);
    return { roof: half / Math.cos(f.closureAngle * DEG), rise, inset: rise * Math.tan(f.tabAngle * DEG) };
}
/** How far above the ridge the middle of that box's handle knobs is: where its ends, leaning in, pass behind them. */
export const cakeGableKnob = (t: number, f: { hookRadius: number; rootRadius: number; tabAngle: number }) =>
    (2 * (f.hookRadius + f.rootRadius) + 1.214 * Math.max(0.5, t)) / Math.tan(f.tabAngle * DEG);
/** How much longer the sides of a hexagon lid are than its base's: room for three boards and 1 mm between their walls. */
export const hexLidGrowth = (t: number) => ((3 * t + 1) * 2) / Math.sqrt(3);
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const atan = (v: number) => Math.atan(v) / DEG;
/** The steepest end (degrees) a glue flap `glue` wide on a wall `height` tall can have, up to 45. */
const endAngle = (glue: number, height: number) => Math.min(45, atan((height * 0.4) / glue));

const only = (key: FlapKey, label: string): FlapGroup => ({ key, label, size: key, more: [] });
const size = (code: string, key: FlapKey, label: string): FlapField => ({ key, label, code });
const GLUE: FlapGroup = { key: 'glue', label: 'Glue flap', size: 'glue', more: [{ key: 'glueAngle', label: 'End angle' }] };
const PACDORA_GLUE: FlapGroup = { key: 'glue', label: 'Glue flap', size: 'glue', more: [size('GT', 'glueAngle', 'End angle')] };
const BLEED = only('bleed', 'Bleed');
const SLOT = only('slot', 'Slot width');
const FOLD_OFFSET = only('foldOffset', 'Fold line offset');
/** On the boxes whose groups are named just as Pacdora names them. */
const FOLD_LINE_OFFSET = only('foldOffset', 'Fold-line offset');

const doubleDoorOpen: FlapSpec = {
    groups: () => [
        { key: 'doorInnerTurnIn', label: 'Interior wrap turn-in', size: 'doorInnerTurnIn', more: [{ key: 'doorInnerEar', label: 'Interior corner ear width' }] },
        { key: 'doorOuterTurnIn', label: 'Exterior wrap turn-in', size: 'doorOuterTurnIn', more: [{ key: 'doorOuterEar', label: 'Exterior corner ear width' }] },
        { key: 'doorConnectionFlap', label: 'Connection paper glue flap', size: 'doorConnectionFlap', more: [{ key: 'glueAngle', label: 'Connection end taper' }] },
        BLEED,
    ],
    solve(params, take) {
        const { L, W, D, t } = dims(params);
        const saved = params.rigid?.turnIn;
        const base = saved == null ? 15 : (params.unit === 'in' ? saved * 25.4 : saved);
        const innerMax = Math.max(6, Math.min(50, D + t - 2));
        const outerMax = Math.max(6, Math.min(50, D + t - 2, L / 2));
        take('doorInnerTurnIn', clamp(base, 6, innerMax), 6, innerMax);
        take('doorOuterTurnIn', clamp(base, 6, outerMax), 6, outerMax);
        take('doorInnerEar', Math.min(15, D - 2, W / 3), 1, Math.min(40, D - 2, W / 3));
        take('doorOuterEar', Math.min(15, D - 2, L / 3), 1, Math.min(40, D - 2, L / 3));
        const maxGlue = Math.max(6, Math.min(45, W * 0.45));
        const glue = take('doorConnectionFlap', clamp(base, 6, maxGlue), 6, maxGlue);
        const taper = Math.min(45, atan(W * 0.25 / (glue - 2)));
        take('glueAngle', Math.min(15, taper), 0, taper);
        take('bleed', 3, 0, 15);
    },
};
const doubleSnapLock: FlapSpec = {
    groups: () => [
        { key: 'dust', label: 'Corner flaps', size: 'dust', more: [] },
        { key: 'lockTab', label: 'Locking tabs and slots', size: 'lockTab', more: [size('SP', 'lockSpacing', 'Tab spacing'), size('SX', 'slot', 'Slot depth')] },
        { key: 'innerWall', label: 'Lid side flaps', size: 'innerWall', more: [] },
        BLEED,
    ],
    solve(params, take) {
        const { L, W, D, t } = dims(params);
        const row = snap153080Row(params);
        const m = row && 'details' in row ? row.details : undefined;
        take('dust', m?.dust ?? Math.min(36.5, D * 0.75), 1, Math.max(2, D * 1.4));
        const usable = Math.max(4, W - 2 * t - 4);
        const spacing = take('lockSpacing', m?.lockSpacing ?? Math.min(80, usable * 0.56), Math.min(4, usable * 0.5), usable * 0.8);
        const maxTab = Math.max(1, Math.min(spacing - 2, usable - spacing));
        take('lockTab', m?.lockTab ?? Math.min(40, maxTab), 1, maxTab);
        take('slot', m?.slot ?? Math.max(t + 0.25, Math.min(5, L * 0.2)), t + 0.25, Math.max(t + 0.25, L * 0.28));
        take('innerWall', m?.innerWall ?? W / 2, Math.min(4, W / 3), W * 0.64);
        take('thumbDepth', m?.thumbDepth ?? Math.min(50, W / 3), 1, W / 2);
        take('lockOffset', m?.lockOffset ?? Math.min(5, D * 0.15), m ? 0 : 0.25, D / 4);
        const tuck = take('tuck', m?.tuck ?? D + t, 1, D * 1.2);
        take('lockNotch', m?.lockNotch ?? Math.min(3.75, tuck / 3), 0, tuck / 2);
        take('bleed', row?.bleedMm ?? 5, 0, 15);
    },
};
const insertsDividers: FlapSpec = {
    groups: () => [
        PACDORA_GLUE,
        { key: 'lockTab', label: 'Locking tabs and slots', size: 'lockTab', more: [size('D1', 'lockOffset', 'End band'), size('L2', 'lock', 'Return tab length')] },
        BLEED,
    ],
    solve(params, take) {
        const { L, W, D, t } = dims(params);
        const glue = take('glue', Math.min(18, W * 0.6, D * 0.6), 1, Math.min(W * 0.8, D * 0.8));
        take('glueAngle', Math.min(15, endAngle(glue, D)), 0, endAngle(glue, D));
        const profile = divider310260Stock(params);
        const bound = Math.max(1, Math.min(L, W - (profile?.trim ?? Math.max(0, t - 0.5))) - 1);
        take('lockTab', profile?.lock ?? Math.max(1, Math.min(bound, L / 2 - t)), 1, bound);
        take('lock', profile?.lock ?? Math.max(1, Math.min(bound, W / 2 - t)), 1, bound);
        take('lockOffset', Math.min(15, D / 4), 1, D / 2 - 1);
        take('bleed', 5, 0, 15);
    },
};

const dividerFolds: FlapSpec = {
    groups: () => [
        { key: 'cornerFlap', label: 'Corner flaps', size: 'cornerFlap', more: [size('CB', 'glue', 'Centre band')] },
        BLEED,
    ],
    solve(params, take) {
        const { W, D, t } = dims(params);
        // 311030 DXFs 2026-12-24 every flute at 202 x 154 x 52: centre band
        // N3 F3.8 E4 B8 C/BE11 A14 (overall 511/511.8/512/516/519/522 x 258),
        // bleed 5 corrugated. Parametric DXFs (sess-1338815756, B-flute):
        // 121.2 x 92.4 x 31.2 -> sheet 312.8 x 154.8, corner flap 23;
        // 202 x 154 x 52 -> 516 x 258, corner 39; 303 x 231 x 78 ->
        // 770 x 387, corner 58. So the corner flap is floor(3D/4)
        // (23.4/39/58.5 floored), not a fixed 39; band, overhang and strap
        // thickness stay at their flute values and the tie strap takes the
        // remainder (20.4/30/44). The three sizes scale proportionally, so
        // the D basis is the clean fit, not separately proven.
        const over = fluteMeasured(t, [0.5, 0.5, 1, 2, 2.5, 3], Math.max(0, t - 1));
        const bandBase = fluteMeasured(t, [3, 3.8, 4, 8, 11, 14], 8);
        const band = take('glue', bandBase, 2, Math.max(bandBase, Math.min(30, W / 4)));
        const cornerBase = Math.floor((D * 3) / 4);
        // Strap = 2D + band - 2*over - 2*corner: cap the corner so at
        // least 12 mm of strap (and a positive bleed notch at bleed 5)
        // remains, unless the formula itself leaves less on a tiny box.
        const maxCorner = Math.max(cornerBase, D + band / 2 - over - 6);
        take('cornerFlap', cornerBase, Math.min(5, cornerBase), maxCorner);
        const stock = params.measuredEditorStock;
        take('bleed', stock ? (stock.startsWith('corrugated-') ? 5 : 3) : t >= 0.8 ? 5 : 3, 0, 15);
    },
};

/* ------------------------------------------------------------------ slotted corrugated boxes */

export type SlottedKind = 'rsc' | 'hsc' | 'fol';

export const slottedKind = (params: BoxParams): SlottedKind =>
    params.style === 'full-overlap' ? 'fol' : params.style === 'half-slotted' ? 'hsc' : (params.options?.flaps ?? 'rsc');

/**
 * How many layers of `foldOffset` each wall's flap creases lie past the side walls': on a full
 * overlap box (Pacdora 200030) the back flap shuts over the side flaps and the front one over that.
 */
export const slottedLayers = (kind: SlottedKind) => ({ back: 1, front: kind === 'fol' ? 2 : 1 });

const slotted: FlapSpec = {
    groups: (params) => [
        GLUE,
        only('flapMain', slottedKind(params) === 'fol' ? 'Back & front flaps' : 'Main flaps'),
        ...(slottedKind(params) === 'fol' ? [only('flapSide', 'Upper side flaps'), only('flapSideBottom', 'Lower side flaps')] : [only('flapSide', 'Side flaps')]),
        SLOT,
        FOLD_OFFSET,
        BLEED,
    ],
    solve(params, take) {
        const { L, W, D, t } = dims(params);
        const kind = slottedKind(params);
        const grade = publicRscProfile(params) ?? publicHscProfile(params) ?? editorCartonGrade(params);
        if (grade) {
            const field = take;
            const settings: Partial<Record<FlapKey, number>> = { ...grade.details, bleed: grade.bleedMm };
            take = (key, base, min, max) => {
                const value = settings[key] ?? base;
                return field(key, value, Math.min(min, value), Math.max(max, value));
            };
        }
        // Pacdora's numbers are for 3 mm board; here they follow the board's thickness.
        const k = t / 3;
        const layers = slottedLayers(kind).front;
        take('slot', 2 * Math.min(Math.max(t, 0.5), W / 8, L / 8), 1, Math.min(30, W / 4, L / 4));
        const offset = Math.min(2 * k, D / (8 * layers));
        const step = take('foldOffset', offset, 0, Math.min(15, D / (8 * layers)));
        const main = kind === 'fol' ? W - 2 * k : W / 2 + k;
        // Flaps that meet in the middle can only be shorter; on the open box they have a layer each.
        take('flapMain', main, kind === 'fol' ? W * 0.55 : Math.min(15, W * 0.3), kind === 'hsc' ? W - 2 * t : main);
        // All flaps end level, unless the side flaps would then run into each other.
        const level = offset + main;
        const side = kind === 'hsc' ? level : Math.min(level, Math.max(L / 2 - 1, 10));
        const longest = kind === 'hsc' ? Math.max(level, L / 2 - 1) : Math.max(L / 2 - 1, 10);
        for (const key of ['flapSide', 'flapSideBottom'] as const) take(key, side, Math.min(15, L * 0.15), longest);
        const sideWall = D - (kind === 'hsc' ? 1 : 2) * layers * step;
        const glue = take('glue', clamp(Math.min(W, D) * 0.35, 25, 45), 15, Math.min(90, W * 0.6));
        take('glueAngle', Math.min(15, atan(sideWall / 4 / glue)), 0, endAngle(glue, sideWall));
        take('bleed', 5, 0, 15);
    },
};

/* ------------------------------------------------------------------------- five panel folder */

const fivePanel: FlapSpec = {
    groups: () => [
        // Pacdora calls these D1, W1, N and R.
        { key: 'lidDepth', label: 'Lid depth', size: 'lidDepth', more: [{ key: 'lidFlap', label: 'Lid flap depth' }] },
        { key: 'cornerFlap', label: 'Corner flaps', size: 'cornerFlap', more: [{ key: 'slotRadius', label: 'Slot end radius' }] },
        FOLD_OFFSET,
        BLEED,
    ],
    solve(params, take) {
        const { L, W, D, t } = dims(params);
        const profile = folder151011Stock(params);
        const offset = take('foldOffset', Math.min(t, D * 0.1, L * 0.02), 0, Math.min(8, D * 0.15, L * 0.04));
        // The lid lies over the tray: a board at its far end, and half of one for the fold.
        take('lidDepth', W + 1.5 * t, W * 0.9, W + Math.max(10, 4 * t));
        take('lidFlap', Math.min(D * 0.5, D - 1), Math.min(10, D * 0.25), D - 1);
        take('cornerFlap', profile ? W / 2 : D + offset, Math.min(12, D * 0.3), Math.max(D + offset, W / 2 - 1));
        // The C and BE stocks on this 400 × 120 × 80 preset both have 2 mm slot radii.
        take('slotRadius', profile ? (offset === 4 ? 2 : Math.min(1.5, 2 * offset)) : Math.min(1.5, D * 0.08, W * 0.04), 0.3, Math.min(8, D * 0.12, W * 0.08));
        // Pacdora 151011 Details uses 5 mm on the measured E/B, white and kraft presets.
        take('bleed', 5, 0, 15);
    },
};

/* ---------------------------------------------------------------------------------- FEFCO 0409 */

const fefco0409: FlapSpec = {
    groups: () => [
        { key: 'fefcoCorner', label: 'Corner flaps', size: 'cornerFlap', more: [
            { key: 'fefcoCornerAngle', label: 'Side taper angle' }, { key: 'fefcoCornerRadius', label: 'Outer corner radius' },
        ] },
        { key: 'fefcoThumb', label: 'Thumb cut', size: 'fefcoThumbDepth', more: [
            { key: 'fefcoThumbRadius', label: 'Thumb cut radius' }, { key: 'fefcoThumbOffset', label: 'Distance from top crease' },
        ] },
        only('lidDepth', 'Lid height'),
        only('foldOffset', 'Fold-line offset'),
        only('fefcoSecondLayerOffset', 'Second layer offset'),
        BLEED,
    ],
    solve(params, take) {
        const { L, D, t } = dims(params);
        const span = Math.max(20, L - 2 * t);
        // Pacdora 151010, manufacture mode: measured at E 1.5, B 3, C 4, white 0.50 and kraft 0.46 mm.
        const measuredStock = measured0409Stock(params);
        const thumb = measuredStock === '151010-a5' && Math.abs(L - 273) < 1e-6 ? 7 : 8;
        const corner = take('cornerFlap', measuredStock ? D + 2 : D + Math.round(t * 2 / 3) / 2, Math.max(5, D * 0.35), Math.min(L * 0.48, D * 1.75));
        take('fefcoCornerAngle', 3, 0, 15);
        take('fefcoCornerRadius', Math.min(t, Math.max(1.5, t / 2)), 0, Math.min(10, corner / 5, D / 3));
        take('fefcoThumbDepth', thumb, 0, Math.min(20, D * 0.5));
        take('fefcoThumbRadius', thumb, 0, Math.min(20, D * 0.5));
        take('fefcoThumbOffset', span / 2, 0, span);
        take('lidDepth', D, Math.max(5, D * 0.5), Math.max(D, D * 1.5));
        take('foldOffset', t, 0, Math.min(10, D * 0.25));
        take('fefcoSecondLayerOffset', 2.5 * t, 0, Math.min(30, D * 0.35));
        take('bleed', 5, 0, 15);
    },
};

/* -------------------------------------------------------------------------- four corner tray */

const fourCorner: FlapSpec = {
    groups: () => [
        // Pacdora calls these F, T1, R1, X and Y.
        {
            key: 'tab',
            label: 'Corner flaps',
            size: 'tab',
            more: [
                { key: 'tabAngle', label: 'Side angle' },
                { key: 'tabRadius', label: 'Corner radius' },
            ],
        },
        { key: 'thumb', label: 'Thumb cut', size: 'thumbWidth', more: [{ key: 'thumbDepth', label: 'Depth' }] },
        FOLD_OFFSET,
        only('foldAngle', 'Corner crease'),
        only('slotRadius', 'Slot end radius'),
        BLEED,
    ],
    solve(params, take) {
        const { L, W, D } = dims(params);
        const measured = isFourCorner120100(params) ? fourCorner120100Grade(params) : undefined;
        const corner = measured?.offset ?? Math.min(1.5, D * 0.03, L * 0.01, W * 0.01);
        const offset = take('foldOffset', corner, 0, Math.min(6, D * 0.1, L * 0.03, W * 0.03));
        take('slotRadius', measured?.radius ?? corner, 0.2, Math.max(measured?.radius ?? 0, Math.min(6, D * 0.1, W * 0.04)));
        const tab = take('tab', measured?.tab ?? D + offset, Math.min(12, D * 0.4), Math.max(D + offset, W / 2 - 1));
        const angle = take('tabAngle', 3, 0, Math.min(15, atan((W * 0.2) / D), atan((D * 0.2) / tab)));
        // Both rounds have to fit on the flap's free edge.
        take('tabRadius', Math.min(5, D * 0.1), 0, Math.min(25, (D - 2 * tab * Math.tan(angle * DEG)) * 0.42, tab * 0.45));
        const width = take('thumbWidth', Math.min(15, L * 0.1, D * 0.3), 4, Math.min(80, L * 0.4));
        take('thumbDepth', width / 2, 2, Math.min(40, D * 0.45));
        take('foldAngle', D > L / 2 ? atan(D / (L / 2)) : 45, 30, 60);
        take('bleed', measured?.bleedMm ?? 3, 0, 15);
    },
};

/* --------------------------------------------------------------------------- seal end carton */

/**
 * Measures read off Pacdora's seal end carton (116011) at 120.6 × 60.6 × 160.6 mm, 0.5 mm board:
 * 14.878 × 12.0551 in overall. One size only: `band` and `dust` as shares are our reading of it.
 */
export const SEAL_END = {
    /** Glue flap width, also of its piece along the top; its end edges lean by `glueLean` deg. */
    glue: 16,
    glueLean: 15,
    /** The top glue piece's lower edge leans this far off the wall crease, clear of the gusset (deg). */
    topGlueLean: 35,
    /** Height of the slanted top band (share of W, whole mm). */
    band: 0.7,
    /** Height of the ridge above the band. */
    ridge: 20,
    /** The front's seal tab turns over the ridge on a strip this wide, then runs down behind it. */
    fold: 3,
    tab: 20,
    /** Bottom dust flaps: height as a share of the front seal flap, lean, and step in from the creases. */
    dust: 2 / 3,
    dustLean: 8,
    dustInset: 1,
    /** Lean of the back seal flap's sides (deg); the front one is straight. */
    backLean: 3,
    corner: 6,
} as const;

/** Sizes typed in inches are rounded to four places: back to the hundredth of a mm they stand for. */
export function sealEndDims(params: BoxParams) {
    const size = dims(params);
    const [L, W, D, t] = [size.L, size.W, size.D, size.t].map((v) => Math.round(v * 100) / 100);
    return { L, W, D, t };
}

const sealEnd: FlapSpec = {
    groups: () => [
        {
            key: 'roof',
            label: 'Gable top',
            size: 'roof',
            more: [
                // Pacdora calls these D1 (the roof), D2 and D3.
                { key: 'ridge', label: 'Ridge height' },
                { key: 'ridgeTab', label: 'Seal tab height' },
            ],
        },
        {
            key: 'closure',
            label: 'Closure flaps',
            size: 'closure',
            more: [
                { key: 'closureAngle', label: 'Back flap side angle' },
                { key: 'closureRadius', label: 'Corner radius' },
            ],
        },
        {
            key: 'dust',
            label: 'Closure side flaps',
            size: 'dust',
            more: [
                { key: 'dustAngle', label: 'Side angle' },
                { key: 'dustRadius', label: 'Corner radius' },
                { key: 'dustGap', label: 'Side gap' },
            ],
        },
        GLUE,
        only('roofGlue', 'Gable glue flap'),
        FOLD_OFFSET,
        BLEED,
    ],
    solve(params, take) {
        const { L, W, D, t } = sealEndDims(params);
        const measured = sealEndProfile(params);
        // The two roof halves have to reach the middle.
        take('roof', Math.max(Math.round(W * SEAL_END.band), W * 0.65), W * 0.56, W * 1.2);
        const ridge = take('ridge', SEAL_END.ridge, 5, 60);
        // The tab runs down behind the ridge, not past it onto the roof.
        take('ridgeTab', SEAL_END.tab, 5, ridge);
        const closure = take('closure', W - t, W * 0.5, W - t);
        const closureAngle = take('closureAngle', SEAL_END.backLean, 0, Math.min(20, atan((L * 0.2) / closure)));
        take('closureRadius', Math.min(SEAL_END.corner, (W - 2 * t) * 0.4, L * 0.2), 0, Math.min(40, closure * 0.4, (L - 2 * closure * Math.tan(closureAngle * DEG)) * 0.4));
        const gap = take('dustGap', measured ? t : SEAL_END.dustInset, 0, Math.min(6, W * 0.1));
        const dust = take('dust', measured ? 40 : Math.min((W - t) * SEAL_END.dust, L * 0.495), Math.min(10, L * 0.15), Math.min(W - t, L * 0.495));
        const angle = take('dustAngle', SEAL_END.dustLean, 0, Math.min(25, atan(((W - 2 * gap) * 0.3) / dust)));
        const free = W - 2 * gap - 2 * dust * Math.tan(angle * DEG);
        take('dustRadius', measured ? (W === 60.6 ? 6 : 8) : Math.min(SEAL_END.corner, dust * 0.4, (W - 2 * gap) * 0.2), 0, Math.min(40, dust * 0.4, free * 0.4));
        const glue = take('glue', Math.min(SEAL_END.glue, W * 0.4), 8, Math.min(40, W * 0.45));
        take('glueAngle', Math.min(SEAL_END.glueLean, atan(D / 4 / glue)), 0, endAngle(glue, D));
        take('roofGlue', Math.min(SEAL_END.glue, W * 0.4), 8, Math.min(40, W * 0.45));
        take('foldOffset', t, 0, 3);
        take('bleed', measured?.bleedMm ?? 5, 0, 15);
    },
};

/* ------------------------------------------------------------------------------- popcorn box */

/** Pacdora 112910: 64 × 64 × 106 mm, each wall 6.5 mm wider at the top on either side. */
const POPCORN = { height: 106, taper: 6.5, glue: 16, glueAngle: 15 } as const;
/** How far each wall widens on either side, per mm of its height. */
export const POPCORN_TAPER = POPCORN.taper / POPCORN.height;

/** Whether the side flaps reach far enough to have tabs that go in through the notch. */
export function popcornHasTabs(L: number, W: number, notchDepth = W / 4) {
    return Math.min(L / 2, W / 2 + notchDepth) - L / 4 >= 0.15 * W;
}

/** 112910 Manufacture, 64 × 64 × 106 mm. The tongue clearance changes
 * separately from the side tab width. No interpolation outside the samples. */
export function popcornProfile(params: BoxParams) {
    if (!params.flapSizes?.standard || Object.entries(params.flapSizes).some(([key, v]) => key !== 'standard' && v !== undefined)) return;
    const { L, W, D, t } = dims(params);
    if (L !== 64 || W !== 64 || D !== 106) return;
    const gap = [.2, .26, .27, .32, .33, .35, .42, .46, .5, .55, 1, 1.2, 1.5, 3].find((v) => Math.abs(t - v) < 1e-6);
    // Selecting corrugated board preserves the folding construction family.
    if (!gap || (params.construction !== 'folding' && !(gap >= 1 && params.construction === 'corrugated'))) return;
    const tongueGap = gap <= .5 ? gap : gap / 2 + (gap === 3 ? 1 : .5);
    return { gap, tongueGap, sideTrim: gap > 1 ? 1 : 0, bleed: gap >= 1 ? 5 : 3 };
}

const popcorn: FlapSpec = {
    groups: (params) => {
        const { L, W } = dims(params);
        return [
            GLUE,
            { key: 'opening', label: 'Front opening', size: 'topFront', more: [{ key: 'topSide', label: 'Side opening' }] },
            {
                key: 'snapLock',
                label: 'Snap lock bottom',
                size: 'notchDepth',
                // Pacdora calls these K1 (the notch), K2, KL, KR and KR1.
                more: [
                    ...(popcornHasTabs(L, W)
                        ? ([
                              { key: 'sideTab', label: 'Side tab width' },
                              { key: 'sideTabReach', label: 'Side tab reach' },
                              { key: 'sideTabRadius', label: 'Side tab radius' },
                          ] as FlapField[])
                        : []),
                    { key: 'tongueRadius', label: 'Tongue radius' },
                ],
            },
            BLEED,
        ];
    },
    solve(params, take) {
        const { L, W, D, t } = dims(params);
        const profile = popcornProfile(params);
        const gap = profile?.gap ?? Math.max(0.5, t);
        // The walls do not lean inwards. Outwards the sheet fans out, and the bottom flaps turn towards
        // each other by as much: at most so far that the back one's slope still clears its neighbour.
        const fan = Math.min(20, atan(L / 2 / W) * 0.85);
        const most = 2 * D * Math.tan((fan / 2) * DEG);
        take('topFront', L + 2 * D * POPCORN_TAPER, L, L + most);
        take('topSide', W + 2 * D * POPCORN_TAPER, W, W + most);
        const depth = take('notchDepth', W / 4, W * 0.15, W * 0.42);
        // The side flaps reach the middle; their tabs start at the notch's edge, to go in through it too.
        const side = (popcornHasTabs(L, W) ? Math.min(L / 2, W / 2 + W / 4) : W / 2) + gap / 2;
        const widest = Math.max(4, side - (L / 4 + gap / 2) - (profile?.sideTrim ?? 0));
        const tab = take('sideTab', widest, Math.min(6, widest * 0.6), widest);
        const reach = take('sideTabReach', Math.min(6, widest * 0.45, W * 0.12), 2, Math.min(15, W * 0.2));
        take('sideTabRadius', Math.min(6, widest * 0.45, W * 0.12), 0, Math.min(reach, tab * 0.48));
        take('tongueRadius', Math.min(5, (W / 4) * 0.45, (L / 4 - gap) * 0.45), 0, Math.min(depth * 0.45, (L / 4 - gap) * 0.9));
        const glue = take('glue', Math.min(POPCORN.glue, W * 0.4), 8, Math.min(40, W * 0.45));
        take('glueAngle', Math.min(POPCORN.glueAngle, atan(D / 4 / glue)), 0, endAngle(glue, D));
        take('bleed', profile?.bleed ?? 3, 0, 15);
    },
};

/* -------------------------------------------------------------------------- roofing cord box */

/**
 * What Pacdora's 0.5 mm sheets leave for the board wherever flaps or walls meet: a board's
 * thickness, and the same 0.5 mm on thinner stock.
 */
export const boardGap = (t: number) => Math.max(0.5, t);

/** Pacdora 18022001 (160 × 100.6 × 100.6 mm). A hand is as big on any bag, so its sizes only shrink where they must. */
const cakeBag: FlapSpec = {
    groups: () => [
        GLUE,
        {
            key: 'handle',
            label: 'Handle opening',
            size: 'handleWidth',
            more: [
                { key: 'handleHeight', label: 'Opening height' },
                { key: 'handleRadius', label: 'Opening radius' },
                { key: 'handleTop', label: 'Opening to top edge' },
            ],
        },
        only('handleCorner', 'Handle corner radius'),
        BLEED,
    ],
    solve(params, take) {
        const { L, W, D, t } = dims(params);
        const half = W / 2 - Math.min(2 * t, W / 10);
        const edge = Math.hypot(D, half);
        // The strip starts up the wall beside it and, glued, stays clear of the one on the other side.
        const widest = Math.min(40, L * 0.35, D * 0.5, edge * 0.4);
        const glue = take('glue', Math.min(13, widest), Math.min(5, widest), widest);
        take('glueAngle', 15, 0, Math.min(45, atan((edge * 0.4) / glue)));

        const width = take('handleWidth', Math.min(80, L * 0.6), Math.min(15, L * 0.3), L * 0.85);
        const height = take('handleHeight', Math.min(20, width / 2), Math.min(8, width / 2), 50);
        take('handleRadius', Math.min(7, height * 0.35), 0.5, Math.min(width, height) / 2);
        const top = take('handleTop', 20, 8, 60);
        take('handleCorner', 6, 0, Math.min((L - width) / 2 + top, L / 2, top + height));
        take('bleed', measuredCakeBag(params)?.bleed ?? 5, 0, 15);
    },
};

/* ------------------------------------------------------------------- tuck top display box */

/** Pacdora 15130001 (103 × 107 × 73 mm, 0.5 mm board). */
const tuckTopDisplay: FlapSpec = {
    // Pacdora has no flap details on it: they follow the box.
    groups: () => [],
    solve(params, take) {
        const { L, W, D, t } = dims(params);
        // The two flaps of the lid's front and its sides are as deep as each other; none reaches the table.
        const lid = take('lidFlap', Math.min(L / 2, W / 2, D * 0.75), Math.min(12, D * 0.3), D - 2 * t);
        take('thumbRadius', Math.min(7.5, L * 0.1, lid * 0.3), Math.min(4, L * 0.05), Math.min(15, L * 0.2, lid * 0.5));
        // The front and back flaps share a side wall, end to end. The front one swings between its two layers: no longer than the wall is high.
        const front = take('cornerFlap', Math.min(W / 2 - t, D * 0.9), Math.min(12, D * 0.3), Math.min(W / 2 - t, D * 0.95));
        const tall = D - 3 * t;
        take('cornerRadius', Math.min(14, front * 0.3, tall * 0.3), 0.5, Math.min(front, tall) * 0.5);
        take('backFlap', Math.min(W / 2, D), Math.min(12, W * 0.2), W / 2);
        take('lockLength', Math.max(Math.floor(W * 0.4), W * 0.35), Math.min(10, W * 0.2), W * 0.7);
        take('bleed', 3, 0, 15);
    },
};

/* ------------------------------------------------------------------------ cube folding box */

/**
 * How deep the round flaps on the cube box's lid can be: they swing in about the lid's crease, so no
 * point of theirs may be further from it than the front is (Pacdora's just touch it). `cut` is the
 * corner cut off them.
 */
function cubeEarLimit(params: BoxParams, cut: number): number {
    const { W, t } = dims(params);
    const from = 2 + t + cut;
    const b = W - t - from;
    const most = (reach: number) => {
        // The oval is at (from + b cos a, reach sin a) from the crease.
        const k = reach * reach - b * b;
        const cos = k > 0 ? Math.min(1, (from * b) / k) : 1;
        return Math.hypot(from + b * cos, reach * Math.sqrt(1 - cos * cos));
    };
    let [low, high] = [0, 2 * W];
    for (let i = 0; i < 40; i++) {
        const reach = (low + high) / 2;
        if (most(reach) <= W * 1.0015) low = reach;
        else high = reach;
    }
    return low;
}

/** Pacdora 101612 (100.6 × 100.6 × 91.6 mm, 0.5 mm board); groups, order and codes are its own. */
const cube: FlapSpec = {
    groups: () => [
        {
            key: 'flapMain',
            label: 'Inner closure flaps',
            size: 'flapMain',
            more: [size('WX', 'innerGap', 'Side gap'), size('WS', 'innerFoot', 'Foot height'), size('WT', 'closureAngle', 'Side angle'), size('WR', 'innerRadius', 'Corner radius')],
        },
        { key: 'closure', label: 'Outer closure flaps', size: 'closure', more: [size('WR1', 'outerRadius', 'Corner radius')] },
        {
            key: 'flapSide',
            label: 'Dust flap',
            size: 'flapSide',
            more: [size('AS', 'dustFoot', 'Foot height'), size('AX', 'dustGap', 'Side gap'), size('ATT', 'dustAngle', 'Side angle'), size('WRR', 'dustRadius', 'Corner radius')],
        },
        PACDORA_GLUE,
        { key: 'wing', label: 'Lid side flaps', size: 'wing', more: [size('L2', 'innerChamfer', 'Corner cut')] },
        { key: 'tuck', label: 'Inner side panels', size: 'tuck', more: [size('FR', 'tuckRadius', 'Corner radius')] },
        {
            key: 'lidTab',
            label: 'Locking tabs and slots',
            size: 'lidTab',
            more: [
                size('SL1', 'tongueRise', 'Shoulder height'),
                size('SW1', 'lidTabWidth', 'Width at the crease'),
                size('SW2', 'tongueShoulder', 'Width at the shoulder'),
                size('SW3', 'tongueTip', 'Width at the tip'),
                size('SW4', 'slotLength', 'Slot length'),
                size('OF3', 'slitLength', 'End cut length'),
                size('SA', 'slotHeight', 'Slot height'),
                size('SR', 'lidTabRadius', 'Tip radius'),
                size('SR1', 'tongueRadius', 'Shoulder radius'),
            ],
        },
        { key: 'thumbRadius', label: 'Thumb cut', size: 'thumbRadius', more: [size('Y', 'thumbDepth', 'Depth')] },
        only('foldOffset', 'Layer height offset'),
        only('secondOffset', 'Second layer height offset'),
        only('cornerRadius', 'Corner radius'),
        BLEED,
    ],
    solve(params, take) {
        const { L, W, D, t } = dims(params);
        // The bottom's creases: the back's under the front's, the dust flaps' under both.
        const offset = take('foldOffset', t, t, Math.max(2 * t, Math.min(3, D * 0.04)));
        take('secondOffset', 2 * t, offset + t, Math.max(4 * t, Math.min(6, D * 0.08)));
        const relief = take('cornerRadius', t, t, 2 * t);
        const glue = take('glue', Math.min(16, W * 0.16), Math.min(6, W * 0.1), Math.min(40, W * 0.45));
        take('glueAngle', 15, 0, endAngle(glue, D));
        // The tongue slides down behind the front; the thumb cut shows its middle.
        const width = take('lidTabWidth', Math.min(25, L * 0.25), Math.min(10, L * 0.2), L * 0.6);
        const tongue = take('lidTab', Math.min(13, W * 0.13, D * 0.3), 5, Math.max(5, Math.min(25, D * 0.4, W * 0.3)));
        const rise = take('tongueRise', 1.5, 1.1, Math.max(1.5, Math.min(3, tongue * 0.3)));
        const shoulder = take('tongueShoulder', width + 2.5, width + 0.5, width + 4);
        const tip = take('tongueTip', width - 3, width * 0.65, width);
        take('lidTabRadius', Math.min(4, tongue * 0.31, width * 0.16), 0.5, Math.min((tongue - rise) * 0.6, tip * 0.38));
        take('tongueRadius', Math.min(1, rise * 0.7), 0.2, Math.min(rise * 0.9, 2));
        const slot = take('slotLength', width + 1.5, width + 0.6, Math.max(width + 1.5, shoulder + 2));
        take('slotHeight', 2 * t, 1.5 * t, Math.max(3 * t, 2));
        take('slitLength', t, 0, Math.max(t, 3));
        const thumb = take('thumbRadius', Math.min(8, width * 0.32, D * 0.2), Math.min(3, width * 0.2), Math.min(slot / 2, D * 0.4));
        take('thumbDepth', thumb, Math.min(3, thumb), Math.max(thumb, D * 0.35));
        const tuck = take('tuck', Math.min(20, W * 0.2), Math.min(8, W * 0.1), W * 0.45);
        take('tuckRadius', tuck / 2, 0.5, Math.min(tuck * 0.8, L * 0.2));
        // The round flaps stand along the side walls, down to the bottom.
        const cut = Math.min(20, W * 0.2, D * 0.4);
        const deepest = Math.min(D - t, cubeEarLimit(params, cut));
        const ear = take('wing', deepest, Math.min(15, deepest * 0.5), deepest);
        take('innerChamfer', Math.min(cut, ear * 0.45), 0.5, Math.min(cut, ear * 0.45));
        const outer = take('closure', W - 1.2 * t, W * 0.55, W - 1.2 * t);
        const corner = (key: FlapKey, flap: number, across: number) => take(key, Math.min(3, L * (33 / 100.6) * 0.2), 0.5, Math.max(0.5, Math.min(20, (flap - 6) * 0.45, across * 0.2)));
        corner('outerRadius', outer, L);
        const inner = take('flapMain', W - Math.min(3.6, W * 0.036) - 2 * t, W * 0.3, W - Math.min(3.6, W * 0.036) - 2 * t);
        take('innerGap', 2 * t, Math.max(relief, 1.5 * t), Math.max(2 * t, Math.min(6, L * 0.06)));
        take('innerFoot', 3, Math.min(3, relief + t), 8);
        take('closureAngle', 3, 0, Math.min(15, atan((L * 0.2) / inner)));
        corner('innerRadius', inner, L);
        const dust = take('flapSide', L * (33 / 100.6), Math.min(10, L * 0.15), L / 2 - 0.5);
        const foot = take('dustFoot', 3 + t, Math.min(3 + t, 2 * relief + t), Math.max(3 + t, dust * 0.3));
        take('dustGap', 1 + 2 * t, Math.min(1 + 2 * t, relief + t), Math.max(1 + 2 * t, Math.min(10, W * 0.1)));
        take('dustAngle', 0, 0, Math.min(20, atan((W * 0.2) / dust)));
        take('dustRadius', Math.min(3, dust * 0.2), 0.5, Math.max(0.5, Math.min(20, (dust - foot) * 0.45, W * 0.2)));
        take('bleed', 3, 0, 15);
    },
};

/** Pacdora 112047 (70 × 50 × 60 mm); everything but the rounds and the cord holes is a share of the box. */
const cordGable: FlapSpec = {
    groups: () => [
        GLUE,
        {
            key: 'snapLock',
            label: 'Snap lock bottom',
            size: 'notchWidth',
            more: [
                { key: 'notchDepth', label: 'Notch depth' },
                { key: 'sideTab', label: 'Side tab length' },
                { key: 'tabAngle', label: 'Side tab angle' },
                { key: 'sideTabRadius', label: 'Side tab radius' },
                { key: 'tongueRadius', label: 'Notch & tongue radius' },
                { key: 'lockGap', label: 'Flap gap' },
            ],
        },
        // Pacdora calls these D1 and D2.
        {
            key: 'roof',
            label: 'Roof slope',
            size: 'roof',
            more: [
                { key: 'ridge', label: 'Cord band height' },
                { key: 'gableHeight', label: 'Gable end height' },
            ],
        },
        // RR and SX.
        { key: 'cord', label: 'Cord holes', size: 'cordSpacing', more: [{ key: 'cordRadius', label: 'Hole radius' }] },
        only('roofGlue', 'Gable wing width'),
        BLEED,
    ],
    solve(params, take) {
        const { L, W, D, t } = dims(params);
        const board = boardGap(t);
        const profile = roof112047Stock(params);
        const glue = take('glue', clamp(W * 0.26, 8, 20), 6, Math.min(40, W * 0.45));
        take('glueAngle', Math.min(15, atan(D / 4 / glue)), 0, endAngle(glue, D - 1.5 * board));

        // The slopes meet over the middle, so each is longer than half the width.
        const roof = take('roof', W * 0.8, W * 0.62, W * 1.4);
        const band = take('ridge', clamp(W * 0.27, 10, 30), Math.min(8, W * 0.2), Math.max(40, W * 0.5));
        // The gable ends stop under the slopes, which lie on their wings: two boards, measured upright.
        const under = Math.sqrt(roof * roof - Math.max(0, W / 2 - board) ** 2) - (2 * board * roof) / (W / 2);
        const measuredPeak = profile && profile.scores[0][1] - profile.scores[13][3];
        const peak = take('gableHeight', measuredPeak ?? Math.round(under * 10) / 10, under * 0.6, Math.max(under, measuredPeak ?? 0));
        const widest = (peak * (W / 2)) / Math.hypot(peak, W / 2);
        take('roofGlue', Math.min(W * 0.3, widest * 0.9), Math.min(5, widest * 0.4), widest * 0.95);

        const radius = take('cordRadius', Math.min(2, band * 0.2, L * 0.04), Math.min(1, L * 0.03), Math.min(8, band * 0.35, L * 0.1));
        take('cordSpacing', L * 0.4, 2 * radius + 4, L - 2 * radius - 8);

        const gap = take('lockGap', profile ? (profile.t === 3 ? 2 : profile.t === 1.5 ? 1 : .5) : Math.min(board, L * 0.02),
            Math.min(0.3, L * 0.01), Math.min(4, L * 0.04, W * 0.05));
        // The tongue and both side flaps' tabs go through the notch together.
        const notch = take('notchWidth', Math.round(L * 0.34 * 2) / 2, L * 0.25, L * 0.5);
        const depth = take('notchDepth', clamp(W * 0.28, 5, 30), Math.min(5, W * 0.15), W * 0.42);
        const room = notch / 2 - Math.max(0.5, gap);
        const tab = take('sideTab', Math.min(W * 0.2, room), Math.min(3, room * 0.5), room);
        take('tabAngle', profile?.t === 3 ? 0 : 15, profile?.t === 3 ? 0 : 5, Math.min(35, atan((depth * 0.7) / tab)));
        take('sideTabRadius', Math.min(4, tab * 0.4), 0, Math.min(15, tab * 0.55, W * 0.15));
        take('tongueRadius', Math.min(4, depth * 0.45, notch * 0.4), 0, Math.min(depth * 0.45, notch * 0.44, (L - notch) / 2 * 0.44));
        take('bleed', profile?.bleedMm ?? 5, 0, 15);
    },
};

/* ------------------------------------------------------------------------ flip top gift box */

/**
 * Pacdora 15001103 (304 × 304 × 101 mm, 1.5 mm E-flute); the groups are its own. Also the open square
 * mailer, the same cut in 150 × 150 × 50 mm (15001001): only a few of its flaps scale otherwise. And the
 * box with a rectangular insert (150170, 313 × 202 × 62 mm), which has one more group: Pacdora names and
 * sorts its sizes a little otherwise.
 */
const flipTopGift: FlapSpec = {
    groups: ({ style }) => [
        {
            key: 'cornerFlap',
            label: 'Corner flaps',
            size: 'cornerFlap',
            more: [size('NX', 'gapWidth', 'Gap beside the wall'), size('NY', 'gapHeight', 'Gap at the foot'), { ...size('R', 'gapRadius', 'Gap end radius'), readOnly: true }],
        },
        {
            key: 'lockCount',
            label: 'Locking tabs and slots',
            size: 'lockCount',
            more: [size('SW', 'slot', 'Slot length'), size('SP', 'lockSpacing', 'Spacing'), ...(style === 'flip-top-insert' ? [size('SW1', 'lockTab', 'Tab length')] : []), size('CR', 'slotRadius', 'Slot corner radius')],
        },
        { key: 'innerWall', label: 'Inner side panels', size: 'innerWall', more: [size('D2', 'innerBody', 'Width before the tabs'), ...(style === 'flip-top-insert' ? [] : [size('SX', 'innerSetback', 'End setback')])] },
        {
            key: 'lidFlap',
            label: 'Lid side flaps',
            size: 'lidFlap',
            more: [
                size('MT', 'dustAngle', style === 'flip-top-insert' ? 'Side angle' : 'Side angle, front'),
                size('MR', 'dustRadius', 'Corner radius'),
                ...(style === 'flip-top-insert' ? [] : [size('MT1', 'backAngle', 'Side angle, back')]),
                size('R1', 'rootRadius', 'Radius at the crease'),
                size('R2', 'stepRadius', 'Lid corner radius'),
                ...(style === 'flip-top-insert' ? [size('R5', 'linerRadius', 'Liner flap corner radius')] : []),
            ],
        },
        { key: 'wing', label: 'Front flap side flaps', size: 'wing', more: [size('TRR', 'wingRadius', 'Corner radius')] },
        ...(style === 'flip-top-insert'
            ? [
                  {
                      key: 'liner',
                      label: 'Liner',
                      size: 'linerStrip' as const,
                      more: [
                          size('DT', 'linerAngle', 'Side flap angle'),
                          size('DT1', 'linerEndAngle', 'End flap angle'),
                          size('W2', 'linerHeight', 'Opening width'),
                          size('L1', 'linerLength', 'Opening length'),
                          size('D3', 'linerWall', 'Opening depth'),
                          size('L3', 'linerStripLength', 'End strip length'),
                          size('R3', 'linerThumb', 'Thumb cut radius'),
                          size('R4', 'linerThumbDepth', 'Thumb cut depth'),
                      ],
                  },
              ]
            : []),
        BLEED,
    ],
    solve(params, take) {
        const { L, W, D, t } = dims(params);
        const gift = gift15001103Row(params);
        const measuredSquare = squareStock(params)?.details;
        const measuredInsert = flipInsert150170Details(params);
        const m = measuredSquare ?? measuredInsert ?? gift?.details;
        const square = params.style === 'square-mailer';
        const insert = params.style === 'flip-top-insert';
        const whole = (v: number) => Math.round(v);
        // The back and front corner flaps lie along the same side wall, end to end.
        take('cornerFlap', Math.min(whole(W * 0.4), (W - 10) / 2), Math.min(12, W * 0.2), (W - 6) / 2);
        const gap = clamp(2 * t, 1.5, 5);
        take('gapWidth', gap, gap * 0.8, gap * 1.3);
        const foot = take('gapHeight', gap, gap * 0.6, Math.max(gap * 1.5, Math.min(12, D * 0.12)));
        take('gapRadius', foot / 2, foot / 2, foot / 2);
        const least = Math.min(10, W * 0.12);
        const count = take('lockCount', 2, 1, Math.max(2, Math.min(4, Math.floor((W - 12) / (least + 8)))));
        const longest = Math.min(W * 0.35, (W - 24) / 2, (W - 12 - (count - 1) * 4) / count);
        const slot = take('slot', Math.max(Math.min(whole(W * 0.2), (W - 24) / 2), W * 0.12), Math.min(least, longest), longest);
        const widest = (W - slot - 12) / Math.max(1, count - 1);
        take('lockSpacing', clamp(insert ? 2 * slot : whole(W * 0.4), slot + 4, Math.max(slot + 4, W - slot - 12)), slot + 4, widest);
        if (insert) take('lockTab', slot - 1, slot * 0.6, slot - 0.5);
        const round = clamp((10 / 3) * t, 2.5, 20) / 2;
        take('slotRadius', m?.slotRadius ?? round, Math.min(0.5, m?.slotRadius ?? round), Math.max(m?.slotRadius ?? 0, round));
        // The inner wall stands on the base with its tabs through the slots: not longer, nor so short that they come out.
        const tab = clamp(2.5 * t, 2, 5.5);
        const inner = m?.innerBody ?? D - 1.5 * t;
        const body = take('innerBody', inner, inner - Math.min(3, tab * 0.6), inner + 0.1);
        take('innerWall', m?.innerWall ?? inner + tab, body + 1.5, Math.max(measuredSquare?.innerWall ?? measuredInsert?.innerWall ?? 0, body + tab + 0.5));
        const setback = m?.innerSetback ?? clamp(t, 0.8, 3);
        take('innerSetback', setback, setback * 0.5, setback * 3);
        const reach = m?.lidFlap ?? Math.min(D - t, (L - (20 / 3) * t) * 0.38);
        const flap = take('lidFlap', reach, Math.min(15, reach * 0.4), reach);
        const free = W * 0.6;
        const lean = Math.min(20, atan((free * 0.5) / flap));
        const steepest = Math.min(35, atan((free * 0.6) / flap));
        const angle = take('dustAngle', lean, 5, steepest);
        // The lid with an insert under it has one angle for both ends.
        const back = insert ? take('backAngle', angle, angle, angle) : take('backAngle', lean - 1, Math.min(4, lean - 1), steepest);
        const edge = W - 2 * flap * Math.tan(Math.max(angle, back) * DEG);
        take('dustRadius', measuredSquare?.dustRadius ?? measuredInsert?.dustRadius ?? Math.min(15, flap * (square ? 0.31 : 0.25), edge * 0.25), 0, Math.min(50, flap * 0.5, edge * 0.4));
        const root = m?.rootRadius ?? clamp(t, 0.5, insert ? 5 : 3);
        take('rootRadius', root, Math.min(0.3, root), Math.min(root * 3, flap * 0.15));
        const step = m?.stepRadius ?? clamp((2 / 3) * t, 0.5, 2);
        take('stepRadius', step, Math.min(0.3, step), step + 0.5);
        const wing = take('wing', m?.wing ?? Math.min(whole(square || insert ? Math.max(D * 0.9 - 4, D * 0.6) : D * 0.86), (W - 10) * 0.4), Math.min(12, D * 0.3), (W - 10) * 0.45);
        take('wingRadius', m?.wingRadius ?? Math.min(whole(square ? D * 0.22 : wing * 0.25), Math.min(wing, D) * 0.4), 0, Math.min(wing, D) * 0.42);
        if (insert) solveLiner(params, take);
        take('bleed', gift?.bleedMm ?? 5, 0, 15);
    },
};

/** Its W2, L1 and L3 follow the insert, and its D3 the box's height; the two doors leave room for the thumb cuts between them. */
function solveLiner(params: BoxParams, take: TakeFlap) {
    const m = flipInsert150170Details(params);
    const { W, t } = dims(params);
    const { length, height, deep } = linerPanel(params);
    // The far ends of the side flaps swing in just past the back wall: on a deep box they are cut back further.
    const past = atan(Math.max(0, height - Math.sqrt(Math.max(0, (W - 2 * t) ** 2 - deep ** 2))) / deep);
    const steepest = (crease: number) => Math.min(35, atan((crease * 0.32) / deep));
    const angle = take('linerAngle', Math.max(15, past), past, Math.max(past, steepest(height)));
    const end = take('linerEndAngle', Math.min(15, steepest(length)), Math.min(5, steepest(length)), steepest(length));
    const edge = Math.min(height - 2 * deep * Math.tan(angle * DEG), length - 2 * deep * Math.tan(end * DEG));
    const most = Math.min(deep * 0.6, edge * 0.45);
    take('linerRadius', m?.linerRadius ?? Math.min(12, most), 0, most);

    const radius = Math.min(10, length * 0.05, height * 0.06);
    const thumb = take('linerThumb', radius, Math.min(4, radius), Math.min(15, length * 0.08));
    const floor = deep - t;
    const strip = clamp(2 * (Math.min(floor, length * 0.42 - thumb - 4) + thumb + 4), length * 0.6, length * 0.84);
    const opening = take('linerLength', m?.linerLength ?? Math.max(length * 0.8, strip + length * 0.08), length * 0.5, length * 0.92);
    const ends = take('linerStripLength', m?.linerStripLength ?? Math.min(strip, opening - 4), Math.min(opening - 4, Math.max(2 * thumb + 20, length * 0.4)), opening - 4);
    const deepest = Math.min(floor + t / 2, ends / 2 - thumb - 1);
    take('linerWall', m?.linerWall ?? Math.min(floor, deepest), Math.min(8, deepest), deepest);
    const whole = Math.round(height * 0.75);
    const wide = take('linerHeight', m?.linerHeight ?? whole * 0.8, Math.min(20, height * 0.3), height * 0.74);
    const depth = take('linerThumbDepth', radius, Math.min(4, radius), Math.max(radius, Math.min(15, (height - wide) / 2 - Math.min(whole * 0.1, (height - wide) * 0.3) - 4)));
    const room = (height - wide) / 2 - depth - 3;
    take('linerStrip', m?.linerStrip ?? Math.min(whole * 0.1, room), Math.min(3, room), room);
}

/* ---------------------------------------------------------------------- hexagon box with lid */

const hexLidBase: FlapSpec = {
    groups: () => [
        { key: 'tab', label: 'Base fold-in flaps', size: 'tab', more: [{ key: 'tabAngle', label: 'End angle (lid too)' }] },
        only('innerWall', 'Base inner walls'),
        only('cornerFlap', 'Base corner flaps'),
        only('lidDepth', 'Lid height'),
        only('lidInnerWall', 'Lid inner walls'),
        only('lidCornerFlap', 'Lid corner flaps'),
        only('lidTab', 'Lid fold-in flaps'),
        only('innerRelief', 'Inner wall relief'),
        only('foldOffset', 'Fold line offset'),
        only('partGap', 'Space between lid & base'),
        BLEED,
    ],
    solve(params, take) {
        const { L, D, t } = dims(params);
        const reference = hex161080Profile(params);
        const lidSide = L + (reference?.growth ?? hexLidGrowth(t));
        // 5 mm less than the base shows at the foot of the box; a shallow one shows less.
        const lidHeight = take('lidDepth', D - Math.min(5, D * 0.12), Math.max(10, D * 0.2), D);
        const offset = take('foldOffset', Math.min(t, L * 0.05), 0, Math.min(3, L * 0.08));
        // The flaps of neighbouring inner walls meet on the base at 30°: steeper ones leave a gap.
        const reach = Math.min(L * 0.5, (L - 2 * offset) * 0.35);
        const angle = take('tabAngle', 30, 30, Math.min(60, atan((L - 2 * offset - 8) / 2 / Math.min(12, reach))));
        const longest = Math.min(reach, (L - 2 * offset - 6) / 2 / Math.tan(angle * DEG));
        take('tab', Math.min(12, longest), Math.min(5, longest * 0.4), longest);
        take('lidTab', Math.min(12, longest), Math.min(5, longest * 0.4), longest);
        let shortest = Infinity;
        const tray = (inner: FlapKey, corner: FlapKey, side: number, height: number) => {
            const wall = height - t;
            take(inner, wall, Math.max(6, wall * 0.4), wall);
            shortest = Math.min(shortest, Math.max(6, wall * 0.4));
            // Two flaps share a wall, and each is cut along the next wall's edge, so a low wall has short ones.
            const most = Math.min(side * 0.48, height * 0.85);
            take(corner, Math.min(Math.round(side * 0.42), most), Math.min(6, most * 0.5), most);
        };
        tray('innerWall', 'cornerFlap', L, D);
        tray('lidInnerWall', 'lidCornerFlap', lidSide, lidHeight);
        take('innerRelief', reference?.relief ?? Math.min(2, shortest * 0.3), Math.min(0.5, shortest * 0.1), Math.min(10, shortest * 0.6));
        take('partGap', 20, 10, 100);
        take('bleed', reference?.bleed ?? 5, 0, 5);
    },
};

/* ------------------------------------------------ four-sided corner flip top (151240) */

const fourSidedCornerFlipTop: FlapSpec = {
    groups: () => [
        only('cornerFlap', 'Corner gusset reach'),
        only('tuck', 'Front tuck flap'),
        BLEED,
    ],
    solve(params, take) {
        const { L, W, D, t } = dims(params);
        // DXF-measured: corner gusset reach 17.5 mm on both stocks at the
        // 120 mm cube; front tuck D/4 + t from the cube DXFs at 72/120/180
        // (tuck 18.5/30.5/45.5 at t = 0.5, locking strip + tabs 20/32/47,
        // one half 215x327 / 359x543 / 539x813; 30.8 on N-flute t = 0.8),
        // bleed 3 mm paperboard / 5 mm corrugated (the N-flute DXF at
        // t = 0.8 already bleeds 5). Which dimension drives the tuck off
        // the cube, corner-gusset scaling and flap min/max are unverified.
        take('cornerFlap', Math.min(17.5, D * 0.4, L / 4, W / 4), 5, Math.max(6, Math.min(D, L / 2, W / 2)));
        take('tuck', D / 4 + t, 8, Math.max(10, D));
        take('bleed', t >= 0.8 ? 5 : 3, 0, 10);
    },
};
/* ---------------------------------------------------------------------- open gift box (36011001) */

const openGift36011001: FlapSpec = {
    groups: () => [
        only('giftTurnIn', 'Tray turn-in'),
        only('giftEar', 'Tray ears'),
        only('glue', 'Glue flap'),
        only('giftFlap', 'Cover flap'),
        only('giftMagnet', 'Magnet hole radius'),
        BLEED,
    ],
    solve(params, take) {
        const { D } = dims(params);
        const t = params.rigid?.boardThickness ?? params.thickness;
        // DXF at defaults (184 x 104 x 42, 2 mm board): turn-in 17.1, ears 20,
        // glue 15, cover flap straight 22, magnet holes r7.5, bleed 3.
        take('giftTurnIn', 15 + 1.05 * t, 5, Math.max(10, D * 0.8));
        take('giftEar', 20, 5, Math.max(10, D * 0.8));
        take('glue', 15, 5, 40);
        take('giftFlap', 22, 5, Math.max(10, D));
        take('giftMagnet', 7.5, 1, 15);
        take('bleed', 3, 0, 10);
    },
};

/* ---------------------------------------------------------------------- flower lid box (163020) */

const flowerLidBase: FlapSpec = {
    groups: () => [
        only('petalDepth', 'Flower petal depth'),
        only('petalRadius', 'Petal lobe radius'),
        only('cornerFlap', 'Base corner flaps'),
        only('partGap', 'Space between lid & base'),
        BLEED,
    ],
    solve(params, take) {
        const { L, W, D } = dims(params);
        // DXF at defaults: petal reaches the full depth, lobes are quarter-width semicircles,
        // base corner flaps are 42 mm deep on the 100.6 mm cube.
        take('petalDepth', D, Math.max(10, D * 0.4), D * 1.5);
        take('petalRadius', Math.min(L, W) / 4, 2, Math.min(L, W) / 4);
        take('cornerFlap', Math.min(41.5, D * (41.5 / 100.6)), 5, Math.max(10, D * 0.8));
        take('partGap', 20, 10, 100);
        take('bleed', 3, 0, 10);
    },
};

/* ------------------------------------------------- box with lid, body lotion (36601009, rigid) */

const lotionLid36601009: FlapSpec = {
    groups: () => [only('innerWall', 'Wrap turn-in'), BLEED],
    solve(params, take) {
        // DXF-measured: 15 mm wrap turn-in, 3 mm bleed on the wrap sheets.
        take('innerWall', params.rigid?.turnIn ?? 15, 5, 40);
        take('bleed', 3, 0, 10);
    },
};

/* ---------------------------------------------------------------------- square box with lid (188260) */

// From the Pacdora DXFs at 120 x 120 x 161: 16 mm divider glue flaps, lid tuck
// 14.25 mm on white-350g t=0.5 and 14 mm on corrugated t>=1 (the tuck crease
// stays 15 mm from the tip; the step grows), 60 mm base dust flaps (the lid
// pair is drawn 3.316 mm shorter), bleed 3 mm paper / 5 mm corrugated.
// Bounds are local; Pacdora's flap min/max are unverified.
const squareLidBase: FlapSpec = {
    groups: () => [
        only('glue', 'Glue flap'),
        only('tuck', 'Tuck flap'),
        only('dust', 'Dust flap'),
        BLEED,
    ],
    solve(params, take) {
        const { W, D, t } = dims(params);
        // Parametric DXFs 72x72x97 / 120x120x161 / 180x180x242
        // (sess-1338815756): glue 13/16/19, tuck tip 13/15/25 (tuck field
        // is tip-0.75 at t=0.5), dust = W/2 uncapped (36/60/90).
        const glueW = W <= 72 ? 13 : W <= 120 ? 13 + ((W - 72) * 3) / 48 : Math.min(19, 16 + ((W - 120) * 3) / 60);
        take('glue', glueW, 8, 40);
        const tuckD = D <= 97 ? 12.25 : D <= 161 ? 12.25 + ((D - 97) * 2) / 64 : Math.min(24.25, 14.25 + ((D - 161) * 10) / 81);
        take('tuck', tuckD + 0.25 - 0.5 * Math.min(t, 1), 8, 40);
        take('dust', W / 2, 15, Math.max(60, W * 0.75));
        take('bleed', params.measuredEditorStock?.startsWith('corrugated-') || t > 0.6 ? 5 : 3, 0, 10);
    },
};

/* ---------------------------------------------------------------------- long sleeve drawer (360210) */

const longSleeveDrawer: FlapSpec = {
    groups: () => [
        only('outerLength', 'Sleeve length'),
        only('tab', 'Turn-in tabs'),
        only('wing', 'Corner wings'),
        only('glue', 'Seam flap'),
        only('partGap', 'Space between sheets'),
        BLEED,
    ],
    solve(params, take) {
        const { L, W, D } = dims(params);
        // DXF at 304 x 84 x 84, t = 2: sleeve board 274 (30 of drawer showing),
        // turn-ins 30, corner wings 20, seam flap 23, bleed 3. Bounds are local
        // (Pacdora flap min/max unverified for 360210).
        take('outerLength', L - 30, L * 0.4, L);
        take('tab', 30, 8, Math.max(12, Math.min(W, D) * 0.6));
        take('wing', 20, 6, Math.max(10, Math.min(W, D) * 0.45));
        take('glue', 23, 8, 40);
        take('partGap', 20, 10, 100);
        take('bleed', 3, 0, 10);
    },
};

/* ---------------------------------------------------------------------- polygonal lid box (181220) */

const polygonalLid181220: FlapSpec = {
    groups: () => [
        only('polygonSides', 'Polygon sides (quantity)'),
        only('lidDepth', 'Lid height'),
        only('lidFlap', 'Lid fold-in flaps'),
        only('dust', 'Base fold-in flaps'),
        { key: 'glue', label: 'Glue flaps', size: 'glue', more: [{ key: 'glueAngle', label: 'Glue flap end angle' }] },
        only('telescopeFit', 'Lid oversize (apothem)'),
        only('partGap', 'Space between lid & base'),
        BLEED,
    ],
    solve(params, take) {
        const { L, D, t } = dims(params);
        // Measured DXFs (sess-1338815756, white 0.5, 5 sides) at min/default/max:
        // L36 H108 overall 291.59x324.47 glue 16 dust 16; L60 H180 overall
        // 465.96x518.8 glue 16 dust 27 lid 36 lid flap 28; L90 H270 overall
        // 692.92x760.96 glue 25 dust 41. L follows from the overall width
        // (glue - t + 10*(L+2)*tan36); H is the same 0.6x/1.5x scale as L, and
        // the overall height then gives lid heights 21/36/54 with the 30 gap.
        // Defaults interpolate piecewise-linearly between those three points
        // and clamp outside them; between-point shape, bounds and the thickness
        // terms (lid oversize 4t (corrugated DXF), base flap lid flap - 2t) are unverified.
        const at = (x: number, lo: [number, number], mid: [number, number], hi: [number, number]) =>
            x <= lo[0] ? lo[1]
                : x >= hi[0] ? hi[1]
                    : x < mid[0] ? lo[1] + ((x - lo[0]) * (mid[1] - lo[1])) / (mid[0] - lo[0])
                        : mid[1] + ((x - mid[0]) * (hi[1] - mid[1])) / (hi[0] - mid[0]);
        const sides = take('polygonSides', 5, 3, 12);
        const side = 2 * L * Math.tan(Math.PI / Math.max(3, Math.round(sides)));
        take('lidDepth', at(D, [108, 21], [180, 36], [270, 54]), 5, Math.max(10, D));
        const dust = at(L, [36, 16], [60, 27], [90, 41]);
        const lidFlap = take('lidFlap', dust + 2 * t, 3, Math.max(10, side * 0.45));
        take('dust', lidFlap - 2 * t, 3, Math.max(10, side * 0.45));
        take('glue', at(L, [36, 16], [60, 16], [90, 25]), 3, 60);
        take('glueAngle', 15, 0, 45);
        take('telescopeFit', 4 * t, 0, 20);
        take('partGap', 30, 0, 100);
        const corrugated = params.measuredEditorStock
            ? params.measuredEditorStock.startsWith('corrugated-')
            : params.construction === 'corrugated' || t > 0.8;
        take('bleed', corrugated ? 5 : 3, 0, 15);
    },
};

/* ---------------------------------------------------------------------- double ears lid box (161013) */

const doubleEarsLidBase: FlapSpec = {
    groups: () => [
        only('cornerFlap', 'Base ears'),
        only('lidCornerFlap', 'Lid ears'),
        only('innerWall', 'Base inner walls'),
        only('lidDepth', 'Lid height'),
        only('lidInnerWall', 'Lid inner walls'),
        only('tab', 'Base fold-in flaps'),
        only('lidTab', 'Lid fold-in flaps'),
        only('partGap', 'Space between base & lid'),
        BLEED,
    ],
    solve(params, take) {
        const { L, W, D, t } = dims(params);
        // Pacdora DXFs at 0.6x / 1x / 1.5x the 202.6 x 201.6 x 40.6 default
        // (121.56 x 120.96 x 24.36, 303.9 x 302.4 x 60.9; t=0.5 throughout):
        // base ears 40 / 67 / 101 = round(W / 3), lid ears 42 / 69 / 102 =
        // round((W + 5) / 3) on the 5 mm wider lid floor, inner returns one board short
        // of the wall, lid walls a fixed 2 deeper than the base, fold-in
        // tips 15 / 20 / 20 = min(20, round(min(L, W) / 8)), base-to-lid
        // spacing a fixed 20 and bleed 3 paper at every size. The three
        // sizes scale uniformly, so which dimension each formula keys off
        // between the measured points is fitted, not Pacdora-verified.
        const ear = Math.round(W / 3);
        take('cornerFlap', ear, Math.min(5, W * 0.24), Math.max(10, W * 0.48));
        take('lidCornerFlap', Math.round((W + 5) / 3), Math.min(5, W * 0.24), Math.max(10, (W + 5) * 0.48));
        take('innerWall', D - t, Math.min(Math.max(5, D * 0.4), D - t), D);
        const lidDepth = take('lidDepth', D + 2, Math.min(Math.max(5, D * 0.4), D + 2), D + Math.max(2, D * 0.5));
        take('lidInnerWall', lidDepth - t, Math.min(Math.max(5, lidDepth * 0.4), lidDepth - t), lidDepth);
        const tip = Math.min(20, Math.round(Math.min(L, W) / 8));
        take('tab', tip, Math.min(2, tip), Math.max(5, Math.min(L, W) * 0.45));
        take('lidTab', tip, Math.min(2, tip), Math.max(5, Math.min(L, W) * 0.45));
        take('partGap', 20, 10, 100);
        // Bleed: 3 mm paper (default DXF), 5 mm corrugated (N DXF bleeds sit
        // 5 mm round the cut). N board here is 0.8 mm, so key off the stock,
        // not a thickness threshold paper custom can also reach.
        const stock = params.measuredEditorStock;
        take('bleed', stock ? (stock.startsWith('corrugated-') ? 5 : 3) : t >= 0.8 ? 5 : 3, 0, 15);
    },
};

/* ---------------------------------------------------------------------- board game box with lid */

const rollLidBase: FlapSpec = {
    groups: () => [
        only('slot', 'Corner slots'),
        only('cornerFlap', 'Base corner flaps'),
        only('endFlap', 'Base end flaps'),
        only('lidCornerFlap', 'Lid corner flaps'),
        only('lidEndFlap', 'Lid end flaps'),
        only('shoulder', 'Shoulder width'),
        only('tab', 'Base fold-in flaps'),
        only('lidTab', 'Lid fold-in flaps'),
        only('lidDepth', 'Lid height'),
        only('foldOffset', 'Fold line offset'),
        only('partGap', 'Space between lid & base'),
        BLEED,
    ],
    solve(params, field) {
        const { L, W, D, t } = dims(params);
        const row = game160160Stock(params);
        const details: Partial<Record<FlapKey, number>> | undefined = row?.details;
        const take: TakeFlap = (key, base, min, max) => {
            const value = details?.[key];
            return value === undefined ? field(key, base, min, max)
                : field(key, value, Math.min(min, value), Math.max(max, value));
        };
        const grow = row?.grow ?? rollLidGrowth(t);
        // The outer wall's fold, the flap behind it and the inner wall: three boards and a little room.
        const shoulder = take('shoulder', 3 * t + 0.5, 2 * t + 0.2, Math.min(4 * t + 6, Math.min(L, W) * 0.08));
        const offset = take('foldOffset', Math.min(1, t), 0.1, Math.min(shoulder * 0.9, 3));
        take('slot', Math.max(offset + 0.5, 2 * t), offset + 0.2, Math.min(D * 0.2, offset + 8));
        // Over the base's rim, with a fold-in flap of the lid in between.
        const lidHeight = take('lidDepth', D + 2 * t, Math.max(8 * t, D * 0.3), D + 2 * t);
        const tray = (corner: FlapKey, end: FlapKey, tab: FlapKey, length: number, width: number, height: number) => {
            // Two of them on each wall, with the fold-in flaps' corners between.
            const longest = (side: number) => side * 0.47;
            // On the sheet the corner flap ends below the end flap.
            const room = Math.min(longest(length), height + shoulder + 2 * offset - 1);
            take(corner, Math.min(height + offset, room), Math.min(8, room * 0.4), room);
            take(end, Math.min(D, longest(width)), Math.min(8, longest(width) * 0.4), longest(width));
            const widest = Math.min(40, (width - 2 * shoulder) * 0.4);
            take(tab, Math.min(15, widest), Math.min(5, widest * 0.4), widest);
        };
        tray('cornerFlap', 'endFlap', 'tab', L, W, D);
        tray('lidCornerFlap', 'lidEndFlap', 'lidTab', L + grow, W + grow, lidHeight);
        take('partGap', 20, 10, 100);
        take('bleed', 5, 0, 5);
    },
};

/* ------------------------------------------------------------------------ box with a locking lid */

/** Pacdora 160024 (302 × 302 × 251 mm). The end flaps are measured with their tabs. */
const lockLidBase: FlapSpec = {
    groups: () => [
        {
            key: 'tab',
            label: 'Tray tabs and slots',
            size: 'tab',
            more: [size('W1', 'lockLength', 'Tab width'), size('R1', 'tabTopRadius', 'Top corner radius'), size('R3', 'tabRadius', 'Lower corner radius'), size('R2', 'slitRadius', 'Slot corner radius')],
        },
        {
            key: 'lidTab',
            label: 'Lid tabs and slots',
            size: 'lidTab',
            more: [size('WW1', 'lidTabWidth', 'Tab width'), size('RR1', 'lidTabTopRadius', 'Top corner radius'), size('RR2', 'lidSlitRadius', 'Slot corner radius'), size('RR3', 'lidTabRadius', 'Lower corner radius')],
        },
        only('cornerFlap', 'Body folded flap length'),
        only('lidDepth', 'Lid height'),
        only('lidCornerFlap', 'Lid folded flap length'),
        FOLD_LINE_OFFSET,
        BLEED,
    ],
    solve(params, field) {
        const { L, W, D, t } = dims(params);
        const row = lockLid160024Grade(params);
        const details: Partial<Record<FlapKey, number>> | undefined = row && {
            foldOffset: row.base.offset, lidDepth: row.lid.height, bleed: row.bleedMm,
            cornerFlap: row.base.flap, tab: row.base.tab, lockLength: row.base.tabHeight,
            tabRadius: row.base.tabRadius, tabTopRadius: row.base.topRadius, slitRadius: row.base.slitRadius,
            lidCornerFlap: row.lid.flap, lidTab: row.lid.tab, lidTabWidth: row.lid.tabHeight,
            lidTabRadius: row.lid.tabRadius, lidTabTopRadius: row.lid.topRadius, lidSlitRadius: row.lid.slitRadius,
        };
        const take: TakeFlap = (key, base, min, max) => {
            const value = details?.[key];
            return value === undefined ? field(key, base, min, max)
                : field(key, value, Math.min(min, value), Math.max(max, value));
        };
        // How far outside the side walls the end flaps stand; the lid goes over them.
        const offset = take('foldOffset', t, t, 2 * t);
        const grow = lockLidGrowth(t, offset);
        const lidHeight = take('lidDepth', Math.max(Math.round(D / 3), Math.min(25, D)), Math.min(Math.max(10, 8 * t), D), D);
        const room = lockSlitRoom(t, lidHeight);
        const tray = ([flap, tab, across, radius, top, slit]: FlapKey[], length: number, width: number, height: number) => {
            const side = Math.min(length, width);
            // The flaps of the back and front walls share a side wall: flap and tab take a quarter of it.
            const own = Math.round(side / 12);
            const deep = take(tab, own, side * 0.04, side * 0.16);
            const shortest = Math.max(4 * t, side * 0.08);
            take(flap, Math.max(side / 4 - own, shortest) + own, shortest + deep, Math.max(shortest + deep, Math.min(side * 0.3 + deep, width * 0.47)));
            const tall = take(across, Math.min(50, height / 3), Math.min(8, height * 0.2), height * 0.7 - 2 * room);
            const roundest = Math.min(deep, tall * 0.8);
            const lower = take(radius, Math.min(Math.round(deep * 0.65), roundest), Math.min(1, deep * 0.2), roundest);
            const upper = Math.min(6, deep * 0.3, tall - lower);
            take(top, upper, Math.min(0.5, upper), Math.min(deep * 0.9, tall - lower));
            const bend = Math.min(9, (deep + 2 * t) * 0.35, (tall + 2 * room) * 0.3);
            take(slit, bend, Math.min(1, bend), Math.max(bend, Math.min((deep + 2 * t) * 0.5, (tall + 2 * room) * 0.45)));
        };
        tray(['cornerFlap', 'tab', 'lockLength', 'tabRadius', 'tabTopRadius', 'slitRadius'], L, W, D);
        tray(['lidCornerFlap', 'lidTab', 'lidTabWidth', 'lidTabRadius', 'lidTabTopRadius', 'lidSlitRadius'], L + grow.length, W + grow.width, lidHeight);
        take('bleed', 5, 0, 5);
    },
};

/* ------------------------------------------------------------------------------ easy flip top box */

/**
 * Pacdora 152210 (100.6 × 150.6 × 101.1 mm, 0.5 mm board); groups, order and codes are its own. It shows no
 * number on the sheet for the locks' main size: here that is the step in the hooks.
 */
const flipTopEasy: FlapSpec = {
    groups: () => [
        {
            key: 'wing',
            label: 'Interlocking flaps',
            size: 'wing',
            more: [
                size('D3', 'tab', 'Tuck strip height'),
                size('OF1', 'tabStep', 'Tuck strip overhang'),
                size('DR', 'tabRadius', 'Tuck strip radius'),
                size('KC', 'notchWidth', 'Slot width'),
                size('WR', 'tuckRadius', 'Base flap radius'),
                size('BR', 'baseRadius', 'Base corner radius'),
                size('RY', 'baseRaise', 'Base corner offset'),
            ],
        },
        { key: 'dustGap', label: 'Dust flap', size: 'dustGap', more: [size('R', 'dustRelief', 'Corner relief radius'), size('AS', 'dustFoot', 'Foot height')] },
        { key: 'wingNotch', label: 'Locking tabs and slots', size: 'wingNotch', more: [size('LR', 'wingRadius', 'Hook corner radius'), size('CR', 'cornerRadius', 'Dust flap radius')] },
        FOLD_LINE_OFFSET,
        BLEED,
    ],
    solve(params, take) {
        const { L, W, D, t } = dims(params);
        const tenth = (v: number) => Math.round(v * 10) / 10;
        const half = L / 2;
        const strip = take('tab', Math.min(12, D * 0.3, half * 0.5), Math.min(4, D * 0.1, half * 0.2), Math.min(30, D * 0.45, half * 0.7));
        const measured = easy152210Stock(params);
        const stepStock = Math.round(t * 20 + 1e-6) / 20;
        const tabStep = measured ? Math.round((t <= 1 ? t : t / 2) * 10 + 1e-6) / 10 : t;
        take('tabStep', tabStep, 0, Math.max(tabStep, t));
        const ease = measured ? 2 : Math.min(2, (half - t) * 0.04);
        take('tabRadius', ease, Math.min(0.5, ease), Math.max(ease, Math.min(10, strip * 0.8)));
        take('foldOffset', measured ? (t < .345 ? 0 : t > 1.5 ? t - 1 : t) : t, 0, Math.max(t, 2));
        // Beside the side walls' end flaps and the hooks, and round the corners they meet the box's at.
        const free = Math.min(3.5, half * 0.1);
        const gap = take('dustGap', free, Math.min(free, 2.2 * t), Math.max(free, Math.min(8, half * 0.15)));
        take('dustRelief', 1.3 * t, 1.05 * t, Math.max(1.3 * t, Math.min(2.5 * t, (gap * gap + t * t) / (2 * gap))));
        const step = Math.min(3, half * 0.1) + t;
        const foot = take('dustFoot', step, Math.min(step, 3 * t), Math.max(step, Math.min(15, D * 0.12)));
        const round = take('baseRadius', t, 0.9 * t, 1.8 * t);
        take('baseRaise', 0.6 * t, 0, Math.min(round, 2 * round - 1.1 * t));
        // The hooks' board, from beside the side wall to the middle of the top.
        const wide = half - t - free;
        const hook = take('wing', tenth(W / 8), Math.min(4, W * 0.06), W * 0.3);
        take('notchWidth', Math.max(Math.min(2, W * 0.03), (measured ? 1.2 : 1.5) * t), Math.max(Math.min(1, W * 0.02), 1.1 * t), Math.max(W * 0.06, 2 * t));
        take('wingNotch', measured ? (t < 1 ? 9.55 : 0.09 * L + 0.5) - stepStock : L * 0.09, Math.min(1, wide * 0.05), wide * 0.35);
        const roundest = Math.min(hook * 0.4, wide * 0.2);
        take('wingRadius', measured ? 3.2 : Math.min(tenth(wide * 0.07), roundest), Math.min(0.5, roundest), roundest);
        const corner = Math.min(half, D) * 0.85 - Math.max(gap, foot);
        take('cornerRadius', Math.min(tenth(L / 4), corner), Math.min(1, corner), corner);
        const most = Math.min(half - 2 * t, D - 4 * t) * 0.95;
        take('tuckRadius', Math.min(tenth((L - 2 * t) / 8), most), Math.min(1, most), most);
        take('bleed', params.flapSizes?.standard && t >= 1 ? 5 : 3, 0, 5);
    },
};

/* ---------------------------------------------------------------------------- gift sleeve box */

/** Pacdora 128022 (200.6 × 110.6 × 51 mm, 0.5 mm board); groups, order and codes are its own. */
const giftSleeve: FlapSpec = {
    groups: () => [
        {
            key: 'wing',
            label: 'Interlocking flaps',
            size: 'wing',
            more: [
                size('BR3', 'hookRadius', 'Hook corner radius'),
                size('B3', 'hookHeight', 'Hook height'),
                size('BR', 'hookTopRadius', 'Outer corner radius'),
                size('BW', 'hookLength', 'Hook length'),
                size('BR2', 'slotRadius', 'Slot end radius'),
            ],
        },
        { key: 'outerLength', label: 'Sleeve', size: 'outerLength', more: [size('TW', 'outerWidth', 'Width'), size('TD', 'outerHeight', 'Height')] },
        { ...PACDORA_GLUE, label: 'Sleeve glue flap' },
        { key: 'tab', label: 'Folding bottom panel', size: 'tab', more: [size('CT', 'tabAngle', 'Side angle, long walls'), size('CX', 'tabStep', 'Setback, short walls')] },
        only('endFlap', 'Body folded flap length'),
        only('shoulder', 'Inner side panel width'),
        only('foldOffset', 'Fold offset'),
        BLEED,
    ],
    solve(params, field) {
        const { L, W, D, t } = dims(params);
        const row = giftSleeve128022Grade(params);
        const details: Partial<Record<FlapKey, number>> | undefined = row && { ...row.details, bleed: row.bleedMm };
        const take: TakeFlap = (key, base, min, max) => {
            const value = details?.[key];
            return value === undefined ? field(key, base, min, max)
                : field(key, value, Math.min(min, value), Math.max(max, value));
        };
        const short = Math.min(L, W);
        // The hollow in the walls: the gussets lie in the long ones, the hooked flaps in the short ones.
        const rim = take('shoulder', clamp(short * 0.1, Math.min(4 * t + 1, short * 0.1), 10), Math.min(4 * t + 1, short * 0.08), Math.min(30, short * 0.18));
        take('foldOffset', t, t, Math.max(t, Math.min(2 * t, rim - 2 * t)));
        // Out to the slot's mouth; its far side is at the middle of the box's width, and the hook goes on from there.
        const reach = W / 2 - rim;
        const middle = reach + (t + 0.1) / 2;
        const arm = take('wing', middle - Math.min(11.6, reach * 0.35), middle - reach * 0.6, middle - Math.min(2, reach * 0.1));
        const hook = take('hookLength', Math.min(15, reach * 0.4), Math.min(5, reach * 0.2), Math.min(40, reach * 0.8));
        const deep = (D - 4 * t) / 2;
        const own = deep - Math.min(6.5, deep * 0.27);
        const high = take('hookHeight', own, own * 0.5, deep * 0.95);
        const small = Math.min(3, hook / 3, high / 3);
        take('hookRadius', small, Math.min(0.5, small), Math.max(small, Math.min(hook, high) * 0.45));
        const large = Math.min(4, hook / 3, (high + deep) / 3);
        take('hookTopRadius', large, Math.min(0.5, large), Math.max(large, Math.min(hook * 0.9, 15, (high + deep) * 0.45)));
        const tip = Math.min(0.5, (middle - arm) / 4);
        take('slotRadius', tip, Math.min(0.2, tip), Math.max(tip, Math.min(3, (middle - arm) / 4)));
        const free = short - 2 * rim - 4 * t;
        const [tab, least, most] = [Math.min(15, free * 0.35), Math.min(4, free * 0.2), Math.min(30, free * 0.42)];
        take('tab', tab, least, most);
        take('tabStep', t, 0, Math.max(t, Math.min(5, free * 0.05)));
        const folded = take('endFlap', tab, least, most);
        take('tabAngle', 20, 0, Math.min(45, atan((L * 0.15) / folded)));
        const [room, tight, loose] = [Math.max(2, 4 * t), Math.max(1, 2 * t), Math.max(6, 8 * t)];
        const length = take('outerLength', L + room + t, L + tight, L + loose + t);
        take('outerWidth', W + room, W + tight, W + loose);
        const height = take('outerHeight', D + room, D + tight, D + loose);
        const glue = take('glue', Math.min(16, D * 0.8, W * 0.4), Math.min(6, D * 0.4), Math.min(40, height - 2 * t - 1, W * 0.6));
        take('glueAngle', 15, 0, endAngle(glue, length));
        take('bleed', 3, 0, 5);
    },
};

/* ---------------------------------------------------------------------- bakery box with window */

const bakery: FlapSpec = {
    groups: () => [
        {
            key: 'lidTab',
            label: 'Lid lock tab',
            size: 'lidTab',
            more: [
                { key: 'lidTabWidth', label: 'Width' },
                { key: 'lidTabRadius', label: 'Corner radius' },
            ],
        },
        only('liner', 'Lid liner flap'),
        {
            key: 'wing',
            label: 'Corner lock flaps',
            size: 'wing',
            more: [
                { key: 'wingNotch', label: 'Notch slope' },
                { key: 'wingRadius', label: 'Corner radius' },
            ],
        },
        { key: 'innerWall', label: 'Inner side flaps', size: 'innerWall', more: [{ key: 'innerChamfer', label: 'End chamfer' }] },
        { key: 'platform', label: 'Front platform', size: 'platform', more: [{ key: 'legAngle', label: 'Leg side angle' }] },
        BLEED,
    ],
    solve(params, take) {
        const { L, W, D } = dims(params);
        const measured = bakery156221Flaps(params);
        const drop = take('platform', measured?.platform ?? D / 2 + 0.5, D * 0.4, D * 0.8);
        // The tab goes in behind the front wall, above the platform.
        const tab = take('lidTab', Math.min(25, D / 2 - 0.5), Math.min(10, D * 0.3), drop - 1);
        const width = take('lidTabWidth', Math.min(50, L * 0.25), Math.min(25, L * 0.15), L * 0.5);
        take('lidTabRadius', Math.min(8, width / 2 - 3.5, tab / 2), 0, Math.min(25, width / 2 - 3.5, tab * 0.6));
        // The liner goes round the window, 5/6 of the way down the lid.
        take('liner', measured?.liner ?? W - 1.5, Math.min(W - 1.5, W * 0.84 + 6.5), W - 1.5);
        // The wings' hooks: an ear past the middle of the side, behind a notch half the wall deep.
        const height = D - 4.3;
        const ear = take('wing', Math.min(30, W * 0.2), Math.min(10, W * 0.1), Math.min(60, W * 0.3));
        take('wingNotch', Math.min(19.3, W * 0.13), Math.min(5, W * 0.04), Math.min(40, W * 0.25));
        take('wingRadius', Math.min(8, height / 4, ear / 2), 0, Math.min(25, height / 2 - 1, ear * 0.9));
        take('innerWall', measured?.innerWall ?? D - 1.3, D * 0.5, D - 1.3);
        take('innerChamfer', measured?.innerChamfer ?? 2.5, 0, Math.min(15, D * 0.3));
        // The legs are as long as the platform is high, and may not meet under it.
        const leg = D - 1.3 - drop;
        take('legAngle', 15, 0, Math.min(45, atan((W * 0.3) / leg)));
        take('bleed', measured?.bleed ?? 3, 0, 10);
    },
};

/* -------------------------------------------------------------------- cake box with a window */

const cakeGable: FlapSpec = {
    groups: () => [
        PACDORA_GLUE,
        {
            key: 'snapLock',
            label: 'Snap-lock bottom',
            size: 'notchDepth',
            more: [
                size('S1', 'shoulder', 'Shoulder width'),
                size('K3', 'sideTab', 'Side flap foot'),
                size('MT', 'lockOffset', 'Side flap setback'),
                size('MR', 'sideTabRadius', 'Corner radius'),
                size('MR1', 'tongueRadius', 'Tongue corner radius'),
                size('BR', 'baseRadius', 'Base corner radius'),
                size('RY', 'baseRaise', 'Base corner offset'),
            ],
        },
        {
            key: 'handle',
            label: 'Handle flap',
            size: 'ridge',
            more: [
                size('HR', 'hookRadius', 'Knob radius'),
                size('SW', 'handleWidth', 'Grip width'),
                size('SD', 'handleHeight', 'Grip height'),
                size('HT', 'tabAngle', 'Side angle'),
                size('R1', 'rootRadius', 'Knob root radius'),
                size('R', 'handleRadius', 'Grip corner radius'),
                size('SR', 'slitRadius', 'Corner relief radius'),
            ],
        },
        { key: 'ends', label: 'Handle mating side flaps', size: 'handleTop', more: [size('HR1', 'tabTopRadius', 'Top radius'), size('HX', 'slot', 'Slot width')] },
        only('closureAngle', 'Gable angle'),
        BLEED,
    ],
    solve(params, take) {
        const { L, W, D, t } = dims(params);
        const row = cake11229001Row(params);
        const m = row && 'details' in row ? row.details : undefined;
        const board = Math.max(0.5, t);
        const glue = take('glue', clamp(W * 0.23, 10, 25), Math.min(8, W * 0.2), Math.min(45, W * 0.45));
        take('glueAngle', Math.min(15, endAngle(glue, D)), 0, endAngle(glue, D));

        const notch = take('notchDepth', W / 5, Math.min(6, W * 0.08), W * 0.4);
        const shoulder = take('shoulder', L / 4, L * 0.12, L * 0.38);
        const room = L / 2 - shoulder - 0.5;
        const foot = take('sideTab', Math.min(W / 5, room), Math.min(5, room * 0.5), room);
        const back = take('lockOffset', 0, 0, W * 0.15);
        const corner = 0.45 * Math.min(notch, foot, shoulder - board, W / 2 - back - board);
        take('sideTabRadius', Math.min(6, corner), 0, corner);
        take('tongueRadius', Math.min(6, 0.45 * notch), 0, 0.45 * notch);
        const round = take('baseRadius', m?.baseRadius ?? board, Math.min(m?.baseRadius ?? board, 0.8 * board), 1.8 * board);
        take('baseRaise', m?.baseRaise ?? 0.6 * board, 0, Math.min(1.2 * board, 0.95 * round));

        const gable = take('closureAngle', 30, 15, 45);
        const { rise } = cakeGableRoof(params, { closureAngle: gable, tabAngle: 0 });
        const steepest = Math.min(45, atan((L * 0.2) / rise));
        const angle = take('tabAngle', Math.min(35, steepest), Math.min(15, steepest), steepest);
        const ridge = L - 2 * rise * Math.tan(angle * DEG);
        const run = Math.tan(angle * DEG);
        // The handle narrows to its top along the ends, which lean against it.
        const high = take('ridge', Math.min(W / 2, (0.3 * ridge) / run), Math.min(20, W * 0.3, (0.3 * ridge) / run), Math.min(W, (0.36 * ridge) / run));
        const root = take('rootRadius', m?.rootRadius ?? 0.25, m ? 0 : 0.05, Math.max(1, m?.rootRadius ?? 0));
        // Its knobs are under its top, however far up they are.
        const most = (high * 0.97 - (2 * root + 1.214 * board) / run) / (2 / run + 1);
        const knob = take('hookRadius', m?.hookRadius ?? Math.min(0.2856 * high * run, most), most * 0.4, most);
        const deep = take('handleHeight', Math.round(high * 0.51), Math.min(12, high * 0.35), high * 0.72);
        const free = 2 * (ridge / 2 - Math.max(2 * knob + 2, deep * run) - Math.min(6, ridge * 0.06));
        const wide = take('handleWidth', Math.min(Math.round(L / 3), free), Math.min(30, free * 0.5), free);
        take('handleRadius', Math.min(9, deep * 0.35, wide * 0.35), 0, Math.min(deep, wide) * 0.48);
        take('slitRadius', m?.slitRadius ?? board, 0, 2 * board);

        const slotWidth = m?.slot ?? Math.max(3, 2 * t + 2);
        const slot = take('slot', slotWidth, Math.min(slotWidth, Math.max(1.5, 2 * t + 1)), Math.max(6, 2 * t + 5));
        take('handleTop', Math.min(20, high * 0.4), slot / 2 + 3, Math.max(slot / 2 + 3, Math.min(40, W * 0.4)));
        take('tabTopRadius', Math.max(Math.round(W * 0.164), slot / 2 + 3), slot / 2 + 3, Math.max(slot / 2 + 3, W * 0.3));
        take('bleed', row?.bleedMm ?? 3, 0, 10);
    },
};

/** Flip cover 151070: measurements correspond to its supplied reference sheet. */
const flipCover: FlapSpec = {
    groups: () => [
        { key: 'cornerFlap', label: 'Corner flaps', size: 'cornerFlap', more: [
            { key: 'innerWall', label: 'Corner flap width' }, { key: 'dustGap', label: 'Side gap' },
            { key: 'dustRadius', label: 'Corner relief radius' }, { key: 'tuckGap', label: 'End gap' },
        ] },
        { key: 'tuck', label: 'Tuck flap', size: 'tuck', more: [{ key: 'tuckRadius', label: 'Corner radius' }] },
        { key: 'mailerLockCount', label: 'Locking tabs', size: 'mailerLockCount', more: [
            { key: 'mailerSlotWidth', label: 'Slot depth' }, { key: 'slot', label: 'Slot width' },
            { key: 'wingRadius', label: 'Side flap corner radius' }, { key: 'lockSpacing', label: 'Slot centre spacing' },
            { key: 'mailerInnerSetback', label: 'Corner flap setback' },
        ] },
        only('dust', 'Dust flap length'), only('foldOffset', 'Fold offset'), only('dustAngle', 'Side panel angle'), BLEED,
    ],
    solve(params, take) {
        const { L, W, D, t } = dims(params);
        const corner = take('cornerFlap', W * (112 / 205.5), Math.max(D + 2, 10), Math.max(D + 2, W * 0.9));
        take('innerWall', D, 3, Math.max(3, D * 2));
        const profile = flipCoverProfile(params);
        const nx = take('dustGap', profile?.gap ?? 3, 0.5, Math.min(10, D / 4));
        const relief = params.flapSizes?.dustRadius;
        const requested = typeof relief === 'number' ? relief * (params.unit === 'in' ? 25.4 : 1) : profile?.radius ?? Math.min(1.5, Math.round(t * 20) / 20);
        const ny = take('tuckGap', profile?.gap ?? Math.max(3, 2 * requested), 0.5, Math.min(10, corner / 4));
        take('dustRadius', Math.min(requested, ny / 2), 0, Math.min(nx, ny / 2, D / 4));
        const tuck = take('tuck', D / 2, 3, Math.max(3, Math.min(W / 2, D)));
        take('tuckRadius', 10, 0, Math.max(0, Math.min(tuck / 2, L / 4)));
        take('mailerLockCount', 2, 2, 2);
        // Defaults follow the measured rim, including 0.5 mm paper slots
        // and the 15 mm A-flute slot. Preserve the historical cap for shallow boxes.
        const cap = Math.max(1, Math.min(6, D / 3));
        const measuredSlot = Math.min(5, cap) * flipCoverRim(t) / 5;
        const slotDepth = take('mailerSlotWidth', measuredSlot, Math.min(1, measuredSlot), Math.max(cap, measuredSlot));
        const slot = take('slot', L * (60 / 302), 3, Math.max(3, L / 3));
        take('wingRadius', 10, 0, Math.max(0, Math.min(20, D / 2, slot / 2)));
        take('lockSpacing', L * (120 / 302), slot + 2, Math.max(slot + 2, L - slot - 2));
        take('mailerInnerSetback', profile?.lidInset ?? t, 0, Math.min(slotDepth, D / 4));
        take('dust', 20, 3, Math.max(3, Math.min(80, W / 3)));
        take('foldOffset', profile?.lidInset ?? t, 0, Math.min(10, (D - ny) / 2));
        take('dustAngle', 45, 0, 75);
        take('bleed', 5, 0, 15);
    },
};

const flipTopHandle: FlapSpec = {
    // Pacdora 156200: defaults measured from DXFs every flute 2026-12-24
    // (305 × 205.5 × 100.5, overall 566 x N843 F842.8 E842.5 B843
    // C/BE845 A846) and at 0.6×/1.5× size on E-flute (183 × 123.3 × 60.3
    // overall 339.6 × 515.3; 457.5 × 308.25 × 150.75 overall 819 × 1249).
    // Size formulas below are exact at all three measured sizes: handle
    // width 122/160/160, handle length D+4 (64.3/104.5/154.75), hand hole
    // 92×34 / 120×44 / 120×44, lock tab 46×23 / 50×25 / 50×25, corner
    // reach 46/79/120, rim 18/30/30, inner panel D−5.5 on E-flute.
    // Caps bind from the standard size up; nothing scales uniformly.
    // The three sizes are uniform scalings of each other, so which box
    // dimension drives each capped feature (and behaviour between the
    // measured points) is a structural choice, unverified on Pacdora;
    // min/max are local editor bounds (Pacdora's unverified).
    groups: () => [
        { key: 'handleWidth', label: 'Handle', size: 'handleWidth', more: [
            { key: 'handleHeight', label: 'Handle length' },
            { key: 'hangHoleWidth', label: 'Hand hole width' },
            { key: 'hangHoleHeight', label: 'Hand hole height' },
            { key: 'slotHeight', label: 'Lid slot height' },
        ] },
        { key: 'tuck', label: 'Lock tab', size: 'tuck', more: [{ key: 'lidTabWidth', label: 'Lock tab width' }] },
        only('cornerFlap', 'Corner flap reach'),
        only('dust', 'Side rim flap'),
        only('innerWall', 'Front inner panel'),
        BLEED,
    ],
    solve(params, take) {
        const { L, W, D, t } = dims(params);
        const handleW = take('handleWidth', Math.min(160, Math.round(L * 2 / 3)), 40, Math.max(40, L - 20));
        take('handleHeight', D + 4, Math.min(40, D + 4), Math.max(D + 4, D * 1.6));
        take('hangHoleWidth', Math.min(120, handleW - 30), 20, Math.max(20, handleW - 10));
        take('hangHoleHeight', Math.min(44, Math.round(D * 0.56)), 10, 80);
        take('slotHeight', fluteMeasured(t, [4.5, 5.4, 6, 12, 16, 20], 6), 2, 24);
        take('tuck', Math.min(fluteMeasured(t, [25, 25, 25, 25, 26, 26], 25), Math.round(D * 0.38)),
            5, Math.max(5, Math.min(60, D)));
        take('lidTabWidth', Math.min(50, Math.round(L * 0.25)), 10, Math.max(10, L * 0.6));
        // Corner flap panel is round(0.4W) wide (49/82/123); the reach
        // past the base edge is that less the hinge allowance, which
        // steps up on thick flutes (79/78/77/76 at the standard size).
        take('cornerFlap', Math.round(W * 0.4) - fluteMeasured(t, [3, 3, 3, 4, 5, 6], 3),
            10, Math.max(10, Math.min(W * 0.6, D + 20)));
        take('dust', Math.min(30, Math.round(D * 0.3)), 5, Math.max(5, Math.min(80, W / 3)));
        take('innerWall', Math.max(20, D - fluteMeasured(t, [3.5, 4.2, 5.5, 12, 16, 20], 5.5)), 10, Math.max(10, D));
        // Bleed measured 5 mm on E-flute; paper takes the usual 3 mm.
        take('bleed', params.measuredEditorStock?.startsWith('corrugated-') || t > 0.8 ? 5 : 3, 0, 15);
    },
};

const ampoule: FlapSpec = {
    groups: () => [
        { key: 'glue', label: 'Glue flap', size: 'glue', more: [{ key: 'glueAngle', label: 'End taper angle' }] },
        { key: 'tuck', label: 'Tuck flap depth', size: 'tuck', more: [
            { key: 'lock', label: 'Shoulder cut length' }, { key: 'tuckRadius', label: 'Outer corner radius' },
            { key: 'tuckAngle', label: 'Side taper angle' }, { key: 'tuckGap', label: 'Side inset' },
            { key: 'lockOffset', label: 'Shoulder drop' }, { key: 'lockNotch', label: 'Notch depth' },
            { key: 'lockRadius', label: 'Notch corner radius' },
        ] },
        { key: 'dust', label: 'Dust flap depth', size: 'dust', more: [
            { key: 'dustRadius', label: 'Outer corner radius' }, { key: 'dustAngle', label: 'Outer side taper angle' },
            { key: 'dustGap', label: 'Outer side inset' }, { key: 'dustFoot', label: 'Outer side foot height' },
            { key: 'dustShoulderWidth', label: 'Outer shoulder width' }, { key: 'dustShoulderHeight', label: 'Outer shoulder height' },
            { key: 'dustLidGap', label: 'Lid-side foot inset' }, { key: 'dustLidTop', label: 'Lid-side top inset' },
            { key: 'dustLidFoot', label: 'Lid-side foot height' }, { key: 'dustRelief', label: 'Lid-side corner relief' },
            { key: 'dustOffset', label: 'Flap crease offset' },
        ] },
        { key: 'tab', label: 'Snap-lock notch depth', size: 'tab', more: [
            { key: 'ampouleSlots', label: 'Additional locking slots' }, { key: 'autoStep', label: 'Side flap step height' },
            { key: 'autoAngle', label: 'Lock tongue taper angle' }, { key: 'autoRadius', label: 'Notch corner radius' },
            { key: 'autoTabRadius', label: 'Side flap corner radius' }, { key: 'autoRelief', label: 'Side flap crease relief' },
        ] },
        { key: 'thumbWidth', label: 'Thumb cut width', size: 'thumbWidth', more: [{ key: 'thumbDepth', label: 'Thumb cut depth' }, { key: 'notchWidth', label: 'Thumb cut centre from side' }] },
        BLEED,
    ],
    solve(params, take) {
        const { L, W, D } = dims(params);
        const glue = take('glue', Math.min(13, W * 0.34), 2, Math.max(2, Math.min(25, W * 0.5)));
        take('glueAngle', 15, 0, Math.min(45, Math.atan(D * 0.35 / glue) * 180 / Math.PI));
        const tuck = take('tuck', 11, 3, Math.max(3, Math.min(W, 30)));
        take('lock', 6, 1, Math.max(1, Math.min(15, L / 4)));
        take('tuckRadius', Math.min(6, Math.max(0, tuck - 0.5)), 0, Math.max(0, Math.min(tuck - 0.5, L / 3)));
        take('tuckAngle', 0, 0, 15); take('tuckGap', 0.5, 0, Math.min(3, L / 12));
        take('lockOffset', 0.75, 0, Math.min(3, tuck / 4)); take('lockNotch', 0.5, 0, Math.min(3, tuck / 4));
        take('lockRadius', 0.5, 0, Math.min(2, tuck / 6));
        const dust = take('dust', Math.min(22, W * 0.8), 5, Math.max(5, W));
        take('dustRadius', Math.min(6, dust / 3), 0, Math.max(0, Math.min(dust / 2, W / 5)));
        take('dustAngle', 13, 0, 30);
        take('dustGap', 0.3, 0, Math.min(3, W / 10));
        take('dustFoot', Math.min(4, dust / 4), 0, Math.min(10, dust / 2));
        take('dustShoulderWidth', Math.min(3, W / 8), 0, Math.min(8, W / 4));
        take('dustShoulderHeight', Math.min(3, dust / 6), 0, Math.min(8, dust / 3));
        take('dustLidGap', Math.min(3.5, W / 8), 0, Math.min(8, W / 4));
        take('dustLidTop', Math.min(4.5, W / 7), 0, Math.min(10, W / 3));
        take('dustLidFoot', Math.min(3.5, dust / 6), 0, Math.min(8, dust / 3));
        take('dustRelief', 0.65, 0, Math.min(2, W / 10));
        take('dustOffset', 0.5, 0, Math.min(2, D / 10));
        take('tab', Math.min(12, W * 0.45), 2, Math.max(2, W * 0.7));
        take('autoStep', Math.min(6, W / 4), 1, Math.max(1, Math.min(12, W / 3)));
        take('ampouleSlots', 0, 0, 2); take('autoAngle', 0, 0, 15);
        take('autoRadius', 3, 0, Math.min(6, W / 6)); take('autoTabRadius', 0.5, 0, Math.min(2, W / 12));
        take('autoRelief', 0.3, 0, Math.min(2, W / 12));
        const thumb = take('thumbWidth', Math.min(18, L * 0.6), 3, Math.max(3, L * 0.8));
        take('thumbDepth', Math.min(9, thumb / 2), 1, Math.max(1, thumb / 2));
        take('notchWidth', L / 2, thumb / 2, Math.max(thumb / 2, L - thumb / 2));
        take('bleed', 3, 0, 10);
    },
};

/* ------------------------------------------------------------------------ inserts / dividers supports */

/** Pacdora 310140 (200.6 × 100.6 × 50.3 mm, 0.5 mm board); groups, order and codes are its own. */
const insertSupport: FlapSpec = {
    groups: () => [
        { key: 'pocketDepth', label: 'Liner body', size: 'pocketDepth', more: [size('Y1', 'pocketDepthRight', 'Long side depth'), size('R', 'relief', 'Corner relief radius')] },
        { key: 'linerAngle', label: 'Long-edge cushioning flaps', size: 'linerAngle', more: [size('R2', 'wallRadius', 'Corner radius')] },
        { key: 'tabAngle', label: 'Short-edge cushioning flaps', size: 'tabAngle', more: [size('R1', 'cornerRadius', 'Corner radius')] },
        { key: 'holeSize', label: 'Liner locating holes', size: 'holeSize', more: [size('Y', 'slotWidth', 'Width')] },
        only('tab', 'Support tab height'),
        only('thumbRadius', 'Thumb notch radius'),
        BLEED,
    ],
    solve(params, take) {
        const { L, W, D: H, t } = dims(params);
        const profile = support310140Row(params);
        // The live 4 mm corrugated drawing has four full-caliper relief
        // arcs. Retain the historical 3 mm limit for unmeasured tooling.
        const reliefLimit = profile ? Math.max(3, profile.input[3]) : 3;
        take('relief', t, 0, Math.min(reliefLimit, H / 10));
        // The walls lean in from their creases and round off at the foot.
        const lean = take('linerAngle', 10, 0, 30);
        take('wallRadius', Math.min(10, H * 0.3, L * 0.1), 0, Math.min(H * 0.6, L / 2 - H * Math.tan((lean * Math.PI) / 180) - 1));
        const leanShort = take('tabAngle', 10, 0, 30);
        take('cornerRadius', Math.min(10, H * 0.3, W * 0.15), 0, Math.min(H * 0.6, W / 2 - H * Math.tan((leanShort * Math.PI) / 180) - 1));
        // The shelf under the top, as high as the support tab; the pocket's sides rest on it.
        const tab = take('tab', Math.min(25, H / 2), Math.min(5, H / 4), Math.max(Math.min(5, H / 4), H - t - 5));
        const length = take('holeSize', Math.round((L * 2) / 3), Math.min(20, L / 4), L - 10);
        const width = take('slotWidth', Math.min(length / 2, W - 10), Math.min(10, W / 4), W - 10);
        const reach = Math.max(1, H - t - tab);
        take('pocketDepth', Math.min(reach, length / 2 - 2), 1, Math.max(1, length / 2 - 2));
        take('pocketDepthRight', Math.min(reach, width / 2 - 2), 1, Math.max(1, width / 2 - 2));
        take('thumbRadius', Math.min(7.5, length / 8), 0, Math.min(20, length / 4));
        take('bleed', profile?.bleedMm ?? 3, 0, 10);
    },
};

/* ------------------------------------------------------------------------------------------- */

/** Pacdora 150040 FEFCO 0421: Details fields at the DXF sizes, blue numbers on each flap.
 *  Min/max are local guard rails only — Pacdora's flap bounds are unverified. */
const fefco0421_150040: FlapSpec = {
    groups: () => [
        { key: 'cornerFlap', label: 'Corner dust flap', size: 'cornerFlap', more: [] },
        { key: 'lidDepth', label: 'Lid', size: 'lidDepth', more: [] },
        { key: 'tuck', label: 'Lid tuck flap', size: 'tuck', more: [] },
        { key: 'innerBody', label: 'Inner end wall', size: 'innerBody', more: [
            { key: 'tab', label: 'Lock tab' }, { key: 'slotLength', label: 'Lock slot length' },
            { key: 'slotWidth', label: 'Lock slot width' }] },
        only('foldOffset', 'End rim (fold offset)'),
        BLEED,
    ],
    solve(params, take) {
        const { L, W, D, t } = dims(params);
        // Three-size DXFs (2026-12-24, t=1.5): the corner flap's hinge-to-tip
        // extent is round(0.4W) = 49/81/122 at W=122.1/203.5/305.25, so the
        // body past the 2t hinge band is that minus 3 at t=1.5 (46/78/119).
        // The flute table keeps the per-flute body measured at the standard
        // width; it is not a uniform scale of the whole sheet.
        const corner = Math.round(W * 0.4) - 3 + fluteMeasured(t, [0.5, 0.8, 0, -3.5, -6, -8.5], 0);
        take('cornerFlap', Math.max(10, Math.min(corner, Math.max(20, L / 2))), 10, Math.max(20, L / 2));
        take('lidDepth', W - t, W * 0.5, W + Math.max(10, 4 * t));
        take('tuck', D - t, 5, Math.max(10, D));
        take('innerBody', D - fluteMeasured(t, [1.5, 1.5, 2.25, 4.5, 6, 7.5], 1.5 * t), 5, Math.max(10, D));
        take('tab', fluteMeasured(t, [3, 3, 3.75, 6.5, 8, 9.5], 2.5 * t), 1, Math.max(5, D * 0.5));
        // Lock slot length is round(0.2W) = 24/41/61 at the same three widths
        // (tab centres sit the same distance either side of the base centre).
        take('slotLength', Math.max(10, Math.min(Math.round(W * 0.2), Math.max(15, W * 0.6))), 10, Math.max(15, W * 0.6));
        take('slotWidth', 2 * t, 0.5, Math.max(3, 6 * t));
        take('foldOffset', 2 * t, 0.5, Math.max(6, 6 * t));
        // Bleed measured 5 mm on the E-flute DXF; paper bleed is unverified.
        take('bleed', params.construction === 'corrugated' || t > 0.8 ? 5 : 3, 0, 15);
    },
};

/** Pacdora 110090 heart-tab lid: Details fields at the DXF sizes, blue numbers on each flap. */
const tuckLid110090: FlapSpec = {
    groups: () => [
        { key: 'lidFlap', label: 'Lid flap', size: 'lidFlap', more: [{ key: 'lidTab', label: 'Heart tab' }] },
        { key: 'tuck', label: 'Tuck flap', size: 'tuck', more: [] },
        { key: 'dust', label: 'Bottom flap', size: 'dust', more: [] },
        { key: 'slotWidth', label: 'Centre slit width', size: 'slotWidth', more: [{ key: 'slitLength', label: 'Slit length' }] },
        only('relief', 'Flap relief'),
        PACDORA_GLUE,
        BLEED,
    ],
    solve(params, take) {
        const { L, W, D } = dims(params);
        const m = Math.min(L, W);
        take('lidFlap', m * 0.5, 5, Math.max(10, D));
        take('lidTab', (m * 62) / 164, 5, Math.max(10, D * 0.6));
        take('tuck', (m * 103) / 164, 5, Math.max(10, D));
        take('dust', (m * 115) / 164, 5, Math.max(10, D));
        take('slotWidth', 3, 0.5, Math.max(1, m * 0.1));
        take('slitLength', 40, 2, Math.max(5, D * 0.5));
        take('relief', 0.5, 0, Math.max(1, m * 0.05));
        const glue = take('glue', Math.min(25, m * 0.2), 3, Math.max(5, m * 0.4));
        take('glueAngle', 15, 0, endAngle(glue, D));
        // Bleed measured: 3 mm paper (t=0.5 DXF), 5 mm corrugated (B-flute DXF).
        take('bleed', params.measuredEditorStock?.startsWith('corrugated-') || dims(params).t > 0.8 ? 5 : 3, 0, 15);
    },
};

/** Pacdora 112060 Christmas heart: Details fields at the DXF sizes (120 cube, white t0.5), blue numbers on each flap. */
const christmasHeart112060: FlapSpec = {
    groups: () => [
        { key: 'lidFlap', label: 'Lid flap', size: 'lidFlap', more: [{ key: 'lidTab', label: 'Heart tab' }] },
        { key: 'tuck', label: 'Tuck flap', size: 'tuck', more: [] },
        { key: 'dust', label: 'Bottom flap', size: 'dust', more: [] },
        { key: 'slotWidth', label: 'Centre slit width', size: 'slotWidth', more: [{ key: 'slitLength', label: 'Slit length' }] },
        only('relief', 'Flap relief'),
        PACDORA_GLUE,
        BLEED,
    ],
    solve(params, take) {
        const { L, W, D } = dims(params);
        const m = Math.min(L, W);
        // Parametric DXFs 72/120/180 cube (sess-1338815756): heart tab is
        // integer-mm round(3m/8)=27/45/68, bottom flap floors to 0.5mm
        // (57.5/96/144), glue stays 16 to 120 then rises to 35 at 180.
        take('lidFlap', m * 0.5, 5, Math.max(10, D));
        take('lidTab', Math.round(m * 0.375), 5, Math.max(10, D * 0.6));
        take('tuck', m * 0.625, 5, Math.max(10, D));
        take('dust', Math.floor(m * 0.8 * 2) / 2, 5, Math.max(10, D));
        take('slotWidth', (m * 16) / 120, 0.5, Math.max(1, m * 0.3));
        take('slitLength', (m * 30.5) / 120, 2, Math.max(5, D * 0.5));
        take('relief', 0.5, 0, Math.max(1, m * 0.05));
        const glue = take('glue', m <= 120 ? 16 : Math.min(35, 16 + ((m - 120) * 19) / 60), 3, Math.max(40, m * 0.4));
        take('glueAngle', 15, 0, endAngle(glue, D));
        // Bleed measured on DXFs: 3 mm paper, 5 mm corrugated (N/F/E/B).
        take('bleed', params.measuredEditorStock?.startsWith('corrugated-') || dims(params).t > 0.8 ? 5 : 3, 0, 15);
    },
};

/** Pacdora 112100 Barbie favor: Details G/K1/RW/W2/slot at the DXF sizes. */
const barbieFavor112100: FlapSpec = {
    groups: () => [
        { key: 'glue', label: 'G Glue flap', size: 'glue', more: [size('GT', 'glueAngle', 'End angle')] },
        { key: 'lidFlap', label: 'W2 Handle flap', size: 'lidFlap', more: [size('RW', 'handleRadius', 'Handle radius')] },
        { key: 'notchDepth', label: 'K1 Bottom notch', size: 'notchDepth', more: [] },
        { key: 'slotWidth', label: 'Slot width', size: 'slotWidth', more: [] },
        BLEED,
    ],
    solve(params, take) {
        const { L, W, D } = dims(params);
        // Defaults from the three proportional DXFs (sess-1338815756
        // -20/-24/-27, t=0.5): 90x55.8x210 glue 16, K1 15, RW 34, W2 27.4;
        // 150x93x350 glue 16, K1 22, RW 56, W2 46; 225x139.5x525 glue 35,
        // K1 28, RW 84, W2 69.25. So W2 = W/2 - 0.5, RW snaps to
        // round(56L/150), K1 is round(22W/93) clamped 15..28, and glue
        // stays 16 up to the factory length then grows to a 35 cap (the
        // driver/interpolation between the measured points is unverified).
        // Min/max below are local editor bounds — Pacdora's flap bounds
        // are unverified for 112100.
        const glue = take('glue', clamp(16 + Math.max(0, L - 150) * (19 / 75), 16, 35), 3, Math.max(35, W / 3));
        take('glueAngle', 15, 0, endAngle(glue, D));
        take('lidFlap', Math.max(5, W / 2 - 0.5), 5, Math.max(10, W));
        take('handleRadius', Math.max(5, Math.round((56 * L) / 150)), 5, Math.max(10, L / 2 - 2));
        take('notchDepth', clamp(Math.round((22 * W) / 93), 15, 28), 2, Math.max(28, W / 2));
        take('slotWidth', 3, 0.5, Math.max(1, W * 0.1));
        // Bleed measured: 3 mm paper (t=0.5 DXF); 5 mm corrugated (N/F DXFs
        // 2026-12-24, bleeds start 5 mm past the cut, glue unprinted).
        take('bleed', params.measuredEditorStock?.startsWith('corrugated-') || params.construction === 'corrugated' || dims(params).t > 0.8 ? 5 : 3, 0, 15);
    },
};

const sleeveDrawerPerfume: FlapSpec = {
    groups: () => [
        { key: 'glue', label: 'Sleeve glue tab', size: 'glue', more: [] },
        { key: 'tuck', label: 'Sleeve end flap', size: 'tuck', more: [] },
        { key: 'dust', label: 'Drawer turn-in', size: 'dust', more: [] },
        BLEED,
    ],
    solve(params, take) {
        const { D } = dims(params);
        take('glue', 20, 5, 40);
        take('tuck', 20, 5, 40);
        take('dust', Math.max(5, D - 2), 5, 50);
        take('bleed', 3, 0, 15);
    },
};

const handCream36601008: FlapSpec = {
    // Pacdora 36601008 DXF: wrap turn-in 15 mm past the rim crease, corner
    // ears 15 mm wide, bleed 3 mm on both wraps (boards have no bleed).
    // Min/max are local editor bounds; Pacdora bounds were not captured.
    groups: () => [
        { key: 'handCreamTurnIn', label: 'Wrap turn-in', size: 'handCreamTurnIn', more: [{ key: 'handCreamEar', label: 'Corner ear width' }] },
        BLEED,
    ],
    solve(params, take) {
        const { W, D } = dims(params);
        const saved = params.rigid?.turnIn;
        const base = saved == null ? 15 : (params.unit === 'in' ? saved * 25.4 : saved);
        take('handCreamTurnIn', clamp(base, 6, Math.max(6, Math.min(50, D - 2))), 6, Math.max(6, Math.min(50, D - 2)));
        take('handCreamEar', 15, 4, Math.max(4, Math.min(40, W / 3, D - 2)));
        take('bleed', 3, 0, 15);
    },
};
/** The box's own spec; undefined for the tuck end cartons (flaps.ts) and boxes without flap sizes. */
export function flapSpec(params: Pick<BoxParams, 'style' | 'options' | 'rigidCoreProfile'>): FlapSpec | undefined {
    if (params.rigidCoreProfile === 36201105) return sleeveDrawerPerfume;
    if (params.style === 'rigid-lid-base' && params.rigidCoreProfile === 36601008) return handCream36601008;
    switch (params.style) {
        case 'tuck-auto-lock-bottom':
            return {
                groups: () => [
                    { key: 'glue', size: 'glue', label: 'Glue flap', more: [{ key: 'buckleGlueEnd', label: 'Glue flap end offset' }] },
                    { key: 'autoGiftRun', size: 'autoGiftRun', label: 'Auto-lock bottom', more: [
                        { key: 'autoGiftTaper', label: 'Main flap taper offset' }, { key: 'autoGiftStep', label: 'Lock step' },
                        { key: 'autoGiftTipRadius', label: 'Lock tip radius' }, { key: 'autoGiftInset', label: 'Lock tab inset' },
                        { key: 'autoGiftDiagonal', label: 'Diagonal fold setback' }, { key: 'autoGiftSide', label: 'Side flap setback' },
                        { key: 'buckleRootRadius', label: 'Fold corner radius' }, { key: 'buckleRelief', label: 'Fold relief' },
                        { key: 'autoGiftClearance', label: 'Diagonal cut clearance' },
                    ] },
                    { key: 'buckleHandleDepth', size: 'buckleHandleDepth', label: 'Carrying handle', more: [
                        { key: 'buckleHandleOffset', label: 'Opening top offset' }, { key: 'buckleHandleWidth', label: 'Opening width' },
                        { key: 'buckleHandle', label: 'Handle panel height' }, { key: 'autoGiftHandleInset', label: 'Opening left offset' },
                        { key: 'buckleSlotRadius', label: 'Opening corner radius' },
                    ] },
                    BLEED,
                ],
                solve(params, take) {
                    const { L, W, D } = dims(params);
                    take('glue', 25, 3, Math.max(25,W/2));
                    take('buckleGlueEnd', 15, 0, D/3);
                    take('autoGiftRun', 36, 4, Math.max(36,W*.6));
                    take('autoGiftTaper', 5, 0, Math.min(18,L*.08));
                    take('autoGiftStep', 4, 0, W*.15);
                    take('autoGiftTipRadius', 4, 0, W*.1);
                    take('autoGiftInset', 3, 0, W*.1);
                    take('autoGiftDiagonal', 10, 2, W*.25);
                    take('autoGiftSide', 20, 2, W*.4);
                    take('buckleRootRadius', .5, .1, 2);
                    take('buckleRelief', .3, 0, 2);
                    take('autoGiftClearance', .25, 0, 2);
                    const handle = take('buckleHandle', Math.max(28,Math.min(80,D/2)), 24, Math.max(80,W));
                    const depth = take('buckleHandleDepth', 20, 3, handle-4);
                    take('buckleHandleOffset', Math.min(30,handle-depth), 2, handle-depth);
                    const width = take('buckleHandleWidth', Math.min(90,L-4), 4, L-4);
                    take('autoGiftHandleInset', Math.max(2,(L-width)/2), 2, L-width-2);
                    take('buckleSlotRadius', Math.min(5,depth/2,width/2), 0, Math.min(depth,width)/2);
                    take('bleed', 3, 0, 15);
                },
            };
        case 'tuck-bottom-buckles':
            return {
                groups: () => [
                    { key: 'glue', size: 'glue', label: 'Glue flap', more: [{ key: 'buckleGlueEnd', label: 'Glue flap end offset' }] },
                    { key: 'buckleLock', size: 'buckleLock', label: 'Snap-lock bottom', more: [{ key: 'buckleStep', label: 'Lock step offset' }, { key: 'buckleSideDepth', label: 'Side lock depth' }, { key: 'buckleTaper', label: 'Lock side taper' }, { key: 'buckleRadius', label: 'Lock corner radius' }, { key: 'buckleRootRadius', label: 'Fold corner radius' }, { key: 'buckleRelief', label: 'Fold relief' }] },
                    { key: 'buckleHandle', size: 'buckleHandle', label: 'Carrying handle', more: [{ key: 'buckleHandleWidth', label: 'Handle opening width' }, { key: 'buckleHandleDepth', label: 'Handle opening height' }, { key: 'buckleHandleOffset', label: 'Handle opening top offset' }, { key: 'buckleTopRadius', label: 'Handle panel corner radius' }, { key: 'buckleSlotRadius', label: 'Handle opening corner radius' }] },
                    BLEED,
                ],
                solve(params, take) {
                    const { L, W, D } = dims(params);
                    take('glue', Math.max(8,Math.min(W*.4,25+(L-200.6)*.2012)), 3, Math.max(8,W*.5));
                    take('buckleLock', Math.min(24,W*.2), 3, Math.max(3,W*.4));
                    const handle = take('buckleHandle', Math.max(12,Math.min(D/2,100+(L-200.6)*.2012)), 12, Math.max(15,W*1.5));
                    take('buckleGlueEnd', 15, 0, Math.max(0,40));
                    take('buckleStep', 0, 0, Math.max(0,15));
                    take('buckleSideDepth', 23.8, 4, Math.max(4,50));
                    take('buckleTaper', 15, 0, Math.max(0,35));
                    take('buckleRadius', 6, 0, Math.max(0,12));
                    take('buckleRootRadius', 0.5, 0, Math.max(0,2));
                    take('buckleRelief', 0.3, 0, Math.max(0,2));
                    const openingWidth = take('buckleHandleWidth', Math.min(133,L*.75), 10, Math.max(10,L*.85));
                    const opening = take('buckleHandleDepth', Math.min(25,handle*.5), 5, Math.max(5,handle-4));
                    take('buckleHandleOffset', Math.min(23,handle-opening-2), 2, Math.max(2,handle-opening-2));
                    take('buckleTopRadius', 3, 0, Math.max(0,10));
                    take('buckleSlotRadius', 6, 0, Math.max(0,Math.min(opening, openingWidth)/2));
                    take('bleed', 3, 0, 15);
                },
            };
        case 'tree-holiday':
            return {
                groups: () => [
                    { key: 'treeL1', size: 'treeL1', label: 'Tree-shaped box height (L1)', code: 'L1', more: [{ key: 'treeL2', label: 'Tree trunk width (L2)', code: 'L2' }, { key: 'treeW1', label: 'Tree trunk height (W1)', code: 'W1' }, { key: 'lidDepth', label: 'Lid height' }] },
                    { key: 'glue', size: 'glue', label: 'Shared body and lid glue flap', more: [{ key: 'glueAngle', label: 'Side panel glue flap angle' }, { key: 'treeLidGlueAngle', label: 'Lid glue flap angle' }] },
                    { key: 'treeSlopeFlap1', size: 'treeSlopeFlap1', label: 'First sloping-edge glue flap', more: [{ key: 'treeSlopeFlap2', label: 'Second sloping-edge glue flap' }] },
                    BLEED,
                ],
                solve(params, take) {
                    const { L, W, D } = dims(params);
                    take('treeL1', D, 5, 300);
                    // Pacdora Details L2/W1 (live-verified 2026-12-23): trunk
                    // end width 72 and trunk height 30 at 180x200, i.e. the
                    // DXF trunk trapezoid's end and depth. Defaults scale
                    // with the tree; min/max are local editor bounds.
                    take('treeL2', 0.4 * L, 5, Math.max(5, L - 10));
                    take('treeW1', 0.15 * W, 2, Math.max(2, W));
                    take('lidDepth', 30, 5, 300);
                    take('glue', 15, 3, 60);
                    take('glueAngle', 15, 0, 45);
                    take('treeLidGlueAngle', 15, 0, 45);
                    take('treeSlopeFlap1', 15, 2, 60);
                    take('treeSlopeFlap2', 15, 2, 60);
                    take('bleed', 5, 0, 15); // Details 5 mm; DXF bleed straight edges sit 5 mm outside the cut (2026-12-24 recheck, all materials)
                },
            };
        case 'drawer-gift-36021001':
            return {
                groups: () => [
                    { key: 'drawerGiftEndFlap', size: 'drawerGiftEndFlap', label: 'End cover flap', more: [{ key: 'drawerGiftSideFlap', label: 'Side flap' }] },
                    { key: 'drawerGiftGlue', size: 'drawerGiftGlue', label: 'Glue flap', more: [] },
                    { key: 'drawerGiftCaseDepth', size: 'drawerGiftCaseDepth', label: 'Case depth', more: [] },
                    BLEED,
                ],
                solve(params, take) {
                    const { L, D } = dims(params);
                    // 36021001 DXF at 185 x 133 x 100, board 2: end cover
                    // flap 99.6 on the drawer (105.6 on the case, which is
                    // 2 x board + clearance larger), 15 mm side flaps,
                    // 20 mm glue flaps, case tube 155 deep, 3 mm bleed.
                    // Min/max are local editor bounds; Pacdora's own
                    // Details limits for this template are unverified.
                    take('drawerGiftEndFlap', D - 0.4, 10, Math.max(10, D * 1.5));
                    take('drawerGiftSideFlap', 15, 3, Math.max(3, D / 2));
                    take('drawerGiftGlue', 20, 5, Math.max(5, D / 2));
                    take('drawerGiftCaseDepth', Math.max(20, L - 30), 20, Math.max(20, L * 1.5));
                    take('bleed', 3, 0, 15);
                },
            };
        case 'house-gift':
            return {
                groups: () => [
                    { key: 'glue', size: 'glue', label: 'Glue flap', more: [{ key: 'houseGlueEnd', label: 'Glue flap end offset' }] },
                    { key: 'houseReinforcement', size: 'houseReinforcement', label: 'Reinforced auto lock bottom', more: [{ key: 'houseLockStep', label: 'Lock step depth' }, { key: 'houseLockTaper', label: 'Outer flap taper' }, { key: 'houseLockInset', label: 'Side flap inset' }, { key: 'houseSideTaper', label: 'Side flap taper' }, { key: 'houseLockClearance', label: 'Lock cut clearance' }, { key: 'houseLockRadius', label: 'Bottom corner radius' }, { key: 'houseLockRelief', label: 'Fold relief' }] },
                    { key: 'houseGableTab', size: 'houseGableTab', label: 'Gable tabs and slots', more: [{ key: 'houseTabTip', label: 'Tab tip width' }, { key: 'houseSlotLength', label: 'Receiving slot length' }, { key: 'houseSlotDepth', label: 'Receiving slot depth' }, { key: 'houseTabAngle', label: 'Tab crease angle' }, { key: 'houseTabDepth', label: 'Tab depth' }] },
                    { key: 'houseRibbonSlot', size: 'houseRibbonSlot', label: 'Ribbon slot height', more: [
                        { key: 'houseRibbonLength', label: 'Slot length' },
                        { key: 'houseRibbonOffset', label: 'Offset from top edge' },
                        { key: 'houseRibbonRadius', label: 'Corner radius' },
                    ] },
                    only('roofGlue', 'Gable glue flap'),
                    only('roof', 'Gable fold height'),
                    BLEED,
                ],
                solve(params, take) {
                    const { L, W, D } = dims(params);
                    const profile = house113000Profile(params);
                    take('glue', profile?.scores[0][0] ?? 16, 3, Math.max(3, Math.min(W, D) / 3));
                    take('houseReinforcement', 10, 2, Math.max(2, W / 5));
                    take('houseGableTab', profile?.tabBase ?? 21, 4, Math.max(4, L / 2));
                    take('houseGlueEnd', profile?.glueEnd ?? 15, 0, Math.max(0, D/3));
                    take('houseLockStep', 25, 3, Math.max(3, W*.35));
                    take('houseLockTaper', 5, 0, Math.max(0, 15));
                    take('houseLockInset', 3, 1, Math.max(1, W/10));
                    take('houseSideTaper', 20, 5, Math.max(5, 35));
                    take('houseLockClearance', profile?.clearance ?? .25, 0, Math.max(0, 2));
                    take('houseLockRadius', profile?.rootRadius ?? .5, 0, Math.max(0, 2));
                    take('houseLockRelief', profile?.rootSink ?? .3, 0, Math.max(0, 2));
                    take('houseTabTip', profile?.tabTip ?? 20, 2, Math.max(2, L*.45));
                    take('houseSlotLength', profile?.slotWidth ?? 22, 4, Math.max(4, L*.55));
                    take('houseSlotDepth', profile?.slotDepth ?? 1, 0.2, Math.max(profile?.slotDepth ?? 0, 4));
                    take('houseTabAngle', profile?.tabAngle ?? 13.97, 5, Math.max(5, 25));
                    take('houseTabDepth', profile?.tabDepth ?? .75, 0.2, Math.max(profile?.tabDepth ?? 0, 4));
                    const height = take('houseRibbonSlot', 5, 1, Math.max(1, Math.min(12, L / 8)));
                    const length = take('houseRibbonLength', profile ? 17.5 : 15, 2, Math.max(15, L / 2));
                    take('roofGlue', profile?.scores[0][0] ?? 16, 3, Math.max(3, W / 3));
                    const roof = take('roof', profile?.scores[0][1] ?? 75, 15, Math.max(75, W * 1.2));
                    take('houseRibbonOffset', Math.min(10, roof-height-1), 1, roof-height-1);
                    take('houseRibbonRadius', Math.min(2.5, height/2, length/2), 0, Math.min(height, length)/2);
                    take('bleed', profile?.bleedMm ?? 3, 0, 15);
                },
            };
        case 'rsc':
        case 'full-overlap':
        case 'half-slotted':
            return slotted;
        case 'five-panel-folder':
            return fivePanel;
        case 'fefco-0409':
            return fefco0409;
        case 'four-corner-tray':
            return fourCorner;
        case 'seal-end':
            return sealEnd;
        case 'popcorn':
            return popcorn;
        case 'cord-gable':
            return cordGable;
        case 'cake-gable':
            return cakeGable;
        case 'cake-bag':
            return cakeBag;
        case 'tuck-top-display':
            return tuckTopDisplay;
        case 'cube':
            return cube;
        case 'rigid-double-door-open':
            return doubleDoorOpen;
        case 'double-snap-lock':
            return doubleSnapLock;
        case 'inserts-dividers':
            return insertsDividers;
        case 'divider-folds':
            return dividerFolds;
        case 'flip-top-gift':
        case 'square-mailer':
        case 'flip-top-insert':
            return flipTopGift;
        case 'flip-cover-151070':
            return flipCover;
        case 'flip-top-handle':
            return flipTopHandle;
        case 'buttonhole-ampoule':
            return ampoule;
        case 'hex-lid-base':
            return hexLidBase;
        case 'roll-lid-base':
            return rollLidBase;
        case 'flower-lid-base':
            return flowerLidBase;
        case 'four-sided-corner-flip-top':
            return fourSidedCornerFlipTop;
        case 'lotion-lid-36601009':
            return lotionLid36601009;
        case 'square-lid-base':
            return squareLidBase;
        case 'long-sleeve-drawer':
            return longSleeveDrawer;
        case 'polygonal-lid-181220':
            return polygonalLid181220;
        case 'double-ears-lid-base':
            return doubleEarsLidBase;
        case 'rigid-open-gift':
            return openGift36011001;
        case 'lock-lid-base':
            return lockLidBase;
        case 'flip-top-easy':
            return flipTopEasy;
        case 'gift-sleeve':
            return giftSleeve;
        case 'tuck-lid-110090':
            return tuckLid110090;
        case 'fefco-0421':
            return fefco0421_150040;
        case 'christmas-heart-112060':
            return christmasHeart112060;
        case 'barbie-favor-112100':
            return barbieFavor112100;
        case 'insert-support':
            return insertSupport;
        case 'hinged-lid-tray':
            return params.options?.window ? bakery : undefined;
    }
    return undefined;
}
