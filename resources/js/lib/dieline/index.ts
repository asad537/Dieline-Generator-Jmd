import type { BoxOptions, BoxParams, BoxStyle, DielineResult } from '../../types/design';
import { centroid, toMm } from './geometry';
import { buildDielineResult } from './result';
import { generateBag } from './styles/bag';
import { generateCakeGable } from './styles/cake-gable';
import { generateCordGable } from './styles/cord-gable';
import { cakeBagPleat, generateCakeBag } from './styles/cake-bag';
import { generateTuckTopDisplay } from './styles/tuck-top-display';
import { generateCube } from './styles/cube';
import { generateFivePanelFolder } from './styles/corrugated';
import { generateFefco0409 } from './styles/fefco-0409';
import { generateFefco0421_150040 } from './styles/fefco-0421-150040';
import { generateEnvelope, generateFolder } from './styles/flat';
import { generateSealEnd } from './styles/folding-extra';
import { generateEditorFourCorner } from './styles/fourCorner120100';
import { generateCarryHandle, generateFlipTop, generateGable } from './styles/handle';
import { generateHexLidBase } from './styles/hex-lid-base';
import { generateGiftSleeve } from './styles/gift-sleeve';
import { generateTuckRoundLock } from './styles/tuck-round-lock';
import { generateTuckSnapLock } from './styles/tuck-snap-lock-156004';
import { generateBackOpen106010 } from './styles/backOpen106010';
import { generateRollLidBase } from './styles/roll-lid-base';
import { generateLockLidBase } from './styles/lock-lid-base';
import { generateFlipTopRenovate } from './styles/flip-top-renovate';
import { generateFlipTopRectangle150083 } from './styles/flip-top-rectangle-150083';
import { generateFlowerLidBase } from './styles/flower-lid-base';
import { generateChristmasHeart112060 } from './styles/christmas-heart-112060';
import { generateBarbieFavor112100 } from './styles/barbie-favor-112100';
import { generateLongSleeveDrawer360210 } from './styles/long-sleeve-drawer-360210';
import { generatePolygonalLid181220 } from './styles/polygonal-lid-181220';
import { generateFourSidedCornerFlipTop } from './styles/four-sided-corner-flip-top';
import { generateLotionLid36601009 } from './styles/lotionLid36601009';
import { generateSquareLidBase } from './styles/square-lid-base';
import { generateDoubleEarsLidBase } from './styles/double-ears-lid-base';
import { generateFlipTopEasy } from './styles/flip-top-easy';
import { generateOctagonFlipTop, matchesOctagon158080 } from './styles/octagon-flip-top';
import { generateHangingDisplay } from './styles/hanging-display';
import { generateHookWindow } from './styles/hook-window';
import { generateFishHang } from './styles/fish-hang';
import { generateInsertDivider } from './styles/insert-divider';
import { generateDividerFolds } from './styles/divider-folds';
import { generateInsertCovered } from './styles/insert-covered';
import { generateInsertTuck } from './styles/insert-tuck';
import { measuredCartonStock } from '../three/boxStock';
import { isTuck310190 } from './styles/tuck310190Profile';
import { generateInsertSupport } from './styles/insert-support';
import { generateDoubleSnapLock } from './styles/double-snap-lock';
import { generateInsertsDividers } from './styles/inserts-dividers';
import { generateFlipTopInsert } from './styles/flip-top-insert';
import { generateRigidMagnetic } from './styles/magnetic';
import { generateFlipTopGift, generateSquareMailer, generateMailer } from './styles/mailer';
import { generateFlipCover } from './styles/flip-cover';
import { generateFlipTopHandle } from './styles/flip-top-handle';
import { generateAmpoule } from './styles/ampoule';
import { generateBarbieGift } from './styles/barbie-gift';
import { generateTrayHandles } from './styles/tray-handles';
import { generateHouseGift } from './styles/house-gift';
import { generateGiftTuck } from './styles/gift-tuck';
import { generateTuckLid110090 } from './styles/tuck-lid-110090';
import { generatePillow } from './styles/pillow';
import { generateHexagonTuckVariation, generatePolygon } from './styles/polygon';
import { generatePopcorn } from './styles/popcorn';
import { generateRigidLidBase } from './styles/rigid-lid-base';
import { generateRigidDoubleDoor } from './styles/rigid-double-door';
import { generateRigidMagneticGift } from './styles/rigid-magnetic-gift';
import { generateRigidFlipMagnetic } from './styles/rigid-flip-magnetic';
import { generateRigidBook } from './styles/rigid-book';
import { generateLockFlipTop } from './styles/lock-flip-top';
import { generateDoubleDoor } from './styles/doubleDoor';
import { generateRigidDrawer } from './styles/rigid-extra';
import { generateRigidShoulder } from './styles/rigid-shoulder';
import { generateSlotted } from './styles/shipping';
import { generateTube } from './styles/tube';
import { generateEditorSleeve240012 } from './styles/sleeve240012';
import { generateBurger, generateSleeve, generateTray } from './styles/trays';
import { generateSelfLockTray } from './styles/self-lock-tray';
import { generateDisplay, generateHingedLidTray, generateInsert } from './styles/trays-extra';
import { generateAutoBottom, generateMacaron, generateReverseTuck, generateStraightTuck } from './styles/tuck';
import { generateDrawer } from './styles/drawer';
import { generateLidBase } from './styles/two-piece';
import { generateFefco0300 } from './styles/fefco0300';
import { generateFefco0331 } from './styles/fefco0331';
import { generatePerfumeLid } from './styles/perfume-lid';
import { generateTreeHoliday } from './styles/tree-holiday';
import { generateDrawerGift36021001 } from './styles/drawer-gift-36021001';
import { generateOpenGift36011001 } from './styles/open-gift-36011001';

