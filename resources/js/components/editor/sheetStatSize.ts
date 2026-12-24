import { measuredDimensionValue } from '@/lib/dieline/geometry';

// Use two-decimal labels for measured catalogue routes, including material checks.
const preciseSheetRoutes = new Set([
    'arc-overlap-lids-box', 'snap-lock-bottom-box', 'tuck-end-box-snap-lock', 'straight-tuck', 'reverse-tuck',
    'shopping-bag', 'carry-handle-box', 'tuck-top-tray', 'hexagon-box', 'octagon-box',
    'envelope', 'drawer-box', 'lid-base-box', 'tray', 'mailer-box', 'flip-top-gift-box',
    'window-box', 'hanging-window-box', 'auto-lock-bottom-box', 'presentation-folder',
    'bakery-window-box', 'popcorn-box', 'roofing-cord-buckle-bottom-box', 'custom-dimensions-boxes-with-lid',
    'square-double-opening-perfume-box', 'deep-square-perfume-box', 'double-door-rigid-gift-box', 'double-door-open-luxury-box',
    'perfume-box-with-lid', 'lock-flip-top-152020', 'easy-flip-top-box',
    'buttonhole-face-cream-box', 'buttonhole-ampoule-box', 'cake-box-with-window', 'custom-dimensions-boxes-with-lid',
    'hanging-display-box',
    'tray-boxes-handle',
    'party-favor-box',
    'custom-dimensions-inserts-dividers-supports',
    'custom-dimensions-tuck-end-folding-inserts',
    'body-lotion-box',
    'gable-box',
    'fefco-0409-gift',
    'five-panel-folder',
    'self-lock-tray',
    'four-corner-tray',
    'shipping-box',
    'custom-dimensions-inserts-dividers-one-piece',
    'custom-dimensions-inserts-dividers-folds',
    'custom-dimensions-inserts-dividers-full-covered',
    'seal-end',
    'burger-box',
    'sleeve',
    'rigid-lid-base',
    'luxury-box-with-lid', 'hand-cream-box-with-lid',
    'flip-top-box',
    'pillow-box',
    'custom-dimensions-flip-top-flip-covers', 'boxes-with-lid-flower-types', 'box-with-lid-body-lotion', 'open-gift-box',
]);

/** Formats an already generated sheet in mm; never changes manufacturing inputs. */
export function formatSheetStatSize(slug: string | null | undefined, box: { width: number; height: number }): string {
    const precise = !!slug && preciseSheetRoutes.has(slug);
    const format = (mm: number) => precise ? measuredDimensionValue(mm) : Math.round(mm);
    return `${format(box.width)} × ${format(box.height)}`;
}
