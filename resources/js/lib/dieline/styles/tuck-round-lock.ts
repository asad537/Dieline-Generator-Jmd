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
 * Corrugated B-flute t=3 DXF downloaded from Pacdora 2026-12-24 (signed-in
 * account, no payment), fixture
 * tuck-round-lock-110080-230x10x310-corrugated-b-3mm-reference.dxf, design
 * area 487 x 469.5, cut length 2270.23, crease length 2242. Edge-to-edge
 * vs the paper DXF it differs in: bleed 5 (not 3), glue 8, side strip 9,
 * back 230 x 306.5, lid wall 13 (= W + t), arch straight/rise unchanged
 * (52 + 77.5), mortise slot 22 x 58 r2 centred y=51.5, bottom wall 7
 * (= W - t) + tuck 10 (total 17), round lock r21.5 / neck 10 unchanged,
 * dust-tip outlines and bottom-tuck outline reshaped (see polygons below).
 * Har-flute DXFs downloaded 2026-12-24 (N t=1, F t=1.2, E t=1.5,
 * B t=2.5 and t=3) verified the t-formulas edge to edge: bleed 5, glue 8,
 * side 9, lid W + t, slot (10 + 4t) x (43 + 5t), bottom wall W - t,
 * tuck inset/notch/slit = t, dust crease offset min(t, 1.75), back
 * height max(D - 3.5, D - 2t) (308/307.6/307/306.5/306.5), design area
 * 487 x 469.5 at every flute. Dust-tip spline shoulders between the
 * measured points remain sampled approximations.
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
export function isTuckRoundLockCorrugated(params: BoxParams): boolean {
    const { t } = dims(params);
    return params.measuredEditorStock?.startsWith('corrugated-') ?? t >= 1;
}

