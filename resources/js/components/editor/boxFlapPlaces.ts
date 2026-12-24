import { bounds, centroid, resolveFlaps } from '@/lib/dieline';
import { cakeGableKnob } from '@/lib/dieline/flapSpecs';
import { dims } from '@/lib/dieline/styles/parts';
import { snap153080Row } from '@/lib/dieline/styles/snap153080Profile';
import type { BoxParams, DielineResult, FlapKey, Panel, Pt } from '@/types/design';

/** Where a flap size goes on the sheet: its number, and the arrow it measures or a lead `to` its feature. */
export type FlapPlace = { at: Pt; line?: { a: Pt; b: Pt }; to?: Pt; alsoTo?: Pt };
/** A label up to this many font sizes wide, from its middle, has room beside the sheet; a longer one, in inches, has not. */
const BESIDE_SHEET = 2.6;

/** The bleed of an upright edge, outwards of it (`s` 1 = right): its label beside the sheet, or a long one under the arrow. */
export function bleedPlace(x: number, s: number, bleed: number, y: number, half: number, font: number): FlapPlace {
    const out = x + s * bleed;
    const at = half > font * BESIDE_SHEET ? { x: out, y: y + font * 1.6 } : { x: out + s * (half + font * 0.6), y };
    return { at, ...(bleed ? { line: { a: { x: Math.min(x, out), y }, b: { x: Math.max(x, out), y } } } : {}) };
}

export type FlapPlaces = Partial<Record<FlapKey, () => FlapPlace | null>>;

/**
 * Where the flap sizes of the boxes in lib/dieline/flapSpecs.ts (and a tuck carton's hang tab and
 * auto lock bottom) are shown on the dieline, seen from the outside. `font` is the numbers' size and
 * `half` half the width of one's label (mm).
 */
export function boxFlapPlaces(result: DielineResult, params: BoxParams, font: number, half: (key: FlapKey) => number): FlapPlaces {
    if (params.rigidCoreProfile === 36201105) {
        const panel = (id: string) => result.panels.find((q) => q.id === id);
        const box = (id: string) => { const p = panel(id); return p ? bounds([p.polygon]) : null; };
        const across = (b: ReturnType<typeof box>, y?: number): FlapPlace | null => b ? {
            at: { x: (b.minX + b.maxX) / 2, y: (y ?? (b.minY + b.maxY) / 2) - font * 1.25 },
            line: { a: { x: b.minX, y: y ?? (b.minY + b.maxY) / 2 }, b: { x: b.maxX, y: y ?? (b.minY + b.maxY) / 2 } },
        } : null;
        const down = (b: ReturnType<typeof box>): FlapPlace | null => b ? {
            at: { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 },
            line: { a: { x: (b.minX + b.maxX) / 2, y: b.minY }, b: { x: (b.minX + b.maxX) / 2, y: b.maxY } },
        } : null;
        const liner = box('liner-base');
        return {
            glue: () => across(box('sleeve-tab-1')),
            tuck: () => down(box('sleeve-top-flap')),
            dust: () => down(box('drawer-top-tab')),
            bleed: () => liner ? bleedPlace(liner.minX, -1, 3, (liner.minY + liner.maxY) / 2, half('bleed'), font) : null,
        };
    }
    if (params.style === 'rigid-double-door-open') {
        const mm = resolveFlaps(params);
        const panel = (id: string) => result.panels.find((q) => q.id === id);
        const at = (x: number, y: number): Pt => ({ x, y });
        const span = (a: Pt, b: Pt, label: Pt): FlapPlace => ({ at: label, line: { a, b } });
        const turnIn = (id: string, key: 'doorInnerTurnIn' | 'doorOuterTurnIn'): FlapPlace | null => {
            const p = panel(id);
            if (!p?.hinge || !p.creases?.length) return null;
            const b = bounds([p.polygon]);
            const x = (b.minX + b.maxX) / 2;
            const crease = p.creases[0].a.y;
            return span(at(x, crease), at(x, crease - mm[key]), at(x + half(key) + font, crease - mm[key] / 2));
        };
        const ear = (id: string, key: 'doorInnerEar' | 'doorOuterEar'): FlapPlace | null => {
            const p = panel(id);
            if (!p?.hinge) return null;
            const b = bounds([p.polygon]);
            const x = p.hinge.a.x;
            const y = b.minY + b.height * 0.32;
            return span(at(x - mm[key], y), at(x, y), at(x - mm[key] / 2, y - font * 1.3));
        };
        const tab = panel('connect-left-tab');
        const tabBox = tab && bounds([tab.polygon]);
        const bleedOn = panel('base-lining-left') ?? panel('lid-lining-left') ?? panel('connect-left-tab') ?? panel('connect-right-tab');
        const bleedBox = bleedOn && bounds([bleedOn.polygon]);
        return {
            doorInnerTurnIn: () => turnIn('base-lining-back', 'doorInnerTurnIn'),
            doorInnerEar: () => ear('base-ear-back-left', 'doorInnerEar'),
            doorOuterTurnIn: () => turnIn('lid-flap-back', 'doorOuterTurnIn'),
            doorOuterEar: () => ear('lid-wing-right-back-ear', 'doorOuterEar'),
            doorConnectionFlap: () => {
                if (!tabBox) return null;
                const y = (tabBox.minY + tabBox.maxY) / 2;
                return span(at(tabBox.minX, y), at(tabBox.maxX, y), at((tabBox.minX + tabBox.maxX) / 2, y - font * 1.3));
            },
            glueAngle: () => tabBox ? { at: at(tabBox.minX - half('glueAngle') - font, tabBox.minY - font * 1.8),
                to: at((tabBox.minX + tabBox.maxX) / 2, tabBox.minY + (mm.doorConnectionFlap - 2) * Math.tan(mm.glueAngle * Math.PI / 180) / 2) } : null,
            bleed: () => bleedBox ? bleedPlace(bleedBox.minX, -1, mm.bleed, (bleedBox.minY + bleedBox.maxY) / 2, half('bleed'), font) : null,
        };
    }
    if (params.style === 'long-sleeve-drawer') {
        // 360210: sleeve length across its floor face, turn-in / wing / seam on
        // the drawer wrap, sheet gap between the two wrap sheets.
        const mm = resolveFlaps(params);
        const box = (id: string) => {
            const p = result.panels.find((q) => q.id === id);
            return p ? bounds([p.polygon]) : null;
        };
        const sleeveFace = box('sleeve-face-3');
        const turnIn = box('drawer-turnin-2');
        const wing = box('drawer-wing-1');
        const seam = box('drawer-seam');
        const end = box('drawer-end');
        const drawerParts = result.panels.filter((q) => q.part === 'drawer');
        const sleeveParts = result.panels.filter((q) => q.part === 'sleeve');
        const drawerBottom = drawerParts.length ? Math.max(...drawerParts.map((q) => bounds([q.polygon]).maxY)) : 0;
        const sleeveTop = sleeveParts.length ? Math.min(...sleeveParts.map((q) => bounds([q.polygon]).minY)) : 0;
        const across = (x0: number, x1: number, y: number): FlapPlace => ({
            at: { x: (x0 + x1) / 2, y: y - font * 1.25 }, line: { a: { x: x0, y }, b: { x: x1, y } },
        });
        const down = (key: FlapKey, x: number, y0: number, y1: number): FlapPlace => ({
            at: { x: x + half(key) + font, y: (y0 + y1) / 2 }, line: { a: { x, y: y0 }, b: { x, y: y1 } },
        });
        return {
            outerLength: () => sleeveFace ? across(
                sleeveFace.minX + (sleeveFace.width - mm.outerLength) / 2,
                sleeveFace.minX + (sleeveFace.width + mm.outerLength) / 2,
                sleeveFace.minY + sleeveFace.height * 0.3,
            ) : null,
            tab: () => turnIn ? across(turnIn.minX, turnIn.minX + mm.tab, turnIn.minY + turnIn.height / 2) : null,
            wing: () => wing ? across(wing.maxX - mm.wing, wing.maxX, wing.minY + wing.height * 0.55) : null,
            glue: () => seam ? down('glue', seam.minX + seam.width * 0.2, seam.minY, seam.minY + mm.glue) : null,
            partGap: () => down('partGap', (end?.maxX ?? 0) - font * 2, drawerBottom + 8, drawerBottom + 8 + mm.partGap),
            bleed: () => end ? bleedPlace(end.maxX, 1, mm.bleed, (end.minY + end.maxY) / 2, half('bleed'), font) : null,
        };
    }
    if (params.style === 'rigid-lid-base' && params.rigidCoreProfile === 36601008) {
        // Blue Details numbers on the wraps: turn-in on the base back turn-in,
        // ear width on its corner ear, bleed beside the lid wrap.
        const mm = resolveFlaps(params);
        const panel = (id: string) => result.panels.find((q) => q.id === id);
        const at = (x: number, y: number): Pt => ({ x, y });
        const turnPanel = panel('base-turnin-back');
        const earPanel = panel('base-ear-back-left');
        const lidRight = panel('lid-right');
        return {
            handCreamTurnIn: () => {
                if (!turnPanel?.creases?.length) return null;
                const b = bounds([turnPanel.polygon]);
                const x = (b.minX + b.maxX) / 2;
                const crease = turnPanel.creases[0].a.y;
                return { at: at(x + half('handCreamTurnIn') + font, crease - mm.handCreamTurnIn / 2),
                    line: { a: at(x, crease), b: at(x, crease - mm.handCreamTurnIn) } };
            },
            handCreamEar: () => {
                if (!earPanel?.hinge) return null;
                const b = bounds([earPanel.polygon]);
                const x = earPanel.hinge.a.x;
                const y = b.minY + b.height * 0.35;
                return { at: at(x - mm.handCreamEar / 2, y - font * 1.3),
                    line: { a: at(x - mm.handCreamEar, y), b: at(x, y) } };
            },
            bleed: () => {
                if (!lidRight) return null;
                const b = bounds([lidRight.polygon]);
                return bleedPlace(b.maxX, 1, mm.bleed, (b.minY + b.maxY) / 2, half('bleed'), font);
            },
        };
    }
    if (params.style === 'double-snap-lock') {
        const f = resolveFlaps(params);
        const { L, W, D } = dims(params);
        const { width, height } = result.overallSize;
        const right = width / 2 + W / 2;
        const top = (height - L) / 2;
        const front = right - W / 2;
        const lockLeft = front - (f.lockSpacing + f.lockTab) / 2;
        const snap = snap153080Row(params);
        const slotTop = snap && 'slotTop' in snap ? snap.slotTop : top;
        const earX = right + D;
        const across = (x0: number, x1: number, y: number): FlapPlace => ({
            at: { x: (x0 + x1) / 2, y: y - font * 1.25 }, line: { a: { x: x0, y }, b: { x: x1, y } },
        });
        const down = (key: FlapKey, x: number, y0: number, y1: number): FlapPlace => ({
            at: { x: x + half(key) + font, y: (y0 + y1) / 2 }, line: { a: { x, y: y0 }, b: { x, y: y1 } },
        });
        return {
            dust: () => down('dust', right + D / 2, top - D - f.dust, top - D),
            lockTab: () => across(lockLeft, lockLeft + f.lockTab, top),
            lockSpacing: () => across(front - f.lockSpacing / 2, front + f.lockSpacing / 2, top - font * 3),
            slot: () => down('slot', lockLeft, slotTop, slotTop + f.slot),
            innerWall: () => across(earX, earX + f.innerWall, height / 2 - font * 2),
            bleed: () => bleedPlace(width, 1, f.bleed, height / 2, half('bleed'), font),
        };
    }
    if (params.style === 'inserts-dividers') {
        const mm = resolveFlaps(params);
        const { L } = dims(params);
        const { width, height } = result.overallSize;
        const mid = mm.glue + L;
        const band = mm.lockOffset;
        const across = (x0: number, x1: number, y: number): FlapPlace => ({
            at: { x: (x0 + x1) / 2, y: y + font * 1.25 },
            line: { a: { x: x0, y }, b: { x: x1, y } },
        });
        const x = mid - mm.lockTab;
        return {
            glue: () => across(0, mm.glue, height / 2),
            glueAngle: () => ({ at: { x: 0, y: -font * 1.5 }, to: { x: mm.glue / 2, y: mm.glue * Math.tan((mm.glueAngle * Math.PI) / 180) / 2 } }),
            lockTab: () => across(x, mid, band),
            lock: () => across(mid, mid + mm.lock, band),
            lockOffset: () => ({ at: { x: x - half('lockOffset') - font, y: band / 2 }, line: { a: { x, y: 0 }, b: { x, y: band } } }),
            bleed: () => bleedPlace(width, 1, mm.bleed, height / 2, half('bleed'), font),
        };
    }
    if (params.style === 'divider-folds') {
        // 311030: corner flap across the front-left corner, centre band across
        // the middle strip, bleed at the right edge.
        const mm = resolveFlaps(params);
        const { L, D, t } = dims(params);
        const { width, height } = result.overallSize;
        const fxL = L + Math.max(0, t - 1);
        const bandX = L + D;
        const across = (x0: number, x1: number, y: number): FlapPlace => ({
            at: { x: (x0 + x1) / 2, y: y + font * 1.25 },
            line: { a: { x: x0, y }, b: { x: x1, y } },
        });
        return {
            cornerFlap: () => across(fxL, fxL + mm.cornerFlap, D / 2),
            glue: () => across(bandX, bandX + mm.glue, height / 2),
            bleed: () => bleedPlace(width, 1, mm.bleed, height / 2, half('bleed'), font),
        };
    }
    if (params.style !== 'flip-top-insert') return stylePlaces(result, params, font, half, params.style);
    // The open square mailer's cut with its lid at the top of the sheet: that one's places, turned round.
    const { width, height } = result.overallSize;
    const turn = (q: Pt): Pt => ({ x: width - q.x, y: height - q.y });
    const panels = result.panels.map((q) => ({
        ...q,
        polygon: q.polygon.map(turn),
        ...(q.hinge ? { hinge: { a: turn(q.hinge.a), b: turn(q.hinge.b) } } : {}),
        ...(q.holes ? { holes: q.holes.map((h) => h.map(turn)) } : {}),
    }));
    const places: FlapPlaces = {};
    for (const [key, place] of Object.entries(stylePlaces({ ...result, panels }, params, font, half, 'square-mailer')) as [FlapKey, () => FlapPlace | null][]) {
        places[key] = () => {
            const found = place();
            return found && { at: turn(found.at), ...(found.line ? { line: { a: turn(found.line.a), b: turn(found.line.b) } } : {}), ...(found.to ? { to: turn(found.to) } : {}) };
        };
    }
    return { ...places, ...linerPlaces(result, params, font, half) };
}

