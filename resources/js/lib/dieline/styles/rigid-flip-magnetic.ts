import type { BoxParams, ChipboardPiece, DielineResult } from '../../../types/design';
import { rect, round, toMm } from '../geometry';
import { buildDielineResult } from '../result';
import { dims } from './parts';
import {
    MAGNETIC_GIFT_PARTS,
    magneticCoverBoard,
    magneticCoverPaper,
    magneticCoverWrap,
    magneticMagnetXs,
    magneticPanelOf,
    magneticTrayBoard,
    magneticTrayWrap,
    type MagneticGiftSizes,
} from './rigid-magnetic-gift';
import { sheetGrid } from './sheetGrid';

/**
 * Flip-top magnetic perfume box (Pacdora 36101109), parametric rigid wrap.
 *
 * Measured from Pacdora DXF 36101109 (184 x 130 x 42.15 mm, board 2 mm, 6 sheets:
 * tray board 268.3x214.3, tray wrap 364.3x310.3, floor liner 179x125, cover board
 * 190x363.3 panels 44.65/135.5/47.65/135.5, cover wrap 254.6x427.9, cover liner 190x363.3).
 *
 * Construction (same six sheets as 36101102, in Pacdora's order):
 * - Interior box: a tall one-piece board tray (floor + four walls, magnet seats in the
 *   front wall), its wrapping paper (turn-ins lining the walls, corner ears, glue edges)
 *   and the paper on its floor.
 * - Cover box: one V-grooved board strip — bottom under the tray, spine up the back,
 *   top over the rim, and a front magnetic flap that folds down the upper front wall
 *   and is held by the magnets — plus its wrap (turn-ins all round) and the inside paper
 *   over the flap and top, ending on the spine.
 *
 * Inputs L × W × D (default 184 × 130 × 40.15 mm inside depth; 42.15 with board),
 * like the other rigid boxes. `rigid.lidDepth` is the front flap (default 44.65 mm); `rigid.boardThickness`/`thickness` is the greyboard, `rigid.turnIn`
 * the cover wrap turn-in and `rigid.lidClearance` the play round the tray.
 */

/** Front flap drop when none is set (mm), and the magnet centre's distance from its free edge. */
export const FLIP_MAGNETIC_FLAP_MM = 44.65;
const MAGNET_FROM_FLAP_EDGE = 16;
/** The floor paper is this much smaller than the room for it (mm), as on 36101102. */
const FLOOR_PLAY = 1;

export type FlipMagneticSizes = MagneticGiftSizes & { flap: number };

export function flipMagneticSizes(params: BoxParams): FlipMagneticSizes {
    const { L, W, D, t } = dims(params);
    const mm = (v: number | undefined, fallback: number) =>
        v === undefined || v === null || Number.isNaN(Number(v)) ? fallback : toMm(Number(v), params.unit);
    const board = mm(params.rigid?.boardThickness, t || 2);
    const play = Math.max(0.3, mm(params.rigid?.lidClearance, 1.5));
    const tray = { length: L, width: W, height: D + board };
    // The flap covers the upper front only: never so short the magnets miss the wall,
    // never the whole front (that is the 36101102 gift cover).
    const flap = Math.max(5, mm(params.rigid?.lidDepth, FLIP_MAGNETIC_FLAP_MM));
    const top = tray.width + 2 * board + play;
    const cover = {
        length: tray.length + 2 * board + play + 0.5,
        flap,
        top,
        spine: tray.height + 2 * board + play,
        bottom: top,
    };
    const turnIn = Math.max(6, mm(params.rigid?.turnIn, 30.3));
    return {
        board,
        tray,
        cover,
        flap,
        turn: board + Math.min(turnIn, cover.length * 0.45, cover.top * 0.45),
        // Closed, the flap's free edge sits `flap` below the cover top, which rests one
        // board over the tray rim: seat the tray magnets opposite the flap's magnet marks.
        magnetUp: tray.height + board - flap + MAGNET_FROM_FLAP_EDGE,
        magnetXs: [27.5, 92, 156.5].map((x) => (x * tray.length) / 184),
    };
}

export function generateRigidFlipMagnetic(params: BoxParams): DielineResult {
    const s = flipMagneticSizes(params);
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
    return { ...buildDielineResult(panels, { parts: [...MAGNETIC_GIFT_PARTS], combinedSheet: true, sheetLabels: labels }), chipboard };
}
