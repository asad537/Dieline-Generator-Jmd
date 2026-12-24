import { Vector3 } from 'three';
import type { BoxParams, Panel } from '../../types/design';
import { toMm } from '../dieline/geometry';
import { withoutBurgerHooks } from './burgerClips';
import { bendingPanels, foldShape } from './foldShape';
import { buildFoldTree, type FoldNode } from './foldTree';
import { tessellate, tightBendMesh, type Tessellation } from './tessellate';

/**
 * Checks a folding animation for panels passing through each other, the way a real sheet of
 * board never can. Panels are flat polygons on the fold plane (zero thickness).
 *
 * Two kinds of clash:
 * - pierce: at one frame, an edge of one panel crosses the inside of another. Two flat plates
 *   that intersect do so along a segment whose ends lie on their edges, so testing every edge
 *   against every other panel finds every such frame.
 * - tunnel: between two frames, a corner of one panel jumps from one side of another panel to
 *   the other while over its inside (a flap swinging through a wall faster than the frames).
 *
 * Panels that only touch (a flap resting on a wall, corners meeting at a shared point, flaps a
 * fraction of a degree off coplanar, a lock tab through its slot) are not clashes: the crossing
 * must be more than `planeTol` off the plane on both sides, more than `insideMargin` inside the
 * other panel's outline and not inside one of its holes.
 */
export type FoldClash = { a: string; b: string; progress: number; depth: number; kind: 'pierce' | 'tunnel' };

export type ClashOptions = {
    /** How far (mm) a crossing must reach past the other panel's plane on both sides. */
    planeTol?: number;
    /** How far (mm) inside the other panel's outline the crossing must be. */
    insideMargin?: number;
};

type Flat = { x: number; y: number }[];

type Plate = {
    id: string;
    root: string;
    points: Vector3[];
    centre: Vector3;
    normal: Vector3;
    /** In-plane axes for 2D point-in-polygon tests. */
    u: Vector3;
    v: Vector3;
    flat: Flat;
    holes: Flat[];
    /** Axis-aligned bounds: min x, y, z, max x, y, z. */
    box: number[];
};

function boundsOf(points: Vector3[]): number[] {
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (const p of points) {
        b[0] = Math.min(b[0], p.x);
        b[1] = Math.min(b[1], p.y);
        b[2] = Math.min(b[2], p.z);
        b[3] = Math.max(b[3], p.x);
        b[4] = Math.max(b[4], p.y);
        b[5] = Math.max(b[5], p.z);
    }
    return b;
}

/** Whether two bounds (each optionally grown to cover a second one) come within `tol`. */
function overlaps(a: number[], b: number[], tol: number, a2?: number[], b2?: number[]): boolean {
    for (let k = 0; k < 3; k++) {
        const aMin = a2 ? Math.min(a[k], a2[k]) : a[k];
        const aMax = a2 ? Math.max(a[k + 3], a2[k + 3]) : a[k + 3];
        const bMin = b2 ? Math.min(b[k], b2[k]) : b[k];
        const bMax = b2 ? Math.max(b[k + 3], b2[k + 3]) : b[k + 3];
        if (aMin - tol > bMax || bMin - tol > aMax) return false;
    }
    return true;
}

function makePlate(id: string, root: string, points: Vector3[], holes: Vector3[][]): Plate | null {
    const normal = new Vector3();
    // Newell's method: robust for any simple polygon, convex or not.
    for (let i = 0; i < points.length; i++) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        normal.x += (a.y - b.y) * (a.z + b.z);
        normal.y += (a.z - b.z) * (a.x + b.x);
        normal.z += (a.x - b.x) * (a.y + b.y);
    }
    if (normal.lengthSq() < 1e-9) return null;
    normal.normalize();
    const centre = points.reduce((s, p) => s.add(p), new Vector3()).divideScalar(points.length);
    const u = points[1].clone().sub(points[0]);
    u.sub(normal.clone().multiplyScalar(u.dot(normal)));
    if (u.lengthSq() < 1e-9) return null;
    u.normalize();
    const v = normal.clone().cross(u);
    const project = (p: Vector3) => {
        const d = p.clone().sub(centre);
        return { x: d.dot(u), y: d.dot(v) };
    };
    return { id, root, points, centre, normal, u, v, flat: points.map(project), holes: holes.map((h) => h.map(project)), box: boundsOf(points) };
}

