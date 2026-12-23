import type { BoxParams, DielineResult, Panel, Pt } from '../../../types/design';
import { resolveFlaps } from '../flaps';
import { arcPoints, bounds, pt, rect, round, translate } from '../geometry';
import { buildDielineResult } from '../result';
import { dims, hinge } from './parts';

/**
 * Boxes with lid, flower types (Pacdora 163020, observed 2026-12-23 on the public page and from the
 * free DXF download at defaults, fixture flower-lid-163020-100.6x100.6x100.6-white-350g-0.5mm).
 *
 * Two pieces on one sheet, lid left, base right, 20 mm apart at defaults:
 * - Lid: a central L x W top with a scalloped petal skirt on every side. Each petal reaches the box
 *   depth D from the top's edge; its outer edge is two semicircular lobes (radius L/4 on the long
 *   sides) whose centres sit 3/4 of the petal depth out, and the corner petals carry radial pleat
 *   creases fanning from the top's corners. No slots, holes or glue on the lid.
 * - Base: a double-wall tray. Floor (L+5) x (W+5), walls D-10 deep, outer flaps D-10.5 deep folding
 *   back down outside, chamfered side tips and trapezoidal end tips 15 mm long, corner flaps between
 *   the walls.
 *
 * Thickness (per-template, measured): at the 100.6 mm cube factory size in Manufacture mode the
 * design area shrinks 2 mm per mm of board on both axes (818.8 x 497.0 at t=0.5, 819.52 x 497.72
 * at t=0.14, 818.96 x 497.16 at t=0.42). That shrink is taken on the base outer flaps, (t-0.5) a
 * side, so every grade changes the cut geometry. Corrugated board is disabled for this template on
 * Pacdora (max board 0.5 mm) and white paperboard stops at 350g; the picker mirrors that.
 */
export const FLOWER_LID_CALIBRATION = {
    /** Exact design areas (mm) at 100.6^3 Manufacture, browser-observed 2026-12-23. */
    designArea: [
        { stock: 'kraft-120g', t: 0.14, width: 819.52, height: 497.72 },
        { stock: 'kraft-190g', t: 0.26, width: 819.28, height: 497.48 },
        { stock: 'kraft-250g', t: 0.33, width: 819.14, height: 497.34 },
        { stock: 'white-300g', t: 0.42, width: 818.96, height: 497.16 },
        { stock: 'white-350g', t: 0.5, width: 818.8, height: 497.0 },
    ],
    /** Design area = base - 2t on both axes at factory size. */
    shrinkPerMm: 2,
};

const STAGES = {
    wall: [0, 0.35] as [number, number],
    corner: [0.1, 0.45] as [number, number],
    outer: [0.4, 0.75] as [number, number],
    tip: [0.7, 0.9] as [number, number],
    petal: [0.55, 1] as [number, number],
};

type Side = 'back' | 'right' | 'front' | 'left';

/** One scalloped petal side of the lid, hinged on the central top edge a->b, growing along `out`. */
function petalPolygon(a: Pt, b: Pt, out: Pt, depth: number, radius: number): Pt[] {
    const span = Math.hypot(b.x - a.x, b.y - a.y);
    const u = { x: (b.x - a.x) / span, y: (b.y - a.y) / span };
    const r = Math.max(1, Math.min(radius, span / 4, depth * 0.6));
    // Lobe centres sit where the straight petal sides end; the lobes reach the full petal depth.
    const straight = Math.max(1, depth - r);
    const at = (along: number, outBy: number) => pt(a.x + u.x * along + out.x * outBy, a.y + u.y * along + out.y * outBy);
    // Semicircular lobe from the -u side of its centre, over the top (+out), to the +u side.
    const lobePts = (centreAlong: number) => {
        const c = at(centreAlong, straight);
        const start = Math.atan2(-u.y, -u.x);
        const mid = start + Math.PI / 2;
        const sweep = Math.cos(mid) * out.x + Math.sin(mid) * out.y >= 0 ? Math.PI : -Math.PI;
        return arcPoints(c, r, start, start + sweep, 16);
    };
    return [a, at(0, straight), ...lobePts(span / 4), ...lobePts((3 * span) / 4), at(span, straight), b];
}

