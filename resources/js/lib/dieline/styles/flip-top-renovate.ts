import type { BoxParams, Panel, Pt } from '../../../types/design';
import { pt, rect } from '../geometry';
import { buildDielineResult } from '../result';
import { clamp, dims, hinge } from './parts';

/**
 * Pacdora 157080 Packaging Renovate Box (gift flip-lid box with sleeve).
 * Reference evidence, 2026-12-23, public page + free DXF download at defaults
 * (no login): Manufacture 150 x 60 x 60 mm on 350g white (t = 0.5).
 * The DXF (mm, layers cuts/folds/bleeds) contains two identical sheets offset
 * by (30, 60); one sheet's cut bounds are 385.0 x 399.35 mm, matching the
 * page's design area 15.1575 x 15.7226 in. Layout read from that sheet:
 * a separate sleeve strip (glue 13 + four ~62.25 panels, band width 90) and
 * a main blank: tip flap 13, lid panel 84.85 with three 30 x 36.74 oval
 * holes and diamond side flaps, four 60 panels (the third carrying wing
 * flaps 59.5 wide with diagonal gusset creases), trapezoidal bottom flap
 * 61.5. Internal panel splits below follow those coordinates; anything not
 * in the DXF/page data is local reconstruction, not verified parity.
 *
 * Thickness calibration: exact design areas observed on the page at fixed
 * Manufacture 150 x 60 x 60 (inches converted to mm). Width shrinks as board
 * thickens through paperboard/N-flute, then jumps at F-flute; height grows.
 * Points not listed (white 250/300/400, kraft 190/250 exact areas, flutes
 * beyond F) were not retained/checked and are interpolated/extrapolated.
 */
export const RENOVATE_157080_CALIBRATION = {
    // [thickness mm, design-area width mm, design-area height mm]
    points: [
        [0.2, 385.6, 398.45], // art 200g
        [0.27, 385.46, 398.66], // white 210g
        [0.32, 385.34, 399.01], // art 350g
        [0.5, 385.0, 399.35], // white/kraft 350g, white/kraft custom
        [1.0, 384.0, 400.85], // corrugated N
        [1.2, 387.6, 401.45], // corrugated F
    ] as const,
    /** Design-area offset from the t = 0.5 sheet, interpolated between points. */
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
        // Beyond F-flute (unverified): continue the last slope, capped.
        const extra = t - 1.2;
        return {
            width: Math.min(2.6 + 18 * extra, 60),
            height: Math.min(2.1 + 3 * extra, 30),
        };
    },
};

