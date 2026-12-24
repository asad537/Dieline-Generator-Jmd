import type { BottomStyle, FoldCurvePoint, Panel, Pt } from '../../../types/design';
import { bounds, pt, rect, signedArea } from '../geometry';
import {
    AUTO_LOCK,
    clamp,
    DOWN,
    fillet,
    hinge,
    pacdoraDustFlap,
    pacdoraLidPolygon,
    pacdoraTuckFlap,
    TUCK_DROP,
    TUCK_INSET,
    TUCK_NICK,
    tuckShoulderSlits,
} from './parts';
export { fillet } from './parts';

/* ------------------------------------------------------------------ hole shapes */

/** Polygon approximating a circle (paths only use straight lines). */
export function circle(cx: number, cy: number, r: number, segments = 32): Pt[] {
    return Array.from({ length: segments }, (_, i) => {
        const a = (i / segments) * Math.PI * 2;
        return pt(cx + r * Math.cos(a), cy + r * Math.sin(a));
    });
}

/** Rectangle with rounded corners (each corner a few straight segments). */
export function roundedRect(x: number, y: number, w: number, h: number, r: number, steps = 4): Pt[] {
    const rr = Math.max(0, Math.min(r, w / 2, h / 2));
    if (rr === 0) return rect(x, y, w, h);
    const corners: [number, number, number][] = [
        [x + w - rr, y + rr, -90],
        [x + w - rr, y + h - rr, 0],
        [x + rr, y + h - rr, 90],
        [x + rr, y + rr, 180],
    ];
    const out: Pt[] = [];
    for (const [cx, cy, start] of corners) {
        for (let i = 0; i <= steps; i++) {
            const a = ((start + (90 * i) / steps) * Math.PI) / 180;
            out.push(pt(cx + rr * Math.cos(a), cy + rr * Math.sin(a)));
        }
    }
    return out;
}

/** Stadium shape (handle holes, euro slots), centred on (cx, cy). */
export function slot(cx: number, cy: number, w: number, h: number): Pt[] {
    return roundedRect(cx - w / 2, cy - h / 2, w, h, h / 2, 6);
}

/* ----------------------------------------------------------------------- window */

/**
 * A window inset from the panel's bounding box (20 % margins, at least 8 mm). Returns null when
 * the panel is too small to keep a usable frame around the window.
 */
export function windowHole(polygon: Pt[]): Pt[] | null {
    const b = bounds([polygon]);
    const mx = Math.max(8, b.width * 0.2);
    const my = Math.max(8, b.height * 0.2);
    const w = b.width - 2 * mx;
    const h = b.height - 2 * my;
    if (w < 15 || h < 15) return null;
    return roundedRect(b.minX + mx, b.minY + my, w, h, Math.min(6, w / 6, h / 6));
}

/** Adds a window to one panel when `enabled`. */
export function withWindow(panels: Panel[], panelId: string | undefined, enabled: boolean | undefined): Panel[] {
    if (!enabled || !panelId) return panels;
    return panels.map((p) => {
        if (p.id !== panelId) return p;
        const hole = windowHole(p.polygon);
        return hole ? { ...p, holes: [...(p.holes ?? []), hole] } : p;
    });
}

/* -------------------------------------------------------------- bottom closures */

/**
 * The four walls of a carton laid out in a row (back, side 1, front, side 2), each with its left
 * x. Long walls are L wide, side walls W wide, and their bottom edge is at y = D.
 */
export type WallRow = { back: number; side1: number; front: number; side2: number };

/**
 * Bottom closure panels hanging off the walls' bottom edge. 'tuck' puts the lid on `lidOn`;
 * the snap lock and auto lock styles use a flap on every wall. Parent ids: 'back', 'side-1',
 * 'front', 'side-2'.
 */
