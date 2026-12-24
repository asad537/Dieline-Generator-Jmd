import { Matrix4, Quaternion, Vector3 } from 'three';
import type { BoxStyle, Panel, Pt } from '../../types/design';
import { centroid } from '../dieline/geometry';

/**
 * Turns flat dieline panels into a hinge tree the 3D view can fold.
 *
 * Mapping from the dieline (mm, Y down) to the 3D world (mm, Y up):
 *   dieline (x, y)  →  world (-x, 0, y)
 * The dieline is drawn as seen from the printed outside. In 3D the sheet lies on the XZ
 * plane printed side down (-Y), like a real sheet folded on a table, so seen from below
 * it must read the right way round: hence the mirrored X. Every fold lifts panels
 * upwards (+Y) and the printed side ends up outside the box.
 */
export type FoldNode = {
    panel: Panel;
    /** Hinge start point in dieline coordinates (the group's pivot). Root uses (0, 0). */
    origin: Pt;
    /** Pivot relative to the parent's pivot, in world units. */
    offset: [number, number, number];
    /** Unit hinge axis in world space, or null for the root. */
    axis: [number, number, number] | null;
    /** +1 or -1 so that a positive foldAngle always lifts the panel up (+Y). */
    sign: 1 | -1;
    /** [start, end] window in global progress (0..1) over which this panel folds. */
    stage: [number, number];
    /** Optional custom angle curve (in degrees) overriding monotonic 0..foldAngle interpolation. */
    angleDeg?: (progress: number) => number;
    children: FoldNode[];
    /** The node this one hangs from (for panels whose motion follows their parent's). */
    parent?: FoldNode;
    /** The wall crease whose angle drives this panel (`panel.foldLink`). */
    link?: FoldNode;
    /** The panel whose own turn this one also takes (`panel.rideOn`). */
    ride?: FoldNode;
};

function smoothstepRange(start: number, end: number, progress: number): number {
    const p = Math.max(0, Math.min(1, progress));
    if (p <= start) return 0;
    if (p >= end || end <= start) return 1;
    const t = (p - start) / (end - start);
    return t * t * (3 - 2 * t);
}

const MAILER_STAGES: Record<string, [number, number]> = {
    back: [0, 0.4],
    front: [0, 0.4],
    'side-left': [0, 0.4],
    'side-right': [0, 0.4],
    'ear-left': [0.2, 0.5],
    'ear-right': [0.2, 0.5],
    'front-inner': [0.36, 0.7],
    'side-left-inner': [0.36, 0.7],
    'side-right-inner': [0.36, 0.7],
    'lid-dust-left': [0.46, 0.78],
    'lid-dust-right': [0.46, 0.78],
    lid: [0.56, 0.98],
    'lid-front': [0.68, 1],
};

const TUCK_STAGES: Record<string, [number, number]> = {
    'side-1': [0, 0.14],
    back: [0.12, 0.25],
    front: [0.12, 0.25],
    glue: [0.23, 0.32],
    'side-2': [0.31, 0.41],
    'bottom-dust-1': [0.41, 0.49],
    'bottom-dust-2': [0.41, 0.49],
    'bottom-tuck': [0.48, 0.55],
    'bottom-lid': [0.54, 0.62],
    'top-dust-1': [0.64, 0.74],
    'top-dust-2': [0.64, 0.74],
    'top-tuck': [0.73, 0.83],
    'top-lid': [0.82, 1],
};

