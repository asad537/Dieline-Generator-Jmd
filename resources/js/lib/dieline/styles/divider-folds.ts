import type { BoxParams, DielineResult, Panel, Pt } from '../../../types/design';
import { resolveFlaps } from '../flaps';
import { arcPoints, polygonsToPath, pt, rect } from '../geometry';
import { buildDielineResult } from '../result';
import { dims, fluteMeasured } from './parts';

/**
 * Inserts/Dividers Folds (Pacdora 311030), built from its downloaded DXF
 * (202 × 154 × 52 mm, B-flute, 3 mm board; sheet 516 × 258 mm, bleed 5 mm).
 *
 *   front wall + corner ─ strap ─ corner + front wall
 *   base L×W   wall D   band 8   wall D   base L×W
 *   back wall + corner ── strap ─ corner + back wall
 *
 * The two L×W bases are joined by the central strip (wall, 8 mm band, wall).
 * Folded, the strip turns back on itself into a double divider wall: the
 * first wall stands at the end of the left base, the band crosses its top,
 * the second wall comes down beside it and the right base extends away on
 * the other side, so the two bases form two trays sharing the divider
 * (2L − band long, W wide, D tall). The corner flaps wrap the divider ends
 * of the front/back walls and the narrow (one board thick) straps tie the
 * two trays' corner flaps together at each side. The straps have no crease
 * in the DXF, so they bend rather than fold on a line.
 *
 * Per-flute DXFs 2026-12-24 (N/F/E/B/C/BE/A + custom, multiwall greyed):
 * overall x258 high, width N511 F511.8 E512 B516 C/BE519 A522 from the
 * centre band (3/3.8/4/8/11/14, flapSpecs). Corner flaps stay 39 mm
 * across flutes at the default size, the corner crease runs
 * 0.5/0.5/1/2/2.5/3 past the base crease, and the strap/central-wall
 * inset is capped at 1.5 mm on thin flutes.
 *
 * Parametric DXFs (sess-1338815756, B-flute): 121.2 x 92.4 x 31.2 ->
 * sheet 312.8 x 154.8, corner flap 23, strap 20.4; 202 x 154 x 52 ->
 * 516 x 258, corner 39, strap 30; 303 x 231 x 78 -> 770 x 387, corner
 * 58, strap 44. Corner flap = floor(3D/4) (flapSpecs); sheet is
 * 2L + 2D + band by W + 2D and every other allowance is size-constant.
 */

const seg = (x0: number, y0: number, x1: number, y1: number) => ({ a: pt(x0, y0), b: pt(x1, y1) });

/** The rounded tab where a corner flap meets its strap: the DXF's two r = t/2 arcs. */
function tabCurve(from: Pt, mid: Pt, to: Pt, toMid = false): Pt[] {
    const r = Math.abs(to.y - mid.y);
    const arc = (centre: Pt, a: Pt, b: Pt): Pt[] => {
        const start = Math.atan2(a.y - centre.y, a.x - centre.x);
        let end = Math.atan2(b.y - centre.y, b.x - centre.x);
        while (end - start > Math.PI) end -= 2 * Math.PI;
        while (end - start < -Math.PI) end += 2 * Math.PI;
        return arcPoints(centre, r, start, end, 8);
    };
    // First arc centre sits a hair inside the corner, as in the DXF entity.
    const c1 = pt(mid.x + Math.sign(from.x - mid.x) * (r - 0.003),
        mid.y + Math.sign(from.y - mid.y) * 0.087);
    const first = arc(c1, from, mid);
    if (toMid) return first;
    const second = arc(pt(to.x, mid.y), mid, to);
    return [...first.slice(0, -1), ...second.slice(0, -1)];
}