/** Distance from (x, y) to the polygon outline when inside, or -1 when outside. */
function insideDepth(poly: Flat, x: number, y: number): number {
    let inside = false;
    let best = Infinity;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a = poly[i];
        const b = poly[j];
        if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len2 = dx * dx + dy * dy;
        const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / len2)) : 0;
        best = Math.min(best, Math.hypot(a.x + t * dx - x, a.y + t * dy - y));
    }
    return inside ? best : -1;
}

/** How deep (mm) a world point projects inside the plate, 0 when outside it or in a hole. */
function depthIn(plate: Plate, p: Vector3): number {
    const d = p.clone().sub(plate.centre);
    const x = d.dot(plate.u);
    const y = d.dot(plate.v);
    const depth = insideDepth(plate.flat, x, y);
    if (depth <= 0) return 0;
    // Within a hole: a lock tab through its slot.
    if (plate.holes.some((h) => insideDepth(h, x, y) >= 0)) return 0;
    return depth;
}

const side = (plate: Plate, p: Vector3) => p.clone().sub(plate.centre).dot(plate.normal);

/** Deepest point (mm inside `target`) where an edge of `source` pierces `target`, or 0. */
function pierceDepth(source: Plate, target: Plate, planeTol: number, insideMargin: number): number {
    let deepest = 0;
    const pts = source.points;
    for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        const da = side(target, a);
        const db = side(target, b);
        if (!((da > planeTol && db < -planeTol) || (da < -planeTol && db > planeTol))) continue;
        const depth = depthIn(target, a.clone().lerp(b, da / (da - db)));
        if (depth > insideMargin) deepest = Math.max(deepest, depth);
    }
    return deepest;
}

/** Deepest corner of `source` that jumps through `target` between two frames, or 0. */
function tunnelDepth(before: [Plate, Plate], after: [Plate, Plate], planeTol: number, insideMargin: number): number {
    const [s0, t0] = before;
    const [s1, t1] = after;
    let deepest = 0;
    for (let i = 0; i < s0.points.length; i++) {
        const d0 = side(t0, s0.points[i]);
        const d1 = side(t1, s1.points[i]);
        if (!((d0 > planeTol && d1 < -planeTol) || (d0 < -planeTol && d1 > planeTol))) continue;
        const depth = Math.min(depthIn(t0, s0.points[i]), depthIn(t1, s1.points[i]));
        if (depth > insideMargin) deepest = Math.max(deepest, depth);
    }
    return deepest;
}

/** Grid size (mm) bent panels are cut into for the check: an 8 mm triangle stays within planeTol of a face bent to a 35 mm radius. */
const CHECK_CELL = 8;
const checkMeshes = new WeakMap<Panel, Tessellation>();

/**
 * Every panel as flat plates at one progress: a rigid panel is one plate (with its holes); a
 * bending one (foldShape.ts) is cut into small triangles that follow its surface.
 */
function plates(panels: Panel[], roots: FoldNode[], progress: number): Map<string, Slot[]> {
    const shape = foldShape(panels, progress, roots);
    const bending = bendingPanels(panels);
    const rootOf = new Map<string, string>();
    const walk = (node: FoldNode, root: string) => {
        rootOf.set(node.panel.id, root);
        node.children.forEach((c) => walk(c, root));
    };
    roots.forEach((r) => walk(r, r.panel.id));
    const out = new Map<string, Slot[]>();
    for (const panel of panels) {
        if (!rootOf.has(panel.id)) continue;
        const root = rootOf.get(panel.id)!;
        const place = (pts: { x: number; y: number }[]) => pts.map((p) => shape.place(panel.id, p).point);
        if (!bending.has(panel.id)) {
            const plate = makePlate(panel.id, root, place(panel.polygon), (panel.holes ?? []).map(place));
            out.set(panel.id, [plate]);
            continue;
        }
        let mesh = checkMeshes.get(panel);
        if (!mesh) {
            mesh = tightBendMesh(panel) ?? tessellate(panel.polygon, panel.holes, CHECK_CELL);
            checkMeshes.set(panel, mesh);
        }
        const world = place(mesh.points);
        const list: Slot[] = [];
        for (let t = 0; t < mesh.triangles.length; t += 3) {
            list.push(makePlate(panel.id, root, [world[mesh.triangles[t]], world[mesh.triangles[t + 1]], world[mesh.triangles[t + 2]]], []));
        }
        out.set(panel.id, list);
    }
    return out;
}

