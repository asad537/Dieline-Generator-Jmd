import type { BoxParams, DielineResult, Panel, Pt } from '../../../types/design';
import { resolveFlaps } from '../flaps';
import { pt, rect } from '../geometry';
import { buildDielineResult } from '../result';
import { clamp, dims, hinge } from './parts';

/**
 * Pacdora 112100 "Barbie favor box" — tall window carton with twin
 * semicircular carry handles and slotted top flaps, 150 x 93 x 350 mm,
 * white 350g board t=0.5 (task evidence 2026-12-24).
 *
 * Reference DXF (signed-in download, saved as fixture
 * resources/js/fixtures/dielines/barbie-favor-112100-150x93x350-white-0.5mm-reference.dxf):
 * layers cuts/folds/bleeds, one net, DXF x 30..531.5, y 63..631.5 (y up).
 * Cut bounds 501.5 x 568.5 mm; bleed bounds 491.5 x 574.5 mm (3 mm bleed,
 * glue unprinted, so bleed stops 3 mm past the back panel, not the glue).
 * Sheet here: x = DXF x - 30, walls y 0 (top crease, DXF 481.5) .. 350
 * (bottom crease, DXF 131.5), top closure negative, bottom below 350.
 *
 * Details (task evidence): G 16, K1 22, RW 56, W2 46, slot 3, bleed 3.
 * Net read point-by-point from the DXF: walls 92.5/150/93/150 (first wall
 * trimmed 0.5), height 350, glue 16 with 15-degree end tapers, vertical
 * creases stop 0.2 short of the bottom crease. Front window 120 x 310,
 * r8 corners, 15 in from the panel sides, 20 from top and bottom.
 * Front/back top: handle flap inset 0.5, base 46.2 deep (W2 + 0.2), then a
 * semicircular handle ring, outer r56 (RW) centred 1 past the base edge,
 * inner r45, r1 fillets where the ring meets the base top edge, leg creases
 * 10 wide at the base edge. Side top: tall flap 150 deep (= L), diagonal
 * sides to a 30.076-wide flat top with r9 corners, centre slot 3 wide with
 * r1.5 ends running 20..129.5 deep; its crease sits 0.5 above the wall top.
 * Bottom: 68.5 deep (= W2 + K1 + 0.5); front flap inset 0.5 with a
 * 57-wide, 22-deep (K1) notch in its free edge, r6 corners; back flap a
 * trapezoid stepping in at 46.5 deep to a 56.5-wide neck and 44.5 flat;
 * side flaps diagonal auto-lock style with r6 arc and step at 46.5 deep.
 * Bottom creases inset 0.4 from the vertical creases (first panel's left
 * end runs to the sheet edge). Bleed 3 mm.
 *
 * Corrugated DXFs (signed-in, 2026-12-24, same 150x93x350 Manufacture):
 * N-flute t=1 and F-flute t=1.2 are entity-identical — cut bounds
 * 501 x 568.5, bleed 5 (bleeds x 25..520, y 60..638.5; glue unprinted).
 * Against paper: first wall trimmed 1 (walls 92/150/93/150, glue to 501),
 * relief 1, handle base 46.0 deep (ring centre 47, top 103), slot 5 wide
 * r2.5 with the same extreme ends (18.5..131 above the top crease), tall
 * flap flat top 29.55 wide, back bottom neck/flat 56/44. Bottom depth
 * 68.5, step 46.5, crease insets 0.4, vertical creases stopping 0.2 short
 * and the window are unchanged. So corrugated geometry is category-fixed,
 * not caliper-driven between t=1 and t=1.2; edited thickness regenerates
 * sizes/3D only. Greyed verified live: corrugated enabled ONLY N, F and
 * Custom; E/B/C/BE/A and all multiwall greyed (boxStock.ts). Paper grades
 * other than white 350g remain UNVERIFIED.
 *
 * Parametric DXFs (sess-1338815756 -20/-24/-27, t=0.5, proportional
 * 0.6x/1x/1.5x): 90x55.8x210 cut 307.1x342.9, bleed 297.1x348.9, handle
 * r34; 150x93x350 cut 501.5x568.5, bleed 491.5x574.5, r56;
 * 225x139.5x525 cut 763.5x847.75, bleed 734.5x853.75, r84. Formulas
 * fitted to all three (flapSpecs.ts for G/K1/RW/W2): W2 = W/2 - 0.5,
 * RW = round(56L/150), ring inner round(0.8 RW), K1 = round(22W/93)
 * clamped 15..28, glue 16 growing past L=150 to a 35 cap, window insets
 * min(15, 0.15L) / max(20, 0.05D) with r = round(window width/15), slot
 * 3 wide (5 corrugated) and 2 RW + 0.5 long from round(W/5) - 0.5 above
 * the crease, tall flap r = round(W/10) filleting diagonals aimed
 * round(W/4) - trim/2 either side of the flap centre, bottom r =
 * clamp(round(W/15), 4, 7), notch width round(0.61W), neck notch - trim,
 * side bottom step snap0.5(W/2) and depth min(front depth, round(0.75W))
 * with the 15-degree snap diagonal. Crease gaps (0.2/0.4/relief), bleed
 * 3 paper / 5 corrugated and the 15-degree glue taper are size-fixed.
 * Interpolation between the three points, non-proportional sizes and
 * Pacdora flap min/max remain UNVERIFIED.
 */
