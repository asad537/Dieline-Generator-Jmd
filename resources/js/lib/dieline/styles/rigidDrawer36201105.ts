import type { BoxParams } from '@/types/design';
import readings from '../reference/rigid-36201105.json';
import { coreProfile } from './rigidCoreSheets';

/**
 * Pacdora 36201105 sleeve drawer perfume box, 170 x 130 x 35 mm, board 2 mm.
 * Five sheets in the DXF: drawer liner 165x125, drawer wrap 322.3x282.3,
 * sleeve wrap 236.4x375.8, drawer board 240x200 and sleeve board 234x354
 * (strip 173 long, panels 41/136/41/136, end piece 41x136). Only the fresh
 * preset at those dimensions uses the recorded drawings; resized or edited
 * designs fall back to the measured drawer tooling in rigid-extra.
 */
export function perfumeDrawerSheets(params: BoxParams) {
    const r = params.rigid;
    if (params.style !== 'rigid-drawer' || params.rigidCoreProfile !== 36201105
        || params.length !== 170 || params.width !== 130 || params.depth !== 35
        || r?.turnIn !== 20 || r.lidClearance !== 1.5 || Object.keys(r).length !== 3
        || params.options) return;
    return coreProfile(params, readings);
}
