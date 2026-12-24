import { publicRscSize } from '../dieline/styles/rsc200010';
import { isInsert310016 } from '@/lib/dieline/styles/insert310016';
import type { BoxParams, BoxStyle } from '../../types/design';

// Keep this file free of `three` imports, like materials.ts which uses it.

/**
 * What Pacdora lets each box be made of, read from its own dieline pages (2026-12-17; the dieline's
 * number beside each box). Material slugs are written short: "e" is corrugated-e.
 */
type Stock = {
    /** The heaviest white paperboard, in grams. */
    white?: 250 | 350 | 400;
    /** Bags and envelopes: light kraft is in, the heaviest is out. Elsewhere it is the other way round. */
    lightKraft?: boolean;
    /** Every kraft weight, light and heavy. */
    allKraft?: boolean;
    /** The flutes that fold into this box; none at all also rules out a custom corrugated board. */
    flutes: string[];
};

const TO_F = ['n', 'f'];
const TO_E = [...TO_F, 'e'];
const TO_B = [...TO_E, 'b'];
const TO_BE = [...TO_B, 'c', 'be'];
const TO_A = [...TO_BE, 'a'];
/** Double-wall grades offered by selected templates. */
const DOUBLE_WALL = ['bb', 'bc', 'ab'];

const STOCK: Partial<Record<BoxStyle, Stock>> = {
    // Cartons
    'reverse-tuck': { flutes: TO_B }, // 100010; auto lock 105014, snap lock 102010, window 100242
    'hanging-display': { flutes: TO_B }, // 102660
    'hook-window': { white: 350, flutes: [] }, // 102622
    'fish-hang': { white: 350, flutes: TO_E }, // 189020
    'straight-tuck': { flutes: TO_B }, // 102600
    'seal-end': { flutes: TO_F }, // 116011
    'auto-bottom': { flutes: TO_B }, // 10501002
    polygon: { flutes: TO_B }, // hexagon 112700, octagon 113010
    popcorn: { flutes: TO_B }, // 112910
    burger: { flutes: ['n'] }, // 158140
    gable: { flutes: TO_A }, // 112290
    'fefco-0217': { flutes: TO_A }, // 112310
    'fefco-0300': { flutes: [...TO_A, ...DOUBLE_WALL, 'ac', 'aa'] }, // 160010
    'fefco-0331': { flutes: TO_A }, // 160350
    'tray-handles': { lightKraft: true, allKraft: true, flutes: TO_E }, // 120290
    'house-gift': { white: 400, flutes: TO_B }, // 113000
    sleeve: { white: 350, flutes: [] }, // 240012
    drawer: { white: 350, flutes: [] }, // 128030
    'lid-base': { white: 350, flutes: [] }, // 161015
    pillow: { white: 350, flutes: [] }, // 187000
    folder: { flutes: TO_F }, // 246060
    cube: { flutes: TO_B }, // 101612
    macaron: { flutes: TO_F }, // 10263003
    'hexagon-tuck-variation': { flutes: ['n'] },
    'buttonhole-ampoule': { flutes: TO_F },
    'barbie-gift': { flutes: TO_B },
    'tuck-lid': { flutes: TO_B },
    // 110090 verified 2026-12-23: N/F/E/B/C/BE + Custom on; A + multiwall greyed.
    'tuck-lid-110090': { allKraft: true, flutes: TO_BE },
    // 112060 corrugated DXFs 2026-12-24: N/F/E/B + Custom on, C and thicker greyed.
    'christmas-heart-112060': { allKraft: true, flutes: TO_B },
    // 112100 verified live 2026-12-24: corrugated enabled ONLY N, F and Custom.
    'barbie-favor-112100': { flutes: TO_F },
    'tuck-roof-type': { flutes: TO_BE },
    'tuck-tongue-inserts': { flutes: TO_BE },
    'tuck-bottom-buckles': { flutes: TO_BE },
    'tuck-auto-lock-bottom': { flutes: [] },
    'cord-gable': { flutes: TO_B }, // 112047
    'cake-bag': { flutes: TO_F }, // 18022001
    'cake-gable': { flutes: TO_A }, // 11229001
    'gift-sleeve': { flutes: TO_BE }, // 128022
    // 110080 verified 2026-12-23: corrugated N/F/E/B + Custom enabled,
    // C..AAA greyed; kraft 120g greyed (see boxStock special case).
    'tuck-round-lock': { allKraft: true, flutes: TO_B },
    // 156004 verified 2026-12-24: corrugated N/F/E/B/C/BE + Custom on;
    // A + multiwall greyed (see boxStock special case).
    'tuck-snap-lock': { flutes: TO_BE },
    // 106010 back-open auto-lock, verified 2026-12-24: corrugated
    // N/F/E/B + Custom enabled; C/BE/A and multiwall greyed (see boxStock).
    'back-open-auto-lock': { flutes: TO_B },

    // Paper
    envelope: { white: 250, lightKraft: true, flutes: [] }, // 245031
    'shopping-bag': { white: 350, allKraft: true, flutes: [] }, // 220012

    // Trays, displays and boxes with a lid
    tray: { flutes: TO_A }, // 120090
    'self-lock-tray': { flutes: TO_A }, // 120036
    'four-corner-tray': { flutes: TO_A }, // 120100
    'hinged-lid-tray': { flutes: TO_A }, // pizza box 156215 (with a window: see stockOf)
    'carry-handle': { flutes: TO_BE }, // 121082
    'flip-top': { flutes: TO_F }, // 151120
    'flip-top-gift': { flutes: TO_A }, // 15001103
    'double-snap-lock': { flutes: TO_A, allKraft: true }, // 153080
    'inserts-dividers': { flutes: TO_A, allKraft: true }, // 310260
    'flip-top-insert': { flutes: TO_A }, // 150170
    'flip-top-easy': { flutes: TO_B }, // 152210
    // 157080 (cloud-verified 2026-12-23): white/art all on, kraft-120 greyed;
    // corrugated N/F/E/B/custom on, C/BE/A and multiwall greyed (see boxStock).
    'flip-top-renovate': { allKraft: true, flutes: TO_B },
    // 150083 (DXFs 2026-12-24): corrugated N/F + Custom on; E and above
    // greyed on Pacdora (see boxStock for the multiwall greyed rule).
    'flip-top-rectangle-150083': { flutes: TO_F },
    'octagon-flip-top': { flutes: ['e'] }, // 158080 archived reference only
    display: { flutes: TO_A }, // 171002 at 250 × 150 × 120 mm
    'tuck-top-display': { flutes: ['n'] }, // 15130001
    insert: { flutes: TO_A }, // Legacy presets. The measured 310016 selector is scoped below.
    'insert-support': { flutes: [...TO_A, ...DOUBLE_WALL] }, // 310140 legacy sizes
    'insert-tuck': { flutes: [...TO_A, ...DOUBLE_WALL] }, // 310190 legacy sizes
    'insert-covered': { flutes: TO_A }, // 310270 (its double wall boards are greyed)
    'insert-divider': { flutes: TO_E }, // 311050: at its size only N and F are on, but E is its default, so kept
    'divider-folds': { flutes: TO_A, allKraft: true }, // 311030 verified 2026-12-24: N/F/E/B/C/BE/A + custom on, multiwall greyed
    'square-mailer': { flutes: TO_B }, // 15001001
    'hex-lid-base': { allKraft: true, flutes: TO_F }, // 161080
    'roll-lid-base': { flutes: TO_A }, // 160160
    'lock-lid-base': { flutes: TO_A }, // 160024
    'tree-holiday': { flutes: ['n'] }, // 181600 verified 2026-12-23: white all on; kraft-120 and art-200 greyed; corrugated only N + custom on, every other flute greyed
    'flower-lid-base': { white: 350, allKraft: true, flutes: [] }, // 163020: white-400g greyed, corrugated all greyed
    // 151240: corrugated N + custom only, F+ greyed (N t=0.8 DXF 2026-12-24).
    'four-sided-corner-flip-top': { flutes: ['n'] },
    'square-lid-base': { white: 350, flutes: TO_F }, // 188260: white-400g/kraft-120g greyed; corrugated N/F/Custom on, E+ greyed (DXF 2026-12-24)
    // 161013 verified live 2026-12-24: corrugated only N + Custom on.
    'double-ears-lid-base': { allKraft: true, flutes: ['n'] },
    // 181220 (2026-12-24): corrugated only N/F/Custom enabled, E+ greyed.
    'polygonal-lid-181220': { allKraft: true, flutes: TO_F },
    'flip-cover-151070': { flutes: TO_A }, // 151070
    'flip-top-handle': { flutes: TO_A }, // 156200 verified 2026-12-24: N/F/E/B/C/BE/A + custom on, multiwall greyed

    // Mailers and shipping boxes
    mailer: { flutes: TO_A }, // 150010
    rsc: { flutes: TO_A }, // 200010
    'full-overlap': { flutes: TO_A }, // 200030
    'half-slotted': { flutes: TO_A }, // 201010
    'five-panel-folder': { flutes: TO_A }, // 151011
    'fefco-0409': { flutes: [...TO_A, ...DOUBLE_WALL] },
    // 150040 verified 2026-12-24: N/F/E/B/C/BE/A + custom on, multiwall greyed.
    'fefco-0421': { flutes: TO_A },
};

