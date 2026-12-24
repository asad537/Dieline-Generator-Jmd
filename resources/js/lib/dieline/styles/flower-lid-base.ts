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
 * at t=0.14 kraft-120g; full per-grade sweep 2026-12-23 in FLOWER_LID_CALIBRATION below, kraft
 * calipers are the generic .14/.26/.33/.46). Edge-to-edge DXFs at kraft-350g t=0.46, white-210g
 * t=0.27 and art-200g t=0.2 (2026-12-24) show where that shrink sits: the lid is unchanged and
 * only shifts with the sheet, the base floor/walls/tips keep their size, the outer flaps take
 * (0.5-t) a side, and the small clearances that read 0.5/1/2 mm at t=0.5 are really t/2t/4t
 * (centre span-2t, side span-4t, tip span-6t, corner depth 42-t, notch arc radius t), so every
 * grade changes the cut, crease and bleed geometry, not just the overall size. Corrugated board
 * is greyed out for this template on Pacdora (max board 0.5 mm) and white-400g is greyed; the
 * picker mirrors that.
 */
export const FLOWER_LID_CALIBRATION = {
    /** Exact design areas (mm) at 100.6^3 Manufacture, browser-observed 2026-12-23. */
    designArea: [
        { stock: 'white-210g', t: 0.27, width: 819.26, height: 497.46 },
        { stock: 'white-250g', t: 0.35, width: 819.1, height: 497.3 },
        { stock: 'white-300g', t: 0.42, width: 818.96, height: 497.16 },
        { stock: 'white-350g', t: 0.5, width: 818.8, height: 497.0 },
        { stock: 'white-custom', t: 0.5, width: 818.8, height: 497.0 },
        { stock: 'kraft-120g', t: 0.14, width: 819.52, height: 497.72 },
        { stock: 'kraft-190g', t: 0.26, width: 819.28, height: 497.48 },
        { stock: 'kraft-250g', t: 0.33, width: 819.14, height: 497.34 },
        { stock: 'kraft-350g', t: 0.46, width: 818.88, height: 497.08 },
        { stock: 'kraft-custom', t: 0.5, width: 818.8, height: 497.0 },
        { stock: 'art-200g', t: 0.2, width: 819.4, height: 497.6 },
        { stock: 'art-350g', t: 0.32, width: 819.16, height: 497.36 },
        { stock: 'art-custom', t: 0.2, width: 819.4, height: 497.6 },
    ],
    /** Design area = base - 2t on both axes at factory size. */
    shrinkPerMm: 2,
};

const STAGES = {
    wall: [0, 0.35] as [number, number],
    corner: [0.1, 0.45] as [number, number],
    outer: [0.4, 0.75] as [number, number],
    tip: [0.8, 0.95] as [number, number],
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
        return arcPoints(c, r, start, start + sweep, 48);
    };
    return [a, at(0, straight), ...lobePts(span / 4), ...lobePts((3 * span) / 4), at(span, straight), b];
}

/**
 * Corner fan between two neighbouring sides: four wedge panels (DXF: 16 wedges in all) divided by
 * radial pleat creases at 22.5 degree steps from the top's corner. Each wedge's outer edge is an
 * arc (DXF at defaults: lobe radius 14.72, arc centre 74 from the corner at the wedge's mid angle,
 * radial junctions 75.45 from the corner) so neighbouring arcs meet exactly on the radial creases.
 */