export function bottomPanels(
    kind: BottomStyle,
    x: WallRow,
    L: number,
    W: number,
    D: number,
    t: number,
    lidOn: 'back' | 'front',
    side2W = W,
    snapLockTabMax = 25,
    tuckShape?: TuckShape,
    autoShape?: AutoLockShape,
    snapLockShortSides = false,
    snapLockSideStep?: number,
    snapLockSideRadius?: number,
    tuckReach?: number,
    buttonhole = false,
    partyFavor = false,
    snapLastWall?: number,
): Panel[] {
    if (kind === 'snap-lock') return snapLockBottom(x, L, W, D, t, snapLockTabMax, snapLockShortSides, snapLockSideStep, snapLockSideRadius, buttonhole ? side2W : undefined, partyFavor ? side2W : undefined, snapLastWall);
    if (kind === 'auto-lock') return autoLockBottom(x, L, W, D, side2W, autoShape);
    return tuckBottom(x, L, W, D, lidOn, tuckShape, tuckReach);
}

/** A tuck flap of set sizes (mm): how far it reaches past its crease, its corners and the lock cut at each end. */
export type TuckShape = {
    reach: number;
    radius: number;
    shoulder: number;
    drop: number;
    nick: number;
    inset: number;
    lean: number;
    slitRadius: number;
    /** How far the lid's crease is past the other walls' ends. */
    raise: number;
    capSteps?: number;
};

/** The auto lock bottom's sizes (mm, degrees) when they are set; as AUTO_LOCK otherwise. */
export type AutoLockShape = {
    /** How far the hooked half reaches past the middle of the box. */
    hook: number;
    hookRadius: number;
    step: number;
    lean: number;
    gap: number;
    tabEdge: number;
    tabRadius: number;
    sideLean: number;
    notch: number;
    /** Pacdora 106010 DXF offsets (crease/tab/minor-flap insets). */
    exact106010?: boolean;
    /** 106010 bottom-corner relief arc: radius, centre below the bottom crease. */
    bottomReliefRadius?: number;
    bottomReliefCentre?: number;
    /** 106010 glue-tab crease foot shift and V-relief offset, by board. */
    creaseShift?: number;
    notchOffset?: number;
};

/** Tuck bottom: lid + tuck flap on one long wall, dust flaps on the side walls. */
function tuckBottom(x: WallRow, L: number, W: number, D: number, lidOn: 'back' | 'front', shape?: TuckShape, reachOverride?: number): Panel[] {
    // Measured from the lid's edge, which is `drop` past the crease. `reachOverride` lets the plain
    // straight tuck (Pacdora 102600) match its top tuck's constant 14.625 mm reach; see styles/tuck.ts.
    const tuck = shape ? shape.reach - shape.drop : reachOverride ?? Math.min(clamp(W * 0.25, 8, 25), D / 2);
    const radius = shape?.radius ?? Math.min(11, tuck * 0.7);
    const drop = shape?.drop ?? TUCK_DROP;
    const nick = shape?.nick ?? TUCK_NICK;
    const dust = Math.min(L * 0.45, W * 0.9);
    const xl = lidOn === 'front' ? x.front : x.back;
    const Y = D + (shape?.raise ?? 0);
    const shoulder = shape?.shoulder ?? Math.min(6, L * 0.07);
    return [
        {
            id: 'bottom-lid',
            name: 'Bottom Lid',
            polygon: pacdoraLidPolygon(pt(xl, Y), pt(xl + L, Y), DOWN, W, shoulder, drop, shape?.slitRadius),
            hinge: hinge(pt(xl, Y), pt(xl + L, Y)),
            parentId: lidOn,
            foldAngle: 90,
            side: 'outside',
            slits: tuckShoulderSlits(pt(xl, Y + W), pt(xl + L, Y + W), DOWN, shoulder, drop, nick, shape?.slitRadius),
        },
        {
            id: 'bottom-tuck',
            name: 'Bottom Tuck',
            polygon: pacdoraTuckFlap(pt(xl, Y + W), pt(xl + L, Y + W), DOWN, tuck, radius, shape?.inset ?? TUCK_INSET, shoulder, drop, shape?.lean, shape?.slitRadius, shape?.capSteps),
            hinge: hinge(pt(xl + shoulder, Y + W - drop), pt(xl + L - shoulder, Y + W - drop)),
            parentId: 'bottom-lid',
            foldAngle: 90,
            side: 'inside',
        },
        ...(['1', '2'] as const).map((n): Panel => {
            const xs = n === '1' ? x.side1 : x.side2;
            const lidAtA = (lidOn === 'back' && n === '1') || (lidOn === 'front' && n === '2');
            return {
                id: `bottom-dust-${n}`,
                name: `Bottom Dust Flap ${n}`,
                polygon: pacdoraDustFlap(pt(xs, D), pt(xs + W, D), DOWN, dust, lidAtA),
                hinge: hinge(pt(xs, D), pt(xs + W, D)),
                parentId: `side-${n}`,
                foldAngle: 92,
                side: 'inside',
            };
        }),
    ];
}