type StockParams = Pick<BoxParams, 'style' | 'options'> &
    Partial<Pick<BoxParams, 'measuredPaperPreset' | 'unit' | 'length' | 'width' | 'depth' | 'construction' | 'flapSizes'>>;

export function measuredFlipGiftStock(p: StockParams) {
    return p.style === 'flip-top-gift' && p.measuredPaperPreset && p.unit === 'mm' && p.construction === 'folding'
        && p.length === 304 && p.width === 304 && p.depth === 101 && !Object.values(p.options ?? {}).some(Boolean)
        && !Object.entries(p.flapSizes ?? {}).some(([key, value]) => key !== 'bleed' && value !== undefined);
}

export function measuredTuckStock(p: StockParams) {
    return p.style === 'insert-tuck' && p.measuredPaperPreset && p.unit === 'mm' && p.construction === 'folding'
        && !p.options && !p.flapSizes && p.length === 302 && p.width === 202 && p.depth === 52;
}

export function publicHscSize(p: Partial<BoxParams>) {
    return p.style === 'half-slotted' && p.construction === 'corrugated' && p.measuredPaperPreset
        && p.halfSlotted201010 === false && !p.options && !p.flapSizes
        && p.unit === 'mm' && p.length === 434 && p.width === 214 && p.depth === 274;
}

