/**
 * Pacdora 106010 parametric flap sizes, from its DXFs downloaded
 * 2026-12-24 (sess-1338815756, white 350g t=0.5, Manufacture):
 *   -10  72.36 x 36.36 x 96.96   sheet 229.94 x 174.75, glue 13
 *   -15 120.6  x 60.6  x 161.6   sheet 377.9  x 284.75, glue 16
 *   -17 180.9  x 90.9  x 242.4   sheet 562.1  x 430.5,  glue 19
 * Each size below is read off those three nets (crease to crease /
 * cut to cut, normalized to the cut outline's top-left) and tabled
 * against the box width W: linear between the measured widths and
 * clamped to the measured min/max outside them, so the three DXF
 * sizes reproduce exactly and no size extrapolates past a measured
 * flap. Interpolation between the points is unverified on Pacdora.
 *
 * Constant at all three sizes (kept where they already live):
 * glue lean 15deg with foot radius 21/16 x glue width, tuck inset
 * 0.5, shoulder drop 0.75, nick 0.5, lock radius 0.5, dust angle
 * 13deg, dust gap 0.3, dust shoulder 3 x 3, dust lid foot 3.5 x 3.5,
 * dust lid top inset 4.5, dust relief r0.65 at t=0.5, auto-lock
 * step 4, hook/tab radius 4, hook lean 5deg, side lean 20deg,
 * bottom gap 0.4, bottom relief r0.5/centre 0.3 at t=0.5, crease
 * insets (dust 0.4204, stand-off 1.065, bottom 0.4 at t=0.5) and
 * bleed 3 on paper (5 on corrugated, from the flute DXFs).
 * Board-dependent crease/relief offsets stay in backOpen106010Board.
 */
const WIDTHS = [36.36, 60.6, 90.9] as const;

/** Linear between the measured widths, clamped to min/max outside. */
const atWidth = (values: readonly [number, number, number], W: number): number => {
    if (W <= WIDTHS[0]) return values[0];
    for (let i = 1; i < WIDTHS.length; i++) {
        if (W <= WIDTHS[i]) {
            const v = values[i - 1] + ((values[i] - values[i - 1]) * (W - WIDTHS[i - 1])) / (WIDTHS[i] - WIDTHS[i - 1]);
            return Math.round(v * 10000) / 10000;
        }
    }
    return values[WIDTHS.length - 1];
};

export function backOpen106010Flaps(L: number, W: number, D: number) {
    return {
        /** Glue flap width: 13 / 16 / 19, never wider than the side wall. */
        glue: Math.min(atWidth([13, 16, 19], W), Math.max(1, W - 2)),
        /** Tuck reach from its crease: 13 / 15 / 25, at most half the depth. */
        tuck: Math.min(atWidth([13, 15, 25], W), D > 0 ? D / 2 : Infinity),
        /** Tuck corner radius: 7 / 8 / 13. */
        tuckRadius: atWidth([7, 8, 13], W),
        /** Lid shoulder (lock cut) width: 8 / 8 / 11. */
        lock: Math.min(atWidth([8, 8, 11], W), Math.max(1, L * 0.2)),
        /** Dust flap height: 25 / 38 / 58, the pair meeting inside L. */
        dust: Math.min(atWidth([25, 38, 58], W), L > 0 ? L * 0.45 : Infinity),
        /** Dust corner radius: 6 / 9 / 14. */
        dustRadius: atWidth([6, 9, 14], W),
        /** Dust far-end straight foot: 6 / 6 / 9. */
        dustFoot: atWidth([6, 6, 9], W),
        /** Auto-lock hook past the W/2 line: 11 / 18 / 27.5. */
        autoHook: atWidth([11, 18, 27.5], W),
        /** Auto-lock corner V relief: 4.046 / 5.46 / 5.46 (capped). */
        autoRelief: atWidth([4.046, 5.46, 5.46], W),
        /** Auto-lock glue-tab side inset: 0.5 / 2 / 2 (capped). */
        autoTabGap: atWidth([0.5, 2, 2], W),
    };
}