/** Editable flap defaults (mm at factory size); every field moves geometry. */
export function renovateFlapSpecs(params: BoxParams) {
    const { L, W, D } = dims(params);
    return {
        wing: [Math.max(10, W - 0.5), 5, Math.max(10, W * 1.5)],
        lid: [D + 24.85, Math.max(10, D * 0.5), D * 2 + 40],
        tip: [13, 0, 60],
        sleeveBand: [Math.max(20, L * 0.6), 10, Math.max(20, L)],
        sleeveGlue: [13, 0, 40],
        spacing: [16, 0, 80],
        bleed: [3, 0, 10],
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
    const wing = Math.max(5, take('wing', 'renovateWing') + off.width / 2);
    const lidH = Math.max(10, take('lid', 'renovateLid') + off.height);
    const tip = take('tip', 'renovateTip');
    const sleeveBand = take('sleeveBand', 'renovateSleeve');
    const sleeveGlue = take('sleeveGlue', 'renovateGlue');
    const spacing = take('spacing', 'partGap');
    const bleed = take('bleed', 'bleed');

    // Main blank column; right margin 10 at factory size closes the sheet.
    const colX = sleeveBand + spacing + wing;
    const colR = colX + L;
    const rightMargin = 10;
    // Stack, top to bottom: tip, lid (oval holes), wall, wall, base (wings),
    // wall, bottom flap. Panel heights alternate depth/width like the DXF.
    const yTip = 0;
    const yLid = yTip + tip;
    const yWall1 = yLid + lidH;
    const yWall2 = yWall1 + D;
    const yBase = yWall2 + W;
    const yWall3 = yBase + D;
    const yBottom = yWall3 + W;
    const sheetH = yBottom + D + 1.5;

    const panels: Panel[] = [];
    const box = { side: 'outside' as const, part: 'tray' as const };
    // Base panel (root) with wing flaps + diagonal gussets.
    panels.push({
        id: 'base', name: 'Base', polygon: rect(colX, yBase, L, D),
        foldAngle: 0, ...box,
    });
    for (const dir of [-1, 1] as const) {
        const name = dir < 0 ? 'left' : 'right';
        const edgeX = dir < 0 ? colX : colR;
        const outerX = edgeX + dir * wing;
        // Wing: rectangle split by the diagonal gusset crease (DXF diagonals
        // run corner to corner of the wing's inner square).
        const g = Math.min(wing, D);
        panels.push({
            id: `wing-${name}`, name: `Wing ${name}`,
            polygon: [pt(edgeX, yBase), pt(outerX, yBase), pt(outerX, yBase + D), pt(edgeX, yBase + D)],
            hinge: hinge(pt(edgeX, yBase), pt(edgeX, yBase + D)),
            parentId: 'base', foldAngle: 90, foldStage: [0.1, 0.4],
            creases: [{ a: pt(edgeX, yBase + (dir < 0 ? D : 0)), b: pt(edgeX + dir * g, yBase + (dir < 0 ? D - g : g)) }],
            ...box,
        });
        // Small end tab on each wing (DXF notched tabs at wing ends).
        panels.push({
            id: `wing-tab-${name}`, name: `Wing tab ${name}`,
            polygon: [pt(outerX, yBase + D * 0.35), pt(outerX + dir * 10, yBase + D * 0.5), pt(outerX, yBase + D * 0.65)],
            hinge: hinge(pt(outerX, yBase + D * 0.35), pt(outerX, yBase + D * 0.65)),
            parentId: `wing-${name}`, foldAngle: 90, foldStage: [0.4, 0.55], ...box,
        });
    }
    // Wall below base + trapezoidal bottom flap.
    panels.push({
        id: 'wall-front', name: 'Front wall', polygon: rect(colX, yWall3, L, W),
        hinge: hinge(pt(colX, yWall3), pt(colR, yWall3)),
        parentId: 'base', foldAngle: 90, foldStage: [0.1, 0.4], ...box,
    });
    const trapInset = Math.min(30, L * 0.2);
    panels.push({
        id: 'bottom-flap', name: 'Bottom flap',
        polygon: [pt(colX, yBottom), pt(colR, yBottom), pt(colR - trapInset, sheetH), pt(colX + trapInset, sheetH)],
        hinge: hinge(pt(colX, yBottom), pt(colR, yBottom)),
        parentId: 'wall-front', foldAngle: 90, foldStage: [0.55, 0.75], ...box,
    });
    // Walls above base, then lid panel with three oval holes + diamond flaps.
    panels.push({
        id: 'wall-back', name: 'Back wall', polygon: rect(colX, yWall2, L, W),
        hinge: hinge(pt(colX, yBase), pt(colR, yBase)),
        parentId: 'base', foldAngle: 90, foldStage: [0.1, 0.4], ...box,
    });
    panels.push({
        id: 'wall-top', name: 'Top wall', polygon: rect(colX, yWall1, L, D),
        hinge: hinge(pt(colX, yWall2), pt(colR, yWall2)),
        parentId: 'wall-back', foldAngle: 90, foldStage: [0.4, 0.6], ...box,
    });
    // Pointed side tabs on the two middle walls (DXF diamond tabs).
    for (const [wall, y0, h] of [['wall-back', yWall2, W], ['wall-top', yWall1, D]] as const) {
        for (const dir of [-1, 1] as const) {
            const edgeX = dir < 0 ? colX : colR;
            panels.push({
                id: `${wall}-tab-${dir < 0 ? 'left' : 'right'}`, name: 'Side tab',
                polygon: [pt(edgeX, y0 + 2), pt(edgeX + dir * 30, y0 + h / 2), pt(edgeX, y0 + h - 2)],
                hinge: hinge(pt(edgeX, y0 + 2), pt(edgeX, y0 + h - 2)),
                parentId: wall, foldAngle: 90, foldStage: [0.5, 0.7], ...box,
            });
        }
    }
    const holeRy = Math.min(18.37, lidH * 0.3);
    const holes = [0.2, 0.5, 0.8].map((f) =>
        ellipse(colX + L * f, yLid + lidH / 2, Math.min(15, L * 0.12), holeRy));
    if (params.options?.window) {
        // Window option (unchecked on Pacdora): centred window in the lid.
        holes.push(rect(colX + L * 0.35, yLid + lidH * 0.3, L * 0.3, lidH * 0.4));
    }
    panels.push({
        id: 'lid', name: 'Lid', polygon: rect(colX, yLid, L, lidH), holes,
        hinge: hinge(pt(colX, yWall1), pt(colR, yWall1)),
        parentId: 'wall-top', foldAngle: 90, foldStage: [0.6, 0.9], ...box,
    });
    for (const dir of [-1, 1] as const) {
        const edgeX = dir < 0 ? colX : colR;
        const cy = yLid + lidH / 2;
        const hh = Math.min(28, lidH * 0.33);
        panels.push({
            id: `lid-flap-${dir < 0 ? 'left' : 'right'}`, name: 'Lid side flap',
            polygon: [pt(edgeX, cy - hh), pt(edgeX + dir * 28.5, cy), pt(edgeX, cy + hh)],
            hinge: hinge(pt(edgeX, cy - hh), pt(edgeX, cy + hh)),
            parentId: 'lid', foldAngle: 90, foldStage: [0.75, 0.95], ...box,
        });
    }
    if (tip > 0) {
        const inset = Math.min(20, L * 0.13);
        panels.push({
            id: 'tip-flap', name: 'Tip flap',
            polygon: [pt(colX, yLid), pt(colR, yLid), pt(colR - inset, yTip), pt(colX + inset, yTip)],
            hinge: hinge(pt(colX, yLid), pt(colR, yLid)),
            parentId: 'lid', foldAngle: 90, foldStage: [0.85, 1], ...box,
        });
    }

    // Separate sleeve strip: glue + four panels wrapping width x depth.
    // Panel reach grows with board thickness so the sleeve still fits.
    const sleevePanel = (W + D) / 2 + 2.25 + t;
    const sleeveH = sleeveGlue + 4 * sleevePanel;
    const sleeveY = Math.max(0, (sheetH - sleeveH) / 2);
    const sleeve = { side: 'outside' as const, part: 'sleeve' as const };
    let sy = sleeveY;
    if (sleeveGlue > 0) {
        panels.push({
            id: 'sleeve-glue', name: 'Sleeve glue flap', polygon: rect(0, sy, sleeveBand, sleeveGlue),
            hinge: hinge(pt(0, sy + sleeveGlue), pt(sleeveBand, sy + sleeveGlue)),
            parentId: 'sleeve-1', foldAngle: 90, foldStage: [0.7, 0.9], ...sleeve,
        });
        sy += sleeveGlue;
    }
    for (let i = 0; i < 4; i++) {
        panels.push({
            id: `sleeve-${i + 1}`, name: `Sleeve panel ${i + 1}`,
            polygon: rect(0, sy, sleeveBand, sleevePanel),
            ...(i > 0 ? {
                hinge: hinge(pt(0, sy), pt(sleeveBand, sy)),
                parentId: `sleeve-${i}`, foldAngle: 90, foldStage: [0.2 + i * 0.15, 0.45 + i * 0.15] as [number, number],
            } : { foldAngle: 0 }),
            ...sleeve,
        });
        sy += sleevePanel;
    }
    // Right margin spacer is implicit: wing tab reaches colR + wing + 10.
    void rightMargin;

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
