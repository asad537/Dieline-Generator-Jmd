import type { BoxParams, DielineResult, Panel, Pt } from '../../../types/design';
import { resolveFlaps } from '../flaps';
import { pt, rect } from '../geometry';
import { buildDielineResult } from '../result';
import { clamp, dims, hinge } from './parts';

/**
 * Pacdora 110090 "Tuck-end (lid)" — a heart-tab gift carton, NOT the 110900 tuck-lid
 * (same URL slug, different template ID, size and shape; identity is slug + ID).
 *
 * Reference evidence (2026-12-23, public page, no login): factory 164 × 164 × 270 mm
 * Manufacture, white-350g t=0.5. The free DXF download at those defaults contains two
 * one net (x 30…710.5, y 63…592 in DXF coordinates; sheet x = DXF x − 30,
 * sheet y = 448 − DXF y); cut bounds are 680.5 × 529 mm, exactly the editor
 * Design area 26.7913 × 20.8268 in. Wall row: glue 25 tapered 15°, panels
 * 164/164/164/163.5 (last wall trimmed 0.5), height 270. Top: lid flaps 82 deep
 * (0.5 relief at the root) + true heart tabs 62 deep on panels 1/3 — diagonal
 * sides from a 41-wide base to r21 lobes centred ±20, dip 47.403 below the base —
 * with a 3 × 40 centre slit; trapezoidal tuck flaps 103 deep on panels 2/4, shoulder
 * 81 wide at 82 deep, two r4-cornered tip lobes split by a 2-wide slit running from
 * the tip through the 82-deep tip crease to 52 deep. Bottom closure 115 deep:
 * notched rectangles (55-wide, 33-deep, r8 notch) on panels 1/3 and mirrored
 * diagonal trapezoids (76.5 deep) on panels 2/4. Creases: top hinges full width,
 * bottom hinges inset 0.4, verticals stopping 0.2 short of the bottom, heart and
 * tuck-tip hinges split by their slits. All read point-by-point from the DXF.
 * Fixture: resources/js/fixtures/dielines/tuck-lid-110090-164x164x270-white-350g-0.5mm-reference.dxf
 *
 * Thickness behaviour is per-template (authoritative sweep 2026-12-23): every
 * paper grade (white/kraft/art) is exactly 680.5 × 529 mm and every corrugated
 * grade (N/F/E/B/C/BE/Custom) exactly 680 × 529 mm — a step by category, not
 * a thickness interpolation (see tuckLid110090Trim).
 * The relief inset, centre slit
 * and notch geometry move with t, keeping every thickness' cut path distinct.
 * Inner ≈ manufacture − (1.2t, 1.2t, 3.2t), Outer ≈ manufacture + 0.8t (fitted to the
 * editor Info values at t=0.27…0.55; see docs note). Picker swept 2026-12-23:
 * white 210–400g + Custom on; kraft 120g greyed, 190/250/350g + Custom on
 * (0.26/0.33/0.46; an earlier 200/300/400 report was wrong); art 200/350g +
 * Custom on (0.2/0.32); corrugated N/F/E/B/C/BE + Custom on (1/1.2/1.5/3/4/4,
 * Custom 1.5 in 0.8–4), A and every multiwall greyed. Internal geometry at
 * Corrugated DXFs 2026-12-24 (sess-27499702): N t1, F t1.2, E t1.5, B t2.5
 * (edited) and t3, C/BE t4 — bleed 5 at every flute (paper 3), design 680x529.
 * Every thickness-driven feature is piecewise-linear through measured points
 * t=[0.5,1,1.2,1.5,2.5,3,4] (meas()), so each flute and edited B 2.5 is exact
 * vs its DXF edge-to-edge (cut/crease/bleed); between points interpolates.
 */
export const TUCK_LID_110090_REFERENCE = {
    id: 110090,
    size: [164, 164, 270] as const,
    designArea: { width: 680.5, height: 529 },
    /** Editor Info at factory size, mm, by board thickness. */
    info: [
        { t: 0.27, inner: 163.70, outer: 164.24, outerDepth: 270.24, cutIn: 152.4319, creaseIn: 103.2409 },
        { t: 0.35, inner: 163.58, outer: 164.29, outerDepth: 270.30, cutIn: 152.4772, creaseIn: 103.2283 },
        { t: 0.42, inner: 163.48, outer: 164.33, outerDepth: 270.34, cutIn: 152.5169, creaseIn: 103.2173 },
        { t: 0.5, inner: 163.40, outer: 164.40, outerDepth: 270.40, cutIn: 152.5634, creaseIn: 103.2047 },
        { t: 0.55, inner: 163.34, outer: 164.40, outerDepth: 270.40, cutIn: 152.5909, creaseIn: 103.1969 },
    ],
} as const;

