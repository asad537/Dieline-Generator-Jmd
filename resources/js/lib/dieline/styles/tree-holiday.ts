import type { BoxParams, DielineResult, Panel, Pt } from '../../../types/design';
import { resolveFlaps } from '../flaps';
import { polygonsToPath, pt, rect, round, union } from '../geometry';
import { buildDielineResult } from '../result';
import { dims, hinge } from './parts';

/**
 * Pacdora 181600 Tree-shaped Holiday Box (public page + free DXF at defaults,
 * 2026-12-23). Two pieces, body and lid. Each piece is two triangular tree
 * panels (pointed top, trapezoidal trunk notch at the base) plus a perimeter
 * band strip whose panel widths are the tree outline segment lengths
 * (slope, bottom leg, trunk side, trunk top, trunk side, bottom leg, slope),
 * with five sloping-edge glue trapezoids on the band's top edge and a tapered
 * glue flap at its left end. The lid tree is 2 mm wider/taller than the body
 * tree so it fits over it; the lid band is shallower (Details: lid height).
 *
 * Manufacture dimensions: L = tree base, W = tree height, D = body band
 * height (Details L1). Pacdora's design area was exactly 715.24 x 628 mm
 * (28.1591 x 24.7244 in) at the default 180 x 200 x 60 mm for every material
 * actually selected (white 210-400/custom, kraft 190/250/350/custom, N-flute
 * at 0.8 mm), so the outer cut bounds do not move with thickness. Board
 * thickness instead moves the internal allowances below (sloping-flap top
 * insets and trunk-notch clearance), so the cut geometry still changes with
 * every grade while the design area stays fixed, as on Pacdora. Those
 * internal moves are a local per-template allowance: only the 0.5 mm DXF
 * geometry is measured, other thicknesses are unverified internally.
 */
export const TREE_181600 = {
    id: 181600,
    size: [180, 200, 60] as const,
    designArea: [715.24, 628] as const,
    /** Lid tree oversize over the body tree, mm (DXF: 182 x 202 over 180 x 200). */
    lidFit: 2,
    /** Gap between the body band and the lid tree apex on the sheet, mm (DXF). */
    partGap: 15,
};

/** Sloping glue trapezoids on the band top edge, as x intervals in DXF mm at
 * the default size: [bottomLeft, bottomRight, topLeft, topRight]. Body band
 * is 706.82 mm wide starting at the glue flap's crease (x=15 in the DXF);
 * lid band is 715.24 mm wide. Scaled by band width for other sizes. */
const BODY_FLAPS: [number, number, number, number][] = [
    [15, 234.32, 48.33, 211.12],
    [234.32, 309.62, 257.52, 306.62],
    [324.91, 396.91, 327.91, 393.91],
    [412.2, 487.5, 415.2, 464.3],
    [487.5, 706.82, 510.7, 673.49],
];
const LID_FLAPS: [number, number, number, number][] = [
    [15, 236.55, 48.3, 213.34],
    [236.55, 312.85, 259.76, 309.95],
    [328.12, 402.12, 331.02, 399.22],
    [417.39, 493.69, 420.29, 470.48],
    [493.69, 715.24, 516.9, 681.94],
];
const BODY_BAND_W = 706.82;
const LID_BAND_W = 715.24;

type Piece = {
    part: 'base' | 'lid';
    label: string;
    /** Tree base / height. */
    base: number;
    height: number;
    /** Band height (body L1, lid height). */
    band: number;
    /** Trunk end width (Details L2) and trunk height (Details W1), body values. */
    trunkWidth: number;
    trunkHeight: number;
    /** Sloping glue flap length. */
    slopeFlap: number;
    /** Glue flap end angle, degrees. */
    glueAngle: number;
    flaps: [number, number, number, number][];
    bandRefW: number;
};