export const BARBIE_FAVOR_112100_REFERENCE = {
    id: 112100,
    slug: 'barbie-favor-box',
    size: [150, 93, 350] as const,
    /** Cut outline bounds at defaults, mm (DXF). */
    cutBounds: { width: 501.5, height: 568.5 },
    /** Bleed outline bounds at defaults, mm (DXF; glue unprinted). */
    bleedBounds: { width: 491.5, height: 574.5 },
    dxfVerified: true,
    /** Proportional DXFs sess-1338815756 -20/-24/-27 at t=0.5. */
    parametric: [
        { size: [90, 55.8, 210], cut: { width: 307.1, height: 342.9 }, bleed: { width: 297.1, height: 348.9 }, glue: 16, notchDepth: 15, handleRadius: 34, lidFlap: 27.4 },
        { size: [150, 93, 350], cut: { width: 501.5, height: 568.5 }, bleed: { width: 491.5, height: 574.5 }, glue: 16, notchDepth: 22, handleRadius: 56, lidFlap: 46 },
        { size: [225, 139.5, 525], cut: { width: 763.5, height: 847.75 }, bleed: { width: 734.5, height: 853.75 }, glue: 35, notchDepth: 28, handleRadius: 84, lidFlap: 69.25 },
    ],
} as const;

/** Corrugated board: explicit stock slug, construction, or caliper past paper. */
function isCorrugated(params: BoxParams, t: number): boolean {
    return !!params.measuredEditorStock?.startsWith('corrugated-')
        || params.construction === 'corrugated' || t > 0.8;
}