/** Corner petal between two neighbouring sides, with radial pleat creases from the top's corner. */
function cornerPetal(corner: Pt, sx: 1 | -1, sy: 1 | -1, depth: number, radius: number): { polygon: Pt[]; creases: { a: Pt; b: Pt }[] } {
    const straight = Math.max(1, depth - radius);
    // Outline: from the end of one side's straight edge, scalloped arcs round the corner to the
    // other side. Four small lobes (DXF: r=14.72 at factory size) centred on a quarter arc.
    const lobeR = Math.max(1, radius * 0.586);
    const pts: Pt[] = [pt(corner.x, corner.y + sy * straight)];
    const creases: { a: Pt; b: Pt }[] = [];
    for (let i = 0; i < 4; i++) {
        const a0 = (i / 4) * (Math.PI / 2);
        const a1 = ((i + 1) / 4) * (Math.PI / 2);
        const mid = (a0 + a1) / 2;
        // Centre of this lobe, on the quarter arc of radius `straight` around the corner.
        const c = pt(corner.x + sx * straight * Math.sin(mid), corner.y + sy * straight * Math.cos(mid));
        const start = Math.atan2(sy * Math.cos(a0) - sy * Math.cos(mid), sx * Math.sin(a0) - sx * Math.sin(mid));
        const ptsArc = arcPoints(c, lobeR, start, start + (sx * sy > 0 ? -1 : 1) * (Math.PI / 2), 8);
        // Keep only the outward-bulging sweep: if it dips inside, reverse direction.
        const outward = ptsArc.some((q) => Math.hypot(q.x - corner.x, q.y - corner.y) > straight + lobeR * 0.5);
        pts.push(...(outward ? ptsArc : arcPoints(c, lobeR, start, start - (sx * sy > 0 ? -1 : 1) * (Math.PI / 2), 8)));
    }
    pts.push(pt(corner.x + sx * straight, corner.y), corner);
    for (const deg of [22.5, 45, 67.5]) {
        const rad = (deg * Math.PI) / 180;
        creases.push({ a: corner, b: pt(corner.x + sx * straight * Math.sin(rad), corner.y + sy * straight * Math.cos(rad)) });
    }
    return { polygon: pts, creases };
}

function lidPanels(L: number, W: number, depth: number, radius: number): Panel[] {
    const [hx, hy] = [L / 2, W / 2];
    const panels: Panel[] = [{
        id: 'lid-top', name: 'Lid Top', polygon: rect(-hx, -hy, L, W), foldAngle: 0, side: 'outside', part: 'lid',
    }];
    const sides: { name: Side; a: Pt; b: Pt; out: Pt; span: number }[] = [
        { name: 'back', a: pt(-hx, -hy), b: pt(hx, -hy), out: pt(0, -1), span: L },
        { name: 'right', a: pt(hx, -hy), b: pt(hx, hy), out: pt(1, 0), span: W },
        { name: 'front', a: pt(hx, hy), b: pt(-hx, hy), out: pt(0, 1), span: L },
        { name: 'left', a: pt(-hx, hy), b: pt(-hx, -hy), out: pt(-1, 0), span: W },
    ];
    sides.forEach((s, i) => {
        panels.push({
            id: `lid-petal-${s.name}`,
            name: `Lid ${s.name[0].toUpperCase() + s.name.slice(1)} Petal`,
            polygon: petalPolygon(s.a, s.b, s.out, depth, Math.min(radius, s.span / 4)),
            hinge: hinge(s.a, s.b),
            parentId: 'lid-top',
            foldAngle: 90,
            // Petals close in sequence so neighbours overlap instead of colliding.
            foldStage: [STAGES.petal[0] + i * 0.08, Math.min(1, STAGES.petal[1] - (3 - i) * 0.02)],
            stackLayer: i,
            side: 'outside',
            part: 'lid',
        });
    });
    const corners: { name: string; c: Pt; sx: 1 | -1; sy: 1 | -1; parent: Side }[] = [
        { name: 'back-right', c: pt(hx, -hy), sx: 1, sy: -1, parent: 'back' },
        { name: 'front-right', c: pt(hx, hy), sx: 1, sy: 1, parent: 'right' },
        { name: 'front-left', c: pt(-hx, hy), sx: -1, sy: 1, parent: 'front' },
        { name: 'back-left', c: pt(-hx, -hy), sx: -1, sy: -1, parent: 'left' },
    ];
    corners.forEach((k, i) => {
        const { polygon, creases } = cornerPetal(k.c, k.sx, k.sy, depth, radius);
        panels.push({
            id: `lid-corner-${k.name}`,
            name: `Lid ${k.name} Corner Petal`,
            polygon,
            creases,
            hinge: hinge(k.c, pt(k.c.x, k.c.y + k.sy * Math.max(1, depth - radius))),
            parentId: `lid-petal-${k.parent}`,
            foldAngle: 90,
            foldStage: [STAGES.petal[0] + i * 0.08, 1],
            stackLayer: i,
            side: 'outside',
            part: 'lid',
        });
    });
    return panels;
}

