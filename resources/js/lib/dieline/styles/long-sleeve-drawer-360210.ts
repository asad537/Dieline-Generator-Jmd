import type { BoxParams, ChipboardPiece, DielineResult, Panel, Pt } from '../../../types/design';
import { resolveFlaps } from '../flaps';
import { arcPoints, bounds, pt, rect, round, signedArea, translate } from '../geometry';
import { buildDielineResult } from '../result';
import { clamp, dims } from './parts';

/**
 * Pacdora 360210 "Long sleeve gift drawer box", rebuilt edge-for-edge from the
 * signed-in DXF download at 304 x 84 x 84 mm, rigid board t = 2 mm
 * (fixture: reference/long-sleeve-drawer-360210-304x84x84-t2-reference.dxf,
 * captured 2026-12-24). The DXF carries six sheets, in this order:
 *
 *   1. Drawer wrapping paper 420.7 x 360.8: four faces 304.6 long, bands
 *      84 / 84.6 / 84.6 / 84.6, 30 mm turn-in tabs behind a 2.5 mm gap strip
 *      on the open (left) end, 20 mm corner wings and an 83.6 x 83.6 end flap
 *      on the closed (right) end, 23 mm seam flap (10 degree taper) below
 *      the last band. Bleed 3 mm.
 *   2. Sleeve wrapping paper 396.7 x 384.8: the same construction mirrored,
 *      274.6 long, bands 90 / 90.6 / 90.6 / 90.6, end flap 89.6 x 89.6 on
 *      the left, turn-ins on the right. Bleed 3 mm.
 *   3. Drawer greyboard end piece 84 x 84: 80 x 80 core, 42 mm wide tabs
 *      standing 2 mm proud on every side.
 *   4. Drawer greyboard strip 304 x 336: four 84 mm faces, 2 mm teeth
 *      (61 mm pitch) on both long edges, 2 mm steps (42 mm pitch) on the
 *      closed-end edge.
 *   5. Sleeve greyboard end piece 90 x 90: 86 x 86 core, 45 mm tabs.
 *   6. Sleeve greyboard strip 274 x 360: four 90 mm faces, 55 mm tooth
 *      pitch, 45 mm step pitch on the closed-end edge.
 *
 * So the drawer is a long rigid tube (304 long, 84 x 84) closed at one end,
 * and the sleeve is a shorter, larger rigid tube (274 long, 90 x 90) closed
 * at the opposite end that slides over it, leaving 30 mm of drawer showing
 * to pull. Sleeve cross-section = drawer cross + 2t + 2 (90 at t = 2);
 * sleeve length = L - 30. Wrap faces are core length + 0.6, first band the
 * plain cross size and the other three +0.6; the turn-in gap strip is
 * t + 0.5, tab corner radius t, end-flap relief arc r0.5, greyboard teeth /
 * steps / end tabs t deep. Those t-scalings are read off the single t = 2
 * DXF, so other calipers, other sizes (including W != D band order), Pacdora
 * flap bounds and its greyed material list stay UNVERIFIED until swept live.
 */

const CW = Math.sign(signedArea(rect(0, 0, 1, 1)));
const wound = (poly: Pt[]) => (Math.sign(signedArea(poly)) === CW ? poly : [...poly].reverse());

export type LongSleeveDrawer360210Sizes = {
    L: number; W: number; D: number; t: number;
    /** Sleeve greyboard length (L - 30 at defaults; flap `outerLength`). */
    sleeveLength: number;
    /** Sleeve greyboard cross-section (W/D + 2t + 2 at defaults). */
    sleeveW: number; sleeveD: number;
    /** Turn-in tab reach from its crease (flap `tab`). */
    turnIn: number;
    /** Corner wing depth at the closed end (flap `wing`). */
    wing: number;
    /** Seam flap depth below the last wrap band (flap `glue`). */
    seam: number;
    partGap: number;
    bleed: number;
};