export * from './boxKind';
export * from './flaps';
export * from './geometry';
export * from './size';
export { BLEED_MM, buildDielineResult, SAFE_MM, sheetBoxes } from './result';
export { magneticSizes, type MagneticSizes } from './styles/magnetic';
export { flipMagneticSizes, type FlipMagneticSizes } from './styles/rigid-flip-magnetic';
export { rigidSizes, WRAP_MM, type RigidSizes } from './styles/rigid';
export * from './uploadedSvg';

type Generator = (params: BoxParams) => DielineResult;

/** Styles the engine can generate today. The rest land in Sprint 1–3 (see the implementation plan). */
const GENERATORS: Partial<Record<BoxStyle, Generator>> = {
    mailer: generateMailer,
    'reverse-tuck': generateReverseTuck,
    'straight-tuck': generateStraightTuck,
    macaron: generateMacaron,
    burger: generateBurger,
    tray: generateTray,
    sleeve: params => generateEditorSleeve240012(params) ?? generateSleeve(params),
    'full-overlap': generateSlotted,
    'half-slotted': generateSlotted,
    'five-panel-folder': generateFivePanelFolder,
    'fefco-0409': generateFefco0409,
    'fefco-0421': generateFefco0421_150040,
    'seal-end': generateSealEnd,
    'auto-bottom': generateAutoBottom,
    'four-corner-tray': generateEditorFourCorner,
    'rigid-lid-base': generateRigidLidBase,
    'rigid-magnetic': generateRigidMagnetic,
    'rigid-drawer': generateRigidDrawer,
    'rigid-shoulder': generateRigidShoulder,
    'rigid-book': (params) => params.options?.doubleDoor ? generateDoubleDoor(params) : generateRigidBook(params),
    'rigid-double-door-open': generateRigidDoubleDoor,
    'rigid-double-door': generateRigidDoubleDoor,
    'rigid-magnetic-gift': generateRigidMagneticGift,
    'rigid-flip-magnetic': generateRigidFlipMagnetic,
    'rigid-tube': generateTube,
    rsc: generateSlotted,
    'lid-base': (params) => params.options?.perfumeLid ? generatePerfumeLid(params) : generateLidBase(params),
    'fefco-0300': generateFefco0300,
    'fefco-0331': generateFefco0331,
    'self-lock-tray': generateSelfLockTray,
    'hinged-lid-tray': generateHingedLidTray,
    drawer: generateDrawer,
    gable: generateGable,
    'fefco-0217': generateGable,
    'carry-handle': generateCarryHandle,
    'flip-top': (params) => params.options?.lockFlipTop ? generateLockFlipTop(params) : generateFlipTop(params),
    display: generateDisplay,
    pillow: generatePillow,
    'shopping-bag': generateBag,
    polygon: generatePolygon,
    'hexagon-tuck-variation': (params) => generateHexagonTuckVariation({ ...params, depth: params.width }),
    popcorn: generatePopcorn,
    'cord-gable': generateCordGable,
    'cake-gable': generateCakeGable,
    'cake-bag': generateCakeBag,
    'tuck-top-display': generateTuckTopDisplay,
    cube: generateCube,
    'flip-top-gift': generateFlipTopGift,
    'square-mailer': generateSquareMailer,
    'double-snap-lock': generateDoubleSnapLock,
    'inserts-dividers': generateInsertsDividers,
    'flip-top-insert': generateFlipTopInsert,
    'flip-cover-151070': generateFlipCover,
    'flip-top-handle': generateFlipTopHandle,
    'buttonhole-ampoule': generateAmpoule,
    'barbie-gift': generateBarbieGift,
    'tray-handles': generateTrayHandles,
    'house-gift': generateHouseGift,
    'tuck-tongue-inserts': generateGiftTuck,
    'tuck-roof-type': generateGiftTuck,
    'tuck-lid': generateGiftTuck,
    'tuck-lid-110090': generateTuckLid110090,
    'christmas-heart-112060': generateChristmasHeart112060,
    'tuck-bottom-buckles': generateGiftTuck,
    'tuck-auto-lock-bottom': generateGiftTuck,
    'hex-lid-base': generateHexLidBase,
    'roll-lid-base': generateRollLidBase,
    'lock-lid-base': generateLockLidBase,
    'flower-lid-base': generateFlowerLidBase,
    'flip-top-rectangle-150083': generateFlipTopRectangle150083,
    'fefco-0421-150040': generateFefco0421_150040,
    'barbie-favor-112100': generateBarbieFavor112100,
    'long-sleeve-drawer-360210': generateLongSleeveDrawer360210,
    'polygonal-lid-181220': generatePolygonalLid181220,
    'four-sided-corner-flip-top': generateFourSidedCornerFlipTop,
    'lotion-lid-36601009': generateLotionLid36601009,
    'square-lid-base': generateSquareLidBase,
    'double-ears-lid-base': generateDoubleEarsLidBase,
    'flip-top-easy': generateFlipTopEasy,
    'flip-top-renovate': generateFlipTopRenovate,
    'octagon-flip-top': generateOctagonFlipTop,
    'hanging-display': generateHangingDisplay,
    'hook-window': generateHookWindow,
    'fish-hang': generateFishHang,
    'insert-divider': generateInsertDivider,
    'divider-folds': generateDividerFolds,
    'insert-covered': generateInsertCovered,
    'insert-tuck': generateInsertTuck,
    'insert-support': generateInsertSupport,
    'gift-sleeve': generateGiftSleeve,
    'tuck-round-lock': generateTuckRoundLock,
    'tuck-snap-lock': generateTuckSnapLock,
    'back-open-auto-lock': generateBackOpen106010,
    envelope: generateEnvelope,
    folder: generateFolder,
    insert: generateInsert,
    'tree-holiday': generateTreeHoliday,
    'long-sleeve-drawer': generateLongSleeveDrawer360210,
    'drawer-gift-36021001': generateDrawerGift36021001,
    'rigid-open-gift': generateOpenGift36011001,
};

