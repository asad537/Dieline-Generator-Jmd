import type { BoxParams, DielineResult, Panel, Pt } from '../../../types/design';
import { resolveFlaps } from '../flaps';
import { pt, rect } from '../geometry';
import { buildDielineResult } from '../result';
import { clamp, dims, hinge } from './parts';

/**
 * Pacdora 112060 "Christmas fruit gift box" — heart-shaped tuck-end carton,
 * 120 x 120 x 120 mm cube, white board t=0.5 (task evidence 2026-12-24).
 *
 * Reference DXF (signed-in download, saved as fixture
 * resources/js/fixtures/dielines/christmas-heart-112060-120x120x120-white-0.5mm-reference.dxf):
 * layers cuts/folds/bleeds, one net, DXF x 30..525.5, y 63..384 (y up).
 * Cut bounds 495.5 x 321 mm; bleed bounds 485.5 x 327 mm (3 mm bleed, glue
 * unprinted, so bleed starts 3 mm left of panel 1, not of the glue edge).
 * Sheet here: x = DXF x - 30, walls y 0 (top hinge, DXF 279) .. 120 (bottom
 * hinge, DXF 159), top closure negative, bottom closure below 120.
 *
 * Net read point-by-point from the DXF: glue 16 wide, top taper 15 degrees,
 * bottom edge a quadratic spline to (16, 119.8); walls 120/120/120/119.5
 * (last wall trimmed 0.5), height 120, vertical creases stop 0.2 short of
 * the bottom hinge. Panels 1/3 top: lid flap 60 deep, 0.5 relief inset,
 * centre slit 16 wide x 30.5 long with r8 U end, heart tab 45 deep on a
 * 30-wide base: diagonal sides to (cx+-26.736, -82.075), r15 lobes centred
 * (cx+-14, -90), tops -105, centre dip -95.385; heart hinge split by slit.
 * Panels 2/4 top: tuck flap 75 deep, diagonal sides to a 59-wide shoulder
 * at 60 deep (tip crease there, split by the slit), tip lobes 22.5 wide
 * with r1 corners, centre slit 15 wide from the tip to r7.5 U end 37 deep
 * from the wall hinge. Bottom: panels 1/3 flap 96 deep — long diagonal
 * left edge, centre peak 60 deep with r4 notch arcs, right edge inset 3
 * with r4 spline corner and a relief notch at the root, diagonal crease
 * from the peak to (x+112.906, D+7.048); panels 2/4 trapezoid 60 deep,
 * top edge from x+22.238 to x+60. Bottom creases inset 0.4 (last panel's
 * right end runs to the sheet edge). Bleed 3 mm.
 *
 * Corrugated DXFs downloaded 2026-12-24 (sess-1385303146 files -13/-16/-19/
 * -22; -24 is a geometric duplicate of the E-flute file): N t=1, F t=1.2,
 * E t=1.5, B t=3, identified from the relief inset (= t capped at 2) and
 * slit width in each file. Every flute is exactly 495 x 321 mm (last wall
 * trimmed 1, bleed 5, glue unprinted so bleed bounds 489 x 331); the heart,
 * tuck slit (15 wide, r7.5) and wall row do not move. What moves with t —
 * relief/root arcs, lid slit width, tuck lobe/step, bottom relief/root,
 * crease inset, hinge gap, bottom diagonals/notch — is piecewise-linear
 * through the measured points t=[0.5,1,1.2,1.5,3] (meas()), exact at each
 * DXF and interpolated between (unverified between points). Corrugated
 * picker: N/F/E/B + Custom on, C and thicker greyed. See
 * docs/pacdora-reverse-engineering/christmas-heart-112060.md.
 */
