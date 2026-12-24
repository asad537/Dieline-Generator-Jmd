import { isEditorCarton } from './styles/editorCartonProfile';
import { openTray120090Stock } from './openTray120090Profile';
import { party112030Profile } from './styles/party112030Editor';
import { arc109020Profile } from './styles/arc109020Editor';
import { snap102010Profile } from './styles/snap102010Editor';
import { gift102610Profile } from './styles/gift102610Editor';
import { lotion10001029Row } from './styles/lotion10001029Profile';
import { cream10201103Profile } from './styles/cream10201103';
import { autoLockProfile } from './styles/autoLock105014Editor';
import { window100242Profile } from './styles/window100242Editor';
import { hangingProfile } from './styles/hanging100025Editor';
import type { BoxParams, CartonFlapKey, FlapKey, FlapSizes } from '../../types/design';
import { envelopeDetails, folderDetails, insertDetails, isAngle as constructionAngle, isCount as constructionCount, polygonDetails } from './constructionFlaps';
import { fromMm, round, toMm } from './geometry';
import { flapSpec, type FlapGroup, type FlapField, type TakeFlap } from './flapSpecs';
import { AUTO_LOCK, AUTO_LOCK_TOP, dims, TUCK_DROP, TUCK_INSET, TUCK_NICK } from './styles/parts';
import { pillow187000Size, pillowFlapLimits } from './styles/pillow';
import { bagFlapLimits } from './styles/bag';
import { mailerFlapFields } from './mailerFlaps';
import { fefco0300Values } from './styles/fefco0300';
import { fefco0331Values } from './styles/fefco0331';
import { tuckRoundLockFlapSpecs } from './styles/tuck-round-lock';
import { renovateFlapSpecs } from './styles/flip-top-renovate';
import { flipTopRectangle150083FlapSpecs } from './styles/flip-top-rectangle-150083';
import { backOpen106010Flaps } from './styles/backOpen106010Flaps';


/**
 * The flap sizes a customer can set (the editor's Flap Details tab). Those of the reverse and straight
 * tuck cartons are here, the other boxes' in flapSpecs.ts.
 *
 * `BoxParams.flapSizes` holds only what was changed; the rest follows the box's size. Designs saved
 * before it existed have none and keep the flaps they were drawn with. New tuck boxes start with
 * `standard`: the sizes of Pacdora's reverse tuck end box (100010), on both.
 */

export type { FlapField, FlapGroup } from './flapSpecs';
/** What the canvas can show the size of: a flap, a group, or a fixed reference mark. */
export type FlapGroupKey = FlapGroup['key'] | FlapKey | 'back' | 'seal' | 'pocket' | 'pocketRight' | 'liner' | 'holes' | 'hem';

const RSC_GROUPS: FlapGroup[] = [
    { key: 'glue', label: 'Glue flap', size: 'glue', more: [] },
    { key: 'rscMain', label: 'Main closure', size: 'rscMain', more: [] },
    { key: 'rscSide', label: 'Side closure', size: 'rscSide', more: [] },
    { key: 'rscShared', label: 'Shared flap', size: 'rscShared', more: [] },
    { key: 'rscFold', label: 'Layer fold', size: 'rscFold', more: [] },
];
const GROUPS: FlapGroup[] = [
    { key: 'glue', label: 'Glue flap', size: 'glue', more: [{ key: 'glueAngle', label: 'End angle' }] },
    {
        key: 'tuck',
        label: 'Tuck flap',
        size: 'tuck',
        more: [
            // Pacdora calls these CR, CT, CX, E, Y1, Y2 and CR1.
            { key: 'tuckRadius', label: 'Corner radius' },
            { key: 'tuckAngle', label: 'Side angle' },
            { key: 'tuckGap', label: 'Side gap' },
            { key: 'lock', label: 'Lock cut length' },
            { key: 'lockOffset', label: 'Lock cut to crease' },
            { key: 'lockNotch', label: 'Notch past crease' },
            { key: 'lockRadius', label: 'Lock cut radius' },
        ],
    },
    {
        key: 'dust',
        label: 'Dust flap',
        size: 'dust',
        more: [
            // Pacdora calls these AR, ATT, AX1, S, NX, NY, AX, AXX, AS, R and OF.
            { key: 'dustRadius', label: 'Corner radius' },
            { key: 'dustAngle', label: 'Side angle' },
            { key: 'dustGap', label: 'Side gap' },
            { key: 'dustFoot', label: 'Side foot height' },
            { key: 'dustShoulderWidth', label: 'Shoulder width' },
            { key: 'dustShoulderHeight', label: 'Shoulder height' },
            { key: 'dustLidGap', label: 'Lid side gap' },
            { key: 'dustLidTop', label: 'Lid side gap, top' },
            { key: 'dustLidFoot', label: 'Lid side foot height' },
            { key: 'dustRelief', label: 'Corner relief radius' },
            { key: 'dustOffset', label: 'Crease below lid' },
        ],
    },
    { key: 'bleed', label: 'Bleed', size: 'bleed', more: [] },
];
/** Pacdora 156004 Details: tuck 28, dust 22, snap 15, glue 15, bleed. */
const TUCK_SNAP_LOCK_GROUPS: FlapGroup[] = [
    { key: 'glue', label: 'Glue flap', size: 'glue', more: [] },
    { key: 'tuck', label: 'Tuck flap', size: 'tuck', more: [] },
    { key: 'dust', label: 'Dust flap', size: 'dust', more: [] },
    { key: 'snap', label: 'Snap lock', size: 'lock', more: [] },
    { key: 'bleed', label: 'Bleed', size: 'bleed', more: [] },
];
/** Pacdora's short parameter codes for the Macaron box. */
const MACARON_CODES: Partial<Record<FlapKey, string>> = {
    glueAngle: 'GT', tuckRadius: 'CR', tuckAngle: 'CT', tuckGap: 'CX', lock: 'E', lockOffset: 'Y1', lockNotch: 'Y2', lockRadius: 'CR1',
    dustRadius: 'AR', dustAngle: 'ATT', dustGap: 'AX1', dustFoot: 'S', dustShoulderWidth: 'NX', dustShoulderHeight: 'NY',
    dustLidGap: 'AX', dustLidTop: 'AXX', dustLidFoot: 'AS', dustRelief: 'R', dustOffset: 'OF',
};
const MACARON_GROUPS: FlapGroup[] = GROUPS.map((g) => ({ ...g, more: g.more.map((f) => ({ ...f, code: MACARON_CODES[f.key] })) }));
const PILLOW_GROUPS: FlapGroup[] = [
    { key: 'tuck', label: 'Thumb cut', size: 'tuck', more: [{ key: 'lock', label: 'Thumb cut depth' }] },
    { key: 'glue', label: 'Glue flap', size: 'glue', more: [] },
    { key: 'bleed', label: 'Bleed', size: 'bleed', more: [] },
];
const BAG_GROUPS: FlapGroup[] = [
    { key: 'glue', label: 'Glue flap width', size: 'glue', more: [{ key: 'dustRadius', label: 'Seam end drop' }, { key: 'tuckGap', label: 'Top hem depth' }] },
    { key: 'tuck', label: 'Handle hole spacing', size: 'tuck', more: [{ key: 'lock', label: 'Fold to hole centre' }, { key: 'tuckRadius', label: 'Wall hole radius' }] },
    { key: 'dust', label: 'Bottom panel depth', size: 'dust', more: [] },
    { key: 'bleed', label: 'Bleed', size: 'bleed', more: [] },
];

const BARBIE_GROUPS: FlapGroup[] = [
    { key: 'glue', label: 'Glue flap width', size: 'glue', more: [{ key: 'glueAngle', label: 'Glue flap end angle' }] },
    { key: 'tuck', label: 'Tuck flap depth', size: 'tuck', more: [
        { key: 'lock', label: 'Lock cut length' }, { key: 'tuckRadius', label: 'Outer corner radius' },
        { key: 'tuckAngle', label: 'Tuck edge angle' }, { key: 'tuckGap', label: 'Side inset' },
        { key: 'lockOffset', label: 'Lock cut offset' }, { key: 'lockNotch', label: 'Notch depth' },
        { key: 'lockRadius', label: 'Notch corner radius' },
    ] },
    { key: 'dust', label: 'Dust flap depth', size: 'dust', more: [
        { key: 'dustRadius', label: 'Outer corner radius' }, { key: 'dustAngle', label: 'Side taper angle' },
        { key: 'dustGap', label: 'Side clearance' }, { key: 'dustFoot', label: 'Side foot height' },
        { key: 'dustShoulderWidth', label: 'Shoulder width' }, { key: 'dustShoulderHeight', label: 'Shoulder height' },
        { key: 'dustLidGap', label: 'Lid-side inset' }, { key: 'dustLidTop', label: 'Lid-side top inset' },
        { key: 'dustLidFoot', label: 'Lid-side foot height' }, { key: 'dustRelief', label: 'Corner relief radius' },
        { key: 'dustOffset', label: 'Lid crease offset' },
    ] },
    { key: 'bleed', label: 'Bleed', size: 'bleed', more: [] },
];

