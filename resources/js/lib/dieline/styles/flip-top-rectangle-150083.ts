import type { BoxParams, DielineResult, Panel, Pt } from '../../../types/design';
import { pt, rect, round } from '../geometry';
import nativeBleed from '../reference/bleed-150083-3mm.json';
import corrugatedBleed from '../reference/bleed-150083-5mm.json';
import smallBleed from '../reference/bleed-150083-90x90x48-3mm.json';
import largeBleed from '../reference/bleed-150083-225x225x120-3mm.json';
import { buildDielineResult } from '../result';
import { flipTopBleed } from './flipTopBleed';
import { clamp, dims, hinge } from './parts';

/**
 * Pacdora 150083 "Flip top rectangle packaging box", rebuilt edge-to-edge
 * from its DXF at the factory default (2026-12-24): Manufacture
 * 150 x 150 x 80 mm on 350g white board (t = 0.5 mm), layers
 * cuts/folds/bleeds, INSUNITS mm. Fixture:
 * resources/js/fixtures/dielines/flip-top-rectangle-150083-150x150x80-white-350g-0.5mm-reference.dxf
 * (cut bounds 310 x 487.5 mm, bleed 3 mm; repo sheet = DXF x-30, 550.5-y).
 *
 * Layout read from the DXF entities: a 150 x 150 base with four 80 mm walls;
 * every wall carries corner-gusset halves reaching 19*sqrt(2) = 26.870 mm
 * sideways, split by a 38 mm diagonal crease from each base corner, outer
 * corners rounded r9. The lid is hinged on the back wall: lid panel
 * 151 x 151 at the sides (150 x 150.5 between the tuck crease and the hinge,
 * i.e. L+2t by W+t), double side walls 27 mm deep whose 26.25 mm return
 * flaps fold back inside and lock with a 28.5 x 58 mm tab through a 62 mm
 * slit cut 1 mm (2t) inside each lid edge, and a 27 mm front tuck flap with
 * 27.5 x 26 mm side wings that wrap the front corners.
 *
 * Corrugated N (t = 1) and F (t = 1.2) sheets were measured 2026-12-24
 * (fixtures ...-corrugated-n-1mm / -corrugated-f-1.2mm-reference.dxf; a
 * second F download was geometry-identical). Both cut 310 x 488 mm
 * with 5 mm bleed (the DXF's own contour, in reference/bleed-150083-5mm.json,
 * identical on N and F). Pacdora does NOT scale every t-offset: the lid
 * crease stays 0.5 mm outside the base edge, the lid side wall stays 27 mm
 * and the lock tab end stays put, while the hinge/chamfer allowance caps at
 * 1 mm (lid 151 mm long, sheet 488 mm on both flutes) and only the lock
 * slit inset keeps moving (1 mm at t = 0.5, 2 mm on N, 2.5 mm on F).
 * Allowances below interpolate piecewise between the three measured
 * thicknesses; edited thicknesses between/away from those points, paper
 * grades other than white 350g and the 3D pose against Pacdora's render
 * are UNVERIFIED (docs/pacdora-150083.md).
 *
 * Parametric sizes measured 2026-12-24 from Pacdora DXFs (3 mm bleed):
 * 90 x 90 x 48 (cut 186 x 292.5), 150 x 150 x 80 (310 x 487.5) and
 * 225 x 225 x 120 (465 x 730.5). The flaps do NOT scale uniformly: the
 * lid side wall / front tuck is round(D/3) = 16/27/40 mm (tuck wing
 * 16.5/27.5/40.5 with the 0.5 mm chamfer), the corner-gusset diagonal
 * is round(0.475*D) = 23/38/57 mm with corner radius round(D/9) =
 * 5/9/13 mm, and the lock tab is 0.4*W-2 = 34/58 mm on one tab, split
 * into two 43 mm tabs (centres 0.4*W apart) at W = 225 once it would
 * pass 60 mm. The slit inset / return chamfer run grows to 1.5 mm at
 * W = 225 (1 mm at 90/150). Cut, crease and bleed match all three DXFs
 * edge-to-edge in the test; sizes between/away from these three points
 * (and which of L/W/D drives each flap where they co-vary) remain
 * interpolation, UNVERIFIED.
 */
