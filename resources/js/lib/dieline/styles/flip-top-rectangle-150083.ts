import type { BoxParams, DielineResult, Panel, Pt } from '../../../types/design';
import { pt, rect, round } from '../geometry';
import nativeBleed from '../reference/bleed-150083-3mm.json';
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
 * Only the t = 0.5 sheet is measured. Thickness moves the measured t-offsets
 * (lid hinge inset t, slit at 2t, return width, wing/tuck chamfers) and the
 * bleed follows the closest flip-top pattern (3 mm paper, 5 mm corrugated);
 * per-grade/flute geometry, greyed grades, custom-size flap proportions and
 * the 3D pose are UNVERIFIED against Pacdora (see docs/pacdora-150083.md).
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
    const sideWall = clamp((D * 27) / 80, 5, Math.max(10, D));
    return {
        // Corner gusset reach sideways from each wall (19*sqrt(2) at D = 80).
        cornerFlap: [clamp((D * 19 * Math.SQRT2) / 80, 5, Math.max(10, D * 0.9)), 3, Math.max(10, D * 0.95)],
        cornerRadius: [clamp((D * 9) / 80, 0, 25), 0, 40],
        // Lid side wall depth, its return flap and the lock tab length.
        lidFlap: [sideWall, 5, Math.max(10, D)],
        innerWall: [Math.max(5, sideWall - 1.5 * t), 3, Math.max(10, D)],
        slotLength: [clamp((W * 58) / 150, 10, Math.max(15, W * 0.8)), 5, Math.max(15, W * 0.9)],
        // Front tuck flap depth and its corner wing width.
        tuck: [clamp((D * 27) / 80, 5, Math.max(10, D * 1.2)), 5, Math.max(10, D * 1.5)],
        wing: [clamp((D * 27) / 80, 5, Math.max(10, D * 1.2)) + t, 5, Math.max(10, D * 1.5)],
        bleed: [corrugated ? 5 : 3, 0, 10],
    } as const;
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
function arc(center: Pt, a: Pt, b: Pt, steps = 16): Pt[] {
    const r = Math.hypot(a.x - center.x, a.y - center.y);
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
    const tabW = returnW + 4.5 * t; // lock tab width (28.5): pokes 3t past the lid crease

    // Sheet stack, top to bottom: tuck, lid, back wall, base, front wall.
    const x0 = D; // base left edge; side walls are D wide
    const x1 = D + L; // base right edge
    const yTuck = tuckH; // tuck/lid crease
    const yLid = tuckH + W + t; // lid/back hinge
    const yBase = yLid + D; // back/base crease
    const yFront = yBase + W; // base/front crease
    const ySheet = yFront + D;
    const lidMidY = tuckH + W / 2; // slit/tab centre
    const slitHalf = tabLen / 2 + 1; // straight slit half-length (30)
    const gapHalf = tabLen / 2 + 2; // crease gap half-length (31)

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
        const hx = sx < 0 ? x0 - t : x1 + t; // lid crease, a board outside the base edge
        const slitX = hx - sx * 2 * t; // slit cut 2t inside the crease
        return [
            pt(hx, yTuck - t),
            pt(hx, lidMidY - gapHalf),
            pt(slitX, lidMidY - slitHalf),
            pt(slitX, lidMidY + slitHalf),
            pt(hx, lidMidY + gapHalf),
            pt(hx, yLid),
        ];
    };
    panels.push({
        id: 'lid',
        name: 'Lid',
        polygon: [pt(x0, yTuck), pt(x1, yTuck), ...lidSide(1), ...lidSide(-1).reverse()],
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
        const hx = sx < 0 ? x0 - t : x1 + t;
        const ax = hx + sx * sideWall; // A/B crease
        const stripX = hx - sx * 2 * t;
        panels.push({
            id: `lid-side-${side}`,
            name: `Lid ${side} Wall`,
            polygon: [
                pt(ax, yTuck - t),
                pt(hx, yTuck - t),
                pt(hx, lidMidY - gapHalf),
                pt(stripX, lidMidY - slitHalf),
                pt(stripX, lidMidY + slitHalf),
                pt(hx, lidMidY + gapHalf),
                pt(hx, yLid),
                pt(ax, yLid),
            ],
            hinge: hinge(pt(hx, yTuck - t), pt(hx, yLid)),
            hingeGaps: [{ a: pt(hx, lidMidY - gapHalf), b: pt(hx, lidMidY + gapHalf) }],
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
                pt(ax, yTuck - t),
                pt(ax + sx * 2 * t, yTuck),
                pt(endX, yTuck),
                pt(endX, lidMidY - tabLen / 2 - t),
                pt(tabX, lidMidY - tabLen / 2),
                pt(tabX, lidMidY + tabLen / 2),
                pt(endX, lidMidY + tabLen / 2 + t),
                pt(endX, yLid - t),
                pt(ax + sx * 2 * t, yLid - t),
                pt(ax, yLid),
            ],
            hinge: hinge(pt(ax, yTuck - t), pt(ax, yLid)),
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
            polygon: [
                pt(hx, 0),
                pt(hx + sx * t, t),
                pt(hx + sx * wingW, t),
                pt(hx + sx * wingW, tuckH - t),
                pt(hx + sx * t, tuckH - t),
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
    // At the measured default the bleed outline is the DXF's own contour,
    // spline corners included; elsewhere it is the offset outline.
    const atDefault =
        Math.abs(L - 150) + Math.abs(W - 150) + Math.abs(D - 80) + Math.abs(t - 0.5) < 1e-9 &&
        bleed === 3 &&
        !Object.entries(params.flapSizes ?? {}).some(([k, v]) => k !== 'standard' && k !== 'bleed' && v !== undefined) &&
        !params.options?.window;
    return {
        ...sheet,
        dxfBleed: true,
        ...(atDefault ? { bleedPath: flipTopBleed(nativeBleed as number[][]) } : {}),
    };
}
