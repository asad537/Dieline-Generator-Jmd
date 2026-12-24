import type { BoxParams, DielineResult, Panel, Pt } from '../../../types/design';
import { resolveFlaps } from '../flaps';
import { bounds, pt, round, translate } from '../geometry';
import { buildDielineResult } from '../result';
import { dims, hinge } from './parts';

/**
 * Variable-quantity polygonal box with a separate lid (Pacdora 181220), rebuilt
 * edge-for-edge from the reference DXF at L=60, H=180 on 0.5 mm white board
 * (fixture polygonal-lid-181220-60x180-white-0.5mm-reference.dxf).
 *
 * `length` is the base polygon's apothem (centre to a wall crease): at 60 mm
 * the pentagon side is 2*60*tan(36°) = 87.185 mm, exactly the DXF wall width.
 * `width` is ignored (kept equal to `length`); `depth` is the base wall
 * height (180). Each piece is a tube of `polygonSides` walls (5 in the DXF)
 * with a 16 mm glue flap tapered 15° at the left end, a regular-polygon cap
 * hinged on the middle wall (lid top above its strip, base bottom below its
 * strip) and a trapezoid fold-in flap on every other wall, its sides cut at
 * the polygon half-angle so neighbouring flaps meet under the cap. The last
 * base wall is one board thickness narrower (86.685 in the DXF), closing the
 * tube over the glue flap; the last lid wall is too (89.591 on paper,
 * 91.997 on corrugated).
 *
 * DXF numbers at the reference point: lid apothem 62 (wall 90.091), lid wall
 * 36, lid flap 28, base flap 27, glue 16 at 15°, bleed 3, pieces centred on
 * each other with a 30 mm gap, overall 465.956 x 518.8.
 *
 * Second measured point (2026-12-24, corrugated N/F/Custom downloads are
 * entity-identical): board 1.0, lid apothem 64 (wall 92.997, last lid wall
 * 91.997), base last wall trimmed 1.0 (86.185), lid flap 29, base flap
 * 27, bleed 5, overall 479.987 x 523.272. Corrugated is capped at 1.0 mm on
 * this template (only N/F/Custom enabled, E and thicker greyed), so N, F and
 * Custom all land on that sheet. The thickness terms in flapSpecs (lid
 * apothem = length + 4t, lid flap = 27 + 2t, base flap = lid flap - 2t) are
 * the line through the two measured points; other sizes / side counts /
 * thicknesses between the points are local and unverified against Pacdora.
 */

export const POLYGONAL_LID_181220_DEFAULT_SIDES = 5;

type Piece = {
    part: 'lid' | 'base';
    apothem: number;
    height: number;
    flap: number;
    sides: number;
    glue: number;
    glueAngle: number;
    /** How much narrower the last wall is than the rest (closing over the glue flap). */
    trim: number;
};

