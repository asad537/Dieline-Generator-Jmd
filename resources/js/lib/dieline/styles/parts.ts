import type { BoxParams, Pt } from '../../../types/design';
import { add, arcPoints, distance, pt, scale, sub, toMm } from '../geometry';

/** Box params converted to mm. */
export function dims(params: BoxParams) {
    return {
        L: toMm(params.length, params.unit),
        W: toMm(params.width, params.unit),
        D: toMm(params.depth, params.unit),
        t: toMm(params.thickness, params.unit),
    };
}

export function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}

/**
 * An allowance measured on Pacdora DXFs at the six single-wall flute
 * thicknesses (N 1, F 1.2, E 1.5, B 3, C/BE 4, A 5 mm), interpolated
 * piecewise for edited/custom thickness. Below corrugated range the
 * legacy paper value is kept (paper geometry unverified for these).
 */
export function fluteMeasured(t: number, values: readonly number[], legacy = values[0]): number {
    if (t < 0.8) return legacy;
    const ts = [1, 1.2, 1.5, 3, 4, 5];
    if (t <= ts[0]) return values[0] + ((t - ts[0]) * (values[1] - values[0])) / (ts[1] - ts[0]);
    for (let i = 1; i < ts.length; i++) {
        if (t <= ts[i]) return values[i - 1] + ((t - ts[i - 1]) * (values[i] - values[i - 1])) / (ts[i] - ts[i - 1]);
    }
    const n = ts.length;
    return values[n - 1] + ((t - ts[n - 1]) * (values[n - 1] - values[n - 2])) / (ts[n - 1] - ts[n - 2]);
}

/**
 * A flap hinged on segment a→b, sticking out by `height` towards `out` (a unit vector,
 * perpendicular to the hinge). The free edge is pulled in by `taperA` at the a end and
 * `taperB` at the b end, so neighbouring flaps only touch at the hinge corners.
 */
export function flap(a: Pt, b: Pt, out: Pt, height: number, taperA = 0, taperB = taperA): Pt[] {
    const u = scale(sub(b, a), 1 / distance(a, b));
    const n = scale(out, height);
    return [a, add(add(a, n), scale(u, taperA)), sub(add(b, n), scale(u, taperB)), b];
}

/** A flap whose two free corners are cut at 45° by `chamfer` (tuck flaps, lid lips). */
export function chamferFlap(a: Pt, b: Pt, out: Pt, height: number, chamfer: number): Pt[] {
    const u = scale(sub(b, a), 1 / distance(a, b));
    const c = Math.min(chamfer, height, distance(a, b) / 2);
    return [
        a,
        add(a, scale(out, height - c)),
        add(add(a, scale(out, height)), scale(u, c)),
        sub(add(b, scale(out, height)), scale(u, c)),
        add(b, scale(out, height - c)),
        b,
    ];
}

/**
 * Rounded tuck flap (ECMA/Pacdora style) hinged on a→b, growing along `out`:
 * - Optional side friction lock relief near the hinge (`inset` steps inward after `neck` mm)
 * - Smooth circular arcs on both outer corners (sampled as dense polyline vertices).
 */