export const CHRISTMAS_HEART_112060_REFERENCE = {
    id: 112060,
    slug: 'christmas-heart-112060',
    size: [120, 120, 120] as const,
    /** Cut outline bounds at defaults, mm (DXF). */
    cutBounds: { width: 495.5, height: 321 },
    /** Bleed outline bounds at defaults, mm (DXF; glue unprinted). */
    bleedBounds: { width: 485.5, height: 327 },
    /** Cut bounds on every enabled corrugated flute N/F/E/B, mm (DXF). */
    corrugatedCutBounds: { width: 495, height: 321 },
    /** Bleed bounds on corrugated (5 mm bleed, glue unprinted), mm. */
    corrugatedBleedBounds: { width: 489, height: 331 },
    dxfVerified: true,
} as const;

/** Corrugated board: explicit stock slug, construction, or caliper past paper. */
function isCorrugated(params: BoxParams, t: number): boolean {
    return !!params.measuredEditorStock?.startsWith('corrugated-')
        || params.construction === 'corrugated' || t > 0.8;
}

const MEAS_T = [0.5, 1, 1.2, 1.5, 3];
/** Piecewise-linear through DXF-measured values at MEAS_T; clamped past B-flute. */
function meas(t: number, v: number[]): number {
    if (t < MEAS_T[0]) return v[0] + ((v[1] - v[0]) * (t - MEAS_T[0])) / (MEAS_T[1] - MEAS_T[0]);
    for (let i = 1; i < MEAS_T.length; i++) {
        if (t <= MEAS_T[i]) return v[i - 1] + ((v[i] - v[i - 1]) * (t - MEAS_T[i - 1])) / (MEAS_T[i] - MEAS_T[i - 1]);
    }
    return v[v.length - 1];
}

/** Arc points in sheet coordinates; angles are DXF (y-up) degrees, so y flips. */
function arcPts(cx: number, cy: number, rx: number, ry: number, fromDeg: number, toDeg: number, steps = 24): Pt[] {
    const angles = Array.from({ length: steps + 1 }, (_, i) => fromDeg + ((toDeg - fromDeg) * i) / steps);
    for (const cardinal of [-360, -270, -180, -90, 0, 90, 180, 270]) {
        if (cardinal > Math.min(fromDeg, toDeg) && cardinal < Math.max(fromDeg, toDeg)) angles.push(cardinal);
    }
    angles.sort((a, b) => (fromDeg <= toDeg ? a - b : b - a));
    return angles.map((deg) => {
        const a = (deg * Math.PI) / 180;
        return pt(cx + rx * Math.cos(a), cy - ry * Math.sin(a));
    });
}

/** Quadratic Bezier sample (DXF SPLINE degree 2 with 3 control points). */
function quad(a: Pt, c: Pt, b: Pt, steps = 12): Pt[] {
    return Array.from({ length: steps + 1 }, (_, i) => {
        const u = i / steps;
        const v = 1 - u;
        return pt(v * v * a.x + 2 * v * u * c.x + u * u * b.x,
            v * v * a.y + 2 * v * u * c.y + u * u * b.y);
    });
}

/**
 * The DXF heart, exact at factory size: base 30 wide at the lid edge,
 * diagonal sides out to (cx+-26.736, -22.075 rel. base), r15 lobes centred
 * (cx+-14, -30), tops -45, dip -35.385. Width scales with panel, height
 * with the lidTab flap size.
 */
function heartTab(cx: number, baseY: number, height: number, sx: number): Pt[] {
    const sy = height / 45;
    const lobeY = baseY - 30 * sy;
    const left = arcPts(cx - 14 * sx, lobeY, 15 * sx, 15 * sy, -148.1092081981544, -270);
    const leftDip = arcPts(cx - 14 * sx, lobeY, 15 * sx, 15 * sy, 90, 21.03946978131729);
    const rightDip = arcPts(cx + 14 * sx, lobeY, 15 * sx, 15 * sy, 158.96053021868272, 90);
    const right = arcPts(cx + 14 * sx, lobeY, 15 * sx, 15 * sy, 90, -31.890791801845634);
    return [
        pt(cx - 15 * sx, baseY),
        pt(cx - 26.73584905660377 * sx, baseY - 22.07547169811323 * sy),
        ...left.slice(1),
        ...leftDip.slice(1),
        ...rightDip.slice(1),
        ...right.slice(1),
        pt(cx + 15 * sx, baseY),
    ];
}

