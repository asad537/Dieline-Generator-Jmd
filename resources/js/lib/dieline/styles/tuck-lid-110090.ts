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
 * offset copies of one net; a single copy's cut bounds are 680.5 × 529 mm, exactly the
 * editor Design area 26.7913 × 20.8268 in. Wall row: glue 25, panels 164/164/164/163.5
 * (last wall trimmed 0.5), height 270. Top: heart-tab lid flaps 82 deep + 62 heart on
 * panels 1/3, trapezoidal tuck flaps 103 deep on panels 2/4. Bottom closure 115 deep.
 * Fixture: resources/js/fixtures/dielines/tuck-lid-110090-164x164x270-white-350g-0.5mm-reference.dxf
 *
 * Thickness behaviour is per-template and unusual: the Design area stayed exactly
 * 680.5 × 529 mm for every grade checked (white 210–400g, kraft 190g) — manufacture
 * creases are fixed — while Inner shrank, Outer grew and Cut/Crease lengths moved.
 * So the outline bounds here never move with t; instead the relief inset, centre slit
 * and notch geometry move with t, keeping every thickness' cut path distinct.
 * Inner ≈ manufacture − (1.2t, 1.2t, 3.2t), Outer ≈ manufacture + 0.8t (fitted to the
 * editor Info values at t=0.27…0.55; see docs note). Corrugated/art selectability and
 * their exact geometry are unverified — the same fixed-crease model is applied and
 * documented as such, never marked matched.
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

/** Relief inset at flap roots: 0.5 mm at t=0.5 (DXF), moving with board, bounds fixed. */
export function tuckLid110090Relief(t: number, base = 0.5): number {
    const delta = t <= 0.5 ? t - 0.5 : 1.2 * Math.log(1 + (t - 0.5));
    return Math.max(0.05, base + delta);
}

function heartTab(cx: number, baseY: number, height: number, panelWidth: number): Pt[] {
    const s = panelWidth / 164;
    const r = Math.max(2, (height * 21) / 62);
    const cy = baseY - height + r;
    const neck = Math.min(panelWidth * 0.45, 40.5 * s + height * 0.1);
    const lobe = Math.min(panelWidth * 0.3, 20 * s + r * 0.2);
    const arc = (centerX: number, from: number, to: number): Pt[] => {
        const pts: Pt[] = [];
        const steps = 14;
        const angles = Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps);
        if (from < Math.PI * 1.5 && to > Math.PI * 1.5) angles.push(Math.PI * 1.5);
        angles.sort((a, b) => a - b);
        for (const a of angles) {
            pts.push(pt(centerX + r * Math.cos(a), cy + r * Math.sin(a)));
        }
        return pts;
    };
    // Angles in sheet coordinates (y down): lobe tops are at -90°.
    const left = arc(cx - lobe, Math.PI * 0.78, Math.PI * 1.92);
    const right = arc(cx + lobe, Math.PI * 1.08, Math.PI * 2.22);
    return [pt(cx - neck, baseY), ...left, ...right, pt(cx + neck, baseY)];
}

