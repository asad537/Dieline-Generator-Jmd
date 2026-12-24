import type { BoxParams, DielineResult, Panel, Pt } from '../../../types/design';
import { resolveFlaps } from '../flaps';
import { arcPoints, pt } from '../geometry';
import { buildDielineResult } from '../result';
import { dims } from './parts';
import { withWindow } from './options';
import { backOpen106010Board, guideTuckInsertion, tuckEndPanels } from './tuck';

/**
 * Pacdora 106010 "Back open boxes auto lock bottom" (cartridge).
 * Built from the Pacdora DXF downloaded 2026-12-24
 * (back_open_boxes_auto_lock_bottom_120.6_60.6_161.6_mm.dxf):
 * 350g white paperboard (t = 0.5), Manufacture dimensions
 * 120.6 x 60.6 x 161.6 mm, sheet 377.9 x 284.75 mm, bleed 3 mm.
 * The DXF net (two copies, offset 30/60) has the top lid hinged on
 * the FRONT panel so the tuck inserts at the back (back-open), dust
 * flaps mirrored to that lid, a 16 mm glue flap, 15 mm tuck, 38 mm
 * dust flaps and an 18 mm auto-lock hook past the W/2 line, with the
 * four-flap crash / auto-lock bottom and 45-degree glue tabs.
 * Unlike 105014 there is no front lock tab and no slot in the tuck.
 * Board-dependent details (lid raise, lock drop/notch, last-wall
 * trim, tuck inset, dust gap/relief, bottom relief) follow
 * backOpen106010Board in tuck.ts, DXF-verified at t = 0.5 (white
 * 350g, 377.9 x 284.75) and on corrugated N t=1 / F t=1.2 / E t=1.5 /
 * B t=3 (377.4 wide; 284.5 / 284.3 / 284 / 282.5 high), downloaded
 * 2026-12-24. Greyed on Pacdora: corrugated C, BE, A and multiwall;
 * N, F, E, B and Custom enabled. The live Details fields read
 * glue 15 / tuck 22 / dust 35 / auto-lock 28, which do not match the
 * DXF geometry (16 / 15 / 38 / 18); the fields keep the DXF sizes and
 * the geometry follows the DXF.
 * Bleed: 3 mm on paperboard/art/kraft, 5 mm on corrugated.
 * Parametric sizes (DXFs -10/-17, 2026-12-24): 72.36x36.36x96.96
 * sheet 229.94x174.75 glue 13, and 180.9x90.9x242.4 sheet
 * 562.1x430.5 glue 19, bleed 3 at both; flap sizes follow the
 * min/max width table in backOpen106010Flaps.ts.
 */
export function backOpen106010Bleed(params: BoxParams): number {
    if (params.flapSizes?.bleed !== undefined) return resolveFlaps(params).bleed;
    return params.measuredEditorStock?.startsWith('corrugated-') ? 5 : 3;
}

/**
 * DXF bottom-corner reliefs: an arc (r0.5, centre 0.3 below the bottom
 * crease on paper/N/F; r1/0.7 on E, r2/1.3 on B) joins each bottom
 * flap root (bottomGap in from the corner) to the wall corner. Each
 * wall carries its half of the arc; the glue-joint edge (side-2
 * right) has none.
 */
function bottomReliefs(panels: Panel[], params: BoxParams): Panel[] {
    const board = backOpen106010Board(dims(params).t);
    const r = board.bottomReliefRadius, c = board.bottomReliefCentre, gap = board.bottomGap;
    const walls = ['back', 'side-1', 'front', 'side-2'];
    return panels.map((panel) => {
        if (!walls.includes(panel.id)) return panel;
        const xs = panel.polygon.map((q) => q.x), ys = panel.polygon.map((q) => q.y);
        const [minX, maxX, maxY] = [Math.min(...xs), Math.max(...xs), Math.max(...ys)];
        const arc = (cx: number, from: number, to: number): Pt[] =>
            arcPoints(pt(cx, maxY + c), r, from, to, 6);
        const polygon: Pt[] = [];
        for (const q of panel.polygon) {
            const bottom = Math.abs(q.y - maxY) < 1e-9;
            if (bottom && Math.abs(q.x - minX) < 1e-9) {
                polygon.push(...arc(minX, Math.atan2(-c, gap), -Math.PI / 2));
            } else if (bottom && Math.abs(q.x - maxX) < 1e-9 && panel.id !== 'side-2') {
                polygon.push(...arc(maxX, -Math.PI / 2, Math.atan2(-c, -gap)));
            } else polygon.push(q);
        }
        return { ...panel, polygon };
    });
}

export function generateBackOpen106010(params: BoxParams): DielineResult {
    const edited = Object.entries(params.flapSizes ?? {}).some(([key, v]) => key !== 'standard' && key !== 'bleed' && v !== undefined);
    const net: BoxParams = {
        ...params,
        options: { ...params.options, bottom: 'auto-lock', hangTab: false },
        // The standard marker alone must not freeze the board-reactive
        // details; real flap edits keep the shaped-flap path.
        flapSizes: edited ? params.flapSizes : undefined,
    };
    const panels = bottomReliefs(withWindow(tuckEndPanels(net, 'straight'), 'front', params.options?.window), params);
    guideTuckInsertion(panels, dims(params).W);
    const bleed = backOpen106010Bleed(params);
    // Pacdora's DXF bleed wraps the whole cut outline, glue flap included.
    const result = buildDielineResult(panels, { bleed, tidyBleed: true, bleedIncludesGlue: true });
    return { ...result, bleedPath: bleed > 0 ? result.bleedPath : '', dxfBleed: bleed > 0 };
}