const bleedGroup: FlapGroup = { key: 'bleed', label: 'Bleed', size: 'bleed', more: [] };
const endAngle: FlapField = { key: 'glueAngle', label: 'End taper angle' };

function constructionGroups(params: BoxParams): FlapGroup[] {
    switch (params.style) {
        case 'envelope':
            return [
                { key: 'glue', label: 'Glue flap width', size: 'glue', more: [{ key: 'glueEndDrop', label: 'Glue flap end offset' }, { key: 'glueRadius', label: 'Glue flap corner radius' }] },
                { key: 'back', label: 'Envelope flap depth', size: 'backDepth', more: [
                    { key: 'backInset', label: 'Side inset' },
                    ...(envelopeDetails(params).backInset.value ? [{ key: 'backTransition' as const, label: 'Inset height' }] : []),
                    { key: 'backRadius', label: 'Back corner radius' },
                ] },
                { key: 'seal', label: 'Sleeve closure depth', size: 'sealDepth', more: [{ key: 'sealShoulder', label: 'Closure shoulder height' }] },
                { key: 'slot', label: 'Locking tabs and slots', size: 'slotDepth', more: [{ key: 'sealCornerRadius', label: 'Closure shoulder corner radius' }] },
                bleedGroup,
            ];
        case 'folder':
            return [
                { key: 'pocket', label: 'Left folder pocket', size: 'pocketDepth', more: [{ key: 'pocketRadius', label: 'WR1 · Inner corner radius' }, { key: 'pocketAngle', label: 'Inner edge angle' }] },
                { key: 'pocketRight', label: 'Right folder pocket', size: 'pocketDepthRight', more: [{ key: 'pocketRadiusRight', label: 'WR2 · Inner corner radius' }, { key: 'pocketAngleRight', label: 'Inner edge angle' }] },
                { key: 'glue', label: 'Left-end glue flap', size: 'glue', more: [endAngle] },
                { key: 'glueRight', label: 'Right-end glue flap', size: 'glueRight', more: [{ key: 'glueAngleRight', label: 'End taper angle' }] },
                { key: 'spineGap', label: 'Shared lower-edge height of inner pockets', size: 'spineGap', more: [] },
                bleedGroup,
            ];
        case 'polygon':
            if (params.options?.sides !== 8) return [
                { key: 'glue', label: 'Glue flap', size: 'glue', more: [endAngle] },
                { key: 'tuck', label: 'Tuck flap length', size: 'tuck', more: [
                    { key: 'lock', label: 'Lock setback' },
                    { key: 'tuckGap', label: 'Tuck side clearance' },
                    { key: 'lockOffset', label: 'Tuck crease inset' },
                    { key: 'lockNotch', label: 'Lock slit length' },
                    { key: 'lockRadius', label: 'Lock bevel size' },
                ] },
                { key: 'dust', label: 'Dust flap length', size: 'dust', more: [] },
                bleedGroup,
            ];
            return [
                { key: 'glue', label: 'Side glue flap width', size: 'glue', more: [endAngle] },
                { key: 'tuck', label: params.options?.sides === 8 ? 'Lid tuck tabs' : 'End tuck length', size: 'tuck', more: [
                    { key: 'tuckRadius', label: 'Corner radius' }, { key: 'tuckGap', label: 'Side gap' },
                ] },
                { key: 'lock', label: 'Tuck lock setback', size: 'lock', more: [
                    { key: 'lockOffset', label: 'Tuck crease inset' },
                    { key: 'lockNotch', label: 'Slit past crease' }, { key: 'lockRadius', label: 'Lock bevel' },
                ] },
                { key: 'dust', label: params.options?.sides === 8 ? 'Triangular dust flap depth' : 'Trapezoid dust flap depth', size: 'dust', more: [] },
                bleedGroup,
            ];
        case 'insert': {
            const grid = insertDetails(params);
            const square = params.options?.holes?.shape === 'square';
            const more: FlapField[] = [{ key: 'rows', label: 'Rows' }];
            if (grid.holeSize.max >= 5) {
                more.push(square ? { key: 'holeSize', label: 'Hole side length' } : { key: 'holeRadius', label: 'Hole radius' });
                if (grid.cols.value > 1) more.push({ key: 'marginX', label: 'Side margin' });
                if (grid.rows.value > 1) more.push({ key: 'marginY', label: 'End margin' });
            }
            return [
                { key: 'liner', label: 'Liner corner relief', size: 'relief', more: [
                    { key: 'wallTaper', label: 'Support wall inset' }, { key: 'wallRadius', label: 'Wall corner radius' },
                ] },
                { key: 'holes', label: 'Hole layout · columns', size: 'cols', more }, bleedGroup,
            ];
        }
        default: return [];
    }
}

/** With a hang tab: the tab itself. Pacdora has no flap details on its hang tab boxes. */
const HANG_GROUP: FlapGroup = {
    key: 'hang',
    label: 'Hang tab',
    size: 'hangTab',
    more: [
        { key: 'hangHoleWidth', label: 'Hole width' },
        { key: 'hangHoleHeight', label: 'Hole height' },
    ],
};
const AUTO_LOCK_GROUP: FlapGroup = {
    key: 'autoLock',
    label: 'Auto lock bottom',
    size: 'autoHook',
    more: [
        // Pacdora calls these B1 (the hook), BT, BY1, BR1, BX2, BX1, BT2 and BR.
        { key: 'autoAngle', label: 'Hook side angle' },
        { key: 'autoStep', label: 'Hook step' },
        { key: 'autoRadius', label: 'Hook radius' },
        { key: 'autoTabGap', label: 'Glue tab side gap' },
        { key: 'autoTabRadius', label: 'Glue tab radius' },
        { key: 'autoGap', label: 'Wall corner gap' },
        { key: 'autoSideAngle', label: 'Side flap angle' },
        { key: 'autoRelief', label: 'Corner relief' },
    ],
};

const MAILER_GROUPS: FlapGroup[] = [
    { key: 'mailerCorner', label: 'Corner flap', size: 'mailerCorner', more: [
        { key: 'mailerCornerSetback', label: 'Corner setback' }, { key: 'mailerCornerRadius', label: 'Corner relief' },
    ] },
    { key: 'mailerLockCount', label: 'Locking tabs', size: 'mailerLockCount', more: [
        { key: 'mailerSlotLength', label: 'Slot length' }, { key: 'mailerSlotPitch', label: 'Slot spacing' },
        { key: 'mailerSlotWidth', label: 'Slot width' }, { key: 'mailerSlotOffset', label: 'Slot offset from crease', readOnly: true },
        { key: 'mailerTabDepth', label: 'Tab depth' }, { key: 'mailerTabClearance', label: 'Tab clearance' },
    ] },
    { key: 'mailerInner', label: 'Inner side flap', size: 'mailerInner', more: [
        { key: 'mailerInnerBody', label: 'Flap width before tabs', readOnly: true }, { key: 'mailerInnerSetback', label: 'End setback' },
    ] },
    { key: 'mailerLidSide', label: 'Lid side flap', size: 'mailerLidSide', more: [
        { key: 'mailerLidAngle', label: 'Angle on all four cuts' }, { key: 'mailerLidRadius', label: 'Corner radius' }, { key: 'mailerLidRelief', label: 'Root setback' },
    ] },
    { key: 'mailerFront', label: 'Front flap', size: 'mailerFront', more: [
        { key: 'mailerFrontRadius', label: 'Corner radius' }, { key: 'mailerFrontChamfer', label: 'Corner chamfer' },
    ] },
    { key: 'bleed', label: 'Bleed', size: 'bleed', more: [] },
];