/** A plate, or null where a triangle is degenerate in this frame (slots line up frame to frame). */
type Slot = Plate | null;

const near = (a: Plate, b: Plate, tol: number) => overlaps(a.box, b.box, tol);

/** Bounds of all of a panel's plates. */
function slotsBounds(slots: Slot[]): number[] {
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (const p of slots) {
        if (!p) continue;
        for (let k = 0; k < 3; k++) {
            b[k] = Math.min(b[k], p.box[k]);
            b[k + 3] = Math.max(b[k + 3], p.box[k + 3]);
        }
    }
    return b;
}

/** Deepest pierce between any plate of one panel and any of another. */
function panelPierce(as: Slot[], bs: Slot[], planeTol: number, insideMargin: number): number {
    let deepest = 0;
    if (!overlaps(slotsBounds(as), slotsBounds(bs), planeTol)) return 0;
    for (const a of as) {
        for (const b of bs) {
            if (!a || !b || !near(a, b, planeTol)) continue;
            deepest = Math.max(deepest, pierceDepth(a, b, planeTol, insideMargin), pierceDepth(b, a, planeTol, insideMargin));
        }
    }
    return deepest;
}

/** Deepest tunnel between the plates of two panels from one frame to the next (plates match by index). */
function panelTunnel(before: [Slot[], Slot[]], after: [Slot[], Slot[]], planeTol: number, insideMargin: number): number {
    const [a0, b0] = before;
    const [a1, b1] = after;
    let deepest = 0;
    if (!overlaps(slotsBounds(a0), slotsBounds(b0), planeTol, slotsBounds(a1), slotsBounds(b1))) return 0;
    for (let i = 0; i < Math.min(a0.length, a1.length); i++) {
        for (let j = 0; j < Math.min(b0.length, b1.length); j++) {
            const [pa, qa, pb, qb] = [a0[i], a1[i], b0[j], b1[j]];
            if (!pa || !qa || !pb || !qb) continue;
            if (!overlaps(pa.box, pb.box, planeTol, qa.box, qb.box)) continue;
            deepest = Math.max(
                deepest,
                tunnelDepth([pa, pb], [qa, qb], planeTol, insideMargin),
                tunnelDepth([pb, pa], [qb, qa], planeTol, insideMargin),
            );
        }
    }
    return deepest;
}

/**
 * Pairs that can clash. Panels joined by a hinge are skipped (they meet along the crease by
 * design), and so are panels of separate parts (rigid lid and base fold apart and are assembled
 * afterwards).
 */