export function tuckRoundLockFlapSpecs(params: BoxParams): Record<keyof TuckRoundLockFlaps, [number, number, number]> {
    const { L, W, D, t } = dims(params);
    const F = TUCK_ROUND_LOCK_110080;
    const s = L / 230;
    const corrugated = isTuckRoundLockCorrugated(params);
    const dt = t - 0.5;
    // Corrugated defaults are the B-flute t=3 DXF values, expressed in t so
    // edited thickness (B 2.5-3, E 1.1-2, ...) moves every flap: lid wall
    // W + t, slot 12 + 4dt by 45.5 + 5dt, bottom total 20 - t, bleed 5.
    return {
        glue: [corrugated ? 8 : F.glue, 2, Math.max(10, L / 4)],
        side: [corrugated ? 9 : Math.min(F.side, Math.max(3, W)), 2, Math.max(10, L / 4)],
        lidWall: [corrugated ? W + t : Math.min(F.lidWall, Math.max(3, W + 0.5)), 2, Math.max(12, D / 4)],
        archStraight: [F.archStraight * s, 5, Math.max(20, D / 2)],
        archRise: [F.archRise * s, 5, Math.max(20, D / 2)],
        slotWidth: [corrugated ? F.slotWidth + 4 * dt : F.slotWidth, 3, Math.max(10, L / 4)],
        slotHeight: [(corrugated ? F.slotHeight + 5 * dt : F.slotHeight) * s, 5, Math.max(20, D / 3)],
        bottom: [corrugated ? 20 - t : F.bottom, 4, Math.max(12, D / 4)],
        lockRadius: [Math.min(F.lockRadius * s, L / 4), 4, Math.max(10, L / 3)],
        lockNeck: [Math.min(F.lockNeck, Math.max(3, W)), 2, Math.max(10, L / 4)],
        bleed: [corrugated ? 5 : F.bleed, 0, 10],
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

    // Caliper-driven clearances. Paper: exact DXF values at t = 0.5, small
    // dt drift elsewhere (design areas sweep-verified). Corrugated: the
    // flap defaults already carry the B-flute t=3 DXF values in t (glue 8,
    // side 9 -> width 487; lid W + t; slot 22 x 58 at t=3), so no extra
    // drift. Arch rise is 77.5 in both DXFs; the paper height allowance
    // must not leak into corrugated (it shifted every crease by 0.25).
    const corrugated = isTuckRoundLockCorrugated(params);
    // 0 = paper DXF outline, 1 = B-flute t=3 DXF outline (dust/tuck shape).
    const k = corrugated ? clamp(dt / 2.5, 0, 1) : 0;
    const lerp = (a: number, b: number) => a + (b - a) * k;
    const glue = corrugated ? f.glue : Math.max(2, f.glue + dt * 0.5);
    const side = corrugated ? f.side : Math.max(2, f.side - dt * 0.5);
    const rise = f.archRise + (corrugated ? 0 : TUCK_ROUND_LOCK_CALIBRATION.riseAllowance(t));
    const slotW = corrugated ? f.slotWidth : Math.max(2, f.slotWidth + dt);
    const slotH = corrugated ? f.slotHeight : Math.max(4, f.slotHeight + dt);
    // Round lock r21.5 / neck 10 are identical in both DXFs.
    const lockR = Math.max(3, f.lockRadius);
    const neck = Math.max(2, f.lockNeck);

    // Columns: [glue | back | spine | front | side strip].
    const xBack = glue;
    const xSpine = xBack + L;
    const xFront = xSpine + W;
    const xSide = xFront + L;

    // Rows (top-down): arch flap, lid wall, front, bottom wall + tuck.
    const yArchBase = rise + f.archStraight;
    const yFront = yArchBase + f.lidWall;
    const yBottom = yFront + D;
    // Bottom wall 9.25 (paper) / W - t = 7 at B t=3, tuck 10 in both.
    const bottomWall = corrugated ? Math.max(2, f.bottom - 10) : Math.min(f.bottom * (9.25 / 19.25) + dt * 0.5, f.bottom - 2);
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
    const slotCy = rise - 14.75 - 4.5 * Math.max(0, dt) * (corrugated ? 1 : 0); // slot centre 62.75 paper, 51.5 B-flute
    const slotR = Math.min(2, slotW / 2, slotH / 2); // corner radius 2 in both DXFs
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
    // Dust-tip and bottom-tuck outlines exist in two DXF versions: paper
    // t=0.5 and corrugated B t=3 (angular tips, 3 mm relief, tuck inset
    // 3 mm with 3 mm notch steps). Blend point-by-point by k so edited
    // corrugated thickness moves the cut outline too; k=0/1 are exact.
    const blend = (paper: Pt[], corr: Pt[]): Pt[] =>
        paper.map((q, i) => pt(lerp(q.x, corr[i].x), lerp(q.y, corr[i].y)));
    // Capped t-formulas from the har-flute DXFs (blend alone overshoots):
    const dustOff = corrugated ? Math.min(t, 1.75) : 0.5;
    const relief = corrugated ? t : 0.3;
    const tipX = corrugated ? Math.max(6.5, 8 - t) : 7.5;
    const tipY = corrugated ? Math.min(3.5, 2 + t) : 2.5;
    // Left strip (spine, width W) traced clockwise from its top relief edge.
    const spinePoly = (x0: number): Pt[] => blend([
        pt(x0, yFront + dustOff), pt(x0 + relief, yFront + dustOff), pt(x0 + relief, yFront - 11),
        ...quad(pt(x0 + relief, yFront - 11), pt(x0 + relief, yFront - 13), pt(x0 + 2.3, yFront - 13)),
        pt(x0 + 4.6814, yFront - 13),
        ...quad(pt(x0 + 4.6814, yFront - 13), pt(x0 + 6.5, yFront - 13), pt(x0 + 6.6724, yFront - 11.1896)),
        pt(x0 + tipX, yFront - tipY), pt(x0 + 8.7813, yFront + 0.3142),
        ...quad(pt(x0 + 8.7813, yFront + 0.3142), pt(x0 + 8.8906, yFront + 0.4218), pt(x0 + 8.9343, yFront + 0.5)),
        ...quad(pt(x0 + 8.9343, yFront + 0.5), pt(x0 + 9.1152, yFront + 0.6), pt(x0 + 9.35, yFront + 0.6)),
        ...quad(pt(x0 + 9.35, yFront + 0.6), pt(x0 + W, yFront + 0.6), pt(x0 + W, yFront)),
        pt(x0 + W, yBottom),
        ...quad(pt(x0 + W, yBottom), pt(x0 + W, yBottom - 0.65), pt(x0 + 9.35, yBottom - 0.65)),
        ...quad(pt(x0 + 9.35, yBottom - 0.65), pt(x0 + 9.1152, yBottom - 0.65), pt(x0 + 8.9343, yBottom - 0.5)),
        ...quad(pt(x0 + 8.9343, yBottom - 0.5), pt(x0 + 8.8906, yBottom - 0.4218), pt(x0 + 8.7813, yBottom - 0.3142)),
        pt(x0 + tipX, yBottom + tipY), pt(x0 + 6.5, yBottom + 13), pt(x0 + 4.3, yBottom + 13),
        ...quad(pt(x0 + 4.3, yBottom + 13), pt(x0 + 2.3, yBottom + 13), pt(x0 + 2.3, yBottom + 11)),
        pt(x0 + 2.3, yBottom + 10.5), pt(x0 + 0.3, yBottom + 8.5),
        pt(x0 + relief, yBottom - dustOff), pt(x0, yBottom - dustOff),
    ], [
        pt(x0, yFront + dustOff), pt(x0 + relief, yFront + dustOff), pt(x0 + relief, yFront - 11),
        ...quad(pt(x0 + relief, yFront - 11), pt(x0 + relief, yFront - 13), pt(x0 + 5, yFront - 13)),
        pt(x0 + 2.877, yFront - 13),
        ...quad(pt(x0 + 2.877, yFront - 13), pt(x0 + 4.5, yFront - 13), pt(x0 + 4.834, yFront - 11.412)),
        pt(x0 + tipX, yFront - tipY), pt(x0 + 6.5, yFront),
        ...quad(pt(x0 + 6.5, yFront), pt(x0 + 6.5, yFront + 1.75), pt(x0 + 7.375, yFront + 1.75)),
        ...quad(pt(x0 + 7.375, yFront + 1.75), pt(x0 + 8.25, yFront + 1.75), pt(x0 + 8.25, yFront + 1.75)),
        ...quad(pt(x0 + 8.25, yFront + 1.75), pt(x0 + W, yFront + 1.75), pt(x0 + W, yFront)),
        pt(x0 + W, yBottom),
        ...quad(pt(x0 + W, yBottom), pt(x0 + W, yBottom - 1.75), pt(x0 + 8.25, yBottom - 1.75)),
        ...quad(pt(x0 + 8.25, yBottom - 1.75), pt(x0 + 6.5, yBottom - 1.75), pt(x0 + 6.5, yBottom - 0.875)),
        ...quad(pt(x0 + 6.5, yBottom - 0.875), pt(x0 + 6.5, yBottom), pt(x0 + 6.5, yBottom)),
        pt(x0 + tipX, yBottom + tipY), pt(x0 + 4.5, yBottom + 13), pt(x0 + 7, yBottom + 13),
        ...quad(pt(x0 + 7, yBottom + 13), pt(x0 + 5, yBottom + 13), pt(x0 + 5, yBottom + 11)),
        pt(x0 + 5, yBottom + 9.25), pt(x0 + 3, yBottom + 7.25),
        pt(x0 + relief, yBottom - dustOff), pt(x0, yBottom - dustOff),
    ]);
    // Right strip (side, width `side`) mirrored from the DXF outlines.
    const sidePoly = (x0: number): Pt[] => {
        const xr = x0 + side;
        return blend([
            pt(x0, yFront),
            ...quad(pt(x0, yFront), pt(x0, yFront + 0.6), pt(x0 + 0.65, yFront + 0.6)),
            ...quad(pt(x0 + 0.65, yFront + 0.6), pt(x0 + 0.8848, yFront + 0.6), pt(x0 + 1.0657, yFront + 0.5)),
            ...quad(pt(x0 + 1.0657, yFront + 0.5), pt(x0 + 1.1094, yFront + 0.4218), pt(x0 + 1.2187, yFront + 0.3142)),
            pt(x0 + side - tipX, yFront - tipY), pt(x0 + 3.3276, yFront - 11.1896),
            ...quad(pt(x0 + 3.3276, yFront - 11.1896), pt(x0 + 3.5, yFront - 13), pt(x0 + 5.3186, yFront - 13)),
            pt(xr - 2, yFront - 13),
            ...quad(pt(xr - 2, yFront - 13), pt(xr, yFront - 13), pt(xr, yFront - 11)),
            pt(xr, yBottom + 8.5), pt(xr - 2, yBottom + 10.5), pt(xr - 2, yBottom + 11),
            ...quad(pt(xr - 2, yBottom + 11), pt(xr - 2, yBottom + 13), pt(xr - 4, yBottom + 13)),
            pt(x0 + 3.5, yBottom + 13), pt(x0 + side - tipX, yBottom + tipY), pt(x0 + 1.2187, yBottom - 0.3142),
            ...quad(pt(x0 + 1.2187, yBottom - 0.3142), pt(x0 + 1.1094, yBottom - 0.4218), pt(x0 + 1.0657, yBottom - 0.5)),
            ...quad(pt(x0 + 1.0657, yBottom - 0.5), pt(x0 + 0.8848, yBottom - 0.65), pt(x0 + 0.65, yBottom - 0.65)),
            ...quad(pt(x0 + 0.65, yBottom - 0.65), pt(x0, yBottom - 0.65), pt(x0, yBottom)),
        ], [
            pt(x0, yFront),
            ...quad(pt(x0, yFront), pt(x0, yFront + 1.75), pt(x0 + 1.75, yFront + 1.75)),
            ...quad(pt(x0 + 1.75, yFront + 1.75), pt(x0 + 3.5, yFront + 1.75), pt(x0 + 3.5, yFront + 0.875)),
            ...quad(pt(x0 + 3.5, yFront + 0.875), pt(x0 + 3.5, yFront), pt(x0 + 3.5, yFront)),
            pt(x0 + side - tipX, yFront - tipY), pt(x0 + 5.166, yFront - 11.412),
            ...quad(pt(x0 + 5.166, yFront - 11.412), pt(x0 + 5.5, yFront - 13), pt(x0 + 7.123, yFront - 13)),
            pt(xr - 2, yFront - 13),
            ...quad(pt(xr - 2, yFront - 13), pt(xr, yFront - 13), pt(xr, yFront - 11)),
            pt(xr, yBottom + 7.25), pt(xr - 2, yBottom + 9.25), pt(xr - 2, yBottom + 11),
            ...quad(pt(xr - 2, yBottom + 11), pt(xr - 2, yBottom + 13), pt(xr - 4, yBottom + 13)),
            pt(x0 + 5.5, yBottom + 13), pt(x0 + side - tipX, yBottom + tipY), pt(x0 + 3.5, yBottom),
            ...quad(pt(x0 + 3.5, yBottom), pt(x0 + 3.5, yBottom - 1.75), pt(x0 + 1.75, yBottom - 1.75)),
            ...quad(pt(x0 + 1.75, yBottom - 1.75), pt(x0, yBottom - 1.75), pt(x0, yBottom - 0.875)),
            ...quad(pt(x0, yBottom - 0.875), pt(x0, yBottom), pt(x0, yBottom)),
        ]);
    };

    // Bottom tuck: paper 229 wide / 0.75 notch steps; B-flute 224 wide
    // (inset 3) / 3 notch steps; fold crease spans x+11..x+L-11 in both.
    const tuckSlit = corrugated ? t : 0.75;
    const bottomTuck: Pt[] = blend([
        pt(xFront + 11, yTuck),
        ...quad(pt(xFront + 11, yTuck), pt(xFront + 11, yTuck + 0.75), pt(xFront + 10.5, yTuck + tuckSlit)),
        pt(xFront + 0.5, yTuck + tuckSlit), pt(xFront + 0.5, sheetH - 5),
        ...quad(pt(xFront + 0.5, sheetH - 5), pt(xFront + 0.5, sheetH), pt(xFront + 5.5, sheetH)),
        pt(xFront + L - 5.5, sheetH),
        ...quad(pt(xFront + L - 5.5, sheetH), pt(xFront + L - 0.5, sheetH), pt(xFront + L - 0.5, sheetH - 5)),
        pt(xFront + L - 0.5, yTuck + tuckSlit), pt(xFront + L - 10.5, yTuck + tuckSlit),
        ...quad(pt(xFront + L - 10.5, yTuck + tuckSlit), pt(xFront + L - 11, yTuck + tuckSlit), pt(xFront + L - 11, yTuck)),
    ], [
        pt(xFront + 11, yTuck),
        ...quad(pt(xFront + 11, yTuck), pt(xFront + 9.5, yTuck + 1.5), pt(xFront + 8, yTuck + 3)),
        pt(xFront + 3, yTuck + 3), pt(xFront + 3, sheetH - 5),
        ...quad(pt(xFront + 3, sheetH - 5), pt(xFront + 3, sheetH), pt(xFront + 8, sheetH)),
        pt(xFront + L - 8, sheetH),
        ...quad(pt(xFront + L - 8, sheetH), pt(xFront + L - 3, sheetH), pt(xFront + L - 3, sheetH - 5)),
        pt(xFront + L - 3, yTuck + tuckSlit), pt(xFront + L - 8, yTuck + tuckSlit),
        ...quad(pt(xFront + L - 8, yTuck + 3), pt(xFront + L - 9.5, yTuck + 1.5), pt(xFront + L - 11, yTuck)),
    ]);
    // Relief slits in the bottom wall at the tuck fold ends: 0.75 paper,
    // 3 B-flute (DXF cut lines x+11 / x+L-11 above the fold crease).
    const bottomSlits = [
        { a: pt(xFront + 11, yTuck - tuckSlit), b: pt(xFront + 11, yTuck) },
        { a: pt(xFront + L - 11, yTuck - tuckSlit), b: pt(xFront + L - 11, yTuck) },
    ];

    const backH = Math.max(10, corrugated ? Math.max(D - 3.5, D - 2 * t) : D - 2 * t); // 309 paper; N308 F307.6 E307 B306.5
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
    const dustTopY = yFront + dustOff;
    const dustBottomY = yBottom - dustOff;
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

    // Dust crease end x-offset in the spine strip, measured per flute DXF
    // (N 8.137, F 7.736, E 7.349, B 8.25; paper 8.9343), interpolated.
    const dustCreaseEnd = (() => {
        if (!corrugated) return 8.9343;
        const pts: [number, number][] = [[1, 8.137], [1.2, 7.736], [1.5, 7.349], [2.5, 8.25], [3, 8.25]];
        if (t <= pts[0][0]) return pts[0][1];
        for (let i = 1; i < pts.length; i++) {
            if (t <= pts[i][0]) return pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * (t - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]);
        }
        return 8.25;
    })();

    const panels: Panel[] = [
        { id: 'front', name: 'Front', polygon: rect(xFront, yFront, L, D), foldAngle: 0, side: 'outside' },
        {
            id: 'lid-wall', name: 'Lid Wall', polygon: rect(xFront, yArchBase, L, f.lidWall),
            hinge: hinge(pt(xFront, yFront), pt(xFront + L, yFront)), parentId: 'front',
            foldAngle: 90, foldStage: [0.55, 0.8], side: 'outside',
        },
        {
            // Not a tuck tongue: this flap folds down OUTSIDE the back face
            // after the lid wall has closed over the top, so it folds on its
            // own late stage. Following the lid like a tuck (foldFollow)
            // pre-bent it flat against the back panel while the lid wall was
            // still diagonal, sinking it into that face mid-animation.
            id: 'arch-flap', name: 'Arched Lock Flap', polygon: arch, holes: [slot],
            hinge: hinge(pt(xFront, yArchBase), pt(xFront + L, yArchBase)), parentId: 'lid-wall',
            foldAngle: 90, foldStage: [0.75, 1], side: 'outside',
        },
        {
            id: 'bottom-wall', name: 'Bottom Wall', polygon: rect(xFront, yBottom, L, bottomWall),
            hinge: hinge(pt(xFront, yBottom), pt(xFront + L, yBottom)), parentId: 'front',
            foldAngle: 90, foldStage: [0.3, 0.55], side: 'outside', slits: bottomSlits,
        },
        {
            id: 'bottom-tuck', name: 'Bottom Tuck Flap', polygon: bottomTuck,
            hinge: hinge(pt(xFront + 11, yTuck), pt(xFront + L - 11, yTuck)), parentId: 'bottom-wall',
            foldAngle: 90, foldStage: [0.5, 0.75], side: 'outside',
        },
        ...stripPanels('spine', 'Spine', spinePoly(xSpine), [xSpine + relief, xSpine + dustCreaseEnd],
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
        ...stripPanels('side-strip', 'Side Strip', sidePoly(xSide), [xSide + side - dustCreaseEnd + (W - side), xSide + side],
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