// Default product params are reused by the style-card previews and the active editor. Reuse
// that generated dieline on selection; the signature also invalidates entries if params mutate.
const generatedResultCache = new WeakMap<BoxParams, { signature: string; result: DielineResult }>();

export const SUPPORTED_STYLES = Object.keys(GENERATORS) as BoxStyle[];

/**
 * Which options (BoxOptions) each style understands. The editor shows these controls and the
 * admin product form offers them; anything else in `options` is ignored by the generator.
 */
export const STYLE_OPTIONS: Partial<Record<BoxStyle, (keyof BoxOptions)[]>> = {
    'reverse-tuck': ['bottom', 'hangTab', 'window', 'doubleTray'],
    'straight-tuck': ['bottom', 'hangTab', 'window'],
    gable: ['bottom', 'window'],
    'carry-handle': ['window'],
    'flip-top': ['bottom', 'window'],
    rsc: ['flaps'],
    'lid-base': ['window'],
    'hinged-lid-tray': ['window'],
    drawer: ['window'],
    'shopping-bag': ['window'],
    polygon: ['sides', 'window'],
    envelope: ['window'],
    'tuck-round-lock': ['window'],
    'tuck-snap-lock': ['window'],
    'back-open-auto-lock': ['window'],
    'flip-top-renovate': ['window'],
    'flip-top-rectangle-150083': ['window'],
    'tuck-lid-110090': ['window'],
    'christmas-heart-112060': ['window'],
    insert: ['holes'],
};

export function styleOptions(style: BoxStyle): (keyof BoxOptions)[] {
    return STYLE_OPTIONS[style] ?? [];
}