function makeStageResolver(panels: Panel[]) {
    const ids = new Set(panels.map((p) => p.id));
    const isMailer = ids.has('side-left-inner');
    const isTuck = ids.has('top-lid');
    const isBurger = ids.has('lid') && ids.has('lid-left');
    const isTray = !ids.has('lid') && [...ids].some((id) => id.startsWith('corner-'));
    const isSleeve = ids.has('bottom') && ids.has('top');
    const isRigidTray = [...ids].some((id) => id.includes('-ear-')) && [...ids].some((id) => id.includes('-turnin-'));

    return (panel: Panel, depth: number): [number, number] => {
        if (depth === 0) return [0, 1];
        if (isMailer && MAILER_STAGES[panel.id]) return MAILER_STAGES[panel.id];
        if (isTuck && TUCK_STAGES[panel.id]) return TUCK_STAGES[panel.id];
        if (isBurger) {
            // 1. Stand up all corner flaps ("naps") first
            if (panel.id.startsWith('corner-') || panel.id.startsWith('lid-corner-')) return [0, 0.25];
            // 2. Fold the walls that carry the corner flaps + tent center back
            if (panel.id === 'front' || panel.id === 'lid-front') return [0.25, 0.5];
            // 3. Fold the remaining side walls to form both open trays
            if (panel.id === 'left' || panel.id === 'right' || panel.id === 'lid-left' || panel.id === 'lid-right') {
                return [0.5, 0.75];
            }
            // 4. Fold the back wall and lid over to close the box
            if (panel.id === 'back' || panel.id === 'back-upper' || panel.id === 'base') return [0.75, 1];
        }
        if (isTray) {
            if (panel.id === 'back' || panel.id === 'front') return [0, 0.5];
            if (panel.id.startsWith('corner-')) return [0.35, 0.7];
            if (panel.id === 'left' || panel.id === 'right') return [0.65, 1];
        }
        if (isSleeve) {
            if (panel.id === 'glue') return [0, 0.45];
            if (panel.id === 'top') return [0, 0.45];
            if (panel.id === 'side-right') return [0.25, 0.65];
            if (panel.id === 'side-left') return [0.65, 1];
            return [0, 0.8];
        }
        if (isRigidTray) {
            if (panel.id.includes('-ear-')) return [0, 0.16];
            if (panel.id.includes('-turnin-left') || panel.id.includes('-turnin-right')) return [0.56, 0.78];
            if (panel.id.includes('-turnin-back') || panel.id.includes('-turnin-front')) return [0.78, 1];
            if (panel.id.includes('-turnin-')) return [0.78, 1];
            if (panel.id.endsWith('-back') || panel.id.endsWith('-front')) return [0.16, 0.34];
            if (panel.id.endsWith('-left') || panel.id.endsWith('-right')) return [0.34, 0.56];
        }
        if (depth === 1) return [0, 0.72];
        if (depth === 2) return [0.22, 0.9];
        return [0.38, 1];
    };
}

function makeAngleResolver(panels: Panel[]): (panel: Panel) => ((progress: number) => number) | undefined {
    const ids = new Set(panels.map((p) => p.id));
    const isBurger = ids.has('lid') && ids.has('lid-left') && ids.has('back-upper');
    if (!isBurger) return () => undefined;

    // Match the middle of the back to the rear edge of the M/O side walls.
    // The side wall flares in the flat sheet, so its rear edge at half the closed
    // height determines how far out the middle crease needs to sit.
    const wall = panels.find((p) => p.id === 'left');
    const middle = panels.find((p) => p.id === 'back');
    const lower = panels.find((p) => p.id === 'back-upper');
    const halfDepth = middle?.hinge && lower?.hinge ? Math.abs(middle.hinge.a.y - lower.hinge.a.y) : 0;
    const rearAtHeight = (height: number) => {
        if (!wall?.hinge) return 0;
        const pivot = wall.hinge.a;
        const sin = Math.sin(Math.abs(wall.foldAngle) * Math.PI / 180);
        const points = wall.polygon.map((p) => ({ h: Math.abs(p.x - pivot.x) * sin, rear: pivot.y - p.y }));
        const values: number[] = [];
        points.forEach((a, i) => {
            const b = points[(i + 1) % points.length];
            if (Math.abs(b.h - a.h) < 1e-8 || height < Math.min(a.h, b.h) || height > Math.max(a.h, b.h)) return;
            values.push(a.rear + (b.rear - a.rear) * (height - a.h) / (b.h - a.h));
        });
        return Math.max(0, ...values);
    };
    let lean = 0;
    if (halfDepth > 0) {
        for (let i = 0; i < 12; i++) {
            const target = rearAtHeight(halfDepth * Math.cos(lean));
            lean = Math.asin(Math.min(0.4, target / halfDepth));
        }
    }
    const leanDeg = lean * 180 / Math.PI;

    return (panel: Panel) => {
        // Step 2: the two back panels tent up while the moving tray remains flat.
        // Step 4: the middle crease unfolds as the moving tray closes over the fixed tray.
        if (panel.id === 'back-upper' || panel.id === 'base') {
            return (p: number) => 75 * smoothstepRange(0.25, 0.5, p) + (15 - leanDeg) * smoothstepRange(0.75, 1, p);
        }
        if (panel.id === 'back') {
            return (p: number) => -150 * smoothstepRange(0.25, 0.5, p) + (150 + 2 * leanDeg) * smoothstepRange(0.75, 1, p);
        }
        return undefined;
    };
}

export function toWorld(p: Pt): Vector3 {
    return new Vector3(-p.x, 0, p.y);
}