/** The insert's own sizes, on the sheet as it is, and the length of the lock tabs. */
function linerPlaces(result: DielineResult, params: BoxParams, font: number, half: (key: FlapKey) => number): FlapPlaces {
    const mm = resolveFlaps(params);
    const part = (id: string) => {
        const { polygon } = result.panels.find((p) => p.id === id)!;
        return { ...bounds([polygon]), polygon };
    };
    const p = (x: number, y: number): Pt => ({ x, y });
    const [insert, left, back, tabs] = ['insert', 'insert-left', 'insert-back', 'side-right-inner'].map(part);
    const mid = p((insert.minX + insert.maxX) / 2, (insert.minY + insert.maxY) / 2);
    const [rowA, rowB] = [mid.y - mm.linerHeight / 2, mid.y + mm.linerHeight / 2];
    const [top, foot] = [rowA - mm.linerStrip, rowB + mm.linerStrip];
    const across = (x0: number, x1: number, y: number): FlapPlace => ({ at: p((x0 + x1) / 2, y + font * 1.3), line: { a: p(x0, y), b: p(x1, y) } });
    const ends = mid.x - mm.linerStripLength / 2;
    const right = mid.x + mm.linerLength / 2 + font * 0.5;
    const slant = (angle: number, out: number) => out * Math.tan((angle * Math.PI) / 180);
    return {
        // On the right hand inner wall, where the other sizes of the group are not.
        lockTab: () => {
            const edge = tabs.polygon.filter((q) => Math.abs(q.x - tabs.maxX) < 0.01).map((q) => q.y).sort((a, b) => b - a);
            const [y1, y0] = [edge[0] + 1.5, edge[0] + 1.5 - mm.lockTab];
            const x = tabs.maxX + font * 0.4;
            return { at: p(x + half('lockTab') + font * 0.6, (y0 + y1) / 2), line: { a: p(x, y0), b: p(x, y1) } };
        },
        linerRadius: () => {
            const to = left.polygon.reduce((best, q) => (q.x + q.y < best.x + best.y ? q : best));
            return { at: p(left.minX - half('linerRadius') - font * 0.8, left.minY + font * 2), to };
        },
        linerStripLength: () => across(ends, ends + mm.linerStripLength, rowA + font * 0.7),
        linerLength: () => across(mid.x - mm.linerLength / 2, mid.x + mm.linerLength / 2, rowA + font * 3),
        linerHeight: () => ({ at: p(right + half('linerHeight') + font * 0.6, mid.y), line: { a: p(right, rowA), b: p(right, rowB) } }),
        linerStrip: () => ({ at: p(right + half('linerStrip') + font * 0.6, top - font * 0.2), to: p(ends + mm.linerStripLength, top + mm.linerStrip / 2) }),
        linerWall: () => across(ends, ends + mm.linerWall, foot + font * 0.5),
        linerThumb: () => ({ at: p(mid.x - half('linerThumb') - font * 1.4, insert.minY - font * 1.2), to: p(mid.x - mm.linerThumb * 0.95, top - mm.linerThumbDepth * 0.3) }),
        linerThumbDepth: () => ({ at: p(mid.x + half('linerThumbDepth') + font * 1.4, insert.minY - font * 1.2), to: p(mid.x, top - mm.linerThumbDepth) }),
        linerAngle: () => {
            const out = (left.minX + insert.minX) / 2;
            return { at: p(out - font * 0.5, left.maxY + font * 1.2), to: p(out, left.maxY - slant(mm.linerAngle, insert.minX - out)) };
        },
        linerEndAngle: () => {
            const y = (back.minY + back.maxY) / 2;
            return { at: p(back.maxX + half('linerEndAngle') + font, y), to: p(back.maxX - slant(mm.linerEndAngle, y - back.minY), y) };
        },
    };
}