export function measuredCartonStock(p: StockParams) {
    return (p.style === 'rsc' || p.style === 'full-overlap') && p.measuredPaperPreset && p.unit === 'mm' && p.construction === 'corrugated'
        && !p.options && !p.flapSizes && p.length === 300 && p.width === 200 && p.depth === 150;
}

function measuredOctagonStock(p: StockParams) {
    if (p.style !== 'octagon-flip-top' || !p.measuredPaperPreset || p.construction !== 'corrugated' || p.options) return false;
    if (p.unit === 'in') return [p.length, p.width, p.depth].every((v, i) =>
        v !== undefined && Math.abs(v * 25.4 - [250, 250, 50][i]) <= .00127);
    return p.unit === 'mm' && p.length === 250 && p.width === 250 && p.depth === 50;
}

function stockOf(p: StockParams): Stock | undefined {
    const { style, options } = p;
    // The menu depends on the entered dimensions as well as the template.
    if (measuredOctagonStock(p)) return { flutes: TO_B };
    if (isInsert310016(p)) return { flutes: TO_BE };
    if (publicRscSize(p)) return { flutes: [...TO_A, ...DOUBLE_WALL, 'ac', 'aa'] };
    if (measuredCartonStock(p)) return { flutes: [...TO_A, ...DOUBLE_WALL, 'ac', 'aa', 'bcb'] };
    if (p.measuredPaperPreset && p.unit === 'mm' && !options && !p.flapSizes) {
        // 201010 permits N, F, E, B and custom at the shorter catalogue size.
        if (style === 'half-slotted' && p.construction === 'corrugated'
            && p.length === 300 && p.width === 200 && p.depth === 150) return { flutes: TO_B };
        if (style === 'five-panel-folder' && p.construction === 'corrugated'
            && p.length === 400 && p.width === 120 && p.depth === 80) return { flutes: TO_BE };
        if (style === 'self-lock-tray' && p.construction === 'folding'
            && p.length === 200 && p.width === 150 && p.depth === 50) return { flutes: TO_BE };
    }
    if (p.measuredPaperPreset && p.unit === 'mm' && p.construction === 'folding') {
        // 120100 at 180 × 120 × 50 mm caps BE and custom at 4 mm. A is disabled.
        if (style === 'four-corner-tray' && !options && !p.flapSizes
            && p.length === 180 && p.width === 120 && p.depth === 50) return { flutes: TO_BE };
        // 10001029 and 310260 public Manufacture menus, 22 December 2026.
        if (style === 'reverse-tuck' && options?.bodyLotion && options.bottom === 'tuck'
            && p.length === 60 && p.width === 45 && p.depth === 120) return { flutes: TO_E };
        if (style === 'inserts-dividers' && !options && !p.flapSizes
            && p.length === 52 && p.width === 52 && p.depth === 150) return { flutes: TO_A };
    }
    if (style === 'insert-support' && p.measuredPaperPreset && p.unit === 'mm' && p.construction === 'folding'
        && !options && !p.flapSizes && p.length === 200.6 && p.width === 100.6 && p.depth === 50.3) return { flutes: TO_BE };
    if (measuredTuckStock(p)) return { flutes: [...TO_A, ...DOUBLE_WALL, 'ac', 'aa', 'bcb', 'bac', 'baa', 'aca', 'aaa'] };
    if (style === 'flip-top' && options?.lockFlipTop) return { flutes: TO_B }; // 152020
    if (style === 'lid-base' && options?.perfumeLid) return { flutes: TO_B }; // 16001002
    if (style === 'hinged-lid-tray' && options?.window) return { flutes: TO_BE }; // bakery box 156221
    if (style === 'reverse-tuck' && options?.hangTab) return { flutes: TO_E }; // hanging box 100025
    return STOCK[style];
}