/** What each style does when an option is left out (the generators' own defaults). */
export function optionDefaults(style: BoxStyle): Required<Pick<BoxOptions, 'bottom' | 'sides' | 'flaps' | 'holes'>> {
    return {
        bottom: style === 'gable' || style === 'carry-handle' || style === 'flip-top' ? 'snap-lock' : 'tuck',
        sides: 6,
        flaps: 'rsc',
        holes: { rows: 2, cols: 3, shape: 'round' },
    };
}

export function isStyleSupported(style: BoxStyle): boolean {
    return style in GENERATORS;
}

export class UnsupportedStyleError extends Error {
    constructor(public readonly style: BoxStyle) {
        super(`Dieline style "${style}" is not supported yet.`);
        this.name = 'UnsupportedStyleError';
    }
}

export class InvalidParamsError extends Error {
    constructor(public readonly errors: string[]) {
        super(`Invalid box parameters: ${errors.join('; ')}`);
        this.name = 'InvalidParamsError';
    }
}

/** Limits in mm. Admin-editable limits per product can replace these later. */
export const LIMITS = {
    dimension: { min: 20, max: 1200 },
    thickness: { min: 0.1, max: 10 },
} as const;

/** Sizes in inches are kept to 4 decimals, so a limit in mm comes back up to this much (mm) off. */
const ROUNDING = 0.002;
const outside = (mm: number, { min, max }: { min: number; max: number }) => mm < min - ROUNDING || mm > max + ROUNDING;

/** Returns a list of human-readable problems; an empty list means the params are usable. */
export function validateParams(params: BoxParams): string[] {
    const errors: string[] = [];
    const dims: [keyof Pick<BoxParams, 'length' | 'width' | 'depth'>, string][] = [
        ['length', 'Length'],
        ['width', 'Width'],
        ['depth', 'Depth'],
    ];
    for (const [key, label] of dims) {
        const value = params[key];
        if (!Number.isFinite(value)) {
            errors.push(`${label} must be a number.`);
            continue;
        }
        const mm = toMm(value, params.unit);
        // 110080 is a flat carton whose factory width is only 10 mm.
        const min = params.style === 'tuck-round-lock' && key === 'width' ? 5 : LIMITS.dimension.min;
        if (outside(mm, { min, max: LIMITS.dimension.max })) {
            errors.push(`${label} must be between ${min} and ${LIMITS.dimension.max} mm.`);
        }
    }
    if (params.construction === 'rigid' && params.rigid) {
        const r = params.rigid;
        const depth = toMm(params.depth, params.unit);
        // The magnetic gift box's turn-ins are on its cover, not on the tray's walls: the generator fits them to it.
        const turnInLimit = params.style === 'rigid-magnetic-gift' || params.style === 'rigid-flip-magnetic' ? Infinity : depth;
        if (r.turnIn !== undefined && (toMm(r.turnIn, params.unit) < 5 || toMm(r.turnIn, params.unit) >= turnInLimit)) {
            errors.push('Turn-in must be at least 5 mm and less than the depth.');
        }
        if (r.lidDepth !== undefined && toMm(r.lidDepth, params.unit) < 5) {
            errors.push('Lid depth must be at least 5 mm.');
        }
        if (r.boardThickness !== undefined && (r.boardThickness <= 0 || toMm(r.boardThickness, params.unit) > 6)) {
            errors.push('Chipboard must be thicker than 0 and at most 6 mm.');
        }
    }
    // A pillow box's faces bow into arcs; deeper than half its width they would have to fold back
    // past flat at the side creases, which board cannot do.
    if (params.style === 'pillow' && errors.length === 0 && params.depth > params.width / 2) {
        errors.push('For a pillow box the depth can be at most half the width.');
    }
    if (params.style === 'cake-bag' && errors.length === 0) {
        const [L, W, D, t] = [params.length, params.width, params.depth, params.thickness].map((v) => toMm(v, params.unit));
        if (2 * cakeBagPleat(W, D, t) > L) errors.push('The bag is too short for its width and height: the folds of its two sides would meet inside.');
    }
    const holes = params.options?.holes;
    if (params.style === 'insert' && holes) {
        for (const [key, label] of [
            ['rows', 'Rows'],
            ['cols', 'Columns'],
        ] as const) {
            if (!Number.isInteger(holes[key]) || holes[key] < 1 || holes[key] > 12) errors.push(`${label} must be a whole number from 1 to 12.`);
        }
    }
    const t = toMm(params.thickness, params.unit);
    // The measured 310190 multiwall sheets exceed the usual 10 mm limit.
    // The 13 mm BAA profile also reaches a quarter of the 52 mm depth.
    // Require the exact stock, caliper, unedited flaps and Manufacture dimensions.
    const thickInsert = t > LIMITS.thickness.max && (isTuck310190(params) || ((params.style === 'tuck-lid-110090' || params.style === 'christmas-heart-112060') && t <= 15));
    // 110080 lists multiwall flutes up to AAA (15 mm) and its factory width is
    // only 10 mm; listed grades beyond white 300/350/400g are unverified.
    // 157080 corrugated is enabled only to B-flute (3 mm); past that greyed.
    const roundLockThick = params.style === 'tuck-round-lock' && t <= 15;
    const renovateThick = params.style === 'flip-top-renovate' && t <= 3;
    if (measuredCartonStock(params) && params.measuredEditorStock === 'corrugated-bcb' && t !== 10) {
        errors.push('This carton requires 10 mm BCB-flute board.');
    } else if (!Number.isFinite(t) || (!thickInsert && !roundLockThick && !renovateThick && outside(t, LIMITS.thickness))) {
        errors.push(`Thickness must be between ${LIMITS.thickness.min} and ${LIMITS.thickness.max} mm.`);
    } else if (!thickInsert && !roundLockThick && !renovateThick && errors.length === 0 && t * 4 >= Math.min(toMm(params.width, params.unit), toMm(params.depth, params.unit))) {
        errors.push('Board is too thick for this box size.');
    }
    if (params.style === 'octagon-flip-top' && !matchesOctagon158080(params)) {
        errors.push('Octagon Flip Top requires the 250 × 250 × 50 mm Manufacture preset and the recorded thickness for the selected stock.');
    }
    return errors;
}