export function longSleeveDrawer360210Sizes(params: BoxParams): LongSleeveDrawer360210Sizes {
    const { L, W, D } = dims(params);
    const t = params.rigid?.boardThickness !== undefined
        ? (params.unit === 'in' ? params.rigid.boardThickness * 25.4 : params.rigid.boardThickness)
        : dims(params).t;
    if (!(L > 0 && W > 0 && D > 0 && t > 0)) {
        throw new RangeError(`360210 needs positive length/width/depth/thickness, got ${L}x${W}x${D} t=${t}`);
    }
    const f = resolveFlaps(params);
    return {
        L, W, D, t,
        sleeveLength: clamp(f.outerLength, L * 0.4, L),
        sleeveW: W + 2 * t + 2,
        sleeveD: D + 2 * t + 2,
        turnIn: f.tab,
        wing: f.wing,
        seam: f.glue,
        partGap: f.partGap,
        bleed: f.bleed,
    };
}

type Piece = {
    key: 'drawer' | 'sleeve';
    /** Greyboard strip length and cross-section. */
    len: number; crossW: number; crossD: number;
    /** Closed end on the right of the sheet (drawer) or the left (sleeve). */
    closedRight: boolean;
    /** Measured wing diagonal runs (mm at wing = 20), bands 3 and 4. */
    wingDiag3: number; wingDiag4: number; wingDiag4Bottom: number;
};

const STAGE = {
    side: [0, 0.4] as [number, number],
    top: [0.35, 0.7] as [number, number],
    end: [0.55, 0.85] as [number, number],
    turnIn: [0.7, 1] as [number, number],
};

/**
 * One wrapping-paper sheet in local coordinates: main faces from x = 0 to
 * x = len + 0.6, bands stacked from y = 0. The closed end (wings + end flap)
 * is drawn on the right and mirrored for the sleeve; turn-ins on the left.
 */