/** Arc points in sheet coordinates; angles are DXF (y-up) degrees, so y flips. */
function arcPts(cx: number, cy: number, rx: number, ry: number, fromDeg: number, toDeg: number, steps = 12): Pt[] {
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

/** Rounded rectangle polygon (window), clockwise from the top edge. */
function roundedRect(x: number, y: number, w: number, h: number, r: number): Pt[] {
    return [
        pt(x + r, y), pt(x + w - r, y),
        ...arcPts(x + w - r, y + r, r, r, 90, 0, 8).slice(1),
        pt(x + w, y + h - r),
        ...arcPts(x + w - r, y + h - r, r, r, 0, -90, 8).slice(1),
        pt(x + r, y + h),
        ...arcPts(x + r, y + h - r, r, r, -90, -180, 8).slice(1),
        pt(x, y + r),
        ...arcPts(x + r, y + r, r, r, 180, 90, 8).slice(1),
    ];
}

export function barbieFavor112100Panels(params: BoxParams): Panel[] {
    const { L, W, D, t } = dims(params);
    const f = resolveFlaps(params);
    const corrugated = isCorrugated(params, t);
    // Paper trim/relief follow the caliper from the measured t=0.5 point
    // (other paper grades unverified). Corrugated is category-fixed: the
    // N t=1 and F t=1.2 DXFs are identical (trim 1, relief 1, slot +2).
    // Crease gaps are the same on all three DXFs, so they never move.
    const trim = corrugated ? 1 : clamp(t, 0.2, 0.8);
    const relief = corrugated ? 1 : clamp(t, 0.2, 1);
    const slotWidth = Math.max(1, f.slotWidth + (corrugated ? 2 : Math.max(0, t - 0.5) * 2));
    const hingeGap = 0.2;
    const bottomInset = 0.4;
    const widths = [Math.max(10, W - trim), L, W, L];
    const xs = [0];
    for (const w of widths) xs.push(xs[xs.length - 1] + w);
    const ids = ['side-1', 'front', 'side-2', 'back'];
    const names = ['Side 1', 'Front', 'Side 2', 'Back'];
    const panels: Panel[] = [];

    // Walls. Front (window) is the root; the tube wraps
    // side-1 -> front -> side-2 -> back -> glue.
    const parents: (string | undefined)[] = ['front', undefined, 'front', 'side-2'];
    const hingeX = [xs[1], 0, xs[2], xs[3]];
    // Window insets/radius from the three DXFs: 13.5/20 r4 at 90x210,
    // 15/20 r8 at 150x350, 15/26.25 r13 at 225x525.
    const winInsetX = Math.min(15, L * 0.15);
    const winInsetY = Math.min(Math.max(20, D * 0.05), D * 0.4);
    const winR = clamp(Math.round((L - 2 * winInsetX) / 15), 1, Math.min(L, D) / 4);
    for (let i = 0; i < 4; i++) {
        panels.push({
            id: ids[i],
            name: names[i],
            polygon: rect(xs[i], 0, widths[i], D),
            ...(parents[i] ? { parentId: parents[i], hinge: hinge(pt(hingeX[i], 0), pt(hingeX[i], D - hingeGap)) } : {}),
            foldAngle: parents[i] ? 90 : 0,
            foldStage: [0, 0.3],
            side: 'outside',
            ...(ids[i] === 'front'
                ? { holes: [roundedRect(xs[i] + winInsetX, winInsetY, L - 2 * winInsetX, D - 2 * winInsetY, winR)] }
                : {}),
        });
    }
    // Glue: 16 wide, 15-degree tapers at both ends (DXF).
    const taper = Math.min(D * 0.2, f.glue * Math.tan(((f.glueAngle ?? 15) * Math.PI) / 180));
    panels.push({
        id: 'glue',
        name: 'Glue Flap',
        polygon: [
            pt(xs[4], 0), pt(xs[4] + f.glue, taper),
            pt(xs[4] + f.glue, D - hingeGap - taper), pt(xs[4], D - hingeGap),
        ],
        hinge: hinge(pt(xs[4], 0), pt(xs[4], D - hingeGap)),
        parentId: 'back',
        foldAngle: 90,
        foldStage: [0.05, 0.35],
        side: 'inside',
    });

    // Top closure: tall slotted flaps on the sides, handle flaps front/back.
    const tallDepth = L;
    const baseDepth = f.lidFlap + (corrugated ? 0 : 0.2); // W2 + 0.2 paper, W2 corrugated (DXFs)
    const ringR = Math.min(f.handleRadius, L / 2 - 2); // RW
    const ringInner = Math.max(5, Math.round(ringR * 0.8)); // 27/45/67 at RW 34/56/84
    for (let i = 0; i < 4; i++) {
        const x = xs[i];
        const w = widths[i];
        if (i % 2 === 0) {
            // Flap centre: the trimmed first wall centres on (W - 1) / 2 (DXF).
            const cx = x + (w - (i === 0 ? trim : 0)) / 2;
            // Diagonal sides aim at the top edge round(W/4) - trim/2 either
            // side of the flap centre (13.75/22.75/34.75 paper, 22.5
            // corrugated at defaults), filleted into the flat top with
            // r = round(W/10) (6/9/14). Each arc centre sits r below the
            // top edge and r from its diagonal, as drawn in the DXFs.
            const r = clamp(Math.round(W / 10), 2, tallDepth / 3);
            const aim = Math.max(r, Math.round(W / 4) - trim / 2);
            const rootL = i === 0 ? x : x + relief;
            const rootR = x + w - relief;
            const fillet = (rootX: number, targetX: number, side: number) => {
                const dx = targetX - rootX;
                const dy = -tallDepth + relief;
                const norm = Math.hypot(dx, dy);
                const cy = -tallDepth + r;
                const arcCx = rootX + (side * r * norm + (cy + relief) * dx) / dy;
                // Tangent point: foot of the perpendicular from the centre.
                const k = ((arcCx - rootX) * dx + (cy + relief) * dy) / (norm * norm);
                const tangent = pt(rootX + k * dx, -relief + k * dy);
                const angle = (Math.atan2(-(tangent.y - cy), tangent.x - arcCx) * 180) / Math.PI;
                return { arcCx, cy, tangent, angle };
            };
            const left = fillet(rootL, cx - aim, -1);
            const right = fillet(rootR, cx + aim, 1);
            const slotHalf = slotWidth / 2;
            // Slot extremes: 2 RW + 0.5 long, lower end round(W/5) - 0.5
            // above the crease (10.5..79 / 18.5..131 / 27.5..196).
            const slotBottom = -(Math.round(W / 5) - 0.5 + slotHalf);
            const slotTop = slotBottom + slotWidth - (2 * ringR + 0.5);
            // Slot centre is the panel centre on every DXF (side-1 paper
            // 27.65/46.25/69.5, corrugated 46).
            const slotCx = x + w / 2;
            panels.push({
                id: `top-${ids[i]}`,
                name: `Slotted Top Flap ${i / 2 + 1}`,
                polygon: [
                    pt(rootL, -relief),
                    left.tangent,
                    ...arcPts(left.arcCx, left.cy, r, r, left.angle, 90).slice(1),
                    pt(right.arcCx, -tallDepth),
                    ...arcPts(right.arcCx, right.cy, r, r, 90, right.angle).slice(1),
                    pt(rootR, -relief),
                ],
                holes: [[
                    pt(slotCx - slotHalf, slotBottom),
                    pt(slotCx - slotHalf, slotTop),
                    ...arcPts(slotCx, slotTop, slotHalf, slotHalf, 180, 0, 12).slice(1),
                    pt(slotCx + slotHalf, slotBottom),
                    ...arcPts(slotCx, slotBottom, slotHalf, slotHalf, 0, -180, 12).slice(1),
                ]],
                hinge: hinge(pt(rootL, -relief), pt(rootR, -relief)),
                parentId: ids[i],
                foldAngle: 90,
                foldStage: [0.88, 1],
                side: 'outside',
            });
        } else {
            const cx = x + w / 2;
            const baseY = -baseDepth;
            panels.push({
                id: `handle-base-${ids[i]}`,
                name: `Handle Flap ${i === 1 ? 1 : 2}`,
                polygon: [
                    pt(x + relief, -relief),
                    pt(x + relief, baseY),
                    pt(cx - ringR + 1, baseY),
                    ...arcPts(cx - ringR, baseY, 1, 1, 0, 90, 6).slice(1),
                    pt(cx - ringR, baseY),
                    pt(cx + ringR, baseY),
                    pt(cx + ringR, baseY - 1),
                    ...arcPts(cx + ringR, baseY, 1, 1, 90, 0, 6).slice(1),
                    pt(x + w - relief, baseY),
                    pt(x + w - relief, -relief),
                ],
                hinge: hinge(pt(x, 0), pt(x + w, 0)),
                parentId: ids[i],
                foldAngle: 90,
                foldStage: [0.6, 0.74],
                side: 'outside',
            });
            panels.push({
                id: `handle-${ids[i]}`,
                name: `Carry Handle ${i === 1 ? 1 : 2}`,
                polygon: [
                    ...arcPts(cx, baseY - 1, ringR, ringR, 180, 0, 20),
                    pt(cx + ringR, baseY),
                    pt(cx + ringInner, baseY),
                    ...arcPts(cx, baseY, ringInner, ringInner, 0, 180, 20).slice(1),
                    pt(cx - ringR, baseY),
                ],
                // Leg creases only (DXF folds): the chord between the legs is cut.
                hinge: hinge(pt(cx - ringR + 1, baseY), pt(cx + ringR - 1, baseY)),
                hingeGaps: [{ a: pt(cx - ringInner, baseY), b: pt(cx + ringInner, baseY) }],
                parentId: `handle-base-${ids[i]}`,
                // Base shut flat, handle ring folds back up upright; the two
                // handles meet back to back through the slotted top flaps.
                foldAngle: -90,
                foldStage: [0.74, 0.88],
                side: 'outside',
                stackLayer: 0,
            });
        }
    }

    // Bottom snap closure: front/back depth W/2 + K1 (42.9/68.5/97.75),
    // step at W/2 (27.9/46.5/69.75); side step snaps to 0.5 (28/46.5/70)
    // and side depth is min(front depth, round(0.75W)) (42/68.5/97.75).
    const bottomDepth = f.lidFlap + f.notchDepth + 0.5;
    const stepDepth = f.lidFlap + 0.5;
    const sideStepDepth = Math.round(W) / 2;
    const sideDepth = Math.min(bottomDepth, Math.round(W * 0.75));
    const r6 = clamp(Math.round(W / 15), 4, 7); // 4/6/7, capped at 7
    const notchWidth = Math.round(W * 0.61); // 34/57/85
    const sin15 = Math.sin((15 * Math.PI) / 180);
    const cos15 = Math.cos((15 * Math.PI) / 180);
    // Side arc centre offset from the step point: the snap diagonal runs
    // 15 degrees from vertical and the arc fillets it into the free edge.
    const arcOffset = (-r6 + (sideDepth - sideStepDepth - r6) * sin15) / cos15;
    for (let i = 0; i < 4; i++) {
        const x = xs[i];
        const w = widths[i];
        const cx = x + w / 2;
        const yStep = D + stepDepth;
        const yBot = D + bottomDepth;
        const ySideStep = D + sideStepDepth;
        const ySideBot = D + sideDepth;
        let polygon: Pt[];
        if (i === 1) {
            // Front: free-edge notch notchWidth wide x K1 deep, r6 corners.
            const notchHalf = notchWidth / 2;
            const footHalf = notchHalf + r6;
            // Inset 0.5 and roots 0.3 above the crease on all three DXFs.
            polygon = [
                pt(x + 0.5, D - 0.3), pt(x + 0.5, yBot), pt(cx - footHalf, yBot),
                ...arcPts(cx - footHalf, yBot - r6, r6, r6, -90, 0, 8).slice(1),
                pt(cx - notchHalf, yStep), pt(cx + notchHalf, yStep), pt(cx + notchHalf, yBot - r6),
                ...arcPts(cx + footHalf, yBot - r6, r6, r6, 180, 270, 8).slice(1),
                pt(x + w - 0.5, yBot), pt(x + w - 0.5, D - 0.3),
            ];
        } else if (i === 3) {
            // Back: trapezoid to a neck notchWidth - trim wide (33.5/56.5/
            // 84.5 paper, 56 corrugated) and flat neck - 2 r6, r6 corners.
            const neckHalf = (notchWidth - trim) / 2;
            const flatHalf = neckHalf - r6;
            polygon = [
                pt(x + bottomInset, D), pt(cx - neckHalf, yStep), pt(cx - neckHalf, yBot - r6),
                ...arcPts(cx - flatHalf, yBot - r6, r6, r6, 180, 270, 8).slice(1),
                pt(cx + flatHalf, yBot),
                ...arcPts(cx + flatHalf, yBot - r6, r6, r6, -90, 0, 8).slice(1),
                pt(cx + neckHalf, yStep), pt(x + w - bottomInset, D),
            ];
        } else if (i === 0) {
            // Side 1: full left edge, r6 arc into the step, diagonal to the
            // right root corner.
            const centre = x + (w - trim) / 2;
            const arcCx = centre + arcOffset;
            polygon = [
                pt(x, D), pt(x, ySideBot), pt(arcCx, ySideBot),
                ...arcPts(arcCx, ySideBot - r6, r6, r6, -90, 15, 8).slice(1),
                pt(centre, ySideStep), pt(x + w - bottomInset, D),
            ];
        } else {
            // Side 2: diagonal from the left root corner to the step, r6 arc,
            // full right edge (rotational mirror of side 1, as drawn).
            const arcCx = cx - bottomInset - arcOffset;
            polygon = [
                pt(x + bottomInset, D), pt(cx - bottomInset, ySideStep),
                ...arcPts(arcCx, ySideBot - r6, r6, r6, 165, 270, 8),
                pt(x + w - bottomInset, ySideBot), pt(x + w - bottomInset, D),
            ];
        }
        panels.push({
            id: `bottom-${ids[i]}`,
            name: `Bottom Flap ${i + 1}`,
            polygon,
            hinge: hinge(pt(x, D), pt(x + w, D)),
            hingeGaps: [
                ...(i > 0 ? [{ a: pt(x, D), b: pt(x + bottomInset, D) }] : []),
                { a: pt(x + w - bottomInset, D), b: pt(x + w, D) },
            ],
            parentId: ids[i],
            foldAngle: 90,
            // Auto-lock bottom flaps interleave as they swing in together.
            foldStage: [0.3, 0.55],
            side: 'outside',
        });
    }
    return panels;
}

export function generateBarbieFavor112100(params: BoxParams): DielineResult {
    const { L, W, D, t } = dims(params);
    const f = resolveFlaps(params);
    const result = buildDielineResult(barbieFavor112100Panels(params), {
        bleed: clamp(f.bleed, 0, 15),
        // The tall flap's diagonal meets the sheet's left edge at a shallow
        // angle; offsetting that corner spikes 0.5 mm past the DXF bleed
        // line. Start the bleed diagonal a little way up its own line (the
        // offset line is unchanged) so the bleed edge stays at x = -bleed.
        bleedPolygon: (panel) => {
            if (panel.id !== 'top-side-1') return panel.polygon;
            const [root, tangent, ...rest] = panel.polygon;
            const len = Math.hypot(tangent.x - root.x, tangent.y - root.y) || 1;
            const k = Math.min(12, len / 2) / len;
            return [pt(root.x + (tangent.x - root.x) * k, root.y + (tangent.y - root.y) * k), tangent, ...rest];
        },
        tidyBleed: true,
        sizes: {
            inner: { length: L - 2 * t, width: W - 2 * t, depth: D - 2 * t },
            knife: { length: L, width: W, depth: D },
            outer: { length: L + t, width: W + t, depth: D + t },
            foldOffset: t,
        },
    });
    return { ...result, dxfBleed: result.bleedPath.length > 0 };
}
