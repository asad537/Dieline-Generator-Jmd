import { measuredFlipGiftStock } from '../three/boxStock';
import { squareAmpouleGrade } from './styles/measuredPaperLayers';
import { display171002Grade, isDisplay171002PublicSize, display171002Stock, isDisplay171002Preset } from './styles/display171002Stock';
import { isInsert310016 } from './styles/insert310016';
import { octagon158080Caliper } from './styles/octagon158080Stock';
import { matchesOctagon158080 } from './styles/octagon-flip-top';
import { isSelfLock120036, selfLock120036Caliper } from './styles/selfLock120036Profile';
import { folder151011Grade, folder151011Stock, isFolder151011Preset } from './styles/folder151011Stock';
import { snapCustomCaliper } from './styles/snap102010Editor';
import { publicRscCaliper, publicRscProfile } from './styles/rsc200010';
import { publicSealStock } from './styles/sealEnd116011';
import { cartonCaliper, freshCarton, isEditorCarton, isPublicRsc, publicHscProfile } from './styles/editorCartonProfile';
import { customMailerGrade, customMailerManufacture, isMailer150010Preset, mailer150010Grade, mailer150010Manufacture, newMailer150010Params } from './styles/mailer150010Stock';
import { openTray120090Caliper } from './openTray120090Profile';
import { divider310260Caliper, divider310260Stock } from './styles/divider310260Profile';
import { isGift15001103 } from './styles/gift15001103Profile';
import { isTelescopic161015 } from './styles/telescopic161015';
import { is0409EditorE, is0409Manufacture } from './styles/fefco0409-profile';
import { isGame160160, isGame160160E } from './styles/game160160Profile';
import { isSnap153080 } from './styles/snap153080Profile';
import { isFlipInsert150170 } from './styles/flipInsert150170Profile';
import { isDivider311050 } from './styles/insertDivider311050';
import { freshInsertPreset, isEditorInsert, measuredInsert } from './styles/insertEditorPresets';
import { isTuck310190, tuck310190Caliper } from './styles/tuck310190Profile';
import { isCovered310270 } from './styles/covered310270Profile';
import { isLotion10001029, lotion10001029Caliper } from './styles/lotion10001029Profile';
import { isSupport310140 } from './styles/support310140Profile';
import { isLockLid160024 } from './styles/lockLid160024Profile';
import { giftSleeve128022Caliper, isGiftSleeve128022 } from './styles/giftSleeve128022Profile';
import { fourCorner120100Grade, isFourCorner120100 } from './styles/fourCorner120100Profile';
import { isCream10201103, newCream10201103 } from './styles/cream10201103';
import { isHangingDisplay102660 } from './styles/hanging102660Profile';
import { isTrayHandle120290 } from './styles/handle120290Profile';
import { isGable112290 } from './styles/gable112290Profile';
import { isCake11229001 } from './styles/cake11229001Profile';
import type { BoxParams } from '@/types/design';

type Preset = {
    id: number;
    style: BoxParams['style'];
    size: [number, number, number];
    material: string;
    thickness: number;
    options?: BoxParams['options'];
};

// Factory inputs in mm from docs/pacdora-catalogue-2026-12-21.csv. Only new selections use these
// measurements. Existing designs and user-entered dimensions bypass them.
const presets: Record<string, Preset> = {
    'custom-dimensions-flip-top-flip-covers': { id: 151070, style: 'flip-cover-151070', size: [302, 205.5, 52], material: 'corrugated-e', thickness: 1.5 },
    // 156200, DXF 2026-12-24: 305 x 205.5 x 100.5 on E-flute 1.5 mm.
    'flip-top-box-with-handle-156200': { id: 156200, style: 'flip-top-handle', size: [305, 205.5, 100.5], material: 'corrugated-e', thickness: 1.5 },
    'snap-lock-bottom-box': { id: 102010, style: 'reverse-tuck', options: { bottom: 'snap-lock' }, size: [120.6, 60.6, 161.1], material: 'white-350g', thickness: .5 },
    'hexagon-box': { id: 112700, style: 'polygon', options: { sides: 6 }, size: [120.6, 120.6, 161.6], material: 'white-350g', thickness: .5 },
    'octagon-box': { id: 113010, style: 'polygon', options: { sides: 8 }, size: [120.6, 120.6, 161.6], material: 'white-350g', thickness: .5 },
    'shopping-bag': { id: 220012, style: 'shopping-bag', size: [220, 80, 280], material: 'kraft-190g', thickness: .26 },
    'tuck-top-tray': { id: 156216, style: 'hinged-lid-tray', size: [265, 267, 47], material: 'corrugated-e', thickness: 1.5 },
    'carry-handle-box': { id: 121082, style: 'carry-handle', size: [203, 150, 52], material: 'corrugated-e', thickness: 1.5 },
    'drawer-box': { id: 128030, style: 'drawer', size: [201.6, 101.6, 50.6], material: 'white-350g', thickness: .5 },
    'reverse-tuck': { id: 100010, style: 'reverse-tuck', size: [120, 60, 160], material: 'white-350g', thickness: .5 },
    'auto-lock-bottom-box': { id: 105014, style: 'reverse-tuck', options: { bottom: 'auto-lock' }, size: [120.6, 60.6, 161.6], material: 'white-350g', thickness: .5 },
    'window-box': { id: 100242, style: 'reverse-tuck', options: { window: true }, size: [120.6, 120.6, 301.1], material: 'white-350g', thickness: .5 },
    'hanging-window-box': { id: 100025, style: 'reverse-tuck', options: { window: true, hangTab: true }, size: [80, 70, 110], material: 'white-350g', thickness: .5 },
    'perfume-box-with-lid': { id: 16001002, style: 'lid-base', options: { perfumeLid: true }, size: [240, 200, 60], material: 'corrugated-e', thickness: 1.5 },
    'lid-base-box': { id: 161015, style: 'lid-base', size: [100, 100, 30], material: 'white-350g', thickness: .5 },
    'boxes-with-lid-flower-types': { id: 163020, style: 'flower-lid-base', size: [100.6, 100.6, 100.6], material: 'white-350g', thickness: .5 },
    // 151240: factory DXF is the 120 mm cube on white board t = 0.5 (white-350g).
    'four-sided-corner-flip-top-box': { id: 151240, style: 'four-sided-corner-flip-top', size: [120, 120, 120], material: 'white-350g', thickness: .5 },
    // 36601009 DXF-verified rigid lid & base: 180 x 100 x 40 inside, 2 mm board, wrap paper.
    'box-with-lid-body-lotion': { id: 36601009, style: 'lotion-lid-36601009', size: [180, 100, 40], material: 'wrap-paper', thickness: 2 },
    // 188260 DXF-verified at this size/stock (120 x 120 x 161, white-350g t=0.5).
    'square-box-with-lid': { id: 188260, style: 'square-lid-base', size: [120, 120, 161], material: 'white-350g', thickness: .5 },
    // 181220 DXF points (L60 H180): white 0.5 and corrugated 1.0 (N/F/Custom, E+ greyed).
    'variable-quantity-polygonal-box-with-lid': { id: 181220, style: 'polygonal-lid-181220', size: [60, 60, 180], material: 'white-350g', thickness: .5 },
    'flip-top-rectangle-packaging-box': { id: 150083, style: 'flip-top-rectangle-150083', size: [300, 200, 100], material: 'white-350g', thickness: .5 },
    'christmas-heart-112060': { id: 112060, style: 'christmas-heart-112060', size: [120, 120, 120], material: 'white-350g', thickness: .5 },
    'barbie-favor-box': { id: 112100, style: 'barbie-favor-112100', size: [150, 93, 350], material: 'white-350g', thickness: .5 },
    'long-sleeve-gift-drawer-box': { id: 360210, style: 'long-sleeve-drawer-360210', size: [240, 90, 45], material: 'white-350g', thickness: .5 },
    'polygonal-box-with-lid': { id: 181220, style: 'polygonal-lid-181220', size: [120, 120, 60], material: 'white-350g', thickness: .5 },
    // 161013, DXF at defaults 2026-12-24: Manufacture 202.6 x 201.6 x 40.6 on 350g white.
    'boxes-with-lid-double-ears': { id: 161013, style: 'double-ears-lid-base', size: [202.6, 201.6, 40.6], material: 'white-350g', thickness: .5 },
    'popcorn-box': { id: 112910, style: 'popcorn', size: [64, 64, 106], material: 'white-350g', thickness: .5 },
    'barbie-gift-box': { id: 102630, style: 'barbie-gift', size: [120, 60, 180], material: 'white-350g', thickness: .5 },
    // Keep the local ampoule dimensions separate from the public 45 × 45 × 60 demo.
    'buttonhole-ampoule-box': { id: 10201104, style: 'buttonhole-ampoule', size: [44, 39, 60], material: 'white-350g', thickness: .5 },
    'roofing-cord-buckle-bottom-box': { id: 112047, style: 'cord-gable', size: [70, 50, 60], material: 'white-350g', thickness: .5 },
    'bakery-window-box': { id: 156221, style: 'hinged-lid-tray', options: { window: true }, size: [200, 150, 51], material: 'white-350g', thickness: .5 },
    // The local validator needs a positive depth even on flat products. Here it
    // means a placeholder on Envelope and pocket depth on the folder.
    'square-hanging-toy-box-with-window': { id: 102622, style: 'hook-window', size: [102, 102, 102], material: 'white-350g', thickness: .5 },
    envelope: { id: 245031, style: 'envelope', size: [180.2, 110.2, 20], material: 'art-custom', thickness: .2 },
    'presentation-folder': { id: 246060, style: 'folder', size: [228.6, 304.8, 102], material: 'white-300g', thickness: .42 },
    'tuck-lid': { id: 110900, style: 'tuck-lid', size: [120.6, 80.6, 161.1], material: 'white-350g', thickness: .5 },
    'tuck-lid-110090': { id: 110090, style: 'tuck-lid-110090', size: [164, 164, 270], material: 'white-350g', thickness: .5 },
    'tuck-roof-type': { id: 110890, style: 'tuck-roof-type', size: [120.6, 60.6, 160.6], material: 'white-350g', thickness: .5 },
    'tuck-bottom-buckles': { id: 111070, style: 'tuck-bottom-buckles', size: [200.6, 120.6, 250.3], material: 'white-350g', thickness: .5 },
    'tuck-auto-lock-bottom': { id: 111080, style: 'tuck-auto-lock-bottom', size: [200.6, 120.6, 250.3], material: 'white-350g', thickness: .5 },
    'tuck-tongue-inserts': { id: 110810, style: 'tuck-tongue-inserts', size: [302, 102, 153.5], material: 'corrugated-e', thickness: 1.5 },
    'easy-flip-top-box': { id: 152210, style: 'flip-top-easy', size: [100.6, 150.6, 101.1], material: 'white-350g', thickness: .5 },
    // 157080, public page + free DXF 2026-12-23: Manufacture 150 x 60 x 60 on 350g white.
    'packaging-renovate-box': { id: 157080, style: 'flip-top-renovate', size: [150, 60, 60], material: 'white-350g', thickness: .5 },
    // 150083, DXF 2026-12-24: Manufacture 150 x 150 x 80 on 350g white (t = 0.5).
    'flip-top-rectangle-150083': { id: 150083, style: 'flip-top-rectangle-150083', size: [150, 150, 80], material: 'white-350g', thickness: .5 },
    'lock-flip-top-152020': { id: 152020, style: 'flip-top', options: { lockFlipTop: true }, size: [151.6, 100.6, 60.6], material: 'white-350g', thickness: .5 },
    'straight-tuck': { id: 102600, style: 'straight-tuck', size: [120, 60, 160], material: 'white-350g', thickness: .5 },
    'tree-shaped-holiday-box': { id: 181600, style: 'tree-holiday', size: [180, 200, 60], material: 'white-350g', thickness: .5 },
    // 110080, public page + free DXF 2026-12-23: Manufacture 230 x 10 x 310 on 350g white.
    'tuck-round-lock': { id: 110080, style: 'tuck-round-lock', size: [230, 10, 310], material: 'white-350g', thickness: .5 },
    // 311030 DXF 2026-12-24: 202 x 154 x 52 mm on B-flute corrugated, 3 mm board.
    'custom-dimensions-inserts-dividers-folds': { id: 311030, style: 'divider-folds', size: [202, 154, 52], material: 'corrugated-b', thickness: 3 },
    // 150040 FEFCO 0421, DXF 2026-12-24: 310 x 203.5 x 62 on E-flute t=1.5, bleed 5.
    'fefco-0421-tray-hinged-lid': { id: 150040, style: 'fefco-0421', size: [310, 203.5, 62], material: 'corrugated-e', thickness: 1.5 },
    'long-sleeve-drawer-gift-box': { id: 360210, style: 'long-sleeve-drawer', size: [304, 84, 84], material: 'wrap-paper', thickness: 2 },
    // 156004, signed-in DXF 2026-12-24: Manufacture 162.5 x 102 x 82, tuck 28 / dust 22 / snap 15 / glue 15.
    'tuck-end-box-snap-lock': { id: 156004, style: 'tuck-snap-lock', size: [162.5, 102, 82], material: 'white-350g', thickness: .5 },
    // 106010 back-open auto-lock: public page 350g white, Manufacture; recorded 120.6 x 60.6 x 161.6.
    'back-open-auto-lock': { id: 106010, style: 'back-open-auto-lock', size: [120.6, 60.6, 161.6], material: 'white-350g', thickness: .5 },
};