function wrapPanels(piece: Piece, s: LongSleeveDrawer360210Sizes): Panel[] {
    const { t } = s;
    const mainLen = piece.len + 0.6;
    const bands = [piece.crossW, piece.crossD + 0.6, piece.crossW + 0.6, piece.crossD + 0.6];
    const ys = [0];
    for (const b of bands) ys.push(ys[ys.length - 1] + b);
    const gap = t + 0.5;
    const dir = piece.closedRight ? 1 : -1;
    // x in "closed-end" space: 0 at the main edge, positive outwards.
    const cx = (v: number) => (piece.closedRight ? mainLen + v : -v);
    const ox = (v: number) => (piece.closedRight ? -v : mainLen + v); // open-end space
    const P = (x: number, y: number) => pt(x, y);
    const poly = (pts: Pt[]) => wound(pts);
    const name = piece.key === 'drawer' ? 'Drawer' : 'Sleeve';
    const same = { side: 'outside' as const, part: piece.key };
    const panels: Panel[] = [];

    // Faces: band 3 is the floor (root), 2 and 4 the sides, 1 the top.
    const faceParent: (string | undefined)[] = [`${piece.key}-face-2`, `${piece.key}-face-3`, undefined, `${piece.key}-face-3`];
    for (let i = 0; i < 4; i++) {
        panels.push({
            id: `${piece.key}-face-${i + 1}`,
            name: `${name} Face ${i + 1}`,
            polygon: rect(0, ys[i], mainLen, bands[i]),
            ...(faceParent[i] ? {
                parentId: faceParent[i],
                hinge: { a: P(0, i === 0 ? ys[1] : i === 1 ? ys[2] : ys[3]), b: P(mainLen, i === 0 ? ys[1] : i === 1 ? ys[2] : ys[3]) },
                foldAngle: 90,
                foldStage: i === 0 ? STAGE.top : STAGE.side,
            } : { foldAngle: 0 }),
            ...same,
        });
    }

    // Seam flap below band 4, 10 degree taper (4.056 mm a side at 23 deep).
    const taper = s.seam * Math.tan((10 * Math.PI) / 180);
    panels.push({
        id: `${piece.key}-seam`,
        name: `${name} Seam Flap`,
        polygon: poly([P(0, ys[4]), P(mainLen, ys[4]), P(mainLen - taper, ys[4] + s.seam), P(taper, ys[4] + s.seam)]),
        parentId: `${piece.key}-face-4`,
        hinge: { a: P(0, ys[4]), b: P(mainLen, ys[4]) },
        foldAngle: 90,
        foldStage: STAGE.top,
        side: 'inside',
        part: piece.key,
    });

    // Open end: gap strip (t + 0.5) then the turn-in tab, corner radius t.
    for (let i = 0; i < 4; i++) {
        const y0 = ys[i], y1 = ys[i + 1];
        panels.push({
            id: `${piece.key}-gap-${i + 1}`,
            name: `${name} Turn Edge ${i + 1}`,
            polygon: poly([P(ox(0), y0), P(ox(gap), y0), P(ox(gap), y1), P(ox(0), y1)]),
            parentId: `${piece.key}-face-${i + 1}`,
            hinge: { a: P(ox(0), y0), b: P(ox(0), y1) },
            foldAngle: 90,
            foldStage: STAGE.turnIn,
            ...same,
        });
        const r = Math.min(t, (y1 - y0) / 2 - 0.1);
        const reach = s.turnIn;
        const mirror = (deg: number) => ((piece.closedRight ? deg : 180 - deg) * Math.PI) / 180;
        const arcTop = arcPoints(P(ox(gap + r), y0), r, mirror(0), mirror(90), 12);
        const arcBot = arcPoints(P(ox(gap + r), y1), r, mirror(-90), mirror(0), 12);
        panels.push({
            id: `${piece.key}-turnin-${i + 1}`,
            name: `${name} Turn-in ${i + 1}`,
            polygon: poly([
                P(ox(gap), y0),
                ...arcTop.slice(1),
                P(ox(gap + reach), y0 + r),
                P(ox(gap + reach), y1 - r),
                ...arcBot.slice(1, -1),
                P(ox(gap), y1),
            ]),
            parentId: `${piece.key}-gap-${i + 1}`,
            hinge: { a: P(ox(gap), y0), b: P(ox(gap), y1) },
            foldAngle: 90,
            foldStage: STAGE.turnIn,
            side: 'inside',
            part: piece.key,
        });
    }

    // Closed end: end flap on band 2, corner wings on bands 1, 3, 4. The
    // r0.5 relief arc at each fold corner is split between wing and flap.
    const relief = 0.5;
    const arcAt = (yFold: number, fromDeg: number, toDeg: number) => {
        const a = (deg: number) => ((dir > 0 ? deg : 180 - deg) * Math.PI) / 180;
        return arcPoints(P(cx(relief), yFold), relief, a(fromDeg), a(toDeg), 8);
    };
    const wing = s.wing;
    const notchX = 2.293 * (wing / 20); // where the 45 degree notch meets the wing's long edge run
    const diag = (v: number) => v * (wing / 20);

    // Band 1 wing: 45 degree top edge, notched bottom edge.
    panels.push({
        id: `${piece.key}-wing-1`,
        name: `${name} Corner Wing 1`,
        polygon: poly([
            P(cx(0), ys[0]),
            P(cx(wing), ys[0] + wing),
            P(cx(wing), ys[1] - 2.5),
            P(cx(notchX), ys[1] - 2.5),
            ...arcAt(ys[1], -135, -180).slice(1),
        ]),
        parentId: `${piece.key}-face-1`,
        hinge: { a: P(cx(0), ys[0]), b: P(cx(0), ys[1]) },
        foldAngle: 90,
        foldStage: STAGE.end,
        ...same,
    });

    // Band 2 end flap: inset 0.5 from both folds, reach = other cross - 0.4.
    const endReach = (piece.key === 'drawer' ? s.W : s.sleeveW) - 0.4;
    panels.push({
        id: `${piece.key}-end`,
        name: `${name} End Flap`,
        polygon: poly([
            ...arcAt(ys[1], 180, 90),
            P(cx(endReach), ys[1] + relief),
            P(cx(endReach), ys[2] - relief),
            ...arcAt(ys[2], -90, -180).slice(1),
        ]),
        parentId: `${piece.key}-face-2`,
        hinge: { a: P(cx(0), ys[1]), b: P(cx(0), ys[2]) },
        foldAngle: 90,
        foldStage: STAGE.end,
        ...same,
    });

    // Band 3 wing: notched top edge, diagonal bottom edge.
    panels.push({
        id: `${piece.key}-wing-3`,
        name: `${name} Corner Wing 3`,
        polygon: poly([
            P(cx(0), ys[2]),
            ...arcAt(ys[2], 180, 135).slice(1),
            P(cx(notchX), ys[2] + 2.5),
            P(cx(wing), ys[2] + 2.5),
            P(cx(wing), ys[3] - diag(piece.wingDiag3) - 0.354),
            ...arcAt(ys[3], -135, -180).slice(1),
        ]),
        parentId: `${piece.key}-face-3`,
        hinge: { a: P(cx(0), ys[2]), b: P(cx(0), ys[3]) },
        foldAngle: 90,
        foldStage: STAGE.end,
        ...same,
    });

    // Band 4 wing: diagonal top and bottom edges.
    panels.push({
        id: `${piece.key}-wing-4`,
        name: `${name} Corner Wing 4`,
        polygon: poly([
            P(cx(0), ys[3]),
            ...arcAt(ys[3], 180, 135).slice(1),
            P(cx(wing), ys[3] + diag(piece.wingDiag4)),
            P(cx(wing), ys[4] - diag(piece.wingDiag4Bottom)),
            P(cx(0), ys[4]),
        ]),
        parentId: `${piece.key}-face-4`,
        hinge: { a: P(cx(0), ys[3]), b: P(cx(0), ys[4]) },
        foldAngle: 90,
        foldStage: STAGE.end,
        ...same,
    });

    return panels;
}