/**
 * 1-2-3 snap lock bottom: the side flaps fold in first, the back flap's tongue reaches past
 * the middle and locks into a slot in the front flap.
 */

/** Convert a slider position into the eased stage position used by panel fold curves. */
export const smoothAt = (start: number, end: number, p: number) => {
    const t = clamp((p - start) / (end - start), 0, 1);
    return Math.round(t * t * (3 - 2 * t) * 10000) / 10000;
};

/**
 * Snap lock ("1-2-3") bottom, laid out the way the industry (Pacdora 102010) draws it:
 *
 *   back  (opposite the lid's tuck): a full-width flap W/2 + tab deep with a notch W wide and
 *         `tab` deep cut out of its middle;
 *   front (`lidOn`'s opposite… the receiving wall): a trapezoid whose sides run at 45° from the
 *         corners to half the width, carrying a centred tab that reaches into the back flap's notch;
 *   sides: each a straight edge on the front-wall side and a 45° edge on the back-wall side, down
 *         to half the width, then a small tab.
 *
 * Closing order (Pacdora 102010's 3D model, frame by frame across 25%–75%):
 *   1. (0%–25%) vertical tube closes;
 *   2. (25%–37.5%) the notched back flap folds inward past 90° (`120°`);
 *   3. (37.5%–50%) the two side flaps fold inward over it (`120°`);
 *   4. (50%–62.5%) the front flap swings inward over them all as one piece (`120°`);
 *   5. (62.5%–75%) simultaneous lock / snap-back: all four bottom flaps swing back outward
 *      together (`120° → 90°`), settling into one flush closed bottom face (`stackLayer` keeps
 *      the back flap innermost, side flaps outside it, front flap outermost, and its tongue
 *      tucked cleanly behind the back flap with zero Z-fighting).
 */
export const SNAP_LOCK_MOTION = {
    'bottom-back': {
        foldStage: [0.25, 0.75],
        stackLayer: 2,
        stackFade: [smoothAt(0.25, 0.75, 0.64), smoothAt(0.25, 0.75, 0.74)],
        foldCurve: [
            { at: smoothAt(0.25, 0.75, 0.375), angle: 120 },
            { at: smoothAt(0.25, 0.75, 0.625), angle: 120 },
        ],
    },
    'bottom-side-1': {
        foldStage: [0.375, 0.75],
        stackLayer: 1,
        stackFade: [smoothAt(0.375, 0.75, 0.64), smoothAt(0.375, 0.75, 0.74)],
        foldCurve: [
            { at: smoothAt(0.375, 0.75, 0.5), angle: 120 },
            { at: smoothAt(0.375, 0.75, 0.625), angle: 120 },
        ],
    },
    'bottom-side-2': {
        foldStage: [0.375, 0.75],
        stackLayer: 1,
        stackFade: [smoothAt(0.375, 0.75, 0.64), smoothAt(0.375, 0.75, 0.74)],
        foldCurve: [
            { at: smoothAt(0.375, 0.75, 0.5), angle: 120 },
            { at: smoothAt(0.375, 0.75, 0.625), angle: 120 },
        ],
    },
    'bottom-front': {
        foldStage: [0.5, 0.75],
        stackLayer: 0,
        foldCurve: [{ at: smoothAt(0.5, 0.75, 0.625), angle: 120 }],
    },
    // Rides completely flat with bottom-front while closing inward to 120°, then fades into
    // layer 3 behind bottom-back during the synchronized 120° → 90° snap-back.
    'bottom-front-tab': {
        foldStage: [0.625, 0.75],
        stackLayer: 3,
        stackFade: [0.05, 0.55],
    },
} as const satisfies Record<string, FlapMotion>;

