import type { BoxParams, Panel, Pt } from '../../../types/design';
import { pt, rect } from '../geometry';
import { buildDielineResult } from '../result';
import { clamp, dims, hinge } from './parts';

/**
 * Pacdora 157080 Packaging Renovate Box (gift flip-lid box with sleeve).
 * Reference evidence, 2026-12-23, public page + free DXF download at defaults
 * (no login): Manufacture 150 x 60 x 60 mm on 350g white (t = 0.5).
 * The DXF (mm, layers cuts/folds/bleeds) contains two identical sheets offset
 * by (30, 60); one sheet's cut bounds are 385.0 x 399.353 mm, matching the
 * page's design area 15.1575 x 15.7226 in. Layout read from that sheet:
 * a separate sleeve strip (band width 90, panels 62/62.5/62/62 + glue
 * trapezoid 13) and a main blank: tip trapezoid 13, lid panel 84.853 with
 * three 30 x 36.742 oval holes and diamond side flaps reaching 42.426,
 * walls 60/60 with 9.5 side tabs and edge slots, base row 61 carrying
 * 69.5 wing/gusset flaps with diagonal creases, wall 60, stepped bottom
 * flap 60.5. Panel polygons below are the DXF coordinates (x-30,
 * 462.353-y) at factory size, scaled parametrically for other sizes.
 *
 * Thickness calibration: authoritative design-area sweep 2026-12-23, every
 * enabled grade selected one by one at fixed Manufacture 150 x 60 x 60.
 * Width shrinks as paperboard thickens, drops at N-flute, jumps at F/E,
 * then drops again at B-flute; height grows throughout. Edited thicknesses
 * between recorded points are interpolated, not claimed measured.
 */
export const RENOVATE_157080_CALIBRATION = {
    // [thickness mm, design-area width mm, design-area height mm]
    points: [
        [0.2, 385.6, 398.45], // art 200g / art custom
        [0.26, 385.48, 398.63], // kraft 190g
        [0.27, 385.46, 398.66], // white 210g
        [0.32, 385.36, 398.81], // art 350g
        [0.33, 385.34, 398.84], // kraft 250g
        [0.35, 385.3, 398.9], // white 250g
        [0.42, 385.16, 399.11], // white 300g
        [0.46, 385.08, 399.23], // kraft 350g
        [0.5, 385.0, 399.35], // white 350g / white+kraft custom
        [0.55, 384.9, 399.5], // white 400g
        [1.0, 384.0, 400.85], // corrugated N
        [1.2, 387.6, 401.45], // corrugated F
        [1.5, 387.0, 402.35], // corrugated E / corrugated custom
        [2.5, 385.0, 405.35], // corrugated B edited thickness, DXF 2026-12-24
        [3.0, 384.0, 406.85], // corrugated B
    ] as const,
    /**
     * Design-area offset from the t = 0.5 sheet, interpolated between points.
     * Sweep heights are Pacdora's 2-decimal display; the DXF sheet is
     * 399.353 tall, so height offsets are taken from 399.35 and every
     * recorded height reproduces exactly at display precision.
     */
    offset(t: number): { width: number; height: number } {
        const pts = RENOVATE_157080_CALIBRATION.points;
        const at = (i: number) => ({ width: pts[i][1] - 385.0, height: pts[i][2] - 399.35 });
        if (t <= pts[0][0]) {
            const s = (t - pts[0][0]) / (pts[1][0] - pts[0][0]);
            const a = at(0), b = at(1);
            return { width: a.width + (b.width - a.width) * s, height: a.height + (b.height - a.height) * s };
        }
        for (let i = 1; i < pts.length; i++) {
            if (t <= pts[i][0]) {
                const s = (t - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]);
                const a = at(i - 1), b = at(i);
                return { width: a.width + (b.width - a.width) * s, height: a.height + (b.height - a.height) * s };
            }
        }
        // Past B-flute the template greys out (max 3 mm); hold the B point.
        return at(pts.length - 1);
    },
};