/** Stock of ours that Pacdora does not offer for these boxes ('white' and 'kraft' are only colours). */
const NOT_THERE = ['transparent', 'art-157g', 'white', 'kraft', 'envelope-white-100g', 'envelope-kraft-120g'];

/**
 * Whether a box can be made of a material, as on Pacdora: 'on', 'greyed' (shown, but too thick or too
 * thin for this box) or 'none' (not shown). Null when Pacdora's list says nothing about it: a box that
 * is not in the table, or a material an admin has added.
 */
export function boxStock(params: StockParams, slug: string): 'on' | 'greyed' | 'none' | null {
    if (params.style === 'octagon-flip-top' && !measuredOctagonStock(params)) return slug === 'corrugated-e' ? 'on' : 'none';
    // 153080 marks 120 g Kraft disabled at the measured Manufacture preset.
    if (slug === 'kraft-120g' && params.style === 'double-snap-lock' && params.measuredPaperPreset
        && params.construction === 'folding' && params.unit === 'mm' && !params.options && !params.flapSizes
        && params.length === 306 && params.width === 201 && params.depth === 61) return 'greyed';
    // 181600: art-200g is greyed on Pacdora (art-350g and art custom are on),
    // and every corrugated flute past N is shown greyed, not hidden.
    if (params.style === 'tree-holiday' && slug === 'art-200g') return 'greyed';
    if (params.style === 'tree-holiday' && /^corrugated-/.test(slug)
        && slug !== 'corrugated-n' && slug !== 'corrugated-custom') return 'greyed';
    // 112100 verified live 2026-12-24: only N/F/Custom corrugated enabled;
    // E/B/C/BE/A and every multiwall grade shown greyed, not hidden.
    if ((params.style === 'barbie-favor-112100' || params.style === 'polygonal-lid-181220') && /^corrugated-/.test(slug)
        && !['corrugated-n', 'corrugated-f', 'corrugated-custom'].includes(slug)) return 'greyed';
    // 110080: kraft 120g and every flute past B are shown greyed on Pacdora.
    if ((params.style === 'tuck-round-lock' || params.style === 'back-open-auto-lock')
        && (slug === 'kraft-120g' || /^corrugated-(c|be|a|bb|bc|ab|ac|aa|bcb|bac|baa|aca|aaa)$/.test(slug))) return 'greyed';
    // 156004: A and every multiwall grade shown greyed (verified
    // 2026-12-24); kraft 120g greyed (not in that sweep, kept as before).
    if (params.style === 'tuck-snap-lock'
        && (slug === 'kraft-120g' || /^corrugated-(a|bb|bc|ab|ac|aa|bcb|bac|baa|aca|aaa)$/.test(slug))) return 'greyed';
    // 157080 lists 120g kraft (0.17 mm) greyed out, not selectable.
    if (slug === 'kraft-120g' && params.style === 'flip-top-renovate') return 'greyed';
    // 157080 corrugated past B-flute (C/BE/A/multiwall) is listed greyed.
    if (params.style === 'flip-top-renovate' && /^corrugated-(bb|bc|ab|ac|aa|bcb|bac|baa|aca|aaa)$/.test(slug)) return 'greyed';
    const stock = stockOf(params);
    if (!stock) return null;
    if (params.style === 'tuck-lid-110090' || params.style === 'christmas-heart-112060') {
        // Authoritative sweep 2026-12-23: kraft 190/250/350 + Custom on,
        // 120g greyed (earlier 200/300/400 report was wrong); A + multiwall greyed.
        // 112060 stops at B-flute: C/BE greyed too (DXF sweep 2026-12-24).
        if (slug === 'kraft-120g') return 'greyed';
        if (['kraft-200g', 'kraft-300g', 'kraft-400g'].includes(slug)) return 'none';
        if (params.style === 'christmas-heart-112060'
            && /^corrugated-(c|be|a|bb|bc|ab|ac|aa|bcb|bac|baa|aca|aaa)$/.test(slug)) return 'greyed';
        if (/^corrugated-(a|bb|bc|ab|ac|aa|bcb|bac|baa|aca|aaa)$/.test(slug)) return 'greyed';
    }
    if (NOT_THERE.includes(slug)) return 'none';
    const when = (ok: boolean) => (ok ? 'on' : 'greyed');

    const doubleWall = /^corrugated-(bb|bc|ab|ac|aa|bcb|bac|baa|aca|aaa)$/.exec(slug)?.[1];
    if (doubleWall && DOUBLE_WALL.includes(doubleWall) && measuredFlipGiftStock(params)) return 'on';
    if (doubleWall && (publicRscSize(params) || publicHscSize(params)) && !stock.flutes.includes(doubleWall)) return 'greyed';
    if (doubleWall) return stock.flutes.includes(doubleWall) ? 'on' : ['flower-lid-base','four-sided-corner-flip-top','double-ears-lid-base','flip-top-rectangle-150083','square-lid-base'].includes(params.style) ? 'greyed' : 'none';
    const flute = /^corrugated-(n|f|e|b|c|be|a|custom)$/.exec(slug)?.[1];
    if (flute) return when(flute === 'custom' ? stock.flutes.length > 0 : stock.flutes.includes(flute));
    const white = /^white-(210|250|300|350|400)g$/.exec(slug)?.[1];
    if (white) return when(Number(white) <= (stock.white ?? 400));
    if (slug === 'kraft-120g') return when(!!stock.lightKraft || !!stock.allKraft);
    if (slug === 'kraft-350g') return when(!stock.lightKraft || !!stock.allKraft);
    return ['white-custom', 'kraft-190g', 'kraft-250g', 'kraft-custom', 'art-200g', 'art-350g', 'art-custom'].includes(slug) ? 'on' : null;
}