export function roundedTuckFlap(
    a: Pt,
    b: Pt,
    out: Pt,
    height: number,
    radius: number,
    options?: { inset?: number; lockDepth?: number; segments?: number },
): Pt[] {
    const span = distance(a, b);
    const u = scale(sub(b, a), 1 / span);
    const baseAngle = Math.atan2(out.y, out.x);
    const uAngle = Math.atan2(u.y, u.x);
    const inset = Math.min(options?.inset ?? 0, Math.max(0, span / 2 - 4));
    const lockDepth = Math.min(options?.lockDepth ?? 0, height * 0.35);
    const segs = options?.segments ?? 6;
    const innerSpan = Math.max(2, span - 2 * inset);
    const r = Math.max(0, Math.min(radius, height - lockDepth - 0.5, innerSpan / 2 - 0.5));

    const pts: Pt[] = [a];
    if (inset > 0.2 && lockDepth > 0.2) {
        const earTip = Math.min(inset * 0.4, 1.5);
        pts.push(add(add(a, scale(u, earTip)), scale(out, lockDepth * 0.6)));
        pts.push(add(add(a, scale(u, inset)), scale(out, lockDepth)));
    } else if (inset > 0.2) {
        pts.push(add(a, scale(u, inset)));
    }

    const leftStart = add(a, scale(u, inset));
    const rightEnd = sub(b, scale(u, inset));

    if (r > 0.5) {
        const c1 = add(add(leftStart, scale(u, r)), scale(out, height - r));
        const c2 = add(sub(rightEnd, scale(u, r)), scale(out, height - r));
        // Sweep from side edge (-u from center) to outer edge (+out from center).
        const sideLeftA = uAngle + Math.PI;
        const sideRightA = uAngle;
        let d1 = baseAngle - sideLeftA;
        while (d1 > Math.PI) d1 -= 2 * Math.PI;
        while (d1 < -Math.PI) d1 += 2 * Math.PI;
        let d2 = sideRightA - baseAngle;
        while (d2 > Math.PI) d2 -= 2 * Math.PI;
        while (d2 < -Math.PI) d2 += 2 * Math.PI;
        pts.push(...arcPoints(c1, r, sideLeftA, sideLeftA + d1, segs));
        pts.push(...arcPoints(c2, r, baseAngle, baseAngle + d2, segs));
    } else {
        pts.push(add(leftStart, scale(out, height)), add(rightEnd, scale(out, height)));
    }

    if (inset > 0.2 && lockDepth > 0.2) {
        const earTip = Math.min(inset * 0.4, 1.5);
        pts.push(add(sub(b, scale(u, inset)), scale(out, lockDepth)));
        pts.push(add(sub(b, scale(u, earTip)), scale(out, lockDepth * 0.6)));
    } else if (inset > 0.2) {
        pts.push(sub(b, scale(u, inset)));
    }
    pts.push(b);
    return pts;
}

/**
 * Returns points replacing straight edge a→b with a centred semicircular thumb notch
 * bulging towards `inward` by `radius` (points exclude `a` and `b` or start at `a` and end at `b`).
 */
export function edgeWithThumbNotch(a: Pt, b: Pt, inward: Pt, radius: number, segments = 10): Pt[] {
    const len = distance(a, b);
    const r = Math.min(radius, len * 0.22);
    if (r < 2) return [a, b];
    const u = scale(sub(b, a), 1 / len);
    const mid = add(a, scale(u, len / 2));
    const left = sub(mid, scale(u, r));
    const aStart = Math.atan2(left.y - mid.y, left.x - mid.x);
    const aMid = Math.atan2(inward.y, inward.x);
    let delta = aMid - aStart;
    while (delta > Math.PI) delta -= 2 * Math.PI;
    while (delta < -Math.PI) delta += 2 * Math.PI;
    return [a, ...arcPoints(mid, r, aStart, aStart + 2 * delta, segments), b];
}

/** A flap with rounded free corners (and optional asymmetric side tapers), matching Pacdora-style tuck/dust flaps. */
export function roundedFlap(a: Pt, b: Pt, out: Pt, height: number, radius: number, taperA = 0, taperB = taperA): Pt[] {
    const span = distance(a, b);
    const u = scale(sub(b, a), 1 / span);
    const r = Math.max(0, Math.min(radius, height * 0.48, (span - taperA - taperB) * 0.45));
    const p1 = add(add(a, scale(out, height)), scale(u, taperA));
    const p2 = sub(add(b, scale(out, height)), scale(u, taperB));
    if (r <= 0.2) return [a, p1, p2, b];

    const steps = 4;
    const arc = (center: Pt, startAngle: number, endAngle: number): Pt[] => {
        const pts: Pt[] = [];
        for (let i = 0; i <= steps; i++) {
            const ang = startAngle + ((endAngle - startAngle) * i) / steps;
            pts.push(add(add(center, scale(u, Math.cos(ang) * r)), scale(out, Math.sin(ang) * r)));
        }
        return pts;
    };

    const c1 = add(add(p1, scale(u, r)), scale(out, -r));
    const c2 = add(sub(p2, scale(u, r)), scale(out, -r));
    return [a, ...arc(c1, Math.PI, Math.PI / 2), ...arc(c2, Math.PI / 2, 0), b];
}

/**
 * Pacdora-style tuck flap: small relief step inward at both ends of the lid crease,
 * then straight sides up to rounded top corners.
 */
function reliefCorner(corner: Pt, along: Pt, out: Pt, drop: number, available: number, radius?: number, precise = false): Pt[] {
    const r = Math.min(radius ?? drop * 0.7, drop, available * (precise ? 1 : .5));
    if (r <= 0) return [corner];
    const center = sub(sub(corner, scale(along, r)), scale(out, r));
    const samples = precise ? 20 : 4;
    return Array.from({ length: samples + 1 }, (_, i) => {
        const angle = (i * Math.PI) / (2 * samples);
        return add(add(center, scale(along, r * Math.sin(angle))), scale(out, r * Math.cos(angle)));
    });
}