function candidatePairs(panels: Panel[], roots: FoldNode[]): [string, string][] {
    const rootOf = new Map<string, string>();
    const walk = (node: FoldNode, root: string) => {
        rootOf.set(node.panel.id, root);
        node.children.forEach((c) => walk(c, root));
    };
    roots.forEach((r) => walk(r, r.panel.id));
    const parent = new Map(panels.map((p) => [p.id, p.parentId]));
    // Gable snap-lock folds side flaps first, then flexes bottom-back, bottom-front and
    // bottom-front-tab together so the tab slips into the notch in mid-air.
    // Gable snap-lock flexes bottom-back, side flaps, bottom-front and its tab past 90° and snaps back together.
    const isGableSnapLock = panels.some((p) => p.id.startsWith('top-gable-'));
    const isSnapLockFlexPair = (a: string, b: string) =>
        isGableSnapLock && a.startsWith('bottom-') && b.startsWith('bottom-');
    // Pacdora gable top: roof & handle close first, then top-gable-1/2 hook over the handle ears at the end.
    const gableArchStart = panels.find((p) => p.id === 'top-gable-1')?.foldStage?.[0];
    const roofStart = panels.find((p) => p.id === 'top-back')?.foldStage?.[0];
    const isGableEndHook = gableArchStart !== undefined && roofStart !== undefined && gableArchStart > roofStart;
    const isGableHookPair = (a: string, b: string) => {
        if (!isGableEndHook) return false;
        const arch = a.startsWith('top-gable-') ? a : b.startsWith('top-gable-') ? b : null;
        const other = arch === a ? b : a;
        return arch !== null && (other === 'top-back' || other === 'top-front' || other === 'handle-back' || other === 'handle-front');
    };
    // Pacdora carry-handle tray: slotted side gable flaps lock around the handle ears/roof shoulders.
    const isTrayCarryHandle = panels.some((p) => p.id === 'back-ear-left') && panels.some((p) => p.id === 'left-flap');
    const isCarryHandleLockPair = (a: string, b: string) => {
        if (!isTrayCarryHandle) return false;
        const flap = a === 'left-flap' || a === 'right-flap' ? a : b === 'left-flap' || b === 'right-flap' ? b : null;
        const other = flap === a ? b : a;
        return flap !== null && (other === 'top-back' || other === 'top-front' || other === 'handle-back' || other === 'handle-front');
    };
    // Popcorn box: like the snap lock cartons, the tongue and the side flaps' tabs snap through the
    // front flap's notch, where real board flexes. Only those ends may touch each other and the flap.
    const isPopcornLock = panels.some((p) => p.id === 'bottom-back-tab');
    const isNotchPart = (id: string) => id === 'bottom-front' || /^bottom-(left|right|back)-tab$/.test(id);
    const isNotchTabPair = (a: string, b: string) => isPopcornLock && isNotchPart(a) && isNotchPart(b);
    // The roofing cord box has the same bottom, its flaps named as a tuck carton's.
    const isCordLock = panels.some((p) => p.id === 'bottom-side-1-tab');
    const isCordNotchPart = (id: string) => id === 'bottom-back' || /^bottom-(side-1|side-2|front)-tab$/.test(id);
    const isCordTabPair = (a: string, b: string) => isCordLock && isCordNotchPart(a) && isCordNotchPart(b);
    // The box with a locking lid: each tab is pushed in through its slit, whose corner of board gives way.
    const isSlitLock = panels.some((p) => /^(lid-)?lock-left-back$/.test(p.id));
    const slitOf = (id: string) => /^(?:lid-)?tab-(back|front)-(left|right)$/.exec(id);
    const isSlitTabPair = (a: string, b: string) => {
        const tab = isSlitLock && (slitOf(a) ?? slitOf(b));
        if (!tab) return false;
        const other = (slitOf(a) ? b : a).replace('lid-', '');
        return other === `side-${tab[2]}` || other === `lock-${tab[2]}-${tab[1]}`;
    };
    // Barbie favor box: the auto-lock bottom's notched front, necked back and diagonal side
    // flaps snap past each other as they swing in together; the board flexes at the steps.
    const isBarbieBottom = panels.some((p) => p.id === 'handle-front') && panels.some((p) => p.id === 'top-side-1');
    const isBarbieBottomPair = (a: string, b: string) =>
        isBarbieBottom && a.startsWith('bottom-') && b.startsWith('bottom-');
    // The cake box: the slots in its ends are pushed over the knobs of its handles, where the board gives way.
    const isKnobPair = (a: string, b: string) => [[a, b], [b, a]].some(([end, handle]) => /^end-[12]$/.test(end) && /^(back|front)-handle$/.test(handle));
    const pairs: [string, string][] = [];
    for (let i = 0; i < panels.length; i++) {
        for (let j = i + 1; j < panels.length; j++) {
            const a = panels[i].id;
            const b = panels[j].id;
            if (rootOf.get(a) !== rootOf.get(b)) continue;
            if (parent.get(a) === b || parent.get(b) === a) continue;
            if (isSnapLockFlexPair(a, b) || isBarbieBottomPair(a, b) || isGableHookPair(a, b) || isCarryHandleLockPair(a, b) || isNotchTabPair(a, b) || isCordTabPair(a, b) || isSlitTabPair(a, b) || isKnobPair(a, b)) continue;
            pairs.push([a, b]);
        }
    }
    return pairs;
}