function stylePlaces(result: DielineResult, params: BoxParams, font: number, half: (key: FlapKey) => number, style: BoxParams['style']): FlapPlaces {
    const mm = resolveFlaps(params);
    const panels = new Map(result.panels.map((p) => [p.id, p]));
    const part = (id: string) => {
        const p = panels.get(id)!;
        const b = bounds([p.polygon]);
        return { ...b, panel: p, midX: (b.minX + b.maxX) / 2, midY: (b.minY + b.maxY) / 2 };
    };
    const has = (id: string) => panels.has(id);
    const p = (x: number, y: number): Pt => ({ x, y });
    const middle = (a: Pt, b: Pt) => p((a.x + b.x) / 2, (a.y + b.y) / 2);

    /** An arrow across the sheet, its number below. */
    const across = (x0: number, x1: number, y: number): FlapPlace => ({ at: p((x0 + x1) / 2, y + font * 1.3), line: { a: p(x0, y), b: p(x1, y) } });
    /** An arrow down the sheet, its number beside it. */
    const down = (key: FlapKey, x: number, y0: number, y1: number): FlapPlace => ({
        at: p(x + half(key) + font * 0.6, (y0 + y1) / 2),
        line: { a: p(x, y0), b: p(x, y1) },
    });
    const lead = (at: Pt, to: Pt): FlapPlace => ({ at, to });
    /** A number beside `x` (`s` 1 = starting there, -1 = ending there) with a lead to its feature. */
    const beside = (key: FlapKey, x: number, s: 1 | -1, y: number, to: Pt) => (): FlapPlace => lead(p(x + s * half(key), y), to);
    /** How far a side leaning by `angle` has come in, `out` from its foot. */
    const leaning = (angle: number, out: number) => out * Math.tan((angle * Math.PI) / 180);
    /** An arrow along a slanted edge, set off towards `side`, its number further that way. */
    const along = (key: FlapKey, a: Pt, b: Pt, side: Pt): FlapPlace => {
        const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const m = middle(a, b);
        let n = p(-(b.y - a.y) / len, (b.x - a.x) / len);
        if (n.x * (side.x - m.x) + n.y * (side.y - m.y) < 0) n = p(-n.x, -n.y);
        const off = (q: Pt, d: number) => p(q.x + n.x * d, q.y + n.y * d);
        const label = font * 1.5 + Math.abs(n.x) * half(key) + Math.abs(n.y) * font * 0.3;
        return { at: off(m, label), line: { a: off(a, font * 0.6), b: off(b, font * 0.6) } };
    };
    /** The point of a panel furthest in a direction, e.g. (1, 1) its bottom right corner. */
    const corner = (id: string, dx: number, dy: number): Pt =>
        panels.get(id)!.polygon.reduce((best, q) => (q.x * dx + q.y * dy > best.x * dx + best.y * dy ? q : best));
    /** The lower one of a small tab's two rounded corners, away from its hinge. */
    const tabCorner = (panel: Panel): Pt => {
        const { a, b } = panel.hinge!;
        const m = middle(a, b);
        const c = centroid(panel.polygon);
        const out = Math.hypot(c.x - m.x, c.y - m.y) || 1;
        const len = Math.hypot(b.x - a.x, b.y - a.y) * (b.y > a.y ? 1 : -1) || 1;
        const d = p((c.x - m.x) / out + (b.x - a.x) / len, (c.y - m.y) / out + (b.y - a.y) / len);
        return panel.polygon.reduce((best, q) => (q.x * d.x + q.y * d.y > best.x * d.x + best.y * d.y ? q : best));
    };
    /** The bleed beside a panel's right hand edge. */
    const bleed = (id: string) => (): FlapPlace => bleedPlace(part(id).maxX, 1, mm.bleed, part(id).midY, half('bleed'), font);
    const glue = (): FlapPlace => {
        const b = part('glue');
        return across(b.minX, b.maxX, b.minY + b.height * 0.6);
    };
    const glueAngle = (): FlapPlace => {
        const b = part('glue');
        return lead(p(b.midX, b.maxY + font * 1.1), p(b.midX, b.maxY - (mm.glue * Math.tan((mm.glueAngle * Math.PI) / 180)) / 2));
    };

    switch (style) {
        case 'buttonhole-ampoule': {
            const g = part('glue'), tuck = part('top-tuck'), dust = part('top-dust-right'), dustLeft = part('top-dust-left'), back = part('back'), bottom = part('bottom-left');
            const center = back.minX + mm.notchWidth;
            const da = dustLeft.panel.hinge!.a.x, db = dustLeft.panel.hinge!.b.x, dy = dustLeft.panel.hinge!.a.y;
            const nearDust = (target: Pt) => dustLeft.panel.polygon.reduce((best, q) => Math.hypot(q.x-target.x,q.y-target.y) < Math.hypot(best.x-target.x,best.y-target.y) ? q : best);
            const dustCall = (key: FlapKey, side: -1 | 1, row: number, target: Pt) => lead(
                p(side < 0 ? da - half(key) - font * 1.2 : db + half(key) + font * 1.2, dy - mm.dust + row * font * 1.65), target,
            );
            const tuckCall = (key: FlapKey, side: -1 | 1, row: number, target: Pt) => lead(
                p(side < 0 ? tuck.minX - half(key) - font * 1.2 : tuck.maxX + half(key) + font * 1.2, tuck.minY + row * font * 1.65), target,
            );
            const snapCall = (key: FlapKey, side: -1 | 1, row: number, target: Pt) => lead(
                p(side < 0 ? bottom.minX - half(key) - font * 1.2 : part('bottom-lock').maxX + half(key) + font * 1.2, bottom.minY + row * font * 1.65), target,
            );
            return {
                glue: () => across(g.minX, g.maxX, g.midY),
                glueAngle: () => lead(p(g.minX - half('glueAngle') - font, g.minY - font), g.panel.polygon[1]),
                tuck: () => down('tuck', tuck.midX, tuck.minY, tuck.maxY),
                lock: () => across(tuck.minX, tuck.minX + mm.lock, tuck.maxY + font * 1.4),
                tuckRadius: () => tuckCall('tuckRadius', 1, 0, p(tuck.maxX - mm.tuckRadius * (1 - Math.SQRT1_2), tuck.minY + mm.tuckRadius * (1 - Math.SQRT1_2))),
                tuckAngle: () => tuckCall('tuckAngle', 1, 1, p(tuck.maxX - mm.tuckGap, tuck.midY)),
                tuckGap: () => tuckCall('tuckGap', -1, 0, p(part('top-lid').minX + mm.tuckGap, tuck.maxY)),
                lockOffset: () => tuckCall('lockOffset', -1, 1, p(part('top-lid').minX + mm.lock, tuck.maxY + mm.lockOffset)),
                lockNotch: () => tuckCall('lockNotch', 1, 2, p(part('top-lid').maxX - mm.lock, tuck.maxY + mm.lockNotch)),
                lockRadius: () => tuckCall('lockRadius', -1, 2, p(part('top-lid').minX + mm.lock, tuck.maxY + mm.lockOffset)),
                dust: () => down('dust', dust.midX, dust.minY, dust.maxY),
                dustRadius: () => dustCall('dustRadius', 1, 0, nearDust(p(db - mm.dustGap - mm.dustShoulderWidth, dy - mm.dust))),
                dustAngle: () => dustCall('dustAngle', 1, 1, nearDust(p(db - mm.dustGap - mm.dustShoulderWidth, dy - mm.dust * .65))),
                dustShoulderWidth: () => dustCall('dustShoulderWidth', 1, 2, p(db - mm.dustGap - mm.dustShoulderWidth / 2, dy - mm.dustFoot - mm.dustShoulderHeight)),
                dustShoulderHeight: () => dustCall('dustShoulderHeight', 1, 3, p(db - mm.dustGap - mm.dustShoulderWidth, dy - mm.dustFoot - mm.dustShoulderHeight / 2)),
                dustFoot: () => dustCall('dustFoot', 1, 4, p(db - mm.dustGap, dy - mm.dustFoot / 2)),
                dustGap: () => dustCall('dustGap', 1, 5, p(db - mm.dustGap / 2, dy)),
                dustLidTop: () => dustCall('dustLidTop', -1, 0, p(da + mm.dustLidTop, dy - mm.dust)),
                dustLidGap: () => dustCall('dustLidGap', -1, 1, p(da + mm.dustLidGap, dy - mm.dustLidFoot)),
                dustLidFoot: () => dustCall('dustLidFoot', -1, 2, p(da + mm.dustLidGap, dy - mm.dustLidFoot / 2)),
                dustRelief: () => dustCall('dustRelief', -1, 3, nearDust(p(da,dy))),
                dustOffset: () => dustCall('dustOffset', -1, 4, p(da, dy - mm.dustOffset / 2)),
                tab: () => down('tab', bottom.midX, bottom.maxY - mm.tab, bottom.maxY),
                ampouleSlots: () => snapCall('ampouleSlots', 1, 0, p(bottom.midX, bottom.minY + bottom.height * .35)),
                autoStep: () => {
                    const side = part('bottom-side-left');
                    const flatY = back.maxY + side.width * 21 / 40;
                    return down('autoStep', side.midX, flatY - mm.autoStep, flatY);
                },
                autoAngle: () => snapCall('autoAngle', 1, 1, p(part('bottom-lock').maxX - part('bottom-lock').width * .3, back.maxY + part('bottom-lock').height * .45)),
                autoRadius: () => snapCall('autoRadius', -1, 1, p(bottom.minX + bottom.width * 12 / 45, bottom.maxY)),
                autoTabRadius: () => snapCall('autoTabRadius', -1, 2, p(part('bottom-side-left').minX, back.maxY)),
                autoRelief: () => snapCall('autoRelief', 1, 2, p(part('bottom-side-right').minX, back.maxY)),
                thumbWidth: () => across(center - mm.thumbWidth / 2, center + mm.thumbWidth / 2, back.minY - font * 1.5),
                thumbDepth: () => down('thumbDepth', center + mm.thumbWidth / 2 + font, back.minY, back.minY + mm.thumbDepth),
                notchWidth: () => across(back.minX, center, back.minY + mm.thumbDepth + font * 1.5),
                bleed: () => bleedPlace(part('side-2').maxX, 1, mm.bleed, part('side-2').midY, half('bleed'), font),
            };
        }
        case 'flip-cover-151070': {
            const base = part('base'), cornerFlap = part('front-left'), backCorner = part('back-left'), lid = part('lid'), tuck = part('tuck'), side = part('left-dust');
            // Use the cutout polygons themselves as the source of truth. The old
            // hand-derived positions put the depth arrow beyond the slot and made
            // the setback arrow measure most of the corner flap.
            const lockSlots = (base.panel.holes ?? [])
                .map((hole) => bounds([hole]))
                .sort((a, b) => a.minX - b.minX);
            const [leftSlot, rightSlot] = lockSlots;
            const slotCenter = (slot: NonNullable<typeof leftSlot>) => (slot.minX + slot.maxX) / 2;
            const radiusTarget = p(side.minX + mm.wingRadius * (1 - Math.SQRT1_2), side.maxY - mm.wingRadius * (1 - Math.SQRT1_2));
            return {
                cornerFlap: () => down('cornerFlap', cornerFlap.midX, cornerFlap.minY, cornerFlap.maxY),
                innerWall: () => {
                    const rightCorner = part('back-right');
                    return across(rightCorner.minX, rightCorner.maxX, rightCorner.midY);
                },
                dustGap: () => across(base.minX - mm.dustGap, base.minX, cornerFlap.maxY),
                dustRadius: () => lead(p(base.minX + half('dustRadius') + font * 2, base.minY - font * 2), p(base.minX + mm.dustRadius, base.minY - mm.dustRadius)),
                tuckGap: () => down('tuckGap', backCorner.midX, backCorner.maxY, base.minY),
                tuck: () => down('tuck', tuck.midX, tuck.minY, tuck.maxY),
                tuckRadius: () => lead(p(tuck.minX + font * 3, tuck.minY - font * 2), tuck.panel.polygon[4]),
                mailerSlotWidth: () => leftSlot ? down('mailerSlotWidth', slotCenter(leftSlot), leftSlot.minY, leftSlot.maxY) : null,
                slot: () => leftSlot
                    ? { at: p(slotCenter(leftSlot), base.maxY + font * 3), line: { a: p(leftSlot.minX, base.maxY + font * 1.8), b: p(leftSlot.maxX, base.maxY + font * 1.8) } }
                    : null,
                wingRadius: () => lead(p(side.minX - half('wingRadius') - font * 0.8, radiusTarget.y), radiusTarget),
                lockSpacing: () => leftSlot && rightSlot
                    ? { at: p((slotCenter(leftSlot) + slotCenter(rightSlot)) / 2, base.maxY - font * 0.8), line: { a: p(slotCenter(leftSlot), base.maxY - font * 2), b: p(slotCenter(rightSlot), base.maxY - font * 2) } }
                    : null,
                mailerInnerSetback: () => down('mailerInnerSetback', cornerFlap.midX, cornerFlap.minY, base.maxY),
                dust: () => across(side.minX, side.maxX, side.midY),
                foldOffset: () => {
                    const x0 = base.minX, x1 = lid.panel.hinge!.a.x, y = lid.maxY;
                    return { at: p(x1 + half('foldOffset') + font * 1.2, y - font * 1.5), to: p((x0 + x1) / 2, y), line: { a: p(x0, y), b: p(x1, y) } };
                },
                dustAngle: () => lead(p(side.minX - font * 4, side.minY - font * 3), side.panel.polygon[1]),
                bleed: () => bleedPlace(part('right-dust').maxX, 1, mm.bleed, side.midY, half('bleed'), font),
            };
        }
        case 'flip-top-handle': {
            const base = part('base'), handle = part('handle'), tab = part('lock-tab');
            const hole = bounds([handle.panel.holes![0]]);
            const slot = bounds([part('lid-front').panel.holes![0]]);
            const corner = part('front-left-corner'), rim = part('left-rim'), inner = part('front-inner');
            return {
                // Panel bounds include the side bulges (radius 11–22 by
                // size); the strap itself is handleWidth across.
                handleWidth: () => across(handle.midX - mm.handleWidth / 2, handle.midX + mm.handleWidth / 2, handle.minY + font),
                handleHeight: () => down('handleHeight', handle.midX, handle.minY, handle.maxY),
                hangHoleWidth: () => across(hole.minX, hole.maxX, hole.minY - font),
                hangHoleHeight: () => down('hangHoleHeight', hole.maxX + font, hole.minY, hole.maxY),
                slotHeight: () => down('slotHeight', slot.maxX + font, slot.minY, slot.maxY),
                tuck: () => down('tuck', tab.midX, tab.minY, tab.maxY),
                lidTabWidth: () => across(tab.panel.hinge!.a.x, tab.panel.hinge!.b.x, tab.maxY + font),
                cornerFlap: () => across(corner.minX, base.minX, corner.midY),
                dust: () => across(rim.minX, rim.maxX, rim.midY),
                innerWall: () => down('innerWall', inner.minX + font * 2, inner.minY, inner.maxY),
                bleed: () => bleedPlace(part('right-rim').maxX, 1, mm.bleed, part('right-rim').midY, half('bleed'), font),
            };
        }
        case 'rsc':
        case 'full-overlap':
        case 'half-slotted': {
            const end = has('top-back') ? 'top' : 'bottom';
            const tall = (key: FlapKey, id: string) => () => down(key, part(id).minX + part(id).width * 0.3, part(id).minY, part(id).maxY);
            return {
                glue,
                glueAngle,
                flapMain: tall('flapMain', `${end}-back`),
                flapSide: tall('flapSide', `${end}-side-1`),
                flapSideBottom: tall('flapSideBottom', 'bottom-side-1'),
                slot: () => {
                    // On the front's flap, which has no number of its own.
                    const [flap, x] = [part(`${end}-front`), part('front').maxX];
                    const y = flap.midY;
                    return { at: p(x - mm.slot / 2 - half('slot') - font * 0.6, y), line: { a: p(x - mm.slot / 2, y), b: p(x + mm.slot / 2, y) } };
                },
                foldOffset: () => {
                    const [front, side] = [part('front'), part('side-1')];
                    return lead(p(front.midX, front.maxY - font * 2.5), p(front.midX - half('foldOffset') * 1.5, (front.maxY + side.maxY) / 2));
                },
                bleed: bleed('side-2'),
            };
        }
        case 'five-panel-folder': {
            const base = part('base');
            return {
                lidDepth: () => down('lidDepth', part('lid').midX, part('lid').minY, part('lid').maxY),
                lidFlap: () => down('lidFlap', part('lid-front').midX, part('lid-front').minY, part('lid-front').maxY),
                cornerFlap: () => across(part('front-left').minX, part('front-left').maxX, part('front-left').minY + part('front-left').height * 0.35),
                slotRadius: () => lead(p(base.maxX - half('slotRadius') - font * 2, base.maxY - font * 2.5), p(base.maxX, base.maxY)),
                foldOffset: () => lead(p(base.minX + half('foldOffset') + font * 2, base.minY + font * 2.5), p(base.minX + mm.foldOffset / 2, base.minY)),
                bleed: bleed('right'),
            };
        }
        case 'tuck-auto-lock-bottom':
        case 'tuck-bottom-buckles': {
            const wall = part('back'), glue = part('glue'), side = part('side-1');
            const bottom = part('base-back'), lock = part('base-left');
            const slot = bounds(wall.panel.holes ?? []);
            const radiusY = bottom.maxY - mm.buckleRadius * .293;
            const radiusPoints = bottom.panel.polygon.filter(q => q.x > bottom.minX+bottom.width*.08 && q.x < bottom.midX);
            const radiusPoint = radiusPoints.reduce<Pt | undefined>((best, q) =>
                !best || Math.abs(q.y-radiusY) < Math.abs(best.y-radiusY) ? q : best, undefined);
            const pointer = (key: FlapKey, x: number, y: number, dx: number, dy: number) => () =>
                lead(p(x+dx*(half(key)+font),y+dy*font),p(x,y));
            const auto = style === 'tuck-auto-lock-bottom';
            const tip = auto ? part('Lock back') : null;
            const lockHinge = tip?.panel.hinge;
            return {
                glue: () => across(glue.minX, glue.maxX, glue.midY),
                buckleGlueEnd: pointer('buckleGlueEnd',glue.minX,glue.minY,-1,-2),
                buckleLock: () => down('buckleLock',bottom.midX+bottom.width*.24,bottom.maxY-mm.buckleLock,bottom.maxY),
                buckleStep: pointer('buckleStep',lock.midX,lock.maxY,1,3),
                buckleSideDepth: () => down('buckleSideDepth',lock.maxX-font,lock.maxY-mm.buckleSideDepth,lock.maxY),
                buckleTaper: auto
                    ? pointer('buckleTaper',bottom.minX+bottom.height*.045,bottom.midY,-1,1)
                    : pointer('buckleTaper',lock.midX,lock.maxY-mm.buckleSideDepth,-1,5),
                buckleRadius: () => radiusPoint
                    ? lead(p(radiusPoint.x-half('buckleRadius')-font*2,bottom.maxY+font*3),radiusPoint)
                    : null,
                buckleRootRadius: pointer('buckleRootRadius',side.minX,side.maxY,-1,-2),
                buckleRelief: pointer('buckleRelief',side.maxX,side.maxY,1,-2),
                buckleHandle: () => down('buckleHandle',wall.maxX+half('buckleHandleDepth')*2+font*3,wall.minY,side.minY),
                buckleHandleWidth: () => across(slot.minX,slot.maxX,slot.maxY+font*(auto ? 3.3 : .5)),
                buckleHandleDepth: () => down('buckleHandleDepth',slot.maxX+font,slot.minY,slot.maxY),
                buckleHandleOffset: () => down('buckleHandleOffset',(slot.minX+slot.maxX)/2,wall.minY,slot.minY),
                buckleTopRadius: pointer('buckleTopRadius',wall.minX+mm.buckleTopRadius*.293,wall.minY+mm.buckleTopRadius*.293,-1,-3),
                buckleSlotRadius: auto ? () => ({
                    at: p(slot.minX-half('buckleSlotRadius')-font*2,wall.minY-font*2),
                    to: p(slot.minX+mm.buckleSlotRadius*.293,slot.minY+mm.buckleSlotRadius*.293),
                    alsoTo: p(wall.minX+mm.buckleSlotRadius*.293,wall.minY+mm.buckleSlotRadius*.293),
                }) : pointer('buckleSlotRadius',slot.minX+mm.buckleSlotRadius*.293,slot.minY+mm.buckleSlotRadius*.293,-1,.5),
                bleed: () => bleedPlace(glue.minX,-1,mm.bleed,glue.midY+font*3,half('bleed'),font),
                ...(tip && lockHinge ? {
                    autoGiftRun: () => down('autoGiftRun',bottom.minX+bottom.width*.17,lockHinge.b.y,bottom.maxY),
                    autoGiftTaper: () => {
                        const y = bottom.midY;
                        return {
                            at: p(wall.minX-half('autoGiftTaper')-font,y),
                            line: { a:p(wall.minX,y), b:p(wall.minX+mm.autoGiftTaper,y) },
                        };
                    },
                    autoGiftStep: () => {
                        const x = lockHinge.b.x-font*2.8;
                        return { ...down('autoGiftStep',x,lockHinge.b.y,lockHinge.b.y+mm.autoGiftStep), at:p(x-font*2,lockHinge.b.y+font*3) };
                    },
                    autoGiftTipRadius: pointer('autoGiftTipRadius',tip.panel.polygon.reduce((a,b)=>a.y>b.y?a:b).x,tip.maxY,1,2),
                    autoGiftInset: () => across(side.minX-mm.autoGiftInset,side.minX,tip.midY),
                    autoGiftDiagonal: () => along('autoGiftDiagonal',p(side.minX,side.maxY),lockHinge.a,p(side.minX-font*2,side.maxY-font*4)),
                    autoGiftSide: () => {
                        const innerFoot = lock.panel.polygon.filter(q => Math.abs(q.y-lock.maxY)<.05)
                            .reduce((a,b) => a.x < b.x ? a : b, p(lock.maxX,lock.maxY));
                        const y = innerFoot.y+font*1.6;
                        return {
                            ...across(side.minX,innerFoot.x,y),
                            at: p(side.maxX-font*2,y+font*1.3),
                            to: p(innerFoot.x,innerFoot.y),
                        };
                    },
                    buckleRootRadius: pointer('buckleRootRadius',wall.minX,wall.maxY,-1,-2),
                    buckleRelief: () => {
                        const x = wall.minX+wall.width*.24;
                        return {
                            ...down('buckleRelief',x,wall.maxY,wall.maxY+mm.buckleRelief),
                            at: p(x,wall.maxY-font*3.7),
                            to: p(x,wall.maxY+mm.buckleRelief/2),
                        };
                    },
                    autoGiftClearance: pointer('autoGiftClearance',(lockHinge.a.x+lockHinge.b.x)/2,(lockHinge.a.y+lockHinge.b.y)/2,-1,-1),
                    autoGiftHandleInset: () => across(wall.minX,slot.minX,slot.maxY+font*.5),
                } : {}),
            };
        }
        case 'house-gift': {
            const wall = part('back');
            const roof = part('roof-0');
            const base = part('bottom-2');
            const slot = roof.panel.holes?.[0];
            const slotBounds = slot ? bounds([slot]) : null;
            const wing = panels.get('bottom-2-wing')?.hinge;
            const reinforcement = panels.get('bottom-1-wing')?.hinge;
            const corner = p(wing ? wall.maxX : wall.maxX + .4, wall.maxY);
            const diagonal = mm.houseReinforcement / Math.sqrt(2);
            const lock = part('bottom-1');
            const stepY = reinforcement?.a.y ?? wall.maxY + lock.width / 2;
            const pointer = (key: FlapKey, target: Pt, row: number, side = 1) => () =>
                lead(p(target.x + side*(half(key)+font*2), target.y + row*font), target);
            const tipY = wing ? base.maxY : base.maxY + mm.houseTabDepth;
            const shoulderY = tipY - mm.houseTabDepth;
            const centre = wing ? part('front').midX : base.midX;
            const slotY = wall.maxY-mm.houseSlotDepth;
            return {
                glue: () => across(wall.minX-mm.glue, wall.minX, wall.midY),
                houseGlueEnd: pointer('houseGlueEnd', p(wall.minX-mm.glue, wall.minY + mm.houseGlueEnd * (wing ? 1 : .35)), -1, -1),
                houseLockStep: () => down('houseLockStep', lock.midX-font*2, stepY, stepY + mm.houseLockStep),
                houseLockTaper: pointer('houseLockTaper', p(wall.minX+wall.width*.025, part('bottom-0').midY), 2, -1),
                houseLockInset: () => across(wall.maxX, wall.maxX+mm.houseLockInset, lock.maxY-font),
                houseSideTaper: pointer('houseSideTaper', p(lock.maxX-lock.width*.09, lock.midY), 4),
                houseLockClearance: pointer('houseLockClearance', reinforcement?.b ?? p(corner.x+diagonal, corner.y+diagonal), 2),
                houseLockRadius: pointer('houseLockRadius', p(wall.maxX, corner.y), -3),
                houseLockRelief: pointer('houseLockRelief', p(lock.maxX, wall.maxY), -1),
                houseTabTip: () => across(centre-Math.min(mm.houseTabTip, mm.houseGableTab)/2, centre+Math.min(mm.houseTabTip, mm.houseGableTab)/2, tipY+font*.65),
                houseSlotLength: () => ({
                    ...across(wall.midX-mm.houseSlotLength/2, wall.midX+mm.houseSlotLength/2, slotY-font*.7),
                    at: p(wall.midX, slotY-font*2),
                }),
                houseSlotDepth: () => ({
                    ...down('houseSlotDepth', wall.midX+mm.houseSlotLength/2, slotY, wall.maxY),
                    at: p(wall.midX+mm.houseSlotLength/2+half('houseSlotDepth')+font*2, wall.maxY+font),
                    to: p(wall.midX+mm.houseSlotLength/2, (slotY+wall.maxY)/2),
                }),
                houseTabAngle: () => {
                    const axis = part('front').maxX;
                    const y = base.midY;
                    const crease = (wing?.a.x ?? axis-.5)-(y-(wing?.a.y ?? part('front').maxY))*Math.tan(mm.houseTabAngle*Math.PI/180);
                    return {
                        at: p(axis+half('houseTabAngle')+font*2, y-font*1.4),
                        line: { a: p(crease,y), b: p(axis,y) },
                        to: p((crease+axis)/2,y),
                    };
                },
                houseTabDepth: () => ({
                    ...down('houseTabDepth', centre+mm.houseGableTab/2, shoulderY, tipY),
                    at: p(centre+mm.houseGableTab/2+half('houseTabDepth')+font*2, shoulderY-font),
                    to: p(centre+mm.houseGableTab/2, (shoulderY+tipY)/2),
                }),
                roofGlue: () => across(roof.minX-mm.roofGlue, roof.minX, roof.midY),
                roof: () => down('roof', roof.minX+roof.width*.25, roof.minY, roof.maxY),
                houseRibbonSlot: () => slotBounds ? {
                    at: p(slotBounds.minX-half('houseRibbonSlot')-font, slotBounds.maxY+font),
                    to: p(slotBounds.minX, (slotBounds.minY+slotBounds.maxY)/2),
                    line: { a: p(slotBounds.minX,slotBounds.minY), b: p(slotBounds.minX,slotBounds.maxY) },
                } : null,
                houseRibbonLength: () => slotBounds ? across(slotBounds.minX, slotBounds.maxX, slotBounds.maxY + font) : null,
                houseRibbonOffset: () => slotBounds ? down('houseRibbonOffset', slotBounds.maxX, roof.minY, slotBounds.minY) : null,
                houseRibbonRadius: () => slotBounds ? lead(p(slotBounds.minX-half('houseRibbonRadius')-font, slotBounds.minY-font), p(slotBounds.minX+mm.houseRibbonRadius*.293, slotBounds.minY+mm.houseRibbonRadius*.293)) : null,
                houseGableTab: () => ({
                    ...across(centre-mm.houseGableTab/2, centre+mm.houseGableTab/2, shoulderY-font*.35),
                    at: p(centre, shoulderY-font*1.4),
                }),
                houseReinforcement: () => ({
                    at: p(corner.x + half('houseReinforcement') + font, corner.y - font*.65),
                    line: { a: corner, b: p(corner.x+diagonal, corner.y+diagonal) },
                }),
                bleed: () => bleedPlace(part('side-2').maxX, 1, mm.bleed, wall.midY, half('bleed'), font),
            };
        }
        case 'fefco-0409': {
            const topLeft = part('left-top-flap'), topBase = part('base-top-flap');
            const topLid = part('cover-top-flap');
            const end = part('end');
            const creaseY = topLeft.maxY;
            const bodyLength = part('left').height;
            const notchHalf = Math.min(mm.fefcoThumbDepth, bodyLength / 2);
            const notchY = creaseY + Math.max(notchHalf, Math.min(bodyLength - notchHalf, mm.fefcoThumbOffset));
            const notchX = end.maxX - Math.min(mm.fefcoThumbRadius, end.width * 0.5);
            const taperedTip = topLeft.panel.polygon.filter((v) => v.y === topLeft.minY).at(-1);
            const angleTarget = p(taperedTip?.x ?? topLeft.maxX, topLeft.minY);
            const radiusTarget = p(topLeft.maxX, topLeft.maxY);
            return {
                cornerFlap: () => down('cornerFlap', topLeft.midX, topLeft.minY, topLeft.maxY),
                fefcoCornerAngle: () => lead(p(topLeft.maxX + half('fefcoCornerAngle') + font * 1.5, topLeft.minY - font * 2.2), angleTarget),
                fefcoCornerRadius: () => lead(p(topLeft.maxX + half('fefcoCornerRadius') + font * 2, topLeft.maxY + font * 1.5), radiusTarget),
                fefcoThumbDepth: () => ({ at: p(notchX - half('fefcoThumbDepth') - font * 0.7, notchY), line: { a: p(notchX - font * 0.3, notchY), b: p(notchX - font * 0.3, notchY + notchHalf) } }),
                fefcoThumbRadius: () => lead(p(end.maxX + half('fefcoThumbRadius') + font, notchY + font * 2), p(notchX, notchY)),
                fefcoThumbOffset: () => ({ at: p(end.maxX + half('fefcoThumbOffset') + font * 2, (creaseY + notchY) / 2), line: { a: p(end.maxX + font * 0.8, creaseY), b: p(end.maxX + font * 0.8, notchY) } }),
                lidDepth: () => down('lidDepth', topLid.midX, topLid.minY, topLid.maxY),
                foldOffset: () => ({ at: p(topBase.minX + half('foldOffset') + font * 3, creaseY + font * 1.8), to: p(topBase.minX + font * 1.5, (creaseY + topBase.maxY) / 2), line: { a: p(topBase.minX + font * 1.5, creaseY), b: p(topBase.minX + font * 1.5, topBase.maxY) } }),
                fefcoSecondLayerOffset: () => ({ at: p(topLid.minX + half('fefcoSecondLayerOffset') + font * 3, creaseY + font * 1.8), to: p(topLid.minX + font * 1.5, (creaseY + topLid.maxY) / 2), line: { a: p(topLid.minX + font * 1.5, creaseY), b: p(topLid.minX + font * 1.5, topLid.maxY) } }),
                bleed: () => bleedPlace(end.maxX, 1, mm.bleed, end.minY + end.height * 0.15, half('bleed'), font),
            };
        }
        case 'four-corner-tray': {
            const base = part('base');
            const [back, front] = [part('back'), part('front')];
            // On the lower flaps: the canvas' legend is at the top left.
            const tab = part('tab-front-left');
            const tabR = part('tab-front-right');
            return {
                tab: () => across(tab.minX, tab.maxX, tab.minY + tab.height * 0.45),
                tabAngle: () =>
                    lead(p(tab.midX, tab.maxY + font * 1.6), p(tab.midX, tab.maxY - (mm.tab / 2) * Math.tan((mm.tabAngle * Math.PI) / 180))),
                tabRadius: () => lead(p(tabR.midX, tabR.midY), corner('tab-front-right', 1, 1)),
                thumbWidth: () => across(back.midX - mm.thumbWidth / 2, back.midX + mm.thumbWidth / 2, back.minY + mm.thumbDepth + font * 0.6),
                thumbDepth: () => down('thumbDepth', front.midX, front.maxY - mm.thumbDepth, front.maxY),
                foldOffset: () => lead(p(base.minX + half('foldOffset') + font * 2, base.minY + font * 2.5), p(base.minX + mm.foldOffset / 2, base.minY)),
                foldAngle: () => {
                    const run = Math.min(front.height / Math.tan((mm.foldAngle * Math.PI) / 180), front.width / 2);
                    return lead(p(front.minX + run * 0.5 + half('foldAngle') + font * 1.8, front.midY), p(front.minX + run / 2, front.midY));
                },
                slotRadius: () => lead(p(base.maxX - half('slotRadius') - font * 2, base.maxY - font * 2.5), p(base.maxX, base.maxY)),
                bleed: bleed('right'),
            };
        }
        case 'seal-end': {
            const side1 = part('side-1');
            const [shutBack, shutFront] = [part('bottom-back'), part('bottom-front')];
            const [dust, dust2] = [part('bottom-dust-side-1'), part('bottom-dust-side-2')];
            return {
                roof: () => down('roof', part('top-back').midX, part('top-back').minY, part('top-back').maxY),
                ridge: () => down('ridge', part('top-back-lip').midX, part('top-back-lip').minY, part('top-back-lip').maxY),
                ridgeTab: () => down('ridgeTab', part('top-front-tab').midX, part('top-front-tab').minY, part('top-front-tab').maxY),
                closure: () => down('closure', shutFront.midX, shutFront.minY, shutFront.maxY),
                closureAngle: () => {
                    const lean = (shutBack.height / 2) * Math.tan((mm.closureAngle * Math.PI) / 180);
                    return lead(p(shutBack.maxX - half('closureAngle') - font * 2.5, shutBack.midY), p(shutBack.maxX - lean, shutBack.midY));
                },
                closureRadius: () => lead(p(shutFront.minX + half('closureRadius') + font, shutFront.maxY + font * 1.7), corner('bottom-front', -1, 1)),
                dust: () => down('dust', dust.minX + dust.width * 0.25, dust.minY, dust.maxY),
                dustAngle: () => lead(p(dust2.midX + font, dust2.midY), p(dust2.minX + (dust2.height / 2) * Math.tan((mm.dustAngle * Math.PI) / 180), dust2.midY)),
                dustRadius: () => lead(p(dust.midX, dust.maxY + font * 2), corner('bottom-dust-side-1', 1, 1)),
                dustGap: () => lead(p(side1.midX, side1.maxY - font * 1.8), p(side1.minX + mm.dustGap / 2, side1.maxY)),
                glue,
                glueAngle,
                roofGlue: () => across(part('top-glue-ext').minX, part('top-glue-ext').maxX, part('top-glue-ext').minY + font * 0.8),
                foldOffset: () => lead(p(side1.midX, side1.maxY - font * 1.8), p(side1.maxX, side1.maxY + mm.foldOffset)),
                bleed: bleed('side-2'),
            };
        }
        case 'cake-gable': {
            const size = dims(params);
            const [notch, side, tongue, handle, roof, end, end2] = ['bottom-back', 'bottom-side-1', 'bottom-front', 'back-handle', 'back-roof', 'end-1', 'end-2'].map(part);
            // 11229001 opens to the roof crease, so the grip may be a
            // notch in the mask instead of a separate interior ring.
            const gripBounds = (face: typeof handle) => {
                const ring = face.panel.holes?.[0];
                if (ring) return bounds([ring]);
                return bounds([[p(face.midX - mm.handleWidth / 2, face.maxY - mm.handleHeight),
                    p(face.midX + mm.handleWidth / 2, face.maxY)]]);
            };
            const grip = gripBounds(handle);
            const slit = bounds([panels.get('end-1')!.holes![0]]);
            const crease = part('back').panel.hinge!.a.x;
            const foot = part('back').maxY;
            const knob = p(handle.minX + mm.hookRadius, handle.maxY - cakeGableKnob(size.t, mm));
            // The handles' sizes are shared out over the two of them.
            const other = part('front-handle');
            const grip2 = gripBounds(other);
            const above = handle.minY - font * 1.6;
            /** On the right hand edge of the handle, above its knob. */
            const high = mm.ridge * 0.15;
            const slope = p(handle.maxX - leaning(mm.tabAngle, mm.ridge - high), handle.minY + high);
            // The round foot of the side flap, beside the middle of its wall.
            const inner = side.minX + size.W / 2 + mm.lockOffset;
            return {
                glue,
                glueAngle,
                notchDepth: () => down('notchDepth', notch.midX - font * 1.5, notch.maxY - mm.notchDepth, notch.maxY),
                shoulder: () => across(notch.minX, notch.minX + mm.shoulder, notch.maxY - mm.notchDepth - font),
                sideTab: () => ({ at: p(side.maxX - half('sideTab') - font, side.maxY + font * 1.6), line: { a: p(side.maxX - font * 2, side.maxY - mm.sideTab), b: p(side.maxX - font * 2, side.maxY) } }),
                lockOffset: () => lead(p(side.minX + font * 1.6, side.maxY - mm.sideTab - font), p(inner, side.maxY - mm.sideTab / 2)),
                sideTabRadius: () => lead(p(notch.minX + mm.shoulder, notch.maxY + font * 1.8), p(notch.minX + mm.shoulder - mm.sideTabRadius * 0.3, notch.maxY - mm.sideTabRadius * 0.3)),
                tongueRadius: () => lead(p(tongue.midX, tongue.maxY + font * 1.8), p(tongue.maxX - mm.shoulder - mm.tongueRadius * 0.3, tongue.maxY - mm.tongueRadius * 0.3)),
                baseRadius: beside('baseRadius', crease - font * 1.5, -1, foot - font * 2.2, p(crease - mm.baseRadius * 0.7, foot + mm.baseRaise)),
                baseRaise: beside('baseRaise', crease + font * 1.5, 1, foot - font * 2.2, p(crease, foot + mm.baseRaise / 2)),
                ridge: () => down('ridge', grip2.maxX + font * 0.8, other.minY, other.maxY),
                hookRadius: () => lead(p(knob.x, above), p(knob.x, knob.y - mm.hookRadius)),
                handleWidth: () => across(grip.minX, grip.maxX, handle.maxY + font * 1.6),
                handleHeight: () => down('handleHeight', grip.minX + grip.width / 2, grip.minY, grip.maxY),
                tabAngle: () => lead(p(slope.x + font, above), slope),
                rootRadius: () => lead(p(other.minX, above), p(other.minX + 2 * mm.hookRadius + mm.rootRadius, knob.y + mm.rootRadius)),
                handleRadius: () => lead(p(grip2.maxX + font, above), p(grip2.maxX - mm.handleRadius * 0.3, grip2.minY + mm.handleRadius * 0.3)),
                slitRadius: beside('slitRadius', crease + font * 1.5, 1, roof.maxY + font * 2.5, p(crease, roof.maxY - mm.slitRadius)),
                handleTop: () => ({ at: p(end.maxX - font, slit.minY - mm.handleTop / 2), line: { a: p(end.midX, end.minY), b: p(end.midX, slit.minY) } }),
                tabTopRadius: () => lead(p(end.minX, end.minY - font * 1.2), p(end.midX - mm.tabTopRadius * 0.7, end.minY + mm.tabTopRadius * 0.3)),
                slot: () => ({ ...across(slit.minX, slit.maxX, (slit.minY + slit.maxY) / 2), at: p(end.midX, slit.maxY + font * 1.6) }),
                closureAngle: () => lead(p(end2.midX, roof.maxY - font * 2.5), p(end2.midX, roof.maxY)),
                bleed: bleed('side-2'),
            };
        }
        case 'cord-gable': {
            const [back, notch, side1, side2] = ['back', 'bottom-back', 'bottom-side-1', 'bottom-side-2'].map(part);
            const [slope, band, cord] = ['front-roof', 'front-band', 'back-band'].map(part);
            const holes = (id: string) => panels.get(id)!.holes!.map(centroid).sort((a, b) => a.x - b.x);
            // 112047 B-flute has a straight edge running into the rounded
            // foot. The short side tab is part of the same preview face.
            const tip = (n: 1 | 2) => {
                const split = panels.get('bottom-side-' + n + '-tab')?.hinge;
                if (split) return split;
                const flap = n === 1 ? side1 : side2;
                const shoulder = flap.panel.polygon.find(q => Math.abs(q.y - (flap.maxY - mm.sideTab)) < .001);
                const x = shoulder?.x ?? flap.midX;
                return { a: p(x, flap.maxY - mm.sideTab), b: p(x, flap.maxY) };
            };
            return {
                glue,
                glueAngle,
                roof: () => down('roof', slope.minX + slope.width * 0.35, slope.minY, slope.maxY),
                ridge: () => down('ridge', band.minX + band.width * 0.06, band.minY, band.maxY),
                gableHeight: () => down('gableHeight', part('side-1-gable').midX, part('side-1-gable').minY, part('side-1-gable').maxY),
                cordSpacing: () => {
                    const [a, b] = holes('back-band');
                    return { at: p(cord.midX, cord.maxY + font * 1.2), line: { a, b } };
                },
                cordRadius: () => {
                    const [, b] = holes('front-band');
                    return lead(p(b.x, band.maxY + font * 1.2), p(b.x + mm.cordRadius * 0.7, b.y + mm.cordRadius * 0.7));
                },
                // Square across the wing, from its crease to the cut beside it.
                roofGlue: () => {
                    const wing = part('side-1-wing-a');
                    const { a: foot, b: top } = wing.panel.hinge!;
                    const cut = wing.panel.polygon.filter((q) => Math.hypot(q.x - foot.x, q.y - foot.y) > 0.5 && Math.hypot(q.x - top.x, q.y - top.y) > 0.5);
                    const m = middle(cut[0], cut[1]);
                    const [dx, dy] = [top.x - foot.x, top.y - foot.y];
                    const u = ((m.x - foot.x) * dx + (m.y - foot.y) * dy) / (dx * dx + dy * dy);
                    return { at: p(part('side-1-gable').midX, wing.minY - font * 1.2), line: { a: m, b: p(foot.x + u * dx, foot.y + u * dy) } };
                },
                notchWidth: () => across(notch.midX - mm.notchWidth / 2, notch.midX + mm.notchWidth / 2, notch.maxY - mm.notchDepth - font * 2.2),
                notchDepth: () => ({ at: p(notch.midX, notch.maxY + font * 1.6), line: { a: p(notch.midX, notch.maxY - mm.notchDepth), b: p(notch.midX, notch.maxY) } }),
                sideTab: () => {
                    const { a, b } = tip(1);
                    return along('sideTab', a, b, centroid(side1.panel.polygon));
                },
                sideTabRadius: () => lead(p(side1.midX, side1.maxY + font * 1.6),
                    has('bottom-side-1-tab') ? tabCorner(panels.get('bottom-side-1-tab')!) : corner('bottom-side-1', -1, 1)),
                tabAngle: () => {
                    const { a, b } = tip(2);
                    const out = (mm.sideTab / 2) * Math.tan((mm.tabAngle * Math.PI) / 180);
                    return lead(p(side2.midX, side2.maxY + font * 1.6), p(a.x + out, Math.min(a.y, b.y) + mm.sideTab / 2));
                },
                tongueRadius: () => lead(p(part('bottom-front-tab').midX, part('bottom-front-tab').maxY + font * 1.6), tabCorner(panels.get('bottom-front-tab')!)),
                lockGap: () => lead(p(back.midX, back.maxY - font * 1.8), p(back.maxX - mm.lockGap / 2, back.maxY + 1)),
                bleed: bleed('side-2'),
            };
        }
        case 'flip-top-gift': {
            // The lid is to the right: 'left' parts are along the top of the sheet, 'right' ones along its foot.
            const [ear, inner, dust, dust2, front, back, lid] = ['ear-back-left', 'side-left-inner', 'lid-dust-left', 'lid-dust-right', 'lid-front-ear-left', 'back', 'lid'].map(part);
            // The slots along the upper side wall, from the left, and those along the lower one.
            const holes = panels.get('base')!.holes!.map((h) => bounds([h])).sort((a, b) => a.minY - b.minY || a.minX - b.minX);
            const slots = holes.slice(0, holes.length / 2);
            const other = holes[slots.length];
            const last = slots[slots.length - 1];
            const mid = (s: (typeof slots)[number]) => (s.minX + s.maxX) / 2;
            const below = slots[0].maxY + font * 0.8;
            const gap = p(back.minX, part('base').minY);
            const tip = (y: number, key: FlapKey, x: number, y0: number): FlapPlace => ({ at: p(x + half(key) + font * 0.6, y), line: { a: p(x, y0), b: p(x, inner.maxY) } });
            return {
                cornerFlap: () => down('cornerFlap', ear.minX + font * 0.5, ear.minY, ear.maxY),
                gapWidth: beside('gapWidth', gap.x - font * 1.5, -1, gap.y + font * 2, p(gap.x + mm.gapHeight / 2, gap.y + mm.gapWidth / 4)),
                gapHeight: beside('gapHeight', gap.x - font, -1, gap.y - font * 2.2, p(gap.x + mm.gapHeight / 2, gap.y - font * 0.6)),
                gapRadius: beside('gapRadius', gap.x + font * 1.5, 1, gap.y + font * 2, p(gap.x + mm.gapHeight * 0.85, gap.y + mm.gapWidth * 0.35)),
                lockCount: () => lead(p(mid(other), other.minY - font * 2), p(mid(other), (other.minY + other.maxY) / 2)),
                slot: () => across(slots[0].minX, slots[0].maxX, below),
                lockSpacing: () => across(mid(slots[0]), mid(slots[1] ?? slots[0]), below + font * 3),
                slotRadius: beside('slotRadius', last.maxX + font, 1, last.maxY + font * 1.6, p(last.maxX, last.maxY)),
                innerWall: () => tip(inner.minY + font, 'innerWall', inner.minX + font, inner.minY),
                innerBody: () => tip(inner.minY + font * 2.9, 'innerBody', inner.midX, inner.maxY - mm.innerBody),
                innerSetback: beside('innerSetback', inner.maxX + font * 1.4, 1, inner.midY, p(inner.maxX + mm.innerSetback / 2, inner.midY)),
                lidFlap: () => down('lidFlap', dust.midX, dust.minY, dust.maxY),
                dustAngle: () => {
                    const { a, b } = dust2.panel.hinge!;
                    return lead(p(dust2.midX + font * 2.4, dust2.midY), p(Math.max(a.x, b.x) - leaning(mm.dustAngle, mm.lidFlap / 2), dust2.midY));
                },
                backAngle: () => {
                    const { a, b } = dust2.panel.hinge!;
                    return lead(p(dust2.midX - font * 2.4, dust2.midY), p(Math.min(a.x, b.x) + leaning(mm.backAngle, mm.lidFlap / 2), dust2.midY));
                },
                dustRadius: () => lead(p(dust.midX - font * 1.5, dust.maxY + font * 1.6), corner('lid-dust-left', -1, -1)),
                rootRadius: beside('rootRadius', dust.maxX - font, -1, dust.maxY + font * 3.6, p(dust.maxX - mm.rootRadius * 0.7, dust.maxY - mm.rootRadius * 0.7)),
                stepRadius: beside('stepRadius', lid.maxX - font * 1.5, -1, lid.maxY - font * 2, p(lid.maxX, lid.maxY)),
                wing: () => down('wing', front.midX, front.minY, front.maxY),
                wingRadius: () => lead(p(front.midX, front.maxY + font * 1.6), corner('lid-front-ear-left', -1, -1)),
                bleed: bleed('lid-front'),
            };
        }
        case 'square-mailer': {
            // The lid is at the foot of the sheet: 'left' parts are on its right, 'right' ones on its left.
            const [ear, inner, dust, dust2, wing, wing2] = ['ear-front-left', 'side-left-inner', 'lid-dust-left', 'lid-dust-right', 'lid-front-ear-left', 'lid-front-ear-right'].map(part);
            const [base, lid] = ['base', 'lid'].map(part);
            // The slots along the right side wall, from the top, and those along the left one.
            const holes = panels.get('base')!.holes!.map((h) => bounds([h])).sort((a, b) => b.minX - a.minX || a.minY - b.minY);
            const slots = holes.slice(0, holes.length / 2);
            const other = holes[slots.length];
            const last = slots[slots.length - 1];
            const mid = (s: (typeof slots)[number]) => (s.minY + s.maxY) / 2;
            const gap = p(base.maxX, part('back').minY);
            const left = (key: FlapKey, x: number, y0: number, y1: number): FlapPlace => ({ at: p(x - half(key) - font * 0.6, (y0 + y1) / 2), line: { a: p(x, y0), b: p(x, y1) } });
            return {
                cornerFlap: () => across(ear.minX, ear.maxX, ear.midY - font * 0.4),
                gapWidth: beside('gapWidth', gap.x - font * 1.5, -1, gap.y - font * 2, p(gap.x - mm.gapWidth / 4, gap.y + mm.gapHeight / 2)),
                gapHeight: beside('gapHeight', gap.x + font, 1, gap.y - font * 1.6, p(gap.x + font * 0.6, gap.y + mm.gapHeight / 2)),
                gapRadius: beside('gapRadius', gap.x - font * 1.5, -1, gap.y + font * 2, p(gap.x - mm.gapWidth * 0.35, gap.y + mm.gapHeight * 0.85)),
                lockCount: beside('lockCount', other.maxX + font * 3.5, 1, base.minY - font * 2, p((other.minX + other.maxX) / 2, mid(other))),
                slot: () => left('slot', slots[0].minX - font * 0.6, slots[0].minY, slots[0].maxY),
                lockSpacing: () => left('lockSpacing', slots[0].minX - font * 2.4 - 2 * half('slot'), mid(slots[0]), mid(slots[1] ?? slots[0])),
                slotRadius: beside('slotRadius', last.minX - font * 1.5, -1, last.maxY + font * 1.5, p(last.minX, last.maxY)),
                innerWall: () => across(inner.minX, inner.maxX, inner.minY + font),
                innerBody: () => across(inner.minX, inner.minX + mm.innerBody, inner.maxY - font * 2.8),
                innerSetback: () => lead(p(inner.midX, inner.minY - font * 1.6), p(inner.midX, inner.minY - mm.innerSetback / 2)),
                lidFlap: () => across(dust.minX, dust.maxX, dust.midY),
                dustAngle: () => {
                    const { a, b } = dust2.panel.hinge!;
                    return lead(p(dust2.midX, dust2.midY + font * 1.2), p(dust2.midX, Math.max(a.y, b.y) - leaning(mm.dustAngle, mm.lidFlap / 2)));
                },
                backAngle: () => {
                    const { a, b } = dust2.panel.hinge!;
                    return lead(p(dust2.midX, dust2.midY - font * 1.2), p(dust2.midX, Math.min(a.y, b.y) + leaning(mm.backAngle, mm.lidFlap / 2)));
                },
                dustRadius: () => lead(p(dust.maxX + half('dustRadius') + font * 0.6, dust.minY - font * 0.2), corner('lid-dust-left', 1, -1)),
                rootRadius: beside('rootRadius', dust.maxX + font * 0.6, 1, dust.maxY - font, p(dust.minX + mm.rootRadius * 0.7, dust.maxY - mm.rootRadius * 0.7)),
                stepRadius: beside('stepRadius', lid.maxX - font * (params.style === style ? 1.5 : 2.4), -1, lid.maxY - font * 2, p(lid.maxX, lid.maxY)),
                wing: () => across(wing.minX, wing.maxX, wing.minY + wing.height * 0.35),
                wingRadius: () => lead(p(wing2.minX - half('wingRadius') - font * 0.6, wing2.minY + font), corner('lid-front-ear-right', -1, -1)),
                bleed: () => bleedPlace(inner.maxX, 1, mm.bleed, inner.midY, half('bleed'), font),
            };
        }
        case 'roll-lid-base': {
            // The base is left of the lid: its sizes round its left half, the lid's round its right half.
            const [corner, end, tab, shoulder, inner] = ['corner-left-back', 'end-back-left', 'tab-back', 'shoulder-front', 'inner-right'].map(part);
            const [lidCorner, lidEnd, lidTab, lidWall] = ['lid-corner-right-back', 'lid-end-back-right', 'lid-tab-back', 'lid-wall-back'].map(part);
            const baseWall = part('wall-front');
            const frontCorner = part('corner-left-front');
            const lidSide = part('lid-tab-left');
            /** The end flap's number is off the sheet, where the corner flap's below it is not in its way. */
            const ear = (b: typeof end, at: Pt): FlapPlace => ({ ...across(b.minX, b.maxX, b.midY), at });
            return {
                slot: () => lead(p(baseWall.minX + half('slot') + font * 1.2, frontCorner.maxY - font * 0.5), p(baseWall.minX - mm.slot / 2, frontCorner.maxY - font * 0.5)),
                foldOffset: () => lead(p(baseWall.minX + half('foldOffset') + font * 1.2, baseWall.minY - font), p(baseWall.minX - mm.foldOffset, baseWall.minY - mm.foldOffset / 2)),
                cornerFlap: () => down('cornerFlap', corner.minX + corner.width * 0.15, corner.minY, corner.maxY),
                endFlap: () => ear(end, p(end.midX, end.minY - font * 0.85)),
                tab: () => down('tab', tab.minX + tab.width * 0.9, tab.minY, tab.maxY),
                shoulder: () => lead(p(shoulder.midX - half('shoulder') - font, shoulder.midY + font * 1.1), p(shoulder.midX, shoulder.midY)),
                lidCornerFlap: () => down('lidCornerFlap', lidCorner.maxX - lidCorner.width * 0.15, lidCorner.minY, lidCorner.maxY),
                lidEndFlap: () => ear(lidEnd, p(lidEnd.maxX + half('lidEndFlap') + font * 0.6, lidEnd.midY)),
                lidTab: () => ({ ...down('lidTab', lidTab.midX, lidTab.minY, lidTab.maxY), at: p(lidTab.midX - half('lidTab') - font * 0.6, lidTab.midY) }),
                lidDepth: () => down('lidDepth', lidWall.midX, lidWall.minY, lidWall.maxY),
                partGap: () => across(part('tab-right').maxX, lidSide.minX, inner.midY),
                bleed: () => bleedPlace(baseWall.midX, 1, mm.bleed, part('tab-front').maxY, half('bleed'), font),
            };
        }
        case 'lock-lid-base': {
            // The base is left of the lid: its sizes round its back and front flaps, the lid's round its own.
            const [base, flap, tab, foot, slit] = ['base', 'flap-back-left', 'tab-back-left', 'tab-front-left', 'lock-left-back'].map(part);
            const [lidFlap, lidTab, lidFoot, lidWall, lidSlit] = ['lid-flap-back-right', 'lid-tab-back-right', 'lid-tab-front-right', 'lid-wall-back', 'lid-lock-right-back'].map(part);
            const end = part('wall-front').maxX;
            /** The number of a round in a lock tab: `s` the side of the sheet the tab points to, `low` the corner by the floor. */
            const round = (key: FlapKey, b: typeof foot, s: 1 | -1, low: boolean) => {
                const [x, y, d] = [s > 0 ? b.maxX : b.minX, low ? b.minY : b.maxY, low ? -1 : 1];
                return beside(key, x + s * font, s, y + d * font * 1.6, p(x - s * mm[key] * 0.3, y - d * mm[key] * 0.3));
            };
            /** The round at the corner of a slit, in the middle of its outline. */
            const bend = (b: typeof slit) => () => lead(p(b.midX, b.maxY + font * 1.6), b.panel.polygon[Math.floor(b.panel.polygon.length / 2)]);
            return {
                tab: () => ({ ...across(tab.minX, tab.maxX, tab.midY), at: p(tab.minX - half('tab') - font * 0.6, tab.midY) }),
                lockLength: () => ({ ...down('lockLength', foot.minX - font * 0.4, foot.minY, foot.maxY), at: p(foot.minX - half('lockLength') - font, foot.midY) }),
                tabTopRadius: round('tabTopRadius', foot, -1, false),
                tabRadius: round('tabRadius', foot, -1, true),
                slitRadius: bend(slit),
                lidTab: () => ({ ...across(lidTab.minX, lidTab.maxX, lidTab.midY), at: p(lidTab.maxX + half('lidTab') + font * 0.6, lidTab.midY) }),
                lidTabWidth: () => ({ ...down('lidTabWidth', lidFoot.maxX + font * 0.4, lidFoot.minY, lidFoot.maxY), at: p(lidFoot.maxX + half('lidTabWidth') + font, lidFoot.midY) }),
                lidTabTopRadius: round('lidTabTopRadius', lidFoot, 1, false),
                lidTabRadius: round('lidTabRadius', lidFoot, 1, true),
                lidSlitRadius: bend(lidSlit),
                cornerFlap: () => ({ ...across(tab.minX, flap.maxX, flap.minY + flap.height * 0.15), at: p((tab.minX + flap.maxX) / 2, flap.minY - font * 0.9) }),
                lidDepth: () => down('lidDepth', lidWall.midX, lidWall.minY, lidWall.maxY),
                lidCornerFlap: () => ({ ...across(lidFlap.minX, lidTab.maxX, lidFlap.minY + lidFlap.height * 0.15), at: p((lidFlap.minX + lidTab.maxX) / 2, lidFlap.minY - font * 0.9) }),
                foldOffset: beside('foldOffset', base.maxX - font * 1.2, -1, base.maxY - font * 2, p(end - mm.foldOffset / 2, base.maxY + font * 0.2)),
                bleed: () => bleedPlace(part('wall-front').midX, 1, mm.bleed, part('wall-front').maxY, half('bleed'), font),
            };
        }
        case 'flip-top-easy': {
            const [strip, hook, hook2, flap, end, base, inner] = ['strip-left', 'hook-left-back', 'hook-left-front', 'flap-right-back', 'end-back', 'base', 'inner-left'].map(part);
            const [gapHook, side] = ['hook-right-back', 'top-right'].map(part);
            const r = mm.cornerRadius;
            return {
                wing: () => ({ ...across(hook.minX, hook.minX + mm.wing, hook.midY + font * 0.3), at: p(hook.minX + mm.wing + mm.notchWidth + half('wing') + font * 0.6, hook.midY + font * 0.3) }),
                tab: () => ({ ...across(strip.minX, strip.maxX, strip.midY), at: p(strip.maxX + half('tab') + font * 0.6, strip.midY) }),
                tabStep: () => lead(p(strip.minX - font * 0.5, strip.minY - font * 1.6), p(strip.maxX, strip.minY + mm.tabStep / 2)),
                tabRadius: () => lead(p(strip.minX - font * 0.5, strip.maxY + font * 1.6), p(strip.minX + mm.tabRadius * 0.3, strip.maxY - mm.tabRadius * 0.3)),
                notchWidth: () => lead(p(hook.minX + mm.wing + half('notchWidth') + font * 1.2, hook.minY - font * 1.2), p(hook.minX + mm.wing + mm.notchWidth / 2, hook.midY)),
                tuckRadius: () => lead(p(end.maxX + half('tuckRadius') + font, end.minY + font * 0.5), p(end.maxX - mm.tuckRadius * 0.293, end.minY + mm.tuckRadius * 0.293)),
                baseRadius: beside('baseRadius', base.maxX - font * 1.5, -1, base.maxY - font * 2.2, p(base.maxX - mm.baseRadius * 0.7, base.maxY - mm.baseRadius * 0.3)),
                baseRaise: beside('baseRaise', base.maxX - font * 1.5, -1, base.minY + font * 2.2, p(base.maxX, side.minY - mm.baseRaise / 2)),
                dustGap: () => ({ at: p(gapHook.midX, side.minY + font * 1.3), line: { a: p(gapHook.midX, side.minY - mm.dustGap), b: p(gapHook.midX, side.minY) } }),
                dustRelief: () => lead(p(flap.maxX - font, flap.minY - font * 1.4), p(flap.maxX, side.minY - mm.dustRelief)),
                dustFoot: () => {
                    const x = flap.minX + mm.dustFoot;
                    return { at: p(flap.minX - half('dustFoot') - font * 0.6, flap.midY), line: { a: p(Math.min(flap.minX, x - mm.dustFoot), flap.midY), b: p(x, flap.midY) } };
                },
                wingNotch: () => ({ ...down('wingNotch', hook.minX + mm.wing / 2, hook.minY, hook.minY + mm.wingNotch), at: p(hook.minX - font * 0.6, hook.minY - font * 1.2) }),
                wingRadius: () => lead(p(hook2.minX - half('wingRadius') - font * 0.6, hook2.maxY + font * 0.6), p(hook2.minX + mm.wingRadius * 0.3, hook2.maxY - mm.wingRadius * 0.3)),
                cornerRadius: () => lead(p(flap.midX, flap.midY), p(flap.minX + r * 0.293, flap.minY + r * 0.293)),
                foldOffset: () => lead(p(inner.midX, side.minY + font * 2.2), p(inner.midX, side.minY + mm.foldOffset / 2)),
                bleed: () => bleedPlace(part('strip-right').maxX, 1, mm.bleed, strip.midY, half('bleed'), font),
            };
        }
        case 'insert-support': {
            // Where Pacdora draws them: round the pocket, at the walls' left ends and the support's middle.
            const [top, left, right, back, front, side, riser] = ['top', 'pocket-left', 'pocket-right', 'back', 'front', 'side-left', 'riser'].map(part);
            const [py0, py1] = [left.minY, left.maxY];
            const cx = (left.minX + right.maxX) / 2;
            return {
                pocketDepth: () => ({ at: p(left.midX, left.midY + font * 1.6), line: { a: p(left.minX, left.midY + font * 0.3), b: p(left.maxX, left.midY + font * 0.3) } }),
                pocketDepthRight: () => down('pocketDepthRight', cx - mm.thumbRadius * 3, py1 - mm.pocketDepthRight, py1),
                relief: () => lead(p(top.minX + half('relief') + font, top.minY + font * 1.2), p(top.minX, top.minY)),
                linerAngle: () => lead(p(back.minX - half('linerAngle') - font * 0.6, back.midY), p((back.minX + top.minX + mm.relief) / 2, back.midY)),
                wallRadius: () => lead(p(front.minX - half('wallRadius') - font * 0.6, front.maxY), corner('front', -1, 1)),
                tabAngle: () => lead(p(side.midX, top.minY - font * 1.2), p(side.midX, side.minY + (side.maxX - side.midX) * Math.tan((mm.tabAngle * Math.PI) / 180))),
                cornerRadius: () => lead(p(side.minX + half('cornerRadius'), side.minY - font), corner('side-left', -1, -1)),
                holeSize: () => ({ at: p(cx + half('holeSize') + font, py0 - font * 0.9), line: { a: p(left.minX, py0 - font * 0.4), b: p(right.maxX, py0 - font * 0.4) } }),
                slotWidth: () => down('slotWidth', right.maxX + font * 0.4, py0, py1),
                tab: () => down('tab', riser.midX, riser.minY, riser.maxY),
                thumbRadius: () => lead(p(cx + mm.thumbRadius + half('thumbRadius') + font, py0 - font * 2.2), p(cx, py0 - mm.thumbRadius)),
                bleed: () => bleedPlace(part('side-right').maxX, 1, mm.bleed, top.midY, half('bleed'), font),
            };
        }
        case 'gift-sleeve': {
            // The tray is left of the sleeve: its sizes round its left and back ends.
            const [rim, ear, ear2, endTab, tab, top, height, width] = ['rim-back', 'ear-back-left', 'ear-front-left', 'tab-back', 'tab-left', 'sleeve-top', 'sleeve-front', 'sleeve-bottom'].map(part);
            const [glue, base, wall, sideInner] = ['sleeve-glue', 'base', 'wall-front', 'inner-left'].map(part);
            // The foot of the hook on the ear at the back; the slot ends at the middle of the ear.
            const hook = ear.midY - mm.hookHeight;
            return {
                wing: () => ({ at: p(ear.maxX - mm.wing / 2, ear.minY - font), line: { a: p(ear.maxX - mm.wing, ear.minY + font * 0.15), b: p(ear.maxX, ear.minY + font * 0.15) } }),
                hookRadius: beside('hookRadius', ear.minX - font * 2, -1, ear.minY - font * 1.2, p(ear.minX + mm.hookRadius * 0.3, hook + mm.hookRadius * 0.3)),
                hookHeight: () => ({ at: p(ear.minX - half('hookHeight') - font, (hook + ear.midY) / 2), line: { a: p(ear.minX - font * 0.5, hook), b: p(ear.minX - font * 0.5, ear.midY) } }),
                hookTopRadius: beside('hookTopRadius', ear.minX - font * 1.2, -1, ear.maxY + font * 0.6, p(ear.minX + mm.hookTopRadius * 0.3, ear.maxY - mm.hookTopRadius * 0.3)),
                hookLength: () => across(ear2.minX, ear2.minX + mm.hookLength, ear2.maxY + font * 0.6),
                slotRadius: beside('slotRadius', ear2.minX - font, -1, ear2.midY - font, p(ear2.minX + mm.hookLength + mm.slotRadius, ear2.midY)),
                outerLength: () => across(top.minX, top.maxX, top.minY + top.height * 0.1),
                outerWidth: () => down('outerWidth', width.midX, width.minY, width.maxY),
                outerHeight: () => down('outerHeight', height.midX, height.minY, height.maxY),
                glue: () => down('glue', glue.minX + glue.width * 0.12, glue.minY, glue.maxY),
                glueAngle: () => lead(p(glue.maxX - half('glueAngle') - font * 1.4, glue.minY - font * 1.8), p(glue.maxX - leaning(mm.glueAngle, mm.glue / 2), glue.midY)),
                tab: () => ({ ...across(tab.minX, tab.maxX, tab.midY), at: p(tab.minX - half('tab') - font * 0.6, tab.midY) }),
                tabAngle: beside('tabAngle', endTab.maxX + font * 1.5, 1, endTab.minY - font * 0.3, p(endTab.maxX - leaning(mm.tabAngle, mm.endFlap / 2), endTab.midY)),
                tabStep: () => lead(p(tab.midX, sideInner.minY - font * 1.6), p(tab.maxX, sideInner.minY + mm.tabStep / 2)),
                endFlap: () => down('endFlap', endTab.midX, endTab.minY, endTab.maxY),
                shoulder: () => lead(p(rim.midX, rim.midY + font * 2), p(rim.midX, rim.midY)),
                foldOffset: beside('foldOffset', base.minX + font * 1.5, 1, wall.midY, p(base.minX + mm.foldOffset / 2, wall.midY)),
                bleed: () => bleedPlace(top.maxX, 1, mm.bleed, top.midY, half('bleed'), font),
            };
        }
        case 'cake-bag': {
            const strip = part('glue-left-back').panel;
            const { a, b } = strip.hinge!;
            const [near, far] = a.x > b.x ? [a, b] : [b, a];
            const len = Math.hypot(near.x - far.x, near.y - far.y);
            /** A point `along` the strip's crease from its far end, and `out` from it. */
            const on = (along: number, out: number) => {
                const u = p((near.x - far.x) / len, (near.y - far.y) / len);
                return p(far.x + u.x * along + u.y * out, far.y + u.y * along - u.x * out);
            };
            const [backWall, back, front] = ['back', 'back-handle', 'front-handle'].map(part);
            const [left, right, crease] = [back.midX - mm.handleWidth / 2, back.midX + mm.handleWidth / 2, backWall.minY];
            return {
                glue: () => {
                    const label = on(len * 0.45, mm.glue + font * 0.9 + half('glue') * 0.5);
                    return { at: label, line: { a: on(len * 0.45, 0), b: on(len * 0.45, mm.glue) } };
                },
                glueAngle: () => {
                    const end = on((mm.glue / 2) * Math.tan((mm.glueAngle * Math.PI) / 180), mm.glue / 2);
                    return lead(p(end.x + half('glueAngle') * 0.3, end.y - mm.glue - font * 1.2), end);
                },
                handleWidth: () => across(left, right, crease + font * 0.7),
                handleHeight: () => down('handleHeight', right - mm.handleWidth * 0.25, crease - mm.handleHeight, crease),
                handleRadius: () => lead(p(left - half('handleRadius') - font * 0.6, crease + font), p(left + mm.handleRadius * 0.3, crease - mm.handleRadius * 0.3)),
                handleTop: () => down('handleTop', left + mm.handleWidth * 0.2, back.minY, back.minY + mm.handleTop),
                handleCorner: () => lead(p(front.minX + half('handleCorner') + font * 1.2, front.maxY - font * 1.6), p(front.minX + mm.handleCorner * 0.3, front.maxY - mm.handleCorner * 0.3)),
                bleed: bleed('side-right'),
            };
        }
        case 'cube': {
            const [tongue, ear, front, tuck, inner, outer, dust, back] = ['tongue', 'ear-left', 'front', 'front-inner', 'bottom-inner', 'bottom-outer', 'dust-left', 'back'].map(part);
            const crease = panels.get('front-inner')!.hinge!.a.y;
            const innerCorner = corner('bottom-inner', -1, 1);
            const [dustY, innerY, outerY] = ['dust-left', 'bottom-inner', 'bottom-outer'].map((id) => panels.get(id)!.hinge!.a.y);
            const slotTop = crease - mm.slotHeight;
            /** A number left of a flap. */
            const left = (key: FlapKey, b: typeof inner, y: number, to: Pt) => beside(key, b.minX - font, -1, y, to);
            return {
                flapMain: () => down('flapMain', inner.midX, inner.minY, inner.maxY),
                innerFoot: left('innerFoot', inner, innerY - font * 1.2, p(back.minX + mm.innerGap, innerY + mm.innerFoot / 2)),
                innerGap: left('innerGap', inner, innerY + font * 0.8, p(back.minX + mm.innerGap / 2, innerY + mm.innerFoot)),
                closureAngle: () => lead(p(innerCorner.x - half('closureAngle') - font * 1.2, inner.minY + inner.height * 0.5), p(inner.minX + mm.innerGap + leaning(mm.closureAngle, inner.height * 0.5), inner.minY + inner.height * 0.5)),
                innerRadius: left('innerRadius', inner, inner.maxY - font * 0.2, p(innerCorner.x - mm.innerRadius * 0.2, inner.maxY - mm.innerRadius * 0.3)),
                closure: () => down('closure', outer.minX + outer.width * 0.2, outer.minY, outer.maxY),
                outerRadius: left('outerRadius', outer, outer.maxY - font * 0.5, p(outer.minX + mm.outerRadius * 0.3, outer.maxY - mm.outerRadius * 0.3)),
                flapSide: () => down('flapSide', dust.midX, dust.minY, dust.maxY),
                dustFoot: left('dustFoot', dust, dustY - font * 1.2, p(dust.minX + mm.dustGap, dustY + mm.dustFoot / 2)),
                dustGap: left('dustGap', dust, dustY + font * 0.8, p(dust.minX + mm.dustGap / 2, dustY + mm.dustFoot)),
                dustAngle: beside('dustAngle', dust.maxX + font * 0.5, 1, dust.maxY + font * 2, p(dust.maxX - mm.dustGap - leaning(mm.dustAngle, mm.flapSide * 0.8), dustY + mm.flapSide * 0.8)),
                dustRadius: () => lead(p(dust.minX + half('dustRadius') + font, dust.maxY + font * 2), p(dust.minX + mm.dustGap + leaning(mm.dustAngle, mm.flapSide) + mm.dustRadius * 0.3, dust.maxY - mm.dustRadius * 0.3)),
                glue,
                glueAngle,
                wing: () => across(ear.maxX - mm.wing, ear.maxX, ear.minY + ear.height * 0.66),
                innerChamfer: () => lead(p(ear.minX - half('innerChamfer') - font * 0.4, ear.maxY - font * 0.4), p(ear.minX + mm.innerChamfer * 0.5, ear.maxY - mm.innerChamfer * 0.5)),
                tuck: () => down('tuck', tuck.minX + tuck.width * 0.25, crease - mm.tuck, crease),
                tuckRadius: () => lead(p(tuck.minX - half('tuckRadius') - font * 0.6, tuck.minY - font * 0.4), p(tuck.minX + mm.tuckRadius * 0.3, tuck.minY + mm.tuckRadius * 0.3)),
                // The tongue's sizes round it, the slot's round that.
                lidTab: () => ({ at: p(tongue.maxX + half('lidTab') + font * 1.4, tongue.midY), line: { a: p(tongue.maxX + font * 0.7, tongue.minY), b: p(tongue.maxX + font * 0.7, tongue.maxY) } }),
                tongueTip: () => ({ ...across(tongue.midX - mm.tongueTip / 2, tongue.midX + mm.tongueTip / 2, tongue.minY - font * 0.7), at: p(tongue.midX, tongue.minY - font * 1.9) }),
                lidTabRadius: beside('lidTabRadius', tongue.minX - font * 1.5, -1, tongue.minY - font * 0.2, p(tongue.midX - mm.tongueTip / 2 + mm.lidTabRadius * 0.2, tongue.minY + mm.lidTabRadius * 0.3)),
                tongueRise: beside('tongueRise', tongue.minX - font * 1.5, -1, tongue.minY + font * 1.5, p(tongue.midX - mm.lidTabWidth / 2, tongue.maxY - mm.tongueRise / 2)),
                tongueRadius: beside('tongueRadius', tongue.minX - font * 1.5, -1, tongue.minY + font * 3.2, p(tongue.minX + mm.tongueRadius * 0.2, tongue.maxY - mm.tongueRise)),
                lidTabWidth: () => across(tongue.midX - mm.lidTabWidth / 2, tongue.midX + mm.lidTabWidth / 2, tongue.minY + font * 5),
                tongueShoulder: () => across(tongue.midX - mm.tongueShoulder / 2, tongue.midX + mm.tongueShoulder / 2, tongue.minY + font * 7.2),
                slotLength: () => ({ ...across(front.midX - mm.slotLength / 2, front.midX + mm.slotLength / 2, slotTop - font * 0.6), at: p(front.midX, slotTop - font * 1.8) }),
                slotHeight: beside('slotHeight', front.midX + mm.slotLength / 2 + font * 1.2, 1, crease - font * 0.2, p(front.midX + mm.slotLength / 2, crease - mm.slotHeight / 2)),
                slitLength: () => lead(p(front.midX + mm.slotLength / 2, crease + font * 1.8), p(front.midX + mm.slotLength / 2, crease + mm.slitLength / 2)),
                thumbRadius: beside('thumbRadius', front.midX - mm.thumbRadius - font * 1.2, -1, crease - font * 0.6, p(front.midX - mm.thumbRadius * 0.7, slotTop + mm.thumbDepth * 0.7)),
                thumbDepth: () => ({ at: p(front.midX, slotTop + mm.thumbDepth + font * 1.2), line: { a: p(front.midX, slotTop), b: p(front.midX, slotTop + mm.thumbDepth) } }),
                foldOffset: beside('foldOffset', back.maxX - font, -1, innerY - font * 2, p(back.maxX, (dustY + innerY) / 2)),
                secondOffset: beside('secondOffset', front.minX + font, 1, outerY - font * 2, p(front.minX, (dustY + outerY) / 2)),
                cornerRadius: beside('cornerRadius', back.minX - font, -1, back.minY + font * 2, p(back.minX, back.minY)),
                bleed: () => bleedPlace(outer.maxX, 1, mm.bleed, outer.midY, half('bleed'), font),
            };
        }
        case 'hex-lid-base': {
            // Straight up from the hexagon's back side is wall 0, down from its front side wall 3.
            const [tab, inner, lidWall, lidInner, lidTab] = ['tab-0', 'inner-0', 'lid-wall-3', 'lid-inner-3', 'lid-tab-3'].map(part);
            const [corner0, lidCorner0] = ['corner-0-right', 'lid-corner-0-right'].map(part);
            const foot = part('inner-3');
            /** An arrow down the sheet, its number left of it and `lower` by that much. */
            const downLeft = (key: FlapKey, x: number, y0: number, y1: number, lower = 0): FlapPlace => ({ at: p(x - half(key) - font * 0.6, (y0 + y1) / 2 + lower), line: { a: p(x, y0), b: p(x, y1) } });
            const creaseEnd = panels.get('lid-inner-3')!.hinge!;
            const left = creaseEnd.a.x < creaseEnd.b.x ? creaseEnd.a : creaseEnd.b;
            return {
                tab: () => downLeft('tab', tab.minX + tab.width * 0.2, tab.minY, tab.maxY, font * 0.8),
                tabAngle: () => lead(p(tab.maxX + half('tabAngle') + font, tab.midY), p(tab.maxX - (mm.tab / 2) * Math.tan((mm.tabAngle * Math.PI) / 180), tab.midY)),
                innerWall: () => down('innerWall', inner.minX + font * 0.5, inner.minY, inner.maxY),
                cornerFlap: () => across(corner0.minX, corner0.maxX, corner0.minY + font * 0.3),
                lidDepth: () => down('lidDepth', lidWall.midX, lidWall.minY, lidWall.maxY),
                lidInnerWall: () => down('lidInnerWall', lidInner.minX + lidInner.width * 0.1, lidInner.minY, lidInner.maxY),
                lidCornerFlap: () => across(lidCorner0.minX, lidCorner0.maxX, lidCorner0.minY + font * 0.3),
                lidTab: () => down('lidTab', lidTab.maxX - lidTab.width * 0.1, lidTab.minY, lidTab.maxY),
                innerRelief: () => lead(p(left.x - half('innerRelief') - font, left.y + font * 0.2), p(left.x + mm.foldOffset / 2, left.y + mm.innerRelief)),
                foldOffset: () => lead(p(left.x - half('foldOffset') - font, left.y + font * 1.7), p(left.x + mm.foldOffset, left.y + Math.min(font * 1.7, mm.lidInnerWall * 0.8))),
                partGap: () => downLeft('partGap', lidTab.midX - lidTab.width * 0.3, lidTab.maxY, tab.minY, -font * 0.05),
                bleed: () => bleedPlace(foot.maxX, 1, mm.bleed, foot.midY, half('bleed'), font),
            };
        }
        case 'four-sided-corner-flip-top': {
            // 151240: corner gusset reach across a front corner gusset,
            // tuck reach down the front tuck, bleed off the right wall.
            const [post, tuck, right] = ['base-corner-front-right', 'base-tuck', 'lid-right'].map(part);
            return {
                cornerFlap: () => down('cornerFlap', post.midX, post.minY, post.maxY),
                tuck: () => down('tuck', tuck.midX, tuck.minY, tuck.maxY),
                bleed: () => bleedPlace(right.maxX, 1, mm.bleed, right.midY, half('bleed'), font),
            };
        }
        case 'rigid-open-gift': {
            // Blue flap labels on the tray band and the cover flap (36011001).
            const turnin = part('base-turnin-front');
            const wall = part('base-wall-front');
            const ear = part('base-ear-front');
            const glue = part('base-wall-glue-left');
            const flap = part('lid-board-flap');
            return {
                giftTurnIn: () => down('giftTurnIn', wall.midX, turnin.minY, turnin.maxY),
                giftEar: () => down('giftEar', wall.midX, ear.minY, ear.maxY),
                glue: () => across(glue.minX, glue.maxX, glue.midY),
                giftFlap: () => down('giftFlap', flap.midX, flap.maxY - mm.giftFlap, flap.maxY),
                giftMagnet: () => lead(p(flap.midX + font * 2, flap.maxY - mm.giftFlap / 2), p(flap.midX + mm.giftMagnet, flap.maxY - mm.giftFlap / 2)),
                bleed: () => bleedPlace(turnin.minX, -1, mm.bleed, turnin.midY, half('bleed'), font),
            };
        }
        case 'flower-lid-base': {
            // Lid left, base right (163020): petal sizes on the lid, corner flap and gap on the base.
            const [top, backPetal, frontPetal, cornerFlap, base] = ['lid-top', 'lid-petal-back', 'lid-petal-front', 'base-corner-front-left', 'base'].map(part);
            const lidRight = part('lid-petal-right');
            const baseLeft = Math.min(...result.panels.filter((q) => q.part === 'base').map((q) => bounds([q.polygon]).minX));
            // The lobe radius the generator actually cuts (clamped to the petal span and depth).
            const r = Math.max(1, Math.min(mm.petalRadius, top.width / 4, mm.petalDepth * 0.6));
            const lobeCentre = p(top.minX + top.width * 0.75, backPetal.maxY - (mm.petalDepth - r));
            const cornerX = cornerFlap.maxX - font * 0.8;
            return {
                petalDepth: () => down('petalDepth', top.midX, frontPetal.minY, frontPetal.maxY),
                petalRadius: () => across(lobeCentre.x, lobeCentre.x + r, lobeCentre.y),
                cornerFlap: () => ({
                    at: p(cornerX - half('cornerFlap') - font * 0.6, base.maxY + mm.cornerFlap / 2),
                    line: { a: p(cornerX, base.maxY), b: p(cornerX, base.maxY + mm.cornerFlap) },
                }),
                partGap: () => across(lidRight.maxX, baseLeft, top.midY),
                bleed: () => bleedPlace(part('base-tip-front').maxX, 1, mm.bleed, part('base-tip-front').midY, half('bleed'), font),
            };
        }
        case 'lotion-lid-36601009': {
            // Rigid 36601009: turn-in labelled on the base wrap, bleed at the lid wrap's edge.
            const turnIn = part('base-turnin-back');
            const lidRight = part('lid-turnin-right');
            return {
                innerWall: () => down('innerWall', turnIn.midX, turnIn.minY, turnIn.minY + mm.innerWall),
                bleed: () => bleedPlace(lidRight.maxX, 1, mm.bleed, lidRight.midY, half('bleed'), font),
            };
        }
        case 'square-lid-base': {
            // One sheet (188260): glue width across the divider glue flap, tuck and
            // dust depths down their flaps, bleed at the right side wall.
            const [glueFlap, tuckFlap, dustFlap, sideWall] =
                ['divider-back-glue', 'tuck', 'dust-front-left', 'side-back-right'].map(part);
            return {
                glue: () => across(glueFlap.minX, glueFlap.maxX, glueFlap.midY),
                tuck: () => down('tuck', tuckFlap.midX, tuckFlap.minY, tuckFlap.minY + mm.tuck),
                dust: () => down('dust', dustFlap.midX, dustFlap.minY, dustFlap.minY + mm.dust),
                bleed: () => bleedPlace(sideWall.maxX, 1, mm.bleed, sideWall.midY, half('bleed'), font),
            };
        }
        case 'polygonal-lid-181220': {
            // 181220: each blue number on its own flap/panel (lid above, base below).
            const sides = Math.max(3, Math.min(12, Math.round(mm.polygonSides)));
            const mid = Math.floor(sides / 2);
            const [lidCap, lidWall, lidFlap, baseCap, baseWall, baseFlap, baseGlue] =
                ['lid-cap', `lid-wall-${mid}`, 'lid-flap-0', 'base-cap', `base-wall-${mid}`, 'base-flap-0', 'base-glue'].map(part);
            return {
                polygonSides: () => lead(p(baseCap.midX, baseCap.midY), p(baseCap.midX, baseWall.maxY)),
                lidDepth: () => down('lidDepth', lidWall.minX + lidWall.width * 0.25, lidWall.minY, lidWall.maxY),
                lidFlap: () => down('lidFlap', lidFlap.midX, lidFlap.minY, lidFlap.maxY),
                dust: () => down('dust', baseFlap.midX, baseFlap.minY, baseFlap.maxY),
                glue: () => across(baseGlue.minX, baseGlue.maxX, baseGlue.midY),
                glueAngle: () => lead(p(baseGlue.minX - half('glueAngle') - font * 0.6, baseGlue.minY - font * 0.4),
                    p(baseGlue.minX + mm.glue / 2, baseGlue.minY + (mm.glue * Math.tan((mm.glueAngle * Math.PI) / 180)) / 2)),
                telescopeFit: () => across(lidWall.minX, lidWall.minX + mm.telescopeFit, lidWall.minY + font * 0.8),
                partGap: () => down('partGap', baseWall.midX, lidWall.maxY, baseWall.minY),
                bleed: bleed(`base-wall-${sides - 1}`),
            };
        }
        case 'double-ears-lid-base': {
            // Base left, lid right (161013): ear sizes on the back ears, wall/return/tip
            // depths down the back strips, the gap between the pieces.
            const [ear, lidEar, inner, lidWall, lidInner, tab, lidTab] = ['base-ear-back-left', 'lid-ear-back-left', 'base-return-back', 'lid-wall-back', 'lid-return-back', 'base-tip-back', 'lid-tip-back'].map(part);
            const baseRight = Math.max(...result.panels.filter((q) => q.part === 'base').map((q) => bounds([q.polygon]).maxX));
            const lidLeft = Math.min(...result.panels.filter((q) => q.part === 'lid').map((q) => bounds([q.polygon]).minX));
            return {
                cornerFlap: () => across(ear.minX, ear.maxX, ear.midY),
                lidCornerFlap: () => across(lidEar.minX, lidEar.maxX, lidEar.midY),
                innerWall: () => down('innerWall', inner.minX + inner.width * 0.1, inner.minY, inner.maxY),
                lidDepth: () => down('lidDepth', lidWall.midX, lidWall.minY, lidWall.maxY),
                lidInnerWall: () => down('lidInnerWall', lidInner.minX + lidInner.width * 0.1, lidInner.minY, lidInner.maxY),
                tab: () => down('tab', tab.minX + tab.width * 0.9, tab.minY, tab.maxY),
                lidTab: () => down('lidTab', lidTab.minX + lidTab.width * 0.9, lidTab.minY, lidTab.maxY),
                partGap: () => across(baseRight, lidLeft, part('base').midY),
                bleed: () => bleedPlace(part('lid-tip-right').maxX, 1, mm.bleed, part('lid-tip-right').midY, half('bleed'), font),
            };
        }
        case 'popcorn': {
            const [front, side, back, flap] = ['front', 'side-right', 'back', 'bottom-front'].map(part);
            const glueFlap = panels.get('glue')!.polygon;
            const outside = (panel: typeof front) => {
                // Away from the foot of the wall.
                const top = panel.panel.polygon.slice(0, 2);
                const foot = centroid(panel.panel.polygon);
                return p(2 * ((top[0].x + top[1].x) / 2) - foot.x, 2 * ((top[0].y + top[1].y) / 2) - foot.y);
            };
            return {
                // The flap's outline: hinge top, outer top, outer foot, hinge foot (or the other way round).
                glue: () => {
                    const { a, b } = panels.get('glue')!.hinge!;
                    const free = glueFlap.filter((q) => [a, b].every((h) => Math.hypot(q.x - h.x, q.y - h.y) > 0.5));
                    const [from, to] = [middle(free[0], free[1]), middle(a, b)];
                    return { at: p((from.x + to.x) / 2, (from.y + to.y) / 2 + font * 1.5), line: { a: from, b: to } };
                },
                glueAngle: () => {
                    const { a, b } = panels.get('glue')!.hinge!;
                    const foot = a.y > b.y ? a : b;
                    const outer = corner('glue', -0.2, 1) === foot ? corner('glue', -1, 1) : corner('glue', -0.2, 1);
                    const to = middle(foot, outer);
                    return lead(p(to.x - font, to.y + font * 2), to);
                },
                topFront: () => along('topFront', front.panel.polygon[0], front.panel.polygon[1], outside(front)),
                topSide: () => along('topSide', side.panel.polygon[0], side.panel.polygon[1], outside(side)),
                notchDepth: () => {
                    const x = flap.midX;
                    return { at: p(x, flap.maxY + font * 1.6), line: { a: p(x, flap.maxY - mm.notchDepth), b: p(x, flap.maxY) } };
                },
                sideTab: () => {
                    const { a, b } = panels.get('bottom-left-tab')!.hinge!;
                    return along('sideTab', a, b, centroid(panels.get('bottom-left')!.polygon));
                },
                sideTabReach: () => lead(p(part('bottom-right').midX + font, part('bottom-right').maxY + font * 1.6), centroid(panels.get('bottom-right-tab')!.polygon)),
                sideTabRadius: () => lead(p(part('bottom-left').midX - font, part('bottom-left').maxY + font * 1.6), tabCorner(panels.get('bottom-left-tab')!)),
                tongueRadius: () => lead(p(part('bottom-back-tab').midX, part('bottom-back-tab').maxY + font * 1.6), tabCorner(panels.get('bottom-back-tab')!)),
                bleed: () => {
                    const [, top, foot] = back.panel.polygon;
                    const len = Math.hypot(foot.x - top.x, foot.y - top.y);
                    const m = middle(top, foot);
                    const n = p((foot.y - top.y) / len, -(foot.x - top.x) / len);
                    const out = p(m.x + n.x * mm.bleed, m.y + n.y * mm.bleed);
                    return { at: p(out.x + half('bleed') + font * 0.8, out.y), ...(mm.bleed ? { line: { a: m, b: out } } : {}) };
                },
            };
        }
        case 'tree-holiday': {
            // Pacdora 181600 Details labels on the sheet: body/lid band heights
            // down their bands, the shared glue width across the body glue flap,
            // its two end angles beside each piece's glue flap, and each
            // sloping-edge glue length down a centre slope flap.
            const [band, lidBand, glueFlap, lidGlue, slope, lidSlope] =
                ['band-6', 'lid-band-6', 'glue-flap', 'lid-glue-flap', 'slope-flap-2', 'lid-slope-flap-2'].map(part);
            // Trunk of the body front tree: polygon points 3..6 are the
            // opening right, trunk end right/left and opening left. Pacdora
            // labels L2 (72) across the trunk end and W1 (30) down its depth.
            const trunk = part('tree-front').panel.polygon;
            const [openR, trunkR, trunkL] = [trunk[3], trunk[4], trunk[5]];
            return {
                treeL1: () => down('treeL1', band.minX + band.width * 0.82, band.minY, band.maxY),
                treeL2: () => ({ at: p((trunkL.x + trunkR.x) / 2, trunkR.y - font * 1.3), line: { a: p(trunkL.x, trunkR.y), b: p(trunkR.x, trunkR.y) } }),
                treeW1: () => down('treeW1', trunkR.x + font * 0.8, openR.y, trunkR.y),
                lidDepth: () => down('lidDepth', lidBand.minX + lidBand.width * 0.82, lidBand.minY, lidBand.maxY),
                glue: () => across(glueFlap.minX, glueFlap.maxX, glueFlap.midY),
                glueAngle: () => lead(p(glueFlap.minX - half('glueAngle') - font * 0.6, glueFlap.minY - font * 0.4),
                    p(glueFlap.minX + mm.glue / 2, glueFlap.minY + (mm.glue * Math.tan((mm.glueAngle * Math.PI) / 180)) / 2)),
                treeLidGlueAngle: () => lead(p(lidGlue.minX - half('treeLidGlueAngle') - font * 0.6, lidGlue.minY - font * 0.4),
                    p(lidGlue.minX + mm.glue / 2, lidGlue.minY + (mm.glue * Math.tan((mm.treeLidGlueAngle * Math.PI) / 180)) / 2)),
                treeSlopeFlap1: () => down('treeSlopeFlap1', slope.midX, slope.minY, slope.maxY),
                treeSlopeFlap2: () => down('treeSlopeFlap2', lidSlope.midX, lidSlope.minY, lidSlope.maxY),
                bleed: bleed('lid-band-6'),
            };
        }
        case 'tuck-lid-110090':
        case 'christmas-heart-112060': {
            // Pacdora 110090 Details: each blue number sits on its own flap — lid and
            // heart on the top closure, tuck beside them, bottom flap below, the centre
            // slit and relief on the front lid, glue and its end angle at the left edge.
            const [lidBack, lidFront, heart, tuck, bottom, glue] =
                ['lid-back', 'lid-front', 'heart-front', 'tuck-side-1', 'bottom-front', 'glue'].map(part);
            const slitY = lidFront.minY + mm.slitLength / 2;
            const taperMid = middle(glue.panel.polygon[0], glue.panel.polygon[1]);
            return {
                lidFlap: () => down('lidFlap', lidBack.minX + font * 1.2, lidBack.minY, lidBack.maxY),
                lidTab: () => ({
                    at: p(heart.midX + half('lidTab') + font * 0.9, heart.midY),
                    line: { a: p(heart.midX, heart.minY), b: p(heart.midX, heart.maxY) },
                }),
                tuck: () => down('tuck', tuck.midX - font * 1.6, tuck.minY, tuck.maxY),
                dust: () => down('dust', bottom.minX + font * 1.2, bottom.minY, bottom.maxY),
                slotWidth: () => ({
                    at: p(lidFront.midX - half('slotWidth') - font * 1.6, slitY + font * 2.6),
                    line: { a: p(lidFront.midX - mm.slotWidth / 2, slitY), b: p(lidFront.midX + mm.slotWidth / 2, slitY) },
                    to: p(lidFront.midX - mm.slotWidth / 2, slitY),
                }),
                slitLength: () => down('slitLength', lidFront.midX + font * 1.1, lidFront.minY, lidFront.minY + mm.slitLength),
                relief: () => lead(
                    p(lidFront.maxX - half('relief') - font * 1.1, lidFront.maxY - font * 1.2),
                    p(lidFront.maxX, lidFront.maxY),
                ),
                glue: () => across(glue.minX, glue.maxX, glue.midY),
                glueAngle: () => lead(p(font * 0.2, glue.minY - font * 1.4), taperMid),
                bleed: bleed('side-2'),
            };
        }
        case 'fefco-0421': {
            // Pacdora 150040 Details: each blue number sits on its own flap.
            const [dust, lid, tuck, inner, rim, base] =
                ['corner-left-top', 'lid', 'lid-tuck', 'inner-top', 'rim-top', 'base'].map(part);
            const slot = bounds([base.panel.holes![0]]);
            return {
                cornerFlap: () => down('cornerFlap', dust.midX, dust.minY, dust.minY + mm.cornerFlap),
                lidDepth: () => across(lid.minX, lid.maxX, lid.midY),
                tuck: () => across(tuck.minX, tuck.maxX, tuck.midY),
                innerBody: () => down('innerBody', inner.minX + font, inner.minY + mm.tab, inner.maxY),
                tab: () => lead(p(inner.midX, inner.minY - font * 1.2), p(inner.midX, inner.minY + mm.tab / 2)),
                slotLength: () => across(slot.minX, slot.maxX, slot.maxY + font * 0.8),
                slotWidth: () => lead(p(slot.maxX + half('slotWidth') + font, (slot.minY + slot.maxY) / 2), p(slot.maxX, (slot.minY + slot.maxY) / 2)),
                foldOffset: () => lead(p(rim.maxX + half('foldOffset') + font, rim.midY), p(rim.maxX - mm.foldOffset, rim.midY)),
                bleed: bleed('lid-tuck'),
            };
        }
        case 'barbie-favor-112100': {
            // Pacdora 112100 Details: each blue number sits on its own flap —
            // W2/RW on the front handle, slot on the tall side flap, K1 on the
            // notched front bottom flap, G and its angle on the glue.
            const [base, handle, tall, bottom, glueP] =
                ['handle-base-front', 'handle-front', 'top-side-1', 'bottom-front', 'glue'].map(part);
            const taperMid = middle(glueP.panel.polygon[0], glueP.panel.polygon[1]);
            return {
                glue: () => across(glueP.minX, glueP.maxX, glueP.midY),
                glueAngle: () => lead(p(glueP.midX, glueP.minY - font * 1.4), taperMid),
                lidFlap: () => down('lidFlap', base.minX + font * 1.2, base.minY, base.maxY),
                handleRadius: () => ({
                    at: p(handle.midX + half('handleRadius') + font * 0.9, handle.midY),
                    line: { a: p(handle.midX, handle.minY), b: p(handle.midX, handle.maxY) },
                }),
                notchDepth: () => down('notchDepth', bottom.midX + font * 2.2, bottom.maxY - mm.notchDepth, bottom.maxY),
                slotWidth: () => ({
                    at: p(tall.midX - half('slotWidth') - font * 1.6, tall.midY),
                    line: { a: p(tall.midX - mm.slotWidth / 2, tall.midY), b: p(tall.midX + mm.slotWidth / 2, tall.midY) },
                    to: p(tall.midX - mm.slotWidth / 2, tall.midY),
                }),
                // Beside the tall flap's left edge: the glue label owns the right.
                bleed: () => bleedPlace(0, -1, mm.bleed, bottom.maxY - font * 2, half('bleed'), font),
            };
        }
        case 'hinged-lid-tray': {
            const [lid, liner, tab, neck] = ['lid', 'lid-inner', 'lid-tab', 'front-neck'].map(part);
            const inner = part('left-outer');
            const wingNotch = part('front-wing-right');
            return {
                lidTab: () => down('lidTab', tab.midX, tab.minY, tab.maxY),
                lidTabWidth: () => across(tab.midX - mm.lidTabWidth / 2, tab.midX + mm.lidTabWidth / 2, lid.minY + font * 0.7),
                lidTabRadius: () => lead(p(tab.minX - half('lidTabRadius') - font * 0.8, tab.minY - font), corner('lid-tab', -1, -1)),
                liner: () => down('liner', liner.minX + liner.width * 0.08, liner.minY, liner.maxY),
                wing: () => across(part('back-wing-left').minX, part('back-wing-left').minX + mm.wing, part('back-wing-left').minY + part('back-wing-left').height * 0.3),
                wingNotch: () => {
                    const end = wingNotch.maxX - mm.wing;
                    return across(end - mm.wingNotch, end, wingNotch.minY + wingNotch.height * 0.3);
                },
                wingRadius: () => {
                    const wing = part('back-wing-right');
                    return lead(p(wing.midX, wing.minY - font * 1.4), corner('back-wing-right', 1, 1));
                },
                innerWall: () => across(inner.minX, inner.maxX, inner.minY + inner.height * 0.3),
                innerChamfer: () => {
                    const right = part('right-outer');
                    return lead(p(right.midX, right.minY + font * 2), p(right.minX + mm.innerChamfer / 2, right.minY));
                },
                platform: () => down('platform', neck.midX, neck.minY, neck.maxY),
                legAngle: () => {
                    const leg = part('front-platform-left');
                    const taper = (leg.width / 2) * Math.tan((mm.legAngle * Math.PI) / 180);
                    return lead(p(leg.maxX + half('legAngle') + font * 1.5, leg.minY + font * 2.2), p(leg.midX, leg.minY + taper));
                },
                bleed: bleed('right-outer'),
            };
        }
    }

    /* ------------------------------------------------ the hang tab and auto lock bottom of a tuck carton */
    const out: FlapPlaces = {};
    const hole = has('hang-tab') ? bounds(part('hang-tab').panel.holes ?? []) : null;
    if (hole) {
        const tab = part('hang-tab');
        out.hangTab = () => down('hangTab', tab.minX + font * 0.8, tab.minY, tab.maxY);
        out.hangHoleWidth = () => ({ at: p((hole.minX + hole.maxX) / 2, hole.minY - font * 1.7), line: { a: p(hole.minX, hole.minY - font * 0.6), b: p(hole.maxX, hole.minY - font * 0.6) } });
        out.hangHoleHeight = () => down('hangHoleHeight', hole.maxX + font * 0.6, hole.minY, hole.maxY);
    }
    if (has('bottom-back-hook')) {
        const [back, side1, front, hook, flap, glueTab, sideFlap] = ['back', 'side-1', 'front', 'bottom-back-hook', 'bottom-front', 'bottom-front-glue-tab', 'bottom-side-1'].map(part);
        const crease = flap.minY;
        out.autoHook = () => down('autoHook', hook.minX + hook.width * 0.35, hook.minY, hook.maxY);
        out.autoAngle = () => {
            const y = part('bottom-front-hook').midY;
            return lead(p(front.minX - half('autoAngle') - font * 1.2, y), p(part('bottom-front-hook').minX, y));
        };
        out.autoStep = () => lead(p(hook.maxX - font, hook.minY - font * 1.6), p(hook.maxX, hook.minY + mm.autoStep / 2));
        out.autoRadius = () => lead(p(hook.maxX, hook.maxY + font * 1.6), p(hook.maxX - 0.3, hook.minY + mm.autoStep));
        out.autoTabGap = () => {
            const y = glueTab.midY + font * 0.4;
            return lead(p(front.maxX + half('autoTabGap') + font * 1.2, y), p(front.maxX - mm.autoTabGap / 2, y));
        };
        out.autoTabRadius = () => lead(p(glueTab.midX, glueTab.maxY + font * 1.6), corner('bottom-front-glue-tab', 1, 1));
        out.autoGap = () => lead(p(side1.midX, crease - font * 1.8), p(front.minX + mm.autoGap / 2, crease));
        out.autoSideAngle = () =>
            lead(p(sideFlap.midX + font * 0.6, sideFlap.midY), p(sideFlap.minX + (sideFlap.height / 2) * Math.tan((mm.autoSideAngle * Math.PI) / 180), sideFlap.midY));
        out.autoRelief = () => lead(p(back.maxX - half('autoRelief') - font * 2, crease - font * 1.8), p(back.maxX - mm.autoRelief, crease + mm.autoRelief));
    }
    return out;
}