export function pacdoraLidPolygon(a: Pt, b: Pt, out: Pt, height: number, slit: number, drop: number, slitRadius?: number, precise = false): Pt[] {
    const span = distance(a, b);
    const u = scale(sub(b, a), 1 / span);
    const s = Math.min(slit, span * 0.2);
    const d = Math.min(drop, height * 0.2);
    const topA = add(a, scale(out, height));
    const topB = add(b, scale(out, height));
    return [
        a,
        topA,
        ...reliefCorner(add(topA, scale(u, s)), u, out, d, s, slitRadius, precise),
        sub(add(topA, scale(u, s)), scale(out, d)),
        sub(sub(topB, scale(u, s)), scale(out, d)),
        ...reliefCorner(sub(topB, scale(u, s)), scale(u, -1), out, d, s, slitRadius, precise).reverse(),
        topB,
        b,
    ];
}

/** `lean` (deg) slopes the tuck's two sides in towards its free edge; `slitRadius` rounds the inner end of the shoulder cuts. */
export function pacdoraTuckFlap(a: Pt, b: Pt, out: Pt, height: number, radius: number, tuckIn = 1.2, slit = 6, drop = 1.5, lean = 0, slitRadius?: number, steps = 6, precise = false): Pt[] {
    const span = distance(a, b);
    const u = scale(sub(b, a), 1 / span);
    const inset = Math.min(tuckIn, span * 0.05);
    const s = Math.min(Math.max(inset + 1, slit), span * 0.2);
    const d = Math.min(drop, height * (precise ? .5 : .25));
    const slope = (lean * Math.PI) / 180;
    const leanIn = height * Math.tan(slope);
    const r = Math.max(0, Math.min(radius, height * 0.72, (span - (inset + leanIn) * 2) * 0.45));
    const arc = (center: Pt, startAngle: number, endAngle: number): Pt[] => {
        const pts: Pt[] = [];
        for (let i = 0; i <= steps; i++) {
            const ang = startAngle + ((endAngle - startAngle) * i) / steps;
            pts.push(add(add(center, scale(u, Math.cos(ang) * r)), scale(out, Math.sin(ang) * r)));
        }
        return pts;
    };

    const aIn = add(a, scale(u, inset));
    const bIn = sub(b, scale(u, inset));
    // How far the corner's rounding reaches along the free edge.
    const reach = leanIn + r * Math.tan(Math.PI / 4 - slope / 2);
    const c1 = add(add(aIn, scale(out, height - r)), scale(u, reach));
    const c2 = sub(add(bIn, scale(out, height - r)), scale(u, reach));
    return [
        aIn,
        ...arc(c1, Math.PI - slope, Math.PI / 2),
        ...arc(c2, Math.PI / 2, slope),
        bIn,
        ...reliefCorner(sub(b, scale(u, s)), scale(u, -1), out, d, s - inset, slitRadius, precise),
        sub(sub(b, scale(u, s)), scale(out, d)),
        sub(add(a, scale(u, s)), scale(out, d)),
        ...reliefCorner(add(a, scale(u, s)), u, out, d, s - inset, slitRadius, precise).reverse(),
    ];
}

/**
 * Pacdora tuck crease proportions (mm): the lid's ears carry on `TUCK_DROP` past the crease, so the
 * tuck's shoulders are cut that far below it; the nick at each shoulder runs `TUCK_NICK` on into
 * the lid; the tuck's sides sit `TUCK_INSET` in from the lid's.
 */
export const TUCK_DROP = 0.5;
export const TUCK_NICK = 0.4;
export const TUCK_INSET = 0.5;

/**
 * The nicks at the shoulders of a Pacdora tuck crease: a short cut at each end of the crease,
 * square to it, running from the shoulder cut (the lid's ears, `drop` past the crease) across the
 * crease and `nick` into the lid. `a` and `b` are the lid's top corners (the tuck flap's base),
 * `out` points into the flap; `slit` is the shoulder width given to the lid and tuck polygons.
 * With the cut's corner `rounded` off, the nick starts below the rounding.
 */