/** Editable flap defaults (mm at factory size); every field moves geometry. */
export function renovateFlapSpecs(params: BoxParams) {
    const { L, W, D, t } = dims(params);
    // DXF 2026-12-24 per flute: gap 6 paper/N, 10 F/E/B; bleed 3 paper, 5 corrugated.
    const gap = t > 1 ? 10 : 6;
    const wingDefault = W + 9.5 + RENOVATE_157080_CALIBRATION.offset(t).width / 2 - (gap - 6) / 2;
    return {
        wing: [Math.max(10, wingDefault), 5, Math.max(10, W * 1.5)],
        lid: [D + 24.853, Math.max(10, D * 0.5), D * 2 + 40],
        tip: [13, 0, 60],
        sleeveBand: [Math.max(20, L * 0.6), 10, Math.max(20, L)],
        sleeveGlue: [13, 0, 40],
        spacing: [t > 1 ? 10 : 6, 0, 80],
        bleed: [t >= 0.8 ? 5 : 3, 0, 10],
    } as const;
}

const ellipse = (cx: number, cy: number, rx: number, ry: number): Pt[] =>
    Array.from({ length: 36 }, (_, i) => {
        const a = (i / 36) * Math.PI * 2;
        return pt(cx + rx * Math.cos(a), cy + ry * Math.sin(a));
    });