export function editorCatalogueMeasurement(params: BoxParams, slug: string) {
    const preset = catalogueMeasurement(params, slug);
    if (preset && slug === 'four-corner-tray' && preset.params.style === 'four-corner-tray' && preset.params.measuredPaperPreset) {
        return { material: 'white-210g', params: { ...preset.params, length: 305, width: 202, depth: 61, thickness: 0.27 } };
    }
    if (preset && slug === 'shipping-box' && preset.params.style === 'rsc' && preset.params.measuredPaperPreset) {
        return { ...preset, params: { ...preset.params, length: 434, width: 214, depth: 278 } };
    }
    if (preset && slug === 'buttonhole-ampoule-box' && preset.params.measuredPaperPreset) {
        return { ...preset, params: { ...preset.params, length: 45, width: 45, depth: 60 } };
    }
    if (preset?.params.mailer150010Manufacture === 'all-stocks' && slug === 'mailer-box') {
        return { ...preset, params: newMailer150010Params(preset.params) };
    }
    return preset;
}

export function catalogueMeasurement(params: BoxParams, slug: string) {
    if (slug === 'display-box' && params.thickness === 1.5 && !params.flapSizes && isDisplay171002Preset(params)) {
        return { params: { ...params, measuredPaperPreset: true as const }, material: 'corrugated-e' };
    }
    if (slug === 'box-insert' && !params.flapSizes && params.thickness === 1.5
        && (params.depth === 30 || params.depth === 40) && Object.keys(params.options ?? {}).length === 1) {
        // Only new catalogue selections migrate to the minimum height allowed by 310016.
        const fresh = { ...params, depth: 40, measuredPaperPreset: true as const };
        if (isInsert310016(fresh)) return { params: fresh, material: 'corrugated-e' };
    }
    const carton = freshCarton(params, slug);
    if (carton) return carton;
    if (slug === 'mailer-box' && params.thickness === 1.5 && !params.flapSizes && isMailer150010Preset(params)) {
        return { params: { ...params, measuredPaperPreset: true as const, mailer150010Manufacture: 'all-stocks' as const }, material: 'corrugated-e' };
    }
    if (slug === 'five-panel-folder' && params.thickness === 3 && !params.flapSizes && isFolder151011Preset(params)) {
        return { params: { ...params, measuredPaperPreset: true as const }, material: 'corrugated-b' };
    }
    if (slug === 'self-lock-tray' && params.unit === 'mm') {
        const marked = { ...params, measuredPaperPreset: true as const };
        if (isSelfLock120036(marked, 'white-350g')) return { params: marked, material: 'white-350g' };
    }
    if (isEditorInsert(params)) return freshInsertPreset(params, slug);
    if (slug === 'box-with-lid' && params.unit === 'mm') {
        const marked = { ...params, measuredPaperPreset: true as const };
        if (isLockLid160024(marked, 'corrugated-e')) return { params: marked, material: 'corrugated-e' };
    }
    if (slug === 'gift-sleeve-box' && params.unit === 'mm') {
        const marked = { ...params, measuredPaperPreset: true as const };
        if (isGiftSleeve128022(marked, 'white-350g')) return { params: marked, material: 'white-350g' };
    }
    if (slug === 'four-corner-tray' && params.unit === 'mm') {
        const marked = { ...params, measuredPaperPreset: true as const };
        if (isFourCorner120100(marked, 'corrugated-e')) return { params: marked, material: 'corrugated-e' };
    }
    const preset = presets[slug];
    if (slug === 'cake-box-with-window' && params.unit === 'mm' && !params.flapSizes) {
        const marked = { ...params, measuredPaperPreset: true as const };
        if (isCake11229001(marked, 'white-350g')) return { params: marked, material: 'white-350g' };
    }
    // 112290 uses White 350 in the public editor. Do not promote saved
    // .4 mm drawings or altered catalogue variants to the measured outline.
    if (slug === 'gable-box' && params.unit === 'mm' && params.thickness === .4 && !params.flapSizes) {
        const marked = { ...params, measuredPaperPreset: true as const, thickness: .5 };
        if (isGable112290(marked, 'white-350g')) return { params: marked, material: 'white-350g' };
    }
    if (slug === 'double-snap-lock-auto-bottom-flip-top-box' && params.style === 'double-snap-lock'
        && params.unit === 'mm' && params.construction === 'folding' && !params.options && !params.flapSizes
        && params.length === 306 && params.width === 201 && params.depth === 61 && params.thickness === 1.5) {
        return { params: { ...params, measuredPaperPreset: true as const }, material: 'corrugated-e' };
    }
    if (slug === 'body-lotion-box' && params.style === 'reverse-tuck' && params.unit === 'mm'
        && params.construction === 'folding' && params.options?.bodyLotion && params.options.bottom === 'tuck'
        && params.length === 60 && params.width === 45 && params.depth === 120 && params.thickness === .5)
        return {
            // The catalogue's fixed 3 mm margin belongs to the default paper.
            // Release it on a new selection so each grade supplies its own bleed.
            params: { ...params, measuredPaperPreset: true as const,
                flapSizes: params.flapSizes?.bleed === 3 ? { ...params.flapSizes, bleed: undefined } : params.flapSizes },
            material: 'white-350g',
        };
    if (slug === 'buttonhole-face-cream-box') {
        const cream = newCream10201103(params);
        if (cream) return { params: cream, material: 'white-350g' };
    }
    if (slug === 'inserts-dividers' && params.style === 'inserts-dividers' && params.unit === 'mm'
        && params.construction === 'folding' && params.length === 52 && params.width === 52 && params.depth === 150
        && params.thickness === 1.5 && !params.options && !params.flapSizes)
        return { params: { ...params, measuredPaperPreset: true as const }, material: 'corrugated-e' };
    if (slug === 'custom-dimensions-inserts-dividers-one-piece' && params.unit === 'mm' && params.thickness === 1.5) {
        const marked = { ...params, measuredPaperPreset: true as const };
        if (isDivider311050(marked)) return { params: marked, material: 'corrugated-e' };
    }
    if (slug === 'custom-dimensions-flip-top-boxes-rectangular-inserts' && !params.flapSizes) {
        const marked = { ...params, measuredPaperPreset: true as const };
        if (isFlipInsert150170(marked, 'corrugated-e')) return { params: marked, material: 'corrugated-e' };
    }
    if (slug === 'board-game-box-with-lid' && !params.flapSizes) {
        const marked = { ...params, measuredPaperPreset: true as const };
        if (isGame160160E(marked, 'corrugated-e')) return { params: marked, material: 'corrugated-e' };
    }
    if (slug === 'fefco-0409-gift' && !params.flapSizes) {
        const marked = { ...params, measuredPaperPreset: true as const };
        if (is0409EditorE(marked, 'corrugated-e')) return { params: marked, material: 'corrugated-e' };
    }
    // 15001103. Keep the stock and size mode tied to the measured factory input.
    if (slug === 'flip-top-gift-box' && params.style === 'flip-top-gift' && params.unit === 'mm'
        && params.construction === 'folding' && params.length === 304 && params.width === 304 && params.depth === 101
        && params.thickness === 1.5 && !params.options && !params.flapSizes)
        return { params: { ...params, measuredPaperPreset: true as const }, material: 'corrugated-e' };
    // 15001001. Unmarked square mailers keep the original Illustrator geometry.
    if (slug === 'open-square-mailer-box' && params.style === 'square-mailer' && params.unit === 'mm'
        && params.construction === 'folding' && params.length === 150 && params.width === 150 && params.depth === 50
        && params.thickness === 1.5 && !params.options && !params.flapSizes)
        return { params: { ...params, measuredPaperPreset: true as const }, material: 'corrugated-e' };
    // 112030. A new selection starts on the live 350 g board. Preserve the
    // original .4 mm seed in saved projects, including any custom flaps.
    if (slug === 'party-favor-box' && params.style === 'reverse-tuck' && params.unit === 'mm'
        && params.construction === 'folding' && params.options?.partyFavor && params.options.bottom === 'snap-lock'
        && params.length === 160 && params.width === 160 && params.depth === 160
        && (params.thickness === .4 || params.thickness === .5)
        && params.flapSizes?.glue === 25 && params.flapSizes.bleed === 3 && Object.keys(params.flapSizes).length === 2
        && !Object.entries(params.options).some(([key, value]) => !['bottom', 'partyFavor'].includes(key) && value)) {
        return { params: { ...params, thickness: .5, measuredPaperPreset: true as const, flapSizes: { standard: true, glue: 25 } }, material: 'white-350g' };
    }
    // 109020. Only the original catalogue pair of settings gets the
    // measured stock defaults. Existing designs keep their stored bleed.
    if (slug === 'arc-overlap-lids-box' && params.style === 'reverse-tuck' && params.unit === 'mm'
        && params.construction === 'folding' && params.options?.arcOverlap
        && params.length === 163.5 && params.width === 62 && params.depth === 208 && params.thickness === 1.5
        && params.flapSizes?.glue === 5 && params.flapSizes.bleed === 5
        && Object.keys(params.flapSizes).length === 2
        && !Object.entries(params.options).some(([key, value]) => key !== 'arcOverlap' && value)) {
        return { params: { ...params, measuredPaperPreset: true as const, flapSizes: { standard: true } }, material: 'corrugated-e' };
    }
    // 158080. Enable measured stock changes on fresh catalogue selections.
    // The previous coming-soon catalogue row labelled it as folding board.
    if (slug === 'octagon-flip-top' && params.style === slug && params.unit === 'mm'
        && params.length === 250 && params.width === 250 && params.depth === 50 && params.thickness === 1.5
        && (params.construction === 'folding' || params.construction === 'corrugated') && !params.options && !params.flapSizes) {
        return { params: { ...params, measuredPaperPreset: true as const, construction: 'corrugated' as const }, material: 'corrugated-e' };
    }
    if (!params.flapSizes && !params.options && params.unit === 'mm' && params.thickness === .5 && params.construction === 'folding') {
        if (slug === 'hanging-display-box') {
            const marked = { ...params, measuredPaperPreset: true as const };
            if (isHangingDisplay102660(marked)) return { params: marked, material: 'white-350g' };
        }
        if (slug === 'tray-boxes-handle' && params.style === 'tray-handles'
            && params.length === 91 && params.width === 61 && params.depth === 41) {
            return { params: { ...params, length: 90.6, width: 60.6, depth: 40.6, measuredPaperPreset: true as const }, material: 'white-350g' };
        }
        if (slug === 'house-gift-box' && params.style === 'house-gift'
            && params.length === 140 && params.width === 125 && params.depth === 105)
            return { params: { ...params, measuredPaperPreset: true as const, flapSizes: { standard: true } }, material: 'white-350g' };
        // 161080 has two inputs. In the local regular-hexagon model width repeats the side.
        if (slug === 'custom-dimensions-boxes-with-lid' && params.style === 'hex-lid-base'
            && params.length === 61.6 && params.width === 61.6 && params.depth === 45.6)
            return { params: { ...params, measuredPaperPreset: true as const, flapSizes: { standard: true } }, material: 'white-350g' };
        if (slug === 'cake-paper-bag' && params.style === 'cake-bag' && params.length === 160 && params.width === 100.6 && params.depth === 100.6)
            return { params: { ...params, cakeBagStock: 'white-350g' }, material: 'white-350g' };
        if (slug === 'hanging-fish-shaped-box' && params.style === 'fish-hang' && params.length === 80.6 && params.width === 20.6 && params.depth === 180.6)
            return { params: { ...params, fishHangStock: 'white-350g' }, material: 'white-350g' };
    }
    // The public poses for these products use different wall dimensions.
    // Keep the catalogue sizes and activate only the corresponding material at render time.
    if (slug === 'custom-dimensions-tuck-end-hexagon' && params.style === 'hexagon-tuck-variation' && params.unit === 'mm'
        && params.length === 61 && params.width === 160 && params.depth === 61 && params.thickness === .35
        && params.construction === 'folding' && !params.options && !params.flapSizes) {
        return { params: { ...params, white350Pose: false, flapSizes: { standard: true } }, material: 'white-250g' };
    }
    if (slug === 'gift-tuck-end-box' && params.style === 'straight-tuck' && params.unit === 'mm'
        && params.length === 120 && params.width === 60 && params.depth === 160 && params.thickness === .4
        && params.construction === 'folding' && !params.options && params.flapSizes?.standard
        && params.flapSizes.glue === 15.5 && params.flapSizes.tuck === 14.5 && Object.keys(params.flapSizes).length === 3) {
        // Fresh 102610 selections use the live Manufacture size. Keep the old
        // demo flag separate so previously saved manual settings still work.
        return { params: { ...params, length: 120.6, width: 60.6, depth: 161.6, thickness: .5,
            measuredPaperPreset: true as const, giftTuck102610: false, flapSizes: { standard: true } }, material: 'white-350g' };
    }
    // 5a6a935 introduced the first 362080 preset in Manufacture mm as a
    // double-door option on a book. Route only its unchanged product seed to
    // the measured seven-piece style, which stores inside dimensions.
    if (slug === 'double-door-luxury-box' && params.style === 'rigid-book'
        && params.construction === 'rigid' && params.unit === 'mm' && !params.flapSizes
        && params.options?.doubleDoor === true && Object.keys(params.options).length === 1
        && params.length === 123 && params.width === 103 && params.depth === 41.5 && params.thickness === 1.5
        // MoreBoxStylesSeeder creates the alias before the migration that supplies rigid settings.
        && (params.rigid === undefined || (params.rigid?.boardThickness === 1.5 && params.rigid.turnIn === 18 && Object.keys(params.rigid).length === 2))) {
        const measured: BoxParams = { ...params, style: 'rigid-double-door-open', length: 120, width: 100, depth: 40,
            rigid: { boardThickness: 1.5, turnIn: 15, lidClearance: 1.4 }, rigidCoreProfile: 362080, doubleDoorAlias: true };
        delete measured.options;
        return { params: measured, material: 'wrap-paper' };
    }
    if (!params.flapSizes && !params.options && params.unit === 'mm' && params.construction === 'rigid'
        && params.rigid && params.rigid.boardThickness === params.thickness) {
        const r = params.rigid;
        if (slug === 'box-with-lid-body-lotion' && params.style === 'lotion-lid-36601009' && params.thickness === 2
            && params.length === 180 && params.width === 100 && params.depth === 40
            && r.turnIn === 15 && r.lidClearance === 1.4 && !r.reference) {
            return { params: { ...params, flapSizes: { standard: true }, rigidCoreProfile: 366010 as const }, material: 'wrap-paper' };
        }
        if (params.style === 'rigid-lid-base' && params.thickness === 2 && r.turnIn === 15 && !r.reference
            && ((slug === 'rigid-lid-base' && params.length === 200 && params.width === 150 && params.depth === 60 && r.lidDepth === 30 && r.lidClearance === 1.5)
                || (slug === 'luxury-box-with-lid' && params.length === 180 && params.width === 100 && params.depth === 40 && r.lidDepth === undefined && r.lidClearance === 1.4))) {
            const rigid = slug === 'rigid-lid-base' ? { ...r, turnIn: 20, lidClearance: 1.4 } : r;
            return { params: { ...params, rigid, rigidCoreProfile: 366010 as const }, material: 'wrap-paper' };
        }
        // Pacdora 36601008 hand cream box with lid (not 366010): fresh seed
        // 180 x 120 x 55 mm, 2 mm greyboard, turn-in 15, lid clearance 1.4,
        // measured from its own DXF (docs/pacdora-reverse-engineering/hand-cream-lid-36601008.md).
        if (slug === 'hand-cream-box-with-lid' && params.style === 'rigid-lid-base' && params.thickness === 2
            && params.length === 180 && params.width === 120 && params.depth === 55
            && r.turnIn === 15 && r.lidDepth === undefined && r.lidClearance === 1.4 && !r.reference) {
            return { params: { ...params, rigidCoreProfile: 36601008 as const }, material: 'wrap-paper' };
        }
        // Check the original rigid seed before switching to the measured profile.
        // Keep their own dimensions and tooling when exporting the sheet set.
        if (slug === params.style && params.thickness === 2 && !r.reference
            && ((slug === 'rigid-shoulder' && params.length === 180 && params.width === 130 && params.depth === 75
                && r.turnIn === 18 && r.lidDepth === 35 && r.lidClearance === 1.5 && r.shoulderHeight === 20 && Object.keys(r).length === 5)
            || (slug === 'rigid-drawer' && params.length === 180 && params.width === 120 && params.depth === 45
                && r.turnIn === 16 && r.lidClearance === 1.5 && r.ribbonPull === true && Object.keys(r).length === 4)
            || (slug === 'rigid-magnetic' && params.length === 220 && params.width === 160 && params.depth === 70
                && r.turnIn === 18 && r.magnet === true && Object.keys(r).length === 3)
            || (slug === 'rigid-book' && params.length === 210 && params.width === 150 && params.depth === 55
                && r.turnIn === 18 && Object.keys(r).length === 2))) {
            if (slug === 'rigid-shoulder') {
                const rigid = { ...r, turnIn: 20, lidDepth: 30, shoulderHeight: 10 };
                return { params: { ...params, rigid, rigidCoreProfile: 360180 as const }, material: 'wrap-paper' };
            }
            if (slug === 'rigid-magnetic') {
                return { params: { ...params, rigid: { ...r, turnIn: 30 }, rigidCoreProfile: 361011 as const, rigidLocalPreview: true as const }, material: 'wrap-paper' };
            }
            if (slug === 'rigid-drawer') {
                return { params: { ...params, rigidCoreProfile: 362011 as const, rigidLocalPreview: true as const }, material: 'wrap-paper' };
            }
            // New book presets adopt 360101's separate back strip. The original
            // six-piece construction remains available on saved designs.
            return { params: { ...params, rigidCoreProfile: 360101 as const, rigidLocalPreview: true as const }, material: 'wrap-paper' };
        }
        // 36011001 open gift box: fresh preset at the DXF default
        // (184 x 104 x 42 mm, 2 mm greyboard, wrap paper).
        if (slug === 'open-gift-box' && params.style === 'rigid-open-gift'
            && params.length === 184 && params.width === 104 && params.depth === 42 && params.thickness === 2
            && r.boardThickness === 2 && r.turnIn === 15) {
            return { params: { ...params, rigidCoreProfile: 36011001 as const, flapSizes: { standard: true } }, material: 'wrap-paper' };
        }
        if (slug === 'deep-square-perfume-box' && params.style === 'rigid-shoulder'
            && params.length === 230 && params.width === 220 && params.depth === 60 && params.thickness === 2
            && r.turnIn === 20 && r.lidDepth === 25 && r.shoulderHeight === 23) {
            return { params: { ...params, rigidCoreProfile: 36018007 as const }, material: 'wrap-paper' };
        }
        if (slug === 'square-double-opening-perfume-box' && params.style === 'rigid-lid-base'
            && params.length === 230 && params.width === 220 && params.depth === 60 && params.thickness === 2
            && r.turnIn === 20 && r.lidClearance === 1.9 && r.reference === 'square-double-opening-perfume') {
            return { params: { ...params, rigidCoreProfile: 36001004 as const }, material: 'wrap-paper' };
        }
        if (params.length === 120 && params.width === 100 && params.depth === 40 && params.thickness === 1.5
            && r.turnIn === 15 && r.lidClearance === 1.4) {
            if (slug === 'double-door-open-luxury-box' && params.style === 'rigid-double-door-open')
                return { params: { ...params, rigidCoreProfile: 362080 as const }, material: 'wrap-paper' };
            if (slug === 'double-door-rigid-gift-box' && params.style === 'rigid-double-door')
                return { params: { ...params, rigidCoreProfile: 362081 as const }, material: 'wrap-paper' };
        }
    }
    if (params.construction === 'folding' && params.unit === 'mm' && !params.options && !params.flapSizes) {
        if (slug === 'cube-folding-box' && params.style === 'cube'
            && params.length === 100.6 && params.width === 100.6 && params.depth === 91.6 && params.thickness === .5)
            return { params: { ...params, flapSizes: { standard: true } }, material: 'white-350g' };
        if (slug === 'macaron-box' && params.style === 'macaron'
            && params.length === 60 && params.width === 60 && params.depth === 180 && params.thickness === .5)
            return { params: { ...params, flapSizes: { standard: true } }, material: 'white-350g' };
        if (slug === 'flip-top-box' && params.style === 'flip-top'
            && params.length === 380 && params.width === 290 && params.depth === 57 && params.thickness === .5)
            return { params: { ...params, frontTab151120: true as const }, material: 'white-350g' };
        if (slug === 'seal-end' && params.style === 'seal-end'
            && params.length === 120 && params.width === 80 && params.depth === 150 && params.thickness === .4)
            return { params: { ...params, sealEndStock: 'white-custom' }, material: 'white-custom' };
        if (slug === 'tuck-top-display-box' && params.style === 'tuck-top-display'
            && params.length === 103 && params.width === 107 && params.depth === 73 && params.thickness === .5)
            return { params: { ...params, flapSizes: { standard: true } }, material: 'white-350g' };
        if (slug === 'burger-box' && params.style === 'burger'
            && params.length === 115 && params.width === 115 && params.depth === 85 && params.thickness === .4)
            return { params: { ...params, flapSizes: { standard: true } }, material: 'white-custom' };
    }
    if (slug === 'pillow-box' && params.style === 'pillow' && params.construction === 'folding' && params.unit === 'mm'
        && !params.options && !params.flapSizes && !params.pillowDetails && params.length === 160 && params.width === 100 && params.depth === 40 && params.thickness === .35) {
        return { params: { ...params, pillow187000: true as const }, material: 'white-250g' };
    }
    if (slug === 'sleeve' && params.style === 'sleeve' && params.construction === 'folding' && params.unit === 'mm'
        && !params.options && !params.flapSizes && params.length === 55 && params.width === 20 && params.depth === 105 && params.thickness === .35) {
        return { params: { ...params, sleeve240012: true as const }, material: 'white-250g' };
    }
    if (slug === 'sleeve-drawer-perfume-box' && params.style === 'rigid-drawer' && params.construction === 'rigid'
        && params.unit === 'mm' && params.length === 170 && params.width === 130 && params.depth === 35
        && params.thickness === 2 && params.rigid?.boardThickness === 2 && params.rigid.turnIn === 20
        && params.rigid.lidClearance === 1.5 && Object.keys(params.rigid).length === 3 && !params.flapSizes && !params.options) {
        return { params: { ...params, rigidCoreProfile: 36201105 as const }, material: 'wrap-paper' };
    }
    // 36021001 Drawer Gift Box: fresh catalogue selection at the DXF
    // defaults (185 x 133 x 100, 2 mm board, 25 mm turn-in, 2 mm
    // clearance). Saved designs and edited inputs bypass the marker.
    if (slug === 'drawer-gift-box-36021001' && params.style === 'drawer-gift-36021001'
        && params.construction === 'rigid' && params.unit === 'mm'
        && params.length === 185 && params.width === 133 && params.depth === 100
        && params.thickness === 2 && params.rigid?.boardThickness === 2
        && params.rigid.turnIn === 25 && params.rigid.lidClearance === 2
        && Object.keys(params.rigid).length === 3 && !params.flapSizes && !params.options) {
        return { params: { ...params, flapSizes: { standard: true } }, material: 'wrap-paper' };
    }
    if (slug === 'square-drawer-gift-box' && params.style === 'rigid-drawer' && params.construction === 'rigid'
        && params.unit === 'mm' && params.length === 210 && params.width === 210 && params.depth === 60
        && params.thickness === 2 && params.rigid?.boardThickness === 2 && params.rigid.turnIn === 16
        && params.rigid.lidClearance === 1.5 && params.rigid.ribbonPull === true && !params.flapSizes && !params.options) {
        return { params: { ...params, flapSizes: { standard: true } }, material: 'wrap-paper' };
    }
    if (slug === 'magnetic-gift-box' && params.style === 'rigid-magnetic-gift' && params.construction === 'rigid'
        && params.unit === 'mm'
        && params.rigid?.boardThickness === 2 && params.thickness === 2 && !params.flapSizes && !params.options) {
        const original = params.length === 298 && params.width === 211 && params.depth === 74;
        const seeded = params.length === 184 && params.width === 104 && params.depth === 42.15
            && params.rigid.turnIn === 30 && params.rigid.lidClearance === 1.5 && params.rigid.magnet === true
            && Object.keys(params.rigid).length === 4;
        // Fresh 36101102 opens at the measured 302 × 215 × 76 mm Manufacture size.
        if (original || seeded) return {
            params: { ...params, length: 302, width: 215, depth: 74, rigidCoreProfile: 36101102 as const }, material: 'wrap-paper',
        };
    }
    if (slug === 'long-sleeve-drawer-gift-box' && params.style === 'long-sleeve-drawer' && params.construction === 'rigid'
        && params.unit === 'mm' && params.length === 304 && params.width === 84 && params.depth === 84
        && params.thickness === 2 && params.rigid?.boardThickness === 2 && !params.options) {
        return { params: { ...params, flapSizes: { standard: true } }, material: 'wrap-paper' };
    }
    if (!preset || preset.style !== params.style || params.unit !== 'mm' || params.construction === 'rigid') return;
    if (Object.values(params.flapSizes ?? {}).some(v => v !== undefined) || params.bagDetails) return;
    const options = params.options ?? {};
    const expected = preset.id === 100242 && options.doubleTray
        ? { ...preset.options, doubleTray: true } : preset.options ?? {};
    if (Object.entries(options).some(([k, v]) => v && v !== expected[k as keyof typeof expected])
        || Object.entries(expected).some(([k,v]) => v !== options[k as keyof typeof options])) return;
    const [length, width, depth] = preset.size;
    const next: BoxParams = { ...params, length, width, depth, thickness: preset.thickness };
    if ([220012, 102622, 245031, 246060, 151070, 100025, 112047, 112910, 102630, 10201104, 156221, 161015, 156216, 121082, 110900, 110890, 111070, 111080, 110810, 152020, 152210, 181600, 110080, 157080, 110090, 163020, 112060, 150040, 150083, 151240, 36601009, 188260, 112100, 161013, 156004, 106010, 156200].includes(preset.id)) next.flapSizes = { standard: true };
    if ([156216, 156221, 245031, 246060, 102630, 10201104, 112910, 112047, 100025, 100242, 152210, 152020, 181600, 110080, 157080, 163020, 150040, 150083, 112060, 112100, 161013, 156004, 106010].includes(preset.id)) next.measuredPaperPreset = true;
    if (preset.id === 16001002) {
        if (params.construction !== 'folding' || params.length !== length || params.width !== width || params.depth !== depth || params.thickness !== preset.thickness) return;
        next.measuredPaperPreset = true;
        next.flapSizes = { standard: true };
    }
    if (preset.id === 128030) next.drawer128030 = true;
    if (preset.id === 121082 && params.construction === 'folding' && params.length === length && params.width === width
        && params.depth === depth && params.thickness === preset.thickness) next.measuredPaperPreset = true;
    if (preset.id === 151070) next.flipCoverSequence151070 = true;
    if (preset.id === 100010) next.reverseTuck100010 = true;
    if (preset.id === 102010) {
        next.snapLock102010 = true;
        next.measuredPaperPreset = true;
    }
    if (preset.id === 102600) next.straightTuck102600 = true;
    if (preset.id === 112700 || preset.id === 113010) next.measuredPaperPreset = true;
    if (preset.id === 112700 || preset.id === 105014) next.white350Pose = true;
    if (preset.id === 105014) {
        next.autoLock105014 = true;
        next.measuredPaperPreset = true;
    }
    if (preset.id === 100242) next.options = { ...options, doubleTray: true };
    return { params: next, material: preset.material };
}