/** Tooth segments along a greyboard long edge: pitch = ceil(len/5), teeth on odd segments. */
function toothEdge(len: number, depth: number, first = Math.ceil(len / 5)): Pt[] {
    const pitch = Math.ceil(len / 5);
    const pts: Pt[] = [];
    let x = 0;
    let seg = 0;
    while (x < len - 1e-9) {
        const next = Math.min(len, x + (seg === 0 ? first : pitch));
        const tooth = seg % 2 === 1;
        const y = tooth ? -depth : 0;
        if (seg === 0) pts.push(pt(x, y));
        else pts.push(pt(x, pts[pts.length - 1].y), pt(x, y));
        pts.push(pt(next, y));
        x = next;
        seg++;
    }
    return pts;
}

/**
 * One greyboard strip: four face panels split at the fold lines. Teeth stand
 * t proud of both long edges; the closed-end edge steps in and out by t at
 * half-cross pitch. Local origin at the strip's main rectangle corner.
 */
function boardStrip(piece: Piece, s: LongSleeveDrawer360210Sizes): Panel[] {
    const { t } = s;
    const bands = [piece.crossW, piece.crossD, piece.crossW, piece.crossD];
    const ys = [0];
    for (const b of bands) ys.push(ys[ys.length - 1] + b);
    const total = ys[4];
    const part = (piece.key + '-board') as Panel['part'];
    const name = piece.key === 'drawer' ? 'Drawer' : 'Sleeve';
    // Steps on the closed-end edge: alternating full / indented at pitch
    // cross/2, short end runs so the pattern centres on the strip.
    const pitch = (piece.key === 'drawer' ? s.D : s.sleeveD) / 2;
    const mainTotal = total - 2 * t; // steps are measured inside the tooth depth
    const endRun = Math.max(1, (mainTotal - 7 * pitch) / 2);
    const stepAt = (y: number) => {
        const start = endRun + t;
        if (y < start || y > start + 7 * pitch) return 0;
        const seg = Math.floor((y - start) / pitch);
        return seg % 2 === 0 ? t : 0;
    };
    const closedX = (y: number) => (piece.closedRight ? piece.len - stepAt(y) : stepAt(y));
    const openX = piece.closedRight ? 0 : piece.len;

    const panels: Panel[] = [];
    for (let i = 0; i < 4; i++) {
        const y0 = ys[i], y1 = ys[i + 1];
        // Side edges within this band, top to bottom, with their steps. The
        // open-end edge is straight; the closed-end edge steps in and out.
        const sideEdge = (closed: boolean): Pt[] => {
            const xAt = (y: number) => closed ? closedX(y) : openX;
            const startY = i === 0 ? t : y0; // side edges start at the main edge, inside the teeth
            if (!closed) return [pt(openX, startY), pt(openX, y1)];
            const breaks = [startY];
            for (let k = 0; k <= 7; k++) {
                const y = endRun + t + k * pitch;
                if (y > startY && y < y1) breaks.push(y);
            }
            breaks.push(y1);
            const edge: Pt[] = [];
            for (let k = 0; k < breaks.length - 1; k++) {
                const ya = breaks[k], yb = breaks[k + 1];
                const x = xAt((ya + yb) / 2);
                if (k === 0) edge.push(pt(x, ya));
                else edge.push(pt(edge[edge.length - 1].x, ya), pt(x, ya));
                edge.push(pt(x, yb));
            }
            return edge;
        };
        const left = sideEdge(!piece.closedRight);
        const right = sideEdge(piece.closedRight);
        // Long edges: teeth on the strip's outer bands. The drawer strip's
        // last-band notches sit 1 mm back from its first-band teeth in the DXF.
        const top: Pt[] = i === 0
            ? toothEdge(piece.len, t)
                .map((q) => pt(q.x, t + q.y))
            : [pt(left[0].x, y0), pt(right[0].x, y0)];
        const bottom: Pt[] = i === 3
            ? toothEdge(piece.len, t, piece.key === 'drawer' ? Math.ceil(piece.len / 5) - 1 : Math.ceil(piece.len / 5))
                .map((q) => pt(q.x, total + q.y)).reverse()
            : [pt(right[right.length - 1].x, y1), pt(left[left.length - 1].x, y1)];
        const joined = [...top, ...right, ...bottom, ...[...left].reverse()];
        const outline = joined.filter((q, i) => i === 0 || Math.hypot(q.x - joined[i - 1].x, q.y - joined[i - 1].y) > 1e-9)
            .filter((q, i, all) => i === 0 || Math.hypot(q.x - all[0].x, q.y - all[0].y) > 1e-9 || i < all.length - 1);
        panels.push({
            id: `${piece.key}-board-face-${i + 1}`,
            name: `${name} Board Face ${i + 1}`,
            polygon: wound(outline),
            ...(i > 0 ? {
                parentId: `${piece.key}-board-face-${i}`,
                hinge: { a: pt(0, y0), b: pt(piece.len, y0) },
                foldAngle: 90,
                foldStage: STAGE.side,
            } : { foldAngle: 0 }),
            side: 'outside',
            part,
        });
    }
    return panels;
}