function piecePanels(piece: Piece, o: { glue: number; t: number; x0: number; yTreeBase: number; bandGap: number }): Panel[] {
    const { part, label } = piece;
    const prefix = part === 'lid' ? 'lid-' : '';
    const same = { side: 'outside' as const, part };
    const panels: Panel[] = [];
    const B = piece.base;
    const H = piece.height;
    // Trunk (Pacdora Details L2/W1, live-verified 2026-12-23; DXF body:
    // end width 72, opening 60, depth 30; lid is the same +2/+2/+1).
    // Editing L2 widens the whole trunk, keeping the DXF side taper run
    // (end minus opening = 0.4L - L/3); thickness widens the clearance.
    const fit = part === 'lid' ? TREE_181600.lidFit : 0;
    const clear = o.t - 0.5;
    const notchTop = piece.trunkWidth + fit + clear;
    const notchOpen = notchTop - (0.4 - 1 / 3) * (B - fit);
    const notchDepth = piece.trunkHeight + fit / 2;
    const tree = (x: number): Pt[] => [
        pt(x, o.yTreeBase),
        pt(x + B / 2, o.yTreeBase - H),
        pt(x + B, o.yTreeBase),
        pt(x + (B + notchOpen) / 2, o.yTreeBase),
        // The trunk protrudes below the tree base line (DXF: body trunk
        // 30 mm below the 200 mm slope base, lid 31 below its 202 base).
        pt(x + (B + notchTop) / 2, o.yTreeBase + notchDepth),
        pt(x + (B - notchTop) / 2, o.yTreeBase + notchDepth),
        pt(x + (B - notchOpen) / 2, o.yTreeBase),
    ];
    // Front and back tree panels, side by side as on the DXF sheet
    // (body trees at x 0 and 195 = L + 15; lid trees at 0 and 197).
    const treeGap = 15;
    panels.push({ id: `${prefix}tree-front`, name: `${label} Tree Front`, polygon: tree(o.x0), foldAngle: 0, foldStage: [0, 0.2], ...same });
    panels.push({ id: `${prefix}tree-back`, name: `${label} Tree Back`, polygon: tree(o.x0 + B + treeGap), foldAngle: 0, foldStage: [0, 0.2], ...same });

    // Perimeter band: panel widths are the tree outline segment lengths.
    const slope = Math.hypot(B / 2, H);
    const leg = (B - notchOpen) / 2;
    const trunkSide = Math.hypot((notchTop - notchOpen) / 2, notchDepth);
    // DXF crease positions: slope widths rounded to 0.01 mm, trunk-side
    // widths truncated, so creases land exactly on the DXF positions and
    // the sheet width is the measured 715.24 mm.
    const trunc = (w: number) => Math.floor(w * 100) / 100;
    const round2 = (w: number) => Math.round(w * 100) / 100;
    const widths = [round2(slope), leg, trunc(trunkSide), notchTop, trunc(trunkSide), leg, round2(slope)];
    const names = ['Slope Left', 'Bottom Left', 'Trunk Left', 'Trunk Top', 'Trunk Right', 'Bottom Right', 'Slope Right'];
    // Band top edge sits below the tree base: DXF gap is 60 mm body / 61 lid
    // (tree base to band top), i.e. the body depth, so the sloping flaps and
    // trunk notch clear each other on the sheet.
    const bandTop = o.yTreeBase + o.bandGap + fit / 2;
    const xs: number[] = [o.x0 + o.glue];
    for (const w of widths) xs.push(xs[xs.length - 1] + w);
    // Direction change of the tree outline at each band crease (degrees).
    const outline: Pt[] = [
        pt(B / 2, -H), pt(0, 0), pt((B - notchOpen) / 2, 0),
        pt((B - notchTop) / 2, -notchDepth), pt((B + notchTop) / 2, -notchDepth),
        pt((B + notchOpen) / 2, 0), pt(B, 0), pt(B / 2, -H),
    ];
    const turn = (i: number) => {
        const a = outline[i], b = outline[i + 1], c = outline[i + 2];
        const v1 = Math.atan2(b.y - a.y, b.x - a.x);
        const v2 = Math.atan2(c.y - b.y, c.x - b.x);
        let d = ((v2 - v1) * 180) / Math.PI;
        while (d > 180) d -= 360;
        while (d < -180) d += 360;
        return Math.abs(d);
    };
    // Root the strip at the trunk-top panel and fold outwards both ways.
    const rootIdx = 3;
    for (let i = 0; i < widths.length; i++) {
        const id = `${prefix}band-${i}`;
        const parent = i === rootIdx ? undefined : `${prefix}band-${i < rootIdx ? i + 1 : i - 1}`;
        const hingeX = i < rootIdx ? xs[i + 1] : xs[i];
        panels.push({
            id,
            name: `${label} Band ${names[i]}`,
            polygon: rect(xs[i], bandTop, widths[i], piece.band),
            foldAngle: i === rootIdx ? 0 : turn(i < rootIdx ? i : i - 1),
            foldStage: [0.2, 0.7],
            ...(parent ? { parentId: parent, hinge: hinge(pt(hingeX, bandTop), pt(hingeX, bandTop + piece.band)) } : {}),
            ...same,
        });
    }
    // Tapered glue flap at the left end of the band. Its end angle is the
    // Details side-panel / lid glue-flap angle (15 degrees at default: the
    // DXF taper inset is band * (1 - tan?) -- measured inset 4.02 mm on the
    // 60 mm body band and 4.02 on the 30 mm lid band, i.e. glue * tan(15deg)).
    const inset = Math.min(piece.band / 2 - 0.5, o.glue * Math.tan((piece.glueAngle * Math.PI) / 180));
    panels.push({
        id: `${prefix}glue-flap`,
        name: `${label} Glue Flap`,
        polygon: [pt(xs[0], bandTop), pt(xs[0] - o.glue, bandTop + inset), pt(xs[0] - o.glue, bandTop + piece.band - inset), pt(xs[0], bandTop + piece.band)],
        parentId: `${prefix}band-0`,
        hinge: hinge(pt(xs[0], bandTop), pt(xs[0], bandTop + piece.band)),
        foldAngle: 90,
        foldStage: [0.7, 0.9],
        side: 'inside',
        part,
    });
    // Five sloping-edge glue trapezoids above the band top edge. Thickness
    // pulls their top corners in (clearance against the tree panels).
    const bandW = xs[xs.length - 1] - o.x0;
    const scaleX = bandW / piece.bandRefW;
    piece.flaps.forEach(([bl, br, tl, tr], i) => {
        const yTop = bandTop - piece.slopeFlap;
        const insetT = Math.max(0, clear);
        // DXF cuts a vertical slit through flaps 2 and 4 at the band crease
        // inside them (body x 294.32 / 427.5, lid 296.55 / 433.69), splitting
        // each into two flaps so it can fold around the trunk corner.
        const slit = i === 1 ? xs[2] - o.x0 : i === 3 ? xs[5] - o.x0 : null;
        const spans: [number, number, number, number][] = slit === null
            ? [[bl, br, tl, tr]]
            : [[bl, slit / scaleX, tl, slit / scaleX], [slit / scaleX, br, slit / scaleX, tr]];
        spans.forEach(([sbl, sbr, stl, str], j) => {
            panels.push({
                id: `${prefix}slope-flap-${i}${spans.length > 1 ? `-${j}` : ''}`,
                name: `${label} Sloping Glue Flap ${i + 1}${spans.length > 1 ? ` (${j + 1}/2)` : ''}`,
                polygon: [
                    pt(o.x0 + sbl * scaleX, bandTop),
                    pt(o.x0 + (stl + (j === 0 ? insetT : 0)) * scaleX, yTop),
                    pt(o.x0 + (str - (j === spans.length - 1 ? insetT : 0)) * scaleX, yTop),
                    pt(o.x0 + sbr * scaleX, bandTop),
                ],
                parentId: `${prefix}band-${[0, 1, 3, 5, 6][i]}`,
                hinge: hinge(pt(o.x0 + sbl * scaleX, bandTop), pt(o.x0 + sbr * scaleX, bandTop)),
                foldAngle: 90,
                foldStage: [0.7, 1],
                ...same,
            });
        });
    });
    return panels;
}

