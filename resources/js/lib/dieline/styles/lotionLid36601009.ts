import type { BoxParams, DielineResult } from '../../../types/design';
import { resolveFlaps } from '../flaps';
import { buildDielineResult } from '../result';
import { generateRigidLidBase } from './rigid-lid-base';

/**
 * Pacdora 36601009, box with lid for body lotion, from its own DXF
 * (box_with_lid_body_lotion_box_180_100_40_mm.dxf, 2026-12-24): a rigid
 * telescopic lid & base, 180 x 100 x 40 mm inside on 2 mm greyboard, in
 * four parts in Pacdora's order — base board, base wrap, lid board, lid
 * wrap. Measured off the DXF: base board floor 180 x 100 with 40 walls
 * (sheet 260 x 180), lid board top 185.8 x 105.8 with 42 walls (sheet
 * 269.8 x 189.8, i.e. 1.4 lid clearance), wrap faces board + 0.15, wrap
 * walls board wall + 1.3 (41.3 / 43.3), rim strip 2.1, turn-in 15, corner
 * ear 15, bleed 3 on the wraps only (wrap sheets 300.95 x 220.95 and
 * 310.75 x 230.75 cut, +6 bleed). That is exactly the measured 366010
 * rigid lid & base construction, so this delegates to it; the Details
 * turn-in and bleed stay editable here.
 */
export const LOTION_LID_36601009 = {
    id: 36601009,
    slug: 'box-with-lid-body-lotion',
    size: [180, 100, 40] as const,
    material: 'wrap-paper',
    thickness: 2,
    turnIn: 15,
    lidClearance: 1.4,
    bleed: 3,
    verified: true,
};

export function generateLotionLid36601009(params: BoxParams): DielineResult {
    const f = resolveFlaps(params);
    const board = params.rigid?.boardThickness ?? params.thickness;
    const result = generateRigidLidBase({
        ...params,
        style: 'rigid-lid-base',
        construction: 'rigid',
        rigid: {
            boardThickness: board,
            // Details turn-in wins once set; otherwise the rigid setting, else Pacdora's 15.
            turnIn: params.flapSizes?.innerWall ?? params.rigid?.turnIn ?? LOTION_LID_36601009.turnIn,
            lidClearance: params.rigid?.lidClearance ?? LOTION_LID_36601009.lidClearance,
        },
    });
    if (f.bleed === result.bleed) return { ...result, dxfBleed: true };
    const rebuilt = buildDielineResult(result.panels, {
        parts: result.parts,
        combinedSheet: result.combinedSheet,
        sheetLabels: result.sheetLabels,
        bleed: f.bleed,
    });
    return { ...rebuilt, chipboard: result.chipboard, dxfBleed: f.bleed > 0 };
}