export function isManufactureTemplate(params: BoxParams, material?: string) {
    if (params.style === 'flip-top-renovate') return true; // 157080 defaults to Manufacture dimensions
    if (params.style === 'four-sided-corner-flip-top') return true; // 151240 sized Manufacture, crease to crease (DXF floor is 120 x 120)
    if (params.style === 'flip-top-rectangle-150083') return true; // 150083 DXF is crease-to-crease Manufacture
    if (customMailerManufacture(params, material) || mailer150010Manufacture(params, material)) return true;
    if (display171002Stock(params, material)) return true;
    if (isInsert310016(params)) return true;
    if (publicRscProfile(params, material) || isEditorCarton(params, material)) return true;
    if (isFlipInsert150170(params, material)) return true;
    if (isGame160160(params, material)) return true;
    if (isSelfLock120036(params, material)) return true;
    if (divider310260Stock(params, material)) return true;
    if (is0409Manufacture(params, material)) return true;
    if (material === 'corrugated-e' && params.thickness === 1.5 && params.unit === 'mm'
        && !Object.keys(params.options ?? {}).length && !Object.keys(params.flapSizes ?? {}).length) {
        if (params.style === 'rsc' && params.construction === 'corrugated' && params.length === 300
            && params.width === 200 && params.depth === 150) return true;
        if (params.style === 'inserts-dividers' && params.construction === 'folding' && params.length === 52
            && params.width === 52 && params.depth === 150) return true;
    }
    if (measuredInsert(params, material) || isTuck310190(params, material)
        || isCovered310270(params, material) || isSupport310140(params, material)) return true;
    if (isLockLid160024(params, material)) return true;
    if (params.style === 'flower-lid-base' && params.measuredPaperPreset) return true;
    if (params.style === 'lotion-lid-36601009') return true; // 36601009: inside and manufacture size alike, as 366010
    if (params.style === 'square-lid-base') return true; // 188260 crease-to-crease (DXF at defaults)
    if (params.style === 'double-ears-lid-base' && params.measuredPaperPreset) return true;
    if (isGiftSleeve128022(params, material)) return true;
    if (isFourCorner120100(params, material)) return true;
    if (folder151011Stock(params, material)) return true;
    if (isGable112290(params, material)) return true;
    if (isCake11229001(params, material)) return true;
    if (isGift15001103(params, material)) return true;
    if (isSnap153080(params, material)) return true;
    if (params.style === 'square-mailer' && params.measuredPaperPreset) return true;
    if (isTrayHandle120290(params)) return true;
    if (isHangingDisplay102660(params)) return true;
    if (isCream10201103(params)) return true;
    if (isDivider311050(params)) return true;
    if (params.style === 'house-gift' && params.measuredPaperPreset && params.flapSizes?.standard) return true;
    if (params.style === 'tree-holiday' && params.measuredPaperPreset && params.flapSizes?.standard) return true;
    if (params.style === 'hex-lid-base' && params.measuredPaperPreset && params.flapSizes?.standard) return true;
    if (params.style === 'octagon-flip-top') {
        return matchesOctagon158080(material ? { ...params, measuredEditorStock: material } : params);
    }
    if (params.rigidCoreProfile === 360101 || params.rigidCoreProfile === 360180 || params.rigidCoreProfile === 361011 || params.rigidCoreProfile === 362011 || params.rigidCoreProfile === 36201105) return true;
    if (params.style === 'rigid-drawer' && params.flapSizes?.standard) return true;
    if (params.style === 'drawer-gift-36021001') return true; // 36021001 defaults are Manufacture dimensions
    if (params.rigidCoreProfile === 36001004 || params.rigidCoreProfile === 36101102 || params.rigidCoreProfile === 366010 || params.rigidCoreProfile === 36011001 || params.rigidCoreProfile === 36601008 || params.rigidCoreProfile === 36018007) return true;
    if (params.style === 'tuck-round-lock') return true; // 110080 defaults to Manufacture dimensions
    if (params.style === 'fefco-0421' && params.flapSizes?.standard) return true; // 150040 DXF size mode (assumed Manufacture, unverified)
    if (params.style === 'long-sleeve-drawer') return true; // 360210 DXF size is the manufacture size
    if (params.style === 'tuck-snap-lock') return true; // 156004 defaults to Manufacture dimensions (DXF)
    if (params.style === 'back-open-auto-lock') return true; // Manufacture dimensions
    if (params.frontTab151120 || params.sealEndStock || params.cakeBagStock || params.fishHangStock || params.pillow187000 || params.sleeve240012) return true;
    if (params.flapSizes?.standard && ['burger', 'cube', 'macaron', 'tuck-top-display', 'hexagon-tuck-variation', 'hook-window', 'popcorn', 'buttonhole-ampoule', 'barbie-gift', 'cord-gable', 'tuck-lid', 'tuck-lid-110090', 'christmas-heart-112060', 'barbie-favor-112100', 'tuck-roof-type', 'tuck-bottom-buckles', 'tuck-auto-lock-bottom', 'tuck-tongue-inserts'].includes(params.style)) return true;
    if (params.style === 'reverse-tuck') {
        if (params.options?.bodyLotion && isLotion10001029(params, material)) return true;
        if (params.options?.partyFavor && params.measuredPaperPreset && params.flapSizes?.standard) return true;
        if (params.reverseTuck100010 && !Object.values(params.options ?? {}).some(Boolean)) return true;
        const o = params.options ?? {};
        if (o.window && (o.doubleTray || o.hangTab)) return true;
        return !!o.arcOverlap || ((o.bottom === 'snap-lock' || o.bottom === 'auto-lock')
            && !Object.entries(o).some(([k, v]) => k !== 'bottom' && v));
    }
    if (params.style === 'lid-base') return !!params.options?.perfumeLid || telescopicEditorMode(params, material) === 'manufacture';
    if (params.style === 'envelope' || params.style === 'folder') return !!params.flapSizes?.standard;
    if (params.style === 'flip-top-easy' && params.flapSizes?.standard) return true;
    if (params.style === 'flip-top' && params.options?.lockFlipTop) return true;
    if (params.style === 'straight-tuck') return !Object.values(params.options ?? {}).some(Boolean);
    if (params.style === 'hinged-lid-tray') return !params.options?.window || !!params.flapSizes?.standard;
    return ['flip-cover-151070','flip-top-handle','shopping-bag','polygon','carry-handle','drawer'].includes(params.style);
}

