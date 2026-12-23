import type { BoxParams, DielineResult, Panel, Pt } from '../../../types/design';
import { pt, rect, toMm } from '../geometry';
import { buildDielineResult } from '../result';
import { withWindow } from './options';
import { clamp, dims, hinge } from './parts';

/**
 * Pacdora 110080 "Tuck-end box variations round lock / mortiselock boxes",
 * public page + free DXF download (no login) 2026-12-23:
 * https://www.pacdora.com/dielines-detail/custom-dimensions-tuck-end-box-variations-round-lock-mortiselock-boxes-dieline-110080
 *
 * Recorded reference (Manufacture dimensions, 230 x 10 x 310 mm):
 * - 300g white t=0.42: design area (cut bounds) 488.0 x 469.27 mm,
 *   inner 229.50 x 9.50 x 309.50, outer 230.34 x 10.34 x 310.34
 * - 350g white t=0.50 (default): 488.0 x 469.25, inner 229.40 x 9.40 x 309.40,
 *   outer 230.40 x 10.40 x 310.40
 * - 400g white t=0.55: 488.0 x 469.50, inner 229.30 x 9.30 x 309.30,
 *   outer 230.40 x 10.40 x 310.40
 * (converted from the editor's inch readouts; see
 * docs/pacdora-reverse-engineering/tuck-round-lock-110080.md)
 *
 * The downloaded DXF (mm, layers cuts/folds/bleeds) contains the same blank
 * twice, offset by (30, 60); one blank's cut bounds are exactly the reported
 * design area, 488 x 469.25. Measured from it at t=0.5: glue strip 8.5,
 * back 230, spine 10 (= width), front 230, side strip 9.5; front height 310,
 * back height 309 (one caliper less); lid wall 10.5, arched flap straight
 * part 52 plus a half-ellipse rise of 77.5 (rx = L/2); mortise slot
 * 12 x 45.5 with 2 mm corner radius; bottom wall 9.25 + notched tuck 10;
 * round lock in the back panel: two opposing semicircular cuts of radius
 * 21.5 whose centres sit 10 apart (= width), joined by two creases, with
 * 1.5 mm relief arcs at the crease ends; bleed 3.
 *
 * White 210/250/Custom, every kraft and art grade and every corrugated flute
 * (N..AAA) were listed on the page but not individually verified before the
 * speed wrap-up; their allowances below are extrapolated and UNVERIFIED.
 * Every distinct thickness still changes the geometry (arch rise, slot,
 * lock radius/neck, glue and side strip), per the recorded trend.
 */
export const TUCK_ROUND_LOCK_110080 = {
    glue: 8.5,
    side: 9.5,
    lidWall: 10.5,
    archStraight: 52,
    archRise: 77.5,
    slotWidth: 12,
    slotHeight: 45.5,
    bottom: 19.25,
    lockRadius: 21.5,
    lockNeck: 10,
    bleed: 3,
} as const;

export type TuckRoundLockFlaps = {
    glue: number;
    side: number;
    lidWall: number;
    archStraight: number;
    archRise: number;
    slotWidth: number;
    slotHeight: number;
    bottom: number;
    lockRadius: number;
    lockNeck: number;
    bleed: number;
};

/** Flap defaults/limits (mm) for the editor's Flap Details tab. */
export function tuckRoundLockFlapSpecs(params: BoxParams): Record<keyof TuckRoundLockFlaps, [number, number, number]> {
    const { L, W, D } = dims(params);
    const F = TUCK_ROUND_LOCK_110080;
    const s = L / 230;
    return {
        glue: [F.glue, 2, Math.max(10, L / 4)],
        side: [Math.min(F.side, Math.max(3, W)), 2, Math.max(10, L / 4)],
        lidWall: [Math.min(F.lidWall, Math.max(3, W + 0.5)), 2, Math.max(12, D / 4)],
        archStraight: [F.archStraight * s, 5, Math.max(20, D / 2)],
        archRise: [F.archRise * s, 5, Math.max(20, D / 2)],
        slotWidth: [F.slotWidth, 3, Math.max(10, L / 4)],
        slotHeight: [F.slotHeight * s, 5, Math.max(20, D / 3)],
        bottom: [F.bottom, 4, Math.max(12, D / 4)],
        lockRadius: [Math.min(F.lockRadius * s, L / 4), 4, Math.max(10, L / 3)],
        lockNeck: [Math.min(F.lockNeck, Math.max(3, W)), 2, Math.max(10, L / 4)],
        bleed: [F.bleed, 0, 10],
    };
}