export function christmasHeart112060Panels(params: BoxParams): Panel[] {
    const { L, W, D, t } = dims(params);
    const f = resolveFlaps(params);
    const m = Math.min(L, W);
    const sx = m / 120;
    const corrugated = isCorrugated(params, t);
    // Thickness response measured per flute (see header): relief = t capped
    // at 2, lid slit 16/17/17.4/18/19, hinge gap and bottom crease inset
    // step only past F-flute, last-wall trim 0.5 paper / 1 corrugated.
    const relief = Math.max(0.05, f.relief - 0.5 + meas(t, [0.5, 1, 1.2, 1.5, 2]));
    const slotWidth = Math.max(1, f.slotWidth - 16 + meas(t, [16, 17, 17.4, 18, 19]) * sx);
    const hingeGap = meas(t, [0.2, 0.2, 0.2, 0.3, 0.7]);
    const bottomInset = meas(t, [0.4, 0.4, 0.4, 0.714143, 1.519868]) + (f.relief - 0.5);
    const trim = corrugated ? 1 : 0.5;
    const widths = [L, W, L, Math.max(10, W - trim)];
    const xs = [f.glue];
    for (const w of widths) xs.push(xs[xs.length - 1] + w);
    const ids = ['back', 'side-1', 'front', 'side-2'];
    const names = ['Back', 'Side 1', 'Front', 'Side 2'];
    const panels: Panel[] = [];

    // Walls. Front is the root; the tube wraps back -> side-1 -> front -> side-2 -> glue.
    const parents: (string | undefined)[] = ['side-1', 'front', undefined, 'front'];
    const hingeX = [xs[1], xs[2], 0, xs[3]];
    for (let i = 0; i < 4; i++) {
        panels.push({
            id: ids[i],
            name: names[i],
            polygon: rect(xs[i], 0, widths[i], D),
            ...(parents[i] ? { parentId: parents[i], hinge: hinge(pt(hingeX[i], 0), pt(hingeX[i], D - hingeGap)) } : {}),
            foldAngle: parents[i] ? 90 : 0,
            foldStage: [0, 0.3],
            side: 'outside',
            ...(params.options?.window && ids[i] === 'front'
                ? { holes: [rect(xs[i] + L * 0.25, D * 0.3, L * 0.5, D * 0.35)] } : {}),
        });
    }
    // Glue: 15-degree top taper, spline bottom edge (DXF controls above).
    const taper = Math.min(D * 0.2, f.glue * Math.tan(((f.glueAngle ?? 15) * Math.PI) / 180));
    const glueBottomY = D - hingeGap;
    const glueCurveTop = D - (20.395922 + hingeGap) * (D / 120);
    panels.push({
        id: 'glue',
        name: 'Glue Flap',
        polygon: [
            pt(0, taper), pt(f.glue, 0), pt(f.glue, glueBottomY),
            ...quad(pt(f.glue, glueBottomY), pt(0, glueBottomY), pt(0, glueCurveTop)).slice(1),
        ],
        hinge: hinge(pt(f.glue, 0), pt(f.glue, glueBottomY)),
        parentId: 'back',
        foldAngle: 90,
        foldStage: [0.05, 0.35],
        side: 'inside',
    });

    // Top closure: heart-tab lid flaps on panels 1/3, tuck flaps on 2/4.
    for (let i = 0; i < 4; i++) {
        const x = xs[i];
        const w = widths[i];
        const cx = x + w / 2;
        if (i % 2 === 0) {
            const depth = f.lidFlap;
            const half = slotWidth / 2;
            // Slit U centre is fixed 22.5 from the lid edge at every caliper
            // (DXF -37.5); only its radius/width moves with t.
            const slitCentreY = -depth + (f.slitLength - 8) * sx;
            panels.push({
                id: `lid-${ids[i]}`,
                name: `Heart Lid ${i / 2 + 1}`,
                polygon: [
                    // Root relief arcs r=relief, centres on the panel corners.
                    ...arcPts(x, -relief, relief, relief, -90, 0, 8),
                    pt(x + relief, -depth), pt(cx - half, -depth),
                    pt(cx - half, slitCentreY),
                    ...arcPts(cx, slitCentreY, half, half, 180, 360, 12).slice(1),
                    pt(cx + half, -depth), pt(x + w - relief, -depth),
                    ...arcPts(x + w, -relief, relief, relief, 180, 270, 8),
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
                polygon: heartTab(cx, -depth, f.lidTab, sx),
                hinge: hinge(pt(cx - 15 * sx, -depth), pt(cx + 15 * sx, -depth)),
                hingeGaps: [{ a: pt(cx - half, -depth), b: pt(cx + half, -depth) }],
                parentId: `lid-${ids[i]}`,
                // Heart-tab family closed 3D: lid shut flat, hearts fold UP
                // upright at the centre hinge, interlocked back to back.
                foldAngle: -90,
                foldStage: [0.8, 1],
                side: 'outside',
                stackLayer: 0,
            });
        } else {
            const depth = f.tuck;
            const sy = depth / 75;
            const shoulderY = -60 * sy;
            // Lobe/step move with relief: lobe half-width 29.5+relief, step
            // at 60+relief deep (DXF at every flute); tip corner inset follows.
            const stepY = -(60 + relief) * sy;
            const tipSideY = -74 * sy;
            const tipY = -depth;
            const slitHalf = Math.max(0.4, 7.5 * sx); // 15-wide slit at every caliper
            const slitCentreY = -44.5 * sy; // r7.5 U centre; bottom at -37
            const sh = 29.5 * sx;
            const lobe = (29.5 + relief) * sx;
            const tipIn = (28.5 + relief) * sx;
            // Root arc r=relief ends on the diagonal (measured per flute).
            const rootX = meas(t, [0.446641, 0.895137, 1.075058, 1.345503, 1.797753]) * sx;
            const rootY = -meas(t, [0.275251, 0.554209, 0.666849, 0.83696, 1.123596]) * sy;
            const tipInner = 8.5 * sx;
            const r = 1 * sx;
            const ry = 1 * sy;
            panels.push({
                id: `tuck-${ids[i]}`,
                name: `Tuck Flap ${i === 1 ? 1 : 2}`,
                polygon: [
                    pt(x, 0),
                    pt(x + rootX, rootY),
                    pt(cx - sh, shoulderY),
                    pt(cx - lobe, stepY),
                    pt(cx - lobe, tipSideY),
                    ...arcPts(cx - tipIn, tipSideY, r, ry, 180, 90, 8).slice(1),
                    pt(cx - tipInner, tipY),
                    ...arcPts(cx - tipInner, tipSideY, r, ry, 90, 0, 8).slice(1),
                    pt(cx - slitHalf, slitCentreY),
                    ...arcPts(cx, slitCentreY, slitHalf, slitHalf * sy / sx, 180, 360, 12).slice(1),
                    pt(cx + slitHalf, tipSideY),
                    ...arcPts(cx + tipInner, tipSideY, r, ry, 180, 90, 8).slice(1),
                    pt(cx + tipIn, tipY),
                    ...arcPts(cx + tipIn, tipSideY, r, ry, 90, 0, 8).slice(1),
                    pt(cx + lobe, stepY),
                    pt(cx + sh, shoulderY),
                    pt(x + w - rootX, rootY),
                    pt(x + w, 0),
                ],
                hinge: hinge(pt(x, 0), pt(x + w, 0)),
                // Tip crease at 60 deep, split by the centre slit (DXF folds).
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

    // Bottom closure: 96-deep notched/diagonal flaps on panels 1/3,
    // 60-deep trapezoids on 2/4 (DXF, scaled by dust / 96).
    const bottom = f.dust;
    const k = bottom / 96;
    for (let i = 0; i < 4; i++) {
        const x = xs[i];
        const w = widths[i];
        const cx = x + w / 2;
        let polygon: Pt[];
        let creases: Panel['creases'];
        if (i % 2 === 0) {
            const peakY = D + 60 * k;
            const notchCentreY = D + 62.34314575071763 * k;
            // Bottom relief/root and diagonals measured per flute: left edge
            // inset 0.5/0.5/0.5/1/2 at root 0.3/0.3/0.3/0.7/1.3, peak
            // diagonal top and root notch move with caliper (DXF).
            const bottomRelief = Math.max(0.05, f.relief - 0.5 + meas(t, [0.5, 0.5, 0.5, 1, 2]));
            const rootOff = meas(t, [0.3, 0.3, 0.3, 0.7, 1.3]) + (f.relief - 0.5);
            const diagTop = meas(t, [8.872665, 8.872665, 8.872665, 9.33767, 10.285176]);
            const peakTop = meas(t, [95.953553, 96.307107, 96.448528, 96.346517, 96.601452]);
            const notchX = meas(t, [112.728932, 112.728932, 112.728932, 112.571861, 112.168998]);
            const notchY = meas(t, [6.871068, 6.871068, 6.871068, 6.713996, 6.311134]);
            polygon = [
                pt(x + bottomRelief * sx, D + rootOff * k),
                pt(x + diagTop * sx, D + bottom),
                pt(x + 28 * sx, D + bottom),
                pt(cx - 1.17157287525381 * sx, D + 65.17157287525381 * k),
                ...arcPts(cx - 4 * sx, notchCentreY, 4 * sx, 4 * k, -45, 0, 8).slice(1),
                pt(cx, peakY),
                pt(x + peakTop * sx, D + bottom),
                pt(x + 113 * sx, D + bottom),
                ...quad(pt(x + 113 * sx, D + bottom), pt(x + 117 * sx, D + bottom),
                    pt(x + 117 * sx, D + 92 * k)).slice(1),
                pt(x + 117 * sx, D + 11.14213562373095 * k),
                pt(x + notchX * sx, D + notchY * k),
                pt(x + w - bottomInset * sx, D),
                pt(x + bottomInset * sx, D),
            ];
            creases = [{
                a: pt(cx, peakY),
                b: pt(x + meas(t, [112.905709, 113.082486, 113.153196, 113.102191, 113.229658]) * sx,
                    D + meas(t, [7.047845, 7.224621, 7.295332, 7.244326, 7.371794]) * k),
            }];
        } else {
            polygon = [
                pt(x + bottomInset * sx, D),
                // Diagonal run is constant; its foot moves with the crease inset.
                pt(x + (bottomInset + 21.838214) * sx, D + 60 * k),
                pt(x + 60 * sx, D + 60 * k),
                pt(x + w - (i < 3 ? bottomInset * sx : 0), D),
            ];
        }
        panels.push({
            id: `bottom-${ids[i]}`,
            name: `Bottom Flap ${i + 1}`,
            polygon,
            hinge: hinge(pt(x, D), pt(x + w, D)),
            hingeGaps: [
                { a: pt(x, D), b: pt(x + bottomInset * sx, D) },
                ...(i < 3 ? [{ a: pt(x + w - bottomInset * sx, D), b: pt(x + w, D) }] : []),
            ],
            ...(creases ? { creases } : {}),
            parentId: ids[i],
            foldAngle: 90,
            foldStage: [0.3, 0.55],
            side: 'outside',
        });
    }
    return panels;
}

export function generateChristmasHeart112060(params: BoxParams): DielineResult {
    const { L, W, D, t } = dims(params);
    const f = resolveFlaps(params);
    const result = buildDielineResult(christmasHeart112060Panels(params), {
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
