import type { BoxParams, DielineResult, Panel, Pt } from '../../../types/design';
import { resolveFlaps } from '../flaps';
import { bounds, pt } from '../geometry';
import { buildDielineResult } from '../result';
import { dims, hinge } from './parts';

/**
 * Four-sided corner flip-top box (Pacdora 151240), built edge-for-edge from the
 * signed-in Pacdora DXFs at the factory size (fixtures
 * tests/fixtures/pacdora-151240-120x120x120-white-0.5mm.dxf: 120 x 120 x 120 mm,
 * white board, t = 0.5 mm, bleed 3 mm; and ...-n-0.8mm.dxf: N-flute,
 * t = 0.8 mm, bleed 5 mm, one half 358.4 x 543.9 mm, sheet 388.4 x 603.9 mm).
 *
 * The DXF holds TWO identical halves, the second offset (+30, -60) mm from the
 * first in sheet coordinates (they overlap in Pacdora's own layout; overall cut
 * 389 x 603 mm, bleed 395 x 609 mm). Each half is a flip-top tray:
 * - Centre L x W floor, a wall D - t deep on all four sides.
 * - At every corner two flaps wrap the vertical corner: a gusset hinged on the
 *   side wall's end edge (17.5 mm reach at defaults, the editable
 *   `cornerFlap`) and a long tapered flap hinged on the front/back wall's side
 *   edge, the two joined by the diagonal crease from the floor corner.
 * - The lid is hinged on the back wall's top edge: lid panel L + 2t wide,
 *   W + 1.6t deep, side wings `tuck - t` wide (30 mm at defaults) that fold
 *   down the side walls, then the front tuck flap (`tuck`, D/4 + t mm from
 *   the 72/120/180 cube DXFs: 18.5/30.5/45.5 at t = 0.5, 30.8 at
 *   t = 0.8) down the front wall and an end strip that folds back up so its
 *   two tabs lock through the gaps in the lid/tuck crease. The tuck/strip
 *   overhang past the lid is 0.4t a side, the locking tab is 1 + 2.5t deep
 *   (2.25 at t = 0.5, 3 at t = 0.8) and the strip is tuck + 1.5 - tab deep,
 *   so strip + tab always reaches 1.5 mm past the tuck crease.
 * - 1 mm diagonal relief nicks at the four floor corners; bleed 3 mm on
 *   paperboard, 5 mm on corrugated (t >= 0.8, the N-flute DXF), editable.
 *
 * Measured at t = 0.5 (white) and t = 0.8 (N-flute, the only enabled
 * corrugated grade; F and thicker are greyed), plus cube DXFs at 72 and
 * 180 mm (one half 215 x 327 / 539 x 813, locking strip + tabs 20 / 47)
 * fixing the tuck at D/4 + t. Thickness between/above those points,
 * non-cube sizes, corner-gusset/tab scaling and the paper grade list
 * remain unverified in docs/pacdora-151240.md.
 */
export const FOUR_SIDED_CORNER_151240_REFERENCE = {
    size: [120, 120, 120] as const,
    thickness: 0.5,
    overall: { width: 389, height: 603 },
    bleedOverall: { width: 395, height: 609 },
    bleed: 3,
    cornerFlap: 17.5,
    tuck: 30.5,
    nFlute: { thickness: 0.8, overall: { width: 388.4, height: 603.9 }, half: { width: 358.4, height: 543.9 }, bleedOverall: { width: 398.4, height: 613.9 }, bleed: 5, tuck: 30.8 },
    // Cube DXFs at t = 0.5: one half and locking strip + tabs per size.
    cubes: [
        { size: 72, half: { width: 215, height: 327 }, tuck: 18.5, lockStrip: 20 },
        { size: 120, half: { width: 359, height: 543 }, tuck: 30.5, lockStrip: 32 },
        { size: 180, half: { width: 539, height: 813 }, tuck: 45.5, lockStrip: 47 },
    ],
    partOffset: { x: 30, y: -60 },
};

type Half = 'base' | 'lid';

