import { boardThickness, bounds, formatMeasuredDimension, mirrorPolygonX, sheetBoxes, toMm } from '@/lib/dieline';
import { measuredFlipGiftStock } from '@/lib/three/boxStock';
import type { BoxSide } from '@/store/useEditorStore';
import type { BoxParams, DielineResult, Panel, Pt } from '@/types/design';
import { FabricText, Line, Path, type FabricObject } from 'fabric';

export type DimensionSpec = {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    valueMm: number;
    /** A measured mm label may round differently from the underlying span. */
    labelMm?: number;
    orientation: 'horizontal' | 'vertical';
    color: string;
    labelColor?: string;
    placement: 'inside' | 'outside';
    /** Free space (mm) right of a vertical arrow: on a low wall the label goes there, larger than would fit in the line. */
    roomRight?: number;
    fontSizeMm?: number;
    labelBelow?: boolean;
    labelBelowLine?: boolean;
    /** An outside vertical label on the left of its line. */
    labelLeft?: boolean;
    crossingX?: number;
    /** Pacdora draws open (unfilled) arrowheads on its inside-panel dimensions. */
    arrowStyle?: 'filled' | 'open';
    /** Witness lines extending from the dieline edge to an overall dimension arrow. */
    witness?: [number, number, number, number][];
};

const AUXILIARY_PANEL_RE = /(turnin|dust|ear|glue|tuck|flap|corner|notch|wing|lip|chamfer|inner)/i;
/** The panel a tray-like box is drawn around. The front of a tuck end box is also an unhinged panel, but a wall. */
const STANDS_ON_RE = /(^|-)(base|cover)$/;
const BASIC_DIM_COLOR = '#18776d';
const PACDORA_DIM_COLOR = '#2563eb';
const OVERALL_LINE_COLOR = '#64748b';
const OVERALL_TEXT_COLOR = '#334155';
const DIMENSION_STROKE_WIDTH = 1.25;

export function formatDimension(valueMm: number, unit: 'mm' | 'in'): string {
    return formatMeasuredDimension(valueMm, unit);
}

type PanelBox = { panel: Panel; minX: number; maxX: number; minY: number; maxY: number; width: number; height: number; area: number };

function measurePanels(panels: Panel[], side: BoxSide, sheetWidth: number): PanelBox[] {
    return panels
        .map((panel) => {
            const poly: Pt[] = side === 'inside' ? mirrorPolygonX(panel.polygon, sheetWidth) : panel.polygon;
            const b = bounds([poly]);
            return {
                panel,
                minX: b.minX,
                maxX: b.maxX,
                minY: b.minY,
                maxY: b.maxY,
                width: b.width,
                height: b.height,
                area: b.width * b.height,
            };
        })
        .filter((b) => b.width >= 10 && b.height >= 10);
}

/**
 * A self-locking tray's back wall is a hair longer than the box and steps into the base at its lock
 * slots: its base and back wall are measured from crease to crease, so they read as the size asked for.
 */
function betweenCreases(panels: Panel[], base?: PanelBox, back?: PanelBox): [PanelBox | undefined, PanelBox | undefined] {
    const crease = (id: string) => panels.find((p) => p.id === id)?.hinge;
    const [left, right, foot] = [crease('left'), crease('right'), crease('back')];
    if (!base || !back || !left || !right || !foot || !crease('back-rim')) return [base, back];
    const width = Math.abs(right.a.x - left.a.x);
    const minX = (base.minX + base.maxX - width) / 2;
    return [
        { ...base, minX, maxX: minX + width, width },
        { ...back, maxY: foot.a.y, height: foot.a.y - back.minY },
    ];
}

/**
 * The box's own sizes in mm, and how far board allowances may put a panel off them. Null for rigid
 * boxes: their sheets are greyboard and wrap paper, cut to other sizes than the box's.
 */
type AskedSize = { L: number; W: number; D: number; slack: number };

function askedSize(params?: BoxParams | null): AskedSize | null {
    if (!params || params.construction === 'rigid') return null;
    const mm = (v: number) => toMm(v, params.unit);
    // These sheets are laid out with the box's length running down and its width across.
    const lengthRunsDown = params.style === 'flip-top-gift' || params.style === 'double-snap-lock' || params.options?.fefco0427;
    const [across, down] = lengthRunsDown ? [params.width, params.length] : [params.length, params.width];
    return { L: mm(across), W: mm(down), D: mm(params.depth), slack: Math.max(0.1, 4 * mm(boardThickness(params))) };
}

/** The panel whose span is nearest to `want`, the first of equals; undefined when none is within the slack. */
function nearest(boxes: PanelBox[], span: 'width' | 'height', want: number, slack: number): PanelBox | undefined {
    let best: PanelBox | undefined;
    for (const b of boxes) {
        const off = Math.abs(b[span] - want);
        if (off <= slack && (!best || off < Math.abs(best[span] - want) - 0.05)) best = b;
    }
    return best;
}

/**
 * A box that stands on its length × width panel (trays, lids and bases): both sizes on that panel and
 * the height on a wall, the way Pacdora labels them. Null for a box of any other shape.
 */
function traySizes(measured: PanelBox[], { L, W, D, slack }: AskedSize, onSide = false): DimensionSpec[] | null {
    const off = (m: PanelBox) => Math.max(Math.abs(m.width - L), Math.abs(m.height - W));
    // The mailer's base also holds its double side walls, hence the wider allowance.
    const base = measured.filter((m) => !m.panel.hinge && STANDS_ON_RE.test(m.panel.id) && off(m) <= 3 * slack).sort((a, b) => off(a) - off(b))[0];
    if (!base) return null;
    const across = (m: PanelBox, at: number): DimensionSpec => ({
        x1: m.minX,
        y1: m.minY + m.height * at,
        x2: m.maxX,
        y2: m.minY + m.height * at,
        valueMm: m.width,
        orientation: 'horizontal',
        color: BASIC_DIM_COLOR,
        placement: 'inside',
    });
    const down = (m: PanelBox, at: number): DimensionSpec => ({
        x1: m.minX + m.width * at,
        y1: m.minY,
        x2: m.minX + m.width * at,
        y2: m.maxY,
        valueMm: m.height,
        orientation: 'vertical',
        color: BASIC_DIM_COLOR,
        placement: 'inside',
    });
    const walls = measured.filter((m) => m.panel.parentId === base.panel.id);
    // The gift sleeve tray's long walls and the easy flip top's end flaps are a board or two lower than it is high: its height is on a side wall.
    const endWall = onSide ? undefined : nearest(walls, 'height', D, slack);
    const sideWall = nearest(walls, 'width', D, slack);
    const height = endWall ? { ...down(endWall, 0.1), roomRight: endWall.width * 0.36 } : sideWall ? across(sideWall, 0.25) : null;
    // The easy flip top's base is two boards short of its width, which its side walls have: marked on the one without the height.
    const full = onSide && Math.abs(base.height - W) > 0.05 ? (nearest([...walls].reverse(), 'height', W, 0.05) ?? base) : base;
    // Two trays on one sheet: the text is sized by the tray, or it would run into the other arrow.
    const font = base.panel.part ? { fontSizeMm: Math.min(base.width, base.height) * 0.1 } : {};
    return [{ ...across(base, 0.75), ...font }, { ...down(full, 0.75), ...font }, ...(height ? [height] : [])];
}

/**
 * Picks up to 3 representative inside-panel dimension arrows (matching the primary Length,
 * Width and Depth spans without repeating duplicate panels or overlapping labels). `params` tells
 * it which sizes were asked for: many boxes have panels a hair off them (a wall that tucks inside).
 */