/** Greyboard end piece: stepped square, tabs t proud, half-cross wide. */
function boardEnd(piece: Piece, s: LongSleeveDrawer360210Sizes): Panel {
    const { t } = s;
    const w = piece.crossW, d = piece.crossD;
    const tabW = w / 2, tabD = d / 2;
    const x0 = (w - tabW) / 2, x1 = x0 + tabW;
    const y0 = (d - tabD) / 2, y1 = y0 + tabD;
    const outline: Pt[] = [
        pt(x0, 0), pt(x1, 0), pt(x1, t), pt(w - t, t), pt(w - t, y0), pt(w, y0),
        pt(w, y1), pt(w - t, y1), pt(w - t, d - t), pt(x1, d - t), pt(x1, d), pt(x0, d),
        pt(x0, d - t), pt(t, d - t), pt(t, y1), pt(0, y1), pt(0, y0), pt(t, y0),
        pt(t, t), pt(x0, t),
    ];
    return {
        id: `${piece.key}-board-end`,
        name: `${piece.key === 'drawer' ? 'Drawer' : 'Sleeve'} Board End Piece`,
        polygon: wound(outline),
        foldAngle: 0,
        side: 'outside',
        part: (piece.key + '-board') as Panel['part'],
    };
}

function shifted(panels: Panel[], dx: number, dy: number): Panel[] {
    return panels.map((p) => ({
        ...p,
        polygon: translate(p.polygon, dx, dy),
        hinge: p.hinge ? { a: pt(p.hinge.a.x + dx, p.hinge.a.y + dy), b: pt(p.hinge.b.x + dx, p.hinge.b.y + dy) } : undefined,
    }));
}