export function generateTreeHoliday(params: BoxParams): DielineResult {
    const { L, W, D, t } = dims(params);
    const f = resolveFlaps(params);
    const bodyBand = f.treeL1;
    const lidBand = f.lidDepth;
    // Sheet layout as on the DXF (flipped to y-down): body trees, body band,
    // 15 mm gap, lid trees, lid band. Tree base y for the body is W.
    // Sheet gap tree base to band top is 60 on the DXF; a taller trunk
    // (W1 edited up) pushes the band down so trunk and slope flaps clear.
    const bandGap = Math.max(60, f.treeW1 + 30);
    const body = piecePanels(
        { part: 'base', label: 'Body', base: L, height: W, band: bodyBand, trunkWidth: f.treeL2, trunkHeight: f.treeW1, slopeFlap: f.treeSlopeFlap1, glueAngle: f.glueAngle, flaps: BODY_FLAPS, bandRefW: BODY_BAND_W },
        { glue: f.glue, t, x0: 0, yTreeBase: W, bandGap },
    );
    const bodyBandBottom = W + bandGap + bodyBand;
    const lidTreeBase = bodyBandBottom + TREE_181600.partGap + (W + TREE_181600.lidFit);
    const lid = piecePanels(
        { part: 'lid', label: 'Lid', base: L + TREE_181600.lidFit, height: W + TREE_181600.lidFit, band: lidBand, trunkWidth: f.treeL2, trunkHeight: f.treeW1, slopeFlap: f.treeSlopeFlap2, glueAngle: f.treeLidGlueAngle, flaps: LID_FLAPS, bandRefW: LID_BAND_W },
        { glue: f.glue, t, x0: 0, yTreeBase: lidTreeBase, bandGap },
    );
    const size = (length: number, width: number, depth: number) => ({ length: round(length), width: round(width), depth: round(depth) });
    const result = buildDielineResult([...body, ...lid], {
        parts: ['base', 'lid'],
        combinedSheet: true,
        bleed: f.bleed,
        tidyBleed: params.flapSizes?.bleed !== undefined,
        sizes: {
            // Manufacture creases are fixed across thickness on Pacdora; the
            // inside shrinks and the outside grows with the board.
            inner: size(L - 2 * t, W - 2 * t, D - 2 * t),
            knife: size(L, W, D),
            outer: size(L + TREE_181600.lidFit + 2 * t, W + TREE_181600.lidFit + 2 * t, D + t),
            foldOffset: round(t),
        },
    });
    if (params.measuredPaperPreset && params.flapSizes?.standard) result.dxfBleed = true;
    // Pacdora's bleed outline is a mitred offset of the cut outline (the tree
    // apex bleed comes to a point 7.3 mm past the cut at 3 mm bleed), where
    // the generic offset clips sharp corners. Rebuild it mitred, per piece.
    if (f.bleed > 0) {
        const miter = (polygon: Pt[], d: number): Pt[] => {
            const area2 = polygon.reduce((sum, q, i) => {
                const n = polygon[(i + 1) % polygon.length];
                return sum + q.x * n.y - n.x * q.y;
            }, 0);
            const sign = area2 >= 0 ? 1 : -1;
            const lines = polygon.map((q, i) => {
                const n = polygon[(i + 1) % polygon.length];
                const dx = n.x - q.x;
                const dy = n.y - q.y;
                const len = Math.hypot(dx, dy) || 1;
                // Outward normal for the polygon's winding.
                const nx = (sign * dy) / len;
                const ny = (-sign * dx) / len;
                return { px: q.x + nx * d, py: q.y + ny * d, dx: dx / len, dy: dy / len };
            });
            return lines.map((line, i) => {
                const prev = lines[(i + lines.length - 1) % lines.length];
                const denom = prev.dx * line.dy - prev.dy * line.dx;
                if (Math.abs(denom) < 1e-9) return pt(line.px, line.py);
                const t = ((line.px - prev.px) * line.dy - (line.py - prev.py) * line.dx) / denom;
                return pt(prev.px + prev.dx * t, prev.py + prev.dy * t);
            });
        };
        const outline = union([...body, ...lid].map((panel) => panel.polygon));
        result.bleedPath = polygonsToPath(outline.map((polygon) => miter(polygon, f.bleed)));
    }
    return result;
}