/** One half in DXF-local coordinates (x right, y up, origin at the floor's back-left corner). */
function halfPanels(params: BoxParams, half: Half, ox: number, oy: number): Panel[] {
    const { L, W, D, t } = dims(params);
    const f = resolveFlaps(params);
    const wall = Math.max(1, D - t);
    const c = Math.min(f.cornerFlap, wall, L / 2, W / 2); // corner gusset reach
    const tip = Math.max(1, c - 6); // tapered corner flap width near its tip
    const tuck = f.tuck;
    const wing = Math.max(1, tuck - t); // lid side wing width: 30 at defaults on both DXFs (tuck - t)
    const gap = 0.4 * t; // tuck/strip/wing-notch overhang past the lid, a side
    const lidDepth = W + 1.6 * t;
    const lidTop = -D; // lid hinge line, one board past the back wall's top edge
    const lidBottom = lidTop - lidDepth;
    const tuckTop = lidBottom - gap;
    const tuckBottom = tuckTop - tuck;
    const tabDepth = 1 + 2.5 * t; // locking tab / slot depth: 2.25 at t = 0.5, 3 at t = 0.8
    const tabInset = 0.5 + (t - 0.5) * (0.25 / 0.3); // tab side taper: 0.5 at t = 0.5, 0.75 at t = 0.8
    const stripDepth = Math.max(1, tuck + 1.5 - tabDepth);
    const stripBottom = tuckBottom - stripDepth;
    const tabW = Math.min(22, L / 4);
    const tabCentres = [L * 0.3, L * 0.7];
    const panels: Panel[] = [];
    // Local (x, y-up) -> sheet (x right, y down), half placed at (ox, oy).
    const P = (x: number, y: number): Pt => pt(ox + x, oy - y);
    const poly = (pts: [number, number][]) => pts.map(([x, y]) => P(x, y));
    const seg = (a: [number, number], b: [number, number]) => hinge(P(...a), P(...b));
    const add = (panel: Omit<Panel, 'side' | 'part'>) => panels.push({ side: 'outside', part: half, ...panel });
    const id = (name: string) => `${half}-${name}`;

    add({
        id: id('center'), name: 'Base', polygon: poly([[0, 0], [L, 0], [L, W], [0, W]]), foldAngle: 0,
        // 1 mm diagonal relief nicks at the floor corners.
        slits: ([[0, 0], [L, 0], [L, W], [0, W]] as [number, number][]).map(([x, y]) => {
            const sx = x === 0 ? -1 : 1, sy = y === 0 ? -1 : 1;
            return seg([x, y], [x + sx * Math.SQRT1_2, y + sy * Math.SQRT1_2]);
        }),
    });
    add({
        id: id('left'), name: 'Left wall', polygon: poly([[-wall, 0], [0, 0], [0, W], [-wall, W]]),
        parentId: id('center'), hinge: seg([0, 0], [0, W]), foldAngle: 90, foldStage: [0, 0.3],
    });
    add({
        id: id('right'), name: 'Right wall', polygon: poly([[L, 0], [L + wall, 0], [L + wall, W], [L, W]]),
        parentId: id('center'), hinge: seg([L, 0], [L, W]), foldAngle: 90, foldStage: [0, 0.3],
    });
    add({
        id: id('front'), name: 'Front wall', polygon: poly([[0, W], [L, W], [L, W + wall], [0, W + wall]]),
        parentId: id('center'), hinge: seg([0, W], [L, W]), foldAngle: 90, foldStage: [0, 0.3],
    });
    add({
        id: id('back'), name: 'Back wall',
        polygon: poly([[0, 0], [L, 0], [L, -wall], [L + t, lidTop], [-t, lidTop], [0, -wall]]),
        parentId: id('center'), hinge: seg([0, 0], [L, 0]), foldAngle: 90, foldStage: [0, 0.3],
    });

    // Corner wraps: gusset on each side wall end + tapered flap on the
    // front/back wall side, joined by the diagonal crease at the floor corner.
    for (const end of ['back', 'front'] as const) {
        const ey = end === 'back' ? 0 : W; // floor edge the corner sits on
        const dir = end === 'back' ? -1 : 1; // out of the floor, along the front/back wall
        for (const side of ['left', 'right'] as const) {
            const cx = side === 'left' ? 0 : L; // floor corner x
            const out = side === 'left' ? -1 : 1;
            const diag: [number, number] = [cx + out * c, ey + dir * c];
            add({
                id: id(`corner-${end}-${side}`), name: `${end} ${side} corner gusset`,
                polygon: poly([
                    [cx + out * wall, ey], [cx + out * (wall - tip), ey + dir * tip], diag, [cx, ey],
                ]),
                parentId: id(side), hinge: seg([cx + out * wall, ey], [cx, ey]),
                creases: [seg([cx, ey], diag)], bends: [seg([cx, ey], diag)],
                foldAngle: 90, foldStage: [0.25, 0.45], stackLayer: 1,
            });
            const flapPoly: [number, number][] = end === 'front'
                ? [[cx, ey], diag, [cx + out * tip, ey + dir * (wall - tip)], [cx, ey + dir * wall]]
                : [[cx, ey], diag, [cx + out * tip, ey + dir * (wall - tip)],
                    // Spline fillet into the lid hinge, approximated by its
                    // measured midpoint (0.292t in from the hinge corner).
                    [cx + out * 0.3 * t, ey + dir * (wall - 0.714 * t)],
                    [cx + out * 0.292 * t, lidTop + 0.292 * t], [cx + out * t, lidTop], [cx, ey + dir * wall]];
            add({
                id: id(`corner-flap-${end}-${side}`), name: `${end} ${side} corner flap`,
                polygon: poly(flapPoly),
                parentId: id(end), hinge: seg([cx, ey], [cx, ey + dir * wall]),
                bends: [seg([cx, ey], diag)],
                foldAngle: 90, foldStage: [0.25, 0.45], stackLayer: 2,
            });
        }
    }

    // Flip-top lid on the back wall, side wings, front tuck and locking strip.
    add({
        id: id('lid'), name: 'Lid',
        polygon: poly([[-t, lidTop], [L + t, lidTop], [L + t, lidBottom], [-t, lidBottom]]),
        parentId: id('back'), hinge: seg([-t, lidTop], [L + t, lidTop]),
        // The lid's far edge sits 0.4t short of the tuck crease, uncut.
        bends: [seg([-t, lidBottom], [L + t, lidBottom])],
        foldAngle: 90, foldStage: [0.5, 0.8],
    });
    for (const side of ['left', 'right'] as const) {
        const x0 = side === 'left' ? -t : L + t;
        const out = side === 'left' ? -1 : 1;
        const wingBottom = lidBottom - Math.max(1, tuck - 6 - 1.6 * t); // tip depth 23.7 at t = 0.5, 23.52 at t = 0.8
        // The wing runs past the front wall and wraps its corner on the
        // crease the DXF draws across it at the lid's far edge.
        const bendY = lidBottom;
        add({
            id: id(`lid-wing-${side}`), name: `Lid ${side} wing`,
            polygon: poly([
                [x0, lidTop], [x0 + out * wing, lidTop], [x0 + out * wing, bendY],
                [x0 + out * gap, bendY], [x0 + out * gap, tuckTop], [x0, lidBottom],
            ]),
            parentId: id('lid'), hinge: seg([x0, lidTop], [x0, lidBottom]),
            foldAngle: 90, foldStage: [0.65, 0.9], stackLayer: 1,
        });
        add({
            id: id(`lid-wing-tip-${side}`), name: `Lid ${side} wing tip`,
            polygon: poly([
                [x0 + out * gap, bendY], [x0 + out * wing, bendY],
                [x0 + out * wing, wingBottom], [x0 + out * gap, wingBottom],
            ]),
            parentId: id(`lid-wing-${side}`), hinge: seg([x0, bendY], [x0 + out * wing, bendY]),
            foldAngle: 90, foldStage: [0.8, 0.95], stackLayer: 2,
        });
    }
    add({
        id: id('tuck'), name: 'Front tuck flap',
        polygon: poly([[-t - gap, tuckTop], [L + t + gap, tuckTop], [L + t + gap, tuckBottom], [-t - gap, tuckBottom]]),
        parentId: id('lid'), hinge: seg([-t - gap, tuckTop], [L + t + gap, tuckTop]),
        // The crease is gapped opposite the locking tabs, which pass through it.
        hingeGaps: tabCentres.map((cx) => seg([cx - tabW / 2 - 0.5, tuckTop], [cx + tabW / 2 + 0.5, tuckTop])),
        // Locking slots notched tabDepth into the lid from the crease gaps.
        slits: tabCentres.flatMap((cx) => [
            seg([cx - tabW / 2 - 0.5 + tabInset, tuckTop + tabDepth], [cx + tabW / 2 + 0.5 - tabInset, tuckTop + tabDepth]),
            seg([cx - tabW / 2 - 0.5 + tabInset, tuckTop + tabDepth], [cx - tabW / 2 - 0.5, tuckTop]),
            seg([cx + tabW / 2 + 0.5 - tabInset, tuckTop + tabDepth], [cx + tabW / 2 + 0.5, tuckTop]),
        ]),
        foldAngle: 90, foldStage: [0.7, 0.95], stackLayer: 1,
    });
    // Strip top corners chamfer out to the tuck corners: 0.5 x 1.5 mm at
    // t = 0.5, 0.8 x 3 mm at t = 0.8 in the DXFs.
    const chamfer = Math.min(stripDepth, Math.max(0, 5 * t - 1));
    const strip: [number, number][] = [
        [-t - gap, tuckBottom], [L + t + gap, tuckBottom],
        [L + gap, tuckBottom - chamfer], [L + gap, stripBottom],
    ];
    for (const cx of [...tabCentres].reverse()) {
        strip.push(
            [cx + tabW / 2 + 0.5, stripBottom], [cx + tabW / 2 + 0.5 - tabInset, stripBottom - tabDepth],
            [cx - tabW / 2 - 0.5 + tabInset, stripBottom - tabDepth], [cx - tabW / 2 - 0.5, stripBottom],
        );
    }
    strip.push([-gap, stripBottom], [-gap, tuckBottom - chamfer]);
    add({
        id: id('lock-strip'), name: 'Locking strip', polygon: poly(strip),
        parentId: id('tuck'), hinge: seg([-t - gap, tuckBottom], [L + t + gap, tuckBottom]),
        foldAngle: 180, foldStage: [0.85, 1], stackLayer: 2,
    });
    return panels;
}