export function buildFoldTree(panels: Panel[]): FoldNode[] {
    const byParent = new Map<string | undefined, Panel[]>();
    for (const panel of panels) {
        const key = panel.parentId && panels.some((p) => p.id === panel.parentId) ? panel.parentId : undefined;
        byParent.set(key, [...(byParent.get(key) ?? []), panel]);
    }

    const resolveStage = makeStageResolver(panels);
    const resolveAngle = makeAngleResolver(panels);
    const visited = new Set<string>();

    const build = (panel: Panel, parentOrigin: Pt, depth: number): FoldNode => {
        visited.add(panel.id);
        let origin: Pt = parentOrigin;
        let axis: FoldNode['axis'] = null;
        let sign: 1 | -1 = 1;

        if (panel.hinge && panel.parentId) {
            origin = panel.hinge.a;
            const u = toWorld(panel.hinge.b).sub(toWorld(panel.hinge.a)).normalize();
            const r = toWorld(centroid(panel.polygon)).sub(toWorld(panel.hinge.a));
            // Y component of u × r tells which way a positive rotation moves the panel.
            const lift = u.z * r.x - u.x * r.z;
            sign = lift >= 0 ? 1 : -1;
            axis = [u.x, u.y, u.z];
        }

        const children = (byParent.get(panel.id) ?? []).filter((c) => !visited.has(c.id)).map((c) => build(c, origin, depth + 1));

        const node: FoldNode = {
            panel,
            origin,
            offset: [-(origin.x - parentOrigin.x), 0, origin.y - parentOrigin.y],
            axis,
            sign,
            stage: panel.foldStage ?? resolveStage(panel, depth),
            angleDeg: resolveAngle(panel),
            children,
        };
        for (const child of children) child.parent = node;
        return node;
    };

    const roots = (byParent.get(undefined) ?? []).map((root) => build(root, { x: 0, y: 0 }, 0));
    const byId = new Map<string, FoldNode>();
    const index = (n: FoldNode) => {
        byId.set(n.panel.id, n);
        n.children.forEach(index);
    };
    roots.forEach(index);
    for (const node of byId.values()) {
        const link = node.panel.foldLink;
        if (link) node.link = byId.get(link.corner);
        if (node.link && (link?.role === 'divider-tab' || link?.role === 'divider-return')) node.stage = node.link.stage;
        if (node.panel.rideOn) node.ride = byId.get(node.panel.rideOn);
    }
    return roots;
}

/**
 * The crash lock linkage at a glued corner (see `Panel.foldLink`), angles in degrees. `corner` is
 * the wall crease's fold (90 = square box, 180 = folded flat). With φ the angle between the two
 * walls (180 − corner), each flap turns by α where sin α = tan(φ / 2): 90° (the bottom shut) at a
 * square corner, 0 (hanging straight down from the walls) flat. The tab, glued flat to the side
 * flap, turns on its 45° crease by γ: 0 shut, 180° (lying back on its own flap) flat.
 */
/** Over the last this many degrees of the flap's swing (deg) a hook (role 'hook') comes up flat. */
export const HOOK_RAMP_DEG = 20;

/**
 * A long flap's hooked deep half (role 'hook'), relative to its flap at angle `flap`: it hangs
 * straight down while the carton is flat or opening, so the two hooks — which the tube's shear slides past each other
 * — never meet, and comes up into the flap's plane only as the flap shuts (smoothstep over the
 * last HOOK_RAMP_DEG), where they lock.
 */
export function hookFlexDeg(flap: number, releaseDeg = HOOK_RAMP_DEG): number {
    const r = Math.max(0, Math.min(1, (90 - flap) / releaseDeg));
    return -flap * r * r * (3 - 2 * r);
}

export function crashLockAngles(corner: number): { flap: number; tab: number } {
    const phi = (Math.max(0, Math.min(90, 180 - Math.abs(corner))) * Math.PI) / 180;
    // asin is steep at 1: snap rounding noise off a square corner so the bottom shuts at exactly 90.
    const sinAlpha = Math.tan(phi / 2);
    const alpha = sinAlpha > 1 - 1e-9 ? Math.PI / 2 : Math.asin(sinAlpha);
    const cosTab = (2 * Math.sin(alpha) * Math.sin(phi) - Math.cos(alpha) ** 2 * (1 + Math.cos(phi))) / 2;
    const deg = (r: number) => (r * 180) / Math.PI;
    return { flap: deg(alpha), tab: deg(Math.acos(Math.max(-1, Math.min(1, cosTab)))) };
}