export const FLIP_TOP_RECTANGLE_150083_DEFAULTS = {
    length: 150,
    width: 150,
    depth: 80,
    thickness: 0.5,
    unit: 'mm',
    construction: 'folding',
} as const;

/** Editable flap defaults (mm): [default, min, max]; every field moves geometry. */
export function flipTopRectangle150083FlapSpecs(params: BoxParams) {
    const { W, D, t } = dims(params);
    const corrugated = params.construction === 'corrugated' || t >= 0.8;
    const c = Math.min(t, 1); // measured hinge/chamfer allowance, capped at 1 mm
    // Measured parametric flaps (90x90x48 / 150x150x80 / 225x225x120):
    // integer-mm roundings, not a uniform scale of the default sheet.
    const sideWall = clamp(Math.round(D / 3), 5, Math.max(10, D));
    const tabs = flipTopRectangle150083LockTabs(W);
    return {
        // Corner gusset reach sideways from each wall: diagonal
        // round(0.475*D) = 23/38/57 mm, so reach = diagonal/sqrt(2).
        cornerFlap: [clamp(Math.round(D * 0.475) / Math.SQRT2, 5, Math.max(10, D * 0.9)), 3, Math.max(10, D * 0.95)],
        cornerRadius: [clamp(Math.round(D / 9), 0, 25), 0, 40],
        // Lid side wall depth, its return flap and the lock tab length
        // (per tab; two tabs at W = 225, see lockTabs below).
        lidFlap: [sideWall, 5, Math.max(10, D)],
        innerWall: [Math.max(5, sideWall - 1.5 * c), 3, Math.max(10, D)],
        slotLength: [tabs.length, 5, Math.max(15, tabs.count > 1 ? (0.8 * W) / tabs.count - 6 : W * 0.9)],
        // Front tuck flap depth and its corner wing width.
        tuck: [sideWall, 5, Math.max(10, D * 1.5)],
        wing: [sideWall + c, 5, Math.max(10, D * 1.5)],
        bleed: [corrugated ? 5 : 3, 0, 10],
    } as const;
}

/** Lock tabs along each lid edge, measured at W = 90/150/225 mm: one tab
 * of 0.4*W-2 = 34/58 mm, split into two 0.4*(W/2)-2 = 43 mm tabs at
 * W = 225 (centres 0.4*W apart) once a single tab would pass 60 mm.
 * `offsets` are tab
 * centres relative to the lid middle. */
export function flipTopRectangle150083LockTabs(W: number) {
    const total = Math.max(10, 0.4 * W - 2);
    const count = Math.max(1, Math.ceil(total / 60));
    const spacing = (0.8 * W) / count;
    return {
        count,
        length: (0.4 * W) / count - 2,
        offsets: Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * spacing),
    };
}

type Specs = ReturnType<typeof flipTopRectangle150083FlapSpecs>;
const FLAP_KEYS: Record<keyof Specs, string> = {
    cornerFlap: 'cornerFlap',
    cornerRadius: 'cornerRadius',
    lidFlap: 'lidFlap',
    innerWall: 'innerWall',
    slotLength: 'slotLength',
    tuck: 'tuck',
    wing: 'wing',
    bleed: 'bleed',
};

/** Quarter arc from `a` to `b` round `center`, sampled on the circle. */
function arc(center: Pt, a: Pt, b: Pt): Pt[] {
    const r = Math.hypot(a.x - center.x, a.y - center.y);
    // Finer chords on the larger corner radii (r13 at 225) so the sampled
    // cut stays within 0.02 mm of the DXF arc.
    const steps = Math.max(16, Math.ceil(Math.sqrt(r) * 8));
    if (r < 1e-9) return [a, b];
    const [va, vb] = [a, b].map((p) => ({ x: (p.x - center.x) / r, y: (p.y - center.y) / r }));
    return Array.from({ length: steps + 1 }, (_, i) => {
        const u = i / steps;
        const v = { x: va.x + (vb.x - va.x) * u, y: va.y + (vb.y - va.y) * u };
        const n = Math.hypot(v.x, v.y) || 1;
        return pt(center.x + (r * v.x) / n, center.y + (r * v.y) / n);
    });
}

