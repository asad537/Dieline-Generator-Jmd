import type { BoxParams } from '../../types/design';

/**
 * The hexagon and octagon boxes (and the hexagon box with a separate lid) are regular and sized like Pacdora's: their side length
 * (`length`) and height (`depth`). They have no width; `width` is kept equal to `length` and ignored.
 */
export const isRegularPolygon = (params: Pick<BoxParams, 'style'>) => params.style === 'polygon' || params.style === 'hex-lid-base' || params.style === 'polygonal-lid-181220';

/** A paper tube is round: `length` is its inside diameter, `width` is kept equal to it and ignored. */
export const isRound = (params: Pick<BoxParams, 'style'>) => params.style === 'rigid-tube';

/** Whether the box's inside size has a width to set and show. */
export const hasWidth = (params: Pick<BoxParams, 'style'>) => params.style === 'hexagon-tuck-variation' || (!isRegularPolygon(params) && !isRound(params));

/**
 * Whether it has a height (`depth`) to set and show. A presentation folder is flat: sized by its
 * covers (length × width), its pocket a set height; an envelope is sized by its face. `depth` is kept but ignored.
 */
export const hasDepth = (params: Pick<BoxParams, 'style'>) => params.style !== 'folder' && params.style !== 'envelope' && params.style !== 'hexagon-tuck-variation';

/**
 * The slotted shipping boxes, the roofing cord, the flip top gift, the hexagon lid, the board game box, the box with a locking lid, the easy flip top box, the hanging display box, the cake bag, the tuck top display, the cube box, the square mailer, the macaron box and the gift sleeve box's tray are sized like Pacdora's, from crease to crease (its "manufacture
 * dimensions"): the inside is about a board's thickness smaller.
 */
export const isCreaseSized = (params: Pick<BoxParams, 'style'>) => ['rsc', 'full-overlap', 'half-slotted', 'cord-gable', 'cake-gable', 'double-snap-lock', 'flip-top-gift', 'flip-top-insert', 'hex-lid-base', 'roll-lid-base', 'lock-lid-base', 'flip-top-easy', 'octagon-flip-top', 'cake-bag', 'tuck-top-display', 'cube', 'square-mailer', 'macaron', 'gift-sleeve', 'fefco-0409', 'hanging-display', 'hook-window', 'fish-hang', 'insert-divider', 'insert-covered', 'insert-tuck', 'insert-support', 'tree-holiday', 'tuck-round-lock', 'flip-top-renovate', 'flower-lid-base', 'four-sided-corner-flip-top', 'divider-folds', 'square-lid-base', 'flip-top-rectangle-150083', 'fefco-0421', 'polygonal-lid-181220', 'double-ears-lid-base', 'tuck-snap-lock', 'flip-top-handle'].includes(params.style);

/**
 * Whether the sheet's overall size is drawn around it. These boxes are many loose boards and papers
 * set out together, so the size of the whole layout means nothing.
 */
export const hasOverallSize = (params: Pick<BoxParams, 'style'>) => !['rigid-magnetic', 'rigid-drawer', 'rigid-shoulder', 'rigid-lid-base', 'rigid-double-door', 'rigid-double-door-open', 'rigid-magnetic-gift', 'rigid-flip-magnetic', 'lotion-lid-36601009', 'long-sleeve-drawer', 'rigid-open-gift'].includes(params.style);

/** At the 362080 setting, the manufacture size is the interior chipboard floor and wall blank. */
export function doubleDoorManufactureAllowance(params: Pick<BoxParams, 'thickness' | 'rigid'>, key: 'length' | 'width' | 'depth' | 'thickness'): number {
    const board = params.rigid?.boardThickness ?? params.thickness;
    return key === 'thickness' ? 0 : key === 'depth' ? board : 2 * board;
}
/** The box's size as text: "L × W × D unit", without the width or height a style does not have. */
export function sizeText(params: Pick<BoxParams, 'style' | 'length' | 'width' | 'depth' | 'unit'>, sep = ' × ') {
    const parts = [
        isRound(params) ? `Ø${params.length}` : params.length,
        ...(hasWidth(params) ? [params.width] : []),
        ...(hasDepth(params) ? [params.depth] : []),
    ];
    return `${parts.join(sep)} ${params.unit ?? 'mm'}`;
}

/** Saved Pacdora 100010 manufacturing-size comparison, not a new catalogue default. */
export const REVERSE_TUCK_100010_REFERENCE = {
    params: { length: 120, width: 60, depth: 160, thickness: 0.5, unit: 'mm' },
    material: 'white-350g',
} as const;

export function acceptsReverseTuck100010Reference(params: BoxParams): boolean {
    if (params.style !== 'reverse-tuck' || params.construction !== 'folding') return false;
    if (Object.entries(params.options ?? {}).some(([key, value]) => key === 'bottom' ? value !== undefined && value !== 'tuck' : !!value)) return false;
    return !params.flapSizes || (params.flapSizes.standard === true &&
        !Object.entries(params.flapSizes).some(([key, value]) => key !== 'standard' && value !== undefined));
}