const TUCK_KEYS: FlapKey[] = [
    ...['glue', 'glueAngle', 'tuck', 'tuckAngle', 'tuckRadius', 'tuckGap', 'lock', 'lockOffset', 'lockNotch', 'lockRadius'],
    ...['dust', 'dustAngle', 'dustRadius', 'dustGap', 'dustFoot', 'dustShoulderWidth', 'dustShoulderHeight'],
    ...['dustLidGap', 'dustLidTop', 'dustLidFoot', 'dustRelief', 'dustOffset', 'bleed', 'hangTab', 'hangHoleWidth', 'hangHoleHeight'],
    ...['autoHook', 'autoAngle', 'autoStep', 'autoRadius', 'autoTabGap', 'autoTabRadius', 'autoGap', 'autoSideAngle', 'autoRelief'],
    ...['slot', 'slotRadius', 'foldOffset', 'flapMain', 'flapSide', 'flapSideBottom', 'lidDepth', 'lidFlap', 'cornerFlap'],
    ...['tab', 'tabAngle', 'tabRadius', 'thumbWidth', 'thumbDepth', 'foldAngle'],
    ...['roof', 'ridge', 'ridgeTab', 'roofGlue', 'closure', 'closureAngle', 'closureRadius'],
    ...['houseReinforcement', 'houseGableTab', 'houseRibbonSlot', 'houseRibbonLength', 'houseRibbonOffset', 'houseRibbonRadius'],
    ...['autoGiftRun', 'autoGiftTaper', 'autoGiftStep', 'autoGiftTipRadius', 'autoGiftInset', 'autoGiftDiagonal', 'autoGiftSide', 'autoGiftClearance', 'autoGiftHandleInset'],
    ...['buckleGlueEnd', 'buckleStep', 'buckleSideDepth', 'buckleTaper', 'buckleRadius', 'buckleRootRadius', 'buckleRelief', 'buckleHandleWidth', 'buckleHandleDepth', 'buckleHandleOffset', 'buckleTopRadius', 'buckleSlotRadius', 'buckleLock', 'buckleHandle'],
    ...['houseGlueEnd', 'houseLockStep', 'houseLockTaper', 'houseLockInset', 'houseSideTaper', 'houseLockClearance', 'houseLockRadius', 'houseLockRelief', 'houseTabTip', 'houseSlotLength', 'houseSlotDepth', 'houseTabAngle', 'houseTabDepth'],
    ...['topFront', 'topSide', 'notchDepth', 'sideTab', 'sideTabReach', 'sideTabRadius', 'tongueRadius'],
    ...['lidInnerWall', 'lidCornerFlap', 'innerRelief', 'partGap', 'shoulder', 'endFlap', 'lidEndFlap'],
    ...['gableHeight', 'cordSpacing', 'cordRadius', 'notchWidth', 'lockGap', 'lockSpacing'],
    ...['lidTab', 'lidTabWidth', 'lidTabRadius', 'liner', 'wing', 'wingNotch', 'wingRadius', 'innerWall', 'innerChamfer', 'platform', 'legAngle'],
    ...['pocketDepth', 'pocketDepthRight', 'relief', 'wallRadius', 'holeSize', 'slotWidth'],
    'ampouleSlots',
] as FlapKey[];
const TRAY_GROUPS: FlapGroup[] = [{ key: 'trayFlap', label: 'Tray flaps', size: 'trayFlap', more: [] }, { key: 'trayRim', label: 'Inner side rim', size: 'trayRim', more: [] }, { key: 'trayInnerInset', label: 'Inner side inset', size: 'trayInnerInset', more: [] }, { key: 'trayFoldOffset', label: 'Fold-line offset', size: 'trayFoldOffset', more: [] }, { key: 'bleed', label: 'Bleed', size: 'bleed', more: [] }];
// Pacdora 110080 measured from its free DXF: glue, side strip, lid wall,
// arched flap, mortise slot, bottom, round lock, bleed. Every field moves
// the dieline (verified in tuckRoundLock110080.test.ts).
const ROUND_LOCK_GROUPS: FlapGroup[] = [
    { key: 'roundLockGlue', label: 'Glue flap width', size: 'roundLockGlue', more: [{ key: 'roundLockSide', label: 'Side strip width' }] },
    { key: 'roundLockLidWall', label: 'Lid wall height', size: 'roundLockLidWall', more: [{ key: 'roundLockArch', label: 'Arched flap (straight part)' }, { key: 'roundLockRise', label: 'Arch rise' }] },
    { key: 'roundLockSlotWidth', label: 'Mortise slot width', size: 'roundLockSlotWidth', more: [{ key: 'roundLockSlotHeight', label: 'Mortise slot height' }] },
    { key: 'roundLockRadius', label: 'Round lock radius', size: 'roundLockRadius', more: [{ key: 'roundLockNeck', label: 'Round lock neck width' }] },
    { key: 'roundLockBottom', label: 'Bottom flap length', size: 'roundLockBottom', more: [] },
    { key: 'bleed', label: 'Bleed', size: 'bleed', more: [] },
];
// Pacdora 157080 shows no flap controls; these local fields mirror the DXF
// defaults and every one moves the dieline (verified in tests).
const RENOVATE_GROUPS: FlapGroup[] = [
    { key: 'renovateWing', label: 'Wing flaps', size: 'renovateWing', more: [] },
    { key: 'renovateLid', label: 'Lid panel', size: 'renovateLid', more: [{ key: 'renovateTip', label: 'Tip flap' }] },
    { key: 'renovateSleeve', label: 'Sleeve band', size: 'renovateSleeve', more: [{ key: 'renovateGlue', label: 'Sleeve glue flap' }] },
    { key: 'partGap', label: 'Sleeve-to-box spacing', size: 'partGap', more: [] },
    { key: 'bleed', label: 'Bleed', size: 'bleed', more: [] },
];
// Pacdora 150083 Details fields mirror the measured DXF flaps; every field
// moves the dieline (verified in flipTopRectangle150083.test.ts).
const FLIP_RECTANGLE_GROUPS: FlapGroup[] = [
    { key: 'cornerFlap', label: 'Corner gusset reach', size: 'cornerFlap', more: [{ key: 'cornerRadius', label: 'Corner radius' }] },
    { key: 'lidFlap', label: 'Lid side wall', size: 'lidFlap', more: [{ key: 'innerWall', label: 'Lid return flap' }, { key: 'slotLength', label: 'Lock tab length' }] },
    { key: 'tuck', label: 'Front tuck flap', size: 'tuck', more: [{ key: 'wing', label: 'Tuck wing width' }] },
    { key: 'bleed', label: 'Bleed', size: 'bleed', more: [] },
];
const SLEEVE_GROUPS: FlapGroup[] = [{ key: 'sleeveGlue', label: 'Glue flap', size: 'sleeveGlue', more: [{ key: 'sleeveGT', label: 'GT angle' }] }, { key: 'sleeveThumb', label: 'Thumb cut', size: 'sleeveThumb', more: [{ key: 'sleeveThumbOffset', label: 'Distance to crease' }] }, { key: 'bleed', label: 'Bleed', size: 'bleed', more: [] }];
const fefcoReference = (codes: string[]): FlapField[] => codes.map((code) => ({ key: `fefco${code}` as FlapKey, label: `${code} (reference)`, readOnly: true }));
const FEFCO_GROUPS: FlapGroup[] = [
    { key: 'fefcoGlue', label: 'Glue flap', size: 'fefcoGlue', more: fefcoReference(['GT']) },
    { key: 'fefcoSnap', label: 'Snap-lock bottom', size: 'fefcoSnap', more: fefcoReference(['S1', 'K3', 'MT', 'MR', 'MR1', 'BR', 'RY']) },
    { key: 'fefcoHandle', label: 'Handle flap', size: 'fefcoHandle', more: fefcoReference(['HR', 'SW', 'SD', 'SP', 'HT', 'R1', 'R']) },
    { key: 'fefcoSlot', label: 'Handle mating side flaps', size: 'fefcoSlot', more: fefcoReference(['HR1', 'HX']) },
    { key: 'fefcoOffset', label: 'Offset', size: 'fefcoOffset', more: [] },
    { key: 'bleed', label: 'Bleed', size: 'bleed', more: [] },
];
const TELESCOPE_GROUPS: FlapGroup[] = [{ key: 'telescopeFit', label: 'Lid fit allowance', size: 'telescopeFit', more: [] }, { key: 'telescopeTrayCorner', label: 'Tray corner flap', size: 'telescopeTrayCorner', more: [] }, { key: 'telescopeLidCorner', label: 'Lid corner flap', size: 'telescopeLidCorner', more: [] }, { key: 'telescopeShared', label: 'Shared tray allowance', size: 'telescopeShared', more: [] }, { key: 'telescopeLidHeight', label: 'Lid height', size: 'telescopeLidHeight', more: [] }, { key: 'telescopeFoldOffset', label: 'Fold-line offset', size: 'telescopeFoldOffset', more: [] }, { key: 'telescopeSpacing', label: 'Part spacing', size: 'telescopeSpacing', more: [] }, { key: 'bleed', label: 'Bleed', size: 'bleed', more: [] }];
const FLAP_KEYS: FlapKey[] = [...new Set([...TUCK_KEYS, ...MAILER_GROUPS.flatMap((g) => [g.size, ...g.more.map((f) => f.key)]), ...TRAY_GROUPS.map((g) => g.size), ...SLEEVE_GROUPS.flatMap((g) => [g.size, ...g.more.map((f) => f.key)]), ...FEFCO_GROUPS.map((g) => g.size), ...TELESCOPE_GROUPS.map((g) => g.size)])];

const ANGLES: FlapKey[] = ['glueAngle', 'dustAngle', 'tuckAngle', 'autoAngle', 'autoSideAngle', 'tabAngle', 'foldAngle', 'closureAngle', 'legAngle', 'backAngle', 'linerAngle', 'linerEndAngle', 'mailerLidAngle', 'sleeveGT', 'fefcoCornerAngle', 'houseLockTaper', 'houseSideTaper', 'houseTabAngle', 'treeLidGlueAngle'];
/** A number of things, the same in any unit. */
export const isCount = (key: FlapKey) => key === 'mailerLockCount' || key === 'lockCount' || key === 'ampouleSlots' || key === 'polygonSides' || constructionCount(key);