/** How fast a folded-in side flap (role 'side-in') leaves its wall as the corner opens; below the 20° edge's tan. */
export const SIDE_IN = 0.33;

/**
 * A side flap folded right in against its wall (role 'side-in'), as the flat carton is opened: it
 * comes down from 180° (flat corner) to 90° (square corner) as 180° − β, sin β = SIDE_IN · tan φ
 * (φ the angle between the walls) until that catches up with the linkage's α, then with the long
 * flap glued to it. Leaving its wall slower than the linkage keeps its 20° edge clear of the next
 * wall swinging open beside it, and it never drops below the long flaps, which close under it.
 */
export function sideInDeg(corner: number): number {
    const phi = (Math.max(0, Math.min(90, 180 - Math.abs(corner))) * Math.PI) / 180;
    const slow = (Math.asin(Math.min(1, SIDE_IN * Math.tan(phi))) * 180) / Math.PI;
    return 180 - Math.min(slow, crashLockAngles(corner).flap);
}

export type FoldStep = { label: string; start: number; end: number };

/** Ordered fold stages present in the current panel set, for step-by-step UI controls. */
export function describeFoldSteps(panels: Panel[]): FoldStep[] {
    const roots = buildFoldTree(panels);
    const windows = new Map<string, { label: string; start: number; end: number }>();

    const walk = (n: FoldNode) => {
        if (n.axis && Math.abs(n.panel.foldAngle) > 0.1) {
            const key = `${n.stage[0]}-${n.stage[1]}`;
            if (!windows.has(key)) {
                windows.set(key, {
                    label: n.panel.name,
                    start: n.stage[0],
                    end: n.stage[1],
                });
            }
        }
        n.children.forEach(walk);
    };
    roots.forEach(walk);

    return [...windows.values()].sort((a, b) => a.start - b.start || a.end - b.end);
}

/** Smoothly maps global fold progress (0..1) into a single panel's stage window. */
export function panelFoldProgress(node: FoldNode, progress: number): number {
    // A following tuck flap closes together with its lid.
    if (node.panel.foldFollow === 'tuck' && node.parent) return panelFoldProgress(node.parent, progress);
    return smoothstepRange(node.stage[0], node.stage[1], progress);
}

const smooth = (t: number) => {
    const c = Math.max(0, Math.min(1, t));
    return c * c * (3 - 2 * c);
};

/** Distance from p to the line through a and b. */
function lineDistance(p: Pt, a: Pt, b: Pt): number {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    return Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / len;
}

const floorStripSizes = new WeakMap<Panel, { wall: number; inner: number; strip: number }>();

/**
 * A strip on an inner wall's free edge (`foldFollow: 'floor-strip'`). In the section across the
 * three parallel hinges, with the floor along +x from the wall's floor crease: the wall turns up
 * by w, the inner wall by φ more and the strip by β more (its stage, towards −90). Directions add,
 * θ = w + φ + β from −x through up; the strip's edge stays at or above the floor (sin θ ≥ −y/s
 * for its hinge at height y) by turning further than its stage when it has to.
 */
function floorStripAngleDeg(node: FoldNode, inner: FoldNode, wall: FoldNode, progress: number): number {
    const own = node.panel.foldAngle * panelFoldProgress(node, progress);
    const { hinge } = node.panel;
    if (!hinge || !inner.panel.hinge || !wall.panel.hinge) return own;
    let sizes = floorStripSizes.get(node.panel);
    if (!sizes) {
        sizes = {
            wall: lineDistance(inner.panel.hinge.a, wall.panel.hinge.a, wall.panel.hinge.b),
            inner: lineDistance(hinge.a, inner.panel.hinge.a, inner.panel.hinge.b),
            strip: Math.max(...node.panel.polygon.map((p) => lineDistance(p, hinge.a, hinge.b))),
        };
        floorStripSizes.set(node.panel, sizes);
    }
    const rad = Math.PI / 180;
    const w = nodeFoldAngleDeg(wall, progress);
    const wi = w + nodeFoldAngleDeg(inner, progress);
    const y = sizes.wall * Math.sin(w * rad) + sizes.inner * Math.sin(wi * rad);
    if (sizes.strip < 1e-6 || y >= sizes.strip) return own;
    const most = 180 + Math.asin(Math.max(-1, Math.min(1, y / sizes.strip))) / rad;
    return Math.min(own, most - wi);
}

const tuckSizes = new WeakMap<Panel, { lid: number; tuck: number }>();