// The deployed library still assigns 0.8 / 0.9 / 4.5 mm to N / F / BE.
// Correct a new selection only. Leave existing custom calipers and the
// admin's material library intact. See docs/pacdora-thickness-limits.md.
export function catalogueCaliper(p: BoxParams, slug: string, library?: number | null) {
    if (p.style === 'flip-top-rectangle-150083') {
        // 150083 DXFs 2026-12-24: N starts at 1 mm, F at 1.2 mm. Custom
        // corrugated start is unverified; cap it at the F top (box maximum).
        if (slug === 'corrugated-n') return 1;
        if (slug === 'corrugated-f' || slug === 'corrugated-custom') return 1.2;
        if (slug === 'white-custom' || slug === 'kraft-custom') return .5;
        if (slug === 'art-custom') return .2;
    }
    if (p.style === 'four-sided-corner-flip-top') {
        // 151240: N-flute (the only enabled corrugated grade) and corrugated
        // custom both select at t = 0.8, the measured N DXF caliper.
        if (slug === 'white-custom' || slug === 'kraft-custom') return .5;
        if (slug === 'art-custom') return .2;
        if (slug === 'corrugated-custom' || slug === 'corrugated-n') return .8;
    }
    if (p.style === 'flip-top-renovate') {
        // 157080 authoritative sweep 2026-12-23: generic calipers selected
        // on the page (kraft 190g 0.26, 250g 0.33, 350g 0.46; art 200g 0.2,
        // 350g 0.32; N 1, F 1.2, E 1.5, B 3, corrugated custom 1.5).
        // Earlier menu-label kraft calipers (0.3/0.4/0.5) were superseded.
        const grades: Record<string, number> = {
            'white-210g': .27, 'white-250g': .35, 'white-300g': .42, 'white-350g': .5, 'white-400g': .55,
            'kraft-120g': .17, 'kraft-190g': .26, 'kraft-250g': .33, 'kraft-350g': .46, 'kraft-custom': .5,
            'art-200g': .2, 'art-350g': .32, 'art-custom': .2,
            'corrugated-n': 1, 'corrugated-f': 1.2, 'corrugated-e': 1.5, 'corrugated-b': 3,
            'corrugated-custom': 1.5, 'corrugated-be': 4,
        };
        if (grades[slug] !== undefined) return grades[slug];
        if (slug === 'white-custom') return .5;
    }
    // 110090 authoritative sweep 2026-12-23: kraft 190/250/350 + Custom
    // (120 greyed; an earlier 200/300/400 report was wrong), standard calipers.
    // 112100 shares this caliper table by family; N t=1 / F t=1.2 verified
    // by DXF 2026-12-24, paper grades and Custom default unverified.
    if (p.style === 'tuck-lid-110090' || p.style === 'christmas-heart-112060' || p.style === 'barbie-favor-112100') {
        const calipers: Record<string, number> = {
            'white-custom': 0.5, 'kraft-custom': 0.5, 'art-custom': 0.2, 'corrugated-custom': 1.5,
            'white-210g': 0.27, 'white-250g': 0.35, 'white-300g': 0.42, 'white-350g': 0.5, 'white-400g': 0.55,
            'kraft-120g': 0.14, 'kraft-190g': 0.26, 'kraft-250g': 0.33, 'kraft-350g': 0.46,
            'art-200g': 0.2, 'art-350g': 0.32,
            'corrugated-n': 1, 'corrugated-f': 1.2, 'corrugated-e': 1.5,
            'corrugated-b': 3, 'corrugated-c': 4, 'corrugated-be': 4,
            'corrugated-a': 5, 'corrugated-bb': 6, 'corrugated-bc': 7,
            'corrugated-ab': 8, 'corrugated-ac': 9, 'corrugated-aa': 9,
            'corrugated-bcb': 11, 'corrugated-bac': 12, 'corrugated-baa': 13,
            'corrugated-aca': 14, 'corrugated-aaa': 15,
        };
        if (calipers[slug] !== undefined) return calipers[slug];
    }
    // 161013: only N + Custom corrugated are enabled (live sweep 2026-12-24), so
    // the box maximum is 0.8 mm and both start there - the signed-in N DXF's
    // returns are D-0.8, its ear hinges inset 0.8/1.6 and its slit arcs r0.8,
    // not the generic 1 mm N caliper. Custom paper starts are assumed.
    // 181220: corrugated capped at 1.0 mm — N, F and Custom all start there
    // (their DXFs are identical); custom paper starts at its category default.
    if (p.style === 'polygonal-lid-181220') {
        if (slug === 'corrugated-n' || slug === 'corrugated-f' || slug === 'corrugated-custom') return 1;
        if (slug === 'white-custom' || slug === 'kraft-custom') return .5;
        if (slug === 'art-custom') return .2;
    }
    // 161013 custom stocks start at the default grade of their category (assumed, unverified).
    if (p.style === 'double-ears-lid-base' && p.measuredPaperPreset) {
        if (slug === 'white-custom' || slug === 'kraft-custom') return .5;
        if (slug === 'art-custom') return .2;
        if (slug === 'corrugated-n' || slug === 'corrugated-custom') return .8;
    }
    // 163020 custom stocks start at the default grade of their category (browser-observed).
    if (p.style === 'flower-lid-base' && p.measuredPaperPreset) {
        if (slug === 'white-custom' || slug === 'kraft-custom') return .5;
        if (slug === 'art-custom') return .2;
        // Kraft calipers are the generic library ones (120g .14, 190g .26, 250g .33, 350g .46),
        // confirmed by the 163020 design-area sweep 2026-12-23; no template override.
    }
    if (p.style === 'square-lid-base') {
        if (slug === 'white-custom' || slug === 'kraft-custom') return .5;
        if (slug === 'art-custom') return .2;
        if (slug === 'corrugated-n' || slug === 'corrugated-custom') return 1;
        if (slug === 'corrugated-f') return 1.2;
    }
    // 189020 starts a new custom corrugated selection at 1.5 mm even from paper.
    if (p.style === 'fish-hang' && p.fishHangStock && slug === 'corrugated-custom') return 1.5;
    if (p.style === 'five-panel-folder') {
        const row = folder151011Grade(p, slug);
        if (row) return row.t;
    }
    const seal = publicSealStock(p, slug);
    if (seal) return seal.t;
    const snap = snapCustomCaliper(p, slug);
    if (snap !== undefined) return snap;
    const ampoule = squareAmpouleGrade(p, slug);
    if (ampoule) return ampoule.t;
    const display = display171002Grade(p, slug);
    if (display) return display.t;
    if (isInsert310016(p)) {
        if (slug === 'white-custom' || slug === 'kraft-custom') return .5;
        if (slug === 'art-custom') return .2;
        if (slug === 'corrugated-n') return 1;
        if (slug === 'corrugated-f') return 1.2;
        if (slug === 'corrugated-be') return 4;
        if (slug === 'corrugated-custom') return 1.5;
    }
    const carton = publicRscCaliper(p, slug) ?? cartonCaliper(p, slug);
    if (carton !== undefined) return carton;
    if (p.style === 'mailer') {
        const row = customMailerGrade(p, slug) ?? mailer150010Grade(p, slug);
        if (row) return row.t;
    }
    if (p.style === 'four-corner-tray') {
        const grade = fourCorner120100Grade(p, slug);
        if (grade) return grade.t;
    }
    if (p.style === 'tuck-snap-lock') {
        // Flute calipers from the 2026-12-24 DXF sweep (N/F/E/B/C/BE);
        // paper grade calipers are the generic Pacdora ones.
        const calipers: Record<string, number> = {
            'kraft-190g': .26, 'kraft-250g': .33, 'kraft-350g': .46,
            'art-200g': .2, 'art-350g': .32,
            'corrugated-n': 1, 'corrugated-f': 1.2, 'corrugated-e': 1.5, 'corrugated-b': 3,
            'corrugated-c': 4, 'corrugated-be': 4,
        };
        if (calipers[slug] !== undefined) return calipers[slug];
        if (slug === 'white-custom' || slug === 'kraft-custom') return .5;
        if (slug === 'art-custom') return .2;
        if (slug === 'corrugated-custom') return 1.5;
    }
    if (p.style === 'tuck-round-lock') {
        // Template calipers from the design-area sweep on Pacdora 2026-12-23
        // (thickness shown on selection, greyed grades excluded).
        const calipers: Record<string, number> = {
            'kraft-190g': .26, 'kraft-250g': .33, 'kraft-350g': .46,
            'art-200g': .2, 'art-350g': .32,
            'corrugated-n': 1, 'corrugated-f': 1.2, 'corrugated-e': 1.5, 'corrugated-b': 3,
        };
        if (calipers[slug] !== undefined) return calipers[slug];
        // Custom selectors start at the usual defaults (unverified on 110080).
        if (slug === 'white-custom' || slug === 'kraft-custom') return .5;
        if (slug === 'art-custom') return .2;
        if (slug === 'corrugated-custom') return 1.5;
    }
    if (p.style === 'gift-sleeve') {
        const t = giftSleeve128022Caliper(p, slug);
        if (t !== undefined) return t;
    }
    if (p.options?.bodyLotion) {
        const thickness = lotion10001029Caliper(p, slug);
        if (thickness !== undefined) return thickness;
    }
    if (p.style === 'self-lock-tray') {
        const caliper = selfLock120036Caliper(p, slug);
        if (caliper !== undefined) return caliper;
    }
    if (p.style === 'tray') {
        const caliper = openTray120090Caliper(p, slug);
        if (caliper !== undefined) return caliper;
    }
    if (p.style === 'inserts-dividers') {
        const caliper = divider310260Caliper(p, slug);
        if (caliper !== undefined) return caliper;
    }
    if (p.style === 'insert-tuck' && /^corrugated-(bb|bc|ab|ac|aa|bcb|bac|baa|aca|aaa)$/.test(slug)) {
        const t = tuck310190Caliper(p, slug);
        if (t !== undefined) return t;
    }
    if (p.measuredPaperPreset && p.unit === 'mm' && p.construction === 'folding' && !p.flapSizes && !p.options
        && ((p.style === 'insert-support' && p.length === 200.6 && p.width === 100.6 && p.depth === 50.3)
            || (p.style === 'insert-tuck' && p.length === 302 && p.width === 202 && p.depth === 52)
            || (p.style === 'insert-covered' && p.length === 302 && p.width === 202 && p.depth === 62))) {
        if (slug === 'white-custom' || slug === 'kraft-custom') return .5;
        if (slug === 'art-custom') return .2;
        if (slug === 'corrugated-n') return 1;
        if (slug === 'corrugated-f') return 1.2;
        if (slug === 'corrugated-be') return 4;
        if (slug === 'corrugated-custom') return 1.5;
    }
    if (p.measuredPaperPreset && p.unit === 'mm' && p.construction === 'folding' && !p.flapSizes && !p.options
        && ((p.style === 'double-snap-lock' && p.length === 306 && p.width === 201 && p.depth === 61)
            || (p.style === 'flower-lid-base' && p.length === 100.6 && p.width === 100.6 && p.depth === 100.6)
            || (p.style === 'lock-lid-base' && p.length === 302 && p.width === 302 && p.depth === 251)
            || (p.style === 'roll-lid-base' && p.length === 361 && p.width === 261 && p.depth === 52))) {
        if (slug === 'white-custom' || slug === 'kraft-custom') return .5;
        if (slug === 'art-custom') return .2;
        if (slug === 'corrugated-n') return 1;
        if (slug === 'corrugated-f') return 1.2;
        if (slug === 'corrugated-be') return 4;
        if (slug === 'corrugated-custom') return 1.5;
    }
    // 15001103, 150170 and 15001001 share these picker defaults only on
    // fresh Manufacture presets. Keep manual sizes and saved calipers intact.
    if (p.measuredPaperPreset && p.unit === 'mm' && p.construction === 'folding' && !p.flapSizes
        && ((p.style === 'flip-top-gift' && p.length === 304 && p.width === 304 && p.depth === 101)
            || (p.style === 'flip-top-insert' && p.length === 313 && p.width === 202 && p.depth === 62)
            || (p.style === 'square-mailer' && p.length === 150 && p.width === 150 && p.depth === 50))) {
        if (slug === 'white-custom' || slug === 'kraft-custom') return .5;
        if (slug === 'art-custom') return .2;
        if (slug === 'corrugated-custom') return 1.5;
        if (slug === 'corrugated-n') return 1;
        if (slug === 'corrugated-f') return 1.2;
        if (slug === 'corrugated-be' && p.style !== 'square-mailer') return 4;
    }
    if (measuredFlipGiftStock(p)) {
        if (slug === 'corrugated-bb') return 6;
        if (slug === 'corrugated-bc' || slug === 'corrugated-ab') return 7;
    }
    // Native 151010 drawings and live defaults at the catalogue Manufacture settings.
    if (p.style === 'fefco-0409' && p.measuredPaperPreset && p.unit === 'mm'
        && p.construction === 'corrugated' && p.length === 305 && p.width === 202 && p.depth === 62
        && !Object.keys(p.flapSizes ?? {}).length) {
        if (slug === 'corrugated-n') return 1;
        if (slug === 'corrugated-f') return 1.2;
        if (slug === 'corrugated-be') return 4;
        if (slug === 'corrugated-custom') return 1.5;
        if (slug === 'white-custom' || slug === 'kraft-custom') return .5;
        if (slug === 'art-custom') return .2;
    }
    // Start new custom stock selections at the measured 102610 values,
    // even when the previous stock was a different flute or paper.
    if (p.style === 'straight-tuck' && p.giftTuck102610 !== undefined && p.measuredPaperPreset) {
        if (slug === 'corrugated-custom') return 1.5;
        if (['white-custom', 'kraft-custom', 'art-custom'].includes(slug)) return .5;
    }
    if (isTrayHandle120290(p) || (p.style === 'house-gift' && p.measuredPaperPreset)) {
        if (slug === 'white-custom' || slug === 'kraft-custom') return .5;
        if (slug === 'art-custom') return .2;
        if (slug === 'corrugated-custom') return 1.5;
    }
    if (p.measuredPaperPreset && p.flapSizes?.standard && p.unit === 'mm' && p.construction === 'folding'
        && ((p.style === 'carry-handle' && p.length === 203 && p.width === 150 && p.depth === 52)
            || (p.style === 'hinged-lid-tray' && p.options?.window && p.length === 200 && p.width === 150 && p.depth === 51))) {
        if (slug === 'white-custom' || slug === 'kraft-custom') return .5;
        if (slug === 'art-custom') return .2;
        if (slug === 'corrugated-custom') return 1.5;
    }
    if (p.style === 'hinged-lid-tray' && p.measuredPaperPreset && p.flapSizes?.standard && !p.options?.window
        && p.unit === 'mm' && p.construction === 'folding' && p.length === 265 && p.width === 267 && p.depth === 47) {
        if (slug === 'white-custom' || slug === 'kraft-custom') return .5;
        if (slug === 'art-custom') return .2;
        if (slug === 'corrugated-custom') return 1.5;
    }
    if (p.measuredPaperPreset && p.construction === 'folding' && p.unit === 'mm' && !p.flapSizes
        && ((p.style === 'cake-gable' && p.length === 220 && p.width === 110 && p.depth === 120 && !p.options)
            || (p.style === 'gable' && p.options?.window && p.options.bottom === 'snap-lock'
                && p.length === 300 && p.width === 150 && p.depth === 180))) {
        if (slug === 'white-custom' || slug === 'kraft-custom') return .5;
        if (slug === 'art-custom') return .2;
        if (slug === 'corrugated-n') return 1;
        if (slug === 'corrugated-f') return 1.2;
        if (slug === 'corrugated-be') return 4;
        if (slug === 'corrugated-custom') return 1.5;
    }
    if ((isCream10201103(p) || isHangingDisplay102660(p)) && ['white-custom', 'kraft-custom', 'art-custom'].includes(slug)) return .5;
    if (isDivider311050(p)) {
        if (slug === 'white-custom' || slug === 'kraft-custom' || slug === 'art-custom') return .5;
        if (slug === 'corrugated-e') return 1.5;
        if (slug === 'corrugated-n' || slug === 'corrugated-f' || slug === 'corrugated-custom') return 1;
    }
    // 161080 caps F at 1 mm and starts the custom selectors at their measured defaults.
    if (p.style === 'hex-lid-base' && p.measuredPaperPreset && p.flapSizes?.standard) {
        if (slug === 'corrugated-f' || slug === 'corrugated-custom') return 1;
        if (slug === 'white-custom' || slug === 'kraft-custom') return .5;
    }
    // 109020 and 112030 start custom paper at 0.5 mm.
    if (p.style === 'reverse-tuck' && (p.options?.arcOverlap || p.options?.partyFavor) && p.measuredPaperPreset
        && ['white-custom', 'kraft-custom', 'art-custom'].includes(slug)) return .5;
    // The custom white selector in 16001002 starts at 0.5 mm even from E-flute.
    if (p.style === 'lid-base' && p.options?.perfumeLid && p.measuredPaperPreset && slug === 'white-custom') return .5;
    // 181600: custom paper starts at 0.5 (editable 0.2-0.8), art custom at 0.2 (editable 0.2-0.5);
    // N-flute and custom corrugated are both 0.8 mm on Pacdora (box maximum is 0.8, range 0.8-0.8).
    if (p.style === 'tree-holiday' && p.measuredPaperPreset && p.flapSizes?.standard) {
        if (slug === 'white-custom' || slug === 'kraft-custom') return .5;
        if (slug === 'art-custom') return .2;
        if (slug === 'corrugated-n' || slug === 'corrugated-custom') return .8;
    }
    if (p.style === 'flip-top-handle' && p.flapSizes?.standard) {
        if (slug === 'white-custom' || slug === 'kraft-custom') return .5;
        if (slug === 'art-custom') return .2;
        if (slug === 'corrugated-custom') return 1.5;
    }
    if (p.style === 'octagon-flip-top') return octagon158080Caliper(p, slug);
    const stock = slug === 'corrugated-n' ? 1 : slug === 'corrugated-f' ? 1.2 : slug === 'corrugated-be' ? 4 : undefined;
    if (stock === undefined) return library;
    if ((p.style === 'tuck-top-display' || p.style === 'burger') && p.flapSizes?.standard && slug === 'corrugated-n') return .8;
    // 10263003 offers N from 0.8 to 1 mm and locks F at 1 mm. Both start at 1 mm.
    if (p.style === 'macaron' && p.flapSizes?.standard && (slug === 'corrugated-n' || slug === 'corrugated-f')) return 1;
    // The 112730 selector locks N to 0.8 mm at this Manufacture preset.
    if (p.style === 'hexagon-tuck-variation' && p.flapSizes?.standard && p.white350Pose !== undefined && slug === 'corrugated-n') return .8;
    // 151120 starts both flutes at 1 mm, with distinct corner reliefs.
    if (p.frontTab151120 && p.style === 'flip-top' && (slug === 'corrugated-n' || slug === 'corrugated-f')) return 1;
    // 116011 starts both N and F at 1 mm, with a 4 mm return over the ridge.
    if (p.sealEndStock && p.style === 'seal-end' && (slug === 'corrugated-n' || slug === 'corrugated-f')) return 1;
    if (p.cakeBagStock && (slug === 'corrugated-n' || slug === 'corrugated-f')) return 1;
    // 246060 and 10201104 cap F at 1 mm. Both N and F start at that caliper.
    if ((p.style === 'folder' || p.style === 'buttonhole-ampoule') && p.flapSizes?.standard && (slug === 'corrugated-n' || slug === 'corrugated-f')) return 1;
    if (p.style === 'reverse-tuck' && !isManufactureTemplate(p)) {
        const o = p.options ?? {};
        const known = Object.entries(o).every(([k, v]) => !v || ['window', 'hangTab', 'doubleTray'].includes(k)
            || (k === 'bottom' && (v === 'auto-lock' || v === 'tuck')));
        return known ? stock : library;
    }
    if (isManufactureTemplate(p) || ['mailer', 'tray', 'flip-top-gift', 'hex-lid-base', 'popcorn', 'cord-gable', 'flip-top-easy', 'hinged-lid-tray'].includes(p.style)
        || p.options?.perfumeLid || p.options?.lockFlipTop) return stock;
    return library;
}