function cornerWedges(corner: Pt, sx: 1 | -1, sy: 1 | -1, depth: number, radius: number): { polygon: Pt[]; crease: { a: Pt; b: Pt }; hinge: { a: Pt; b: Pt } }[] {
    const straight = Math.max(1, depth - radius);
    const centreDist = straight * (74 / 75.45);
    const lobeR = radius * (14.72 / 25.15);
    const dir = (deg: number) => {
        const rad = (deg * Math.PI) / 180;
        return pt(sx * Math.sin(rad), sy * Math.cos(rad));
    };
    const junction = (deg: number) => {
        const d = dir(deg);
        return pt(corner.x + d.x * straight, corner.y + d.y * straight);
    };
    const wedges: { polygon: Pt[]; crease: { a: Pt; b: Pt }; hinge: { a: Pt; b: Pt } }[] = [];
    for (let i = 0; i < 4; i++) {
        const a0 = i * 22.5;
        const a1 = (i + 1) * 22.5;
        const mid = dir((a0 + a1) / 2);
        const c = pt(corner.x + mid.x * centreDist, corner.y + mid.y * centreDist);
        const j0 = junction(a0);
        const j1 = junction(a1);
        const start = Math.atan2(j0.y - c.y, j0.x - c.x);
        const end = Math.atan2(j1.y - c.y, j1.x - c.x);
        // Sweep the short way that bulges away from the corner.
        let sweep = end - start;
        while (sweep > Math.PI) sweep -= 2 * Math.PI;
        while (sweep < -Math.PI) sweep += 2 * Math.PI;
        const arc = arcPoints(c, lobeR, start, start + sweep, 24);
        wedges.push({
            polygon: [corner, j0, ...arc.slice(1, -1), j1],
            crease: { a: corner, b: j1 },
            hinge: { a: corner, b: j0 },
        });
    }
    return wedges;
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
            // Petals fold down the four sides in sequence (Pacdora closed 3D: plain top, no
            // interlock on top), so neighbours overlap at the corners instead of colliding.
            foldStage: [STAGES.petal[0] + i * 0.08, Math.min(1, STAGES.petal[1] - (3 - i) * 0.02)],
            stackLayer: i,
            side: 'outside',
            part: 'lid',
        });
    });
    const corners: { name: string; c: Pt; sx: 1 | -1; sy: 1 | -1; parent: Side }[] = [
        { name: 'back-right', c: pt(hx, -hy), sx: 1, sy: -1, parent: 'back' },
        { name: 'front-right', c: pt(hx, hy), sx: 1, sy: 1, parent: 'front' },
        { name: 'front-left', c: pt(-hx, hy), sx: -1, sy: 1, parent: 'front' },
        { name: 'back-left', c: pt(-hx, -hy), sx: -1, sy: -1, parent: 'back' },
    ];
    corners.forEach((k, i) => {
        // Wedges pleat in sequence around the corner, each hinged on its radial crease to the last.
        cornerWedges(k.c, k.sx, k.sy, depth, radius).forEach((wedge, w) => {
            panels.push({
                id: `lid-corner-${k.name}-${w}`,
                name: `Lid ${k.name} Corner Wedge ${w + 1}`,
                polygon: wedge.polygon,
                creases: [wedge.crease],
                hinge: hinge(wedge.hinge.a, wedge.hinge.b),
                parentId: w === 0 ? `lid-petal-${k.parent}` : `lid-corner-${k.name}-${w - 1}`,
                foldAngle: 90,
                foldStage: [STAGES.petal[0] + i * 0.08 + w * 0.03, 1],
                stackLayer: i,
                side: 'outside',
                part: 'lid',
            });
        });
    });
    return panels;
}