export function generateLongSleeveDrawer360210(params: BoxParams): DielineResult {
    const s = longSleeveDrawer360210Sizes(params);
    const drawer: Piece = {
        key: 'drawer', len: s.L, crossW: s.W, crossD: s.D, closedRight: true,
        wingDiag3: 19.853, wingDiag4: 20.207, wingDiag4Bottom: 20,
    };
    const sleeve: Piece = {
        key: 'sleeve', len: s.sleeveLength, crossW: s.sleeveW, crossD: s.sleeveD, closedRight: false,
        wingDiag3: 19.439, wingDiag4: 14.349, wingDiag4Bottom: 14.142,
    };

    // Six DXF sheets laid out in reading order: drawer wrap, sleeve wrap,
    // drawer board (strip + end piece), sleeve board (strip + end piece).
    const groups: { label: string; panels: Panel[] }[] = [
        { label: 'Drawer · wrapping paper', panels: wrapPanels(drawer, s) },
        { label: 'Sleeve · wrapping paper', panels: wrapPanels(sleeve, s) },
        { label: 'Drawer · greyboard', panels: [...boardStrip(drawer, s), boardEnd(drawer, s)] },
        { label: 'Sleeve · greyboard', panels: [...boardStrip(sleeve, s), boardEnd(sleeve, s)] },
    ];
    // End pieces sit beside their strip, clear of it.
    for (const g of groups.slice(2)) {
        const strip = bounds(g.panels.slice(0, 4).map((p) => p.polygon));
        const end = g.panels[4];
        const eb = bounds([end.polygon]);
        g.panels[4] = shifted([end], strip.maxX + s.partGap - eb.minX, strip.minY - eb.minY)[0];
    }

    const panels: Panel[] = [];
    const sheetLabels: { text: string; x: number; y: number; width: number }[] = [];
    let y = 0;
    for (const g of groups) {
        const b = bounds(g.panels.map((p) => p.polygon));
        panels.push(...shifted(g.panels, -b.minX, y - b.minY));
        sheetLabels.push({ text: g.label, x: 0, y: y - 8, width: b.width });
        y += b.height + s.partGap + 16;
    }

    const chipboard: ChipboardPiece[] = [
        { part: 'drawer-board', name: 'Drawer board strip', width: round(s.L), height: round(2 * (s.W + s.D)), quantity: 1 },
        { part: 'drawer-board', name: 'Drawer board end piece', width: round(s.W), height: round(s.D), quantity: 1 },
        { part: 'sleeve-board', name: 'Sleeve board strip', width: round(s.sleeveLength), height: round(2 * (s.sleeveW + s.sleeveD)), quantity: 1 },
        { part: 'sleeve-board', name: 'Sleeve board end piece', width: round(s.sleeveW), height: round(s.sleeveD), quantity: 1 },
    ];

    const result = buildDielineResult(panels, {
        parts: ['drawer', 'sleeve', 'drawer-board', 'sleeve-board'],
        combinedSheet: true,
        sheetLabels,
        bleed: s.bleed,
        sizes: {
            inner: { length: round(s.L - s.t), width: round(s.W - 2 * s.t), depth: round(s.D - 2 * s.t) },
            knife: { length: round(s.L), width: round(s.W), depth: round(s.D) },
            outer: { length: round(s.L), width: round(s.sleeveW + 2 * s.t), depth: round(s.sleeveD + 2 * s.t) },
            foldOffset: round(s.t + 0.5),
        },
    });
    return { ...result, chipboard, dxfBleed: true };
}