/**
 * Last-wall trim is a category step (sweep 2026-12-23): paper grades trim
 * 0.5 mm (overall 680.5 wide), corrugated grades trim 1.0 mm (overall 680),
 * at every caliper — no interpolation. Stock slug decides when known
 * (custom paper reaches 0.8, custom corrugated starts at 0.8); otherwise
 * thickness past the paper range is treated as corrugated.
 */
export function tuckLid110090Trim(t: number, stock?: string): number {
    if (stock) return stock.startsWith('corrugated-') ? 1 : 0.5;
    return t > 0.8 ? 1 : 0.5;
}

/** Relief inset at flap roots: 0.5 mm at t=0.5 (DXF), moving with board. */
export function tuckLid110090Relief(t: number, base = 0.5): number {
    // Lid relief measured = t capped at 2: 0.5/1/1.2/1.5/2/2/2 at DXF points.
    return Math.max(0.05, base - 0.5 + meas(t, [0.5, 1, 1.2, 1.5, 2, 2, 2]));
}

const MEAS_T = [0.5, 1, 1.2, 1.5, 2.5, 3, 4];
/** Piecewise-linear through DXF-measured values at MEAS_T; clamped outside. */
function meas(t: number, v: number[]): number {
    if (t < MEAS_T[0]) return v[0] + ((v[1] - v[0]) * (t - MEAS_T[0])) / (MEAS_T[1] - MEAS_T[0]); // paper grades below 0.5
    for (let i = 1; i < MEAS_T.length; i++) {
        if (t <= MEAS_T[i]) return v[i - 1] + ((v[i] - v[i - 1]) * (t - MEAS_T[i - 1])) / (MEAS_T[i] - MEAS_T[i - 1]);
    }
    return v[v.length - 1];
}

/** Arc points in sheet coordinates; angles are DXF (y-up) degrees, so y flips. */
function arcPts(cx: number, cy: number, rx: number, ry: number, fromDeg: number, toDeg: number, steps = 24): Pt[] {
    const angles = Array.from({ length: steps + 1 }, (_, i) => fromDeg + ((toDeg - fromDeg) * i) / steps);
    // Keep cardinal points exact (lobe tops, arc ends) instead of sampling past them.
    for (const cardinal of [-360, -270, -180, -90, 0, 90, 180, 270]) {
        if (cardinal > Math.min(fromDeg, toDeg) && cardinal < Math.max(fromDeg, toDeg)) angles.push(cardinal);
    }
    angles.sort((a, b) => (fromDeg <= toDeg ? a - b : b - a));
    return angles.map((deg) => {
        const a = (deg * Math.PI) / 180;
        return pt(cx + rx * Math.cos(a), cy - ry * Math.sin(a));
    });
}

/**
 * The DXF heart, exact at factory size: base segment 41 wide at the lid edge,
 * straight diagonal sides out to (∓37.904, −30.026), then r21 lobes centred
 * (±20, −41) meeting at the centre dip (0, −47.403); lobe tops at −62.
 * A true heart — pointed V at the base corners, not a rounded blob.
 */
function heartTab(cx: number, baseY: number, height: number, panelWidth: number, shift = 0): Pt[] {
    const sx = panelWidth / 164;
    const sy = height / 62;
    const diag = 37.904 + shift;
    const left = arcPts(cx - 20 * sx, baseY - 41 * sy, 21 * sx, 21 * sy, -148.4936894739361, -342.2472098380533);
    const right = arcPts(cx + 20 * sx, baseY - 41 * sy, 21 * sx, 21 * sy, 162.24720983805332, -31.50631052606395);
    return [
        pt(cx - 20.5 * sx, baseY),
        pt(cx - diag * sx, baseY - 30.026 * sy),
        ...left.slice(1),
        ...right.slice(1),
        pt(cx + 20.5 * sx, baseY),
    ];
}