/**
 * The single entry point used by the 2D editor, the 3D builder and the exporters.
 * Output coordinates are always millimetres with the cut outline starting at (0, 0);
 * the bleed outline extends into negative coordinates by BLEED_MM.
 */
export function generateDieline(params: BoxParams): DielineResult {
    const signature = JSON.stringify(params);
    const cached = generatedResultCache.get(params);
    if (cached?.signature === signature) return cached.result;

    const generator = GENERATORS[params.style];
    if (!generator) {
        throw new UnsupportedStyleError(params.style);
    }
    const errors = validateParams(params);
    if (errors.length) {
        throw new InvalidParamsError(errors);
    }
    const result = generator(params);
    generatedResultCache.set(params, { signature, result });
    return result;
}

/**
 * One part of a multi-part (rigid) result as its own dieline, starting at (0, 0).
 * The editor shows one part per tab and the 3D view textures each part separately.
 * Folding styles have no parts: the result is returned unchanged.
 */
export function extractPart(result: DielineResult, part: string | null): DielineResult {
    if (!part || !result.parts?.length) return result;
    const panels = result.panels.filter((p) => p.part === part);
    if (!panels.length) return result;
    // A chipboard sheet is cut, not printed: no bleed or safe zone.
    const board = part.endsWith('-board') ? { bleedPath: '', safePath: '' } : {};
    return {
        ...buildDielineResult(panels, { foldPlane: result.foldPlane, sizes: result.sizes, ...(result.dxfBleed && { bleed: result.bleed }) }),
        ...(result.dxfBleed && { dxfBleed: true, ...(result.bleed === 0 && { bleedPath: '' }) }),
        ...result.partPaths?.[part],
        ...board,
        chipboard: result.chipboard?.filter((c) => c.part === part),
    };
}

/**
 * Assigns a letter (A, B, C, … then A1, B1 past 26) to each panel in reading order
 * (top-to-bottom in rows, then left-to-right). Keyed by panel id so the 2D canvas,
 * the AI context and colour edits all agree on which panel is "B".
 * Helper panels (turn-in shades etc.) are skipped.
 */
export function panelLetters(panels: { id: string; polygon: { x: number; y: number }[]; faceOf?: string }[]): Map<string, string> {
    // A piece of another panel (faceOf) goes by that panel's letter.
    const real = panels.filter((p) => !p.id.includes('turnin-') && !p.id.startsWith('party-between-') && !p.faceOf && p.polygon.length >= 3);
    const withC = real.map((p) => ({ id: p.id, c: centroid(p.polygon) }));
    withC.sort((a, b) => (Math.abs(a.c.y - b.c.y) > 25 ? a.c.y - b.c.y : a.c.x - b.c.x));
    const map = new Map<string, string>();
    withC.forEach((p, i) => map.set(p.id, i < 26 ? String.fromCharCode(97 + i) : `${String.fromCharCode(97 + (i % 26))}${Math.floor(i / 26)}`));
    return map;
}
