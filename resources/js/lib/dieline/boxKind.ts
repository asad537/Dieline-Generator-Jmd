import type { BoxParams, BoxStyle } from '../../types/design';

/**
 * What a box is made of, so the material picker only offers stock it can really be made from.
 * Same keys as Material::CONSTRUCTIONS (app/Models/Material.php), where admins tick them.
 *
 * - folding: folding cartons, paperboard;
 * - tray: trays, displays and inserts, paperboard or thin flute;
 * - paper: bags and envelopes, light paper;
 * - mailer: corrugated mailers, thin flute up to B;
 * - corrugated: shipping boxes, E and B flute;
 * - rigid: greyboard covered with a wrap paper (two materials).
 */
export type BoxKind = 'folding' | 'tray' | 'paper' | 'mailer' | 'corrugated' | 'rigid';

const TRAYS: BoxStyle[] = [
    'tray',
    'tray-handles',
    'self-lock-tray',
    'four-corner-tray',
    'hinged-lid-tray',
    'carry-handle',
    'flip-top',
    'display',
    'insert',
    'cord-gable', // white, kraft and art board, or thin flute, as on Pacdora
    'flip-top-gift', // the same
    'square-mailer', // the same
    'double-snap-lock', // chute-style roll side walls, paperboard or flute
    'inserts-dividers', // upright divider, in any of the four sheet-board families
    'flip-top-insert', // the same
    'hex-lid-base', // the same
    'roll-lid-base', // the same
    'lock-lid-base', // the same
    'flower-lid-base', // 163020: paperboard only, corrugated disabled on Pacdora
    'four-sided-corner-flip-top', // 151240: paperboard or thin flute, as the flip tops (greyed list unverified)
    'square-lid-base', // 188260: paperboard hinged-lid box, corrugated greyed (stock list unverified)
    'double-ears-lid-base', // 161013: double-wall lid and base trays with corner ears
    'flip-top-easy', // the same
    'flip-top-renovate', // 157080: white, kraft, art and corrugated grades listed
    'flip-top-rectangle-150083', // 150083: tray with hinged flip lid, paperboard or flute (grades unverified)
    'cake-bag', // the same
    'cake-gable', // the same
    'tuck-top-display', // the same
    'cube', // the same
    'macaron', // the same
    'gift-sleeve', // the same
    'tuck-round-lock', // 110080: white, kraft, art and corrugated grades all listed
    'tuck-snap-lock', // 156004: tuck top + snap-lock bottom, paperboard or thin flute
    'back-open-auto-lock', // 106010: same tuck-end family listing
    'insert-divider', // the same
    'divider-folds', // 311030: folding divider grid, paperboard or flute (B-flute default)
    'insert-covered', // the same
    'insert-tuck', // the same
    'insert-support', // the same
    'mailer', // a mailer made of paperboard (its construction says folding)
    'tree-holiday', // 181600: paperboard or flute, as listed on Pacdora
    'fefco-0421', // 150040: E-flute verified; other grades unverified
    'polygonal-lid-181220', // 181220: material list unknown/unverified, no greyed table yet
];
const PAPERS: BoxStyle[] = ['shopping-bag', 'envelope'];

export function boxKind({ style, construction }: Pick<BoxParams, 'style' | 'construction'>): BoxKind {
    if (construction === 'rigid' || style.startsWith('rigid-') || style === 'lotion-lid-36601009') return 'rigid'; // 36601009 rigid lid & base
    if (construction === 'corrugated') return style === 'mailer' ? 'mailer' : 'corrugated';
    if (PAPERS.includes(style)) return 'paper';
    return TRAYS.includes(style) ? 'tray' : 'folding';
}

type Board = Pick<BoxParams, 'style' | 'construction' | 'thickness' | 'rigid'>;

/** The thickness of the board the box is made of, in the box's unit. A rigid box's dieline goes by its own greyboard. */
export const boardThickness = (p: Board): number =>
    (boxKind(p) === 'rigid' && p.style !== 'rigid-tube' ? p.rigid?.boardThickness : undefined) ?? p.thickness;

/** The change that gives the box another board: a rigid box keeps both of its thicknesses the same. */
export function withBoard(
    p: Board & Partial<Pick<BoxParams, 'length' | 'width' | 'depth' | 'unit' | 'rigidCoreProfile'>>,
    thickness: number,
    sizeMode: 'manufacture' | 'inside' = 'manufacture',
): Partial<BoxParams> {
    const patch: Partial<BoxParams> = { thickness, ...(p.rigid ? { rigid: { ...p.rigid, boardThickness: thickness } } : {}) };
    // 36101102 stores the measured tray footprint and the clear wall height.
    if (sizeMode === 'manufacture' && p.rigidCoreProfile === 36101102 && p.style === 'rigid-magnetic-gift' && p.depth !== undefined) {
        patch.depth = Math.max(p.unit === 'in' ? 20 / 25.4 : 20, Number((p.depth + boardThickness(p) - thickness).toFixed(8)));
    }
    // 362080, 362081, 360101, 361011 and 360180 store inside dimensions. Their measured tray board has
    // two wall calipers across the floor and one under the inside depth.
    if (sizeMode === 'manufacture' && (p.style === 'rigid-double-door-open' || p.style === 'rigid-double-door'
        || (p.style === 'rigid-book' && p.rigidCoreProfile === 360101)
        || (p.style === 'rigid-magnetic' && p.rigidCoreProfile === 361011)
        || (p.style === 'rigid-shoulder' && p.rigidCoreProfile === 360180))
        && p.length !== undefined && p.width !== undefined && p.depth !== undefined) {
        const delta = boardThickness(p) - thickness;
        const min = p.unit === 'in' ? 20 / 25.4 : 20;
        const adjust = (value: number, walls: number) => Math.max(min, Number((value + walls * delta).toFixed(8)));
        patch.length = adjust(p.length, 2);
        patch.width = adjust(p.width, 2);
        patch.depth = adjust(p.depth, 1);
    }
    return patch;
}