export function tuckShoulderSlits(a: Pt, b: Pt, out: Pt, slit: number, drop: number, nick: number, rounded = 0): { a: Pt; b: Pt }[] {
    const span = distance(a, b);
    const u = scale(sub(b, a), 1 / span);
    const s = Math.min(slit, span * 0.2);
    const depth = drop + nick;
    return [add(a, scale(u, s)), sub(b, scale(u, s))].map((p) => ({ a: sub(p, scale(out, rounded)), b: sub(p, scale(out, depth)) }));
}

/**
 * Pacdora-style asymmetric dust flap:
 * - Lid side: small relief notch at the base, nearly vertical straight edge to a crisp top corner.
 * - Far side: vertical step + 45° shoulder at the base, angled taper up to a large rounded corner.
 *   `relief` (mm) leans that step in from the corner, so a tuck curling in past square while it
 *   slides down the wall next to it clears the flap's foot.
 */
export function pacdoraDustFlap(a: Pt, b: Pt, out: Pt, height: number, lidAtA: boolean, relief = 0): Pt[] {
    const span = distance(a, b);
    const u = scale(sub(b, a), 1 / span);
    const notchH = Math.min(3.5, height * 0.12);
    const notchIn = Math.min(2, span * 0.04);
    const lidTopIn = Math.min(4.5, span * 0.08);
    const stepH = Math.min(3, height * 0.1);
    const stepDiag = Math.min(3, height * 0.1, span * 0.06);
    const farTopIn = Math.min(span * 0.28, height * 0.42);
    const lean = Math.min(relief, stepDiag * 0.6);
    const r = Math.max(0, Math.min(10, height * 0.3, (span - lidTopIn - farTopIn) * 0.45));

    const steps = 5;
    const arc = (center: Pt, startAngle: number, endAngle: number): Pt[] => {
        const pts: Pt[] = [];
        for (let i = 0; i <= steps; i++) {
            const ang = startAngle + ((endAngle - startAngle) * i) / steps;
            pts.push(add(add(center, scale(u, Math.cos(ang) * r)), scale(out, Math.sin(ang) * r)));
        }
        return pts;
    };

    if (lidAtA) {
        const pNotch = add(add(a, scale(out, notchH)), scale(u, notchIn));
        const pLidTop = add(add(a, scale(out, height)), scale(u, lidTopIn));
        const pFarTop = sub(add(b, scale(out, height)), scale(u, farTopIn));
        const cFar = sub(pFarTop, scale(out, r));
        const pStep2 = sub(add(b, scale(out, stepH + stepDiag)), scale(u, stepDiag));
        const pStep1 = sub(add(b, scale(out, stepH)), scale(u, lean));
        return [a, pNotch, pLidTop, ...arc(cFar, Math.PI / 2, 0), pStep2, pStep1, b];
    }

    const pStep1 = add(add(a, scale(out, stepH)), scale(u, lean));
    const pStep2 = add(add(a, scale(out, stepH + stepDiag)), scale(u, stepDiag));
    const pFarTop = add(add(a, scale(out, height)), scale(u, farTopIn));
    const cFar = sub(pFarTop, scale(out, r));
    const pLidTop = sub(add(b, scale(out, height)), scale(u, lidTopIn));
    const pNotch = sub(add(b, scale(out, notchH)), scale(u, notchIn));
    return [a, pStep1, pStep2, ...arc(cFar, Math.PI, Math.PI / 2), pLidTop, pNotch, b];
}

export const UP = pt(0, -1);
export const DOWN = pt(0, 1);
export const LEFT = pt(-1, 0);
export const RIGHT = pt(1, 0);

export const hinge = (a: Pt, b: Pt) => ({ a, b });

/**
 * A polyline with its corner `at` (an index into `points`) rounded off by a circular fillet of
 * radius `r` (shrunk to fit the two edges), as `segments` straight pieces.
 */