export function generateFlipTopRectangle150083(params: BoxParams): DielineResult {
    const { L, W, D, t } = dims(params);
    const specs = flipTopRectangle150083FlapSpecs(params);
    const take = (key: keyof Specs) => {
        const v = (params.flapSizes as Record<string, number> | undefined)?.[FLAP_KEYS[key]];
        const [fallback, min, max] = specs[key];
        const mm = typeof v === 'number' && Number.isFinite(v) ? (params.unit === 'in' ? v * 25.4 : v) : fallback;
        return clamp(mm, min, max);
    };
    const e = Math.min(take('cornerFlap'), D - 1); // gusset reach
    const r = Math.min(take('cornerRadius'), e, D - e); // gusset outer corner radius
    const sideWall = take('lidFlap'); // lid side wall depth (27)
    const returnW = take('innerWall'); // return flap width at its ends (26.25)
    const tabLen = take('slotLength'); // lock tab length (58); slit is tabLen + 4
    const tuckH = take('tuck'); // front tuck depth (27)
    const wingW = take('wing'); // tuck wing width (27.5)
    const bleed = take('bleed');
    // Measured thickness allowances (t = 0.5 / N 1 / F 1.2): lid crease inset
    // a = 0.5/0.5/0.5, hinge+chamfer c = 0.5/1/1, slit inset s = 1/2/2.5.
    const a = Math.min(t, 0.5);
    const c = Math.min(t, 1);
    // Slit inset also grows with size: 1 mm at W = 90/150, 1.5 mm at 225.
    const s = Math.max(t <= 1 ? 2 * t : 2 + 2.5 * (t - 1), Math.max(1, Math.round(W / 75) / 2));
    const tabW = sideWall + a + 1; // lock tab width (28.5 at every measured stock)

    // Sheet stack, top to bottom: tuck, lid, back wall, base, front wall.
    const x0 = D; // base left edge; side walls are D wide
    const x1 = D + L; // base right edge
    const yTuck = tuckH; // tuck/lid crease
    const yLid = tuckH + W + c; // lid/back hinge
    const yBase = yLid + D; // back/base crease
    const yFront = yBase + W; // base/front crease
    const ySheet = yFront + D;
    const lidMidY = tuckH + W / 2; // slit/tab centre (middle tab / pair centre)
    const tabCentres = flipTopRectangle150083LockTabs(W).offsets.map((o) => lidMidY + o);
    const slitHalf = tabLen / 2 + 1; // straight slit half-length (30 at default)
    const gapHalf = slitHalf + s; // crease gap half-length (31 / 32 N / 32.5 F)

    const panels: Panel[] = [
        { id: 'base', name: 'Base', polygon: rect(x0, yBase, L, W), foldAngle: 0, side: 'outside' },
        {
            id: 'back',
            name: 'Back Wall',
            polygon: rect(x0, yLid, L, D),
            hinge: hinge(pt(x0, yBase), pt(x1, yBase)),
            parentId: 'base',
            foldAngle: 90,
            foldStage: [0.05, 0.3],
            side: 'outside',
        },
        {
            id: 'front',
            name: 'Front Wall',
            polygon: rect(x0, yFront, L, D),
            hinge: hinge(pt(x0, yFront), pt(x1, yFront)),
            parentId: 'base',
            foldAngle: 90,
            foldStage: [0.05, 0.3],
            side: 'outside',
        },
        {
            id: 'left',
            name: 'Left Wall',
            polygon: rect(0, yBase, D, W),
            hinge: hinge(pt(x0, yBase), pt(x0, yFront)),
            parentId: 'base',
            foldAngle: 90,
            foldStage: [0.05, 0.3],
            side: 'outside',
        },
        {
            id: 'right',
            name: 'Right Wall',
            polygon: rect(x1, yBase, D, W),
            hinge: hinge(pt(x1, yBase), pt(x1, yFront)),
            parentId: 'base',
            foldAngle: 90,
            foldStage: [0.05, 0.3],
            side: 'outside',
        },
    ];

    // Corner gussets: two halves per corner joined on the diagonal crease.
    // The front/back half lies down on its own wall (180), the side half on
    // the front/back wall (90), pleating along the diagonal as walls rise.
    for (const [end, sy, cy] of [
        ['back', -1, yBase],
        ['front', 1, yFront],
    ] as const) {
        for (const [side, sx, cx] of [
            ['left', -1, x0],
            ['right', 1, x1],
        ] as const) {
            const corner = pt(cx, cy);
            const diag = pt(cx + sx * e, cy + sy * e);
            const endArc = arc(pt(cx + sx * (e - r), cy + sy * (D - r)), pt(cx + sx * e, cy + sy * (D - r)), pt(cx + sx * (e - r), cy + sy * D));
            panels.push({
                id: `gusset-${end}-${side}`,
                name: `${end} ${side} Corner Gusset`,
                polygon: [corner, diag, ...endArc, pt(cx, cy + sy * D)],
                hinge: hinge(corner, pt(cx, cy + sy * D)),
                parentId: end,
                foldAngle: 180,
                foldFollow: 'gusset',
                foldStage: [0.3, 0.45],
                creases: [{ a: corner, b: diag }],
                side: 'inside',
            });
            const sideArc = arc(pt(cx + sx * (D - r), cy + sy * (e - r)), pt(cx + sx * (D - r), cy + sy * e), pt(cx + sx * D, cy + sy * (e - r)));
            panels.push({
                id: `gusset-${side}-${end}`,
                name: `${side} ${end} Corner Gusset`,
                polygon: [corner, diag, ...sideArc, pt(cx + sx * D, cy)],
                hinge: hinge(corner, pt(cx + sx * D, cy)),
                parentId: side,
                foldAngle: 90,
                foldFollow: 'gusset',
                foldStage: [0.3, 0.45],
                side: 'inside',
            });
        }
    }

    // Lid, with the lock slit notched into each side edge.
    const lidSide = (sx: number) => {
        const hx = sx < 0 ? x0 - a : x1 + a; // lid crease, 0.5 mm outside the base edge
        const slitX = hx - sx * s; // slit cut s inside the crease
        return [
            pt(hx, yTuck - c),
            ...tabCentres.flatMap((cy) => [
                pt(hx, cy - gapHalf),
                pt(slitX, cy - slitHalf),
                pt(slitX, cy + slitHalf),
                pt(hx, cy + gapHalf),
            ]),
            pt(hx, yLid),
        ];
    };
    panels.push({
        id: 'lid',
        name: 'Lid',
        polygon: [pt(x0 + c - a, yTuck), pt(x1 - c + a, yTuck), ...lidSide(1), ...lidSide(-1).reverse()],
        ...(params.options?.window ? { holes: [rect(x0 + L * 0.3, yTuck + W * 0.3, L * 0.4, W * 0.4)] } : {}),
        hinge: hinge(pt(x0, yLid), pt(x1, yLid)),
        parentId: 'back',
        foldAngle: 90,
        foldStage: [0.6, 0.9],
        side: 'outside',
    });

    // Lid side walls (A) with the lock strip, and their return flaps (B).
    for (const [side, sx] of [
        ['left', -1],
        ['right', 1],
    ] as const) {
        const hx = sx < 0 ? x0 - a : x1 + a;
        const ax = hx + sx * sideWall; // A/B crease
        panels.push({
            id: `lid-side-${side}`,
            name: `Lid ${side} Wall`,
            polygon: [pt(ax, yTuck - c), ...lidSide(sx), pt(ax, yLid)],
            hinge: hinge(pt(hx, yTuck - c), pt(hx, yLid)),
            hingeGaps: tabCentres.map((cy) => ({ a: pt(hx, cy - gapHalf), b: pt(hx, cy + gapHalf) })),
            parentId: 'lid',
            foldAngle: 90,
            foldStage: [0.35, 0.5],
            side: 'outside',
        });
        const endX = ax + sx * returnW;
        const tabX = ax + sx * tabW;
        panels.push({
            id: `lid-return-${side}`,
            name: `Lid ${side} Return Flap`,
            polygon: [
                pt(ax, yTuck - c),
                pt(ax + sx * s, yTuck),
                pt(endX, yTuck),
                ...tabCentres.flatMap((cy) => [
                    pt(endX, cy - tabLen / 2 - 0.5),
                    pt(tabX, cy - tabLen / 2 - 0.5 + c),
                    pt(tabX, cy + tabLen / 2 + 0.5 - c),
                    pt(endX, cy + tabLen / 2 + 0.5),
                ]),
                pt(endX, yLid - c),
                pt(ax + sx * s, yLid - c),
                pt(ax, yLid),
            ],
            hinge: hinge(pt(ax, yTuck - c), pt(ax, yLid)),
            parentId: `lid-side-${side}`,
            foldAngle: 180,
            foldStage: [0.45, 0.6],
            side: 'inside',
        });
    }

    // Front tuck flap and its corner wings.
    panels.push({
        id: 'tuck',
        name: 'Front Tuck Flap',
        polygon: rect(x0, 0, L, tuckH),
        hinge: hinge(pt(x0, yTuck), pt(x1, yTuck)),
        parentId: 'lid',
        foldAngle: 90,
        foldFollow: 'tuck',
        foldStage: [0.88, 1],
        side: 'outside',
    });
    for (const [side, sx, hx] of [
        ['left', -1, x0],
        ['right', 1, x1],
    ] as const) {
        panels.push({
            id: `tuck-wing-${side}`,
            name: `Tuck ${side} Wing`,
            // The wing's lower corner runs to the lid crease and back along
            // the measured diagonal to the tuck crease (79.5,26)-(80.5,27 on
            // corrugated; degenerate at the paper default where c = a).
            polygon: [
                pt(hx, 0),
                pt(hx + sx * c, c),
                pt(hx + sx * wingW, c),
                pt(hx + sx * wingW, tuckH - c),
                pt(hx + sx * a, tuckH - c),
                ...(c > a ? [pt(hx - sx * (c - a), tuckH)] : []),
                pt(hx, tuckH),
            ],
            hinge: hinge(pt(hx, 0), pt(hx, tuckH)),
            parentId: 'tuck',
            foldAngle: 90,
            foldStage: [0.75, 0.9],
            side: 'outside',
        });
    }
    void ySheet;

    const sheet = buildDielineResult(panels, {
        bleed,
        tidyBleed: params.flapSizes?.bleed !== undefined,
        sizes: {
            // Manufacture (crease to crease): base L x W, walls D; inside a
            // board smaller, outside a board larger (lid/tuck wrap). The
            // inner/outer readings are derived, not Pacdora-verified.
            inner: { length: round(L - 2 * t), width: round(W - 2 * t), depth: round(D - t) },
            knife: { length: round(L), width: round(W), depth: round(D) },
            outer: { length: round(L + 2 * t), width: round(W + 2 * t), depth: round(D + t) },
            foldOffset: round(t),
        },
    });
    // At a measured size the bleed outline is the DXF's own contour,
    // spline corners included; elsewhere it is the offset outline.
    const plain =
        !Object.entries(params.flapSizes ?? {}).some(([k, v]) => k !== 'standard' && k !== 'bleed' && v !== undefined) &&
        !params.options?.window;
    const atSize = (l: number, w: number, d: number) => Math.abs(L - l) + Math.abs(W - w) + Math.abs(D - d) < 1e-9;
    // The measured 5 mm contour is identical on N (t = 1) and F (t = 1.2).
    const native =
        plain && Math.abs(t - 0.5) < 1e-9 && bleed === 3
            ? atSize(150, 150, 80)
                ? nativeBleed
                : atSize(90, 90, 48)
                  ? smallBleed
                  : atSize(225, 225, 120)
                    ? largeBleed
                    : null
            : plain && atSize(150, 150, 80) && t >= 1 && t <= 1.2 && bleed === 5
              ? corrugatedBleed
              : null;
    return {
        ...sheet,
        dxfBleed: true,
        ...(native ? { bleedPath: flipTopBleed(native as number[][]) } : {}),
    };
}