export function pickBasicDimensions(result: DielineResult, side: BoxSide, params?: BoxParams | null): DimensionSpec[] {
    if (params?.options?.doubleDoor) {
        const floor = result.panels.find((panel) => panel.id === 'double-door-interior-floor');
        const wall = result.panels.find((panel) => panel.id === 'double-door-interior-back');
        if (floor && wall) {
            const flip = (poly: Pt[]) => side === 'inside' ? mirrorPolygonX(poly, result.overallSize.width) : poly;
            const f = bounds([flip(floor.polygon)]), t = bounds([flip(wall.polygon)]);
            const x = f.minX + f.width * .25;
            const dim = (x1:number,y1:number,x2:number,y2:number,valueMm:number,orientation:'horizontal'|'vertical'): DimensionSpec => ({x1,y1,x2,y2,valueMm,orientation,color:BASIC_DIM_COLOR,placement:'inside',fontSizeMm:Math.min(f.width,f.height)*.1});
            return [dim(f.minX,f.maxY-f.height*.2,f.maxX,f.maxY-f.height*.2,f.width,'horizontal'), dim(x,f.minY,x,f.maxY,f.height,'vertical'), dim(x,t.minY,x,t.maxY,t.height,'vertical')];
        }
    }
    const giftPositions = {
        // Length panel and height fraction, width fraction, height panel and horizontal fraction.
        'tuck-tongue-inserts': [2, .75, .25, 1, .75],
        'tuck-roof-type': [2, .67, .33, 2, .33],
        'tuck-lid': [0, .67, .33, 0, .33],
        'tuck-lid-110090': [2, .68, .52, 2, .5],
        'christmas-heart-112060': [2, .68, .52, 2, .5],
        'tuck-bottom-buckles': [0, .75, .5, 2, .5],
        'tuck-auto-lock-bottom': [0, .25, .75, 1, .25],
    };
    if (params && Object.hasOwn(giftPositions, params.style)) {
        const [lp, ly, wy, hp, hx] = giftPositions[params.style as keyof typeof giftPositions];
        const l = toMm(params.length, params.unit);
        const w = toMm(params.width, params.unit);
        const h = toMm(params.depth, params.unit);
        const roof = params.style === 'tuck-roof-type';
        const left = roof ? 0 : bounds([result.panels.find(p => p.id === 'glue')!.polygon]).maxX;
        const edge = left + l - (roof ? .5 : 0);
        const starts = [left, edge, edge + w];
        const top = bounds([result.panels.find(p => p.id === 'side-1')!.polygon]).maxY - h;
        const mirror = (x: number) => side === 'inside' ? result.overallSize.width - x : x;
        const x = mirror(starts[hp] + hx * (hp === 1 ? w : l));
        const pacdora110090 = params.style === 'tuck-lid-110090' || params.style === 'christmas-heart-112060';
        const common = { color: pacdora110090 ? PACDORA_DIM_COLOR : BASIC_DIM_COLOR, placement: 'inside' as const, fontSizeMm: Math.min(h * .065, w * .115), ...(pacdora110090 ? { arrowStyle: 'open' as const } : {}) };
        const across = (start: number, y: number, valueMm: number): DimensionSpec => ({
            ...common, x1: mirror(start), x2: mirror(start + valueMm), y1: y, y2: y, valueMm, orientation: 'horizontal',
        });
        return [
            across(starts[lp], top + h * ly, l),
            across(edge, top + h * wy, w),
            { ...common, x1: x, x2: x, y1: top, y2: top + h, valueMm: h, orientation: 'vertical' },
        ];
    }
    const hasBaseBoard =
        result.parts?.includes('base-board') || result.panels.some((panel) => panel.part === 'base-board');
    // Rigid lid & base (Pacdora 366010), the double door box (362081) and the magnetic gift box (36101102): their sizes on the base board, as Pacdora marks them. The
    // board's floor is the inside length × width; the depth is its wall less the floor board (a lid & base: its whole wall).
    const lidBaseFloor = params && ['rigid-lid-base', 'lotion-lid-36601009', 'rigid-double-door', 'rigid-double-door-open', 'rigid-magnetic-gift', 'rigid-flip-magnetic', 'rigid-open-gift'].includes(params.style) ? result.panels.find((panel) => panel.id === 'base-board-floor') : undefined;
    const lidBaseWall = lidBaseFloor && result.panels.find((panel) => panel.id === 'base-board-back');
    if (lidBaseFloor && lidBaseWall) {
        const flip = (poly: Pt[]) => (side === 'inside' ? mirrorPolygonX(poly, result.overallSize.width) : poly);
        const f = bounds([flip(lidBaseFloor.polygon)]);
        const w = bounds([flip(lidBaseWall.polygon)]);
        const board = Math.max(0, (w.width - f.width) / 2);
        const depth = params?.style === 'rigid-lid-base' || params?.style === 'lotion-lid-36601009' || params?.style === 'rigid-flip-magnetic' ? w.height : w.height - (params?.style === 'rigid-magnetic-gift' ? toMm(params.rigid?.boardThickness ?? params.thickness, params.unit) : board);
        const x = side === 'inside' ? f.minX + f.width * 0.2 : f.maxX - f.width * 0.2;
        const font = { fontSizeMm: Math.min(f.width, f.height) * 0.1 };
        const dim = (x1: number, y1: number, x2: number, y2: number, valueMm: number, orientation: 'horizontal' | 'vertical'): DimensionSpec => ({
            x1,
            y1,
            x2,
            y2,
            valueMm,
            orientation,
            color: BASIC_DIM_COLOR,
            placement: 'inside',
            ...font,
        });
        return [
            dim(f.minX, f.maxY - f.height * 0.2, f.maxX, f.maxY - f.height * 0.2, f.width, 'horizontal'),
            dim(x, f.minY, x, f.maxY, f.height, 'vertical'),
            dim(x, w.minY, x, w.minY + depth, depth, 'vertical'),
        ];
    }
    if (hasBaseBoard) {
        const baseBoard = result.panels.find((panel) => panel.id === 'base-board' && panel.part === 'base-board');
        if (!baseBoard) return [];

        const poly = side === 'inside' ? mirrorPolygonX(baseBoard.polygon, result.overallSize.width) : baseBoard.polygon;
        const b = bounds([poly]);
        const creaseCount = baseBoard.creases?.length ?? 0;
        const h = creaseCount >= 4 ? Math.max(0, (b.width - (creaseCount >= 2 ? 0 : 0)) * 0) : 0;
        const xCreases = (baseBoard.creases ?? [])
            .map((c) => {
                const pts = [c.a, c.b].map((p) => (side === 'inside' ? { x: result.overallSize.width - p.x, y: p.y } : p));
                return Math.abs(pts[0].x - pts[1].x) < 0.01 ? pts[0].x : null;
            })
            .filter((v): v is number => v !== null)
            .sort((a, bVal) => a - bVal);
        const yCreases = (baseBoard.creases ?? [])
            .map((c) => {
                const pts = [c.a, c.b].map((p) => (side === 'inside' ? { x: p.x, y: p.y } : p));
                return Math.abs(pts[0].y - pts[1].y) < 0.01 ? pts[0].y : null;
            })
            .filter((v): v is number => v !== null)
            .sort((a, bVal) => a - bVal);

        void h;
        const innerMinX = xCreases.length >= 2 ? xCreases[0] : b.minX;
        const innerMaxX = xCreases.length >= 2 ? xCreases[xCreases.length - 1] : b.maxX;
        const innerMinY = yCreases.length >= 2 ? yCreases[0] : b.minY;
        const innerMaxY = yCreases.length >= 2 ? yCreases[yCreases.length - 1] : b.maxY;
        const innerW = Math.max(0, innerMaxX - innerMinX);
        const innerH = Math.max(0, innerMaxY - innerMinY);
        const flapH = Math.max(0, innerMinY - b.minY);

        return [
            {
                x1: innerMinX,
                y1: innerMaxY - innerH * 0.14,
                x2: innerMaxX,
                y2: innerMaxY - innerH * 0.14,
                valueMm: innerW,
                orientation: 'horizontal',
                color: BASIC_DIM_COLOR,
                placement: 'inside',
            },
            {
                x1: innerMaxX - innerW * 0.08,
                y1: innerMinY,
                x2: innerMaxX - innerW * 0.08,
                y2: innerMaxY,
                valueMm: innerH,
                orientation: 'vertical',
                color: BASIC_DIM_COLOR,
                placement: 'inside',
            },
            {
                x1: innerMinX + innerW * 0.5,
                y1: b.minY,
                x2: innerMinX + innerW * 0.5,
                y2: innerMinY,
                valueMm: flapH,
                orientation: 'vertical',
                color: BASIC_DIM_COLOR,
                placement: 'inside',
            },
        ];
    }

    // 36021001 Drawer Gift Box: length across the drawer board strip,
    // width down its width panel and depth down its depth panel, blue
    // arrows inside the panels. Values follow custom sizes.
    if (params?.style === 'drawer-gift-36021001') {
        const depthPanel = result.panels.find((panel) => panel.id === 'drawer-board-face-1');
        const widthPanel = result.panels.find((panel) => panel.id === 'drawer-board-face-2');
        if (depthPanel && widthPanel) {
            const flip = (poly: Pt[]) => side === 'inside' ? mirrorPolygonX(poly, result.overallSize.width) : poly;
            const db = bounds([flip(depthPanel.polygon)]);
            const wb = bounds([flip(widthPanel.polygon)]);
            const [length, width, depth] = [params.length, params.width, params.depth].map((v) => toMm(v, params.unit));
            const common = { color: PACDORA_DIM_COLOR, placement: 'inside' as const, arrowStyle: 'open' as const, fontSizeMm: Math.min(width, depth) * 0.11 };
            const widthX = wb.minX + wb.width * (side === 'inside' ? 0.25 : 0.75);
            const depthX = db.minX + db.width * (side === 'inside' ? 0.75 : 0.25);
            return [
                { ...common, x1: wb.minX, x2: wb.minX + length, y1: wb.minY + wb.height * 0.75, y2: wb.minY + wb.height * 0.75, valueMm: length, orientation: 'horizontal' },
                { ...common, x1: widthX, x2: widthX, y1: wb.minY, y2: wb.minY + width, valueMm: width, orientation: 'vertical' },
                { ...common, x1: depthX, x2: depthX, y1: db.minY, y2: db.minY + depth, valueMm: depth, orientation: 'vertical' },
            ];
        }
    }

    const hasDrawerBoard =
        result.parts?.includes('drawer-board') || result.panels.some((panel) => panel.part === 'drawer-board');
    if (hasDrawerBoard) {
        const backdrop = result.panels.find((panel) => panel.id === 'board-backdrop');
        const foldTop = result.panels.find((panel) => panel.id === 'board-flap-top');
        const foldBottom = result.panels.find((panel) => panel.id === 'board-flap-bottom');
        if (!backdrop || !foldTop || !foldBottom) return [];

        const transform = (pts: Pt[]) => (side === 'inside' ? mirrorPolygonX(pts, result.overallSize.width) : pts);
        const sheet = bounds([transform(backdrop.polygon)]);
        const topB = bounds([transform(foldTop.polygon)]);
        const bottomB = bounds([transform(foldBottom.polygon)]);

        const baseMinX = topB.minX;
        const baseMaxX = topB.maxX;
        const baseMinY = topB.minY;
        const baseMaxY = bottomB.minY;
        const baseW = baseMaxX - baseMinX;
        const baseH = baseMaxY - baseMinY;
        const height = Math.max(0, baseMinY - sheet.minY);

        return [
            {
                x1: baseMinX,
                y1: baseMaxY - baseH * 0.14,
                x2: baseMaxX,
                y2: baseMaxY - baseH * 0.14,
                valueMm: baseW,
                orientation: 'horizontal',
                color: BASIC_DIM_COLOR,
                placement: 'inside',
            },
            {
                x1: baseMaxX - baseW * 0.08,
                y1: baseMinY,
                x2: baseMaxX - baseW * 0.08,
                y2: baseMaxY,
                valueMm: baseH,
                orientation: 'vertical',
                color: BASIC_DIM_COLOR,
                placement: 'inside',
            },
            {
                x1: baseMinX + baseW * 0.5,
                y1: sheet.minY,
                x2: baseMinX + baseW * 0.5,
                y2: baseMinY,
                valueMm: height,
                orientation: 'vertical',
                color: BASIC_DIM_COLOR,
                placement: 'inside',
            },
        ];
    }

    const measured = measurePanels(result.panels, side, result.overallSize.width);
    if (!measured.length) return [];

    const primary = measured.filter((m) => !AUXILIARY_PANEL_RE.test(m.panel.id));
    const pool = (primary.length ? primary : measured).sort((a, b) => b.area - a.area);

    const byId = new Map(measured.map((m) => [m.panel.id, m]));
    // Tree-shaped holiday box (Pacdora 181600), as on Pacdora: the base and
    // height arrows inside the body tree panel (180 across near its base,
    // 200 from apex to base line, clear of the trunk below it) and the depth
    // arrow inside the body band. The generic pick would label the band's
    // slope width instead and run the base arrow across the slopes.
    const [treeFront, treeBand] = [byId.get('tree-front'), byId.get('band-0')];
    if (params?.style === 'tree-holiday' && treeFront && treeBand) {
        const [length, width] = [params.length, params.width].map((v) => toMm(v, params.unit));
        const common = { color: BASIC_DIM_COLOR, placement: 'inside' as const, fontSizeMm: Math.min(length, width) * 0.09 };
        const at = (box: PanelBox, r: number) => box.minX + box.width * (side === 'inside' ? 1 - r : r);
        const baseY = treeFront.minY + width;
        return [
            { x1: treeFront.minX, y1: treeFront.minY + width * 0.85, x2: treeFront.minX + length, y2: treeFront.minY + width * 0.85, valueMm: length, orientation: 'horizontal', ...common },
            { x1: at(treeFront, 0.56), y1: treeFront.minY, x2: at(treeFront, 0.56), y2: baseY, valueMm: width, orientation: 'vertical', ...common },
            { x1: at(treeBand, 0.62), y1: treeBand.minY, x2: at(treeBand, 0.62), y2: treeBand.maxY, valueMm: treeBand.height, orientation: 'vertical', ...common },
        ];
    }
    // 150040 FEFCO 0421: width and length inside the base, depth across the
    // lid-hinge wall (D deep, where the left wall is D-t).
    if (params?.style === 'fefco-0421') {
        const base = byId.get('base'), right = byId.get('right');
        if (base && right) {
            const [length, width, depth] = [params.length, params.width, params.depth].map((v) => toMm(v, params.unit));
            const common = { color: BASIC_DIM_COLOR, placement: 'inside' as const, fontSizeMm: Math.min(length, width) * 0.09 };
            const at = (box: PanelBox, r: number) => box.minX + box.width * (side === 'inside' ? 1 - r : r);
            return [
                { x1: base.minX, y1: base.minY + base.height * 0.72, x2: base.maxX, y2: base.minY + base.height * 0.72, valueMm: width, orientation: 'horizontal', ...common },
                { x1: at(base, 0.82), y1: base.minY, x2: at(base, 0.82), y2: base.maxY, valueMm: length, orientation: 'vertical', ...common },
                { x1: right.minX, y1: right.minY + right.height * 0.3, x2: right.minX + depth, y2: right.minY + right.height * 0.3, valueMm: depth, orientation: 'horizontal', ...common },
            ];
        }
    }
    // 110080 round lock: Pacdora marks length and height inside the front panel and the
    // narrow width across the spine, crease to crease. The back is a caliper shorter
    // than the height asked for, so measuring panels generically read 309 for 310.
    if (params?.style === 'tuck-round-lock') {
        const front = byId.get('front');
        if (front) {
            const l = toMm(params.length, params.unit);
            const w = toMm(params.width, params.unit);
            const h = toMm(params.depth, params.unit);
            const common = { color: BASIC_DIM_COLOR, placement: 'inside' as const, fontSizeMm: Math.min(front.height * 0.07, front.width * 0.09) };
            const y = front.minY + front.height * 0.75;
            const spineEdge = side === 'inside' ? front.maxX : front.minX;
            const heightX = front.minX + front.width * (side === 'inside' ? 0.75 : 0.25);
            return [
                { ...common, x1: front.minX, x2: front.maxX, y1: y, y2: y, valueMm: l, orientation: 'horizontal' },
                { ...common, x1: spineEdge + (side === 'inside' ? w : -w), x2: spineEdge, y1: y, y2: y, valueMm: w, orientation: 'horizontal', labelBelowLine: true },
                { ...common, x1: heightX, x2: heightX, y1: front.minY, y2: front.maxY, valueMm: h, orientation: 'vertical' },
            ];
        }
    }
    // 150083 flip top rectangle: Pacdora-style arrows inside the base (L x W)
    // and down a side wall (D), values following custom sizes.
    if (params?.style === 'flip-top-rectangle-150083') {
        const base = byId.get('base'), wall = byId.get('left');
        if (base && wall) {
            const [length, width, depth] = [params.length, params.width, params.depth].map((v) => toMm(v, params.unit));
            const common = { color: BASIC_DIM_COLOR, placement: 'inside' as const, fontSizeMm: Math.min(base.width, base.height) * 0.1 };
            const baseX = base.minX + base.width * (side === 'inside' ? 0.25 : 0.75);
            const wallY = wall.minY + wall.height * 0.75;
            return [
                { ...common, orientation: 'horizontal', x1: base.minX, x2: base.minX + length, y1: base.minY + base.height * 0.75, y2: base.minY + base.height * 0.75, valueMm: length },
                { ...common, orientation: 'vertical', x1: baseX, x2: baseX, y1: base.minY, y2: base.minY + width, valueMm: width },
                { ...common, orientation: 'horizontal', x1: wall.minX, x2: wall.minX + depth, y1: wallY, y2: wallY, valueMm: depth },
            ];
        }
    }
    // 156004 tuck snap lock (DXF 162.5x102x82): length + depth inside
    // the front wall, width down the base, arrows inside the panels.
    if (params?.style === 'tuck-snap-lock') {
        const front = byId.get('front'), base = byId.get('base');
        if (front && base) {
            const [l, w, d] = [params.length, params.width, params.depth].map((v) => toMm(v, params.unit));
            const common = { color: BASIC_DIM_COLOR, placement: 'inside' as const, fontSizeMm: Math.min(front.height * 0.09, front.width * 0.07) };
            const y = front.minY + front.height * 0.75;
            const depthX = front.minX + front.width * (side === 'inside' ? 0.75 : 0.25);
            const widthX = base.minX + base.width * (side === 'inside' ? 0.25 : 0.75);
            return [
                { ...common, x1: front.minX, x2: front.minX + l, y1: y, y2: y, valueMm: l, orientation: 'horizontal' },
                { ...common, x1: depthX, x2: depthX, y1: front.minY, y2: front.minY + d, valueMm: d, orientation: 'vertical' },
                { ...common, x1: widthX, x2: widthX, y1: base.minY, y2: base.minY + w, valueMm: w, orientation: 'vertical' },
            ];
        }
    }
    // 106010 back-open auto-lock: length + height inside the front panel,
    // width inside side-1, crease to crease, as on the tuck family.
    if (params?.style === 'back-open-auto-lock') {
        const front = byId.get('front'), sidePanel = byId.get('side-1');
        if (front && sidePanel) {
            const [l, w, h] = [params.length, params.width, params.depth].map((v) => toMm(v, params.unit));
            const common = { color: BASIC_DIM_COLOR, placement: 'inside' as const, fontSizeMm: Math.min(front.height * 0.07, front.width * 0.09) };
            const y = front.minY + front.height * 0.75;
            const heightX = front.minX + front.width * (side === 'inside' ? 0.75 : 0.25);
            return [
                { ...common, x1: front.minX, x2: front.minX + l, y1: y, y2: y, valueMm: l, orientation: 'horizontal' },
                { ...common, x1: sidePanel.minX, x2: sidePanel.minX + w, y1: y, y2: y, valueMm: w, orientation: 'horizontal', labelBelowLine: true },
                { ...common, x1: heightX, x2: heightX, y1: front.minY, y2: front.minY + h, valueMm: h, orientation: 'vertical' },
            ];
        }
    }
    // 157080 Packaging Renovate: Pacdora marks 150 across a main wall, 60 down it (width)
    // and 60 down the top wall (depth), arrows inside the panels. Values follow custom sizes.
    if (params?.style === 'flip-top-renovate') {
        const front = byId.get('wall-front'), top = byId.get('wall-top');
        if (front && top) {
            const [length, width, depth] = [params.length, params.width, params.depth].map((v) => toMm(v, params.unit));
            const common = { color: BASIC_DIM_COLOR, placement: 'inside' as const, fontSizeMm: Math.min(front.width, front.height) * 0.14 };
            const y = front.minY + front.height * 0.75;
            const frontX = front.minX + front.width * (side === 'inside' ? 0.25 : 0.75);
            const topX = top.minX + top.width * (side === 'inside' ? 0.75 : 0.25);
            return [
                { ...common, x1: front.minX, x2: front.minX + length, y1: y, y2: y, valueMm: length, orientation: 'horizontal' },
                { ...common, x1: frontX, x2: frontX, y1: front.minY, y2: front.minY + width, valueMm: width, orientation: 'vertical' },
                { ...common, x1: topX, x2: topX, y1: top.minY, y2: top.minY + depth, valueMm: depth, orientation: 'vertical' },
            ];
        }
    }
    // Four-sided corner flip top (151240): Pacdora-style blue arrows inside
    // the base floor (length x width) and inside the front wall (depth),
    // following custom sizes.
    if (params?.style === 'four-sided-corner-flip-top') {
        const base = byId.get('base-center'), front = byId.get('base-front');
        if (base && front) {
            const [length, width, depth] = [params.length, params.width, params.depth].map((v) => toMm(v, params.unit));
            const common = { color: '#008cff', placement: 'inside' as const, fontSizeMm: Math.min(base.width, base.height) * 0.1 };
            const baseX = base.minX + base.width * (side === 'inside' ? 0.75 : 0.25);
            const frontX = front.minX + front.width * (side === 'inside' ? 0.25 : 0.75);
            return [
                { ...common, orientation: 'horizontal', x1: base.minX, x2: base.minX + length, y1: base.minY + base.height * 0.75, y2: base.minY + base.height * 0.75, valueMm: length },
                { ...common, orientation: 'vertical', x1: baseX, x2: baseX, y1: base.minY, y2: base.minY + width, valueMm: width },
                { ...common, orientation: 'vertical', x1: frontX, x2: frontX, y1: front.minY, y2: front.minY + depth, valueMm: depth },
            ];
        }
    }
    // Flower lid (163020): Pacdora marks the manufacture size with blue arrows inside the lid top
    // and inside the base floor. The floor itself is cut 5 mm larger, so its arrows span the
    // asked-for size centred in the panel rather than the panel's own 105.6 mm at defaults.
    if (params?.style === 'flower-lid-base') {
        const lid = byId.get('lid-top'), base = byId.get('base');
        if (lid && base) {
            const [length, width] = [toMm(params.length, params.unit), toMm(params.width, params.unit)];
            const common = { color: '#008cff', placement: 'inside' as const, fontSizeMm: Math.min(lid.width, lid.height) * 0.1 };
            const across = (m: PanelBox, span: number, at: number): DimensionSpec => {
                const x1 = m.minX + (m.width - span) / 2, y = m.minY + m.height * at;
                return { ...common, orientation: 'horizontal', x1, x2: x1 + span, y1: y, y2: y, valueMm: span };
            };
            const down = (m: PanelBox, span: number, at: number): DimensionSpec => {
                const y1 = m.minY + (m.height - span) / 2, x = m.minX + m.width * at;
                return { ...common, orientation: 'vertical', x1: x, x2: x, y1, y2: y1 + span, valueMm: span };
            };
            const lidX = side === 'inside' ? 0.25 : 0.75, baseX = side === 'inside' ? 0.75 : 0.25;
            return [across(lid, length, 0.75), down(lid, width, lidX), across(base, length, 0.25), down(base, width, baseX)];
        }
    }
    // Square box with lid (188260): blue arrows inside the base for the square,
    // down the back wall for the depth, and across the lid.
    if (params?.style === 'square-lid-base') {
        const lid = byId.get('lid'), base = byId.get('base'), back = byId.get('back');
        if (lid && base && back) {
            const [length, width, depth] = [params.length, params.width, params.depth].map((v) => toMm(v, params.unit));
            const common = { color: '#008cff', placement: 'inside' as const, fontSizeMm: Math.min(base.width, base.height) * 0.1 };
            const across = (m: PanelBox, span: number, at: number): DimensionSpec => {
                const x1 = m.minX + (m.width - span) / 2, y = m.minY + m.height * at;
                return { ...common, orientation: 'horizontal', x1, x2: x1 + span, y1: y, y2: y, valueMm: span };
            };
            const baseX = side === 'inside' ? 0.25 : 0.75;
            return [
                across(base, length, 0.75),
                { ...common, orientation: 'vertical', x1: base.minX + base.width * baseX, x2: base.minX + base.width * baseX, y1: base.minY, y2: base.minY + width, valueMm: width },
                { ...common, orientation: 'vertical', x1: back.minX + back.width * 0.5, x2: back.minX + back.width * 0.5, y1: back.minY, y2: back.minY + depth, valueMm: depth },
                across(lid, length, 0.25),
            ];
        }
    }
    // Long sleeve drawer (360210): length inside the drawer side face, width
    // down its floor face and depth down the side face, centred in panels cut
    // 0.6 mm over the asked-for size (the wrap allowance in the DXF).
    if (params?.style === 'long-sleeve-drawer') {
        const sideFace = byId.get('drawer-face-2'), floor = byId.get('drawer-face-3'), sleeve = byId.get('sleeve-face-3');
        if (sideFace && floor && sleeve) {
            const [length, width, depth] = [params.length, params.width, params.depth].map((v) => toMm(v, params.unit));
            const common = { color: '#008cff', placement: 'inside' as const, fontSizeMm: Math.min(width, depth) * 0.14 };
            const across = (m: PanelBox, span: number, at: number): DimensionSpec => {
                const x1 = m.minX + (m.width - span) / 2, y = m.minY + m.height * at;
                return { ...common, orientation: 'horizontal', x1, x2: x1 + span, y1: y, y2: y, valueMm: span };
            };
            const down = (m: PanelBox, span: number, at: number): DimensionSpec => {
                const y1 = m.minY + (m.height - span) / 2, x = m.minX + m.width * at;
                return { ...common, orientation: 'vertical', x1: x, x2: x, y1, y2: y1 + span, valueMm: span };
            };
            const xAt = side === 'inside' ? 0.25 : 0.75;
            return [
                across(sideFace, length, 0.72),
                down(sideFace, depth, xAt),
                down(floor, width, 1 - xAt),
                across(sleeve, Math.max(1, sleeve.width - 0.6), 0.72),
            ];
        }
    }
    // Double ears lid (161013): manufacture size marked inside the base floor and the lid
    // top (the lid floor itself is cut 5 mm larger, so its arrows span the asked-for size
    // centred in the panel), like the flower lid's blue arrows.
    if (params?.style === 'double-ears-lid-base') {
        const lid = byId.get('lid'), base = byId.get('base');
        if (lid && base) {
            const [length, width] = [toMm(params.length, params.unit), toMm(params.width, params.unit)];
            const common = { color: '#008cff', placement: 'inside' as const, fontSizeMm: Math.min(base.width, base.height) * 0.08 };
            const across = (m: PanelBox, span: number, at: number): DimensionSpec => {
                const x1 = m.minX + (m.width - span) / 2, y = m.minY + m.height * at;
                return { ...common, orientation: 'horizontal', x1, x2: x1 + span, y1: y, y2: y, valueMm: span };
            };
            const down = (m: PanelBox, span: number, at: number): DimensionSpec => {
                const y1 = m.minY + (m.height - span) / 2, x = m.minX + m.width * at;
                return { ...common, orientation: 'vertical', x1: x, x2: x, y1, y2: y1 + span, valueMm: span };
            };
            const baseX = side === 'inside' ? 0.25 : 0.75, lidX = side === 'inside' ? 0.75 : 0.25;
            return [across(base, length, 0.75), down(base, width, baseX), across(lid, length, 0.25), down(lid, width, lidX)];
        }
    }
    // Polygonal lid (181220): wall side and height inside the base middle wall,
    // lid height inside the lid middle wall, and the apothem (length) inside
    // the base cap from its wall edge to the polygon centre. Blue, inside panels.
    if (params?.style === 'polygonal-lid-181220') {
        const sides = Math.max(3, Math.min(12, Math.round(params.flapSizes?.polygonSides ?? 5)));
        const mid = Math.floor(sides / 2);
        const baseWall = byId.get(`base-wall-${mid}`), lidWall = byId.get(`lid-wall-${mid}`), baseCap = byId.get('base-cap');
        if (baseWall && lidWall && baseCap) {
            const length = toMm(params.length, params.unit);
            const common = { color: '#008cff', placement: 'inside' as const, fontSizeMm: Math.min(baseWall.width, baseWall.height) * 0.11 };
            const baseX = baseWall.minX + baseWall.width * (side === 'inside' ? 0.75 : 0.25);
            const lidX = lidWall.minX + lidWall.width * (side === 'inside' ? 0.25 : 0.75);
            return [
                { ...common, orientation: 'horizontal', x1: baseWall.minX, x2: baseWall.maxX, y1: baseWall.minY + baseWall.height * 0.75, y2: baseWall.minY + baseWall.height * 0.75, valueMm: baseWall.width },
                { ...common, orientation: 'vertical', x1: baseX, x2: baseX, y1: baseWall.minY, y2: baseWall.maxY, valueMm: baseWall.height },
                { ...common, orientation: 'vertical', x1: lidX, x2: lidX, y1: lidWall.minY, y2: lidWall.maxY, valueMm: lidWall.height },
                { ...common, orientation: 'vertical', x1: (baseWall.minX + baseWall.maxX) / 2, x2: (baseWall.minX + baseWall.maxX) / 2, y1: baseWall.maxY, y2: baseWall.maxY + length, valueMm: length },
            ];
        }
    }
    if (params?.style === 'four-corner-tray' && params.measuredPaperPreset && params.unit === 'mm'
        && params.length === 305 && params.width === 202 && params.depth === 61 && result.dxfBleed) {
        const base = byId.get('base');
        if (base) {
            const common = { color: BASIC_DIM_COLOR, placement: 'inside' as const };
            const edge = side === 'inside' ? base.maxX : base.minX;
            const x = base.minX + base.width * (side === 'inside' ? .25 : .75);
            const y = base.minY + base.height * .75, z = base.minY + base.height * .25;
            return [
                { ...common, orientation: 'horizontal', x1: base.minX, x2: base.maxX, y1: y, y2: y, valueMm: base.width },
                { ...common, orientation: 'vertical', x1: x, x2: x, y1: base.minY, y2: base.maxY, valueMm: base.height },
                { ...common, orientation: 'horizontal', x1: edge + (side === 'inside' ? params.depth : -params.depth),
                    x2: edge, y1: z, y2: z, valueMm: params.depth },
            ];
        }
    }
    // 16001002 measures the tray. The lid has material clearance and its own overall arrows.
    if (params?.style === 'lid-base' && params.options?.perfumeLid) {
        const base = byId.get('base-floor'), wall = byId.get('base-top');
        if (base && wall) {
            const common = { color: BASIC_DIM_COLOR, placement: 'inside' as const };
            const y = base.minY + base.height * .75;
            const widthX = base.minX + base.width * (side === 'inside' ? .75 : .25);
            const depthX = base.minX + base.width * (side === 'inside' ? .25 : .75);
            return [
                { ...common, orientation: 'horizontal', x1: base.minX, x2: base.maxX, y1: y, y2: y, valueMm: base.width },
                { ...common, orientation: 'vertical', x1: widthX, x2: widthX, y1: base.minY, y2: base.maxY, valueMm: base.height },
                { ...common, orientation: 'vertical', x1: depthX, x2: depthX, y1: wall.minY, y2: base.minY, valueMm: base.minY - wall.minY },
            ];
        }
    }
    // 100242 has a split front and a shortened outer wall. The back spans the full height.
    if (params?.style === 'reverse-tuck' && params.measuredPaperPreset && params.options?.doubleTray && params.options.window) {
        const back = byId.get('back'), wall = byId.get('side-1'), front = byId.get('front');
        if (back && wall && front && byId.has('front-bottom') && Math.abs(back.height - toMm(params.depth, params.unit)) < .001) {
            const x = back.minX + back.width * (side === 'inside' ? .75 : .25);
            const y = (back.minY + front.maxY) / 2;
            const across = (panel: PanelBox): DimensionSpec => ({
                x1: panel.minX, x2: panel.maxX, y1: y, y2: y, valueMm: panel.width,
                orientation: 'horizontal', color: BASIC_DIM_COLOR, placement: 'inside',
            });
            return [across(front), across(wall), {
                x1: x, x2: x, y1: back.minY, y2: back.maxY, valueMm: back.height,
                orientation: 'vertical', color: BASIC_DIM_COLOR, placement: 'inside',
            }];
        }
    }
    const knife = result.sizes?.knife;
    if (params?.style === 'mailer' && params.mailer150010Manufacture && knife
        && (params.mailer150010Manufacture === 'custom' || result.dxfBleed)
        && Math.abs(knife.length - toMm(params.length, params.unit)) < .001
        && Math.abs(knife.width - toMm(params.width, params.unit)) < .001
        && Math.abs(knife.depth - toMm(params.depth, params.unit)) < .001) {
        const base = byId.get('base');
        if (base) {
            const middle = base.minX + base.width / 2;
            const widthX = base.minX + base.width * (side === 'inside' ? 0.25 : 0.75);
            const y = base.maxY - base.height * 0.1;
            const common = { color: BASIC_DIM_COLOR, placement: 'inside' as const };
            return [
                { ...common, x1: base.minX, x2: base.maxX, y1: y, y2: y, valueMm: knife.length, orientation: 'horizontal' },
                { ...common, x1: widthX, x2: widthX, y1: base.minY, y2: base.maxY, valueMm: knife.width, orientation: 'vertical' },
                { ...common, x1: middle, x2: middle, y1: base.minY - knife.depth, y2: base.minY, valueMm: knife.depth,
                    orientation: 'vertical', roomRight: base.width * 0.36 },
            ];
        }
    }
    if (params?.style === 'tray-handles') {
        const base = byId.get('base'), wall = byId.get('right');
        if (base && wall) {
            const fontSizeMm = Math.min(base.width, base.height) * .1;
            return [
                { x1: base.minX, y1: base.maxY - base.height * .22, x2: base.maxX, y2: base.maxY - base.height * .22, valueMm: toMm(params.length, params.unit), orientation: 'horizontal', color: BASIC_DIM_COLOR, placement: 'inside', fontSizeMm },
                { x1: base.minX + base.width * .65, y1: base.minY, x2: base.minX + base.width * .65, y2: base.maxY, valueMm: toMm(params.width, params.unit), orientation: 'vertical', color: BASIC_DIM_COLOR, placement: 'inside', fontSizeMm },
                { x1: wall.minX, y1: wall.minY + wall.height * .75, x2: wall.maxX, y2: wall.minY + wall.height * .75, valueMm: toMm(params.depth, params.unit), orientation: 'horizontal', color: BASIC_DIM_COLOR, placement: 'inside', fontSizeMm },
            ];
        }
    }
    if (params?.style === 'fefco-0409') {
        const base = byId.get('base'), wall = byId.get('right');
        if (base && wall) {
            const fontSizeMm = Math.min(base.width, base.height) * .08;
            const x = side === 'inside' ? base.maxX - base.width * .25 : base.minX + base.width * .25;
            return [
                { x1: base.minX, y1: base.minY + base.height * .25, x2: base.maxX, y2: base.minY + base.height * .25, valueMm: toMm(params.width, params.unit), orientation: 'horizontal', color: BASIC_DIM_COLOR, placement: 'inside', fontSizeMm },
                { x1: x, y1: base.minY, x2: x, y2: base.maxY, valueMm: toMm(params.length, params.unit), orientation: 'vertical', color: BASIC_DIM_COLOR, placement: 'inside', fontSizeMm },
                { x1: wall.minX, y1: wall.minY + wall.height * .75, x2: wall.maxX, y2: wall.minY + wall.height * .75, valueMm: toMm(params.depth, params.unit), orientation: 'horizontal', color: BASIC_DIM_COLOR, placement: 'inside', fontSizeMm },
            ];
        }
    }
    if (params?.style === 'flip-cover-151070' || params?.style === 'flip-top-handle') {
        const base = byId.get('base'), back = byId.get('back');
        if (base && back) {
            const fontSizeMm = Math.min(base.width, base.height) * 0.1;
            const downX = side === 'inside' ? base.maxX - base.width * 0.1 : base.minX + base.width * 0.1;
            const heightX = side === 'inside' ? back.maxX - back.width * 0.35 : back.minX + back.width * 0.35;
            // 156200's back wall is D + 2t tall; measure the box height itself.
            const heightTop = params.style === 'flip-top-handle' ? back.maxY - toMm(params.depth, params.unit) : back.minY;
            return [
                { x1: base.minX, y1: base.minY + base.height * 0.25, x2: base.maxX, y2: base.minY + base.height * 0.25, valueMm: toMm(params.length, params.unit), orientation: 'horizontal', color: BASIC_DIM_COLOR, placement: 'inside', fontSizeMm },
                { x1: downX, y1: base.minY, x2: downX, y2: base.maxY, valueMm: toMm(params.width, params.unit), orientation: 'vertical', color: BASIC_DIM_COLOR, placement: 'inside', fontSizeMm },
                { x1: heightX, y1: heightTop, x2: heightX, y2: back.maxY, valueMm: toMm(params.depth, params.unit), orientation: 'vertical', color: BASIC_DIM_COLOR, placement: 'inside', fontSizeMm },
            ];
        }
    }
    if (params?.style === 'hexagon-tuck-variation') {
        const firstPanel = byId.get('wall-3');
        const centrePanel = byId.get('wall-0');
        if (firstPanel && centrePanel) {
            const fontSizeMm = Math.min(firstPanel.height, centrePanel.height) * 0.12;
            const length = toMm(params.length, params.unit);
            const width = toMm(params.width, params.unit);
            const lengthY = firstPanel.minY + firstPanel.height * 0.76;
            const widthX = centrePanel.minX + centrePanel.width / 2;
            return [
                { x1: firstPanel.minX, y1: lengthY, x2: firstPanel.maxX, y2: lengthY, valueMm: length, orientation: 'horizontal', color: BASIC_DIM_COLOR, placement: 'inside', fontSizeMm },
                { x1: widthX, y1: centrePanel.minY, x2: widthX, y2: centrePanel.maxY, valueMm: width, orientation: 'vertical', color: BASIC_DIM_COLOR, placement: 'inside', fontSizeMm },
            ];
        }
    }
    if ((params?.style === 'straight-tuck' && params.options?.giftTuckEnd) || params?.style === 'barbie-gift' || params?.style === 'house-gift') {
        const back = byId.get('back');
        const shortSide = byId.get('side-1');
        const front = byId.get('front');
        if (back && shortSide && front) {
            const yLength = back.minY + back.height * 0.75;
            const yWidth = back.minY + back.height * 0.25;
            const heightX = front.minX + front.width * (side === 'inside' ? 0.25 : 0.75);
            const fontSizeMm = Math.min(back.height * 0.1, shortSide.width * 0.2);
            // Start at the front wall's top crease and measure only the requested body height;
            // its cut polygon can include extra tuck/fold allowance beyond that span.
            const bodyTop = front.minY;
            const bodyBottom = bodyTop + toMm(params.depth, params.unit);
            return [
                { x1: back.minX, y1: yLength, x2: back.maxX, y2: yLength, valueMm: back.width, orientation: 'horizontal', color: BASIC_DIM_COLOR, placement: 'inside', fontSizeMm },
                { x1: shortSide.minX, y1: yWidth, x2: shortSide.maxX, y2: yWidth, valueMm: shortSide.width, orientation: 'horizontal', color: BASIC_DIM_COLOR, placement: 'inside', fontSizeMm },
                { x1: heightX, y1: bodyTop, x2: heightX, y2: bodyBottom, valueMm: toMm(params.depth, params.unit), orientation: 'vertical', color: BASIC_DIM_COLOR, placement: 'inside', fontSizeMm },
            ];
        }
    }
    // Gable dimensions use the long back wall and its adjacent short side.
    if (params?.options?.arcOverlap || byId.has('top-gable-1')) {
        const back = byId.get('back');
        const shortSide = byId.get('side-1');
        if (back && shortSide) {
            const blue = '#008cff';
            const x = back.minX + back.width * (side === 'inside' ? 0.75 : 0.25);
            const yLength = back.minY + back.height * 0.75;
            const yWidth = shortSide.minY + shortSide.height * 0.25;
            const fontSizeMm = Math.min(back.height * 0.14, shortSide.width * 0.17);
            return [
                { x1: back.minX, y1: yLength, x2: back.maxX, y2: yLength, valueMm: back.width, orientation: 'horizontal', color: blue, placement: 'inside', fontSizeMm },
                { x1: shortSide.minX, y1: yWidth, x2: shortSide.maxX, y2: yWidth, valueMm: shortSide.width, orientation: 'horizontal', color: blue, placement: 'inside', fontSizeMm, labelBelowLine: true },
                { x1: x, y1: back.minY, x2: x, y2: back.maxY, valueMm: back.height, orientation: 'vertical', color: blue, placement: 'inside', fontSizeMm },
            ];
        }
    }
    // Seal end carton: the height on the front wall, as the others stop a board or two short of it. The
    // macaron box's is the front's too, marked beside it: its window takes up the front.
    const macaron = params?.style === 'macaron';
    // Full Overlap (0203) also measures the front. Its rear folds are inset by one step at each end.
    const fullOverlap = params?.style === 'full-overlap';
    if (macaron || fullOverlap || byId.has('top-gusset-side-1-a')) {
        const [back, shortSide, front, last] = [byId.get('back'), byId.get('side-1'), byId.get('front'), byId.get('side-2')];
        if (back && shortSide && front && last) {
            // Pacdora 200030 positions the arrows 27 mm into the front and 17 mm above centre
            // on the 434 × 214 × 282 mm carton. Scale those offsets with the wall on resize.
            const label = fullOverlap ? { fontSizeMm: Math.min(front.height * 0.085, shortSide.width * 0.12, back.width * 0.12) } : {};
            const across = (wall: PanelBox): DimensionSpec => {
                const y = wall.minY + wall.height / 2 - (fullOverlap ? front.height * 17 / 282 : 0);
                return { ...label, x1: wall.minX, y1: y, x2: wall.maxX, y2: y, valueMm: wall.width, orientation: 'horizontal', color: BASIC_DIM_COLOR, placement: 'inside' };
            };
            const inset = fullOverlap ? front.width * 27 / 434 : front.width / 2;
            const x = macaron ? last.minX + last.width / 2 : side === 'inside' ? front.maxX - inset : front.minX + inset;
            return [
                across(back),
                fullOverlap ? { ...across(shortSide), labelBelowLine: true } : across(shortSide),
                { ...label, x1: x, y1: front.minY, x2: x, y2: front.maxY, valueMm: front.height, orientation: 'vertical', color: BASIC_DIM_COLOR, placement: 'inside' },
            ];
        }
    }
    // Carry handle tray: the length and width on the base, the height on the side wall.
    const carryBase = byId.get('base');
    const carryLeft = byId.get(side === 'inside' ? 'right' : 'left');
    if (carryBase && carryLeft && byId.has('handle-back') && byId.has('left-flap')) {
        const color = '#008cff';
        const fontSizeMm = carryBase.width * 0.075;
        const lengthY = carryBase.minY + carryBase.height * 0.75;
        const widthX = carryBase.minX + carryBase.width * 0.76;
        const depthY = carryLeft.minY + carryLeft.height * 0.25;
        return [
            { x1: carryBase.minX, y1: lengthY, x2: carryBase.maxX, y2: lengthY,
                valueMm: carryBase.width, orientation: 'horizontal', color, placement: 'inside', fontSizeMm, crossingX: widthX },
            { x1: widthX, y1: carryBase.minY, x2: widthX, y2: carryBase.maxY,
                valueMm: carryBase.height, orientation: 'vertical', color, placement: 'inside', fontSizeMm },
            { x1: carryLeft.minX, y1: depthY, x2: carryLeft.maxX, y2: depthY,
                valueMm: carryLeft.width, orientation: 'horizontal', color, placement: 'inside', fontSizeMm, labelBelow: true },
        ];
    }

    // Display tray: show Width (horizontal on base), Length (vertical on base), and Height (vertical on back).
    const [dispBase, dispBack] = betweenCreases(result.panels, byId.get('base'), byId.get('back'));
    if (dispBase && dispBack && byId.has('inner-back') && byId.has('corner-front-left')) {
        return [
            {
                x1: dispBase.minX,
                y1: dispBase.minY + dispBase.height * 0.28,
                x2: dispBase.maxX,
                y2: dispBase.minY + dispBase.height * 0.28,
                valueMm: dispBase.width,
                orientation: 'horizontal',
                color: BASIC_DIM_COLOR,
                placement: 'inside',
            },
            {
                x1: dispBase.minX + dispBase.width * 0.72,
                y1: dispBase.minY,
                x2: dispBase.minX + dispBase.width * 0.72,
                y2: dispBase.maxY,
                valueMm: dispBase.height,
                orientation: 'vertical',
                color: BASIC_DIM_COLOR,
                placement: 'inside',
            },
            {
                x1: dispBack.minX + dispBack.width * 0.5,
                y1: dispBack.minY,
                x2: dispBack.minX + dispBack.width * 0.5,
                y2: dispBack.maxY,
                valueMm: dispBack.height,
                orientation: 'vertical',
                color: BASIC_DIM_COLOR,
                placement: 'inside',
            },
        ];
    }

    // Burger box: the length and width on the lid, as Pacdora does, and the height over both halves
    // of the back. Its sloping walls run past the creases, so none of them reads as the size asked for.
    const burgerLid = byId.get('lid');
    const burgerBack = byId.get('back');
    const burgerUpper = byId.get('back-upper');
    if (burgerLid && burgerBack && burgerUpper && byId.has('lid-left')) {
        const down = (x: number, y1: number, y2: number): DimensionSpec => ({
            x1: x,
            y1,
            x2: x,
            y2,
            valueMm: y2 - y1,
            orientation: 'vertical',
            color: BASIC_DIM_COLOR,
            placement: 'inside',
        });
        return [
            {
                x1: burgerLid.minX,
                y1: burgerLid.minY + burgerLid.height * 0.88,
                x2: burgerLid.maxX,
                y2: burgerLid.minY + burgerLid.height * 0.88,
                valueMm: burgerLid.width,
                orientation: 'horizontal',
                color: BASIC_DIM_COLOR,
                placement: 'inside',
            },
            down(burgerLid.minX + burgerLid.width * 0.8, burgerLid.minY, burgerLid.maxY),
            down(burgerLid.minX + burgerLid.width * 0.72, burgerUpper.minY, burgerBack.maxY),
        ];
    }

    // Pizza box: the sizes run from crease to crease, which its panels' own outlines do not (its base
    // reaches a little past the side creases, its lid is shorter than the base).
    const crease = (id: string) => result.panels.find((p) => p.id === id)?.hinge?.a;
    const [pizzaFront, pizzaRim, pizzaBack, pizzaLeft, pizzaRight] = ['lid-band', 'lid-rim', 'back', 'lid-left', 'lid-right'].map(crease);
    if (pizzaFront && pizzaRim && pizzaBack && pizzaLeft && pizzaRight) {
        const width = pizzaRight.x - pizzaLeft.x;
        const down = (x: number, y1: number, y2: number): DimensionSpec => ({
            x1: x,
            y1,
            x2: x,
            y2,
            valueMm: y2 - y1,
            orientation: 'vertical',
            color: BASIC_DIM_COLOR,
            placement: 'inside',
        });
        const y = pizzaFront.y + (pizzaBack.y - pizzaFront.y) * 0.85;
        return [
            { x1: pizzaLeft.x, y1: y, x2: pizzaRight.x, y2: y, valueMm: width, orientation: 'horizontal', color: BASIC_DIM_COLOR, placement: 'inside' },
            down(pizzaLeft.x + width * 0.8, pizzaFront.y, pizzaBack.y),
            down(pizzaLeft.x + width * 0.2, pizzaRim.y, pizzaFront.y),
        ];
    }

    // Bakery box (hinged lid tray): show Length (horizontal on base), Width (vertical on right wall, left-aligned), and Height (vertical on back wall, right-aligned).
    const bakeryBase = byId.get('base');
    const bakeryRight = byId.get('right');
    const bakeryBack = byId.get('back');
    const bakeryWallFits = bakeryBase && bakeryRight && Math.abs(bakeryRight.height - bakeryBase.height) < 0.1;
    if (bakeryWallFits && bakeryBack && byId.has('front') && byId.has('lid')) {
        return [
            {
                x1: bakeryBase.minX,
                y1: bakeryBase.minY + bakeryBase.height * 0.90,
                x2: bakeryBase.maxX,
                y2: bakeryBase.minY + bakeryBase.height * 0.90,
                valueMm: bakeryBase.width,
                orientation: 'horizontal',
                color: BASIC_DIM_COLOR,
                placement: 'inside',
            },
            {
                x1: bakeryRight.minX + bakeryRight.width * 0.1,
                y1: bakeryRight.minY,
                x2: bakeryRight.minX + bakeryRight.width * 0.1,
                y2: bakeryRight.maxY,
                valueMm: bakeryRight.height,
                orientation: 'vertical',
                color: BASIC_DIM_COLOR,
                placement: 'inside',
            },
            {
                x1: bakeryBack.minX + bakeryBack.width * 0.9,
                y1: bakeryBack.minY,
                x2: bakeryBack.minX + bakeryBack.width * 0.9,
                y2: bakeryBack.maxY,
                valueMm: bakeryBack.height,
                orientation: 'vertical',
                color: BASIC_DIM_COLOR,
                placement: 'inside',
            },
        ];
    }

    const envelopeFace = byId.get('face');
    if (envelopeFace && byId.has('seal') && byId.has('side-left') && byId.has('side-right')) {
        return [
            {
                x1: envelopeFace.minX,
                y1: envelopeFace.minY + envelopeFace.height * 0.85,
                x2: envelopeFace.maxX,
                y2: envelopeFace.minY + envelopeFace.height * 0.85,
                valueMm: envelopeFace.width,
                orientation: 'horizontal',
                color: BASIC_DIM_COLOR,
                placement: 'inside',
            },
            {
                x1: envelopeFace.minX + envelopeFace.width * 0.75,
                y1: envelopeFace.minY,
                x2: envelopeFace.minX + envelopeFace.width * 0.75,
                y2: envelopeFace.maxY,
                valueMm: envelopeFace.height,
                orientation: 'vertical',
                color: BASIC_DIM_COLOR,
                placement: 'inside',
            },
        ];
    }

    const sleeveBottom = byId.get('bottom');
    const sleeveSideRight = byId.get('side-right');
    const sleeveTop = byId.get('top');
    if (sleeveBottom && sleeveSideRight && sleeveTop && (byId.has('side-left') || byId.has('glue'))) {
        return [
            {
                x1: sleeveBottom.minX,
                y1: sleeveBottom.minY + sleeveBottom.height * 0.5,
                x2: sleeveBottom.maxX,
                y2: sleeveBottom.minY + sleeveBottom.height * 0.5,
                valueMm: sleeveBottom.width,
                orientation: 'horizontal',
                color: BASIC_DIM_COLOR,
                placement: 'inside',
            },
            {
                x1: sleeveSideRight.minX,
                y1: sleeveSideRight.minY + sleeveSideRight.height * 0.5,
                x2: sleeveSideRight.maxX,
                y2: sleeveSideRight.minY + sleeveSideRight.height * 0.5,
                valueMm: sleeveSideRight.width,
                orientation: 'horizontal',
                color: BASIC_DIM_COLOR,
                placement: 'inside',
            },
            {
                x1: sleeveTop.minX + sleeveTop.width * 0.5,
                y1: sleeveTop.minY,
                x2: sleeveTop.minX + sleeveTop.width * 0.5,
                y2: sleeveTop.maxY,
                valueMm: sleeveTop.height,
                orientation: 'vertical',
                color: BASIC_DIM_COLOR,
                placement: 'inside',
            },
        ];
    }

    // Hexagon / octagon box (lib/dieline/styles/polygon.ts): sized by its side and height alone, so
    // show the side across the back wall and the height down a side wall. The lids are the largest
    // panels; the generic pick below would label their across-the-flats size twice.
    const polyBack = byId.get('wall-0');
    const polySide = byId.get('wall-2');
    if (polyBack && polySide && byId.has('top-lid') && byId.has('top-tuck')) {
        return [
            {
                x1: polyBack.minX,
                y1: polyBack.minY + polyBack.height * 0.5,
                x2: polyBack.maxX,
                y2: polyBack.minY + polyBack.height * 0.5,
                valueMm: polyBack.width,
                orientation: 'horizontal',
                color: BASIC_DIM_COLOR,
                placement: 'inside',
            },
            {
                // The back wall is the one of full height (the others stop 0.5 mm short at each end).
                x1: polySide.minX + polySide.width * 0.5,
                y1: polyBack.minY,
                x2: polySide.minX + polySide.width * 0.5,
                y2: polyBack.maxY,
                valueMm: polyBack.height,
                orientation: 'vertical',
                color: BASIC_DIM_COLOR,
                placement: 'inside',
            },
        ];
    }

    // Hexagon box with lid (lib/dieline/styles/hex-lid-base.ts): the side and the height on the base, as Pacdora marks them.
    const [hexBase, hexWall] = [byId.get('base'), byId.get('wall-0')];
    if (params?.style === 'hex-lid-base' && hexBase && hexWall) {
        const font = { fontSizeMm: Math.min(hexBase.width, hexBase.height) * 0.1 };
        const common = { color: BASIC_DIM_COLOR, placement: 'inside' as const, ...font };
        const y = hexWall.maxY + hexBase.height * 0.3;
        const x = hexWall.minX + hexWall.width * 0.5;
        return [
            { x1: hexWall.minX, y1: y, x2: hexWall.maxX, y2: y, valueMm: hexWall.width, orientation: 'horizontal', ...common },
            { x1: x, y1: hexWall.minY, x2: x, y2: hexWall.maxY, valueMm: hexWall.height, orientation: 'vertical', roomRight: hexWall.width * 0.7, ...common },
        ];
    }

    // Cake paper bag (lib/dieline/styles/cake-bag.ts): its floor, and the height across the left side.
    const [cakeFloor, cakeSide] = [byId.get('base'), byId.get('side-left')];
    if (params?.style === 'cake-bag' && cakeFloor && cakeSide) {
        const common = { color: BASIC_DIM_COLOR, placement: 'inside' as const, fontSizeMm: Math.min(cakeFloor.width, cakeFloor.height) * 0.09 };
        const [y, x, low] = [cakeFloor.minY + cakeFloor.height * 0.75, cakeFloor.minX + cakeFloor.width * 0.75, cakeFloor.minY + cakeFloor.height * 0.36];
        return [
            { x1: cakeFloor.minX, y1: y, x2: cakeFloor.maxX, y2: y, valueMm: cakeFloor.width, orientation: 'horizontal', ...common },
            { x1: x, y1: cakeFloor.minY, x2: x, y2: cakeFloor.maxY, valueMm: cakeFloor.height, orientation: 'vertical', ...common },
            { x1: cakeSide.minX, y1: low, x2: cakeSide.maxX, y2: low, valueMm: cakeSide.width, orientation: 'horizontal', ...common },
        ];
    }

    // Tuck top display box (lib/dieline/styles/tuck-top-display.ts): its base, and the height across the left side.
    const [ttdBase, ttdSide] = [byId.get('base'), byId.get('side-left')];
    if (params?.style === 'tuck-top-display' && ttdBase && ttdSide) {
        const common = { color: BASIC_DIM_COLOR, placement: 'inside' as const, fontSizeMm: Math.min(ttdBase.width, ttdBase.height) * 0.09 };
        const [length, width, depth] = [params.length, params.width, params.depth].map((v) => toMm(v, params.unit));
        const [left, middle, height] = [ttdBase.minX, (ttdBase.minY + ttdBase.maxY) / 2, ttdBase.height * 0.3];
        const x = left + length * 0.72;
        return [
            { x1: left, y1: middle + height, x2: left + length, y2: middle + height, valueMm: length, orientation: 'horizontal', ...common },
            { x1: x, y1: middle - width / 2, x2: x, y2: middle + width / 2, valueMm: width, orientation: 'vertical', ...common },
            { x1: left - depth, y1: middle - height, x2: left, y2: middle - height, valueMm: depth, orientation: 'horizontal', ...common },
        ];
    }

    // Cube folding box (lib/dieline/styles/cube.ts): width and length across the left side and the back, height down the front, as on Pacdora.
    const [cubeSide, cubeBack, cubeFront] = [byId.get('side-left'), byId.get('back'), byId.get('front')];
    if (params?.style === 'cube' && cubeSide && cubeBack && cubeFront) {
        const common = { color: BASIC_DIM_COLOR, placement: 'inside' as const, fontSizeMm: Math.min(cubeSide.width, cubeBack.width, cubeBack.height) * 0.09 };
        const height = toMm(params.depth, params.unit);
        const y = cubeSide.minY + cubeSide.height * 0.72;
        const x = cubeFront.minX + cubeFront.width * 0.72;
        // The front's foot is at the height's end; a little of its top is the strip under the slot.
        return [
            { x1: cubeSide.minX, y1: y, x2: cubeSide.maxX, y2: y, valueMm: cubeSide.width, orientation: 'horizontal', ...common },
            { x1: cubeBack.minX, y1: y, x2: cubeBack.maxX, y2: y, valueMm: cubeBack.width, orientation: 'horizontal', ...common },
            { x1: x, y1: cubeFront.maxY - height, x2: x, y2: cubeFront.maxY, valueMm: height, orientation: 'vertical', ...common },
        ];
    }

    // Hanging display box (lib/dieline/styles/hanging-display.ts), as on Pacdora: its length down the front a quarter
    // in, its height across the front low down, and its width down the bottom wall three quarters in.
    const [hdFront, hdBottom] = [byId.get('front'), byId.get('bottom')];
    if (params?.style === 'hanging-display' && hdFront && hdBottom) {
        const common = { color: BASIC_DIM_COLOR, placement: 'inside' as const, fontSizeMm: Math.min(hdFront.width, hdFront.height) * 0.09 };
        const [length, width, depth] = [params.length, params.width, params.depth].map((v) => toMm(v, params.unit));
        const at = (r: number) => hdFront.minX + hdFront.width * (side === 'inside' ? 1 - r : r);
        const [top, y] = [hdFront.minY, hdFront.minY + hdFront.height * 0.74];
        return [
            { x1: at(0.25), y1: top, x2: at(0.25), y2: top + length, valueMm: length, orientation: 'vertical', ...common },
            { x1: hdFront.minX, y1: y, x2: hdFront.minX + depth, y2: y, valueMm: depth, orientation: 'horizontal', ...common },
            { x1: at(0.75), y1: top + length, x2: at(0.75), y2: top + length + width, valueMm: width, orientation: 'vertical', ...common },
        ];
    }

    // Square hanging toy box with window (lib/dieline/styles/hook-window.ts), as on Pacdora: its length across the back
    // low down, its width across the left side high up, and its height down the front by its left edge.
    const [hwBack, hwSide, hwFront] = [byId.get('back'), byId.get('side-left'), byId.get('front')];
    if (params?.style === 'hook-window' && hwBack && hwSide && hwFront) {
        const common = { color: BASIC_DIM_COLOR, placement: 'inside' as const, fontSizeMm: Math.min(hwSide.width, hwSide.height) * 0.09 };
        const [length, width, depth] = [params.length, params.width, params.depth].map((v) => toMm(v, params.unit));
        const wall = hwSide.height;
        const x = hwFront.minX + hwFront.width * (side === 'inside' ? 0.9 : 0.1);
        return [
            { x1: hwBack.minX, y1: hwBack.maxY - wall * 0.4, x2: hwBack.minX + length, y2: hwBack.maxY - wall * 0.4, valueMm: length, orientation: 'horizontal', ...common },
            { x1: hwSide.minX, y1: hwSide.maxY - wall * 0.65, x2: hwSide.minX + width, y2: hwSide.maxY - wall * 0.65, valueMm: width, orientation: 'horizontal', ...common },
            { x1: x, y1: hwFront.minY, x2: x, y2: hwFront.minY + depth, valueMm: depth, orientation: 'vertical', ...common },
        ];
    }

    // Hanging fish-shaped box (lib/dieline/styles/fish-hang.ts), as on Pacdora: its width down the fish face's top flap,
    // its length across the plain face and its height down it, both a little left of the middle.
    const [fhBack, fhFlap] = [byId.get('back'), byId.get('top-flap')];
    if (params?.style === 'fish-hang' && fhBack && fhFlap) {
        const common = { color: BASIC_DIM_COLOR, placement: 'inside' as const, fontSizeMm: fhBack.width * 0.07 };
        const [length, width, depth] = [params.length, params.width, params.depth].map((v) => toMm(v, params.unit));
        const at = (box: { minX: number; width: number }, r: number) => box.minX + box.width * (side === 'inside' ? 1 - r : r);
        const [flapX, backX, y] = [at(fhFlap, 0.75), at(fhBack, 0.4), fhBack.minY + fhBack.height * 0.4];
        return [
            { x1: flapX, y1: fhFlap.minY, x2: flapX, y2: fhFlap.minY + width, valueMm: width, orientation: 'vertical', ...common },
            { x1: fhBack.minX, y1: y, x2: fhBack.minX + length, y2: y, valueMm: length, orientation: 'horizontal', ...common },
            { x1: backX, y1: fhBack.minY, x2: backX, y2: fhBack.minY + depth, valueMm: depth, orientation: 'vertical', ...common },
        ];
    }

    // One-piece insert / divider (lib/dieline/styles/insert-divider.ts), as on Pacdora: its height down the top
    // left wall, its length across the floor under it and its width across the bottom end, below the hole.
    const [idWall, idFloor, idEnd] = [byId.get('upper-wall'), byId.get('floor'), byId.get('lower-end')];
    if (params?.style === 'insert-divider' && idWall && idFloor && idEnd) {
        const common = { color: BASIC_DIM_COLOR, placement: 'inside' as const, fontSizeMm: idFloor.width * 0.09 };
        const [length, width, depth] = [params.length, params.width, params.depth].map((v) => toMm(v, params.unit));
        const x = idWall.minX + idWall.width * (side === 'inside' ? 0.65 : 0.35);
        const [floorY, endY] = [idFloor.minY + idFloor.height * 0.35, idEnd.minY + idEnd.height * 0.3];
        return [
            { x1: x, y1: idWall.minY, x2: x, y2: idWall.minY + depth, valueMm: depth, orientation: 'vertical', ...common },
            { x1: idFloor.minX, y1: floorY, x2: idFloor.minX + length, y2: floorY, valueMm: length, orientation: 'horizontal', ...common },
            { x1: idEnd.minX, y1: endY, x2: idEnd.minX + width, y2: endY, valueMm: width, orientation: 'horizontal', ...common },
        ];
    }

    // Inserts/Dividers Folds (lib/dieline/styles/divider-folds.ts): length across the left
    // base, width down it, and depth across the central divider wall.
    const [dfBase, dfWall] = [byId.get('base-left'), byId.get('wall-left')];
    if (params?.style === 'divider-folds' && dfBase && dfWall) {
        const common = { color: BASIC_DIM_COLOR, placement: 'inside' as const, fontSizeMm: dfBase.width * 0.07 };
        const [length, width, depth] = [params.length, params.width, params.depth].map((v) => toMm(v, params.unit));
        const x = dfBase.minX + dfBase.width * (side === 'inside' ? 0.72 : 0.28);
        return [
            { x1: dfBase.minX, y1: dfBase.minY + dfBase.height * 0.35, x2: dfBase.minX + length, y2: dfBase.minY + dfBase.height * 0.35, valueMm: length, orientation: 'horizontal', ...common },
            { x1: x, y1: dfBase.minY, x2: x, y2: dfBase.minY + width, valueMm: width, orientation: 'vertical', ...common },
            { x1: dfWall.minX, y1: dfWall.minY + dfWall.height * 0.65, x2: dfWall.minX + depth, y2: dfWall.minY + dfWall.height * 0.65, valueMm: depth, orientation: 'horizontal', ...common },
        ];
    }

    // Full-covered insert / divider (lib/dieline/styles/insert-covered.ts), as on Pacdora: its width down the base a
    // third of the way along, its length across the base below the middle and its height down the lower wall.
    const [icBase, icWall] = [byId.get('base'), byId.get('wall-2')];
    if (params?.style === 'insert-covered' && icBase && icWall) {
        const common = { color: BASIC_DIM_COLOR, placement: 'inside' as const, fontSizeMm: icBase.width * 0.05 };
        const [length, width, depth] = [params.length, params.width, params.depth].map((v) => toMm(v, params.unit));
        const at = (box: { minX: number; width: number }, r: number) => box.minX + box.width * (side === 'inside' ? 1 - r : r);
        const [widthX, heightX, lengthY] = [at(icBase, 0.32), at(icWall, 0.66), icBase.minY + icBase.height * 0.65];
        return [
            { x1: widthX, y1: icBase.minY, x2: widthX, y2: icBase.minY + width, valueMm: width, orientation: 'vertical', ...common },
            { x1: icBase.minX, y1: lengthY, x2: icBase.minX + length, y2: lengthY, valueMm: length, orientation: 'horizontal', ...common },
            { x1: heightX, y1: icWall.minY, x2: heightX, y2: icWall.minY + depth, valueMm: depth, orientation: 'vertical', ...common, roomRight: icWall.maxX - heightX },
        ];
    }

    // Tuck end folding insert (lib/dieline/styles/insert-tuck.ts), as on Pacdora: its length across the lid near its
    // top, its width down the lid on the right and its height down the back wall on the left.
    const [itLid, itBack] = [byId.get('lid'), byId.get('back')];
    if (params?.style === 'insert-tuck' && itLid && itBack) {
        const common = { color: BASIC_DIM_COLOR, placement: 'inside' as const, fontSizeMm: itLid.width * 0.05 };
        const [length, width, depth] = [params.length, params.width, params.depth].map((v) => toMm(v, params.unit));
        const at = (box: { minX: number; width: number }, r: number) => box.minX + box.width * (side === 'inside' ? 1 - r : r);
        const [widthX, heightX, lengthY] = [at(itLid, 0.73), at(itBack, 0.25), itLid.minY + itLid.height * 0.2];
        return [
            { x1: itLid.minX, y1: lengthY, x2: itLid.minX + length, y2: lengthY, valueMm: length, orientation: 'horizontal', ...common },
            { x1: widthX, y1: itLid.minY, x2: widthX, y2: itLid.minY + width, valueMm: width, orientation: 'vertical', ...common },
            { x1: heightX, y1: itBack.minY, x2: heightX, y2: itBack.minY + depth, valueMm: depth, orientation: 'vertical', ...common, roomRight: itBack.maxX - heightX },
        ];
    }

    // Inserts / dividers supports (lib/dieline/styles/insert-support.ts), as on Pacdora: its length across the top
    // a third of the way down, its width down the top on the right and its height down the back wall on the left.
    const [isTop, isBack] = [byId.get('top'), byId.get('back')];
    if (params?.style === 'insert-support' && isTop && isBack) {
        const common = { color: BASIC_DIM_COLOR, placement: 'inside' as const, fontSizeMm: isTop.width * 0.05 };
        const [length, width, depth] = [params.length, params.width, params.depth].map((v) => toMm(v, params.unit));
        const at = (r: number) => isTop.minX + isTop.width * (side === 'inside' ? 1 - r : r);
        const [widthX, heightX, lengthY] = [at(0.77), at(0.25), isTop.minY + isTop.height * 0.34];
        return [
            { x1: isTop.minX, y1: lengthY, x2: isTop.minX + length, y2: lengthY, valueMm: length, orientation: 'horizontal', ...common },
            { x1: widthX, y1: isTop.minY, x2: widthX, y2: isTop.minY + width, valueMm: width, orientation: 'vertical', ...common },
            { x1: heightX, y1: isBack.maxY - depth, x2: heightX, y2: isBack.maxY, valueMm: depth, orientation: 'vertical', ...common },
        ];
    }

    // Popcorn box (lib/dieline/styles/popcorn.ts): sized by its foot, and the walls widen to the top,
    // so show the foot's length and width along the bottom creases and the height down the front.
    const popFront = byId.get('front');
    const popSide = byId.get('side-right');
    if (popFront && popSide?.panel.parentId === 'front' && byId.has('bottom-back') && result.panels.some((p) => p.id === 'bottom-back-tab')) {
        const { a, b } = result.panels.find((p) => p.id === 'bottom-front')!.hinge!;
        const right = result.panels.find((p) => p.id === 'bottom-right')!.hinge!;
        const mirrored = (x: number) => (side === 'inside' ? result.overallSize.width - x : x);
        const above = Math.max(popFront.height * 0.08, result.overallSize.width * 0.022);
        const across = (h: { a: Pt; b: Pt }, value: number): DimensionSpec => {
            const y = Math.min(h.a.y, h.b.y) - above;
            return {
                x1: Math.min(mirrored(h.a.x), mirrored(h.b.x)),
                y1: y,
                x2: Math.max(mirrored(h.a.x), mirrored(h.b.x)),
                y2: y,
                valueMm: value,
                orientation: 'horizontal',
                color: BASIC_DIM_COLOR,
                placement: 'inside',
            };
        };
        const length = (h: { a: Pt; b: Pt }) => Math.hypot(h.b.x - h.a.x, h.b.y - h.a.y);
        const x = popFront.minX + popFront.width * 0.5;
        return [
            across({ a, b }, length({ a, b })),
            across(right, length(right)),
            {
                x1: x,
                y1: popFront.minY,
                x2: x,
                y2: popFront.maxY - 2.2 * above,
                valueMm: popFront.height,
                orientation: 'vertical',
                color: BASIC_DIM_COLOR,
                placement: 'inside',
            },
        ];
    }

    // Paper tube (lib/dieline/styles/tube.ts): the wrap around the tube, the two heights it is cut
    // into, and the caps' diameter.
    const tubeLid = byId.get('tube-lid');
    const tubeBody = byId.get('tube-base');
    const tubeCap = byId.get('lid-cap');
    if (tubeLid && tubeBody && tubeCap) {
        const across = (box: PanelBox, at: number): DimensionSpec => ({
            x1: box.minX,
            y1: box.minY + box.height * at,
            x2: box.maxX,
            y2: box.minY + box.height * at,
            valueMm: box.width,
            orientation: 'horizontal',
            color: BASIC_DIM_COLOR,
            placement: 'inside',
        });
        const down = (box: PanelBox, at: number): DimensionSpec => ({
            x1: box.minX + box.width * at,
            y1: box.minY,
            x2: box.minX + box.width * at,
            y2: box.maxY,
            valueMm: box.height,
            orientation: 'vertical',
            color: BASIC_DIM_COLOR,
            placement: 'inside',
        });
        return [across(tubeBody, 0.72), down(tubeLid, 0.82), down(tubeBody, 0.82), across(tubeCap, 0.5)];
    }

    const asked = askedSize(params);
    const tray = asked && traySizes(measured, asked, params?.style === 'gift-sleeve' || params?.style === 'flip-top-easy');
    if (tray && params && measuredFlipGiftStock(params)) {
        // 15001103 measures the depth across the spine between the base and lid.
        const base = byId.get('base');
        const spine = byId.get('back');
        if (base && spine && Math.abs(spine.width - asked.D) < 0.01) {
            const y = base.minY + base.height * 0.25;
            tray[2] = {
                x1: spine.minX, x2: spine.maxX, y1: y, y2: y, valueMm: asked.D,
                orientation: 'horizontal', color: BASIC_DIM_COLOR, placement: 'inside',
                labelBelowLine: true, fontSizeMm: base.height * 0.09,
            };
        }
    }
    if (tray) return tray;

    const specs: DimensionSpec[] = [];
    const seenHorizontal = new Set<number>();

    const first = (asked && nearest(pool, 'width', asked.L, asked.slack)) ?? pool[0];
    const hasVerticalOnSame = pool.length === 1;
    specs.push({
        x1: first.minX,
        y1: first.minY + first.height * (hasVerticalOnSame ? 0.72 : 0.5),
        x2: first.maxX,
        y2: first.minY + first.height * (hasVerticalOnSame ? 0.72 : 0.5),
        valueMm: first.width,
        orientation: 'horizontal',
        color: BASIC_DIM_COLOR,
        placement: 'inside',
    });
    seenHorizontal.add(Math.round(first.width * 10));

    const others = pool.filter((p) => p.panel.id !== first.panel.id);
    const secondHoriz =
        (asked && nearest(others, 'width', asked.W, asked.slack)) ??
        pool.find((p) => p.panel.id !== first.panel.id && !seenHorizontal.has(Math.round(p.width * 10)));
    if (secondHoriz) {
        specs.push({
            x1: secondHoriz.minX,
            y1: secondHoriz.minY + secondHoriz.height * 0.5,
            x2: secondHoriz.maxX,
            y2: secondHoriz.minY + secondHoriz.height * 0.5,
            valueMm: secondHoriz.width,
            orientation: 'horizontal',
            color: BASIC_DIM_COLOR,
            placement: 'inside',
        });
        seenHorizontal.add(Math.round(secondHoriz.width * 10));
    }

    const usedHIds = new Set([first.panel.id, ...(secondHoriz ? [secondHoriz.panel.id] : [])]);
    const free = pool.filter((p) => !usedHIds.has(p.panel.id));
    const vertPanel =
        (asked && (nearest(free, 'height', asked.D, asked.slack) ?? nearest(pool, 'height', asked.D, asked.slack))) ?? free[0] ?? first;
    const xRatio = vertPanel.panel.id === first.panel.id ? 0.72 : 0.5;
    specs.push({
        x1: vertPanel.minX + vertPanel.width * xRatio,
        y1: vertPanel.minY,
        x2: vertPanel.minX + vertPanel.width * xRatio,
        y2: vertPanel.maxY,
        valueMm: vertPanel.height,
        orientation: 'vertical',
        color: BASIC_DIM_COLOR,
        placement: 'inside',
    });

    return specs;
}