export function tuckLid110090Panels(params: BoxParams): Panel[] {
    const { L, W, D, t } = dims(params);
    const f = resolveFlaps(params);
    const relief = tuckLid110090Relief(t, f.relief);
    const slitWidth = Math.max(0.8, f.slotWidth + 0.8 * (t - 0.5));
    const slitLength = Math.max(4, f.slitLength + 2 * Math.log(1 + Math.max(0, t - 0.5)) + Math.min(0, t - 0.5));
    const glue = f.glue;
    const widths = [L, W, L, Math.max(10, W - 0.5)];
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
            ...(parents[i] ? { parentId: parents[i], hinge: hinge(pt(hingeX[i], 0), pt(hingeX[i], D)) } : {}),
            foldAngle: parents[i] ? 90 : 0,
            foldStage: [0, 0.3],
            side: 'outside',
            ...(hole ? { holes: hole } : {}),
        });
    }
    const taper = Math.min(D * 0.2, glue * Math.tan(((f.glueAngle ?? 15) * Math.PI) / 180) + 0.4 * Math.log(1 + Math.max(0, t - 0.5)));
    panels.push({
        id: 'glue',
        name: 'Glue Flap',
        polygon: [pt(0, taper), pt(glue, 0), pt(glue, D), pt(0, D - taper)],
        hinge: hinge(pt(glue, 0), pt(glue, D)),
        parentId: 'back',
        foldAngle: 90,
        foldStage: [0.05, 0.35],
        side: 'inside',
    });

    // Top closure: heart-tab lid flaps on panels 1/3, trapezoidal tuck flaps on 2/4.
    for (let i = 0; i < 4; i++) {
        const x = xs[i];
        const w = widths[i];
        const cx = x + w / 2;
        if (i % 2 === 0) {
            const depth = f.lidFlap;
            panels.push({
                id: `lid-${ids[i]}`,
                name: `Heart Lid ${i / 2 + 1}`,
                polygon: rect(x + relief, -depth, w - 2 * relief, depth),
                hinge: hinge(pt(x, 0), pt(x + w, 0)),
                hingeGaps: [{ a: pt(x, 0), b: pt(x + relief, 0) }, { a: pt(cx - slitWidth / 2, 0), b: pt(cx + slitWidth / 2, 0) }, { a: pt(x + w - relief, 0), b: pt(x + w, 0) }],
                parentId: ids[i],
                foldAngle: 90,
                foldStage: [0.55, 0.8],
                side: 'outside',
                slits: [
                    { a: pt(cx - slitWidth / 2, -depth), b: pt(cx - slitWidth / 2, -depth + slitLength) },
                    { a: pt(cx + slitWidth / 2, -depth), b: pt(cx + slitWidth / 2, -depth + slitLength) },
                ],
            });
            panels.push({
                id: `heart-${ids[i]}`,
                name: `Heart Tab ${i / 2 + 1}`,
                polygon: heartTab(cx, -depth, f.lidTab, w),
                hinge: hinge(pt(cx - w * 0.25, -depth), pt(cx + w * 0.25, -depth)),
                parentId: `lid-${ids[i]}`,
                foldAngle: 0,
                foldStage: [0.8, 1],
                side: 'outside',
                stackLayer: i === 0 ? 1 : 2,
            });
        } else {
            const depth = f.tuck;
            const shoulder = depth * (82 / 103);
            const tipHalf = Math.min(w * 0.45, (w * 39) / 164 + relief);
            const shoulderHalf = Math.min(w / 2 - relief, (w * 40.5) / 164 + relief);
            panels.push({
                id: `tuck-${ids[i]}`,
                name: `Tuck Flap ${i === 1 ? 1 : 2}`,
                polygon: [
                    pt(x + relief, 0),
                    pt(cx - shoulderHalf, -shoulder),
                    pt(cx - shoulderHalf, -depth + 4),
                    pt(cx - tipHalf, -depth),
                    pt(cx + tipHalf, -depth),
                    pt(cx + shoulderHalf, -depth + 4),
                    pt(cx + shoulderHalf, -shoulder),
                    pt(x + w - relief, 0),
                ],
                hinge: hinge(pt(x, 0), pt(x + w, 0)),
                hingeGaps: [{ a: pt(x, 0), b: pt(x + relief, 0) }, { a: pt(cx - slitWidth / 3, 0), b: pt(cx + slitWidth / 3, 0) }, { a: pt(x + w - relief, 0), b: pt(x + w, 0) }],
                parentId: ids[i],
                foldAngle: 90,
                foldStage: [0.4, 0.65],
                side: 'outside',
                slits: [
                    { a: pt(cx - slitWidth / 3, -depth + 4), b: pt(cx - slitWidth / 3, -depth + 4 + slitLength * 1.15) },
                    { a: pt(cx + slitWidth / 3, -depth + 4), b: pt(cx + slitWidth / 3, -depth + 4 + slitLength * 1.15) },
                ],
            });
        }
    }

    // Bottom closure (115 deep at factory): notched rectangle, diagonal trapezoid,
    // tipped rectangle, mirrored diagonal trapezoid — as read from the DXF.
    const bottom = f.dust;
    const k = bottom / 115;
    for (let i = 0; i < 4; i++) {
        const x = xs[i];
        const w = widths[i];
        const cx = x + w / 2;
        let polygon: Pt[];
        if (i === 0) {
            const notchHalf = Math.min(w * 0.4, (w * 27.5) / 164 + relief);
            const notchDepth = 25 * k + Math.log(1 + Math.max(0, t - 0.5));
            polygon = [
                pt(x + relief, D), pt(x + relief, D + bottom), pt(cx - notchHalf, D + bottom),
                pt(cx - notchHalf, D + bottom - notchDepth), pt(cx + notchHalf, D + bottom - notchDepth),
                pt(cx + notchHalf, D + bottom), pt(x + w - relief, D + bottom), pt(x + w - relief, D),
            ];
        } else if (i === 2) {
            const tipHalf = Math.min(w * 0.4, (w * 27.5) / 164 + relief);
            polygon = [
                pt(x + relief, D), pt(cx - tipHalf, D + bottom * (82 / 115)), pt(cx - tipHalf, D + bottom * (107 / 115)),
                pt(cx + tipHalf, D + bottom * (107 / 115)), pt(cx + tipHalf, D + bottom * (82 / 115)), pt(x + w - relief, D),
            ];
        } else {
            const dir = i === 1 ? 1 : -1;
            const near = dir > 0 ? x + relief : x + w - relief;
            const far = dir > 0 ? x + w - relief : x + relief;
            const stepX = cx + dir * ((w * 9) / 164 + relief);
            polygon = [
                pt(near, D),
                pt(cx, D + bottom * (54.5 / 115)),
                pt(cx, D + bottom * (68.5 / 115)),
                pt(stepX, D + bottom * (76.5 / 115)),
                pt(far, D + bottom * (76.5 / 115)),
                pt(far, D),
            ];
        }
        panels.push({
            id: `bottom-${ids[i]}`,
            name: `Bottom Flap ${i + 1}`,
            polygon,
            hinge: hinge(pt(x, D), pt(x + w, D)),
            hingeGaps: [{ a: pt(x, D), b: pt(x + relief, D) }, { a: pt(x + w - relief, D), b: pt(x + w, D) }],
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
        sizes: {
            inner: { length: L - 1.2 * t, width: W - 1.2 * t, depth: D - 3.2 * t },
            knife: { length: L, width: W, depth: D },
            outer: { length: L + 0.8 * t, width: W + 0.8 * t, depth: D + 0.8 * t },
            foldOffset: t,
        },
    });
    return { ...result, dxfBleed: result.bleedPath.length > 0 };
}