/** The lid's length (hinge to hinge) and the tuck's reach from its hinge, in mm. */
function tuckGeometry(tuck: Panel, lid: Panel): { lid: number; tuck: number } | null {
    if (!tuck.hinge || !lid.hinge) return null;
    let sizes = tuckSizes.get(tuck);
    if (!sizes) {
        const { a, b } = tuck.hinge;
        sizes = {
            lid: lineDistance(lid.hinge.a, a, b),
            tuck: Math.max(...tuck.polygon.map((p) => lineDistance(p, a, b))),
        };
        tuckSizes.set(tuck, sizes);
    }
    return sizes;
}

/**
 * A tuck flap following its lid (`foldFollow: 'tuck'`), the way hands close a tuck end carton.
 * In the cross-section through both (parallel) hinges, angles add: the flap's direction is
 * lid + flap. While the lid is far open the flap bends up towards the opening; once its tip
 * could reach the wall under the lid's far edge, the flap leans on that wall's inside face and
 * slides down it, so it never swings out over the wall, through it or into the dust flaps
 * folded behind it. Closed, it hangs straight down inside the wall.
 */
function tuckFollowAngleDeg(node: FoldNode, parent: FoldNode, progress: number): number {
    const lidMax = parent.panel.foldAngle;
    const sizes = tuckGeometry(node.panel, parent.panel);
    if (Math.abs(lidMax) < 1e-6 || !sizes || sizes.tuck < 1e-6) return 0;
    const lid = nodeFoldAngleDeg(parent, progress) - (parent.panel.foldBiasDeg ?? 0) * panelFoldProgress(parent, progress);
    const t = Math.max(0, Math.min(1, lid / lidMax));
    // Lid angle as in the closed geometry (90° = shut); scale keeps lids of any closed angle on the same path.
    const lidRad = (t * Math.PI) / 2;
    // A short lid can leave room to aim the tongue past the dust flap.
    // Let the tip seat vertically after it clears the dust shoulders.
    const release = node.panel.tuckInsertionRelease ?? .05;
    const clearance = (node.panel.tuckInsertionClearance ?? 0) * smooth((1 - t) / release);
    const reach = (sizes.lid * (1 - Math.sin(lidRad)) + clearance) / sizes.tuck;
    const lean = Math.asin(Math.min(1, reach)); // 90° = flap level, 0 = straight down the wall
    const direction = 180 - (lean * 180) / Math.PI; // the flap's world direction, from "up"
    const closing = direction - t * 90; // flap angle that gives that direction
    const bend = smooth((t - 0.05) / 0.35);
    const scale = node.panel.foldAngle / 90;
    return bend * closing * scale + (node.panel.foldBiasDeg ?? 0) * t;
}

/** Signed fold angle (degrees, before hinge sign) at global progress 0..1. */
export function nodeFoldAngleDeg(node: FoldNode, progress: number): number {
    const link = node.panel.foldLink;
    if (link && progress >= link.from) {
        if (link.role === 'hook') {
            if (!node.parent) return 0;
            // A flap folded in (past 90°) is the mirror image across the bottom plane: so is its hook.
            const flap = nodeFoldAngleDeg(node.parent, progress);
            return flap > 90 ? -hookFlexDeg(180 - flap, link.hookReleaseDeg) : hookFlexDeg(flap, link.hookReleaseDeg);
        }
        if (node.link) {
            const corner = nodeFoldAngleDeg(node.link, progress);
            if (link.role === 'divider-return') return -corner;
            if (link.role === 'divider-tab') {
                if (corner === 90) return node.panel.foldAngle;
                // Reflect the wall corner across the diagonal between the two
                // uncut edges. Half the closed tab angle encodes atan(right/left).
                const ratio = Math.tan(node.panel.foldAngle * Math.PI / 360);
                const turn = corner * Math.PI / 180;
                return 2 * Math.atan2(ratio * Math.sin(turn), 1 + ratio * Math.cos(turn)) * 180 / Math.PI;
            }
            const { flap, tab } = crashLockAngles(corner);
            // Folded in, the bottom is the mirror image of the hanging one across the bottom plane:
            // flaps at 180° − α, tabs folded the other way.
            switch (link.role) {
                case 'side-in':
                    return sideInDeg(corner);
                case 'flap-in':
                    return 180 - flap;
                case 'tab-in':
                    // A measured residual bend appears as the hooks seat.
                    // Drive it by the linkage so a flattened tab stays flat.
                    return -tab + (link.closedBiasDeg ?? 0) * smoothstepRange(0, 1, (flap - (90 - HOOK_RAMP_DEG)) / HOOK_RAMP_DEG);
                case 'tab':
                    return tab;
                default:
                    return flap;
            }
        }
    }
    const angle = ownFoldAngleDeg(node, progress);
    // A flap may give during the last closing movement without extending its
    // original fold stage or changing its orientation in the seated box.
    const flex = node.panel.foldBiasCurve;
    if (!flex || progress <= flex.from || progress >= 1 || flex.offsets.length < 2) return angle;
    const index = (progress - flex.from) / (1 - flex.from) * (flex.offsets.length - 1);
    const i = Math.min(Math.floor(index), flex.offsets.length - 2);
    return angle + flex.offsets[i] + (flex.offsets[i + 1] - flex.offsets[i]) * (index - i);
}