/** Angles are in degrees whatever the box's unit. */
export const isAngle = (key: FlapKey) => ANGLES.includes(key) || constructionAngle(key) || key === 'buckleTaper';

/** Radii are marked R on the dieline. */
export const isRadius = (key: FlapKey) => key.endsWith('Radius') || key === 'dustRelief';

/**
 * The auto bottom carton is a reverse tuck carton with an auto lock bottom (Pacdora 10501002): it is
 * drawn as one, with the same flap sizes.
 */
export const asTuckEnd = (params: BoxParams): BoxParams =>
    params.style === 'tuck-snap-lock' ? { ...params, style: 'reverse-tuck', options: { window: !!params.options?.window, bottom: 'snap-lock' }, flapSizes: { standard: true, ...params.flapSizes } }
        : params.style === 'back-open-auto-lock' ? { ...params, options: { ...params.options, bottom: 'auto-lock', hangTab: false } }
        : params.style === 'auto-bottom' ? { ...params, style: 'reverse-tuck', options: { ...params.options, bottom: 'auto-lock', hangTab: false } }
        : params.style === 'macaron' ? { ...params, options: { ...params.options, window: true }, flapSizes: { ...params.flapSizes, standard: true } }
        : params;

const isTuckEnd = (params: Pick<BoxParams, 'style'>) => ['reverse-tuck', 'straight-tuck', 'auto-bottom', 'macaron', 'tuck-snap-lock', 'back-open-auto-lock'].includes(params.style);

/** The flaps that can be set on this box; empty when none can. */
export function flapGroups(params: BoxParams | null | undefined): FlapGroup[] {
    if (!params) return [];
    // Keep exposing the legacy names only for saved designs which actually contain them.
    // New RSC/HSC/FOL boxes share the Pacdora slotted-box measurements in flapSpecs.ts.
    if (params.style === 'rsc' && ['rscMain', 'rscSide', 'rscShared', 'rscFold'].some((key) => params.flapSizes?.[key as FlapKey] !== undefined)) return RSC_GROUPS;
    if (params.style === 'pillow') return PILLOW_GROUPS;
    if (params.style === 'shopping-bag') return BAG_GROUPS;
    if (params.style === 'mailer') return MAILER_GROUPS;
    if (params.style === 'tray') return TRAY_GROUPS;
    if (params.style === 'sleeve') return SLEEVE_GROUPS;
    if (params.style === 'tuck-snap-lock') return TUCK_SNAP_LOCK_GROUPS;
    if (params.style === 'tuck-round-lock') return ROUND_LOCK_GROUPS;
    if (params.style === 'flip-top-renovate') return RENOVATE_GROUPS;
    if (params.style === 'flip-top-rectangle-150083') return FLIP_RECTANGLE_GROUPS;
    if (params.style === 'fefco-0217') return FEFCO_GROUPS;
    if (params.style === 'fefco-0300') return TELESCOPE_GROUPS;
    if (params.style === 'fefco-0331') return TELESCOPE_GROUPS.filter((group) => group.key !== 'telescopeFit');
    if (!isTuckEnd(params)) return flapSpec(params)?.groups(params) ?? constructionGroups(params);
    const { bottom, hangTab } = asTuckEnd(params).options ?? {};
    if (params.style === 'macaron') return MACARON_GROUPS;
    if (!hangTab && bottom !== 'auto-lock') return GROUPS;
    return [...GROUPS.slice(0, -1), ...(hangTab ? [HANG_GROUP] : []), ...(bottom === 'auto-lock' ? [AUTO_LOCK_GROUP] : []), ...GROUPS.slice(-1)];
}

/** A size's full name on this box, e.g. "Tuck flap: Corner radius". */
export function flapLabel(params: BoxParams, key: FlapKey): string {
    const group = flapGroups(params).find((g) => g.size === key || g.more.some((f) => f.key === key));
    if (!group) return '';
    return group.size === key ? group.label : `${group.label}: ${group.more.find((f) => f.key === key)!.label}`;
}

/** Pacdora 100010 at 120 × 60 × 160 mm: shares of the width, up to these sizes (mm). */
const STANDARD = { width: 60, glue: 16, tuck: 15, dust: 38, radius: 8, lock: 8, glueAngle: 15, dustAngle: 13, dustRadius: 9 } as const;

/** Pacdora's dust flap: its small features (mm). They shrink on a small flap. */
const DUST = {
    ...{ dustGap: AUTO_LOCK_TOP.dustGap, dustFoot: 6, dustShoulderWidth: 3, dustShoulderHeight: 3 },
    ...{ dustLidGap: 3.5, dustLidTop: 4.5, dustLidFoot: 3.5, dustRelief: 0.65, dustOffset: AUTO_LOCK_TOP.lidRaise },
};
type DustFeatures = Record<keyof typeof DUST, number>;

/** Pacdora 10263003 at 60 × 60 × 180 mm: its own tuck and dust flap sizes. */
function macaronFlaps({ L, W }: { L: number; W: number }): Partial<Flaps> {
    const share = W / 60;
    const tuck = clamp(13 * share, 8, 15);
    const dust = Math.min(STANDARD.dust * share, L / 2);
    return { glue: clamp(13 * share, 8, 16), tuck, tuckRadius: Math.min(7, tuck * 0.55), lock: Math.min(STANDARD.lock, L * 0.1), dust, dustFoot: Math.min(DUST.dustFoot, (dust * 4) / 30) };
}

const DEG = Math.PI / 180;
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/**
 * Pacdora 156004 Details defaults by box size, derived from the
 * signed-in DXFs at 97.5x61.2x49.2 / 162.5x102x82 (standard) /
 * 243.75x153x123 (paper t=0.5): tuck 17/28/41 is the tab tip to the
 * notch foot (lid edge 15/26/39 + 2) and follows ceil(D/3); dust,
 * snap and glue are the reference lengths at each flap, scaled from
 * the standard 22/15/15 with min/max clamps (13/22/33, 9/15/20,
 * 10/15/20). The tuck tab corner radius is 5/9/13 in the DXFs.
 * Between/beyond the measured sizes these are the fitted formulas,
 * not further Pacdora readings.
 */
export function tuckSnapLock156004Defaults(L: number, W: number, D: number) {
    return {
        tuck: clamp(Math.ceil(D / 3), 10, 45),
        dust: clamp(Math.round((22 * D) / 82), 8, 36),
        lock: clamp(Math.round((15 * L) / 162.5), 8, 20),
        glue: clamp(Math.round((15 * W) / 102), 10, 20),
        tuckRadius: clamp(Math.floor((9 * L) / 162.5), 4, 13),
        lockRadius: clamp(Math.floor((9 * L) / 162.5), 6, 10),
    };
}

/** The dust flap's small features (mm) when none is set, on a flap `dust` long. */
function dustFeatures(params: BoxParams, dust: number): DustFeatures {
    const { L, W, D } = dims(params);
    if (params.style === 'back-open-auto-lock') {
        return { ...DUST, dustFoot: backOpen106010Flaps(L, W, D).dustFoot };
    }
    // Behind a hang tab the tuck curls in close to the dust flaps' feet: they stand further off.
    const hang = params.options?.hangTab ? { dustGap: 1.5 } : {};
    if (params.flapSizes?.standard || params.options?.bottom === 'auto-lock' || params.style === 'barbie-gift') {
        const k = Math.min(1, dust / 14, W / 20);
        const small = Object.fromEntries(Object.entries(DUST).map(([key, v]) => [key, v * k])) as DustFeatures;
        return { ...small, dustGap: DUST.dustGap, dustOffset: DUST.dustOffset, ...hang };
    }
    // pacdoraDustFlap's proportions.
    const step = Math.min(3, dust * 0.1);
    const shoulder = Math.min(step, W * 0.06);
    return {
        ...{ dustGap: 0, dustFoot: step, dustShoulderWidth: shoulder, dustShoulderHeight: shoulder },
        ...{ dustLidGap: Math.min(2, W * 0.04), dustLidTop: Math.min(4.5, W * 0.08), dustLidFoot: Math.min(3.5, dust * 0.12), dustRelief: 0, dustOffset: 0 },
        ...hang,
    };
}

type TrayKey = Extract<FlapKey, `tray${string}` | `pizza${string}` | `drawer${string}` | `gable${string}`>;
export type Flaps = Record<FlapKey, number>;
export type FlapLimits = Record<FlapKey, { min: number; max: number }>;