export function tuckLid110090Panels(params: BoxParams): Panel[] {
    const { L, W, D, t } = dims(params);
    const f = resolveFlaps(params);
    const relief = tuckLid110090Relief(t, f.relief);
    const slitWidth = Math.max(0.8, f.slotWidth - 3 + meas(t, [3, 4.5, 5.3, 6.5, 9.5, 10.5, 12.5]));
    const slitLength = Math.max(4, f.slitLength - 40 + meas(t, [40, 39.75, 39.55, 39.25, 38.25, 37.75, 36.75]));
    const hingeGap = meas(t, [0.2, 0.2, 0.2, 0.3, 0.5, 0.7, 0.8]);
    const bottomRelief = Math.max(0.05, f.relief - 0.5 + meas(t, [0.5, 0.5, 0.5, 1, 1.5, 2, 2.5]));
    const glue = f.glue;
    const widths = [L, W, L, Math.max(10, W - tuckLid110090Trim(t, params.measuredEditorStock))];
    const xs = [glue];
    for (const w of widths) xs.push(xs[xs.length - 1] + w);
    const ids = ['back', 'side-1', 'front', 'side-2'];
    const names = ['Back', 'Side 1', 'Front', 'Side 2'];
    const panels: Panel[] = [];

    // Walls. Front is the root; the tube wraps back → side-1 → front → side-2 → glue.
    const parents: (string | undefined)[] = ['side-1', 'front', undefined, 'front'];
    const hingeX = [xs[1], xs[2], 0, xs[3]];
    for (let i = 0; i < 4; i++) {
        const hole = params.options?.window && ids[i] === 'front'
            ? [rect(xs[i] + L * 0.25, D * 0.3, L * 0.5, D * 0.35)]
            : undefined;
        panels.push({
            id: ids[i],
            name: names[i],
            polygon: rect(xs[i], 0, widths[i], D),
            ...(parents[i] ? { parentId: parents[i], hinge: hinge(pt(hingeX[i], 0), pt(hingeX[i], D - meas(t, [0.2, 0.2, 0.2, 0.3, 0.5, 0.7, 0.8]))) } : {}),
            foldAngle: parents[i] ? 90 : 0,
            foldStage: [0, 0.3],
            side: 'outside',
            ...(hole ? { holes: hole } : {}),
        });
    }
    const taper = Math.min(D * 0.2, glue * Math.tan(((f.glueAngle ?? 15) * Math.PI) / 180)); // DXF top taper constant, bottom +hingeGap
    panels.push({
        id: 'glue',
        name: 'Glue Flap',
        polygon: [pt(0, taper), pt(glue, 0), pt(glue, D), pt(0, D - taper - meas(t, [0, 0.2, 0.2, 0.3, 0.5, 0.7, 0.8]))],
        hinge: hinge(pt(glue, 0), pt(glue, D - meas(t, [0.2, 0.2, 0.2, 0.3, 0.5, 0.7, 0.8]))),
        parentId: 'back',
        foldAngle: 90,
        foldStage: [0.05, 0.35],
        side: 'inside',
    });

    // Top closure: heart-tab lid flaps on panels 1/3, trapezoidal tuck flaps on 2/4.
    // Every coordinate below is the DXF's at factory size (see header), scaled by
    // panel width / flap depth for other sizes; `shift` carries the thickness
    // relief so bounds stay fixed while the cut moves with t.
    for (let i = 0; i < 4; i++) {
        const x = xs[i];
        const w = widths[i];
        const cx = x + w / 2;
        const sx = Math.min(L, W) / 164;
        if (i % 2 === 0) {
            const depth = f.lidFlap;
            const half = slitWidth / 2;
            const slitEnd = -depth + slitLength;
            panels.push({
                id: `lid-${ids[i]}`,
                name: `Heart Lid ${i / 2 + 1}`,
                // Relief-inset rectangle; the centre slit is a notch in its top
                // edge (3 wide, 40 long, r1.5 end), exactly as cut in the DXF.
                polygon: [
                    pt(x + relief, -relief), pt(x + relief, -depth), pt(cx - half, -depth),
                    pt(cx - half, slitEnd),
                    ...arcPts(cx, slitEnd, half, half, 180, 360, 12).slice(1),
                    pt(cx + half, -depth), pt(x + w - relief, -depth), pt(x + w - relief, -relief),
                ],
                hinge: hinge(pt(x, 0), pt(x + w, 0)),
                parentId: ids[i],
                foldAngle: 90,
                foldStage: [0.55, 0.8],
                side: 'outside',
            });
            panels.push({
                id: `heart-${ids[i]}`,
                name: `Heart Tab ${i / 2 + 1}`,
                polygon: heartTab(cx, -depth, f.lidTab, w),
                hinge: hinge(pt(cx - 20.5 * sx, -depth), pt(cx + 20.5 * sx, -depth)),
                hingeGaps: [{ a: pt(cx - half, -depth), b: pt(cx + half, -depth) }],
                parentId: `lid-${ids[i]}`,
                // Pacdora closed 3D (verified 2026-12-23): the lid flaps shut
                // flat and the heart tabs fold UP upright at the centre hinge,
                // interlocked as one merged heart silhouette above the flat
                // top — not flat in the top plane over the opposite lid.
                // Negative because the heart already points inward once its
                // lid is shut; +90 would dive it inside the box.
                foldAngle: -90,
                foldStage: [0.8, 1],
                side: 'outside',
                // No stack lift: both hearts' inside caps meet in the centre
                // plane and their boards extend outward, back to back, so
                // each side shows that heart's OUTSIDE face and the merged
                // silhouette stays centred. Layers 1/2 lifted each heart
                // toward its own wall, crossing them over: the front heart
                // ended in front showing its inside face, offset by up to
                // two boards on thick stock.
                stackLayer: 0,
            });
        } else {
            const depth = f.tuck;
            const sy = depth / 103;
            const shoulderY = -82 * sy;
            const stepY = -meas(t, [82.5, 83, 83, 83, 83, 84, 84]) * sy;
            const tipSideY = -meas(t, [99, 99, 99, 99, 99, 100, 100]) * sy;
            const tipY = -depth;
            // Slit: 2 wide at factory, from the tip through the tip crease
            // (82 deep) to 52 deep, r1 end — not floating inside the flap.
            const slitHalf = Math.max(0.4, meas(t, [1, 1.25, 1.45, 1.75, 2.75, 3.25, 4.25]) * sx); // tuck slit 2 @t.5 -> 6.5 @t3
            const slitEndY = -meas(t, [52, 52.25, 52.45, 52.75, 53.75, 54.25, 55.25]) * sy;
            const sh = 40.5 * sx;
            const lobe = meas(t, [41, 41.5, 41.7, 42, 42.5, 42.5, 42.5]) * sx;
            const tipIn = meas(t, [37, 37.5, 37.7, 38, 38.5, 39.5, 39.5]) * sx;
            const tipInner = meas(t, [5, 5.25, 5.45, 5.75, 6.75, 6.25, 7.25]) * sx;
            const r4x = meas(t, [4, 4, 4, 4, 4, 3, 3]) * sx;
            const r4y = meas(t, [4, 4, 4, 4, 4, 3, 3]) * sy;
            panels.push({
                id: `tuck-${ids[i]}`,
                name: `Tuck Flap ${i === 1 ? 1 : 2}`,
                polygon: [
                    pt(x, 0),
                    pt(x + 0.447 * sx, -0.276 * sy),
                    pt(cx - sh, shoulderY),
                    pt(cx - lobe, stepY),
                    pt(cx - lobe, tipSideY),
                    ...arcPts(cx - tipIn, tipSideY, r4x, r4y, 180, 90, 8).slice(1),
                    pt(cx - tipInner, tipY),
                    ...arcPts(cx - tipInner, tipSideY, r4x, r4y, 90, 0, 8).slice(1),
                    pt(cx - slitHalf, slitEndY),
                    ...arcPts(cx, slitEndY, slitHalf, slitHalf, 180, 360, 8).slice(1),
                    pt(cx + slitHalf, tipSideY),
                    ...arcPts(cx + tipInner, tipSideY, r4x, r4y, 180, 90, 8).slice(1),
                    pt(cx + tipIn, tipY),
                    ...arcPts(cx + tipIn, tipSideY, r4x, r4y, 90, 0, 8).slice(1),
                    pt(cx + lobe, stepY),
                    pt(cx + sh, shoulderY),
                    pt(x + w - 0.447 * sx, -0.276 * sy),
                    pt(x + w, 0),
                ],
                hinge: hinge(pt(x, 0), pt(x + w, 0)),
                // The tip crease at 82 deep, split by the slit (DXF folds).
                creases: [
                    { a: pt(cx - sh, shoulderY), b: pt(cx - slitHalf, shoulderY) },
                    { a: pt(cx + slitHalf, shoulderY), b: pt(cx + sh, shoulderY) },
                ],
                parentId: ids[i],
                foldAngle: 90,
                foldStage: [0.4, 0.65],
                side: 'outside',
            });
        }
    }

    // Bottom closure (115 deep at factory): notched rectangles on panels 1/3,
    // mirrored diagonal trapezoids on 2/4 — as read from the DXF.
    const bottom = f.dust;
    const k = bottom / 115;
    for (let i = 0; i < 4; i++) {
        const x = xs[i];
        const w = widths[i];
        const cx = x + w / 2;
        const sx = Math.min(L, W) / 164;
        const rootY = D + meas(t, [0.3, 0.3, 0.3, 0.7, 1, 1.3, 1.7]) + (f.relief - 0.5);
        let polygon: Pt[];
        if (i % 2 === 0) {
            const notchHalf = meas(t, [27.5, 27.5, 27.5, 27, 26.5, 26, 25.5]) * sx;
            const notchY = D + 82 * k;
            const r8x = 8 * sx;
            const r8y = 8 * k;
            polygon = [
                pt(x + bottomRelief, rootY), pt(x + bottomRelief, D + bottom), pt(cx - notchHalf - r8x, D + bottom),
                ...arcPts(cx - notchHalf - r8x, D + bottom - r8y, r8x, r8y, 270, 360, 8).slice(1),
                pt(cx - notchHalf, notchY), pt(cx + notchHalf, notchY),
                pt(cx + notchHalf, D + bottom - r8y),
                ...arcPts(cx + notchHalf + r8x, D + bottom - r8y, r8x, r8y, 180, 270, 8).slice(1),
                pt(x + w - bottomRelief, D + bottom), pt(x + w - bottomRelief, rootY),
            ];
        } else {
            const dir = i === 1 ? 1 : -1;
            const creaseInset = meas(t, [0.4, 0.4, 0.4, 0.714, 1.118, 1.52, 1.833]) + (f.relief - 0.5);
            const rootX = dir > 0 ? x + creaseInset : x + w - (i < 3 ? creaseInset : 0);
            const farX = dir > 0 ? x + w - bottomRelief : x + bottomRelief;
            const diagX = cx;
            polygon = [
                pt(rootX, D),
                pt(diagX, D + meas(t, [54.5, 54.5, 54.5, 55, 55.5, 56, 56.5]) * k),
                pt(diagX, D + meas(t, [68.5, 68.5, 68.5, 69, 68.5, 69, 68.5]) * k),
                ...arcPts(diagX + dir * 8 * sx, D + meas(t, [68.5, 68.5, 68.5, 69, 68.5, 69, 68.5]) * k, 8 * sx, 8 * k, 180, 270, 8).slice(1),
                pt(farX, D + meas(t, [76.5, 76.5, 76.5, 77, 76.5, 77, 76.5]) * k),
                pt(farX, rootY),
            ];
            if (dir < 0) polygon = [pt(rootX, D), pt(farX, rootY), pt(farX, D + meas(t, [76.5, 76.5, 76.5, 77, 76.5, 77, 76.5]) * k),
                ...arcPts(diagX - 8 * sx, D + meas(t, [68.5, 68.5, 68.5, 69, 68.5, 69, 68.5]) * k, 8 * sx, 8 * k, -90, 0, 8).slice(1),
                pt(diagX, D + meas(t, [68.5, 68.5, 68.5, 69, 68.5, 69, 68.5]) * k), pt(diagX, D + meas(t, [54.5, 54.5, 54.5, 55, 55.5, 56, 56.5]) * k)];
        }
        panels.push({
            id: `bottom-${ids[i]}`,
            name: `Bottom Flap ${i + 1}`,
            polygon,
            hinge: hinge(pt(x, D), pt(x + w, D)),
            // DXF bottom creases are inset 0.4 at each end (last panel's right
            // end runs to the sheet edge).
            hingeGaps: [
                { a: pt(x, D), b: pt(x + meas(t, [0.4, 0.4, 0.4, 0.714, 1.118, 1.52, 1.833]) + (f.relief - 0.5), D) },
                ...(i < 3 ? [{ a: pt(x + w - meas(t, [0.4, 0.4, 0.4, 0.714, 1.118, 1.52, 1.833]) - (f.relief - 0.5), D), b: pt(x + w, D) }] : []),
            ],
            parentId: ids[i],
            foldAngle: 90,
            foldStage: [0.3, 0.55],
            side: 'outside',
        });
    }
    return panels;
}

export function generateTuckLid110090(params: BoxParams): DielineResult {
    const { L, W, D, t } = dims(params);
    const f = resolveFlaps(params);
    const result = buildDielineResult(tuckLid110090Panels(params), {
        bleed: clamp(f.bleed, 0, 15),
        tidyBleed: true,
        sizes: {
            inner: { length: L - 1.2 * t, width: W - 1.2 * t, depth: D - 3.2 * t },
            knife: { length: L, width: W, depth: D },
            outer: { length: L + 0.8 * t, width: W + 0.8 * t, depth: D + 0.8 * t },
            foldOffset: t,
        },
    });
    return { ...result, dxfBleed: result.bleedPath.length > 0 };
}