/** Whether Pacdora's list is known for this box. */
export const hasBoxStock = (params: Pick<BoxParams, 'style' | 'options'>): boolean => !!stockOf(params);

/**
 * Pacdora's thickness range for each flute, in mm, the same on every box (read on 100010, 310140,
 * 200010, 150010 and 311050, 2026-12-18). Picking a flute sets the board to its usual thickness
 * (FLUTE_MM), which the customer may then change inside the range.
 */
export const FLUTE_RANGE: Record<string, readonly [number, number]> = {
    n: [0.8, 1],
    f: [1, 1.2],
    e: [1.1, 2],
    b: [2.5, 3],
    c: [3.5, 4],
    be: [4, 5],
    a: [4.5, 5],
    bb: [5.5, 6],
    bc: [6, 7],
    ab: [7, 8],
    // Pacdora's thicker boards, which we do not stock; they only bound the flutes before them.
    ac: [8, 9],
    aa: [9, 9],
};
const FLUTE_ORDER = Object.keys(FLUTE_RANGE);
/** The thickest flute we stock: what Pacdora has past it says nothing about our boxes. */
const LAST_STOCKED = 'ab';

/** A custom paperboard or art paper: any thickness in this range, mm (Pacdora, on every box). */
export const PAPER_RANGE: Record<string, readonly [number, number]> = {
    'white-custom': [0.2, 0.8],
    'kraft-custom': [0.2, 0.8],
    'art-custom': [0.2, 0.5],
};