/** Fold of a corner gusset half when both walls stand at the bisector: square walls, 135°. */
export const GUSSET_UPRIGHT_DEG = 135;

/**
 * Fold (degrees) of either half of a tray corner gusset whose two walls both stand at `wallDeg`
 * (0 = flat, 90 = square), keeping the halves joined along their diagonal crease with the gusset
 * folding in. With c, s the wall angle's cosine and sine, the diagonal's far end lies at
 * a = (√2·s² − c) / (2 − c²) of its reach in from each wall and the half turns by acos(−a).
 */
export function gussetFoldDeg(wallDeg: number): number {
    const r = (wallDeg * Math.PI) / 180;
    const c = Math.cos(r);
    const s = Math.sin(r);
    const a = (Math.SQRT2 * s * s - c) / (2 - c * c);
    return (Math.acos(Math.max(-1, Math.min(1, -a))) * 180) / Math.PI;
}

/** The fold a node's own stage, curve or follow rule gives, ignoring `foldLink`. */
function ownFoldAngleDeg(node: FoldNode, progress: number): number {
    if (node.panel.foldFollow === 'tuck' && node.parent) return tuckFollowAngleDeg(node, node.parent, progress);
    const u = panelFoldProgress(node, progress);
    if (node.panel.foldFollow === 'floor-strip' && node.parent?.parent) return floorStripAngleDeg(node, node.parent, node.parent.parent, progress);
    if (node.panel.foldFollow === 'gusset' && node.parent) {
        const upright = gussetFoldDeg(nodeFoldAngleDeg(node.parent, progress));
        return upright + (node.panel.foldAngle - GUSSET_UPRIGHT_DEG) * u;
    }
    if (node.panel.foldFollow === 'tuck-insert' && node.parent) {
        // Once pre-folded, the tuck flexes with its lid to stay inside the opposite wall.
        return Math.max(node.panel.foldAngle * u, tuckFollowAngleDeg(node, node.parent, progress));
    }
    const bias = (node.panel.foldBiasDeg ?? 0) * u;
    const curve = node.panel.foldCurve;
    if (!curve?.length) return node.panel.foldAngle * u + bias;

    const frames = [{ at: 0, angle: 0 }, ...[...curve].sort((a, b) => a.at - b.at)];
    if (frames[frames.length - 1].at < 1) {
        frames.push({ at: 1, angle: node.panel.foldAngle });
    }
    if (u <= 0) return frames[0].angle;
    if (u >= 1) return frames[frames.length - 1].angle + bias;

    for (let i = 1; i < frames.length; i++) {
        const a = frames[i - 1];
        const b = frames[i];
        if (u <= b.at) {
            const span = b.at - a.at;
            const local = span > 1e-6 ? (u - a.at) / span : 1;
            const eased = node.panel.foldCurveEase === 'linear' ? local : local * local * (3 - 2 * local);
            return a.angle + (b.angle - a.angle) * eased + bias;
        }
    }
    return node.panel.foldAngle + bias;
}

/** Rotation of one node for a given fold progress (0 = flat, 1 = fully folded). */
function ownNodeQuaternion(node: FoldNode, progress: number): Quaternion {
    const q = new Quaternion();
    if (!node.axis) return q;
    const deg = node.angleDeg ? node.angleDeg(progress) : nodeFoldAngleDeg(node, progress);
    const angle = ((deg * Math.PI) / 180) * node.sign;
    q.setFromAxisAngle(new Vector3(...node.axis), angle);
    if (!node.ride) return q;
    // The ride's own turn, in world axes, brought into this node's parent frame and taken first.
    // Its hinge runs through this node's pivot, so it is a pure turn about the pivot.
    const base = worldQuaternion(node.ride.parent, progress);
    const turn = base.clone().multiply(nodeQuaternion(node.ride, progress)).multiply(base.clone().invert());
    const frame = worldQuaternion(node.parent, progress);
    return frame.clone().invert().multiply(turn).multiply(frame).multiply(q);
}