const FLAP_KEYS = {
    glue: 'roundLockGlue',
    side: 'roundLockSide',
    lidWall: 'roundLockLidWall',
    archStraight: 'roundLockArch',
    archRise: 'roundLockRise',
    slotWidth: 'roundLockSlotWidth',
    slotHeight: 'roundLockSlotHeight',
    bottom: 'roundLockBottom',
    lockRadius: 'roundLockRadius',
    lockNeck: 'roundLockNeck',
    bleed: 'bleed',
} as const;

function resolveFlaps(params: BoxParams): TuckRoundLockFlaps {
    const specs = tuckRoundLockFlapSpecs(params);
    const given = params.flapSizes ?? {};
    const out = {} as TuckRoundLockFlaps;
    for (const key of Object.keys(specs) as (keyof TuckRoundLockFlaps)[]) {
        const [fallback, min, max] = specs[key];
        const value = given[FLAP_KEYS[key]];
        out[key] = clamp(
            typeof value === 'number' && Number.isFinite(value)
                ? toMm(value, params.unit)
                : fallback,
            min, max,
        );
    }
    return out;
}

/**
 * Thickness calibration for 110080 from the exact per-grade design-area
 * sweep on Pacdora 2026-12-23 at 230 x 10 x 310 Manufacture. Every enabled
 * grade was selected one by one; the thickness shown on selection (not the
 * menu label) is authoritative. Paper grades: width 488, heights below.
 * Corrugated N/F/E/B/Custom (t = 1/1.2/1.5/3/1.5): all 487 x 469.5.
 * The arch rise carries the height allowance and the side strip the 1 mm
 * corrugated width trim; slot/lock/strip clearances move with caliper at
 * every thickness so no two distinct boards share identical geometry.
 * Between recorded points the height is interpolated.
 */
export const TUCK_ROUND_LOCK_CALIBRATION = {
    // [thickness, overall width, overall height] at the factory size.
    points: [
        [0.2, 488.0, 469.4], // art 200g
        [0.26, 488.0, 469.36], // kraft 190g
        [0.27, 488.0, 469.37], // white 210g
        [0.32, 488.0, 469.32], // art 350g
        [0.33, 488.0, 469.33], // kraft 250g
        [0.35, 488.0, 469.35], // white 250g
        [0.42, 488.0, 469.27], // white 300g
        [0.46, 488.0, 469.26], // kraft 350g
        [0.5, 488.0, 469.25], // white 350g / white custom
        [0.55, 488.0, 469.5], // white 400g
        [1.0, 487.0, 469.5], // corrugated N
        [1.2, 487.0, 469.5], // corrugated F
        [1.5, 487.0, 469.5], // corrugated E / custom
        [3.0, 487.0, 469.5], // corrugated B
    ] as const,
    /** Extra arch rise from board thickness, relative to t = 0.5. */
    riseAllowance: (t: number): number => {
        const pts = TUCK_ROUND_LOCK_CALIBRATION.points;
        if (t <= pts[0][0]) return pts[0][2] - 469.25;
        for (let i = 1; i < pts.length; i++) {
            if (t <= pts[i][0]) {
                const [t0, , h0] = pts[i - 1];
                const [t1, , h1] = pts[i];
                return h0 + (h1 - h0) * (t - t0) / (t1 - t0) - 469.25;
            }
        }
        return 469.5 - 469.25;
    },
};