/** Whether the first of two parts has its height on the left of the sheet, which then needs room there too. */
export const hasLeftOverallDimension = (result: DielineResult): boolean => result.editorHeight?.anchor === 'top-left' || sheetBoxes(result).length > 1;

/**
 * The overall size arrows: under and beside the sheet, or of each part when it shows two side by
 * side (sheetBoxes). Of those the left one's height is on its left, as there is no room in between.
 */
export function buildOverallDimensionSpecs(result: DielineResult, side: 'outside' | 'inside' = 'outside'): DimensionSpec[] {
    const { width: W, height: H } = result.overallSize;
    if (W <= 0 || H <= 0) return [];
    const offset = Math.max(12, Math.max(W, H) * 0.032);
    const boxes = result.editorStack ?? sheetBoxes(result);
    return boxes.flatMap((box, index): DimensionSpec[] => {
        // The inside is drawn as a mirror image.
        const width = boxes.length === 1 ? result.editorWidth ?? box.width : box.width;
        const left = side === 'inside' ? W - box.x - width : box.x;
        const right = left + width;
        const bottom = box.y + box.height;
        const nominal = boxes.length === 1 ? result.editorHeight : undefined;
        const fromTop = nominal?.anchor === 'top-left';
        const top = nominal && !fromTop ? bottom - nominal.mm : box.y;
        const heightEnd = fromTop ? top + nominal.mm : bottom;
        const above = !!result.editorStack && index === 0;
        const widthEdge = above ? top : bottom;
        const direction = above ? -1 : 1;
        const widthY = widthEdge + direction * offset;
        const onLeft = fromTop ? side === 'outside' : !result.editorStack && boxes.length > 1 && left < W - right;
        const edge = result.editorStack ? W : onLeft ? left : right;
        const out = onLeft ? -1 : 1;
        const common = { color: OVERALL_LINE_COLOR, labelColor: OVERALL_TEXT_COLOR, placement: 'outside' as const };
        return [
            {
                ...common,
                x1: left,
                y1: widthY,
                x2: right,
                y2: widthY,
                valueMm: width,
                orientation: 'horizontal',
                witness: [
                    [left, widthEdge + direction * 2, left, widthY + direction * 5],
                    [right, widthEdge + direction * 2, right, widthY + direction * 5],
                ],
            },
            {
                ...common,
                x1: edge + out * offset,
                y1: top,
                x2: edge + out * offset,
                y2: heightEnd,
                valueMm: nominal?.mm ?? box.height,
                ...(nominal ? { labelMm: nominal.labelMm } : {}),
                orientation: 'vertical',
                ...(onLeft ? { labelLeft: true } : {}),
                witness: [
                    [edge + out * 2, top, edge + out * (offset + 5), top],
                    [edge + out * 2, heightEnd, edge + out * (offset + 5), heightEnd],
                ],
            },
        ];
    });
}