/** One piece with its wall strip at y 0..height and glue flap left of x=0. */
function polygonalPiece({ part, apothem, height, flap, sides, glue, glueAngle, trim: t }: Piece): Panel[] {
    const lid = part === 'lid';
    const sign = lid ? -1 : 1;
    const label = lid ? 'Lid' : 'Base';
    const prefix = lid ? 'lid-' : 'base-';
    const half = Math.PI / sides;
    const side = 2 * apothem * Math.tan(half);
    const turn = 360 / sides;
    const middle = Math.floor(sides / 2);
    // The cap hangs off the middle wall: above the lid strip, below the base strip.
    const capY = lid ? 0 : height;
    const out = lid ? -1 : 1;
    const cap: Pt[] = [pt(middle * side, capY), pt((middle + 1) * side, capY)];
    for (let k = 1; k < sides - 1; k++) {
        const prev = cap[cap.length - 1];
        cap.push(pt(prev.x + side * Math.cos(k * 2 * half), prev.y + out * side * Math.sin(k * 2 * half)));
    }
    const capId = `${prefix}cap`;
    const panels: Panel[] = [{ id: capId, name: lid ? 'Lid Top' : 'Base Bottom', polygon: cap, foldAngle: 0, side: 'outside', part }];

    for (let i = 0; i < sides; i++) {
        const x0 = i * side;
        const x1 = x0 + side - (i === sides - 1 ? t : 0);
        const wall = `${prefix}wall-${i}`;
        const parent = i === middle ? capId : `${prefix}wall-${i < middle ? i + 1 : i - 1}`;
        const hingeLine = i === middle
            ? hinge(pt(x0, capY), pt(x1, capY))
            : hinge(pt(i < middle ? x1 : x0, 0), pt(i < middle ? x1 : x0, height));
        panels.push({
            id: wall,
            name: `${label} Wall ${i + 1}`,
            polygon: [pt(x0, 0), pt(x1, 0), pt(x1, height), pt(x0, height)],
            hinge: hingeLine,
            parentId: parent,
            foldAngle: sign * (i === middle ? 90 : turn),
            foldStage: [0, 0.45],
            side: 'outside',
            part,
        });
        if (i !== middle) {
            const inset = flap * Math.tan(half);
            const y0 = lid ? 0 : height;
            const y1 = y0 + out * flap;
            panels.push({
                id: `${prefix}flap-${i}`,
                name: `${label} Fold-in Flap ${i + 1}`,
                polygon: [pt(x0, y0), pt(x0 + inset, y1), pt(x1 - inset, y1), pt(x1, y0)],
                hinge: hinge(pt(x0, y0), pt(x1, y0)),
                parentId: wall,
                foldAngle: sign * 90,
                foldStage: [0.55, 0.85],
                stackLayer: 1,
                side: 'inside',
                part,
            });
        }
    }

    const taper = glue * Math.tan((glueAngle * Math.PI) / 180);
    panels.push({
        id: `${prefix}glue`,
        name: `${label} Glue Flap`,
        polygon: [pt(0, 0), pt(-glue, taper), pt(-glue, height - taper), pt(0, height)],
        hinge: hinge(pt(0, 0), pt(0, height)),
        parentId: `${prefix}wall-0`,
        foldAngle: sign * turn,
        foldStage: [0.35, 0.6],
        stackLayer: 1,
        side: 'inside',
        part,
    });
    return panels;
}

const moved = (panels: Panel[], dx: number, dy: number): Panel[] =>
    panels.map((p) => ({
        ...p,
        polygon: translate(p.polygon, dx, dy),
        ...(p.hinge ? { hinge: { a: pt(p.hinge.a.x + dx, p.hinge.a.y + dy), b: pt(p.hinge.b.x + dx, p.hinge.b.y + dy) } } : {}),
    }));

/** Lid above base on one combined sheet, centred on each other as in the DXF. */
export function polygonalLid181220Panels(params: BoxParams): Panel[] {
    const { L, D } = dims(params);
    const f = resolveFlaps(params);
    const sides = Math.max(3, Math.min(12, Math.round(f.polygonSides)));
    const { t } = dims(params);
    const common = { sides, glue: f.glue, glueAngle: f.glueAngle };
    // Both last walls lose one board thickness at both measured points.
    const lid = polygonalPiece({ part: 'lid', apothem: L + f.telescopeFit, height: f.lidDepth, flap: f.lidFlap, trim: t, ...common });
    const base = polygonalPiece({ part: 'base', apothem: L, height: D, flap: f.dust, trim: t, ...common });
    const [lidBox, baseBox] = [lid, base].map((g) => bounds(g.map((p) => p.polygon)));
    const dx = (lidBox.minX + lidBox.maxX) / 2 - (baseBox.minX + baseBox.maxX) / 2;
    return [...lid, ...moved(base, dx, lidBox.maxY + f.partGap - baseBox.minY)];
}

export function generatePolygonalLid181220(params: BoxParams): DielineResult {
    const { L, D, t } = dims(params);
    const panels = polygonalLid181220Panels(params);
    const labels = (['lid', 'base'] as const).map((part) => {
        const box = bounds(panels.filter((p) => p.part === part).map((p) => p.polygon));
        return { text: part === 'lid' ? 'Lid' : 'Base', x: box.minX, y: box.minY, width: box.width };
    });
    const size = (dl: number, dd: number) => ({ length: round(L + dl), width: round(L + dl), depth: round(D + dd) });
    const sheet = buildDielineResult(panels, {
        parts: ['lid', 'base'],
        combinedSheet: true,
        sheetLabels: labels,
        bleed: resolveFlaps(params).bleed,
        tidyBleed: true,
        sizes: {
            inner: size(-t, -t),
            knife: size(0, 0),
            outer: size(t, t),
            foldOffset: round(t),
        },
    });
    return { ...sheet, dxfBleed: (sheet.bleed ?? 0) > 0 };
}