/** A tuck carton's sizes (mm, degrees) when none is set, but for the dust flap's small features. */
function defaults(params: BoxParams): Partial<Flaps> {
    const { L, W, D } = dims(params);
    if (params.options?.cosmeticsJar) return {
        glue: 13, glueAngle: 15, tuck: 11, lock: 6, tuckRadius: 6, tuckAngle: 0,
        tuckGap: 0.5, lockOffset: 0.75, lockNotch: 0.5, lockRadius: 0.5,
        dust: L / 2, dustRadius: 7, dustAngle: 13, bleed: 3,
    };
    if (params.style === 'back-open-auto-lock') {
        // 106010 sizes from its three size DXFs (min/max table); bleed
        // 3 on paper, 5 on corrugated, at every measured size.
        return {
            ...backOpen106010Flaps(L, W, D),
            glueAngle: STANDARD.glueAngle, tuckAngle: 0, tuckGap: TUCK_INSET,
            lockOffset: AUTO_LOCK_TOP.drop, lockNotch: AUTO_LOCK_TOP.nick, lockRadius: 0.5,
            dustAngle: STANDARD.dustAngle,
            bleed: params.measuredEditorStock?.startsWith('corrugated-') ? 5 : 3,
        };
    }
    const pacdora = params.flapSizes?.standard || params.options?.bottom === 'auto-lock' || params.style === 'barbie-gift';
    if (pacdora) {
        // The auto lock bottom box was measured crease to crease on the sheet (AUTO_LOCK_TOP).
        const share = W / (params.options?.bottom === 'auto-lock' ? 60.6 : STANDARD.width);
        const tuck = Math.min(clamp(STANDARD.tuck * share, 8, 15), D / 2);
        const dust = Math.min(STANDARD.dust * share, L * 0.45);
        // Without flap sizes the auto lock box's dust flap steps in 10 mm at any height (autoLockDustFlap).
        const k = Math.min(1, dust / 14, W / 20);
        const own = params.flapSizes?.standard ? null : { dustAngle: Math.atan((6.7 * k) / (dust - 9 * k)) / DEG, dustRadius: Math.min(9 * k, dust * 0.3) };
        return {
            glue: clamp(STANDARD.glue * share, 8, 16),
            glueAngle: STANDARD.glueAngle,
            tuck,
            tuckRadius: Math.min(STANDARD.radius, tuck * 0.55),
            tuckAngle: 0,
            tuckGap: TUCK_INSET,
            lock: Math.min(STANDARD.lock, L * 0.08),
            lockOffset: AUTO_LOCK_TOP.drop,
            lockNotch: AUTO_LOCK_TOP.nick,
            lockRadius: 0.5,
            dust,
            dustAngle: STANDARD.dustAngle,
            dustRadius: STANDARD.dustRadius,
            ...own,
            bleed: params.straightTuck102600 || (params.reverseTuck100010 && params.thickness >= 1) ? 5 : 3,
        };
    }
    // The shapes of styles/tuck.ts without flap sizes, read as the same fields.
    const glue = clamp(W * 0.3, 8, 14);
    const tuck = Math.min(clamp(W * 0.35, 8, 25), D / 2);
    const dust = Math.min(L * 0.45, W * 0.9) * 0.85;
    const radius = Math.min(10, dust * 0.3);
    const step = Math.min(3, dust * 0.1);
    const slope = Math.min(W * 0.28, dust * 0.42) - radius - Math.min(step, W * 0.06);
    return {
        glue,
        glueAngle: Math.atan(Math.min(glue * 0.25, D / 8) / glue) / DEG,
        tuck: tuck + TUCK_DROP,
        tuckAngle: 0,
        tuckGap: TUCK_INSET,
        tuckRadius: Math.min(11, tuck * 0.7),
        lock: Math.min(6, L * 0.07),
        lockOffset: TUCK_DROP,
        lockNotch: TUCK_NICK,
        lockRadius: TUCK_DROP * 0.7,
        dust,
        dustAngle: Math.max(0, Math.atan(slope / (dust - radius - 2 * step)) / DEG),
        dustRadius: radius,
        bleed: 3,
    };
}