export function fillet(points: Pt[], at: number, r: number, segments = 4, share = 0.45): Pt[] {
    const p = points[at];
    const a = points[at - 1];
    const b = points[at + 1];
    const ua = { x: a.x - p.x, y: a.y - p.y };
    const ub = { x: b.x - p.x, y: b.y - p.y };
    const la = Math.hypot(ua.x, ua.y);
    const lb = Math.hypot(ub.x, ub.y);
    const cos = (ua.x * ub.x + ua.y * ub.y) / (la * lb);
    const angle = Math.acos(Math.max(-1, Math.min(1, cos)));
    if (r <= 0 || angle < 1e-3 || angle > Math.PI - 1e-3) return points;
    // Distance from the corner to where the arc meets each edge.
    const d = Math.min(r / Math.tan(angle / 2), la * share, lb * share);
    const rr = d * Math.tan(angle / 2);
    const s = pt(p.x + (ua.x / la) * d, p.y + (ua.y / la) * d);
    const e = pt(p.x + (ub.x / lb) * d, p.y + (ub.y / lb) * d);
    const bis = { x: ua.x / la + ub.x / lb, y: ua.y / la + ub.y / lb };
    const bl = Math.hypot(bis.x, bis.y);
    const c = pt(p.x + (bis.x / bl) * (rr / Math.sin(angle / 2)), p.y + (bis.y / bl) * (rr / Math.sin(angle / 2)));
    const a0 = Math.atan2(s.y - c.y, s.x - c.x);
    let sweep = Math.atan2(e.y - c.y, e.x - c.x) - a0;
    if (sweep > Math.PI) sweep -= 2 * Math.PI;
    if (sweep < -Math.PI) sweep += 2 * Math.PI;
    const arc = Array.from({ length: segments + 1 }, (_, i) =>
        pt(c.x + rr * Math.cos(a0 + (sweep * i) / segments), c.y + rr * Math.sin(a0 + (sweep * i) / segments)),
    );
    return [...points.slice(0, at), ...arc, ...points.slice(at + 1)];
}

/**
 * Pacdora's auto lock bottom box (read off a 120.6 × 60.6 × 161.6 mm sheet): its top closure and
 * glue flap differ from the shared tuck end ones. Ratios are of the box's width W, sizes in mm.
 */
export const AUTO_LOCK_TOP = {
    /** Glue flap width (share of W, 8–16 mm). */
    glue: 16 / 60.6,
    /** Lean of the glue flap's top edge (deg). */
    glueLean: 15,
    /** Radius of the glue flap's rounded foot, as a share of its width. */
    glueFootRadius: 21 / 16,
    /** The glue crease stops this far above the bottom crease. */
    glueFoot: 0.2,
    /** Tuck reach from its crease (share of W, 8–15 mm). */
    tuck: 15 / 60.6,
    /** Tuck corner radius. */
    radius: 8,
    /** Lid shoulder width at the tuck crease. */
    shoulder: 8,
    /** The tuck crease sits this far below the lid's top edge (the shoulder cut). */
    drop: 0.75,
    /** The shoulder nick runs on this far past the tuck crease. */
    nick: 0.5,
    /** Dust flap height (share of W, at most 0.45 L). */
    dust: 38 / 60.6,
    /** The lid's crease is this far above the other walls' tops. */
    lidRaise: 0.5,
    /** The last side wall (at the glue joint) is this much narrower. */
    side2Trim: 0.5,
    /** Dust flap: its far end's gap to the wall corner, and its lid end's stand-off. */
    dustGap: 0.3,
    dustRelief: 1.07,
} as const;

/**
 * Pacdora auto lock glue flap on the back's left edge (x = 0), `width` wide: its top edge leans
 * in at 15°, its foot is a large round tangent to its free edge, ending just above the bottom crease.
 */
export function autoLockGlueFlap(width: number, D: number, lean: number = AUTO_LOCK_TOP.glueLean, footRadius?: number): Pt[] {
    const top = width * Math.tan((lean * Math.PI) / 180);
    const end = D - AUTO_LOCK_TOP.glueFoot;
    const R = footRadius ?? width * AUTO_LOCK_TOP.glueFootRadius;
    const rise = Math.sqrt(R * R - (R - width) * (R - width));
    const cy = end - rise;
    if (cy < top + 2) return [pt(0, 0), pt(-width, top), pt(-width, D - top), pt(0, D)];
    const centre = pt(-width + R, cy);
    const endAngle = Math.atan2(rise, width - R);
    return [pt(0, 0), pt(-width, top), ...arcPoints(centre, R, Math.PI, endAngle, 8)];
}

/**
 * A dust flap's own sizes (mm, `angle` in degrees). Far end: its `gap` to the wall corner, straight `foot`,
 * `shoulder` (across, up), then the taper into a round of `radius`. Lid end: `standOff` along the
 * crease, then up to `lidFoot` (in from the corner, up) and on to `lidTop` in from it at the free edge.
 */
export type DustShape = {
    angle: number;
    radius: number;
    gap: number;
    foot: number;
    shoulder: Pt;
    lidFoot: Pt;
    lidTop: number;
    standOff: number;
};