function basePanels(L: number, W: number, D: number, t: number, cornerDepth: number): Panel[] {
    // Floor is 5 mm over the manufacture size at defaults (DXF: 105.6 for 100.6).
    const [fl, fw] = [L + 5, W + 5];
    const [hx, hy] = [fl / 2, fw / 2];
    const wall = Math.max(5, D - 10);
    // Outer flap carries the measured thickness shrink: (t - 0.5) a side.
    const outer = Math.max(5, D - 10.5 - (t - 0.5));
    const tip = 15;
    const panels: Panel[] = [{
        id: 'base', name: 'Base Bottom', polygon: rect(-hx, -hy, fl, fw), foldAngle: 0, side: 'outside', part: 'base',
    }];
    const sides: { name: Side; sx: number; sy: number }[] = [
        { name: 'back', sx: 0, sy: -1 },
        { name: 'right', sx: 1, sy: 0 },
        { name: 'front', sx: 0, sy: 1 },
        { name: 'left', sx: -1, sy: 0 },
    ];
    for (const s of sides) {
        const horiz = s.sy !== 0;
        const span = horiz ? fl : fw;
        const edge = horiz ? hy : hx;
        const at = (along: number, outBy: number) => horiz
            ? pt(along, s.sy * (edge + outBy))
            : pt(s.sx * (edge + outBy), along);
        const wallId = `base-wall-${s.name}`;
        panels.push({
            id: wallId,
            name: `Base ${s.name[0].toUpperCase() + s.name.slice(1)} Wall`,
            polygon: [at(-span / 2, 0), at(-span / 2, wall), at(span / 2, wall), at(span / 2, 0)],
            hinge: hinge(at(-span / 2, 0), at(span / 2, 0)),
            parentId: 'base',
            foldAngle: 90,
            foldStage: STAGES.wall,
            side: 'outside',
            part: 'base',
        });
        // Outer flap folds back down outside the wall; end (back/front) flaps are wider and carry a
        // trapezoidal tuck tip, side flaps are chamfered (DXF proportions at factory size).
        const flapSpan = horiz ? span + 83 : span - 2;
        const outerId = `base-outer-${s.name}`;
        panels.push({
            id: outerId,
            name: `Base ${s.name[0].toUpperCase() + s.name.slice(1)} Outer Flap`,
            // Side outer flaps carry their chamfered tip in the same panel (DXF: 15 mm past the flap).
            polygon: horiz ? [
                at(-flapSpan / 2, wall), at(-flapSpan / 2, wall + outer),
                at(flapSpan / 2, wall + outer), at(flapSpan / 2, wall),
            ] : [
                at(-flapSpan / 2, wall), at(-flapSpan / 2, wall + outer),
                at(-flapSpan / 2 + tip, wall + outer + tip), at(flapSpan / 2 - tip, wall + outer + tip),
                at(flapSpan / 2, wall + outer), at(flapSpan / 2, wall),
            ],
            hinge: hinge(at(-flapSpan / 2, wall), at(flapSpan / 2, wall)),
            parentId: wallId,
            foldAngle: -90,
            foldStage: STAGES.outer,
            stackLayer: 1,
            side: 'outside',
            part: 'base',
        });
        if (horiz) {
            const tipSpan = span - 3;
            panels.push({
                id: `base-tip-${s.name}`,
                name: `Base ${s.name[0].toUpperCase() + s.name.slice(1)} Tuck Tip`,
                polygon: [
                    at(-tipSpan / 2, wall + outer), at(-tipSpan / 2 + 4, wall + outer + tip),
                    at(tipSpan / 2 - 4, wall + outer + tip), at(tipSpan / 2, wall + outer),
                ],
                hinge: hinge(at(-tipSpan / 2, wall + outer), at(tipSpan / 2, wall + outer)),
                parentId: outerId,
                foldAngle: -45,
                foldStage: STAGES.tip,
                stackLayer: 2,
                side: 'outside',
                part: 'base',
            });
        }
    }
    // Corner flaps between the walls (DXF: ~87 x 42 at factory size), hinged on the end walls.
    for (const sy of [-1, 1] as const) {
        for (const sx of [-1, 1] as const) {
            const name = `${sy < 0 ? 'back' : 'front'}-${sx < 0 ? 'left' : 'right'}`;
            const width = Math.max(10, L - 13.5);
            const x0 = sx < 0 ? -hx - width : hx;
            panels.push({
                id: `base-corner-${name}`,
                name: `Base ${name} Corner Flap`,
                polygon: rect(x0, sy < 0 ? -hy - cornerDepth : hy, width, cornerDepth),
                hinge: hinge(pt(x0, sy * hy), pt(x0 + width, sy * hy)),
                parentId: `base-wall-${sy < 0 ? 'back' : 'front'}`,
                foldAngle: 90,
                foldStage: STAGES.corner,
                side: 'outside',
                part: 'base',
            });
        }
    }
    return panels;
}