export function tuckRoundLockPanels(params: BoxParams): Panel[] {
    const { L, W, D, t } = dims(params);
    const f = resolveFlaps(params);
    const dt = t - 0.5;

    // Caliper-driven clearances (exact DXF values at t = 0.5). Corrugated
    // boards trim 1 mm off the overall width (487 vs 488 in the sweep).
    const corrugated = params.measuredEditorStock?.startsWith('corrugated-') ?? t >= 1;
    const glue = Math.max(2, f.glue + dt * 0.5);
    const side = Math.max(2, f.side - dt * 0.5 - (corrugated ? 1 : 0));
    const rise = f.archRise + TUCK_ROUND_LOCK_CALIBRATION.riseAllowance(t);
    const slotW = Math.max(2, f.slotWidth + dt);
    const slotH = Math.max(4, f.slotHeight + dt);
    const lockR = Math.max(3, f.lockRadius + dt * 0.5);
    const neck = Math.max(2, f.lockNeck - dt);

    // Columns: [glue | back | spine | front | side strip].
    const xBack = glue;
    const xSpine = xBack + L;
    const xFront = xSpine + W;
    const xSide = xFront + L;

    // Rows (top-down): arch flap, lid wall, front, bottom wall + tuck.
    const yArchBase = rise + f.archStraight;
    const yFront = yArchBase + f.lidWall;
    const yBottom = yFront + D;
    const bottomWall = Math.min(f.bottom * (9.25 / 19.25) + dt * 0.5, f.bottom - 2);
    const yTuck = yBottom + bottomWall;
    const sheetH = yBottom + f.bottom;

    // Arched flap: half-ellipse (rx = L/2) over a straight-sided panel.
    const cx = xFront + L / 2;
    const arch: Pt[] = [pt(xFront, yArchBase), pt(xFront, rise)];
    for (let i = 1; i < 24; i++) {
        const a = Math.PI - (i / 24) * Math.PI;
        arch.push(pt(cx + (L / 2) * Math.cos(a), rise - rise * Math.sin(a)));
    }
    arch.push(pt(xFront + L, rise), pt(xFront + L, yArchBase));

    // Mortise slot: rounded rectangle centred in the arch flap.
    const slotCy = rise - 14.75; // DXF slot centre 62.75 at defaults (y 386.75..432.25 in DXF coords)
    const slotR = Math.min(2 + Math.max(0, dt), slotW / 2, slotH / 2);
    const slot: Pt[] = [];
    const corners: [number, number, number][] = [
        [cx + slotW / 2 - slotR, slotCy - slotH / 2 + slotR, -Math.PI / 2],
        [cx + slotW / 2 - slotR, slotCy + slotH / 2 - slotR, 0],
        [cx - slotW / 2 + slotR, slotCy + slotH / 2 - slotR, Math.PI / 2],
        [cx - slotW / 2 + slotR, slotCy - slotH / 2 + slotR, Math.PI],
    ];
    for (const [ccx, ccy, start] of corners) {
        for (let i = 0; i <= 4; i++) {
            const a = start + (i / 4) * (Math.PI / 2);
            slot.push(pt(ccx + slotR * Math.cos(a), ccy + slotR * Math.sin(a)));
        }
    }

    // Round lock in the back panel: opposing semicircular cuts + neck creases.
    const lockCx = xBack + L / 2;
    const lockCy = yFront + D * (67.5 / 310);
    const arcSegs = (ccx: number, from: number, to: number) => {
        const segs: { a: Pt; b: Pt }[] = [];
        let prev = pt(ccx + lockR * Math.cos(from), lockCy + lockR * Math.sin(from));
        for (let i = 1; i <= 16; i++) {
            const a = from + ((to - from) * i) / 16;
            const next = pt(ccx + lockR * Math.cos(a), lockCy + lockR * Math.sin(a));
            segs.push({ a: prev, b: next });
            prev = next;
        }
        return segs;
    };
    // 1.5 mm relief arcs at the four crease ends (DXF ARC r=1.5, centres
    // 23 mm above/below the lock centre, bulging toward the neck).
    const reliefSegs = (ccx: number, ccy: number, dir: 1 | -1) => {
        const segs: { a: Pt; b: Pt }[] = [];
        let prev = pt(ccx, ccy - 1.5);
        for (let i = 1; i <= 8; i++) {
            const a = -Math.PI / 2 + (i / 8) * Math.PI;
            const next = pt(ccx + dir * 1.5 * Math.cos(a), ccy + 1.5 * Math.sin(a));
            segs.push({ a: prev, b: next });
            prev = next;
        }
        return segs;
    };
    const lockSlits = [
        ...arcSegs(lockCx - neck / 2, Math.PI / 2, Math.PI * 1.5),
        ...arcSegs(lockCx + neck / 2, -Math.PI / 2, Math.PI / 2),
        ...reliefSegs(lockCx - neck / 2, lockCy - lockR - 1.5, 1),
        ...reliefSegs(lockCx - neck / 2, lockCy + lockR + 1.5, 1),
        ...reliefSegs(lockCx + neck / 2, lockCy - lockR - 1.5, -1),
        ...reliefSegs(lockCx + neck / 2, lockCy + lockR + 1.5, -1),
    ];
    const lockCreases = [
        { a: pt(lockCx - neck / 2, lockCy - lockR), b: pt(lockCx - neck / 2, lockCy + lockR) },
        { a: pt(lockCx + neck / 2, lockCy - lockR), b: pt(lockCx + neck / 2, lockCy + lockR) },
    ];

    // Spine / side dust extensions: exact DXF outline at defaults
    // (dust tips 13 mm past the front top/bottom creases, curved shoulders,
    // 0.3 mm relief from the back/side crease, small notch at the front
    // crease). Quadratic splines in the DXF are sampled here.
    const quad = (a: Pt, c: Pt, b: Pt, n = 4): Pt[] => {
        const pts: Pt[] = [];
        for (let i = 1; i <= n; i++) {
            const u = i / n;
            pts.push(pt(
                (1 - u) * (1 - u) * a.x + 2 * (1 - u) * u * c.x + u * u * b.x,
                (1 - u) * (1 - u) * a.y + 2 * (1 - u) * u * c.y + u * u * b.y,
            ));
        }
        return pts;
    };
    // Left strip (spine, width W) traced clockwise from its top relief edge.
    const spinePoly = (x0: number): Pt[] => [
        pt(x0 + 0.3, yFront + 0.5), pt(x0 + 0.3, yFront - 11),
        ...quad(pt(x0 + 0.3, yFront - 11), pt(x0 + 0.3, yFront - 13), pt(x0 + 2.3, yFront - 13)),
        pt(x0 + 4.6814, yFront - 13),
        ...quad(pt(x0 + 4.6814, yFront - 13), pt(x0 + 6.5, yFront - 13), pt(x0 + 6.6724, yFront - 11.1896)),
        pt(x0 + 7.5, yFront - 2.5), pt(x0 + 8.7813, yFront + 0.3142),
        ...quad(pt(x0 + 8.7813, yFront + 0.3142), pt(x0 + 8.8906, yFront + 0.4218), pt(x0 + 8.9343, yFront + 0.5)),
        ...quad(pt(x0 + 8.9343, yFront + 0.5), pt(x0 + 9.1152, yFront + 0.6), pt(x0 + 9.35, yFront + 0.6)),
        ...quad(pt(x0 + 9.35, yFront + 0.6), pt(x0 + W, yFront + 0.6), pt(x0 + W, yFront)),
        pt(x0 + W, yBottom),
        ...quad(pt(x0 + W, yBottom), pt(x0 + W, yBottom - 0.65), pt(x0 + 9.35, yBottom - 0.65)),
        ...quad(pt(x0 + 9.35, yBottom - 0.65), pt(x0 + 9.1152, yBottom - 0.65), pt(x0 + 8.9343, yBottom - 0.5)),
        ...quad(pt(x0 + 8.9343, yBottom - 0.5), pt(x0 + 8.8906, yBottom - 0.4218), pt(x0 + 8.7813, yBottom - 0.3142)),
        pt(x0 + 7.5, yBottom + 2.5), pt(x0 + 6.5, yBottom + 13), pt(x0 + 4.3, yBottom + 13),
        ...quad(pt(x0 + 4.3, yBottom + 13), pt(x0 + 2.3, yBottom + 13), pt(x0 + 2.3, yBottom + 11)),
        pt(x0 + 2.3, yBottom + 10.5), pt(x0 + 0.3, yBottom + 8.5),
    ];
    // Right strip (side, width `side`) mirrored from the DXF outline.
    const sidePoly = (x0: number): Pt[] => {
        const xr = x0 + side;
        return [
            pt(x0, yFront),
            ...quad(pt(x0, yFront), pt(x0, yFront + 0.6), pt(x0 + 0.65, yFront + 0.6)),
            ...quad(pt(x0 + 0.65, yFront + 0.6), pt(x0 + 0.8848, yFront + 0.6), pt(x0 + 1.0657, yFront + 0.5)),
            ...quad(pt(x0 + 1.0657, yFront + 0.5), pt(x0 + 1.1094, yFront + 0.4218), pt(x0 + 1.2187, yFront + 0.3142)),
            pt(x0 + 2.5, yFront - 2.5), pt(x0 + 3.3276, yFront - 11.1896),
            ...quad(pt(x0 + 3.3276, yFront - 11.1896), pt(x0 + 3.5, yFront - 13), pt(x0 + 5.3186, yFront - 13)),
            pt(xr - 2, yFront - 13),
            ...quad(pt(xr - 2, yFront - 13), pt(xr, yFront - 13), pt(xr, yFront - 11)),
            pt(xr, yBottom + 8.5), pt(xr - 2, yBottom + 10.5), pt(xr - 2, yBottom + 11),
            ...quad(pt(xr - 2, yBottom + 11), pt(xr - 2, yBottom + 13), pt(xr - 4, yBottom + 13)),
            pt(x0 + 3.5, yBottom + 13), pt(x0 + 2.5, yBottom + 2.5), pt(x0 + 1.2187, yBottom - 0.3142),
            ...quad(pt(x0 + 1.2187, yBottom - 0.3142), pt(x0 + 1.1094, yBottom - 0.4218), pt(x0 + 1.0657, yBottom - 0.5)),
            ...quad(pt(x0 + 1.0657, yBottom - 0.5), pt(x0 + 0.8848, yBottom - 0.65), pt(x0 + 0.65, yBottom - 0.65)),
            ...quad(pt(x0 + 0.65, yBottom - 0.65), pt(x0, yBottom - 0.65), pt(x0, yBottom)),
        ];
    };

    // Bottom tuck: exact DXF outline (229 wide, 10 mm side notches at the
    // fold, 5 mm chamfered free corners); fold crease spans x+11..x+L-11.
    const bottomTuck: Pt[] = [
        pt(xFront + 11, yTuck),
        ...quad(pt(xFront + 11, yTuck), pt(xFront + 11, yTuck + 0.75), pt(xFront + 10.5, yTuck + 0.75)),
        pt(xFront + 0.5, yTuck + 0.75), pt(xFront + 0.5, sheetH - 5),
        ...quad(pt(xFront + 0.5, sheetH - 5), pt(xFront + 0.5, sheetH), pt(xFront + 5.5, sheetH)),
        pt(xFront + L - 5.5, sheetH),
        ...quad(pt(xFront + L - 5.5, sheetH), pt(xFront + L - 0.5, sheetH), pt(xFront + L - 0.5, sheetH - 5)),
        pt(xFront + L - 0.5, yTuck + 0.75), pt(xFront + L - 10.5, yTuck + 0.75),
        ...quad(pt(xFront + L - 10.5, yTuck + 0.75), pt(xFront + L - 11, yTuck + 0.75), pt(xFront + L - 11, yTuck)),
    ];

    const backH = Math.max(10, D - 2 * t); // DXF back height 309 at t=0.5
    const backY = yFront + (D - backH) / 2;
    const glueInset = Math.min(glue * Math.tan(Math.PI / 12), backH / 8); // 15 deg taper, 2.2776 at defaults

    // The spine/side dust tips reach 13 mm past the front top/bottom
    // creases in the flat blank. In the closed box (Pacdora 3D, verified
    // 2026-12-23) they fold in under the lid/bottom walls: the closed
    // envelope is a straight-topped 230 x 310 x 10 flat box, the arched
    // flap folded down over the lock face. Split each strip at its dust
    // creases so the tips fold in instead of sticking out past the top
    // and bottom edges (which made the closed height 336, not 310).
    const clipY = (poly: Pt[], limit: number, keep: 'above' | 'below'): Pt[] => {
        const inside = (p: Pt) => (keep === 'above' ? p.y <= limit : p.y >= limit);
        const out: Pt[] = [];
        for (let i = 0; i < poly.length; i++) {
            const a = poly[i];
            const b = poly[(i + 1) % poly.length];
            if (inside(a)) out.push(a);
            if (inside(a) !== inside(b)) {
                const u = (limit - a.y) / (b.y - a.y);
                out.push(pt(a.x + (b.x - a.x) * u, limit));
            }
        }
        return out;
    };
    const dustTopY = yFront + 0.5;
    const dustBottomY = yBottom - 0.5;
    const stripPanels = (
        id: string, name: string, full: Pt[], creaseX: [number, number],
        parentId: string, mainHinge: Panel['hinge'],
    ): Panel[] => [
        {
            id, name, polygon: clipY(clipY(full, dustTopY, 'below'), dustBottomY, 'above'),
            hinge: mainHinge, parentId,
            foldAngle: 90, foldStage: [0.1, 0.35], side: 'outside',
        },
        {
            id: `${id}-dust-top`, name: `${name} Top Dust`, polygon: clipY(full, dustTopY, 'above'),
            hinge: hinge(pt(creaseX[0], dustTopY), pt(creaseX[1], dustTopY)), parentId: id,
            foldAngle: 90, foldStage: [0.35, 0.6], side: 'outside',
        },
        {
            id: `${id}-dust-bottom`, name: `${name} Bottom Dust`, polygon: clipY(full, dustBottomY, 'below'),
            hinge: hinge(pt(creaseX[0], dustBottomY), pt(creaseX[1], dustBottomY)), parentId: id,
            foldAngle: 90, foldStage: [0.35, 0.6], side: 'outside',
        },
    ];

    const panels: Panel[] = [
        { id: 'front', name: 'Front', polygon: rect(xFront, yFront, L, D), foldAngle: 0, side: 'outside' },
        {
            id: 'lid-wall', name: 'Lid Wall', polygon: rect(xFront, yArchBase, L, f.lidWall),
            hinge: hinge(pt(xFront, yFront), pt(xFront + L, yFront)), parentId: 'front',
            foldAngle: 90, foldStage: [0.55, 0.8], side: 'outside',
        },
        {
            id: 'arch-flap', name: 'Arched Lock Flap', polygon: arch, holes: [slot],
            hinge: hinge(pt(xFront, yArchBase), pt(xFront + L, yArchBase)), parentId: 'lid-wall',
            foldAngle: 90, foldStage: [0.75, 1], foldFollow: 'tuck', side: 'outside',
        },
        {
            id: 'bottom-wall', name: 'Bottom Wall', polygon: rect(xFront, yBottom, L, bottomWall),
            hinge: hinge(pt(xFront, yBottom), pt(xFront + L, yBottom)), parentId: 'front',
            foldAngle: 90, foldStage: [0.3, 0.55], side: 'outside',
        },
        {
            id: 'bottom-tuck', name: 'Bottom Tuck Flap', polygon: bottomTuck,
            hinge: hinge(pt(xFront + 11, yTuck), pt(xFront + L - 11, yTuck)), parentId: 'bottom-wall',
            foldAngle: 90, foldStage: [0.5, 0.75], side: 'outside',
        },
        ...stripPanels('spine', 'Spine', spinePoly(xSpine), [xSpine + 0.3, xSpine + 8.9343],
            'front', hinge(pt(xFront, yFront), pt(xFront, yBottom))),
        {
            id: 'back', name: 'Back', polygon: rect(xBack, backY, L, backH),
            hinge: hinge(pt(xSpine, backY), pt(xSpine, backY + backH)), parentId: 'spine',
            foldAngle: 90, foldStage: [0.2, 0.5], side: 'outside',
            slits: lockSlits, creases: lockCreases,
        },
        {
            id: 'glue', name: 'Glue Flap',
            polygon: [pt(xBack, backY), pt(0, backY + glueInset), pt(0, backY + backH - glueInset), pt(xBack, backY + backH)],
            hinge: hinge(pt(xBack, backY), pt(xBack, backY + backH)), parentId: 'back',
            foldAngle: 90, foldStage: [0.4, 0.65], side: 'inside',
        },
        ...stripPanels('side-strip', 'Side Strip', sidePoly(xSide), [xSide + 1.0657, xSide + side],
            'front', hinge(pt(xSide, yFront), pt(xSide, yBottom))),
    ];
    return withWindow(panels, 'front', params.options?.window);
}

export function generateTuckRoundLock(params: BoxParams): DielineResult {
    const { L, W, D, t } = dims(params);
    const f = resolveFlaps(params);
    const outer = Math.min(0.8 * t, 0.4);
    return buildDielineResult(tuckRoundLockPanels(params), {
        bleed: f.bleed,
        sizes: {
            inner: { length: Math.max(1, L - 1.2 * t), width: Math.max(1, W - 1.2 * t), depth: Math.max(1, D - 1.2 * t) },
            knife: { length: L, width: W, depth: D },
            outer: { length: L + outer, width: W + outer, depth: D + outer },
            foldOffset: t,
        },
    });
}