export function dividerFoldsPanels(params: BoxParams): Panel[] {
    const { L, W, D, t } = dims(params);
    const f = resolveFlaps(params);
    const band = f.glue;
    const corner = f.cornerFlap;
    const over = fluteMeasured(t, [0.5, 0.5, 1, 2, 2.5, 3], Math.max(0, t - 1));
    const half = fluteMeasured(t, [1.5, 1.5, 1.5, 1.5, 2, 2.5], t / 2);

    const x1 = L;
    const x2 = L + D;
    const x3 = x2 + band;
    const x4 = x3 + D;
    const x5 = x4 + L;
    const fxL = L + over;
    const fxR = x4 - over;
    const ixL = fxL + corner;
    const ixR = fxR - corner;
    const y1 = D;
    const y2 = D + W;
    const y3 = 2 * D + W;

    const wallStage: [number, number] = [0, 0.35];
    const cornerStage: [number, number] = [0.2, 0.55];
    // Pacdora live: H sheet open, V trough at mid, stepped closed — the
    // centre strip must be well into its fold by mid-slider.
    const stripStage: [number, number] = [0.25, 0.7];
    const strapStage: [number, number] = [0.8, 1];

    const outerWall = (left: boolean, front: boolean): Pt[] => {
        const yCrease = front ? y1 : y2;
        const yEdge = front ? y1 - half : y2 + half;
        const yIn = front ? y1 + half : y2 - half;
        if (left) {
            const curve = tabCurve(pt(fxL, yEdge), pt(x1, yCrease), pt(x1 + half, yIn), true);
            return front
                ? [pt(0, 0), pt(fxL, 0), pt(fxL, yEdge), ...curve, pt(0, y1)]
                : [pt(0, y2), ...[...curve].reverse(), pt(fxL, yEdge), pt(fxL, y3), pt(0, y3)];
        }
        const curve = tabCurve(pt(fxR, yEdge), pt(x4, yCrease), pt(x4 - half, yIn), true);
        return front
            ? [pt(fxR, 0), pt(x5, 0), pt(x5, y1), pt(x4, y1), ...[...curve].reverse(), pt(fxR, yEdge)]
            : [pt(fxR, yEdge), ...curve, pt(x4, y2), pt(x5, y2), pt(x5, y3), pt(fxR, y3)];
    };

    const cornerFlap = (left: boolean, front: boolean): Pt[] => front
        ? rect(left ? fxL : ixR, 0, corner, D - half)
        : rect(left ? fxL : ixR, y2 + half, corner, D - half);

    // The rounded tab below each corner crease, bending with its corner flap.
    const cornerTab = (left: boolean, front: boolean): Pt[] => {
        const yEdge = front ? y1 - half : y2 + half;
        const yCrease = front ? y1 : y2;
        const yIn = front ? y1 + half : y2 - half;
        const fx = left ? fxL : fxR;
        const curve = tabCurve(pt(fx, yEdge), pt(left ? x1 : x4, yCrease), pt(left ? x1 + half : x4 - half, yIn));
        return [pt(fx, yEdge), ...curve, pt(fx, yIn)];
    };

    const panels: Panel[] = [
        { id: 'base-left', name: 'Base', polygon: rect(0, y1, L, W), foldAngle: 0, side: 'outside' },
        {
            id: 'wall-left', name: 'Divider wall', polygon: rect(x1, y1 + half, D, W - t),
            parentId: 'base-left', hinge: seg(x1, y1, x1, y2), foldAngle: 90, foldStage: stripStage, side: 'outside',
        },
        {
            id: 'band', name: 'Centre band', polygon: rect(x2, y1 + half, band, W - t),
            parentId: 'wall-left', hinge: seg(x2, y1 + half, x2, y2 - half), foldAngle: 90, foldStage: stripStage, side: 'outside',
        },
        {
            id: 'wall-right', name: 'Divider wall', polygon: rect(x3, y1 + half, D, W - t),
            parentId: 'band', hinge: seg(x3, y1 + half, x3, y2 - half), foldAngle: 90, foldStage: stripStage, side: 'outside',
        },
        {
            id: 'base-right', name: 'Base', polygon: rect(x4, y1, L, W),
            parentId: 'wall-right', hinge: seg(x4, y1, x4, y2), foldAngle: 90, foldStage: stripStage, side: 'outside',
        },
    ];

    for (const front of [true, false]) {
        const side = front ? 'front' : 'back';
        const yCrease = front ? y1 : y2;
        const yEdge = front ? y1 - half : y2 + half;
        panels.push(
            {
                id: `wall-${side}-left`, name: front ? 'Front wall' : 'Back wall',
                polygon: outerWall(true, front), parentId: 'base-left',
                hinge: seg(0, yCrease, x1, yCrease), foldAngle: 90, foldStage: wallStage, side: 'outside',
            },
            {
                id: `corner-${side}-left`, name: 'Corner flap',
                polygon: cornerFlap(true, front), parentId: `wall-${side}-left`,
                hinge: seg(fxL, front ? 0 : y3, fxL, yEdge), foldAngle: 90, foldStage: cornerStage, side: 'outside',
            },
            {
                id: `tab-${side}-left`, name: 'Corner tab',
                polygon: cornerTab(true, front), parentId: `corner-${side}-left`,
                hinge: seg(fxL, yEdge, fxL, front ? y1 + half : y2 - half),
                hingeKind: 'bend', foldAngle: 90, foldStage: cornerStage, side: 'outside',
            },
            {
                id: `strap-${side}`, name: 'Tie strap',
                polygon: rect(ixL, front ? y1 - half : y2 - half, ixR - ixL, 2 * half),
                parentId: `corner-${side}-left`,
                hinge: seg(ixL, front ? y1 - half : y2 - half, ixL, front ? y1 + half : y2 + half),
                // Folded back over its corner flap: at 90 degrees the strap
                // stuck straight across the divider, through the opposite
                // corner flap and floating inside the other tray.
                hingeKind: 'bend', foldAngle: 180, foldStage: strapStage, side: 'outside', stackLayer: 1,
            },
            {
                id: `wall-${side}-right`, name: front ? 'Front wall' : 'Back wall',
                polygon: outerWall(false, front), parentId: 'base-right',
                hinge: seg(x4, yCrease, x5, yCrease), foldAngle: 90, foldStage: wallStage, side: 'outside',
            },
            {
                id: `corner-${side}-right`, name: 'Corner flap',
                polygon: cornerFlap(false, front), parentId: `wall-${side}-right`,
                hinge: seg(fxR, front ? 0 : y3, fxR, yEdge), foldAngle: 90, foldStage: cornerStage, side: 'outside',
            },
            {
                id: `tab-${side}-right`, name: 'Corner tab',
                polygon: cornerTab(false, front), parentId: `corner-${side}-right`,
                hinge: seg(fxR, yEdge, fxR, front ? y1 + half : y2 - half),
                hingeKind: 'bend', foldAngle: 90, foldStage: cornerStage, side: 'outside',
            },
        );
    }
    return panels;
}