export function flowerLidBasePanels(params: BoxParams): Panel[] {
    const { L, W, D, t } = dims(params);
    const f = resolveFlaps(params);
    const lid = lidPanels(L, W, f.petalDepth, f.petalRadius);
    const base = basePanels(L, W, D, t, f.cornerFlap);
    const [a, b] = [lid, base].map((g) => bounds(g.map((p) => p.polygon)));
    const dx = a.maxX + f.partGap - b.minX;
    const dy = (a.minY + a.maxY) / 2 - (b.minY + b.maxY) / 2;
    const moved = base.map((p) => ({
        ...p,
        polygon: translate(p.polygon, dx, dy),
        ...(p.hinge ? { hinge: { a: pt(p.hinge.a.x + dx, p.hinge.a.y + dy), b: pt(p.hinge.b.x + dx, p.hinge.b.y + dy) } } : {}),
        ...(p.creases ? { creases: p.creases.map((c) => ({ a: pt(c.a.x + dx, c.a.y + dy), b: pt(c.b.x + dx, c.b.y + dy) })) } : {}),
    }));
    return [...lid, ...moved];
}

export function generateFlowerLidBase(params: BoxParams): DielineResult {
    const { L, W, D, t } = dims(params);
    const f = resolveFlaps(params);
    const size = (length: number, width: number, depth: number) => ({ length: round(length), width: round(width), depth: round(depth) });
    const result = buildDielineResult(flowerLidBasePanels(params), {
        parts: ['lid', 'base'],
        combinedSheet: true,
        sheetLabels: [
            { text: 'Lid', x: 0, y: -8, width: L + 2 * f.petalDepth },
            { text: 'Base', x: L + 2 * f.petalDepth + f.partGap, y: -8, width: 497 },
        ],
        bleed: f.bleed,
        sizes: {
            // Browser-observed at factory size: inner shrinks, outer grows with board thickness.
            inner: size(L + 0.1 - 1.4 * t, W + 0.1 - 1.4 * t, D + 0.1 - 1.4 * t),
            knife: size(L, W, D),
            outer: size(L + 5.1 + 0.6 * t, W + 5.1 + 0.6 * t, D + 0.1 + 1.6 * t),
            foldOffset: round(t),
        },
    });
    result.dxfBleed = f.bleed > 0;
    return result;
}