type FlapMotion = Pick<Panel, 'stackLayer'> & {
    foldStage: readonly [number, number];
    stackFade?: readonly [number, number];
    foldCurve?: readonly FoldCurvePoint[];
};

// On the standard long-tab snap, holding every flap at 120° drives the
// tongue through the back flap. Keep each 120° arrival, then push the
// notched back farther in than the sides to admit the front tongue.
// The four flaps release in the same order and return flush at 75%.
function snapInsertionCurve(id: string, motion: FlapMotion): FoldCurvePoint[] | undefined {
    if (!motion.foldCurve) return;
    const [start, end] = motion.foldStage;
    const key = (time: number, angle: number) => ({ at: smoothAt(start, end, time), angle });
    const arrival = { ...motion.foldCurve[0] };
    if (id === 'bottom-back') return [arrival, key(.55, 156), key(.625, 156), key(.67, 117)];
    if (id === 'bottom-front') return [arrival, key(.67, 101)];
    return [arrival, key(.625, 128), key(.67, 106)];
}

function snapLockBottom(x: WallRow, L: number, W: number, D: number, t: number, tabMax = 25, shortSides = false, sideStep = 10, sideRadius?: number, buttonholeSide2W?: number, partySide2W?: number, lastWall?: number): Panel[] {
    const buttonhole = buttonholeSide2W !== undefined;
    const side2Width = buttonholeSide2W ?? partySide2W ?? lastWall ?? W;
    const inset = t <= .5 ? .5 : t <= 1.5 ? 1 : 2;
    const partyInset = partySide2W === undefined ? undefined : t <= 1 ? .5 : Math.max(1, t - 1);
    const half = W / 2;
    const tab = clamp(W * 0.265, 4, tabMax);
    const deep = half + (buttonhole ? Math.min(19, Math.max(2, half - 1)) : tab);
    const gap = partyInset ?? (buttonhole ? inset : clamp(t * 1.25, 0.3, 1));
    const r = buttonhole ? Math.min(5, half / 4) : clamp(tab * 0.25, 0.8, 4);
    // The front flap's tab spans what the 45° sides leave of the length (L − W), within reason.
    const tabW = partyInset !== undefined ? Math.max(1, Math.min(L - 4 * gap, L * 53 / 160 - (t <= .5 ? .5 : 2 * partyInset)))
        : buttonhole ? Math.min(L - 4 * inset, 25 - (inset === .5 ? .5 : 2 * inset)) : clamp(L - 2 * half, L * 0.3, L - 2 * gap);
    const notchW = Math.min(tabW + (buttonhole ? (inset === .5 ? .5 : 1) : 2 * gap), L - 4 * gap);

    const xb = x.back;
    const xbc = xb + L / 2;
    const back: Pt[] = fillet(
        fillet(
            [
                pt(xb + L - gap, D),
                pt(xb + L - gap, D + deep),
                pt(xbc + notchW / 2, D + deep),
                pt(xbc + notchW / 2, D + half),
                pt(xbc - notchW / 2, D + half),
                pt(xbc - notchW / 2, D + deep),
                pt(xb + gap, D + deep),
                pt(xb + gap, D),
            ],
            5,
            r, buttonhole ? 40 : 4,
        ),
        2,
        r, buttonhole ? 40 : 4,
    );

    const xf = x.front;
    const xfc = xf + L / 2;
    // The front flap is a trapezoid with 45° shoulders; its rounded tongue continues into the back notch.
    // Some styles split it only to layer the lock; the gable generator merges it back into this flap.
    const front: Pt[] = [pt(xf + L - gap, D), pt(xfc + tabW / 2, D + half), pt(xfc - tabW / 2, D + half), pt(xf + gap, D)];
    const frontTab: Pt[] = fillet(
        fillet([pt(xfc + tabW / 2, D + half), pt(xfc + tabW / 2, D + deep), pt(xfc - tabW / 2, D + deep), pt(xfc - tabW / 2, D + half)], 2, r, buttonhole ? 40 : 4),
        1,
        r, buttonhole ? 40 : 4,
    );

    /** A side flap: straight edge on the front-wall side, 45° edge from the back-wall corner. */
    const sideFlap = (x0: number, frontOnLeft: boolean, w = W): Pt[] => {
        // Laid out with the front wall on the left (u across from it, v down from the crease).
        const kick = tab * 0.27;
        // The Buttonhole Pacdora lock side has a 10 mm step at the end of its 45° edge;
        // keep the foot at W/2 while retaining that stepped cut profile.
        const step = Math.min(sideStep, half);
        const end = (partyInset !== undefined ? w : W) - gap;
        const local = shortSides
            ? fillet([pt(gap, 0), pt(gap, half), pt(half, half), pt(half, half - step), pt(end, 0)], 2, sideRadius ?? r)
            : fillet([pt(gap, 0), pt(gap, deep), pt(half + kick, deep), pt(half, half), pt(w - gap, 0)], 2, r);
        const placed = local.map((q) => pt(frontOnLeft ? x0 + q.x : x0 + w - q.x, D + q.y));
        // Mirroring flips the winding; keep every flap wound like the walls.
        return signedArea(placed) < 0 ? placed.reverse() : placed;
    };

    const panels: Panel[] = [
        {
            id: 'bottom-side-1',
            name: 'Bottom Flap Side 1',
            // Side 1 sits between the back (left) and the front (right).
            polygon: sideFlap(x.side1, false),
            hinge: hinge(pt(x.side1, D), pt(x.side1 + W, D)),
            parentId: 'side-1',
            foldAngle: 90,
            side: 'inside',
        },
        {
            id: 'bottom-side-2',
            name: 'Bottom Flap Side 2',
            // Side 2 sits between the front (left) and the glue / back (right).
            polygon: sideFlap(x.side2, true, side2Width),
            hinge: hinge(pt(x.side2, D), pt(x.side2 + side2Width, D)),
            parentId: 'side-2',
            foldAngle: 90,
            side: 'inside',
        },
        {
            id: 'bottom-back',
            name: 'Bottom Flap Back (notch)',
            polygon: back,
            hinge: hinge(pt(xb, D), pt(xb + L, D)),
            parentId: 'back',
            foldAngle: 90,
            side: 'outside',
        },
        {
            id: 'bottom-front',
            name: 'Bottom Flap Front (tab)',
            polygon: front,
            hinge: hinge(pt(xf, D), pt(xf + L, D)),
            parentId: 'front',
            foldAngle: 90,
            side: 'outside',
        },
        {
            id: 'bottom-front-tab',
            name: 'Bottom Flap Front Tab',
            polygon: frontTab,
            hinge: hinge(pt(xfc - tabW / 2, D + half), pt(xfc + tabW / 2, D + half)),
            hingeKind: 'bend',
            parentId: 'bottom-front',
            faceOf: 'bottom-front',
            foldAngle: 0,
            side: 'outside',
        },
    ];
    return panels.map((p) => {
        const m: FlapMotion = SNAP_LOCK_MOTION[p.id as keyof typeof SNAP_LOCK_MOTION];
        // The narrower 102010 blank and short side tabs have their own profiles.
        const foldCurve = lastWall === undefined && !shortSides
            ? snapInsertionCurve(p.id, m)
            : m.foldCurve?.map(f => ({ ...f }));
        return {
            ...p,
            stackLayer: m.stackLayer,
            foldStage: [m.foldStage[0], m.foldStage[1]],
            ...(m.stackFade ? { stackFade: [m.stackFade[0], m.stackFade[1]] as [number, number] } : {}),
            ...(foldCurve ? { foldCurve } : {}),
        };
    });
}