export function generateDividerFolds(params: BoxParams): DielineResult {
    const { L, W, D, t } = dims(params);
    const f = resolveFlaps(params);
    const sheet = buildDielineResult(dividerFoldsPanels(params), { bleed: f.bleed, foldPlane: 'center' });
    if (f.bleed === 0) return { ...sheet, bleedPath: '', dxfBleed: true };
    // Pacdora's bleed wraps the sheet but not the tie straps: the notch stops
    // one bleed short of the central walls' ends, as in the DXF.
    const b = f.bleed;
    const over = fluteMeasured(t, [0.5, 0.5, 1, 2, 2.5, 3], Math.max(0, t - 1));
    const ixL = L + over + f.cornerFlap;
    const ixR = L + 2 * D + f.glue - over - f.cornerFlap;
    const width = 2 * L + 2 * D + f.glue;
    const height = 2 * D + W;
    // A strap no wider than twice the bleed closes the notch: the bleed
    // then wraps the whole sheet as a plain rectangle.
    if (ixR - ixL <= 2 * b) {
        const rect = [pt(-b, -b), pt(width + b, -b), pt(width + b, height + b), pt(-b, height + b)];
        return { ...sheet, bleedPath: polygonsToPath([rect]), dxfBleed: true };
    }
    const notchTop = D + t / 2 - b;
    const notchBottom = D + W - t / 2 + b;
    const bleed = [
        pt(-b, -b), pt(ixL + b, -b), pt(ixL + b, notchTop), pt(ixR - b, notchTop),
        pt(ixR - b, -b), pt(width + b, -b), pt(width + b, height + b),
        pt(ixR - b, height + b), pt(ixR - b, notchBottom), pt(ixL + b, notchBottom),
        pt(ixL + b, height + b), pt(-b, height + b),
    ];
    return { ...sheet, bleedPath: polygonsToPath([bleed]), dxfBleed: true };
}