/** A node's rotation in world axes: every turn from the root down to it. */
function worldQuaternion(node: FoldNode | undefined, progress: number): Quaternion {
    const q = new Quaternion();
    for (let n = node; n; n = n.parent) q.premultiply(nodeQuaternion(n, progress));
    return q;
}

/** World fold rotation accumulated above a node, excluding the scene/style orientation. */
function parentWorldQuaternion(node: FoldNode, progress: number): Quaternion {
    if (!node.parent) return new Quaternion();
    return parentWorldQuaternion(node.parent, progress).multiply(ownNodeQuaternion(node.parent, progress));
}

export function nodeQuaternion(node: FoldNode, progress: number): Quaternion {
    const own = ownNodeQuaternion(node, progress);
    if (!node.panel.foldHoldFlat || panelFoldProgress(node, progress) > 0 || !node.parent) return own;
    // The hinge still follows the parent's translated pivot, but the panel stays flat until
    // its own stage begins. Once active, normal parent-relative folding resumes.
    return parentWorldQuaternion(node, progress).invert();
}

/**
 * A 'bend' hinge with a `bendSpan`: its angle is spread over a band of board, which curves as a
 * circular arc. Everything is in the hinge frame: pivot at the origin, the parent's axes before
 * this node's rotation, the sheet in the y = 0 plane with the inside towards +Y.
 */
export type BendArc = {
    /** Along the hinge. */
    u: Vector3;
    /** In the sheet, across the hinge, towards the child. */
    n: Vector3;
    /** Where the arc turns to (unit, perpendicular to u and n). */
    b: Vector3;
    /** Axis that turns n towards b. */
    axis: Vector3;
    angle: number;
    /** Band before (into the parent) and after the hinge line, mm. */
    before: number;
    after: number;
    /** Moves the rigid child (beyond the band) from the sharp fold's place to the arc's end. */
    shift: Vector3;
};

export function bendArc(node: FoldNode, progress: number): BendArc | null {
    const span = node.panel.bendSpan;
    if (!span || !node.axis || node.panel.hingeKind !== 'bend') return null;
    const u = new Vector3(...node.axis);
    const c = toWorld(centroid(node.panel.polygon)).sub(toWorld(node.origin));
    const n = c.sub(u.clone().multiplyScalar(c.dot(u)));
    if (n.lengthSq() < 1e-12) return null;
    n.normalize();
    const turned = n.clone().applyQuaternion(nodeQuaternion(node, progress));
    const cos = Math.max(-1, Math.min(1, turned.dot(n)));
    const angle = Math.acos(cos);
    if (angle < 1e-6) return null;
    const b = turned.clone().sub(n.clone().multiplyScalar(cos)).normalize();
    const before = Math.max(0, -span[0]);
    const after = Math.max(0, span[1]);
    const r = (before + after) / angle;
    const end = n
        .clone()
        .multiplyScalar(-before + r * Math.sin(angle))
        .add(b.clone().multiplyScalar(r * (1 - cos)));
    return { u, n, b, axis: n.clone().cross(b).normalize(), angle, before, after, shift: end.sub(turned.multiplyScalar(after)) };
}

/** Point and inside normal (hinge frame) of the flat point `rel` (relative to the pivot) on a bend's arc. */
export function arcPoint(arc: BendArc, rel: Vector3): { point: Vector3; normal: Vector3 } {
    const along = rel.dot(arc.u);
    const d = rel.dot(arc.n);
    const width = arc.before + arc.after;
    const s = d + arc.before;
    const up = new Vector3(0, 1, 0);
    if (s <= 0) return { point: arc.u.clone().multiplyScalar(along).add(arc.n.clone().multiplyScalar(d)), normal: up };
    const k = arc.angle / width;
    const t = Math.min(s, width);
    const point = arc.u
        .clone()
        .multiplyScalar(along)
        .add(arc.n.clone().multiplyScalar(-arc.before + Math.sin(k * t) / k))
        .add(arc.b.clone().multiplyScalar((1 - Math.cos(k * t)) / k));
    const turn = new Quaternion().setFromAxisAngle(arc.axis, k * t);
    // Past the band (only for points off the panel): straight on along the end tangent.
    if (s > width)
        point.add(
            arc.n
                .clone()
                .applyQuaternion(turn)
                .multiplyScalar(s - width),
        );
    return { point, normal: up.applyQuaternion(turn) };
}