/**
 * Stacking of the closed auto lock bottom: higher = further into the box. Opening the flat carton,
 * the bottom comes down from inside with the side flaps a little behind the long flaps, so they lie
 * inside them; the front long flap lies inside the back one where the hooks meet.
 */
export const AUTO_LOCK_LAYERS: Record<string, number> = {
    'bottom-side-1': 3,
    'bottom-side-2': 3,
    'bottom-front': 1,
    'bottom-front-glue-tab': 1,
    'bottom-front-hook': 1,
    'bottom-back': 0,
    'bottom-back-glue-tab': 0,
    'bottom-back-hook': 0,
};

/**
 * Auto (crash) lock bottom, drawn the way Pacdora's "auto lock bottom box" dieline draws it
 * (read off a 120.6 × 60.6 × 161.6 mm sheet). The flaps of each kind share one shape, placed
 * with the box's 180° turn symmetry, so they work for any wall row back, side 1, front, side 2
 * (glue joint between side 2 and the back):
 *
 *   long flaps (back, front): the half next to the previous wall reaches `deep` (≈ 0.8 W) and
 *     ends in a 45° chamfer that hooks at the middle; the middle runs at W/2; the end next to the
 *     following wall is a glue tab behind a 45° crease from the corner (with a V relief at the
 *     corner), its outer edge at 45° on the line the side flap's 45° edge lies on;
 *   side flaps: W/2 deep, a 20° edge next to the previous long wall, a 45° edge next to the
 *     following one.
 *
 * Each glue tab is a panel of its own on its 45° crease, glued at the factory to the side flap
 * next to it (back → side 1, front → side 2), so the bottom opens and shuts with the tube
 * (`Panel.foldLink`). Shut, the long flaps are outside and the side flaps inside, each lying on
 * the glue tab it is glued to (AUTO_LOCK_LAYERS: side 1, back, side 2, front, the order they
 * first go in, each new flap coming up from below).
 */