/** Custom corrugated board starts this thin on every box. */
export const CUSTOM_FLUTE_MIN = 0.8;

/**
 * The thickest board a box takes, in mm, as Pacdora works it out from the flutes it allows: the top
 * of the thickest one, or its bottom when that would reach the next flute (which the box does not
 * take). So up to B-flute is 3, up to BE-flute 4, up to A-flute 5, N and F only 1. Null for a box
 * whose stock is not known or that takes no flute.
 */
export function boxMaxThickness(params: Pick<BoxParams, 'style' | 'options'>): number | null {
    if (params.style === 'octagon-flip-top') return measuredOctagonStock(params) ? 3 : 1.5;
    if (measuredTuckStock(params)) return 15;
    // 112100/150083: F-flute DXF at t=1.2 (2026-12-24), F editable full 1-1.2.
    if (params.style === 'barbie-favor-112100' || params.style === 'flip-top-rectangle-150083') return 1.2;
    if (params.style === 'square-lid-base') return 1.2; // 188260 enables N/F only, F tops at 1.2
    if (params.style === 'tuck-round-lock') return 3; // 110080 enables flutes to B only
    // 156004 enables flutes to BE: generic rule below caps board at 4 (BE bottom).
    if (params.style === 'back-open-auto-lock') return 3; // flutes to B only
    if (measuredCartonStock(params)) return 10;
    const flutes = stockOf(params)?.flutes ?? [];
    const top = FLUTE_ORDER.filter((f) => flutes.includes(f)).pop();
    if (!top) return null;
    const [low, high] = FLUTE_RANGE[top];
    const next = FLUTE_ORDER[FLUTE_ORDER.indexOf(top) + 1];
    return top !== LAST_STOCKED && next && high >= FLUTE_RANGE[next][0] ? low : high;
}