/**
 * The round relief in the corner between a lid and the dust flap next to it, a circle of radius `r`
 * touching the lid's side at its crease, `rise` above the dust flap's. `standOff`: where the dust
 * flap's crease starts past it. `dip`: its bite into the side wall, from the corner inwards (x) and
 * down (y); none when it is too shallow to cut.
 */
export function cornerRelief(r: number, rise: number): { standOff: number; dip: Pt[] } {
    if (r <= rise) return { standOff: r, dip: [] };
    const half = Math.sqrt(r * r - rise * rise);
    const from = Math.atan2(rise, -half);
    const to = Math.atan2(rise, half);
    const dip = r - rise < 0.3 ? [] : arcPoints(pt(r, -rise), r, from, to, 8);
    return { standOff: r + half, dip };
}

/**
 * Pacdora auto lock dust flap hinged on a→b (the side wall's top), `height` tall towards `out`.
 * Lid end: a 45° relief then a near-upright edge to a sharp top corner 4.5 mm in. Far end: 6 mm
 * straight up 0.3 mm in from the corner, a 45° shoulder, then a 13° taper into a 9 mm round.
 * `standOff`: the lid end starts 1.07 mm in from the corner (when the lid's wall is next to it).
 * `shape`: the flap's own sizes instead.
 */
export function autoLockDustFlap(
    a: Pt,
    b: Pt,
    out: Pt,
    height: number,
    lidAtA: boolean,
    standOff: boolean,
    shape?: DustShape,
    measuredRelief?: { radius: number; rise: number },
): Pt[] {
    const w = distance(a, b);
    const u = scale(sub(b, a), 1 / w);
    // Small features shrink on a small flap.
    const k = Math.min(1, height / 14, w / 20);
    const relief = !standOff ? 0 : shape ? shape.standOff : AUTO_LOCK_TOP.dustRelief * k;
    const gap = shape?.gap ?? AUTO_LOCK_TOP.dustGap;
    const foot = shape?.foot ?? 6 * k;
    const shoulder = shape ? pt(gap + shape.shoulder.x, foot + shape.shoulder.y) : pt((gap + 3) * k, 9 * k);
    const lidFoot = shape?.lidFoot ?? pt(3.5 * k, 3.5 * k);
    const topIn = shape ? shoulder.x + Math.max(0, height - shoulder.y) * Math.tan((shape.angle * Math.PI) / 180) : 10 * k;
    // Join the measured lid relief to the sloped dust edge at a true tangent.
    let tangent: Pt[] = [];
    if (measuredRelief && standOff) {
        const { radius, rise } = measuredRelief;
        const a = Math.asin(rise / radius);
        const x = lidFoot.x - radius, y = rise - lidFoot.y;
        const b = Math.atan2(y, x) + Math.acos(radius / Math.hypot(x, y));
        tangent = arcPoints(pt(radius, rise), radius, -a, -b, 15).slice(1);
    }
    // Laid out with the lid end at u = 0 (v up from the crease).
    const local: Pt[] = [
        pt(relief, 0),
        ...tangent,
        lidFoot,
        pt(shape?.lidTop ?? 4.5 * k, height),
        pt(w - topIn, height),
        pt(w - shoulder.x, shoulder.y),
        pt(w - gap, foot),
        pt(w - gap, 0),
    ];
    const rounded = fillet(local, 3 + tangent.length, shape ? shape.radius : Math.min(9 * k, height * 0.3), shape ? (measuredRelief ? 40 : 8) : undefined);
    const placed = rounded.map((q) => add(add(a, scale(u, lidAtA ? q.x : w - q.x)), scale(out, q.y)));
    // Mirroring flips the winding: keep it as laid out.
    return lidAtA ? placed : placed.reverse();
}

/** The auto lock bottom's own sizes, off the same Pacdora sheet (autoLockBottom in options.ts). */
export const AUTO_LOCK = {
    /** Gap (mm) between a flap's side and the wall corner. */
    gap: 0.4,
    /** Reach of the long flaps' deep half, as a share of W. */
    deep: 48.3 / 60.6,
    /** Corner relief: a 45° V cut this far (mm) in from the corner. */
    notch: 5.46,
    /** The glue tab's side runs this far (mm) in from the wall corner. */
    tabEdge: 2,
    /** Fillet radius (mm) at the tab's foot and the hook. */
    r: 4,
    /** The hook's step below the W/2 line (mm), before its 45° chamfer. */
    step: 4,
    /** Lean of the long flap's free side (deg). */
    lean: 5,
    /** Lean of the side flap's edge next to the previous long wall (deg). */
    sideLean: 20,
} as const;