function resolve(asked: BoxParams): { flaps: Flaps; limits: FlapLimits } {
    const params = asTuckEnd(asked);
    { const { L, W, D, t } = dims(params);
    if (params.style === 'rsc' && ['rscMain', 'rscSide', 'rscShared', 'rscFold'].some((key) => params.flapSizes?.[key as FlapKey] !== undefined)) {
        const base = defaults(params) as Flaps;
        const flaps = { ...base, ...dustFeatures(params, base.dust) } as Flaps;
        const limits = {} as FlapLimits;
        for (const key of FLAP_KEYS) limits[key] = { min: 0, max: 10000 };
        const takeRsc = (key: FlapKey, fallback: number, max: number) => {
            const min = key === 'rscFold' ? 0 : Math.min(1, max);
            limits[key] = { min, max };
            const value = params.flapSizes?.[key];
            flaps[key] = clamp(value === undefined || !Number.isFinite(value) ? fallback : toMm(value, params.unit), min, max);
        };
        takeRsc('glue', clamp(Math.min(W, D) * 0.35, 25, 45), Math.min(W, D));
        takeRsc('rscFold', Math.min(2 * (t / 3), D / 8), D / 8);
        takeRsc('rscMain', W / 2 + t / 3, W);
        takeRsc('rscSide', Math.min(flaps.rscFold + flaps.rscMain, Math.max(L / 2 - 1, 10)), L / 2);
        takeRsc('rscShared', Math.min(Math.max(t, 0.5), W / 8, L / 8), Math.min(W / 8, L / 8));
        return { flaps, limits };
    }
    }
    const set = params.flapSizes ?? {};
    const flaps = {} as Flaps;
    const limits = {} as FlapLimits;
    const given = (key: FlapKey): number | undefined => {
        const v = Number(set[key]);
        return set[key] === undefined || set[key] === null || !Number.isFinite(v) ? undefined : isAngle(key) || key === 'ampouleSlots' || key === 'polygonSides' ? v : toMm(v, params.unit);
    };
    const fluteBleed = params.flapSizes?.standard && (params.style === 'cube' || params.style === 'buttonhole-ampoule' ||
        params.style === 'barbie-gift') && dims(params).t >= 1;
    const spec = flapSpec(params);
    if (spec) {
        // Until something is set the box keeps its own sizes to the last digit, whatever the limits say.
        const untouched = !flapsChanged(params);
        spec.solve(params, (key, base, min, max) => {
            if (key === 'bleed' && fluteBleed) base = 5;
            const top = Math.max(min, max);
            const v = untouched ? base : clamp(given(key) ?? base, min, top);
            limits[key] = { min: Math.min(min, v), max: Math.max(top, v) };
            return (flaps[key] = v);
        });
        return { flaps, limits };
    }
    const base = {} as Flaps;
    const takeFrom: TakeFlap = (key, from, min, max) => {
        const top = Math.max(min, max);
        limits[key] = { min, max: top };
        return (flaps[key] = clamp(given(key) ?? from, min, top));
    };
    const take = (key: FlapKey, min: number, max: number) => takeFrom(key, base[key], min, max);
    const { L, W, D } = dims(params);
    const own = params.style === 'macaron' ? macaronFlaps({ L, W }) : {};
    Object.assign(base, defaults(params), own);
    if (asked.style === 'tuck-snap-lock') {
        // Pacdora 156004 Details follow the box size (standard
        // 162.5x102x82: glue 15, tuck 28, dust 22, snap 15);
        // bleed paper 3 / corrugated 5 (below).
        Object.assign(base, {
            ...tuckSnapLock156004Defaults(L, W, D),
            glueAngle: 0, tuckAngle: 0, tuckGap: 0.5,
            lockOffset: 1, lockNotch: 2, dustRadius: 0, dustAngle: 0,
        });
    }
    const lotion = params.options?.bodyLotion ? lotion10001029Row(params) : undefined;
    if (lotion) base.bleed = lotion.bleedMm;
    const party = params.options?.partyFavor ? party112030Profile(params) : undefined;
    if (party) Object.assign(base, { glue: 25, glueAngle: 15, bleed: party.bleedMm });
    const arc = params.options?.arcOverlap ? arc109020Profile(params) : undefined;
    if (arc) base.bleed = arc.bleedMm;
    const snap = params.snapLock102010 ? snap102010Profile(params) : undefined;
    const auto = params.autoLock105014 ? autoLockProfile(params) : undefined;
    const gift = params.style === 'straight-tuck' ? gift102610Profile(params) : undefined;
    const lock = snap ?? auto ?? gift;
    if (lock) Object.assign(base, {
        glue: 16, glueAngle: 15, tuck: 15, tuckRadius: 8, tuckAngle: 0, tuckGap: lock.t,
        lock: 8, lockOffset: round(75.6 - lock.scores[snap ? 0 : gift ? 8 : 16][1], 4), lockRadius: lock.t, lockNotch: gift?.nick ?? Math.round(lock.t * 20) / 20,
        dust: 38, dustRadius: 9, bleed: lock.bleedMm,
    });
    const tray = params.options?.doubleTray && params.options.window ? window100242Profile(params) : undefined;
    if (tray) Object.assign(base, {
        // 100242 has folding ears on a 20 mm tongue. Its lid score stops
        // one caliper beyond each pin instead of using a standard tuck.
        glue: 16, glueAngle: 15, tuck: 20, tuckRadius: tray.earRadius, tuckAngle: 0, tuckGap: 0,
        lock: 20, lockOffset: tray.t, lockRadius: tray.t, lockNotch: 0,
        dust: 36, dustAngle: 45, dustRadius: 0, bleed: tray.bleedMm,
    });
    const hanging = params.options?.hangTab && params.options.window ? hangingProfile(params) : undefined;
    if (hanging) Object.assign(base, {
        // 100025. Both 13 mm tongues are scored 8 mm in from each edge.
        glue: 16, tuck: 13, tuckRadius: 7, lock: 8, tuckGap: hanging.t,
        lockOffset: 1.5 * hanging.t, lockNotch: hanging.t, lockRadius: hanging.t,
        dust: 40, dustRadius: 10, bleed: hanging.bleedMm,
    });
    if (params.frontTab151120 && params.style === 'flip-top' && params.measuredEditorStock?.startsWith('corrugated-')) base.bleed = 5;
    // 156004: bleed 3 paper / 5 corrugated unless the customer set it.
    if (asked.style === 'tuck-snap-lock' && given('bleed') === undefined) {
        base.bleed = (asked.measuredEditorStock ? asked.measuredEditorStock.startsWith('corrugated-') : dims(asked).t > 0.8) ? 5 : 3;
    }
    if (fluteBleed || (params.style === 'macaron' && params.flapSizes?.standard &&
        params.measuredEditorStock?.startsWith('corrugated-'))) base.bleed = 5;

    for (const key of ['rscMain', 'rscSide', 'rscShared', 'rscFold'] as Exclude<FlapKey, TrayKey>[]) { flaps[key] = 0; limits[key] = { min: 0, max: 0 }; }
    // Glued inside the side wall next to it.
    take('glue', Math.min(6, W * 0.3), Math.min(40, W - 2));
    take('glueAngle', 0, Math.min(45, Math.atan((D * 0.4) / flaps.glue) / DEG));
    // A tuck longer than this does not swing in past the wall it goes behind.
    // 156004's tuck follows ceil(D/3) (41 at 243.75x153x123), past the generic cap.
    const snapLock = asked.style === 'tuck-snap-lock';
    take('tuck', Math.min(6, D * 0.3), snapLock ? clamp(D * 0.6, 20, 50) : Math.min(40, W * 0.6, D / 2 + 0.5));
    take('lock', Math.min(2, L * 0.05), snapLock ? clamp(L * 0.15, 12, 25) : Math.min(20, L * 0.2));
    // The cut makes a small step down to the crease; the notch at its end runs on into the lid.
    take('lockOffset', Math.min(0.2, flaps.tuck * 0.05), lock ? 3 : Math.min(3, flaps.tuck * 0.18, W * 0.15));
    take('lockNotch', 0, Math.min(5, W * 0.1));
    take('tuckGap', 0, Math.min(5, L * 0.05, Math.max(0, flaps.lock - 1)));
    take('lockRadius', 0, lock ? flaps.lockOffset : Math.min(flaps.lockOffset, (flaps.lock - flaps.tuckGap) * 0.5));
    const tuckSide = flaps.tuck - flaps.lockOffset;
    take('tuckAngle', 0, Math.min(45, Math.atan((L * 0.25) / tuckSide) / DEG));
    const tuckEdge = L - 2 * (flaps.tuckGap + tuckSide * Math.tan(flaps.tuckAngle * DEG));
    take('tuckRadius', 0, Math.min(tuckSide * 0.7, tuckEdge * 0.44));
    // The two dust flaps lie in one plane: they may not reach past the middle.
    take('dust', Math.min(8, L * 0.2), Math.min(120, L / 2 - (hanging || params.options?.cosmeticsJar || params.style === 'macaron' ? 0 : 0.5)));
    Object.assign(base, dustFeatures(params, flaps.dust), own.dustFoot === undefined ? {} : { dustFoot: own.dustFoot });
    if (hanging) Object.assign(base, { dustGap: 2 * hanging.t, dustOffset: hanging.t, dustLidGap: 3 + hanging.t, dustLidFoot: 3, dustLidTop: 3 + hanging.t });
    if (auto) Object.assign(base, {
        dustGap: round(auto.scores[6][0] - auto.scores[5][2], 4), dustOffset: round(auto.scores[5][1] - auto.scores[16][1], 4),
        dustFoot: 6, dustShoulderWidth: 3, dustShoulderHeight: 3, dustLidGap: 3 + auto.t,
        dustLidFoot: 3 + auto.t, dustLidTop: (auto.t === 3 ? 5 : 4) + auto.t,
    });
    if (gift) Object.assign(base, {
        dustGap: round(gift.scores[2][0] - gift.scores[1][0], 4),
        dustOffset: round(gift.scores[2][1] - gift.scores[8][1], 4), dustRelief: gift.relief,
        dustLidGap: 3 + gift.nick, dustLidFoot: 3 + gift.nick, dustLidTop: (gift.t === 3 ? 5 : 4) + gift.nick,
    });
    if (tray) Object.assign(base, {
        dustGap: 0, dustFoot: 0, dustShoulderWidth: 0, dustShoulderHeight: 0,
        dustLidGap: tray.dustInset, dustLidFoot: tray.dustInset, dustLidTop: tray.dustTopInset,
        dustRelief: tray.dustRelief, dustOffset: tray.scores[8][1] - tray.scores[1][1],
    });
    if (params.options?.cosmeticsJar) Object.assign(base, {
        dustGap: 0.3, dustFoot: 4, dustShoulderWidth: 3, dustShoulderHeight: 3,
        dustLidGap: 3.5, dustLidTop: 4.5, dustLidFoot: 3.5, dustRelief: 0.65, dustOffset: 0.5,
    });
    take('dustGap', 0, Math.min(10, W * 0.15));
    take('dustFoot', 0, Math.min(40, flaps.dust * 0.45));
    take('dustShoulderWidth', 0, Math.min(15, W * 0.15));
    take('dustShoulderHeight', 0, Math.min(15, flaps.dust * 0.25));
    take('dustLidGap', 0, Math.min(15, W * 0.2));
    take('dustLidTop', 0, Math.min(20, W * 0.25));
    take('dustLidFoot', 0, Math.min(40, flaps.dust * 0.6));
    take('dustRelief', 0, Math.min(3, flaps.dustLidGap / 2));
    take('dustOffset', 0, 2);
    // The slope starts above the shoulder and leaves a free edge between the two sides.
    const rise = flaps.dust - flaps.dustFoot - flaps.dustShoulderHeight;
    const across = W - flaps.dustGap - flaps.dustShoulderWidth - Math.max(flaps.dustLidGap, flaps.dustLidTop);
    take('dustAngle', 0, Math.min(tray ? 45 : 35, Math.atan(Math.max(0, across - 6) / rise) / DEG));
    take('dustRadius', 0, Math.min(flaps.dust * 0.45, (across - rise * Math.tan(flaps.dustAngle * DEG)) * 0.45));
    take('bleed', 0, 10);
    if (params.options?.hangTab) {
        const tab = takeFrom('hangTab', hanging ? 40 : clamp(D * 0.3, 25, 50), 15, Math.max(50, Math.min(90, D * 0.6)));
        takeFrom('hangHoleWidth', hanging ? 30 : Math.min(L * 0.4, 32), 6, L - 12);
        takeFrom('hangHoleHeight', hanging ? 9 : 8, 3, Math.min(tab - 8, 40));
    }
    if (params.options?.bottom === 'auto-lock') autoLockSizes(params, takeFrom, auto && auto.scores[0][2] - auto.scores[16][0]);
    const cream = params.options?.buttonholeFaceCream && cream10201103Profile(params);
    if (cream) {
        // These measurements belong to the selected profile. Keep the
        // catalogue's legacy flap values intact for the parametric path.
        const measured = { ...cream.tooling, lockRadius: cream.t, bleed: given('bleed') === undefined ? cream.bleedMm : flaps.bleed };
        for (const key of Object.keys(measured) as (keyof typeof measured)[]) {
            const value = measured[key];
            const limit = limits[key];
            limits[key] = limit ? { min: Math.min(limit.min, value), max: Math.max(limit.max, value) } : { min: value, max: value };
            flaps[key] = value;
        }
    }
    return { flaps, limits };
}