export function generateFlipTopRenovate(params: BoxParams) {
    const { L, W, D, t } = dims(params);
    const specs = renovateFlapSpecs(params);
    const take = (key: keyof typeof specs, flapKey: string) => {
        const v = (params.flapSizes as Record<string, number> | undefined)?.[flapKey];
        const [fallback, min, max] = specs[key];
        const mm = typeof v === 'number' && Number.isFinite(v)
            ? (params.unit === 'in' ? v * 25.4 : v) : fallback;
        return clamp(mm, min, max);
    };
    const off = RENOVATE_157080_CALIBRATION.offset(t);
    const wing = Math.max(5, take('wing', 'renovateWing')); // default already calibrated per flute in specs
    const lidH = Math.max(10, take('lid', 'renovateLid') + off.height);
    const tip = take('tip', 'renovateTip');
    const sleeveBand = take('sleeveBand', 'renovateSleeve');
    const sleeveGlue = take('sleeveGlue', 'renovateGlue');
    const spacing = take('spacing', 'partGap');
    const bleed = take('bleed', 'bleed');

    // Main blank column; DXF column x 165.5..315.5, sleeve x 0..90, gap 6.
    const colX = sleeveBand + spacing + wing;
    const colR = colX + L;
    const sx = L / 150; // DXF insets scale with length
    // Stack, top to bottom (DXF rows): tip 13, lid 84.853, wall 60, wall 60,
    // base 61, wall 60, stepped bottom flap 60.5 at factory size.
    const yTip = 0;
    const yLid = yTip + tip;
    const yWall1 = yLid + lidH;
    const yWall2 = yWall1 + D;
    const yBase = yWall2 + W;
    const yWall3 = yBase + D + 1;
    const yBottom = yWall3 + W;
    const sheetH = yBottom + D + 0.5;

    const panels: Panel[] = [];
    const box = { side: 'outside' as const, part: 'tray' as const };
    // Base panel (root) with wing/gusset flaps. DXF wing outline (left):
    // (165.5,218.853)(96,218.853)(96,276.802)(106,277.853)(106,279.353)
    // (165,338.353)(165.5,338.353); folds: diagonal (106,277.353)-
    // (164.5,218.853), horizontal y278.353, diagonal (135.25,308.603)-
    // (165.5,278.353); notch slit x106..106.75, y241.353..256.353.
    panels.push({
        id: 'base', name: 'Base', polygon: rect(colX, yBase, L, D + 1),
        foldAngle: 0, ...box,
    });
    for (const dir of [-1, 1] as const) {
        const name = dir < 0 ? 'left' : 'right';
        const edgeX = dir < 0 ? colX : colR;
        const outerX = edgeX + dir * wing;
        const notchX = edgeX + dir * (wing - 10 * sx);
        const gussetY = yWall3 - 0.5;
        panels.push({
            id: `wing-${name}`, name: `Wing ${name}`,
            polygon: [
                pt(edgeX, yBase + 1), pt(outerX, yBase + 1), pt(outerX, gussetY - 1.551),
                pt(notchX, gussetY - 0.5), pt(notchX, gussetY + 1),
                pt(edgeX + dir * 0.5, yBottom - 0.5), pt(edgeX, yBottom - 0.5),
            ],
            hinge: hinge(pt(edgeX, yBase), pt(edgeX, yWall3)),
            parentId: 'base', foldAngle: 90, foldStage: [0.1, 0.4],
            creases: [
                { a: pt(notchX, gussetY - 1), b: pt(edgeX - dir * 1, yBase + 1) },
                { a: pt(notchX, gussetY), b: pt(edgeX, gussetY) },
                { a: pt(edgeX + dir * 30.25 * sx, gussetY + 30.25), b: pt(edgeX, gussetY) },
            ],
            slits: [
                { a: pt(notchX, yBase + 37.5), b: pt(notchX + dir * 0.75, yBase + 37.5) },
                { a: pt(notchX + dir * 0.75, yBase + 37.5), b: pt(notchX + dir * 0.75, yBase + 22.5) },
                { a: pt(notchX + dir * 0.75, yBase + 22.5), b: pt(notchX, yBase + 22.5) },
            ],
            ...box,
        });
    }
    // Wall below base + stepped bottom flap (DXF outline, insets x-scaled).
    panels.push({
        id: 'wall-front', name: 'Front wall', polygon: rect(colX, yWall3, L, W),
        hinge: hinge(pt(colX, yWall3), pt(colR, yWall3)),
        parentId: 'base', foldAngle: 90, foldStage: [0.1, 0.4], ...box,
    });
    const step = (v: number) => v * sx;
    panels.push({
        id: 'bottom-flap', name: 'Bottom flap',
        polygon: [
            pt(colX + step(0.5), yBottom), pt(colX + step(1.718), yBottom + 24.25),
            pt(colX + step(0.5), yBottom + 24.25), pt(colX + step(0.5), yBottom + 37.75),
            pt(colX + step(2.426), yBottom + 37.75), pt(colX + step(3.618), sheetH),
            pt(colR - step(3.618), sheetH), pt(colR - step(2.426), yBottom + 37.75),
            pt(colR - step(0.5), yBottom + 37.75), pt(colR - step(0.5), yBottom + 24.25),
            pt(colR - step(1.718), yBottom + 24.25), pt(colR - step(0.5), yBottom),
        ],
        hinge: hinge(pt(colX, yBottom), pt(colR, yBottom)),
        parentId: 'wall-front', foldAngle: 90, foldStage: [0.55, 0.75], ...box,
    });
    // Walls above base with 9.5 side tabs and edge slots (DXF cuts at
    // x165.25..166.5, 21 tall, centred in each wall row).
    const wallSlits = (y0: number, h: number) => [-1, 1].flatMap((dir) => {
        const edgeX = dir < 0 ? colX : colR;
        const cy = y0 + h / 2;
        return [
            { a: pt(edgeX + dir * 1, cy - 10.5), b: pt(edgeX - dir * 0.25, cy - 10) },
            { a: pt(edgeX - dir * 0.25, cy - 10), b: pt(edgeX - dir * 0.25, cy + 10) },
            { a: pt(edgeX - dir * 0.25, cy + 10), b: pt(edgeX + dir * 1, cy + 10.5) },
        ];
    });
    panels.push({
        id: 'wall-back', name: 'Back wall', polygon: rect(colX, yWall2, L, W),
        hinge: hinge(pt(colX, yBase), pt(colR, yBase)),
        parentId: 'base', foldAngle: 90, foldStage: [0.1, 0.4],
        slits: wallSlits(yWall2, W), ...box,
    });
    panels.push({
        id: 'wall-top', name: 'Top wall', polygon: rect(colX, yWall1, L, D),
        hinge: hinge(pt(colX, yWall2), pt(colR, yWall2)),
        parentId: 'wall-back', foldAngle: 90, foldStage: [0.4, 0.6],
        slits: wallSlits(yWall1, D), ...box,
    });
    for (const [wall, y0, h] of [['wall-back', yWall2, W], ['wall-top', yWall1, D]] as const) {
        for (const dir of [-1, 1] as const) {
            const edgeX = dir < 0 ? colX : colR;
            const tabW = 9.5 * sx;
            panels.push({
                id: `${wall}-tab-${dir < 0 ? 'left' : 'right'}`, name: 'Side tab',
                polygon: [
                    pt(edgeX, y0), pt(edgeX + dir * tabW, y0 + 10),
                    pt(edgeX + dir * tabW, y0 + h - 10.207), pt(edgeX, y0 + h),
                ],
                hinge: hinge(pt(edgeX, y0), pt(edgeX, y0 + h)),
                parentId: wall, foldAngle: 90, foldStage: [0.5, 0.7], ...box,
            });
        }
    }
    // Lid with three oval holes: DXF ellipse centres 30/75/120 from the
    // column edge, rx 15, ry 18.371, centred in the lid row.
    const holes = [30, 75, 120].map((cx) =>
        ellipse(colX + cx * sx, yLid + lidH / 2, 15 * sx, Math.min(18.371, lidH * 0.45)));
    if (params.options?.window) {
        holes.push(rect(colX + L * 0.35, yLid + lidH * 0.3, L * 0.3, lidH * 0.4));
    }
    panels.push({
        id: 'lid', name: 'Lid', polygon: rect(colX, yLid, L, lidH), holes,
        hinge: hinge(pt(colX, yWall1), pt(colR, yWall1)),
        parentId: 'wall-top', foldAngle: 90, foldStage: [0.6, 0.9], ...box,
    });
    // Diamond lid flaps: DXF outline points (left, from lid top corner),
    // x offsets from the column edge, y as a fraction of the lid row.
    // Rounded r3 corners are sampled by the intermediate points.
    const diamond: [number, number][] = [
        [0, 84.853], [-13.906, 70.947], [-14.142, 72.125], [-19.546, 75.471],
        [-23.247, 75.041], [-32.615, 65.673], [-33.044, 61.973],
        [-29.698, 56.569], [-28.52, 56.333], [-42.426, 42.427],
        [-28.52, 28.52], [-29.698, 28.284], [-33.044, 22.88],
        [-32.615, 19.18], [-23.247, 9.812], [-19.546, 9.383],
        [-14.142, 12.728], [-13.906, 13.907], [0, 0],
    ];
    for (const dir of [-1, 1] as const) {
        const edgeX = dir < 0 ? colX : colR;
        // dx is negative (outward for the left flap); mirror for the right.
        const polygon = diamond.map(([dx, dy]) =>
            pt(edgeX + (dir < 0 ? dx * sx : -dx * sx), yLid + dy * lidH / 84.853));
        panels.push({
            id: `lid-flap-${dir < 0 ? 'left' : 'right'}`, name: 'Lid side flap',
            polygon,
            hinge: hinge(pt(edgeX, yLid), pt(edgeX, yWall1)),
            parentId: 'lid', foldAngle: 90, foldStage: [0.75, 0.95],
            creases: [
                { a: pt(edgeX + (dir < 0 ? -13.789 : 13.789) * sx, yLid + 70.357 * lidH / 84.853),
                  b: pt(edgeX + (dir < 0 ? -27.931 : 27.931) * sx, yLid + 56.215 * lidH / 84.853) },
                { a: pt(edgeX + (dir < 0 ? -27.931 : 27.931) * sx, yLid + 28.638 * lidH / 84.853),
                  b: pt(edgeX + (dir < 0 ? -13.789 : 13.789) * sx, yLid + 14.496 * lidH / 84.853) },
            ],
            ...box,
        });
    }
    if (tip > 0) {
        const inset = 3.483 * sx;
        panels.push({
            id: 'tip-flap', name: 'Tip flap',
            polygon: [pt(colX, yLid), pt(colR, yLid), pt(colR - inset, yTip), pt(colX + inset, yTip)],
            hinge: hinge(pt(colX, yLid), pt(colR, yLid)),
            parentId: 'lid', foldAngle: 90, foldStage: [0.85, 1], ...box,
        });
    }

    // Separate sleeve strip (DXF x 0..90, y 34.603..296.103): panels
    // 62/62.5/62/62 then a glue trapezoid 13 with 3.483 insets.
    // Sleeve panel heights from DXF folds per flute 2026-12-24:
    // N 268, F 270.8, E 275, B2.5 289, B3 296 total incl. 13 glue.
    const sleevePts: [number, number[]][] = [
        [0.5, [62, 62.5, 62, 62]], [1, [63.5, 63.5, 64.5, 63.5]],
        [1.2, [64.3, 64.1, 65.3, 64.1]], [1.5, [65.5, 65, 66.5, 65]],
        [2.5, [69.5, 68, 70.5, 68]], [3, [71.5, 69.5, 72.5, 69.5]],
    ];
    let sleeveBase: number[];
    if (t < 0.5) {
        const sleevePanel = (W + D) / 2 + 1.5 + t;
        sleeveBase = [sleevePanel, sleevePanel + 0.5, sleevePanel, sleevePanel];
    } else {
        let i = sleevePts.findIndex(([pt]) => t <= pt);
        if (i < 0) i = sleevePts.length - 1;
        if (i === 0) sleeveBase = sleevePts[0][1];
        else {
            const [t0, a] = sleevePts[i - 1], [t1, b] = sleevePts[i];
            const f = (t - t0) / (t1 - t0);
            sleeveBase = a.map((v, k) => v + (b[k] - v) * f);
        }
        const scale = (W + D) / 120;
        sleeveBase = sleeveBase.map((v) => v * scale);
    }
    const sleeveHeights = sleeveBase;
    const sleeveH = sleeveGlue + sleeveHeights.reduce((a, b) => a + b, 0);
    const sleeveY = Math.max(0, (sheetH - sleeveH) * 0.251);
    const sleeve = { side: 'outside' as const, part: 'sleeve' as const };
    let sy = sleeveY;
    for (let i = 0; i < 4; i++) {
        panels.push({
            id: `sleeve-${i + 1}`, name: `Sleeve panel ${i + 1}`,
            polygon: rect(0, sy, sleeveBand, sleeveHeights[i]),
            ...(i > 0 ? {
                hinge: hinge(pt(0, sy), pt(sleeveBand, sy)),
                parentId: `sleeve-${i}`, foldAngle: 90, foldStage: [0.2 + i * 0.15, 0.45 + i * 0.15] as [number, number],
            } : { foldAngle: 0 }),
            ...sleeve,
        });
        sy += sleeveHeights[i];
    }
    if (sleeveGlue > 0) {
        const inset = 3.483 * sleeveBand / 90;
        panels.push({
            id: 'sleeve-glue', name: 'Sleeve glue flap',
            polygon: [pt(0, sy), pt(sleeveBand, sy), pt(sleeveBand - inset, sy + sleeveGlue), pt(inset, sy + sleeveGlue)],
            hinge: hinge(pt(0, sy), pt(sleeveBand, sy)),
            parentId: 'sleeve-4', foldAngle: 90, foldStage: [0.7, 0.9], ...sleeve,
        });
    }

    return { ...buildDielineResult(panels, {
        bleed,
        parts: ['tray', 'sleeve'],
        combinedSheet: true,
        sheetLabels: [
            { text: 'Box', x: colX, y: sheetH + 8, width: L },
            { text: 'Sleeve', x: 0, y: sleeveY + sleeveH + 8, width: sleeveBand },
        ],
        sizes: {
            // Page at t = 0.5: inner 148.9 x 58.9 x 58.9, outer 150.9 cube-ish.
            inner: { length: L - 2.2 * t, width: W - 2.2 * t, depth: D - 2.2 * t },
            knife: { length: L, width: W, depth: D },
            outer: { length: L + 1.8 * t, width: W + 1.8 * t, depth: D + 1.8 * t },
            foldOffset: t,
        },
    }), dxfBleed: true };
}
