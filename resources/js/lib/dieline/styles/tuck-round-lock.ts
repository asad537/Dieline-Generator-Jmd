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
 * Thickness calibration for 110080, isolated for recalibration when an exact
 * per-grade/per-flute sweep is available. Recorded design heights (mm) at
 * 230 x 10 x 310 Manufacture: t=0.42 -> 469.27, t=0.5 -> 469.25,
 * t=0.55 -> 469.50; width fixed at 488. The arch rise carries the height
 * allowance; slot/lock/strip clearances move with caliper at every thickness
 * so no two distinct boards share identical geometry. Beyond the recorded
 * points the allowance is extrapolated, capped, and UNVERIFIED.
 */
export const TUCK_ROUND_LOCK_CALIBRATION = {
    points: [
        [0.42, 488.0, 469.27],
        [0.5, 488.0, 469.25],
        [0.55, 488.0, 469.5],
    ] as const,
    /** Extra arch rise from board thickness, relative to t = 0.5. */
    riseAllowance: (t: number): number => {
        if (t <= 0.42) return 0.02 + (0.42 - t) * 0.25;
        if (t <= 0.5) return 0.02 * (0.5 - t) / 0.08;
        return Math.min(2.5, (t - 0.5) * 5);
    },
};

export function tuckRoundLockPanels(params: BoxParams): Panel[] {
    const { L, W, D, t } = dims(params);
    const f = resolveFlaps(params);
    const dt = t - 0.5;

    // Caliper-driven clearances (exact DXF values at t = 0.5).
    const glue = Math.max(2, f.glue + dt * 0.5);
    const side = Math.max(2, f.side - dt * 0.5);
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
    const slotCy = rise * 0.81;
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
    const lockSlits = [
        ...arcSegs(lockCx - neck / 2, Math.PI / 2, Math.PI * 1.5),
        ...arcSegs(lockCx + neck / 2, -Math.PI / 2, Math.PI / 2),
    ];
    const lockCreases = [
        { a: pt(lockCx - neck / 2, lockCy - lockR), b: pt(lockCx - neck / 2, lockCy + lockR) },
        { a: pt(lockCx + neck / 2, lockCy - lockR), b: pt(lockCx + neck / 2, lockCy + lockR) },
    ];

    // Spine / side dust extensions reach past the front's top and bottom.
    const dustTop = yFront - 11;
    const dustBottom = yBottom + 8.5;
    const chamfer = 2;
    const stripPoly = (x0: number, w: number): Pt[] => [
        pt(x0, dustTop + chamfer), pt(x0 + chamfer, dustTop), pt(x0 + w - chamfer, dustTop),
        pt(x0 + w, dustTop + chamfer), pt(x0 + w, dustBottom - chamfer), pt(x0 + w - chamfer, dustBottom),
        pt(x0 + chamfer, dustBottom), pt(x0, dustBottom - chamfer),
    ];

    // Bottom tuck: stepped/notched free edge as in the DXF.
    const inset = 5.5;
    const notch = 2;
    const bottomTuck: Pt[] = [
        pt(xFront, yTuck), pt(xFront + inset, yTuck), pt(xFront + inset, yTuck + notch),
        pt(xFront + inset + notch, sheetH - notch), pt(xFront + inset + notch + 3, sheetH),
        pt(xFront + L - inset - notch - 3, sheetH), pt(xFront + L - inset - notch, sheetH - notch),
        pt(xFront + L - inset, yTuck + notch), pt(xFront + L - inset, yTuck), pt(xFront + L, yTuck),
    ];

    const backH = Math.max(10, D - t);
    const backY = yFront + (D - backH) / 2;
    const glueInset = Math.min(2.75, backH / 8);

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
            hinge: hinge(pt(xFront, yTuck), pt(xFront + L, yTuck)), parentId: 'bottom-wall',
            foldAngle: 90, foldStage: [0.5, 0.75], side: 'outside',
        },
        {
            id: 'spine', name: 'Spine', polygon: stripPoly(xSpine, W),
            hinge: hinge(pt(xFront, yFront), pt(xFront, yBottom)), parentId: 'front',
            foldAngle: 90, foldStage: [0.1, 0.35], side: 'outside',
        },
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
        {
            id: 'side-strip', name: 'Side Strip', polygon: stripPoly(xSide, side),
            hinge: hinge(pt(xSide, yFront), pt(xSide, yBottom)), parentId: 'front',
            foldAngle: 90, foldStage: [0.1, 0.35], side: 'outside',
        },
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