/**
 * How far into each other panels may go on a box made to rub: the easy flip top box's tuck strips are a board
 * wider than the box at each end, so that they hold between the end flaps, and its hooks lie a board below the top.
 */
export function rubbing(params: Pick<BoxParams, 'style' | 'thickness' | 'unit'>): ClashOptions {
    if (params.style !== 'flip-top-easy') return {};
    const room = 2.1 * toMm(params.thickness, params.unit);
    return { planeTol: room + 0.1, insideMargin: room + 1.5 };
}

/** Every clash between two panels at one fold progress (pierce only: one frame has no motion). */
export function clashesAt(sheet: Panel[], progress: number, options: ClashOptions = {}): FoldClash[] {
    const panels = withoutBurgerHooks(sheet);
    const planeTol = options.planeTol ?? 0.5;
    const insideMargin = options.insideMargin ?? 1.5;
    const roots = buildFoldTree(panels);
    const frame = plates(panels, roots, progress);
    const out: FoldClash[] = [];
    for (const [ia, ib] of candidatePairs(panels, roots)) {
        const a = frame.get(ia);
        const b = frame.get(ib);
        if (!a || !b) continue;
        const depth = panelPierce(a, b, planeTol, insideMargin);
        if (depth > 0) out.push({ a: ia, b: ib, progress, depth, kind: 'pierce' });
    }
    return out;
}

/** Clashes over the whole open / close animation, sampled every `step` of progress. */
export function foldClashes(sheet: Panel[], step = 0.01, options: ClashOptions = {}): FoldClash[] {
    const panels = withoutBurgerHooks(sheet);
    const planeTol = options.planeTol ?? 0.5;
    const insideMargin = options.insideMargin ?? 1.5;
    const roots = buildFoldTree(panels);
    const pairs = candidatePairs(panels, roots);
    const out: FoldClash[] = [];
    let previous: Map<string, Slot[]> | null = null;
    const steps = Math.round(1 / step);
    for (let i = 0; i <= steps; i++) {
        const progress = Math.min(1, i * step);
        const frame = plates(panels, roots, progress);
        for (const [ia, ib] of pairs) {
            const a = frame.get(ia);
            const b = frame.get(ib);
            if (!a || !b) continue;
            const pierce = panelPierce(a, b, planeTol, insideMargin);
            if (pierce > 0) out.push({ a: ia, b: ib, progress, depth: pierce, kind: 'pierce' });
            const pa = previous?.get(ia);
            const pb = previous?.get(ib);
            if (!pa || !pb) continue;
            const tunnel = panelTunnel([pa, pb], [a, b], planeTol, insideMargin);
            if (tunnel > 0) out.push({ a: ia, b: ib, progress, depth: tunnel, kind: 'tunnel' });
        }
        previous = frame;
    }
    return out;
}

/** One line per clashing pair: its first and last progress and how deep it went. */
export function summariseClashes(clashes: FoldClash[]): string[] {
    const pairs = new Map<string, { from: number; to: number; depth: number }>();
    for (const c of clashes) {
        const key = `${c.a} × ${c.b} (${c.kind})`;
        const s = pairs.get(key);
        if (!s) pairs.set(key, { from: c.progress, to: c.progress, depth: c.depth });
        else {
            s.from = Math.min(s.from, c.progress);
            s.to = Math.max(s.to, c.progress);
            s.depth = Math.max(s.depth, c.depth);
        }
    }
    return [...pairs].map(([k, s]) => `${k} @ ${s.from.toFixed(2)}–${s.to.toFixed(2)} (${s.depth.toFixed(1)} mm)`);
}