/** The auto lock bottom: a share of the width for how far it hooks, the rest as on Pacdora's sheet. */
function autoLockSizes(params: BoxParams, take: TakeFlap, gap: number = AUTO_LOCK.gap): void {
    const { L, W, D } = dims(params);
    const A = AUTO_LOCK;
    const own = params.style === 'back-open-auto-lock' ? backOpen106010Flaps(L, W, D) : null;
    // The glue tab lies on the side flap: its edge is on that flap's 45 degree edge up to here.
    const hook = take('autoHook', own?.autoHook ?? W * (A.deep - 0.5), W * 0.12, W * 0.36);
    const step = take('autoStep', A.step, 0.5, Math.max(A.step, hook * 0.5));
    take('autoRadius', A.r, 0, Math.max(A.r, Math.min(20, (hook - step) * 0.8)));
    take('autoAngle', A.lean, 0, Math.min(15, Math.atan((L * 0.12) / (W / 2 + hook)) / DEG));
    take('autoTabGap', own?.autoTabGap ?? A.tabEdge, 0.5, Math.max(A.tabEdge, Math.min(8, W * 0.1)));
    take('autoTabRadius', A.r, 0, Math.max(A.r, Math.min(20, hook * 0.5)));
    take('autoGap', gap, 0, Math.min(2, W * 0.03));
    take('autoSideAngle', A.sideLean, 5, 30);
    take('autoRelief', own?.autoRelief ?? A.notch, 1.5, Math.max(A.notch, Math.min(12, W * 0.16)));
}

/** Every flap size of the box in mm (angles in degrees), kept within what the box can take. */
export const resolveFlaps = (params: BoxParams): Flaps => resolve(params).flaps;

/** The small sizes, under a millimetre as a rule, are shown to 0.01 mm. */
const FINE: FlapKey[] = ['tuckGap', 'lockOffset', 'lockNotch', 'lockRadius', 'dustGap', 'dustRelief', 'dustOffset', 'spineGap', 'relief', 'slotWidth', 'slotDepth', 'fefcoSecondLayerOffset', 'autoGap', 'foldOffset', 'slotRadius', 'secondOffset', 'tabStep', 'baseRadius', 'baseRaise', 'rootRadius', 'slitRadius', ...MAILER_GROUPS.flatMap((g) => [g.size, ...g.more.map((f) => f.key)])];
const places = (key: FlapKey, unit: BoxParams['unit']) => (isCount(key) ? 0 : isAngle(key) ? 1 : unit === 'in' ? 4 : FINE.includes(key) || key === 'autoGiftClearance' ? 2 : 1);

/** A size or angle as the editor shows it, in the box's unit. */
export const showFlap = (key: FlapKey, value: number, unit: BoxParams['unit']) => round(isAngle(key) || isCount(key) ? value : fromMm(value, unit), places(key, unit));