function autoLockBottom(x: WallRow, L: number, W: number, D: number, side2W = W, shape?: AutoLockShape): Panel[] {
    const { gap, notch, tabEdge, step } = shape ?? AUTO_LOCK;
    const half = W / 2;
    const deep = shape ? half + shape.hook : W * AUTO_LOCK.deep;
    const lean = Math.tan(((shape ?? AUTO_LOCK).lean * Math.PI) / 180);
    /** Wound like the walls whatever order the points were listed in. */
    const wound = (poly: Pt[]) => (signedArea(poly) < 0 ? [...poly].reverse() : poly);

    const majorFlap = (id: 'back' | 'front', x0: number): Panel[] => {
        // Local frame: u along the wall from its left corner, v down from the crease.
        const at = (q: Pt) => pt(x0 + q.x, D + q.y);
        // The middle of the W/2 line, kept clear of the glue tab's crease on a short wall.
        const mid = Math.min(L / 2, L - half - 2);
        const exact = shape?.exact106010;
        // 106010: the long flap's free side leaves the bottom-corner
        // relief arc at (radius, centre) and leans out from there.
        const reliefR = shape?.bottomReliefRadius ?? 0.5;
        const reliefC = shape?.bottomReliefCentre ?? 0.3;
        const footIn = exact ? reliefR + lean * (deep - reliefC) : 0.5 + lean * deep;
        const chamfer = Math.max(footIn + 2, mid - (deep - half - step));
        // The glue tab's crease: the corner's 45° bisector, from the V relief to the W/2 line.
        const c = (2 * notch + gap) / 2;
        const shift = exact ? shape?.creaseShift ?? 0 : 0;
        const notchOff = exact ? shape?.notchOffset ?? 0.1768 : 0;
        const creaseA = exact ? pt(L - gap - notch - 0.197 + notchOff, notch + 0.197 + notchOff) : pt(L - c, c);
        const creaseB = exact ? pt(L - half - 0.046 + shift, half) : pt(L - half, half);
        // The hooked deep half (down the middle, 45° out to the foot), past the W/2 line, is a panel of its own joined by a plain bend (no
        // crease, no cut): while the opened carton locks, the paper there flexes so the two long
        // flaps' hooks slide past each other (role 'hook' in `Panel.foldLink`).
        const sideAt = (v: number) => exact ? reliefR + lean * (v - reliefC) : 0.5 + ((footIn - 0.5) * (v - 0.3)) / (deep - 0.3);
        const hook: Pt[] = fillet([pt(sideAt(half), half), pt(mid, half), pt(mid, half + step), pt(chamfer, deep), pt(footIn, deep)], 2, shape?.hookRadius ?? AUTO_LOCK.r);
        // The flap without its glue tab or hook: V relief at the corner, the crease, the W/2 line
        // (the hook's bend), the free side.
        const body: Pt[] = [
            pt(L - gap, 0),
            exact ? pt(L - gap - notch - 0.197, notch + 0.197) : pt(L - gap - notch, notch),
            creaseA,
            creaseB,
            pt(mid, half),
            pt(sideAt(half), half),
            exact ? pt(reliefR, reliefC) : pt(0.5, 0.3),
            pt(gap, 0),
        ];
        // The glue tab: down its side, its foot, then its 45° edge back up to the crease.
        const tab: Pt[] = [creaseA, pt(L - tabEdge, 2 * notch + gap - tabEdge + (exact ? 0.394 : 0)), pt(L - tabEdge, deep), pt(L - (W - deep) - (exact ? 0.046 - shift : 0), deep), creaseB];
        const name = `Bottom Flap ${id === 'back' ? 'Back' : 'Front'}`;
        return [
            {
                id: `bottom-${id}`,
                name: `${name} (lock)`,
                polygon: wound(body.map(at)),
                hinge: hinge(at(pt(gap, 0)), at(pt(L - gap, 0))),
                parentId: id,
                foldAngle: 90,
                side: 'outside',
            },
            {
                id: `bottom-${id}-hook`,
                name: `${name} Hook`,
                polygon: wound(hook.map(at)),
                hinge: hinge(at(pt(sideAt(half), half)), at(pt(mid, half))),
                hingeKind: 'bend',
                parentId: `bottom-${id}`,
                faceOf: `bottom-${id}`,
                foldAngle: 0,
                side: 'outside',
            },
            {
                // Glued to the side flap next to it at the factory; shut, it lies flat in its flap.
                id: `bottom-${id}-glue-tab`,
                name: `${name} Glue Tab`,
                polygon: wound(fillet(tab, 2, shape?.tabRadius ?? AUTO_LOCK.r).map(at)),
                hinge: hinge(at(creaseA), at(creaseB)),
                parentId: `bottom-${id}`,
                faceOf: `bottom-${id}`,
                foldAngle: 0,
                side: 'outside',
            },
        ];
    };

    const minorFlap = (n: '1' | '2', x0: number, w: number): Panel => {
        // Side 2's right edge is the sheet's free edge (the glue joint): no gap there.
        const right = n === '2' ? 0 : gap;
        const steep = Math.tan(((shape ?? AUTO_LOCK).sideLean * Math.PI) / 180) * half;
        const mid = shape?.exact106010 ? half - (n === '2' ? W - w : gap) : half;
        const local: Pt[] = [pt(gap, 0), pt(gap + steep, half), pt(mid, half), pt(w - right, 0)];
        return {
            id: `bottom-side-${n}`,
            name: `Bottom Flap Side ${n}`,
            polygon: wound(local.map((q) => pt(x0 + q.x, D + q.y))),
            hinge: hinge(pt(x0 + gap, D), pt(x0 + w - right, D)),
            parentId: `side-${n}`,
            foldAngle: 90,
            side: 'inside',
        };
    };

    return [minorFlap('1', x.side1, W), minorFlap('2', x.side2, side2W), ...majorFlap('back', x.back), ...majorFlap('front', x.front)].map((p) => ({
        ...p,
        stackLayer: AUTO_LOCK_LAYERS[p.id],
    }));
}