/** A node's transform in its parent's frame (pivot offset, bend shift, hinge rotation). */
export function nodeLocalMatrix(node: FoldNode, progress: number): Matrix4 {
    const m = new Matrix4().makeTranslation(...node.offset);
    const arc = bendArc(node, progress);
    if (arc) m.multiply(new Matrix4().makeTranslation(arc.shift.x, arc.shift.y, arc.shift.z));
    return m.multiply(new Matrix4().makeRotationFromQuaternion(nodeQuaternion(node, progress)));
}

/**
 * World matrices for every panel (maps a flat dieline point, in world coordinates, to its folded position).
 * Used by tests and later for click-to-select and camera framing. Bent and curved-crease panels
 * are not rigid: see foldShape.ts for where their points really go.
 */
export function panelMatrices(roots: FoldNode[], progress: number): Map<string, Matrix4> {
    const out = new Map<string, Matrix4>();
    const walk = (node: FoldNode, parent: Matrix4) => {
        const local = nodeLocalMatrix(node, progress);
        const world = parent.clone().multiply(local);
        // Geometry is authored relative to the pivot, so shift by -origin before applying the node transform.
        const pivot = toWorld(node.origin);
        out.set(node.panel.id, world.clone().multiply(new Matrix4().makeTranslation(-pivot.x, 0, -pivot.z)));
        node.children.forEach((child) => walk(child, world));
    };
    roots.forEach((root) => walk(root, new Matrix4()));
    return out;
}

/**
 * Styles whose root panel is a wall rather than the base (tuck end cartons) are folded
 * lying on their back; this turns them upright, top closure up and front panel facing +Z.
 */
const UPRIGHT_STYLES: BoxStyle[] = [
    'tuck-tongue-inserts',
    'tuck-roof-type',
    'tuck-lid',
    'tuck-lid-110090',
    'christmas-heart-112060',
    'tuck-bottom-buckles',
    'tuck-auto-lock-bottom',
    'inserts-dividers',
    'reverse-tuck',
    'straight-tuck',
    'macaron',
    'seal-end',
    'rsc',
    'full-overlap',
    'half-slotted',
    'gable',
    'fefco-0217',
    'shopping-bag',
    'polygon',
    'hexagon-tuck-variation',
];

/** Styles that sit upside down: the insert's top (the tray base) faces up with its legs below. */
const FLIPPED_STYLES: BoxStyle[] = ['insert'];

const FRONT_FACING_UPRIGHT_STYLES: BoxStyle[] = [
    'barbie-favor-112100', // tall window carton: window front, handle rings up
    'tuck-round-lock',
    'back-open-auto-lock',
    'tuck-lid-110090',
    'christmas-heart-112060',
    'reverse-tuck',
    'straight-tuck',
    'macaron',
    'auto-bottom',
    'seal-end',
    'rsc',
    'full-overlap',
    'half-slotted',
    'rigid-tube',
    'popcorn',
    'cord-gable',
    'cake-gable',
    'hanging-display',
    'hook-window',
];

/** `lean`: degrees the root wall leans out from upright (Panel.lean), so the box's foot is level. */
export function styleOrientation(style: BoxStyle | undefined, lean = 0): Quaternion {
    const q = new Quaternion();
    if (style === 'tuck-round-lock') {
        // Pacdora's closed 3D (verified 2026-12-23) faces the lock side:
        // the arched flap folds down over that face, slot centred in the
        // upper front, round lock hidden under the flap, straight top
        // edge. The arch lands on the back panel, so turn the box round
        // from the usual front-facing pose to show that face.
        q.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI)
            .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2)
                .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI)));
    } else if (style && FRONT_FACING_UPRIGHT_STYLES.includes(style)) {
        // Outside faces +Z toward camera at Open (0%) and panels fold backward (-Z) behind Front.
        q.setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI));
    } else if (style && UPRIGHT_STYLES.includes(style)) {
        q.setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
    } else if (style && FLIPPED_STYLES.includes(style)) {
        q.setFromAxisAngle(new Vector3(1, 0, 0), Math.PI);
    }
    // Drawn with the lid to the right: turned back, so its front faces the viewer.
    if (style === 'flip-top-gift') q.setFromAxisAngle(new Vector3(0, 1, 0), -Math.PI / 2);
    // Drawn with its front, or its lid, at the top of the sheet: turned round.
    if (style === 'tuck-top-display' || style === 'cube' || style === 'square-mailer') q.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);
    if (lean) q.premultiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (lean * Math.PI) / 180));
    return q;
}