/** The box's sizes and their limits as the editor shows them, in the box's unit: those of its flapGroups. */
export function flapFields(params: BoxParams): Record<FlapKey, { value: number; min: number; max: number; unit: string }> {
    if (params.style === 'mailer') return mailerFlapFields(params) as Record<FlapKey, { value: number; min: number; max: number; unit: string }>;
    if (params.style === 'fefco-0300' || params.style === 'fefco-0331') {
        const vals = params.style === 'fefco-0331' ? fefco0331Values(params) : fefco0300Values(params), { D } = dims(params);
        return Object.fromEntries(Object.entries(vals).map(([key, value]) => {
            const k = key as FlapKey, max = k === 'telescopeTrayCorner' || k === 'telescopeLidCorner' ? D * (params.style === 'fefco-0331' ? 4 : 2) : k === 'telescopeLidHeight' ? D * 2 : k === 'telescopeSpacing' ? 100 : k === 'telescopeFit' ? 25 : k === 'bleed' ? 20 : 10;
            return [key, { value: showFlap(k, value, params.unit), min: showFlap(k, k === 'telescopeTrayCorner' || k === 'telescopeLidCorner' || k === 'telescopeLidHeight' ? 3 : 0, params.unit), max: showFlap(k, max, params.unit), unit: params.unit }];
        })) as Record<FlapKey, { value: number; min: number; max: number; unit: string }>;
    }
    if (params.style === 'fefco-0217') {
        const { L, W, D } = dims(params);
        const specs = { fefcoGlue: [Math.min(45, W * 0.3), 2, Math.min(60, W / 2)], fefcoSnap: [W * 0.2, 2, W / 2], fefcoHandle: [W / 2 + 0.5, 5, Math.min(L / 2, D)], fefcoSlot: [25, 3, Math.min(W / 2, D / 2)], fefcoOffset: [1.5, 0, 5], bleed: [5, 0, 10] } as const;
        const fields = Object.fromEntries(Object.entries(specs).map(([key, [fallback, min, max]]) => {
            const k = key as keyof typeof specs;
            const value = params.flapSizes?.[k];
            const mm = typeof value === 'number' && Number.isFinite(value) ? toMm(value, params.unit) : fallback;
            return [key, { value: showFlap(k, Math.max(min, Math.min(max, mm)), params.unit), min: showFlap(k, min, params.unit), max: showFlap(k, max, params.unit), unit: params.unit }];
        })) as Record<FlapKey, { value: number; min: number; max: number; unit: string }>;
        const reference = { fefcoGT: 15, fefcoS1: 0, fefcoK3: 29.5, fefcoMT: 0, fefcoMR: 8, fefcoMR1: 0, fefcoBR: 1, fefcoRY: 0.7, fefcoHR: 13, fefcoSW: 90, fefcoSD: 30, fefcoSP: 38, fefcoHT: 30, fefcoR1: 0.5, fefcoR: 1, fefcoHR1: 20, fefcoHX: 3 };
        for (const [key, mm] of Object.entries(reference)) {
            const value = round(fromMm(mm, params.unit), params.unit === 'in' ? 4 : 2);
            fields[key as FlapKey] = { value, min: value, max: value, unit: params.unit };
        }
        return fields;
    }
    if (params.style === 'tuck-round-lock') {
        const specs = tuckRoundLockFlapSpecs(params);
        const keys = {
            glue: 'roundLockGlue', side: 'roundLockSide', lidWall: 'roundLockLidWall',
            archStraight: 'roundLockArch', archRise: 'roundLockRise',
            slotWidth: 'roundLockSlotWidth', slotHeight: 'roundLockSlotHeight',
            bottom: 'roundLockBottom', lockRadius: 'roundLockRadius', lockNeck: 'roundLockNeck', bleed: 'bleed',
        } as const;
        return Object.fromEntries(Object.entries(specs).map(([name, [fallback, min, max]]) => {
            const k = keys[name as keyof typeof keys];
            const value = params.flapSizes?.[k];
            const mm = typeof value === 'number' && Number.isFinite(value) ? toMm(value, params.unit) : fallback;
            return [k, { value: showFlap(k, Math.max(min, Math.min(max, mm)), params.unit), min: showFlap(k, min, params.unit), max: showFlap(k, max, params.unit), unit: params.unit }];
        })) as Record<FlapKey, { value: number; min: number; max: number; unit: string }>;
    }
    if (params.style === 'flip-top-renovate') {
        const specs = renovateFlapSpecs(params);
        const keys = { wing: 'renovateWing', lid: 'renovateLid', tip: 'renovateTip', sleeveBand: 'renovateSleeve', sleeveGlue: 'renovateGlue', spacing: 'partGap', bleed: 'bleed' } as const;
        return Object.fromEntries(Object.entries(specs).map(([name, [fallback, min, max]]) => {
            const k = keys[name as keyof typeof keys];
            const value = params.flapSizes?.[k];
            const mm = typeof value === 'number' && Number.isFinite(value) ? toMm(value, params.unit) : fallback;
            return [k, { value: showFlap(k, Math.max(min, Math.min(max, mm)), params.unit), min: showFlap(k, min, params.unit), max: showFlap(k, max, params.unit), unit: params.unit }];
        })) as Record<FlapKey, { value: number; min: number; max: number; unit: string }>;
    }
    if (params.style === 'flip-top-rectangle-150083') {
        const specs = flipTopRectangle150083FlapSpecs(params);
        return Object.fromEntries(Object.entries(specs).map(([name, [fallback, min, max]]) => {
            const k = name as FlapKey;
            const value = params.flapSizes?.[k];
            const mm = typeof value === 'number' && Number.isFinite(value) ? toMm(value, params.unit) : fallback;
            return [k, { value: showFlap(k, Math.max(min, Math.min(max, mm)), params.unit), min: showFlap(k, min, params.unit), max: showFlap(k, max, params.unit), unit: params.unit }];
        })) as Record<FlapKey, { value: number; min: number; max: number; unit: string }>;
    }
    if (params.style === 'sleeve') {
        const { L, D } = dims(params);
        const specs = { sleeveGlue: [7.5, 2, Math.min(30, L / 3)], sleeveGT: [15, 0, 45], sleeveThumb: [8, 0, Math.min(L / 4, D / 2)], sleeveThumbOffset: [8, 0, L / 4], bleed: [3, 0, 10] } as const;
        return Object.fromEntries(Object.entries(specs).map(([key, [fallback, min, max]]) => {
            const k = key as keyof typeof specs;
            const value = params.flapSizes?.[k];
            const raw = typeof value === 'number' && Number.isFinite(value) ? (k === 'sleeveGT' ? value : toMm(value, params.unit)) : fallback;
            return [key, { value: showFlap(k, Math.max(min, Math.min(max, raw)), params.unit), min: showFlap(k, min, params.unit), max: showFlap(k, max, params.unit), unit: k === 'sleeveGT' ? '°' : params.unit }];
        })) as Record<FlapKey, { value: number; min: number; max: number; unit: string }>;
    }
    if (params.style === 'tray') {
        const { W, D } = dims(params);
        const maximum = Math.max(3, Math.min(W * 0.48, D * 3));
        const tray = params.measuredEditorStock && params.measuredPaperPreset
            ? openTray120090Stock(params, params.measuredEditorStock) : undefined;
        const field = (key: 'trayFlap' | 'trayRim' | 'trayInnerInset' | 'trayFoldOffset' | 'bleed', fallback: number, min: number, max: number) => {
            const value = params.flapSizes?.[key];
            const mm = typeof value === 'number' && Number.isFinite(value) ? toMm(value, params.unit) : fallback;
            // Measured 120090 insets include 0.25 mm, which would round to 0.3.
            const actual = tray ? mm : showFlap(key, Math.max(min, Math.min(max, mm)), params.unit);
            return { value: actual, min: showFlap(key, min, params.unit), max: showFlap(key, max, params.unit), unit: params.unit };
        };
        return {
            trayFlap: field('trayFlap', Math.round(Math.min(D * 1.55, W * 0.48)), 3, maximum),
            trayRim: field('trayRim', tray?.rim ?? 3, 0.5, Math.max(tray?.rim ?? 0, Math.min(10, D / 3))),
            trayInnerInset: field('trayInnerInset', tray?.setback ?? 1, 0, Math.min(5, W / 8)),
            trayFoldOffset: field('trayFoldOffset', tray?.gap ?? 0.5, 0, Math.min(5, D / 8)),
            bleed: field('bleed', 5, 0, 10),
        } as Record<FlapKey, { value: number; min: number; max: number; unit: string }>;
    }
    // Limits are rounded inwards, so a limit typed in as shown is accepted as it is.
    const inwards = (key: FlapKey, v: number, to: (n: number) => number) => {
        const s = 10 ** places(key, params.unit);
        return to(round((isAngle(key) ? v : fromMm(v, params.unit)) * s, 6)) / s;
    };
    const details = params.style === 'polygon' ? polygonDetails(params)
        : params.style === 'insert' ? insertDetails(params)
        : params.style === 'folder' ? folderDetails(params)
        : params.style === 'envelope' ? envelopeDetails(params) : null;
    if (details) {
        const fields = {} as Record<FlapKey, { value: number; min: number; max: number; unit: string }>;
        for (const [name, spec] of Object.entries(details)) {
            const key = name as FlapKey;
            if (isCount(key)) {
                fields[key] = { ...spec, unit: '' };
                continue;
            }
            const min = inwards(key, spec.min, Math.ceil);
            const max = Math.max(min, inwards(key, spec.max, Math.floor));
            fields[key] = { value: clamp(showFlap(key, spec.value, params.unit), min, max), min, max, unit: isAngle(key) ? '°' : params.unit };
        }
        return fields;
    }
    const spec = flapSpec(params);
    const { flaps, limits } = resolve(params);
    const specKeys = spec?.groups(params).flatMap((group) => [group.size, ...group.more.map((field) => field.key)]) ?? [];
    const fieldKeys = [...new Set([...FLAP_KEYS, ...specKeys])];
    // The 201010 paper slots include widths such as 1.08 and 1.68 mm.
    const measuredSlot = params.style === 'half-slotted' && params.unit === 'mm' && isEditorCarton(params);
    const fields = Object.fromEntries(
        fieldKeys.filter((key) => limits[key]).map((key) => {
            if (isCount(key)) return [key, { ...limits[key], value: flaps[key], unit: '' }];
            const min = inwards(key, limits[key].min, Math.ceil);
            const max = Math.max(min, inwards(key, limits[key].max, Math.floor));
            return [
                key,
                {
                    // Display rounding must not push the shown value outside its shown limits.
                    value: measuredSlot && key === 'slot' ? flaps.slot : clamp(showFlap(key, flaps[key], params.unit), min, max),
                    min,
                    max,
                    unit: isAngle(key) ? '°' : params.unit,
                },
            ];
        }),
    ) as Record<FlapKey, { value: number; min: number; max: number; unit: string }>;
    if (params.style === 'pillow') {
        const { W, D } = dims(params);
        const p = params.pillowDetails ?? {};
        const thumb = pillow187000Size(params) ? 15 : Math.max(3, Math.min(12, D * 0.48));
        const limits = pillowFlapLimits(W, D, p.thumb ?? thumb);
        const selectedThumb = Math.max(limits.thumb.min, Math.min(limits.thumb.max, p.thumb ?? thumb));
        const apply = (key: FlapKey, value: number, range: { min: number; max: number }) => {
            const min = inwards(key, range.min, Math.ceil);
            const max = Math.max(min, inwards(key, range.max, Math.floor));
            fields[key] = { value: Math.max(min, Math.min(max, showFlap(key, value, params.unit))), min, max, unit: params.unit };
        };
        apply('tuck', selectedThumb, limits.thumb);
        apply('lock', p.thumbDepth ?? Math.min(selectedThumb / 2, limits.thumbDepth.max), limits.thumbDepth);
        apply('glue', p.glue ?? (pillow187000Size(params) ? 18 : Math.min(15, Math.max(8, W * 0.22))), limits.glue);
        apply('bleed', p.bleed ?? 3, limits.bleed);
    }
    if (params.style === 'shopping-bag') {
        const { L, W, D } = dims(params);
        const p = params.bagDetails ?? {};
        const limits = bagFlapLimits(L, W, D, p.hem, p.holeRadius, p.glue, dims(params).t);
        const hem = clamp(p.hem ?? Math.min(40, D / 4), limits.hem.min, limits.hem.max);
        const glue = clamp(p.glue ?? Math.min(20, W / 3), limits.glue.min, limits.glue.max);
        const apply = (key: FlapKey, value: number, range: { min: number; max: number }) => {
            const min = inwards(key, range.min, Math.ceil);
            const max = Math.max(min, inwards(key, range.max, Math.floor));
            fields[key] = { value: Math.max(min, Math.min(max, showFlap(key, value, params.unit))), min, max, unit: isAngle(key) ? '°' : params.unit };
        };
        apply('glue', glue, limits.glue);
        apply('dustRadius', p.glueTaper ?? Math.min(3.5, glue / 2), limits.glueTaper);
        apply('tuckGap', hem, limits.hem);
        apply('tuck', p.handleSpacing ?? L / 2, limits.handleSpacing);
        apply('lock', hem - clamp(p.handleOffset ?? hem / 2, limits.handleOffset.min, limits.handleOffset.max), limits.handleOffset);
        apply('tuckRadius', p.holeRadius ?? 2.5, limits.holeRadius);
        apply('dust', p.bottomPanel ?? W * 0.75, limits.bottomPanel);
        apply('dustGap', Math.max(0, 2 * clamp(p.bottomPanel ?? W * 0.75, limits.bottomPanel.min, limits.bottomPanel.max) - W), limits.bottomOverlap);
        apply('lockOffset', p.bottomPanel ?? W * 0.75, limits.bottomPanel);
        apply('bleed', p.bleed ?? 3, limits.bleed);
    }
    return fields;
}

/** Whether the customer has changed any of them. */
export const flapsChanged = (params: BoxParams) =>
    params.style === 'shopping-bag'
        ? Object.values(params.bagDetails ?? {}).some((v) => v !== undefined)
        : params.style === 'pillow'
          ? Object.values(params.pillowDetails ?? {}).some((v) => v !== undefined)
          : (params.style === 'insert' && ((params.options?.holes?.cols ?? 3) !== 3 || (params.options?.holes?.rows ?? 2) !== 2))
            || Object.entries(params.flapSizes ?? {}).some(([key, value]) => key !== 'standard' && value !== undefined);

/** What is left when the customer's sizes are taken back. */
export const resetFlaps = (params: BoxParams): FlapSizes | undefined => (params.flapSizes?.standard ? { standard: true } : undefined);

/** Flap sizes in another unit. */
export function convertFlaps(flaps: FlapSizes, from: BoxParams['unit'], to: BoxParams['unit']): FlapSizes {
    const out: FlapSizes = { ...flaps };
    for (const key of Object.keys(flaps) as (FlapKey | 'standard')[]) {
        if (key === 'standard' || isCount(key)) continue;
        const v = out[key];
        if (typeof v === 'number' && !isAngle(key) && !isCount(key)) out[key] = showFlap(key, toMm(v, from), to);
    }
    return out;
}

/** A product's parameters as a box newly picked from it starts: the plain tuck end boxes with Pacdora's flaps. */
export function newBoxParams(params: BoxParams): BoxParams {
    if (params.style === 'tuck-snap-lock' && !params.flapSizes) return { ...params, flapSizes: { standard: true } };
    if (!['reverse-tuck', 'straight-tuck'].includes(params.style) || params.flapSizes || params.options?.hangTab || (params.options?.bottom ?? 'tuck') !== 'tuck') return params;
    return { ...params, flapSizes: { standard: true } };
}