export function generateFourSidedCornerFlipTop(params: BoxParams): DielineResult {
    const { L, W, D, t } = dims(params);
    const f = resolveFlaps(params);
    const wall = Math.max(1, D - t);
    // Sheet placement reproduces the DXF: first half's floor back-left corner
    // at (wall, wall + W) in sheet coordinates, second half offset (+30, -60).
    const base = halfPanels(params, 'base', wall, wall + W);
    const lid = halfPanels(params, 'lid', wall + 30, wall + W - D / 2);
    const sheet = buildDielineResult([...base, ...lid], {
        bleed: f.bleed,
        tidyBleed: true,
        parts: ['base', 'lid'],
        combinedSheet: true,
        sizes: {
            inner: { length: L - 2 * t, width: W - 2 * t, depth: D - t },
            knife: { length: L, width: W, depth: D },
            outer: { length: L + 2 * t, width: W + 2 * t, depth: D + t },
            foldOffset: t,
        },
    });
    // Pacdora's overlapping layout puts one half's lid-wing outer cut exactly
    // on the other half's lid crease; the generic builder merges that stretch
    // away, so draw the wing outer edges again explicitly.
    for (const panel of sheet.panels) {
        if (!/-lid-wing(-tip)?-(left|right)$/.test(panel.id)) continue;
        const [a, b] = [panel.polygon[1], panel.polygon[2]];
        sheet.cutPath += ` M${a.x} ${a.y} L${b.x} ${b.y}`;
    }
    // The floor-corner relief nicks start on two creases and merge away too.
    for (const panel of sheet.panels) {
        for (const slit of panel.slits ?? []) sheet.cutPath += ` M${slit.a.x} ${slit.a.y} L${slit.b.x} ${slit.b.y}`;
    }
    // Pacdora draws the bleed round each half separately, overlapping lines
    // and all, not round the union of the two.
    if (f.bleed > 0) {
        sheet.bleedPath = [base, lid].map((half) => {
            const own = buildDielineResult(half, { bleed: f.bleed, tidyBleed: true });
            const inSheet = bounds(sheet.panels.filter((p) => p.part === half[0].part).map((p) => p.polygon));
            const alone = bounds(half.map((p) => p.polygon));
            const dx = inSheet.minX - alone.minX + alone.minX - bounds(own.panels.map((p) => p.polygon)).minX;
            const dy = inSheet.minY - alone.minY + alone.minY - bounds(own.panels.map((p) => p.polygon)).minY;
            return own.bleedPath.replace(/(-?[\d.]+) (-?[\d.]+)/g,
                (_, x, y) => `${Math.round((+x + dx) * 100) / 100} ${Math.round((+y + dy) * 100) / 100}`);
        }).join(' ');
    }
    sheet.dxfBleed = f.bleed > 0;
    if (!f.bleed) sheet.bleedPath = '';
    return sheet;
}

/** Panel ids of one half in fold order, for tests and the 3D assembly check. */
export const FOUR_SIDED_CORNER_151240_PANELS = [
    'center', 'left', 'right', 'front', 'back',
    'corner-back-left', 'corner-flap-back-left', 'corner-back-right', 'corner-flap-back-right',
    'corner-front-left', 'corner-flap-front-left', 'corner-front-right', 'corner-flap-front-right',
    'lid', 'lid-wing-left', 'lid-wing-tip-left', 'lid-wing-right', 'lid-wing-tip-right', 'tuck', 'lock-strip',
] as const;