function basePanels(L: number, W: number, D: number, t: number, cornerDepth: number): Panel[] {
    // DXF partition at defaults (100.6 cube, t=0.5): floor 105.6, walls 90.6, outer flaps 90.1,
    // tips 15, end outer wings 42 wide, corner flaps 87.1 x 41.5 with a notched inner corner,
    // side tips chamfered to a 71.6 edge. The 0.5/1/2 mm insets below are t/2t/4t clearances
    // (verified at t=0.46/0.27/0.2); the 3 mm insets stay 3 mm at every thickness.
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
        // Side walls stop 0.5 short of the end walls at each end (DXF span 104.6 on a 105.6 floor).
        const wallSpan = horiz ? span : span - 2 * t;
        panels.push({
            id: wallId,
            name: `Base ${s.name[0].toUpperCase() + s.name.slice(1)} Wall`,
            polygon: [at(-wallSpan / 2, 0), at(-wallSpan / 2, wall), at(wallSpan / 2, wall), at(wallSpan / 2, 0)],
            hinge: hinge(at(-wallSpan / 2, 0), at(wallSpan / 2, 0)),
            // Side walls: the t of top/bottom edge past the corner-flap hinge is inside the
            // board (Pacdora draws nothing there), so those stubs are joined edges, not cuts.
            ...(horiz ? {} : { bends: [
                { a: at(-wallSpan / 2, 0), b: at(-wallSpan / 2, t) },
                { a: at(wallSpan / 2, 0), b: at(wallSpan / 2, t) },
            ] }),
            parentId: 'base',
            foldAngle: 90,
            foldStage: STAGES.wall,
            side: 'outside',
            part: 'base',
        });
        const outerId = `base-outer-${s.name}`;
        if (horiz) {
            // End outer flap: centre span-2t wide with a 42 wing each side folding round the corners.
            const centre = span - 2 * t;
            const wing = 42;
            panels.push({
                id: outerId,
                name: `Base ${s.name[0].toUpperCase() + s.name.slice(1)} Outer Flap`,
                // Hexagon: the bottom corners step out t to the hinge ends (DXF diagonal cuts),
                // so no stub of the wing hinge line is left drawn as a cut.
                polygon: [
                    at(-centre / 2, wall + t), at(-centre / 2, wall + outer), at(centre / 2, wall + outer),
                    at(centre / 2, wall + t), at(centre / 2 + t, wall), at(-centre / 2 - t, wall),
                ],
                hinge: hinge(at(-centre / 2 - t, wall), at(centre / 2 + t, wall)),
                parentId: wallId,
                foldAngle: 180,
                foldStage: STAGES.outer,
                stackLayer: 1,
                side: 'outside',
                part: 'base',
            });
            for (const side of [-1, 1] as const) {
                const x0 = side * centre / 2;
                const x1 = side * (centre / 2 + wing);
                panels.push({
                    id: `${outerId}-${side < 0 ? 'left' : 'right'}`,
                    name: `Base ${s.name[0].toUpperCase() + s.name.slice(1)} Outer Wing ${side < 0 ? 'Left' : 'Right'}`,
                    // Wing stops t short of the outer hinge line (DXF clearance).
                    polygon: [at(x0, wall + t), at(x0, wall + outer), at(x1, wall + outer), at(x1, wall + t), at(x0, wall + t), pt(side * (centre / 2 + t), s.sy * (hy + wall))],
                    hinge: hinge(at(x0, wall + t), at(x0, wall + outer)),
                    parentId: outerId,
                    foldAngle: -90,
                    foldStage: [0.75, 0.95],
                    stackLayer: 1,
                    side: 'outside',
                    part: 'base',
                });
            }
            // Trapezoidal tuck tip, 4.02 inset at the free edge (DXF); fold span is span-6t.
            const tipSpan = span - 6 * t;
            const inset = tip * (4.02 / 15);
            panels.push({
                id: `base-tip-${s.name}`,
                name: `Base ${s.name[0].toUpperCase() + s.name.slice(1)} Tuck Tip`,
                polygon: [
                    at(-tipSpan / 2, wall + outer), at(-tipSpan / 2 + inset, wall + outer + tip),
                    at(tipSpan / 2 - inset, wall + outer + tip), at(tipSpan / 2, wall + outer),
                ],
                hinge: hinge(at(-tipSpan / 2, wall + outer), at(tipSpan / 2, wall + outer)),
                parentId: outerId,
                foldAngle: 180,
                foldStage: STAGES.tip,
                stackLayer: 2,
                side: 'outside',
                part: 'base',
            });
        } else {
            // Side outer flap span-4t with a separate chamfered tip panel (DXF fold line between).
            const mainSpan = span - 4 * t;
            panels.push({
                id: outerId,
                name: `Base ${s.name[0].toUpperCase() + s.name.slice(1)} Outer Flap`,
                polygon: [
                    at(-mainSpan / 2, wall + 3), at(-mainSpan / 2, wall + outer),
                    at(mainSpan / 2, wall + outer), at(mainSpan / 2, wall + 3),
                    at(mainSpan / 2 + t, wall), at(-mainSpan / 2 - t, wall),
                ],
                hinge: hinge(at(-mainSpan / 2 - t, wall), at(mainSpan / 2 + t, wall)),
                parentId: wallId,
                foldAngle: 180,
                foldStage: STAGES.outer,
                stackLayer: 1,
                side: 'outside',
                part: 'base',
            });
            const tipEdge = mainSpan - 2 * (15 + 2 * t);
            panels.push({
                id: `base-tip-${s.name}`,
                name: `Base ${s.name[0].toUpperCase() + s.name.slice(1)} Chamfer Tip`,
                polygon: [
                    at(-mainSpan / 2, wall + outer), at(-mainSpan / 2 + 2 * t, wall + outer),
                    at(-tipEdge / 2, wall + outer + tip), at(tipEdge / 2, wall + outer + tip),
                    at(mainSpan / 2 - 2 * t, wall + outer), at(mainSpan / 2, wall + outer),
                ],
                hinge: hinge(at(-mainSpan / 2 + 2 * t, wall + outer), at(mainSpan / 2 - 2 * t, wall + outer)),
                slits: [
                    { a: at(-mainSpan / 2 + 2 * t, wall + outer), b: at(-tipEdge / 2, wall + outer + tip) },
                    { a: at(tipEdge / 2, wall + outer + tip), b: at(mainSpan / 2 - 2 * t, wall + outer) },
                ],
                parentId: outerId,
                foldAngle: 180,
                foldStage: STAGES.tip,
                stackLayer: 2,
                side: 'outside',
                part: 'base',
            });
        }
    }
    // Corner flaps hinged on the side walls' ends (DXF at t=0.5: 87.1 x 41.5, notched inner
    // corner; depth grows (0.5-t) and the notch arc radius is t at other thicknesses).
    for (const sx of [-1, 1] as const) {
        for (const sy of [-1, 1] as const) {
            const name = `${sy < 0 ? 'back' : 'front'}-${sx < 0 ? 'left' : 'right'}`;
            const xOuter = sx * (hx + outer);
            const xInner = sx * (hx + 3);
            const yHinge = sy * hy;
            const yFree = sy * (hy + cornerDepth + (0.5 - t));
            panels.push({
                id: `base-corner-${name}`,
                name: `Base ${name} Corner Flap`,
                polygon: [
                    pt(xOuter, yHinge), pt(xOuter, yFree), pt(xInner, yFree), pt(xInner, sy * (hy + 3 - t)),
                    // Notch: diagonal in to the flap body, radius-t arc round the floor corner.
                    pt(sx * (hx + 1.8 * t), sy * (hy - 0.6 * t)),
                    ...arcPoints(pt(sx * (hx + t), sy * hy), t,
                        Math.atan2(-sy * 0.6, sx * 0.8), Math.atan2(-sy * 0.6, sx * 0.8) - sx * sy * 2.49809154, 8).slice(1),
                    pt(sx * (hx + t), sy * (hy - t)),
                    pt(sx * (hx + wall), sy * (hy - t)),
                ],
                // The arc ends on the floor corner; the short edge back to the hinge line is
                // inside the board (Pacdora draws no cut or crease there), so it is a joined edge.
                bends: [{ a: pt(sx * hx, sy * hy), b: pt(sx * (hx + t), sy * (hy - t)) }],
                hinge: hinge(pt(sx * (hx + wall), sy * (hy - t)), pt(sx * (hx + t), sy * (hy - t))),
                parentId: `base-wall-${sx < 0 ? 'left' : 'right'}`,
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
    // DXF: the lid sits 2.5 toward the front of the base centre (its top edge aligns the floor edge).
    const dy = (a.minY + a.maxY) / 2 - (b.minY + b.maxY) / 2 - Math.max(0, (W + 5 - W) / 2);
    const moved = base.map((p) => ({
        ...p,
        polygon: translate(p.polygon, dx, dy),
        ...(p.hinge ? { hinge: { a: pt(p.hinge.a.x + dx, p.hinge.a.y + dy), b: pt(p.hinge.b.x + dx, p.hinge.b.y + dy) } } : {}),
        ...(p.creases ? { creases: p.creases.map((c) => ({ a: pt(c.a.x + dx, c.a.y + dy), b: pt(c.b.x + dx, c.b.y + dy) })) } : {}),
        ...(p.slits ? { slits: p.slits.map((c) => ({ a: pt(c.a.x + dx, c.a.y + dy), b: pt(c.b.x + dx, c.b.y + dy) })) } : {}),
        ...(p.bends ? { bends: p.bends.map((c) => ({ a: pt(c.a.x + dx, c.a.y + dy), b: pt(c.b.x + dx, c.b.y + dy) })) } : {}),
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