const LOCKED_ANNOTATION = {
    selectable: false,
    hasControls: false,
    lockMovementX: true,
    lockMovementY: true,
    objectCaching: false,
    strokeUniform: true,
    excludeFromExport: true,
    evented: false,
} as const;

export function createDimensionFabricObjects(
    specs: DimensionSpec[],
    unit: 'mm' | 'in',
    sheetSize: { width: number; height: number },
    zoom = 1,
    normalizeStrokeToZoom = false,
): FabricObject[] {
    const out: FabricObject[] = [];
    const placedLabels: { left: number; top: number; right: number; bottom: number }[] = [];
    const zoomScale = normalizeStrokeToZoom ? Math.max(zoom, 0.01) : 1;
    const screenStrokeWidth = DIMENSION_STROKE_WIDTH / zoomScale;
    const witnessStrokeWidth = 1.1 / zoomScale;
    const baseFont = Math.max(6.5, Math.max(sheetSize.width, sheetSize.height) * 0.03);

    for (const s of specs) {
        const span = s.orientation === 'horizontal' ? Math.abs(s.x2 - s.x1) : Math.abs(s.y2 - s.y1);
        if (span < 6) continue;

        const text = formatDimension(unit === 'mm' ? s.labelMm ?? s.valueMm : s.valueMm, unit);
        const inLine = Math.max(4, Math.min(baseFont, span * 0.15));
        // About 0.6 em a character, plus the gap to the arrow.
        const besideLine = Math.min(baseFont, span * 0.4, (s.roomRight ?? 0) / (text.length * 0.6 + 0.7));
        const beside = !s.fontSizeMm && besideLine > inLine * 1.1;
        const fontSize = s.fontSizeMm ?? (beside ? besideLine : inLine);
        const isOutside = s.placement === 'outside';
        const outsideGap = fontSize * 1.15;
        const label = new FabricText(text, {
            ...LOCKED_ANNOTATION,
            fontSize,
            fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
            fontWeight: '500',
            fill: s.labelColor ?? s.color,
            // Keep a small white halo around text so the measurement line stays
            // legible when it passes behind the label, without hiding arrowheads.
            stroke: '#ffffff',
            strokeWidth: Math.max(0.8, fontSize * 0.16),
            paintFirst: 'stroke',
            strokeLineJoin: 'round',
            originX: 'center',
            originY: 'center',
            left: (s.x1 + s.x2) / 2 + (isOutside && s.orientation === 'vertical' ? (s.labelLeft ? -outsideGap : outsideGap) : 0),
            top: (s.y1 + s.y2) / 2 + (isOutside && s.orientation === 'horizontal' ? (s.y1 < 0 ? -outsideGap : outsideGap) : 0),
            angle: isOutside && s.orientation === 'vertical' ? -90 : 0,
        });

        // Nearby dimensions (common around narrow flaps and lock slots) otherwise
        // paint their labels on top of each other. Keep each label in the nearest
        // clear spot, favouring the direction perpendicular to its dimension line.
        const labelWidth = label.width || fontSize * text.length * 0.6;
        const labelHeight = label.height || fontSize;
        const halfW = (isOutside && s.orientation === 'vertical' ? labelHeight : labelWidth) / 2;
        const halfH = (isOutside && s.orientation === 'vertical' ? labelWidth : labelHeight) / 2;
        const baseLeft = Number(label.left ?? 0);
        const baseTop = Number(label.top ?? 0);
        const gap = Math.max(fontSize * 0.8, 3);
        const offsets = Array.from({ length: 5 }, (_, i) => (i + 1) * gap).flatMap((d) =>
            s.orientation === 'horizontal'
                ? [[0, -d], [0, d], [-d, 0], [d, 0]]
                : [[d, 0], [-d, 0], [0, -d], [0, d]],
        );
        const overlaps = (left: number, top: number) => placedLabels.some((r) =>
            left + halfW + 2 > r.left && left - halfW - 2 < r.right && top + halfH + 2 > r.top && top - halfH - 2 < r.bottom,
        );
        if (overlaps(baseLeft, baseTop)) {
            const spot = offsets.find(([dx, dy]) => !overlaps(baseLeft + dx, baseTop + dy));
            if (spot) label.set({ left: baseLeft + spot[0], top: baseTop + spot[1] });
        }
        const labelLeft = Number(label.left ?? baseLeft);
        const labelTop = Number(label.top ?? baseTop);
        placedLabels.push({ left: labelLeft - halfW - 2, right: labelLeft + halfW + 2, top: labelTop - halfH - 2, bottom: labelTop + halfH + 2 });

        // Arrowheads must fit within their measured span, especially on 3–5 mm tabs.
        const arrowLen = Math.min(span * 0.32, Math.max(1.5, Math.min(span * 0.14, baseFont * 0.52)));
        const arrowHalfW = arrowLen * 0.42;

        if (s.witness) {
            for (const w of s.witness) {
                out.push(new Line(w, { ...LOCKED_ANNOTATION, stroke: s.color, strokeWidth: witnessStrokeWidth }));
            }
        }

        if (s.orientation === 'horizontal') {
            const left = Math.min(s.x1, s.x2);
            const right = Math.max(s.x1, s.x2);
            const y = s.y1;
            const mid = (left + right) / 2;
            const labelExtent = Math.max(10, (label.width || fontSize * 4) + fontSize * 0.5);
            const gapHalf = labelExtent / 2;

            if (s.labelBelowLine && !isOutside) {
                out.push(new Line([left + arrowLen, y, right - arrowLen, y], { ...LOCKED_ANNOTATION, stroke: s.color, strokeWidth: screenStrokeWidth }));
                label.set({ top: y + fontSize * 1.1 + arrowHalfW });
            } else if (!isOutside && span > labelExtent + arrowLen * 2 + 2) {
                out.push(new Line([left + arrowLen, y, mid - gapHalf, y], { ...LOCKED_ANNOTATION, stroke: s.color, strokeWidth: screenStrokeWidth }));
                const start = mid + gapHalf;
                const end = right - arrowLen;
                const gap = fontSize * 0.3;
                if (s.crossingX !== undefined && s.crossingX + gap < end) {
                    out.push(new Line([Math.max(start, s.crossingX + gap), y, end, y], { ...LOCKED_ANNOTATION, stroke: s.color, strokeWidth: screenStrokeWidth }));
                } else {
                    out.push(new Line([start, y, end, y], { ...LOCKED_ANNOTATION, stroke: s.color, strokeWidth: screenStrokeWidth }));
                }
            } else {
                if (span > arrowLen * 2) {
                    out.push(new Line([left + arrowLen, y, right - arrowLen, y], { ...LOCKED_ANNOTATION, stroke: s.color, strokeWidth: screenStrokeWidth }));
                }
                // Span too small for the label to sit in a gap: lift it above the line so it isn't cut through.
                if (!isOutside) label.set({ top: y + (s.labelBelow ? 1 : -1) * (fontSize * 1.1 + arrowHalfW) });
            }

            if (s.arrowStyle === 'open') {
                out.push(new Path(`M ${left + arrowLen} ${y - arrowHalfW} L ${left} ${y} L ${left + arrowLen} ${y + arrowHalfW}`, { ...LOCKED_ANNOTATION, fill: '', stroke: s.color, strokeWidth: screenStrokeWidth }));
                out.push(new Path(`M ${right - arrowLen} ${y - arrowHalfW} L ${right} ${y} L ${right - arrowLen} ${y + arrowHalfW}`, { ...LOCKED_ANNOTATION, fill: '', stroke: s.color, strokeWidth: screenStrokeWidth }));
            } else {
                out.push(new Path(`M ${left} ${y} L ${left + arrowLen} ${y - arrowHalfW} L ${left + arrowLen} ${y + arrowHalfW} Z`, { ...LOCKED_ANNOTATION, fill: s.color }));
                out.push(new Path(`M ${right} ${y} L ${right - arrowLen} ${y - arrowHalfW} L ${right - arrowLen} ${y + arrowHalfW} Z`, { ...LOCKED_ANNOTATION, fill: s.color }));
            }
        } else {
            const top = Math.min(s.y1, s.y2);
            const bottom = Math.max(s.y1, s.y2);
            const x = s.x1;
            const mid = (top + bottom) / 2;
            const labelExtent = Math.max(8, (label.height || fontSize) + fontSize * 0.55);
            const gapHalf = labelExtent / 2;

            if (!isOutside && !beside && span > labelExtent + arrowLen * 2 + 2) {
                // Broken round every label it passes, its own (which may have been moved off the middle) and
                // those of the arrows drawn before it, as on Pacdora: a short bit of line between two labels is left out.
                const blocks = placedLabels
                    .filter((r) => x > r.left && x < r.right)
                    .map((r) => [r.top, r.bottom])
                    .concat(labelTop === mid ? [[mid - gapHalf, mid + gapHalf]] : [])
                    .sort((p, q) => p[0] - q[0])
                    .reduce<number[][]>((all, r) => {
                        const last = all[all.length - 1];
                        if (last && r[0] - last[1] < fontSize * 1.5) last[1] = Math.max(last[1], r[1]);
                        else all.push([...r]);
                        return all;
                    }, []);
                let from = top + arrowLen;
                for (const [a, b] of blocks) {
                    if (Math.min(a, bottom - arrowLen) > from) out.push(new Line([x, from, x, Math.min(a, bottom - arrowLen)], { ...LOCKED_ANNOTATION, stroke: s.color, strokeWidth: screenStrokeWidth }));
                    from = Math.max(from, b);
                }
                if (bottom - arrowLen > from) out.push(new Line([x, from, x, bottom - arrowLen], { ...LOCKED_ANNOTATION, stroke: s.color, strokeWidth: screenStrokeWidth }));
            } else {
                if (span > arrowLen * 2) {
                    out.push(new Line([x, top + arrowLen, x, bottom - arrowLen], { ...LOCKED_ANNOTATION, stroke: s.color, strokeWidth: screenStrokeWidth }));
                }
                // Span too small: move the (horizontal) label to the side so the line doesn't cut through it.
                if (!isOutside) label.set({ left: x + (beside ? 1 : -1) * ((label.width || fontSize * 4) / 2 + fontSize * 0.7) });
            }

            if (s.arrowStyle === 'open') {
                out.push(new Path(`M ${x - arrowHalfW} ${top + arrowLen} L ${x} ${top} L ${x + arrowHalfW} ${top + arrowLen}`, { ...LOCKED_ANNOTATION, fill: '', stroke: s.color, strokeWidth: screenStrokeWidth }));
                out.push(new Path(`M ${x - arrowHalfW} ${bottom - arrowLen} L ${x} ${bottom} L ${x + arrowHalfW} ${bottom - arrowLen}`, { ...LOCKED_ANNOTATION, fill: '', stroke: s.color, strokeWidth: screenStrokeWidth }));
            } else {
                out.push(new Path(`M ${x} ${top} L ${x - arrowHalfW} ${top + arrowLen} L ${x + arrowHalfW} ${top + arrowLen} Z`, { ...LOCKED_ANNOTATION, fill: s.color }));
                out.push(new Path(`M ${x} ${bottom} L ${x - arrowHalfW} ${bottom - arrowLen} L ${x + arrowHalfW} ${bottom - arrowLen} Z`, { ...LOCKED_ANNOTATION, fill: s.color }));
            }
        }

        out.push(label);
    }

    return out;
}