// Switching away from Kraft 250 restores Manufacture on supported stocks.
// Keep a saved choice intact for the next visit to that stock.
export function telescopicEditorMode(params: BoxParams, stock?: string) {
    if (isTelescopic161015(params, stock)) return params.telescopicSizeMode ?? 'manufacture';
    if (isTelescopic161015(params, stock, 'manufacture')) return 'manufacture';
    return undefined;
}

/** Supply stock identifiers only for rendering. Saved designs keep their own dimensions. */
export function drawingForMaterial(params: BoxParams, stock: string): BoxParams {
    if (publicHscProfile(params, stock)) return { ...params, measuredEditorStock: stock };
    if (isPublicRsc(params, stock)) {
        return { ...params, measuredEditorStock: stock, options: { rscReference: 'pacdora-200010-b3-manufacture-v1' } };
    }
    if (isInsert310016(params) || (params.measuredPaperPreset && (isDisplay171002Preset(params) || isDisplay171002PublicSize(params)))) {
        return { ...params, measuredEditorStock: stock };
    }
    if (params.measuredPaperPreset && (params.style === 'rsc' || params.style === 'full-overlap' || params.style === 'half-slotted')) {
        return { ...params, measuredEditorStock: stock, ...(params.style === 'half-slotted' ? { halfSlotted201010: stock === 'corrugated-b' } : {}) };
    }
    if (params.style === 'tuck-round-lock') return { ...params, measuredEditorStock: stock };
    if (params.style === 'polygonal-lid-181220') return { ...params, measuredEditorStock: stock };
    if (params.style === 'square-lid-base') return { ...params, measuredEditorStock: stock }; // 188260 bleed 3 paper / 5 corrugated
    if (params.style === 'divider-folds') return { ...params, measuredEditorStock: stock };
    if (params.style === 'tuck-snap-lock') return { ...params, measuredEditorStock: stock };
    if (params.style === 'back-open-auto-lock') return { ...params, measuredEditorStock: stock };
    if (params.style === 'double-snap-lock' && params.measuredPaperPreset) return { ...params, measuredEditorStock: stock };
    if (params.style === 'flip-top-insert' && params.measuredPaperPreset) return { ...params, measuredEditorStock: stock };
    if (params.style === 'roll-lid-base' && params.measuredPaperPreset) return { ...params, measuredEditorStock: stock };
    if (params.style === 'fefco-0409' && params.measuredPaperPreset) return { ...params, measuredEditorStock: stock };
    if (params.measuredPaperPreset && (params.style === 'tray' || params.style === 'self-lock-tray' || params.style === 'inserts-dividers' || isEditorInsert(params))) return { ...params, measuredEditorStock: stock };
    if (params.measuredPaperPreset && (params.style === 'flower-lid-base' || params.style === 'double-ears-lid-base' || params.style === 'lock-lid-base' || params.style === 'gift-sleeve' || params.style === 'four-corner-tray'))
        return { ...params, measuredEditorStock: stock };
    if (params.measuredPaperPreset && params.style === 'reverse-tuck' && params.options?.bodyLotion)
        return { ...params, measuredEditorStock: stock };
    if (params.style === 'hinged-lid-tray' && !params.options?.window && params.flapSizes?.standard) {
        return { ...params, pizzaStock: stock };
    }
    if (params.measuredPaperPreset && params.style === 'hinged-lid-tray' && params.options?.window)
        return { ...params, measuredEditorStock: stock };
    if (params.style === 'gable' && params.measuredPaperPreset) return { ...params, measuredEditorStock: stock };
    if (params.style === 'cake-gable' && params.measuredPaperPreset) return { ...params, measuredEditorStock: stock };
    if ((params.style === 'square-mailer' || params.style === 'mailer' || params.style === 'five-panel-folder') && params.measuredPaperPreset) return { ...params, measuredEditorStock: stock };
    if (isTrayHandle120290(params)) return { ...params, measuredEditorStock: stock };
    if (isHangingDisplay102660(params)) return { ...params, measuredEditorStock: stock };
    if (params.style === 'straight-tuck' && params.giftTuck102610 !== undefined && params.measuredPaperPreset)
        return { ...params, measuredEditorStock: stock, giftTuck102610: stock === 'white-350g' };
    if (isCream10201103(params)) return { ...params, measuredEditorStock: stock };
    if (isDivider311050(params)) return { ...params, measuredEditorStock: stock };
    if (params.style === 'polygon' && params.measuredPaperPreset) return {
        ...params, measuredEditorStock: stock,
        ...(params.options?.sides === 6 && { white350Pose: stock === 'white-350g' }),
    };
    if (params.snapLock102010 && params.measuredPaperPreset && params.style === 'reverse-tuck' && params.options?.bottom === 'snap-lock') return { ...params, measuredEditorStock: stock };
    if (params.autoLock105014 && params.measuredPaperPreset && params.style === 'reverse-tuck')
        return { ...params, measuredEditorStock: stock, white350Pose: stock === 'white-350g' };
    if (params.style === 'octagon-flip-top') return { ...params, measuredEditorStock: stock };
    if (params.flapSizes?.standard && params.style === 'hexagon-tuck-variation' && params.white350Pose !== undefined)
        return { ...params, measuredEditorStock: stock, white350Pose: stock === 'white-350g' };
    if (params.frontTab151120 && params.style === 'flip-top') return { ...params, measuredEditorStock: stock };
    if (params.pillow187000 && params.style === 'pillow') return { ...params, measuredEditorStock: stock };
    if (params.sleeve240012 && params.style === 'sleeve') return { ...params, measuredEditorStock: stock };
    if (params.style === 'flip-top-renovate') return { ...params, measuredEditorStock: stock };
    if (params.style === 'flip-top-handle' && params.flapSizes?.standard) return { ...params, measuredEditorStock: stock };
    if (params.drawer128030 && params.style === 'drawer') return { ...params, measuredEditorStock: stock };
    if (params.style === 'carry-handle' && !params.options?.window && params.flapSizes?.standard) {
        return { ...params, carryStock: stock };
    }
    if (params.flapSizes?.standard && (params.measuredPaperPreset || ['cube', 'macaron', 'tuck-top-display', 'burger', 'shopping-bag', 'flip-cover-151070', 'hook-window', 'tuck-tongue-inserts', 'tuck-lid', 'tuck-lid-110090', 'christmas-heart-112060', 'barbie-favor-112100', 'tuck-roof-type', 'tuck-bottom-buckles'].includes(params.style))) {
        return { ...params, measuredEditorStock: stock };
    }
    if (params.sealEndStock !== undefined && params.style === 'seal-end') return { ...params, sealEndStock: stock };
    if (params.cakeBagStock !== undefined) return { ...params, cakeBagStock: stock };
    if (params.fishHangStock !== undefined) return { ...params, fishHangStock: stock };
    if (params.white350Pose !== undefined) return { ...params, white350Pose: stock === 'white-350g' };
    if (params.halfSlotted201010 !== undefined) return { ...params, halfSlotted201010: stock === 'corrugated-b' };
    if (params.giftTuck102610 !== undefined) return { ...params, giftTuck102610: stock === 'white-350g' };
    if (params.reverseTuck100010) return { ...params, reverseTuckStock: stock };
    if (params.style === 'flip-top-gift') {
        if (params.measuredPaperPreset) return {
            ...params, measuredEditorStock: stock,
            ...(stock === 'white-300g' && { flipTopGiftWhite300Profile: true }),
            ...(stock === 'white-350g' && { flipTopGiftWhite350Profile: true }),
        };
        if (stock === 'white-300g') return { ...params, flipTopGiftWhite300Profile: true };
        if (stock === 'white-350g') return { ...params, flipTopGiftWhite350Profile: true };
    }
    if (params.style === 'lid-base' && !params.options?.perfumeLid) {
        const mode = telescopicEditorMode(params, stock);
        if (mode) return { ...params, telescopicStock: stock, telescopicSizeMode: mode };
    }
    return params;
}
