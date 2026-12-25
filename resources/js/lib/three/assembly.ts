import { Box3, Matrix4, Quaternion, Vector3 } from 'three';
import type { BoxStyle, DielineResult, Panel, Pt } from '../../types/design';
import { extractPart } from '../dieline';
import { bounds, centroid, rect } from '../dieline/geometry';
import { FISH_HANG_STEPS } from '../dieline/styles/fish-hang';
import { SHOULDER_WRAP_WALL } from '../dieline/styles/rigid-shoulder';
import { TUBE_CURL, TUBE_ROLL } from '../dieline/styles/tube';
import { foldShape, foldedBounds, restingTurn } from './foldShape';
import { styleOrientation, toWorld } from './foldTree';
import { PAPER_MM, type RigidSkin } from './rigidSkin';

/**
 * How the 3D view puts a box together (Dev 3). Each piece is one dieline (a whole folding
 * box, or one part of a rigid box), folded by `fold` (0 = flat, 1 = folded), turned by
 * `orientation` and moved to `position` (world mm, Y up, box centred on the origin, on the
 * ground at y = 0). `key` matches the editor's texture surfaces.
 */
export type AssemblyPiece = {
    key: string;
    result: DielineResult;
    fold: number;
    orientation: Quaternion;
    position: [number, number, number];
    /** Optional material thickness in millimetres for assemblies with layered materials. */
    thickness?: number;
    /** Texture surface to paint it with, when that is not its own `key` (a part of a combined sheet: 'main'). */
    surface?: string;
    /** Sample wrapping artwork on the exposed edge of the magnetic cover. */
    wrapCoverEdge?: boolean;
    /** Rigid boxes: which side of the sheet the greyboard is on. Missing: every panel is board, outside the fold lines. */
    skin?: RigidSkin;
    /** Stretched along x, y, z before it is turned and placed: a base that fills its lid when the box is closed. */
    scale?: [number, number, number];
    /** The cut edges in the colour of the outside, so that no light line shows where two pieces meet. */
    plainEdges?: boolean;
    /** Where two parts of a closed box meet flush: drawn as a thin line through these points (world mm), or the box looks like one block. */
    seam?: [number, number, number][];
    /** Optional hinge rotation applied around a world pivot (e.g. rigid book cover or magnetic lid). */
    hingeRotation?: {
        pivot: [number, number, number];
        axis: [number, number, number];
        angle: number;
    };
};

/** Extra height the lid rises when the box is fully open, on top of its own depth (mm). */
export const LID_LIFT_EXTRA = 40;

/** Maximum opening angle (degrees) for hinged rigid lids (book & magnetic styles). */
export const BOOK_OPEN_DEG = 115;
export const MAGNETIC_OPEN_DEG = 105;

const partCache = new WeakMap<DielineResult, Map<string, DielineResult>>();

/** Caches part extraction per DielineResult so 60fps open/close animation never re-runs Clipper. */
function cachedPart(result: DielineResult, part: string): DielineResult {
    let byPart = partCache.get(result);
    if (!byPart) {
        byPart = new Map();
        partCache.set(result, byPart);
    }
    let extracted = byPart.get(part);
    if (!extracted) {
        extracted = extractPart(result, part);
        byPart.set(part, extracted);
    }
    return extracted;
}

function centred(result: DielineResult, orientation: Quaternion, floor: number): [number, number, number] {
    const box = foldedBounds(result.panels, 1, orientation);
    const c = box.getCenter(new Vector3());
    return [-c.x, floor - box.min.y, -c.z];
}

/**
 * @param progress the Open / Close slider: folding boxes fold with it; rigid boxes are always
 *                 assembled and the slider animates the lid/drawer (1 = closed, 0 = open).
 * @param board    board thickness in mm (panels are extruded outwards by it, or as their `skin` says).
 */
export function buildAssembly(style: BoxStyle | undefined, result: DielineResult, progress: number, board: number): AssemblyPiece[] {
    const p = Math.max(0, Math.min(1, progress));

    if (style === 'fish-hang') return fishHangAssembly(result, p, board);

    if (!result.parts?.length) {
        // Party Favor's intermediate diamond faces are a 2D sheet preview only.
        const model = result.panels.some((panel) => panel.id.startsWith('party-between-'))
            ? { ...result, panels: result.panels.filter((panel) => !panel.id.startsWith('party-between-')) }
            : style === 'flip-top-rectangle-150083'
              ? { ...result, panels: flipTopRectanglePanels(result.panels) }
              : style === 'fefco-0421'
                ? { ...result, panels: fefco0421Panels(result.panels) }
                : result;
        // A box that bends (a pillow box) rests on the middle of its bowed face, whatever its bulge.
        // The 240012 sheet opens to the left of its front. Its long axis is
        // vertical and both thumb reliefs face up throughout the wrap.
        const orientation = model.previewTemplate === 240012
            ? new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2)
                .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI))
            : styleOrientation(style, model.panels.find((q) => !q.parentId)?.lean).multiply(restingTurn(model.panels, p));
        const floor = model.foldPlane === 'center' ? board / 2 : board;
        const position = centred(model, orientation, floor);
        if (style === 'square-lid-base' || style === 'tuck-round-lock' || style === 'tuck-lid-110090' || style === 'christmas-heart-112060') {
            // Lift so nothing goes under the table while folding / when open
            // (188260 wings, 110080/110090 tall flat sheet, 112060 upright root).
            const now = foldedBounds(model.panels, p, orientation);
            position[1] += Math.max(0, floor - (position[1] + now.min.y));
        }
        if (style === 'fefco-0421') {
            // 150040: the lowest folded point is a lock tab tip inside the tray,
            // below the base plane, so centring on it floats the whole tray.
            // Rest the base panel's own plane on the table instead; the tab
            // tips then sit in their base slots, hidden under the tray.
            const basePanel = model.panels.find((panel) => panel.id === 'base');
            if (basePanel) {
                const baseY = foldShape(model.panels, 1).place('base', basePanel.polygon[0]).point
                    .applyQuaternion(orientation).y;
                position[1] += floor - (position[1] + baseY);
            }
        }
        return [{ key: 'main', result: model, fold: p, orientation, position }];
    }

    const none = new Quaternion();
    const pieces: AssemblyPiece[] = [];

    // Dev 1's rigid styles (Sprint 3): built from their real dielines (lib/dieline/styles/rigid-extra.ts).
    if (style === 'rigid-drawer' && result.parts.includes('drawer') && result.parts.includes('sleeve')) {
        return drawerAssembly(result, p, board);
    }
    if (style === 'drawer-gift-36021001' && result.parts.includes('case') && result.parts.includes('drawer')) {
        return drawerGift36021001Assembly(result, p, board);
    }
    if (style === 'rigid-shoulder' && result.parts.includes('sleeve-a') && result.parts.includes('lid')) {
        return shoulderAssembly(result, p, board);
    }
    if (style === 'rigid-book' && result.parts.includes('lid') && result.parts.includes('base')) {
        return bookAssembly(result, p, board);
    }
    if (style === 'rigid-open-gift' && result.parts.includes('lid') && result.parts.includes('base-board')) {
        return openGiftAssembly(result, p, board);
    }
    if ((style === 'rigid-double-door' || style === 'rigid-double-door-open') && result.parts.includes('lid') && result.parts.includes('base')) {
        return doubleDoorAssembly(result, p, board);
    }
    if ((style === 'rigid-magnetic-gift' || style === 'rigid-flip-magnetic') && result.parts.includes('lid') && result.parts.includes('base')) {
        return magneticGiftAssembly(result, p, board, style === 'rigid-flip-magnetic');
    }
    if (style === 'rigid-magnetic' && result.parts.includes('lid') && result.parts.includes('base')) {
        return magneticAssembly(result, p, board);
    }
    if ((style === 'rigid-lid-base' || style === 'lotion-lid-36601009') && result.parts.includes('lid') && result.parts.includes('base')) {
        return lidBaseAssembly(result, p, board, style === 'lotion-lid-36601009' || result.previewTemplate === 36601008);
    }
    if ((style === 'lid-base' || style === 'fefco-0300' || style === 'fefco-0331') && result.parts.includes('lid') && result.parts.includes('base')) {
        return telescopicAssembly(result, p, board, false);
    }
    if (style === 'tree-holiday' && result.parts.includes('lid') && result.parts.includes('base')) {
        return treeAssembly(result, p, board);
    }
    if (style === 'polygonal-lid-181220' && result.parts.includes('lid') && result.parts.includes('base')) {
        return polygonalLidAssembly(result, p, board);
    }
    if (style === 'hex-lid-base' && result.parts.includes('lid') && result.parts.includes('base')) {
        return lidOverBaseAssembly(result, p, board, HEX_LID_STEPS, 0.05);
    }
    if (style === 'roll-lid-base' && result.parts.includes('lid') && result.parts.includes('base')) {
        // The base's shoulder and the lid's fold-in flap are between the two: the lid then ends level with the base's underside.
        const [base, lid] = lidOverBaseAssembly(result, p, board, ROLL_LID_STEPS, 2 * board);
        return [{ ...fillLid(base, lid, smoothStep(ROLL_LID_STEPS.close, p)), plainEdges: true }, { ...lid, plainEdges: true }];
    }
    if (style === 'flower-lid-base' && result.parts.includes('lid') && result.parts.includes('base')) {
        // Pacdora's closed 3D (verified 2026-12-23): no petal interlock on top. The lid top is a
        // plain square and the four flower extensions fold DOWN the four sides for the full
        // height as a deep wrap over the base, corner fans pleating round the vertical corners,
        // scalloped free edge toward the bottom, base tray hidden inside. The petal skirt is
        // deeper than the base wall (100.6 vs 90.6 at defaults), so the lid top stands that
        // difference over the rim and the petal tips reach the ground.
        const lidH = foldedBounds(cachedPart(result, 'lid').panels, 1).getSize(new Vector3()).y;
        const baseH = foldedBounds(cachedPart(result, 'base').panels, 1).getSize(new Vector3()).y;
        const [base, lid] = lidOverBaseAssembly(result, p, board, FLOWER_LID_STEPS, Math.max(0.05, lidH - baseH - 0.05));
        // While the base folds, a flap can swing a fraction of a board under the floor plane.
        // Rest its lowest point on the table instead of floating the whole tray on a timed lift
        // (which left it hovering up to 13 mm up, then dipping under the table anyway).
        const baseNow = foldedBounds(base.result.panels, base.fold, base.orientation);
        const lift = Math.max(0, board - (base.position[1] + baseNow.min.y));
        // The base tray's floor (105.6 at defaults) is wider than the lid top (100.6), so at
        // true size the folded petals would sink inside the base walls and disappear. As with
        // fillLid, ease the (hidden) base in to fit inside the petal wrap, keeping its centre,
        // so the petals stay outside it like Pacdora's render. The fit has to clear the
        // innermost petal, not the lid top: the petals stack in sequence round the corners
        // (stackLayer 0..3, each a board further in, so the last side's inner face sits
        // 3 boards inside the top's edge), and the base's outer flaps sit a board outside
        // its floor footprint (their own stack lift). Fitting to the top alone left the
        // base poking through three of the four petals. Tuck while the lid travels over
        // ('over'), not while it descends ('close'), so the petals never pass through the
        // base walls on the way down.
        const top = lid.result.panels.find((panel) => panel.id === 'lid-top');
        const baseBox = foldedBounds(base.result.panels, 1);
        const baseSize = baseBox.getSize(new Vector3());
        const baseCentre = baseBox.getCenter(new Vector3());
        const topSize = top ? bounds([top.polygon]) : { width: baseSize.x, height: baseSize.z };
        const tuckedIn = smoothStep(FLOWER_LID_STEPS.over, p);
        const fit = (inside: number, own: number) => 1 + (Math.min(1, (inside - 6 * board - 0.1) / (own + 2 * board)) - 1) * tuckedIn;
        const sx = fit(topSize.width, baseSize.x);
        const sz = fit(topSize.height, baseSize.z);
        const tucked: AssemblyPiece = {
            ...base,
            scale: [sx, 1, sz],
            position: [
                base.position[0] + baseCentre.x * (1 - sx),
                base.position[1] + lift,
                base.position[2] + baseCentre.z * (1 - sz),
            ],
        };
        return [{ ...tucked, plainEdges: true }, { ...lid, plainEdges: true }];
    }
    if (style === 'four-sided-corner-flip-top' && result.parts.includes('lid') && result.parts.includes('base')) {
        // 151240: two identical flip-top halves nested one board apart, the
        // outer half turned 180 degrees so its lid flips from the opposite
        // side; both fold with the slider and their lids stack when closed.
        // (Assembly pose inferred from the DXF; Pacdora's live 3D unverified.)
        const inner = cachedPart(result, 'base');
        const outer = cachedPart(result, 'lid');
        const yaw = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);
        const size = foldedBounds(inner.panels, 1).getSize(new Vector3());
        const grow = (span: number) => (span + 2 * board) / span;
        const scale: [number, number, number] = [grow(size.x), 1, grow(size.z)];
        // Centre each half on its centre panel, not its folded bounds: the
        // bounds are lopsided (lid wing one side, tuck the other), which left
        // the halves a board off-centre, one wall pair touching and the
        // opposite pair a board apart. Concentric, every wall sits one board
        // outside the inner half's.
        const centredOnRoot = (half: DielineResult, orientation: Quaternion, floor: number, s: [number, number, number]): [number, number, number] => {
            const root = half.panels.find((panel) => !panel.parentId)!;
            const c = foldShape(half.panels, 1).place(root.id, centroid(root.polygon)).point;
            const turned = new Vector3(c.x * s[0], c.y, c.z * s[2]).applyQuaternion(orientation);
            const box = foldedBounds(half.panels, 1, orientation);
            return [-turned.x, floor - box.min.y, -turned.z];
        };
        const innerPos = centredOnRoot(inner, none, board, [1, 1, 1]);
        const outerPos = centredOnRoot(outer, yaw, board * 2, scale);
        // Pacdora live (2026-12-25): flat cross sheet, mid tray and lid
        // upright side by side, closed cube with seam on top. Keep the
        // halves apart while their walls/lids come up; nest only late.
        const apart = (1 - smoothStep([0.5, 0.85], p)) * (foldedBounds(inner.panels, 0).getSize(new Vector3()).x / 2 + 10);
        return [
            { key: 'base', result: inner, fold: p, orientation: none, plainEdges: true, position: [innerPos[0] - apart, innerPos[1], innerPos[2]] },
            {
                key: 'lid', result: outer, fold: p, orientation: yaw, plainEdges: true, scale,
                position: [outerPos[0] + apart, outerPos[1], outerPos[2]],
            },
        ];
    }
    if (style === 'double-ears-lid-base' && result.parts.includes('lid') && result.parts.includes('base')) {
        // 161013: the lid walls are 2 mm deeper than the base and its floor 5 mm larger,
        // so closed, the lid wraps the whole base and its rim reaches the table; the lid
        // top stands the depth difference over the base rim. Base left, lid right on the
        // sheet, so the lid flips over from the right.
        const lidH = foldedBounds(cachedPart(result, 'lid').panels, 1).getSize(new Vector3()).y;
        const baseH = foldedBounds(cachedPart(result, 'base').panels, 1).getSize(new Vector3()).y;
        const [base, lid] = lidOverBaseAssembly(result, p, board, DOUBLE_EARS_LID_STEPS, Math.max(0.05, lidH - baseH - 0.05), 1);
        return [{ ...base, plainEdges: true }, { ...lid, plainEdges: true }];
    }
    if (style === 'lock-lid-base' && result.parts.includes('lid') && result.parts.includes('base')) {
        const [base, lid] = lidOverBaseAssembly(result, p, board, ROLL_LID_STEPS, 0.05);
        // The fresh 160024 E-flute trays use the ordinary exposed-cut test.
        // Keep the solid edge finish on previously saved drawings.
        const plainEdges = result.previewTemplate !== 160024;
        return [{ ...fillPlainLid(base, lid, board, smoothStep(ROLL_LID_STEPS.close, p)), plainEdges }, { ...lid, plainEdges }];
    }
    if (style === 'rigid-tube' && result.parts.includes('tube') && result.parts.includes('neck')) {
        return tubeAssembly(result, p, board);
    }
    if (style === 'flip-top-renovate' && result.parts.includes('tray') && result.parts.includes('sleeve')) {
        return renovateAssembly(result, p, board);
    }
    if ((style === 'drawer' || style === 'gift-sleeve') && result.parts.includes('drawer') && result.parts.includes('sleeve')) {
        return foldingDrawerAssembly(result, p, board);
    }
    if (style === 'long-sleeve-drawer' && result.parts.includes('drawer') && result.parts.includes('sleeve')) {
        return longSleeveDrawerAssembly(result, p, board);
    }

    // Generic drawer: the sleeve stays fixed while its tray slides out as progress -> 0.
    if (style === 'rigid-drawer' || (result.parts.includes('sleeve') && (result.parts.includes('drawer') || result.parts.includes('tray')))) {
        const sleeve = cachedPart(result, 'sleeve');
        const sleeveBounds = foldedBounds(sleeve.panels, 1, none);
        const sleeveDepth = sleeveBounds.max.z - sleeveBounds.min.z;
        const sleevePos = centred(sleeve, none, board);
        pieces.push({ key: 'sleeve', result: sleeve, fold: 1, orientation: none, position: sleevePos });

        const drawerKey = result.parts.includes('drawer') ? 'drawer' : 'tray';
        const drawer = cachedPart(result, drawerKey);
        const drawerBasePos = centred(drawer, none, board + 0.5);
        const slideZ = (1 - p) * sleeveDepth * 0.78;
        pieces.push({
            key: drawerKey,
            result: drawer,
            fold: 1,
            orientation: none,
            position: [drawerBasePos[0], drawerBasePos[1], drawerBasePos[2] + slideZ],
        });

        if (result.parts.includes('liner')) {
            const liner = cachedPart(result, 'liner');
            const linerPos = centred(liner, none, board + 0.8);
            pieces.push({
                key: 'liner',
                result: liner,
                fold: 1,
                orientation: none,
                position: [linerPos[0], linerPos[1], linerPos[2] + slideZ],
            });
        }
        return pieces;
    }

    const base = cachedPart(result, 'base');
    const baseLocal = foldedBounds(base.panels, 1);
    // The base and lid sheets are as big as the box outside: their fold planes are its surfaces.
    const basePos = centred(base, none, 0);
    const baseTop = basePos[1] + baseLocal.max.y;
    const baseWidth = baseLocal.max.x - baseLocal.min.x;
    const baseDepth = baseLocal.max.z - baseLocal.min.z;
    pieces.push({ key: 'base', result: base, skin: 'outside', fold: 1, orientation: none, position: basePos });

    if (result.parts.includes('tray') && style === 'rigid-shoulder') {
        const tray = cachedPart(result, 'tray');
        pieces.push({ key: 'tray', result: tray, fold: 1, orientation: none, position: centred(tray, none, board + 0.3) });
    }

    if (result.parts.includes('liner')) {
        const liner = cachedPart(result, 'liner');
        // On the base floor (the floor panel's inner face is at y = board).
        pieces.push({ key: 'liner', result: liner, skin: 'lining', fold: 1, orientation: none, position: centred(liner, none, board + 0.3) });
    }

    if (result.parts.includes('lid')) {
        let lid = cachedPart(result, 'lid');
        // The lid wrap folds top-down; flip it over so the top faces up and the walls hang down.
        const flip = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI);
        const box = foldedBounds(lid.panels, 1, flip);
        const c = box.getCenter(new Vector3());
        const lidHeight = box.max.y - box.min.y;
        // Its board lies on the base's rim, so its outside is one board higher.
        const closedPos: [number, number, number] = [-c.x, baseTop + board - box.max.y, -c.z];
        // The cover's back paper is a little longer than the box is high; it ends on the ground.
        const below = -(closedPos[1] + box.min.y);
        if (style === 'rigid-magnetic' && below > 0.01) lid = shorterBack(lid, below);

        if (style === 'rigid-book') {
            // Book cover swings open around the left spine edge.
            const angle = ((1 - p) * BOOK_OPEN_DEG * Math.PI) / 180;
            pieces.push({
                key: 'lid',
                result: lid,
                skin: 'outside',
                fold: 1,
                orientation: flip,
                position: closedPos,
                hingeRotation: {
                    pivot: [-baseWidth / 2, baseTop, 0],
                    axis: [0, 0, 1],
                    angle,
                },
            });
        } else if (style === 'rigid-magnetic') {
            // Magnetic closure flap swings open around the back hinge edge.
            const angle = -(((1 - p) * MAGNETIC_OPEN_DEG * Math.PI) / 180);
            pieces.push({
                key: 'lid',
                result: lid,
                skin: 'outside',
                fold: 1,
                orientation: flip,
                position: closedPos,
                hingeRotation: {
                    pivot: [0, baseTop, -baseDepth / 2],
                    axis: [1, 0, 0],
                    angle,
                },
            });
        } else {
            const lift = (1 - p) * (lidHeight + LID_LIFT_EXTRA);
            // Closed: the inside of the lid top rests on the base rim.
            pieces.push({
                key: 'lid',
                result: lid,
                skin: 'outside',
                fold: 1,
                orientation: flip,
                position: [closedPos[0], closedPos[1] + lift, closedPos[2]],
            });
        }
    }
    return pieces;
}

/** Keep the cover bottom and spine fixed while the top opens at its actual crease. */
function magneticAssembly(result: DielineResult, progress: number, board: number): AssemblyPiece[] {
    const none = new Quaternion();
    const surface = result.combinedSheet ? { surface: 'main' } : {};
    const part = (key: string) => sheetPart(result, key);
    const cover = part('lid');
    const top = cover.panels.find((panel) => panel.id === 'lid-top');
    const back = cover.panels.find((panel) => panel.id === 'lid-back');
    const bottom = cover.panels.find((panel) => panel.id === 'lid-bottom');
    if (!top || !back?.hinge || !bottom?.hinge) return [];

    // Only the fresh 361011 profile supplies both board drawings here. Its
    // open cover stands upright and the front flap hangs down at half travel.
    const measured = !!result.partPaths?.['base-board'] && !!result.partPaths?.['lid-board'];
    const topAngle = measured ? 90 * progress : 90 - (1 - progress) * MAGNETIC_OPEN_DEG;
    // Near the tray, let the flap swing out by half the remaining lid angle
    // so the inside edge clears the rim before it settles on the magnets.
    const bend = !measured ? 90 * progress
        : progress < .5 ? 135 * smoothStep([0, .5], progress)
        : 180 - topAngle - (90 - topAngle) / 2 * smoothStep([.5, .67], progress);
    const topSpan = bounds([top.polygon]).height;
    const rearY = bottom.hinge.a.y;
    const frontY = measured ? rearY + topSpan : bottom.polygon[2].y;
    const trim = measured ? board + .4 : 0;
    const minX = Math.min(...bottom.polygon.map((point) => point.x)) + trim;
    const maxX = Math.max(...bottom.polygon.map((point) => point.x)) - trim;

    // The wrap returns lie against the cover, so the printable cover faces
    // represent them without separate protruding 3D plates.
    const panels = cover.panels.flatMap((original) => {
        const panel = measured ? { ...original, polygon: original.polygon.map(q => ({
            x: Math.max(minX, Math.min(maxX, q.x)), y: Math.min(frontY, q.y),
        })) } : original;
        if (panel.id.startsWith('lid-turnin-')) return [];
        if (panel.id === 'lid-bottom') {
            // The final two points beyond the straight front edge form a paper
            // turn-in on the flat template, not an extension of the rigid board.
            const polygon = panel.polygon.length === 6
                ? [panel.polygon[0], panel.polygon[1], panel.polygon[2], panel.polygon[5]]
                : panel.polygon;
            return { ...panel, polygon, parentId: undefined, hinge: undefined, foldAngle: 0 };
        }
        if (panel.id === 'lid-back') return { ...panel, parentId: 'lid-bottom', hinge: bottom.hinge, foldAngle: 90 };
        if (panel.id === 'lid-top') return { ...panel, parentId: 'lid-back', hinge: back.hinge, foldAngle: topAngle };
        if (panel.id === 'lid-flap') {
            // The angled corners belong to the paper turn-in. The assembled
            // board extends straight to the flap's outer fold.
            const flap = bounds([panel.polygon]);
            const edge = measured ? flap.maxY - bounds([back.polygon]).height + board : flap.minY;
            return {
                ...panel,
                polygon: [
                    { x: flap.minX, y: edge },
                    { x: flap.maxX, y: edge },
                    { x: flap.maxX, y: flap.maxY },
                    { x: flap.minX, y: flap.maxY },
                ],
                foldAngle: bend,
            };
        }
        return panel;
    });
    // The final two corners are inset turn-in points, so averaging vertices shifts
    // the cover away from the tray. The straight bottom panel ends at the first
    // outer corner after its rear hinge.
    const coverPos: [number, number, number] = [(minX + maxX) / 2, 0, -(rearY + frontY) / 2];
    const baseSheet = part('base');
    const base = { ...baseSheet, panels: baseSheet.panels.filter((panel) =>
        panel.id === 'drawer-base' || /^drawer-(top|bottom|left|right)-(wall|gap|tab|tip)$/.test(panel.id),
    ).map((panel) => {
        // The sheet marks these as printable outside faces. The wrap crossing
        // the rim and turning down the wall is paper, not a second board.
        if (panel.id === 'drawer-base' || panel.id.endsWith('-wall')) return panel;
        return { ...panel, side: 'inside' as const, foldAngle: panel.id.endsWith('-tip') ? -90 : panel.foldAngle };
    }) };
    // As in the drawer, the printed crease is at the OUTSIDE bottom edge.
    // Build inward to the turn-in tips. Leave the printed floor just above
    // the cover to keep its artwork from flickering through the cover.
    const tip = base.panels.find((panel) => panel.id === 'drawer-top-tip');
    const tipLevel = tip ? foldShape(base.panels, 1).place(tip.id, tip.polygon[0]).point.y : board;
    base.panels = base.panels.map((panel) => panel.id === 'drawer-base' ? { ...panel, wrapFloorDepth: tipLevel } : panel);
    const baseFloor = board + 0.05;
    // The measured cover has fixed crease allowances. On thicker cores,
    // fit the preview tray inside the lined opening without moving artwork
    // or changing the cut sheet. Keep the same fit throughout lid motion.
    const trayBox = foldedBounds(base.panels, 1);
    const traySize = trayBox.getSize(new Vector3());
    const lining = result.parts?.includes('lid-liner') ? PAPER_MM : 0;
    const roomY = bounds([back.polygon]).height - board - lining - baseFloor;
    const roomZ = topSpan - 2 * (board + lining);
    const sy = Math.min(1, Math.max(0.01, roomY - 0.05) / traySize.y);
    const sz = Math.min(1, Math.max(0.01, roomZ - 0.05) / traySize.z);
    const midZ = (topSpan - (frontY - rearY)) / 2;
    const basePos = centred(base, none, baseFloor);
    basePos[2] = basePos[2] * sz + midZ;
    const pieces: AssemblyPiece[] = [
        { key: 'base', ...surface, result: base, skin: 'standing', fold: 1, orientation: none, position: basePos, scale: [1, sy, sz] },
    ];
    if (result.parts?.includes('liner')) {
        const liner = part('liner');
        const position = centred(liner, none, baseFloor + tipLevel * sy + 0.03);
        position[2] = position[2] * sz + midZ;
        pieces.push({ key: 'liner', ...surface, result: liner, skin: 'lining', fold: 1, orientation: none, position, scale: [1, 1, sz] });
    }
    pieces.push({ key: 'lid', ...surface, result: { ...cover, panels }, skin: 'outside', wrapCoverEdge: true, fold: 1, orientation: none, position: coverPos });
    if (result.parts?.includes('lid-liner')) {
        const liner = part('lid-liner');
        const folded = foldShape(panels, 1);
        const targets = { 'li-top': 'lid-top', 'li-front': 'lid-flap', 'li-back': 'lid-back' };
        for (const panel of liner.panels) {
            const targetId = targets[panel.id as keyof typeof targets];
            const target = panels.find((face) => face.id === targetId);
            if (!target) continue;
            const source = bounds([panel.polygon]);
            const face = bounds([target.polygon]);
            const height = Math.min(source.height, face.height);
            const x = face.minX + (face.width - source.width) / 2;
            const y = panel.id === 'li-front' ? face.minY + face.height - height : face.minY;
            // Trim liner coverage to the cover. Keep the original artwork scale.
            const polygon = panel.polygon.map((point) => ({
                x: x + point.x - source.minX,
                y: y + Math.min(height, point.y - source.minY),
            }));
            const placed = folded.place(target.id, { x: 0, y: 0 });
            const position = placed.point.addScaledVector(placed.normal, board).add(new Vector3(...coverPos));
            pieces.push({
                key: panel.id,
                ...surface,
                result: { ...liner, panels: [{
                    ...panel, polygon, parentId: undefined, hinge: undefined, foldAngle: 0,
                    textureBounds: { ...source, height, minY: panel.id === 'li-front' ? source.minY + source.height - height : source.minY },
                }] },
                skin: 'lining',
                fold: 1,
                orientation: new Quaternion().setFromRotationMatrix(folded.matrix(target.id)),
                position: [position.x, position.y, position.z],
            });
        }
    }
    return pieces;
}

const shorterCache = new WeakMap<DielineResult, Map<number, DielineResult>>();

/** A magnetic cover whose back ends `by` mm earlier (its turn-ins with it). 3D only. */
function shorterBack(lid: DielineResult, by: number): DielineResult {
    const key = Math.round(by * 1000);
    let byLength = shorterCache.get(lid);
    if (!byLength) {
        byLength = new Map();
        shorterCache.set(lid, byLength);
    }
    let shorter = byLength.get(key);
    if (!shorter) {
        const back = lid.panels.find((panel) => panel.id === 'lid-back');
        const edge = back ? Math.min(...back.polygon.map((q) => q.y)) : -Infinity;
        // The back is at the top of the sheet: everything past its free edge moves down by `by`.
        const move = (q: Pt): Pt => (q.y <= edge + 0.01 ? { x: q.x, y: q.y + by } : q);
        shorter = {
            ...lid,
            panels: lid.panels.map((panel) =>
                panel.id.startsWith('lid-back') || panel.id.startsWith('lid-turnin-back')
                    ? { ...panel, polygon: panel.polygon.map(move), ...(panel.hinge ? { hinge: { a: move(panel.hinge.a), b: move(panel.hinge.b) } } : {}) }
                    : panel,
            ),
        };
        byLength.set(key, shorter);
    }
    return shorter;
}

/**
 * Pacdora 161015 Telescopic 3D choreography (4 clean, collision-free steps):
 * - Step 1 (0 -> 0.45): Lid (left) and Base (right) stay separated on the ground and fold
 *   into their complete 3D tray shapes.
 * - Step 2 (0.45 -> 0.65): Still separated left/right, Lid lifts and flips 180° in its own lane.
 * - Step 3 (0.65 -> 0.82): Base slides to center; already-flipped Lid slides above Base at lidOpenPos.
 * - Step 4 (0.82 -> 1.0): Lid lowers straight down onto Base until fully closed.
 */
/** A lid and a base fold side by side, then the lid turns over and comes down on the base. `rigid`: greyboard, not paperboard. */
function telescopicAssembly(result: DielineResult, p: number, board: number, rigid: boolean): AssemblyPiece[] {
    const none = new Quaternion();
    const flipAxis = new Vector3(0, 0, 1);
    const flip = new Quaternion().setFromAxisAngle(flipAxis, -Math.PI);
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
    const lerp3 = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [
        lerp(a[0], b[0], t),
        lerp(a[1], b[1], t),
        lerp(a[2], b[2], t),
    ];
    const smooth = (t: number) => t * t * (3 - 2 * t);
    const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

    const STEP1_END = 0.45;
    const STEP2_END = 0.65;
    const STEP3_END = 0.82;
    const foldP = smooth(clamp01(p / STEP1_END));
    const flipP = smooth(clamp01((p - STEP1_END) / (STEP2_END - STEP1_END)));
    const alignP = smooth(clamp01((p - STEP2_END) / (STEP3_END - STEP2_END)));
    const closeP = smooth(clamp01((p - STEP3_END) / (1 - STEP3_END)));

    const surface = result.combinedSheet ? { surface: 'main' } : {};
    const base = sheetPart(result, 'base');
    const lid = sheetPart(result, 'lid');

    // The measured 16001002 starts in its actual sheet layout.
    const perfume = result.previewTemplate === 16001002;
    const lidFlatBox = foldedBounds(lid.panels, 0, none);
    const baseFlatBox = foldedBounds(base.panels, 0, none);
    const lidFlatW = lidFlatBox.max.x - lidFlatBox.min.x;
    const baseFlatW = baseFlatBox.max.x - baseFlatBox.min.x;
    const gap = perfume ? 15 : 20;
    const totalW = lidFlatW + gap + baseFlatW;
    const lidFlatC = lidFlatBox.getCenter(new Vector3());
    const baseFlatC = baseFlatBox.getCenter(new Vector3());
    const lidGroundPos: [number, number, number] = [-totalW / 2 + lidFlatW / 2 - lidFlatC.x, (rigid ? 0 : board) - lidFlatBox.min.y, -lidFlatC.z];
    const baseGroundPos: [number, number, number] = [totalW / 2 - baseFlatW / 2 - baseFlatC.x, board - baseFlatBox.min.y, -baseFlatC.z];

    // Closed 3D positions.
    const baseLocal = foldedBounds(base.panels, 1, none);
    const baseClosedPos = centred(base, none, board);
    const baseTop = baseClosedPos[1] + baseLocal.max.y;

    const lidBox = foldedBounds(lid.panels, 1, flip);
    const lidC = lidBox.getCenter(new Vector3());
    const lidHeight = lidBox.max.y - lidBox.min.y;
    // The lid's board lies on the base's rim. A paperboard lid's is outside its fold planes already.
    const onRim = rigid ? board : 0.05;
    const lidClosedPos: [number, number, number] = [-lidC.x, baseTop + onRim - lidBox.max.y, -lidC.z];
    const lidOpenPos: [number, number, number] = [lidClosedPos[0], lidClosedPos[1] + lidHeight + LID_LIFT_EXTRA, lidClosedPos[2]];
    const lidLeftX = lidGroundPos[0] + lidFlatC.x;
    const lidFlippedLeftPos: [number, number, number] = [perfume ? lidLeftX - lidC.x : lidGroundPos[0], lidOpenPos[1], lidGroundPos[2]];

    let lidOri = none;
    let lidPos: [number, number, number];
    let basePos: [number, number, number];
    if (p <= STEP1_END) {
        lidOri = none;
        lidPos = lidGroundPos;
        basePos = baseGroundPos;
    } else if (p <= STEP2_END) {
        // Stand Lid vertically (-90°) and roll clockwise (-180° around Z) toward Base on the right.
        basePos = baseGroundPos;
        lidOri = new Quaternion().setFromAxisAngle(flipAxis, -Math.PI * flipP);
        const linear = lerp3(lidGroundPos, lidFlippedLeftPos, flipP);
        const arcLift = Math.sin(flipP * Math.PI) * (lidBox.max.x - lidBox.min.x) * (perfume ? .5 : .35);
        if (perfume) {
            // The lid artwork is in sheet coordinates, 375 mm from the tray.
            // Pivot about its own floor and lift by the downward rim travel.
            const pivot = lidFlatC.clone().applyQuaternion(lidOri);
            lidPos = [lidLeftX - pivot.x, linear[1] + arcLift - pivot.y, -pivot.z];
        } else lidPos = [linear[0], linear[1] + arcLift, linear[2]];
    } else if (p <= STEP3_END) {
        // Already flipped and high above Base: slide Base and Lid horizontally to center.
        basePos = lerp3(baseGroundPos, baseClosedPos, alignP);
        lidOri = flip;
        lidPos = lerp3(lidFlippedLeftPos, lidOpenPos, alignP);
    } else {
        basePos = baseClosedPos;
        lidOri = flip;
        lidPos = lerp3(lidOpenPos, lidClosedPos, closeP);
    }

    return [
        { key: 'base', ...surface, result: base, ...(rigid ? { skin: 'inside' as const } : {}), fold: foldP, orientation: none, position: basePos },
        { key: 'lid', ...surface, result: lid, ...(rigid ? { skin: 'outside' as const } : {}), fold: foldP, orientation: lidOri, position: lidPos },
    ];
}

type Step = readonly [number, number];
type LidSteps = { lidFold: Step; stand: Step; baseFold: Step; over: Step; close: Step };

/** Hexagon box with lid: the slider's share for each step; none starts before the one ahead of it is done. */
export const HEX_LID_STEPS: LidSteps = { lidFold: [0, 0.36], stand: [0.36, 0.44], baseFold: [0.44, 0.82], over: [0.82, 0.94], close: [0.94, 1] };

/** Board game box with lid: in Pacdora's 3D (160160) its lid and base fold side by side, then the lid turns over in one go. */
// Pacdora live (2026-12-25): by mid-slider the petals are already folded
// down and the lid hovers over the base; it only descends late.
export const FLOWER_LID_STEPS: LidSteps = { lidFold: [0, 0.3], stand: [0.3, 0.38], baseFold: [0, 0.38], over: [0.38, 0.5], close: [0.75, 1] };
export const ROLL_LID_STEPS: LidSteps = { lidFold: [0, 0.76], stand: [0.76, 0.76], baseFold: [0, 0.76], over: [0.76, 0.93], close: [0.93, 1] };
/** Double ears lid (161013): base and lid fold side by side (lid on the right, as on the sheet), then the lid turns over and down. */
export const DOUBLE_EARS_LID_STEPS: LidSteps = { lidFold: [0, 0.76], stand: [0.76, 0.76], baseFold: [0, 0.76], over: [0.76, 0.93], close: [0.93, 1] };

const smoothStep = ([a, b]: Step, p: number) => {
    const t = Math.max(0, Math.min(1, (p - a) / (b - a)));
    return t * t * (3 - 2 * t);
};

/**
 * The base of a lid with shoulders, stretched the millimetre or two that the lid is roomier, so that from
 * below the two meet without a gap, as in Pacdora's 3D. `closed`: 0 = its own size, 1 = fills the lid.
 */
function fillLid(base: AssemblyPiece, lid: AssemblyPiece, closed: number): AssemblyPiece {
    const left = lid.result.panels.find(panel => panel.id === 'lid-shoulder-left');
    const back = lid.result.panels.find(panel => panel.id === 'lid-shoulder-back');
    // Single-score paper trays fold directly at the rim. Keep the measured base at its own size.
    if (!left || !back) return base;
    const none = new Quaternion();
    const box = foldedBounds(base.result.panels, 1, none);
    const size = box.getSize(new Vector3());
    const middle = box.getCenter(new Vector3());
    const room = foldedBounds(lid.result.panels, 1, none).getSize(new Vector3());
    const fill = (own: number, inside: number) => 1 + (inside / own - 1) * closed;
    const sx = fill(size.x, room.x - 2 * bounds([left.polygon]).width);
    const sz = fill(size.z, room.z - 2 * bounds([back.polygon]).height);
    return { ...base, scale: [sx, 1, sz], position: [-middle.x * sx, base.position[1], -middle.z * sz] };
}

/** The same for a lid with single walls: from one's inside to the other's outside, a board on each side of the base. */
function fillPlainLid(base: AssemblyPiece, lid: AssemblyPiece, board: number, closed: number): AssemblyPiece {
    const none = new Quaternion();
    const box = foldedBounds(base.result.panels, 1, none);
    const size = box.getSize(new Vector3());
    const middle = box.getCenter(new Vector3());
    const room = foldedBounds(lid.result.panels, 1, none).getSize(new Vector3());
    const [sx, sz] = [room.x / (size.x + 2 * board), room.z / (size.z + 2 * board)].map((fit) => 1 + (fit - 1) * closed);
    return { ...base, scale: [sx, 1, sz], position: [-middle.x * sx, base.position[1], -middle.z * sz] };
}

/**
 * Pacdora 181600 tree box: each piece is two tree-silhouette panels joined by a
 * perimeter band whose panel widths are the tree outline segment lengths, so on
 * the sheet the trees and band are separate roots and cannot fold as drawn.
 * Preview only: rebuild each piece in a synthetic sheet where the band strip
 * wraps the tree outline (hinges along the box depth) and the tree panels stand
 * front and back; the lid cap (shallower 30 mm band, tree 2 mm oversize,
 * centred over the body so it telescopes with an even step all round)
 * slides over the front half of the body. Glue/sloping flaps lie inside the
 * closed box and are omitted from the preview. Artwork keeps sheet coordinates
 * via textureBounds: the synthetic band keeps the sheet axes (x along the
 * outline segment, y across the band) so print is neither transposed nor
 * inside-out — the band's flap edge is the back/bottom rim, as the segment
 * order round the outline requires for the printed side to face out.
 * Pacdora's closed 3D (checked 2026-12-23) lies flat like
 * a tray: the large tree faces horizontal, the 60 mm perimeter wall vertical,
 * apex to the right and trunk to the left, so the upright build is turned
 * flat (the lid then lifts straight up when the slider opens).
 */
function treeAssembly(result: DielineResult, p: number, board: number): AssemblyPiece[] {
    const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
    const smooth = (t: number) => t * t * (3 - 2 * t);
    // The tree faces are fixed panels, so unwrapping the band on the slider
    // left them floating as a closed prism beside a flat strip. Both pieces
    // stay folded (as Pacdora's open 3D shows the made-up box) and the
    // slider only lifts the lid clear / telescopes it back over the body.
    const bandFold = 1;
    // Pacdora live (2026-12-25): at mid-slider the lid and body are still
    // separate halves, lid lifted clear; it telescopes only late.
    const lidClose = smooth(clamp01((p - 0.65) / 0.35));
    const upright = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
    const pieces: AssemblyPiece[] = [];

    const buildPiece = (part: 'base' | 'lid', zCentre: number, zShift: number, yShift = 0) => {
        const source = sheetPart(result, part);
        const prefix = part === 'lid' ? 'lid-' : '';
        const front = source.panels.find((panel) => panel.id === `${prefix}tree-front`)!;
        const back = source.panels.find((panel) => panel.id === `${prefix}tree-back`)!;
        const bandPanels = source.panels.filter((panel) => panel.id.startsWith(`${prefix}band-`))
            .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
        const treeBox = bounds([front.polygon]);
        const B = treeBox.width;
        const depth = bounds([bandPanels[0].polygon]).height;
        // Tree outline, apex first, in local upright coordinates (x centred, y up).
        const local = front.polygon.map((q) => ({ x: q.x - (treeBox.minX + B / 2), y: treeBox.maxY - q.y }));
        // Outline in polygon order rotated to start at the apex:
        // apex, bottom corner, notch, notch top, notch, bottom corner, apex.
        const start = front.polygon.indexOf(front.polygon.reduce((a, q) => (q.y < a.y ? q : a), front.polygon[0]));
        const ordered = [...local.slice(start), ...local.slice(0, start)];
        const outline = [...ordered, ordered[0]];
        const turnDeg = (i: number) => {
            const a = outline[i], b = outline[i + 1], c = outline[i + 2];
            const v1 = Math.atan2(b.y - a.y, b.x - a.x);
            const v2 = Math.atan2(c.y - b.y, c.x - b.x);
            let d = ((v2 - v1) * 180) / Math.PI;
            while (d > 180) d -= 360;
            while (d < -180) d += 360;
            return d;
        };
        // Band strip in a synthetic sheet with the sheet axes kept: x along
        // the outline segment, y across the band (flap edge at y = 0). The
        // strip folds the other way round the outline than the sheet turn
        // sign suggests, so the printed outside faces out of the prism.
        let cum = 0;
        const band: Panel[] = bandPanels.map((panel, i) => {
            const w = bounds([panel.polygon]).width;
            const x0 = cum;
            cum += w;
            return {
                ...panel,
                polygon: rect(x0, 0, w, depth),
                textureBounds: bounds([panel.polygon]),
                parentId: i === 0 ? undefined : bandPanels[i - 1].id,
                hinge: i === 0 ? undefined : { a: { x: x0, y: 0 }, b: { x: x0, y: depth } },
                foldAngle: i === 0 ? 0 : -turnDeg(i - 1),
                foldStage: [0, 1] as [number, number],
            };
        });
        // Root panel (apex slope) on its outline segment: sheet +x runs
        // apex to corner, sheet +y runs from the flap (back) rim to the
        // front rim, inside normal into the prism.
        const seg = new Vector3(outline[1].x - outline[0].x, outline[1].y - outline[0].y, 0).normalize();
        const qx = seg.clone().negate();
        const qz = new Vector3(0, 0, 1);
        const qy = new Vector3().crossVectors(qz, qx);
        const bandOri = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(qx, qy, qz));
        const rootW = bounds([bandPanels[0].polygon]).width;
        const rootCentre = new Vector3(-rootW / 2, 0, depth / 2).applyQuaternion(bandOri);
        const desired = new Vector3(
            (outline[0].x + outline[1].x) / 2,
            (outline[0].y + outline[1].y) / 2 + board + yShift,
            zCentre + zShift,
        );
        const bandPos = desired.sub(rootCentre);
        pieces.push({
            key: `${part}-band`, surface: 'main', result: { ...source, panels: band }, fold: bandFold, orientation: bandOri,
            position: [bandPos.x, bandPos.y, bandPos.z],
        });
        for (const [panel, z] of [[front, zCentre + depth / 2], [back, zCentre - depth / 2]] as const) {
            const box = bounds([panel.polygon]);
            const isBack = panel === back;
            const tree: Panel = {
                ...panel,
                polygon: panel.polygon.map((q) => ({ x: q.x - (box.minX + box.width / 2), y: box.maxY - q.y })),
                // Local y runs trunk to apex, sheet y apex to trunk: a
                // negative height flips the UV back so artwork at the apex
                // of the sheet lands at the apex of the panel.
                textureBounds: { minX: box.minX, minY: box.maxY, width: box.width, height: -box.height },
                parentId: undefined, hinge: undefined, foldAngle: 0,
            };
            pieces.push({
                key: panel.id, surface: 'main', result: { ...source, panels: [tree] }, fold: 1,
                // The back tree is turned over about the apex axis, so its
                // printed outside faces away from the prism (down, once flat)
                // and its board extrudes outwards like the front tree's.
                orientation: isBack
                    ? new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI).multiply(upright)
                    : upright,
                // The trunk protrudes below the tree base line; rest it on the ground.
                position: [0, board - Math.min(...tree.polygon.map((q) => q.y)) + yShift, z + zShift],
            });
        }
        return depth;
    };

    const bodyDepth = buildPiece('base', 0, 0);
    // Lid cap over the front half of the body, sliding in from the front.
    // Its tree is longer than the body's (oversize + taller trunk), so
    // centre it along the apex axis: the cap then steps out evenly at the
    // trunk and the apex instead of sitting flush at the trunk.
    const lidDepth = bounds([sheetPart(result, 'lid').panels.find((panel) => panel.id === 'lid-band-0')!.polygon]).height;
    const treeHeight = (id: string) => bounds([result.panels.find((panel) => panel.id === id)!.polygon]).height;
    const bodyTreeH = treeHeight('tree-front');
    buildPiece('lid', bodyDepth / 2 - lidDepth / 2 + board, (1 - lidClose) * (lidDepth + LID_LIFT_EXTRA), -(treeHeight('lid-tree-front') - bodyTreeH) / 2);
    // Lay the prism flat as on Pacdora: tree faces horizontal (apex +x, trunk
    // -x), band wall vertical, lid opening upwards. RotX(-90) puts the old
    // depth (+z, the lid's slide) up; RotY(-90) then points the apex right.
    const flat = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -Math.PI / 2)
        .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2));
    for (const piece of pieces) {
        piece.orientation = flat.clone().multiply(piece.orientation);
        const pos = new Vector3(...piece.position).applyQuaternion(flat);
        piece.position = [pos.x, pos.y, pos.z];
    }
    // Rest the flat box on the ground at every slider share.
    let minY = Infinity;
    for (const piece of pieces) {
        minY = Math.min(minY, foldedBounds(piece.result.panels, piece.fold, piece.orientation).min.y + piece.position[1]);
    }
    for (const piece of pieces) piece.position[1] += board - minY;
    // Centre the closed footprint on the origin (trunk at -x, apex at +x),
    // as every other assembly is centred; the shift is fixed so the box
    // does not slide sideways while the band unwraps.
    for (const piece of pieces) piece.position[0] -= board + bodyTreeH / 2;
    return pieces;
}

/**
 * A lid and a base, like Pacdora's 3D of the hexagon box (161080): the lid, left of the base, folds into
 * a tray and stands up on its side; only then does the base fold, in the middle where it stays; then the
 * lid turns over above the base and comes down on it. Without a time to stand up (an empty `stand`) the
 * lid turns over in one go. `onRim`: how far the lid's floor is over the base's rim when closed.
 */
/**
 * Pacdora 150083 flip-top rectangle, 3D only (the 2D dieline is untouched):
 * each lid side wall carries a lock strip that reaches past its hinge into
 * the lid's slit, and each return flap ends in a lock tab longer than the
 * side wall is deep. Folded as single rigid plates the strip stands a fin
 * above the lid top and the tab pokes through it. Split both on the hinge /
 * lid-plane line: the strip stays in the lid plane over the slit, and the
 * tab folds flat onto the lid top, as the locked box sits.
 */
function flipTopRectanglePanels(panels: Panel[]): Panel[] {
    const out: Panel[] = [];
    for (const panel of panels) {
        const sideWall = /^lid-side-(left|right)$/.exec(panel.id);
        const returnFlap = /^lid-return-(left|right)$/.exec(panel.id);
        if (!sideWall && !returnFlap) {
            out.push(panel);
            continue;
        }
        const hingeX = panel.hinge!.a.x;
        const centreX = panel.polygon.reduce((sum, q) => sum + q.x, 0) / panel.polygon.length;
        const dir = centreX >= hingeX ? 1 : -1;
        if (sideWall) {
            const main = clipHalfPlane(panel.polygon, -dir, 0, -dir * hingeX);
            const strip = clipHalfPlane(panel.polygon, dir, 0, dir * hingeX);
            out.push({ ...panel, polygon: main });
            if (strip.length >= 3) {
                out.push({
                    ...panel,
                    id: `${panel.id}-lockstrip`,
                    name: `${panel.name} Lock Strip`,
                    polygon: strip,
                    parentId: 'lid',
                    foldAngle: 0,
                    side: 'inside',
                    stackLayer: 1,
                });
            }
        } else {
            // The tab is the part of the return flap past the lid plane: the
            // side wall's depth from the return hinge.
            const wall = panels.find((q) => q.id === `lid-side-${returnFlap![1]}`);
            const depth = wall ? Math.abs(hingeX - wall.hinge!.a.x) : 0;
            const splitX = hingeX + dir * depth;
            const main = clipHalfPlane(panel.polygon, dir, 0, dir * splitX);
            const tab = clipHalfPlane(panel.polygon, -dir, 0, -dir * splitX);
            out.push({ ...panel, polygon: main });
            if (tab.length >= 3) {
                const ys = tab.map((q) => q.y);
                out.push({
                    ...panel,
                    id: `${panel.id}-locktab`,
                    name: `${panel.name} Lock Tab`,
                    polygon: tab,
                    parentId: panel.id,
                    hinge: { a: { x: splitX, y: Math.min(...ys) }, b: { x: splitX, y: Math.max(...ys) } },
                    foldAngle: -90,
                    foldStage: [0.5, 0.65],
                    side: 'inside',
                    stackLayer: 1,
                });
            }
        }
    }
    return out;
}

/**
 * Pacdora 150040 FEFCO 0421, 3D only: the inner end walls' lock tabs drop
 * into the base slots, so in the folded tray they end at the base plane.
 * Folded whole they overshoot it and stand below the tray as teeth. Clip
 * each inner wall at its tab shoulders (the second-furthest sheet line from
 * its hinge); the tab length inside the slot is not visible either way.
 */
function fefco0421Panels(panels: Panel[]): Panel[] {
    return panels.map((panel) => {
        if (!/^inner-(top|bottom)$/.test(panel.id) || !panel.hinge) return panel;
        const hingeY = panel.hinge.a.y;
        const lines = [...new Set(panel.polygon.map((q) => Math.round(q.y * 1000) / 1000))]
            .sort((a, b) => Math.abs(b - hingeY) - Math.abs(a - hingeY));
        if (lines.length < 3) return panel;
        const shoulderY = lines[1];
        const dir = Math.sign(shoulderY - hingeY) || 1;
        return { ...panel, polygon: clipHalfPlane(panel.polygon, 0, dir, dir * shoulderY) };
    });
}

/**
 * Pacdora 181220 polygonal lid: the base tube folds up from its cap, the lid
 * folds down from its cap (negative fold angles, so it is already a cap with
 * walls hanging below the top), then lifts over the base and descends until
 * its rim overlaps the base top by the lid depth. Pacdora live
 * (2026-12-25): mid-slider the lid already hovers above the base, so it
 * travels over early and only descends in the last part of the travel.
 */
function polygonalLidAssembly(result: DielineResult, p: number, board: number): AssemblyPiece[] {
    const none = new Quaternion();
    const surface = result.combinedSheet ? { surface: 'main' } : {};
    const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
    const smooth = (t: number) => t * t * (3 - 2 * t);
    const phase = ([a, b]: Step) => clamp01((p - a) / (b - a));
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

    const base = sheetPart(result, 'base');
    const lid = sheetPart(result, 'lid');
    const basePos = centred(base, none, board);
    const baseBox = foldedBounds(base.panels, 1, none);
    const rim = basePos[1] + baseBox.max.y;
    const lidBox = foldedBounds(lid.panels, 1, none);
    const lidSize = lidBox.getSize(new Vector3());
    const middle = lidBox.getCenter(new Vector3());
    const flatBase = foldedBounds(base.panels, 0, none);
    const flatLid = foldedBounds(lid.panels, 0, none);
    const left = -((flatBase.max.x - flatBase.min.x) / 2 + 20 + (flatLid.max.x - flatLid.min.x) / 2);

    const over = smooth(phase([0.35, 0.55]));
    const close = smooth(phase([0.75, 1]));
    // Beside the base at the current folded width, not the flat sheet's:
    // at flat-sheet distance the folded lid sat half a metre away and the
    // camera framed mostly empty table.
    const baseNow = foldedBounds(base.panels, phase([0, 0.4]), none);
    const lidNowWidth = foldedBounds(lid.panels, phase([0, 0.4]), none);
    const beside = -((baseNow.max.x - baseNow.min.x) / 2 + 20 + (lidNowWidth.max.x - lidNowWidth.min.x) / 2);
    const x = lerp(Math.max(left, beside), 0, over);
    const under = lerp(board, rim + LID_LIFT_EXTRA, over);
    const closedUnder = rim + board - lidSize.y;
    const y = lerp(under, closedUnder, close);
    // The lid's underside datum is its folded depth, so while it is still
    // flat or folding beside the base it floated a lid-depth over the
    // table. Rest its current lowest point on the same datum instead.
    const lidFold = phase([0, 0.4]);
    const lidNow = foldedBounds(lid.panels, lidFold, none);
    // The lid sheet folds down from its cap, so its pentagon lands turned
    // half a turn against the base's (flat wall to the front where the base
    // has a corner, corners poking through the base walls). Yaw it round so
    // wall meets wall; it travels in already turned, beside the base.
    const yaw = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);
    const turned = middle.clone().applyQuaternion(yaw);
    return [
        { key: 'base', ...surface, result: base, fold: phase([0, 0.4]), orientation: none, position: basePos },
        { key: 'lid', ...surface, result: lid, fold: lidFold, orientation: yaw, position: [x - turned.x, y - lidNow.min.y, -turned.z] },
    ];
}

function lidOverBaseAssembly(result: DielineResult, p: number, board: number, steps: LidSteps, onRim: number, lidSide: 1 | -1 = -1): AssemblyPiece[] {
    const none = new Quaternion();
    const axis = new Vector3(0, 0, 1);
    const surface = result.combinedSheet ? { surface: 'main' } : {};
    const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
    const smooth = (t: number) => t * t * (3 - 2 * t);
    const phase = ([a, b]: Step) => clamp01((p - a) / (b - a));
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
    const stands = steps.stand[1] > steps.stand[0];

    const base = sheetPart(result, 'base');
    const lid = sheetPart(result, 'lid');
    const basePos = centred(base, none, board);
    const baseBox = foldedBounds(base.panels, 1, none);
    const rim = basePos[1] + baseBox.max.y;

    const flatLid = foldedBounds(lid.panels, 0, none);
    const flatBase = foldedBounds(base.panels, 0, none);
    const lidBox = foldedBounds(lid.panels, 1, none);
    const size = lidBox.getSize(new Vector3());
    const middle = lidBox.getCenter(new Vector3());

    /** Where the folded lid's middle is: beside the base's sheet, then over the base and on it. */
    const baseWidth = flatBase.max.x - flatBase.min.x;
    const lidWidth = flatLid.max.x - flatLid.min.x;
    const gap = result.previewTemplate === 160024 ? result.overallSize.width - baseWidth - lidWidth : 20;
    const left = lidSide * (baseWidth / 2 + gap + lidWidth / 2);
    const closed = rim + onRim - size.y / 2;

    const over = phase(steps.over);
    const close = smooth(phase(steps.close));
    const tilt = stands ? (Math.PI / 2) * (smooth(phase(steps.stand)) + smooth(over)) : Math.PI * smooth(over);
    const half = (size.x * Math.sin(tilt) + size.y * Math.abs(Math.cos(tilt))) / 2;
    // Its lowest point: on the table while it stands up, then over the base's walls before it is across.
    const under = lerp(board, rim + LID_LIFT_EXTRA, smooth(clamp01(over * 1.8)));
    const x = lerp(left, 0, smooth(over));
    const y = lerp(under + half, closed, close);
    const turn = new Quaternion().setFromAxisAngle(axis, lidSide * tilt);
    const offset = middle.clone().applyQuaternion(turn);

    return [
        { key: 'base', ...surface, result: base, fold: phase(steps.baseFold), orientation: none, position: basePos },
        { key: 'lid', ...surface, result: lid, fold: phase(steps.lidFold), orientation: turn, position: [x - offset.x, y - offset.y, -offset.z] },
    ];
}

/** Folding drawer box: slider share for folding the drawer, the sleeve, and sliding the sleeve on. */
export const DRAWER_STEPS = { trayEnd: 0.62, sleeveFold: [0.3, 0.66], slide: [0.68, 1] } as const;

/**
 * Folding drawer box, like the reference video: the drawer folds up first (walls and corner
 * gussets, then the inner walls front, ends, back) while the sleeve folds into a tube beside it on
 * the right; then the sleeve slides along the length over the drawer until it covers it.
 */
/** Clip a sheet polygon to the half-plane a*x + b*y <= c (for 3D-only panel splits). */
function clipHalfPlane(polygon: Pt[], a: number, b: number, c: number): Pt[] {
    const out: Pt[] = [];
    for (let i = 0; i < polygon.length; i++) {
        const cur = polygon[i];
        const prev = polygon[(i + polygon.length - 1) % polygon.length];
        const dCur = a * cur.x + b * cur.y - c;
        const dPrev = a * prev.x + b * prev.y - c;
        if ((dCur <= 0) !== (dPrev <= 0)) {
            const t = dPrev / (dPrev - dCur);
            out.push({ x: prev.x + (cur.x - prev.x) * t, y: prev.y + (cur.y - prev.y) * t });
        }
        if (dCur <= 0) out.push(cur);
    }
    return out;
}

/**
 * 157080 Packaging Renovate: main flip-lid blank folds into the box and the
 * separate sleeve strip folds into a tube whose axis runs along the box
 * length, wrapping the closed box. Progress folds both pieces; the sleeve
 * slides in along +x as it closes instead of the generic drawer slide.
 *
 * Closed form (Pacdora 3D, checked 2026-12-23): a horizontal long prism,
 * 150 x 60 x 60 at factory size, sleeve flush at one end covering the
 * majority of the length, a short exposed end with diagonal flap seams,
 * and the lid's oval holes concealed under the sleeve / on the back face.
 * The flat blank's wing gussets and the lid's extra length cannot fold as
 * single rigid plates (the wing would stick a full wall-depth past the
 * front, the lid a quarter-depth below the base), so for 3D only those
 * panels are split on their existing creases: the wing tail folds back
 * flat over the end face along the horizontal gusset crease (its diagonal
 * edge is the exposed end's diagonal seam), the wing's outer strip turns
 * over the top, and the lid length beyond the front wall tucks under the
 * base. The 2D dieline is untouched.
 */
function renovateAssembly(result: DielineResult, p: number, board: number): AssemblyPiece[] {
    const surface = result.combinedSheet ? { surface: 'main' } : {};
    const trayPart = cachedPart(result, 'tray');
    const sleeve = cachedPart(result, 'sleeve');
    // Yaw half a turn so the plain front wall faces the camera and the
    // oval-holed lid face is at the back, under the sleeve, as on Pacdora.
    const orientation = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);

    const front = trayPart.panels.find((panel) => panel.id === 'wall-front');
    const frontH = front ? bounds([front.polygon]).height : 60;
    const lidPanel = trayPart.panels.find((panel) => panel.id === 'lid');
    const lidBounds = lidPanel ? bounds([lidPanel.polygon]) : null;
    // Sheet y where the lid has covered the front wall; beyond it tucks under.
    const lidSplitY = lidBounds ? lidBounds.maxY - frontH : 0;
    const lidTucks = !!lidBounds && lidSplitY > lidBounds.minY + 0.01;

    const panels: Panel[] = [];
    for (const panel of trayPart.panels) {
        const textureBounds = panel.textureBounds ?? bounds([panel.polygon]);
        if (panel.id === 'wing-left' || panel.id === 'wing-right') {
            const gusset = panel.creases?.find((crease) => Math.abs(crease.a.y - crease.b.y) < 0.01);
            const splitY = gusset ? gusset.a.y : panel.hinge!.b.y;
            const edgeX = panel.hinge!.a.x;
            const dir = bounds([panel.polygon]).minX + bounds([panel.polygon]).width / 2 > edgeX ? 1 : -1;
            const stripX = edgeX + dir * frontH;
            const main = clipHalfPlane(panel.polygon, 0, 1, splitY);
            const core = clipHalfPlane(main, dir, 0, dir * stripX);
            const strip = clipHalfPlane(main, -dir, 0, -dir * stripX);
            const tail = clipHalfPlane(panel.polygon, 0, -1, -splitY);
            panels.push({ ...panel, polygon: core, textureBounds, creases: undefined });
            if (strip.length >= 3) {
                const stripBounds = bounds([strip]);
                panels.push({
                    ...panel, id: `${panel.id}-top`, name: `${panel.name} top strip`,
                    polygon: strip, textureBounds, creases: undefined, slits: undefined,
                    parentId: panel.id, foldAngle: 90, foldStage: [0.4, 0.7],
                    // The strip folds OVER the top face: its raw plane is the
                    // top wall's plane, so one layer against its inside
                    // normal puts its inside cap on the top wall's outside
                    // cap. The automatic layer buried it under the top wall.
                    stackLayer: -1,
                    hinge: { a: { x: stripX, y: stripBounds.minY }, b: { x: stripX, y: stripBounds.maxY } },
                });
            }
            if (tail.length >= 3) {
                const tailBounds = bounds([tail]);
                panels.push({
                    ...panel, id: `${panel.id}-tail`, name: `${panel.name} gusset tail`,
                    polygon: tail, textureBounds, creases: undefined, slits: undefined,
                    parentId: panel.id, foldAngle: 180, foldStage: [0.35, 0.65],
                    // The gusset tail folds back OVER the end face, diagonal
                    // edge out: raw, its board lies inside the wing core's
                    // board and the diagonal seam never shows. Two layers
                    // along its (outward) inside normal put its outside cap
                    // against the core's outside cap, at any board thickness.
                    stackLayer: 2,
                    hinge: { a: { x: tailBounds.minX, y: splitY }, b: { x: tailBounds.maxX, y: splitY } },
                });
            }
        } else if (panel.id === 'lid' && lidTucks) {
            const main = clipHalfPlane(panel.polygon, 0, -1, -lidSplitY);
            const lower = clipHalfPlane(panel.polygon, 0, 1, lidSplitY);
            // An oval hole crosses the tuck line by a fraction of a mm; clip
            // each hole to its piece so neither piece carries a hole edge
            // past its own outline.
            const clippedHoles = (a: number, b: number, c: number) => panel.holes
                ?.map((hole) => clipHalfPlane(hole, a, b, c))
                .filter((hole) => hole.length >= 3);
            // Pacdora live (2026-12-25): closed, the oval holes are
            // concealed. One stack layer in puts the lid's outer cap a
            // board inside the front wall's inner cap (raw, the caps
            // touch and the exposed third oval can show through), so the
            // wall and sleeve hide every hole at any board thickness.
            panels.push({
                ...panel, polygon: main, textureBounds, stackLayer: 1,
                holes: clippedHoles(0, -1, -lidSplitY),
            });
            panels.push({
                ...panel, id: 'lid-lower', name: 'Lid tuck-under', polygon: lower, textureBounds,
                stackLayer: 1,
                holes: clippedHoles(0, 1, lidSplitY),
                parentId: 'lid', foldAngle: 90, foldStage: [0.8, 1],
                hinge: { a: { x: lidBounds!.minX, y: lidSplitY }, b: { x: lidBounds!.maxX, y: lidSplitY } },
            });
        } else if ((panel.id === 'lid-flap-left' || panel.id === 'lid-flap-right') && lidTucks) {
            const edgeX = panel.hinge!.a.x;
            const upper = clipHalfPlane(panel.polygon, 0, -1, -lidSplitY);
            const lower = clipHalfPlane(panel.polygon, 0, 1, lidSplitY);
            if (upper.length >= 3) {
                panels.push({
                    ...panel, polygon: upper, textureBounds, creases: undefined,
                    hinge: { a: { x: edgeX, y: lidSplitY }, b: { x: edgeX, y: lidBounds!.maxY } },
                });
            }
            if (lower.length >= 3) {
                panels.push({
                    ...panel, id: `${panel.id}-lower`, polygon: lower, textureBounds, creases: undefined,
                    parentId: 'lid-lower',
                    hinge: { a: { x: edgeX, y: lidBounds!.minY }, b: { x: edgeX, y: lidSplitY } },
                });
            }
        } else if (panel.id === 'tip-flap' && lidTucks) {
            panels.push({ ...panel, parentId: 'lid-lower' });
        } else {
            panels.push(panel);
        }
    }
    const tray = { ...trayPart, panels };

    const trayPos = centred(tray, orientation, board);
    const sleevePos = centred(sleeve, orientation, board);
    // Align the sleeve tube centre with the folded box centre (y/z), so the
    // band wraps the box body rather than sitting on the floor beside it.
    const trayBox = foldedBounds(tray.panels, 1, orientation);
    const sleeveBox = foldedBounds(sleeve.panels, 1, orientation);
    const trayCentre = trayBox.getCenter(new Vector3());
    const sleeveCentre = sleeveBox.getCenter(new Vector3());
    sleevePos[1] += (trayPos[1] + trayCentre.y) - (sleevePos[1] + sleeveCentre.y);
    sleevePos[2] += (trayPos[2] + trayCentre.z) - (sleevePos[2] + sleeveCentre.z);
    const trayLength = trayBox.max.x - trayBox.min.x;
    const sleeveBand = sleeveBox.max.x - sleeveBox.min.x;
    // Flush with the left end, covering the majority of the length; the
    // exposed remainder is the short end with the diagonal flap seams.
    // (Flush with the tray end plane: the sleeve edge then exactly covers
    // the first two oval holes; the gusset tail over the end face sits
    // proud of the sleeve edge by its board, as an end cap.)
    sleevePos[0] -= Math.max(0, (trayLength - sleeveBand) / 2);
    // The sleeve tube is a little larger than the box cross-section, so
    // centred on the box it would dip below the floor; rest the whole
    // assembly on the sleeve instead, lifting the box inside it.
    const lift = board - (sleevePos[1] + sleeveBox.min.y);
    if (lift > 0) {
        trayPos[1] += lift;
        sleevePos[1] += lift;
    }
    const slide = (1 - p) * (trayLength / 2 + sleeveBand / 2 + 30);
    // Mid-fold the gusset tails and tuck-under swing below the closed
    // footprint; rest the whole assembly on the floor throughout.
    const currentMinY = Math.min(
        foldedBounds(tray.panels, p, orientation).min.y + trayPos[1],
        foldedBounds(sleeve.panels, p, orientation).min.y + sleevePos[1],
    );
    if (currentMinY < board) {
        trayPos[1] += board - currentMinY;
        sleevePos[1] += board - currentMinY;
    }
    return [
        { key: 'tray', ...surface, result: tray, fold: p, orientation, position: trayPos },
        { key: 'sleeve', ...surface, result: sleeve, fold: p, orientation, position: [sleevePos[0] + slide, sleevePos[1], sleevePos[2]] },
    ];
}

function foldingDrawerAssembly(result: DielineResult, p: number, board: number): AssemblyPiece[] {
    const none = new Quaternion();
    const surface = result.combinedSheet ? { surface: 'main' } : {};
    const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
    const smooth = (t: number) => t * t * (3 - 2 * t);
    const phase = ([a, b]: readonly [number, number]) => smooth(clamp01((p - a) / (b - a)));

    const tray = sheetPart(result, 'drawer');
    const sleeve = sheetPart(result, 'sleeve');
    // Inside the sleeve the drawer stands on the sleeve's floor board.
    const trayPos = centred(tray, none, 2 * board + 0.3);
    const sleevePos = centred(sleeve, none, board);
    // Beside the flat drawer, clear of it, until it slides on.
    const flatTray = foldedBounds(tray.panels, 0, none);
    const tube = foldedBounds(sleeve.panels, 1, none);
    const trayWidth = flatTray.max.x - flatTray.min.x;
    const sleeveWidth = tube.max.x - tube.min.x;
    const measured = result.previewTemplate === 128022;
    // 128022 has the sleeve on the right in sheet coordinates (negative
    // world X). At the start both pieces lie in the same plane. Align the
    // top of the flat sleeve with the tray floor, then slide when folded.
    const aside = measured ? (trayWidth + sleeveWidth) / 2 - result.overallSize.width
        : trayWidth / 2 + 40 + sleeveWidth / 2;
    if (measured) {
        trayPos[1] = board + (trayPos[1] - board) * smooth(clamp01(p / DRAWER_STEPS.trayEnd));
        sleevePos[2] = trayPos[2] + (sleevePos[2] - trayPos[2]) * phase(DRAWER_STEPS.sleeveFold);
    }
    const slide = (1 - phase(DRAWER_STEPS.slide)) * aside;
    return [
        { key: 'drawer', ...surface, result: tray, fold: clamp01(p / DRAWER_STEPS.trayEnd), orientation: none, position: trayPos },
        { key: 'sleeve', ...surface, result: sleeve, fold: phase(DRAWER_STEPS.sleeveFold), orientation: none, position: [sleevePos[0] + slide, sleevePos[1], sleevePos[2]] },
    ];
}

/**
 * Long sleeve drawer (360210): two rigid tubes closed at opposite ends. The
 * sleeve (274 long at defaults) stays put; the drawer (304) slides out of its
 * open mouth, leaving 30 mm showing when shut. Sheet x runs against world x,
 * so the sleeve's closed end (sheet left) faces +x and the drawer pulls -x.
 * Only the wrapping-paper sheets fold in 3D; the greyboard sheets are the
 * cutting list, as on the rigid drawer.
 */
function longSleeveDrawerAssembly(result: DielineResult, p: number, board: number): AssemblyPiece[] {
    const none = new Quaternion();
    const surface = result.combinedSheet ? { surface: 'main' } : {};
    const sleeve = sheetPart(result, 'sleeve');
    const drawer = sheetPart(result, 'drawer');
    const sleeveBox = foldedBounds(sleeve.panels, 1, none);
    const drawerBox = foldedBounds(drawer.panels, 1, none);
    const sleevePos = centred(sleeve, none, board);
    const drawerPos = centred(drawer, none, board);
    // Shut: the drawer's closed end is flush with the sleeve's closed end
    // (+x), so the exposed pull is the length difference. Open: slide -x
    // until most of the drawer is clear of the mouth.
    const flush = (sleeveBox.max.x + sleevePos[0]) - (drawerBox.max.x + drawerPos[0]);
    const travel = Math.max(0, (drawerBox.max.x - drawerBox.min.x) * 0.78);
    // Pacdora live (2026-12-25): mid-slider the drawer is half out. Ease
    // the slide out slightly so half travel shows half the drawer, while
    // the open and shut ends stay where they were.
    const slide = flush - Math.pow(1 - p, 0.9) * travel;
    return [
        { key: 'sleeve', ...surface, result: sleeve, skin: 'inside', fold: 1, orientation: none, position: sleevePos },
        {
            // Raised one board: the drawer's underside rests on the sleeve's
            // inner floor, not coplanar with the sleeve's own underside
            // (which clipped the drawer through the sleeve floor board).
            key: 'drawer', ...surface, result: drawer, skin: 'inside', fold: 1, orientation: none,
            position: [drawerPos[0] + slide, drawerPos[1] + board, drawerPos[2]],
        },
    ];
}

/**
 * Rigid drawer: the sleeve has a closed far end and an open drawer-entry mouth; the tray meets
 * its lip when closed and slides fully clear through that mouth as the box opens.
 */
function drawerAssembly(result: DielineResult, p: number, board: number): AssemblyPiece[] {
    const none = new Quaternion();
    const surface = result.combinedSheet ? { surface: 'main' } : {};
    const clearance = 0.3;
    const drawerSheet = sheetPart(result, 'drawer');
    const drawerFaces = drawerSheet.panels.filter((panel) =>
        panel.id === 'drawer-base' || /^drawer-(top|bottom|left|right)-wall$/.test(panel.id),
    );
    const drawerBox = foldedBounds(drawerFaces, 1);
    const openingWidth = drawerBox.max.z - drawerBox.min.z + 2 * clearance;
    const sideHeight = drawerBox.max.y - drawerBox.min.y + 2 * clearance;
    const sleeveSheet = sheetPart(result, 'sleeve');
    const drawerLength = drawerBox.max.x - drawerBox.min.x;
    const endBlank = cachedPart(result, 'sleeve-board').panels.find((panel) => panel.id === 'sboard-end');
    // The closed drawer is recessed by a board at the mouth. Leave space
    // for the end board too, otherwise the tray crosses it on thick stocks.
    const minLength = endBlank ? drawerLength + 2 * board + clearance : 0;
    // Folded wrap returns lie against the sleeve faces and should not protrude as plates.
    // Fit the preview opening around the folded tray. Keep the original sheet
    // coordinates for artwork and leave the drawer's shared flap hinges intact.
    const faces = sleeveSheet.panels.filter((panel) => /^sleeve-face-[1-4]$/.test(panel.id));
    const origin = bounds([faces.find((panel) => panel.id === 'sleeve-face-1')!.polygon]).minY;
    const offsets = [0, openingWidth, openingWidth + sideHeight, 2 * openingWidth + sideHeight];
    const sleeveFaces = faces.map((panel) => {
        const index = Number(panel.id.slice(-1)) - 1;
        const b = bounds([panel.polygon]);
        const height = index % 2 === 0 ? openingWidth : sideHeight;
        const fit = (point: Pt): Pt => ({
            x: b.minX + (point.x - b.minX) * Math.max(b.width, minLength) / b.width,
            y: origin + offsets[index] + (point.y - b.minY) * height / b.height,
        });
        return { ...panel, textureBounds: b, polygon: panel.polygon.map(fit),
            hinge: panel.hinge && { a: fit(panel.hinge.a), b: fit(panel.hinge.b) } };
    });
    const sleeve = { ...sleeveSheet, panels: sleeveFaces.map((panel) => {
        if (panel.id === 'sleeve-face-1' || panel.id === 'sleeve-face-3') {
            const b = bounds([panel.polygon]);
            // Cover the outside edges of both adjoining side boards, without
            // moving the hinge lines that control how the sleeve folds.
            return { ...panel, polygon: panel.polygon.map((point) => ({
                ...point,
                y: Math.abs(point.y - b.minY) < 0.01 ? point.y - board : Math.abs(point.y - b.maxY) < 0.01 ? point.y + board : point.y,
            })) };
        }
        if (panel.id !== 'sleeve-face-4' || !sideHeight) return panel;
        const b = bounds([panel.polygon]);
        // Extend the closing side over the thickness of the floor board so its
        // outside edge meets the adjacent face rather than leaving a long slit.
        return { ...panel, polygon: panel.polygon.map((point) => ({ ...point, y: b.minY + (point.y - b.minY) * (sideHeight + board) / b.height })) };
    }) };
    const sleeveWithBack = (() => {
        const floor = sleeve.panels.find((panel) => panel.id === 'sleeve-face-1');
        const side = sleeve.panels.find((panel) => panel.id === 'sleeve-face-2');
        if (!endBlank || !floor || !side) return sleeve;

        // Close the far end, leaving the near end as the drawer-entry mouth.
        // The end panel spans the original fold lines, not the outer seam overlaps.
        const originalFloor = sleeveFaces.find((panel) => panel.id === 'sleeve-face-1')!;
        const floorBox = bounds([originalFloor.polygon]);
        const sideBox = bounds([side.polygon]);
        const endX = floorBox.minX;
        const endY = floorBox.minY;
        const endHeight = sideBox.height;
        const endPanel: Panel = {
            ...endBlank,
            id: 'sleeve-back',
            name: 'Sleeve Back End',
            faceOf: endBlank.id,
            reverseTextureSides: true,
            textureBounds: bounds([(result.panels.find((panel) => panel.id === endBlank.id) ?? endBlank).polygon]),
            part: 'sleeve',
            polygon: [
                { x: endX, y: endY }, { x: endX + endHeight, y: endY },
                { x: endX + endHeight, y: floorBox.maxY }, { x: endX, y: floorBox.maxY },
            ],
            parentId: floor.id,
            hinge: { a: { x: endX, y: endY }, b: { x: endX, y: floorBox.maxY } },
            foldAngle: 90,
        };
        return { ...sleeve, panels: [...sleeve.panels, endPanel] };
    })();
    const returns = drawerSheet.panels
        .filter((panel) => panel.id.startsWith('drawer-flap-') || /^drawer-(top|bottom|left|right)-(gap|tab|tip)$/.test(panel.id))
        .map((panel) => ({
            ...panel,
            side: 'inside' as const,
            // The last crease turns back towards the floor, beneath the liner.
            foldAngle: panel.id.endsWith('-tip') ? -90 : panel.foldAngle,
        }));
    const panels = [...drawerFaces, ...returns];
    const tip = returns.find((panel) => panel.id === 'drawer-top-tip');
    const tipLevel = tip
        ? foldShape(panels, 1).place(tip.id, tip.polygon[0]).point.y - drawerBox.min.y
        : board;
    const drawer = { ...drawerSheet, panels: panels.map((panel) =>
        panel.id === 'drawer-base' ? { ...panel, wrapFloorDepth: tipLevel } : panel,
    ) };
    // The sleeve's sheet is drawn to its inside: its boards lie outside the fold planes, the floor
    // at y 0..board. The drawer's floor board lies just above that, with its walls standing on it.
    // Use the floor crease as the datum, not the extended closing seam
    // which already reaches one board below that crease.
    const sleevePos = centred({ ...sleeve, panels: sleeveFaces }, none, board);
    const floorPanel = sleeve.panels.find((panel) => panel.id === 'sleeve-face-1');
    const sleeveFloorY = floorPanel ? foldShape(sleeve.panels, 1).place(floorPanel.id, floorPanel.polygon[0]).point.y + sleevePos[1] : board;
    const drawerFloor = sleeveFloorY + clearance;
    const drawerPos = centred({ ...drawer, panels: drawerFaces }, none, drawerFloor);
    const sleeveBounds = foldedBounds(sleeveWithBack.panels, 1);
    // Align the tray's entry wall with the sleeve mouth when closed, then slide it out through
    // that same end. Open, the tray stays engaged in the sleeve like Pacdora's render instead
    // of floating clear of it (g60 3D audit).
    const sleeveMouth = sleeveBounds.min.x + sleevePos[0];
    const drawerEntry = drawerBox.min.x + drawerPos[0];
    // Recess the closed drawer by one board thickness so the sleeve rim is visible.
    const closedOffsetX = sleeveMouth - drawerEntry + board;
    const openTravel = drawerLength * 0.72;
    // Pacdora live (36201105): at mid travel the drawer is already half out,
    // so its slide eases out instead of moving linearly with the slider.
    const slideShare = result.drawerOpensRight ? 1 - Math.pow(p, 1.7) : 1 - p;
    const slide = -slideShare * openTravel;
    const pieces: AssemblyPiece[] = [
        { key: 'sleeve', ...surface, result: sleeveWithBack, skin: 'inside', fold: 1, orientation: none, position: sleevePos },
        {
            key: 'drawer',
            ...surface,
            result: drawer,
            skin: 'standing',
            fold: 1,
            orientation: none,
            position: [drawerPos[0] + closedOffsetX + slide, drawerPos[1], drawerPos[2]],
        },
    ];
    if (result.parts?.includes('liner')) {
        const liner = sheetPart(result, 'liner');
        const linerPos = centred(liner, none, drawerFloor + tipLevel + 0.03);
        pieces.push({
            key: 'liner',
            ...surface,
            result: liner,
            skin: 'lining',
            fold: 1,
            orientation: none,
            position: [linerPos[0] + closedOffsetX + slide, linerPos[1], linerPos[2]],
        });
    }
    // The 362011 reference opens to the right in the front view. Turn the
    // complete assembly so the tray still slides through the open end of
    // the sleeve and the printed faces retain their handedness.
    if (result.drawerOpensRight) {
        const turn = new Quaternion(0, 1, 0, 0);
        return pieces.map(piece => ({
            ...piece,
            orientation: turn.clone().multiply(piece.orientation),
            position: [-piece.position[0], piece.position[1], -piece.position[2]],
        }));
    }
    return pieces;
}

/**
 * Pacdora 36021001 Drawer Gift Box: six rigid pieces. The case tube stands
 * still with its end board and wrap flap closing the +X end; the drawer
 * tube, front board and wrap slide out of the -X mouth. Closed, the drawer
 * back sits a board inside the case end and its front stands proud of the
 * mouth by the length the case is shorter than the drawer. The slider
 * moves the drawer only (1 = closed, 0 = open).
 */
function drawerGift36021001Assembly(result: DielineResult, p: number, board: number): AssemblyPiece[] {
    const surface = result.combinedSheet ? { surface: 'main' } : {};
    // Sheet tubes fold with the width up and the depth across; turn them so
    // the depth is the height.
    const tubeTurn = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
    const part = (key: string) => sheetPart(result, key);
    const caseBoard = part('case-board');
    const drawerBoard = part('drawer-board');
    const caseDepth = bounds(caseBoard.panels.map((panel) => panel.polygon)).width;
    const length = bounds(drawerBoard.panels.map((panel) => panel.polygon)).width;
    // The case wrap's underside rests on the ground (its board sits a wrap
    // thickness inside it); centring on the board floated the box ~2 mm.
    const caseWrapBox = foldedBounds(part('case').panels, 1, tubeTurn);
    const centreY = (caseWrapBox.max.y - caseWrapBox.min.y) / 2;
    const drawerCentreX = caseDepth / 2 - board - length / 2;
    // Pacdora live (2026-12-25): mid-slider the drawer is already slid
    // out; it only slides back in over the last part of the travel.
    const slide = -(1 - smoothStep([0.65, 1], p)) * Math.max(0, length - 40);

    // Place a piece by the centre of one reference panel (the tube's second
    // face), so wrap flaps hanging past the tube end do not shift the tube.
    const placed = (key: string, orientation: Quaternion, centreX: number, referenceId?: string): AssemblyPiece => {
        const whole = part(key);
        // The wrap's seam turn-in overlaps the front face in its own plane and
        // its side flaps lie under the end-cover flap: both are glued out of
        // sight, and drawing them coplanar striped the front and end faces.
        const piece = key === 'case' || key === 'drawer'
            ? { ...whole, panels: whole.panels.filter((panel) => !/-(turnin|side-flap-\d+)$/.test(panel.id)) }
            : whole;
        const box = foldedBounds(piece.panels, 1, orientation);
        const centre = box.getCenter(new Vector3());
        let referenceX = centre.x;
        if (referenceId) {
            const panel = piece.panels.find((q) => q.id === referenceId)!;
            const b = bounds([panel.polygon]);
            referenceX = foldShape(piece.panels, 1)
                .place(referenceId, { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 })
                .point.applyQuaternion(orientation).x;
        }
        return {
            key,
            ...surface,
            result: piece,
            ...(key === 'case' || key === 'drawer' ? { skin: 'outside' as const } : {}),
            fold: 1,
            orientation,
            position: [centreX - referenceX, centreY - centre.y, -centre.z],
        };
    };

    // Only the two wraps are drawn: the board tubes and end boards lie
    // wholly inside them, and their finger-joint teeth striped through the
    // wrap at the seam corner and end faces.
    return [
        placed('case', tubeTurn, 0, 'case-face-2'),
        placed('drawer', tubeTurn, drawerCentreX + slide, 'drawer-face-2'),
    ];
}

/**
 * Shoulder & neck box: the base stands on the ground, the two L-shaped neck boards stand on its
 * floor (one turned 180° so together they close a rectangle) and rise above it, and the lid rests
 * on the neck's top edge, leaving a band of neck showing. Opening lifts the lid.
 */
/**
 * Rigid lid & base (Pacdora 366010), always put together: the base stands on the ground and the
 * full-depth lid, turned over, comes down over it until its top lies on the base's walls. Open (0)
 * the lid is lifted clear above it.
 */
function lidBaseAssembly(result: DielineResult, p: number, board: number, holdLift = false): AssemblyPiece[] {
    const none = new Quaternion();
    const surface = result.combinedSheet ? { surface: 'main' } : {};
    const base = sheetPart(result, 'base');
    const basePos = centred(base, none, 0);
    const baseTop = basePos[1] + foldedBounds(base.panels, 1, none).max.y;

    const lid = sheetPart(result, 'lid');
    const flip = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI);
    const lidBox = foldedBounds(lid.panels, 1, flip);
    const c = lidBox.getCenter(new Vector3());
    // 36601009 / 36601008 Pacdora live: mid-slider the lid is still lifted
    // clear above the base; it only descends in the last part of the travel.
    const lift = (holdLift ? 1 - smoothStep([0.65, 1], p) : 1 - p) * (lidBox.max.y - lidBox.min.y + LID_LIFT_EXTRA);
    // Both sheets' fold lines are their trays' outsides: the lid's top board lies on the base's walls.
    const lidY = baseTop + board - lidBox.max.y + lift;
    return [
        { key: 'base', ...surface, result: base, skin: 'outside', fold: 1, orientation: none, position: basePos },
        { key: 'lid', ...surface, result: lid, skin: 'outside', fold: 1, orientation: flip, position: [-c.x, lidY, -c.z] },
    ];
}

function shoulderAssembly(result: DielineResult, p: number, board: number): AssemblyPiece[] {
    const none = new Quaternion();
    const part = (key: string) => sheetPart(result, key);
    const surface = result.combinedSheet ? { surface: 'main' } : {};
    const base = part('base');
    const basePos = centred(base, none, 0);
    const baseTop = basePos[1] + foldedBounds(base.panels, 1, none).max.y;
    const pieces: AssemblyPiece[] = [{ key: 'base', ...surface, result: base, skin: 'outside', fold: 1, orientation: none, position: basePos }];
    // Pacdora 36018007 live (2026-12-25): closed, the chamfered interior
    // frame shows as a band between base and lid — the lid does not come
    // down to meet the base top, although the frame board (depth + band)
    // is shorter than base + band + lid depth on the dieline.
    const deepSquare = result.previewTemplate === 36018007;

    // The neck wraps are drawn with their turn-ins at the top of the sheet: stand them up with that
    // edge on top (sheet -y up), on the base floor (its inner face at y = board).
    const upright = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
    const turned = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI).multiply(upright);
    let neckTop = board;
    for (const [key, orientation] of [
        ['a', upright],
        ['b', turned],
    ] as const) {
        const piece = part(`sleeve-${key}`);
        const position = centred(piece, orientation, board);
        neckTop = Math.max(neckTop, position[1] + foldedBounds(piece.panels, 1, orientation).max.y);
        pieces.push({
            key: `sleeve-${key}`, ...surface,
            result: deepSquare ? chamferedFrame(piece, board) : piece,
            skin: 'outside', fold: 1, orientation, position,
        });
    }

    const lid = part('lid');
    const flip = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI);
    const lidBox = foldedBounds(lid.panels, 1, flip);
    const c = lidBox.getCenter(new Vector3());
    const lift = (1 - p) * (lidBox.max.y - lidBox.min.y + LID_LIFT_EXTRA);
    // The lid's board lies on the neck. Both trays' papers are cut a little higher than their
    // boards; raising the lid by that too keeps the band of neck between them true to size.
    // 36018007 instead seats with its rim a neck band above the base top:
    // the band is the frame height (neck top less the floor board it stands
    // on) over the base depth (base top less the wrap's wall allowance).
    const lidY = deepSquare
        ? baseTop + (neckTop - board) - (baseTop - SHOULDER_WRAP_WALL) - lidBox.min.y + lift
        : neckTop + board + 2 * SHOULDER_WRAP_WALL - lidBox.max.y + lift;
    pieces.push({ key: 'lid', ...surface, result: lid, skin: 'outside', fold: 1, orientation: flip, position: [-c.x, lidY, -c.z] });
    return pieces;
}

/**
 * 36018007's interior frame in 3D: its corners are chamfered (a board-thick
 * 45° face at each corner, as the V-grooved frame boards meet), where the
 * dieline wraps are square-cornered L pieces. Each wall is shortened by
 * one board at both ends and a diagonal panel bridges the corner — at the
 * L junction between the long and short walls, and at the long wall's free
 * end, where it meets the other piece's shortened short wall. The piece
 * keeps its original placement, so the shortened walls stay where they
 * were; only the corner faces are new. Turn-ins follow their walls.
 */
function chamferedFrame(piece: DielineResult, board: number): DielineResult {
    const long = piece.panels.find((panel) => panel.id.endsWith('-long') && !panel.parentId);
    const short = piece.panels.find((panel) => panel.id.endsWith('-short') && panel.parentId === long?.id);
    if (!long || !short) return piece;
    const prefix = long.id.slice(0, -'-long'.length);
    const lb = bounds([long.polygon]);
    const sb = bounds([short.polygon]);
    const [x0, x1, x2] = [lb.minX, lb.maxX, sb.maxX];
    const [y0, y1] = [lb.minY, lb.maxY];
    const c = board;
    const w = c * Math.SQRT2;
    // The short wall and everything past the junction shift left by the
    // chamfer strip less the two board lengths it replaces.
    const shift = w - 2 * c;
    const turninTop = Math.min(...piece.panels
        .filter((panel) => panel.id.startsWith(`${prefix}-turnin-`))
        .flatMap((panel) => panel.polygon.map((q) => q.y)));
    const clampX = (panel: Panel, lo: number, hi: number, dx = 0): Panel => ({
        ...panel,
        polygon: panel.polygon.map((q) => ({ x: Math.min(hi, Math.max(lo, q.x + dx)), y: q.y })),
        ...(panel.hinge ? { hinge: { a: { x: panel.hinge.a.x + dx, y: panel.hinge.a.y }, b: { x: panel.hinge.b.x + dx, y: panel.hinge.b.y } } } : {}),
        ...(panel.creases ? { creases: panel.creases.map((s) => ({ a: { x: Math.min(hi, Math.max(lo, s.a.x + dx)), y: s.a.y }, b: { x: Math.min(hi, Math.max(lo, s.b.x + dx)), y: s.b.y } })) } : {}),
        ...(panel.slits ? { slits: panel.slits.map((s) => ({ a: { x: s.a.x + dx, y: s.a.y }, b: { x: s.b.x + dx, y: s.b.y } })) } : {}),
    });
    const shiftX = (panel: Panel, dx: number): Panel => clampX(panel, -Infinity, Infinity, dx);
    const wall = (id: string, name: string, xa: number, xb: number, parentId: string, hingeX: number, foldAngle: number): Panel => ({
        id, name, polygon: rect(xa, y0, xb - xa, y1 - y0),
        hinge: { a: { x: hingeX, y: y0 }, b: { x: hingeX, y: y1 } },
        parentId, foldAngle, side: 'outside', part: long.part,
    });
    const turnin = (id: string, name: string, xa: number, xb: number, parentId: string): Panel => ({
        id, name, polygon: rect(xa, turninTop, xb - xa, y0 - turninTop),
        hinge: { a: { x: xa, y: y0 }, b: { x: xb, y: y0 } },
        parentId, foldAngle: 180, side: 'inside', part: long.part,
    });

    const panels: Panel[] = [];
    for (const panel of piece.panels) {
        if (panel.id === long.id) {
            panels.push({ ...panel, polygon: rect(x0 + c, y0, x1 - x0 - 2 * c, y1 - y0) });
            // Butt corner at the long wall's free end, with its turn-in.
            panels.push(wall(`${prefix}-chamfer-end`, `${long.name} chamfer`, x0 + c - w, x0 + c, long.id, x0 + c, 45));
            panels.push(turnin(`${prefix}-turnin-chamfer-end`, `${long.name} chamfer turn-in`, x0 + c - w, x0 + c, `${prefix}-chamfer-end`));
            // L-junction corner between the long and short walls.
            panels.push(wall(`${prefix}-chamfer-corner`, `${short.name} chamfer`, x1 - c, x1 - c + w, long.id, x1 - c, 45));
            panels.push(turnin(`${prefix}-turnin-chamfer-corner`, `${short.name} chamfer turn-in`, x1 - c, x1 - c + w, `${prefix}-chamfer-corner`));
        } else if (panel.id === short.id) {
            panels.push({
                ...panel,
                polygon: rect(x1 - c + w, y0, x2 - x1 - 2 * c, y1 - y0),
                hinge: { a: { x: x1 - c + w, y: y0 }, b: { x: x1 - c + w, y: y1 } },
                parentId: `${prefix}-chamfer-corner`,
                foldAngle: 45,
            });
        } else if (panel.id === `${prefix}-turnin-long`) {
            panels.push(clampX(panel, x0 + c, x1 - c));
        } else if (panel.id === `${prefix}-turnin-short`) {
            panels.push(clampX(panel, x1 - c + w, x2 - c + shift, shift));
        } else if (panel.id === `${prefix}-end-long`) {
            panels.push(shiftX(panel, c));
        } else if (panel.id === `${prefix}-end-short`) {
            panels.push(shiftX(panel, shift - c));
        } else {
            panels.push(panel);
        }
    }
    return { ...piece, panels };
}

/** Paper tube: slider share of each step, in the order a tube is made (see tubeAssembly). */
export const TUBE_STEPS = {
    roll: [0, 0.3],
    /** The lid, cut from the same tube, lifts off the body. */
    lidUp: [0.28, 0.42],
    baseCap: [0.32, 0.51],
    lidCap: [0.39, 0.6],
    curl: [0.6, 0.7],
    neck: [0.52, 0.86],
    lidDown: [0.87, 1],
} as const;

/**
 * Paper tube, put together the way it is made: the wraps roll up into the outer tube (lid and body
 * in one piece) and the inner tube; the lid lifts off the body; the two caps go in and the edges
 * curl in over them; the inner tube goes down into the body, where it stands out as the neck; the
 * lid closes over it. Open (0) the sheets stand side by side, print to the front.
 */
function tubeAssembly(result: DielineResult, p: number, board: number): AssemblyPiece[] {
    const surface = result.combinedSheet ? { surface: 'main' } : {};
    const smooth = (t: number) => t * t * (3 - 2 * t);
    const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
    const step = ([a, b]: readonly [number, number]) => clamp01((p - a) / (b - a));
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

    const lid = tubePiece(result, 'lid');
    const body = tubePiece(result, 'base');
    const neck = sheetPart(result, 'neck');
    const front = styleOrientation('rigid-tube');
    const roll = smooth(step(TUBE_STEPS.roll));
    const curl = smooth(step(TUBE_STEPS.curl));
    const fold = TUBE_ROLL[1] * roll + (TUBE_CURL[1] - TUBE_CURL[0]) * curl;

    // Upright, sheet y runs down: a line of the sheet is at (piece y − sheet y).
    const bodyBox = tubeBounds(body, fold);
    const middle = bodyBox.getCenter(new Vector3());
    const bodyY = -bodyBox.min.y;
    const bodyRoll = body.panels[0].roll!;
    const lidRoll = lid.panels[0].roll!;
    const seam = bodyY - bodyRoll.a.y;
    const base = bodyY - bodyRoll.b.y;

    const neckFlat = tubeBounds(neck, 0);
    const neckBox = tubeBounds(neck, fold);
    const neckHeight = neckBox.max.y - neckBox.min.y;
    const neckMiddle = neckBox.getCenter(new Vector3());
    const gap = neckHeight + 40;

    const raised = smooth(step(TUBE_STEPS.lidUp)) - smooth(step(TUBE_STEPS.lidDown));
    const lidY = seam + raised * gap + lidRoll.b.y;
    const lidTop = lidY - lidRoll.a.y;

    const pieces: AssemblyPiece[] = [
        { key: 'base', ...surface, result: body, fold, orientation: front, position: [-middle.x, bodyY, -middle.z] },
        { key: 'lid', ...surface, result: lid, fold, orientation: front, position: [-middle.x, lidY, -middle.z] },
    ];

    // Beside the outer tube's flat sheet: the neck's on the right, the caps on the left.
    const sheet = tubeBounds(body, 0);
    const half = (sheet.max.x - sheet.min.x) / 2;
    const space = 30;
    /** Up beside the tube first, then across over its opening. */
    const over = (t: number) => ({ up: smooth(clamp01(t / 0.6)), across: smooth(clamp01((t - 0.35) / 0.65)) });

    const recess = capRecess(body);
    for (const [key, isLid] of [
        ['base-cap', false],
        ['lid-cap', true],
    ] as const) {
        const cap = sheetPart(result, key);
        const t = step(isLid ? TUBE_STEPS.lidCap : TUBE_STEPS.baseCap);
        const go = over(clamp01(t / 0.65));
        const drop = smooth(clamp01((t - 0.65) / 0.35));
        // Print side to the front, then facing out of its end of the tube.
        const turn = ((isLid ? -1 : 1) * Math.PI * go.across) / 2;
        const orientation = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), turn).multiply(front);
        const centre = foldedBounds(cap.panels, 0, orientation).getCenter(new Vector3());
        const disc = tubeBounds(cap, 0);
        const radius = (disc.max.y - disc.min.y) / 2;
        // The disc's inside face: one board behind its outer one, which is set in by the recess.
        const inPlace = isLid ? lidTop - recess - board : base + recess + board;
        // The base cap goes first, so it waits above the lid's.
        const standing = radius + (isLid ? 0 : 2 * radius + 20);
        // Both go in between the raised lid and the body: the base cap down, the lid cap up.
        const mouth = isLid ? seam + raised * gap - 25 : seam + 25;
        const y = lerp(lerp(standing, mouth, go.up), inPlace, drop);
        const x = lerp(-(half + space + radius), 0, go.across);
        pieces.push({ key, ...surface, result: cap, fold: 1, orientation, position: [x - centre.x, y - centre.y, -centre.z] });
    }

    const t = step(TUBE_STEPS.neck);
    const go = over(clamp01(t / 0.6));
    const drop = smooth(clamp01((t - 0.6) / 0.4));
    const neckLane = half + space + (neckFlat.max.x - neckFlat.min.x) / 2;
    const neckFloor = lerp(lerp(0, seam + 20, go.up), base + recess + board, drop);
    pieces.push({
        key: 'neck',
        ...surface,
        result: neck,
        fold,
        orientation: front,
        position: [lerp(neckLane, 0, go.across) - neckMiddle.x, neckFloor - neckBox.min.y, -neckMiddle.z],
    });
    return pieces;
}

const tubeBoundsCache = new WeakMap<DielineResult, Map<number, Box3>>();

/** Bounds of an upright piece of a tube. Most of the slider only moves pieces, so each fold is measured once. */
function tubeBounds(piece: DielineResult, fold: number): Box3 {
    let byFold = tubeBoundsCache.get(piece);
    if (!byFold) {
        byFold = new Map();
        tubeBoundsCache.set(piece, byFold);
    }
    let box = byFold.get(fold);
    if (!box) {
        box = foldedBounds(piece.panels, fold, styleOrientation('rigid-tube'));
        byFold.set(fold, box);
    }
    return box;
}

/** How far a tube's caps are set in from the ends of its wall: what the curled strip leaves free. */
function capRecess(piece: DielineResult): number {
    const edge = piece.panels.find((panel) => panel.id.endsWith('-edge'))!;
    const ys = edge.polygon.map((q) => q.y);
    return Math.max(...ys) - Math.min(...ys) - Math.PI * edge.roll!.rim!.radius;
}

/** The lid or the body of the outer tube, which are printed on one sheet and cut apart once rolled. */
function tubePiece(result: DielineResult, half: 'lid' | 'base'): DielineResult {
    const key = `tube-${half}`;
    let byPart = inPlaceCache.get(result);
    if (!byPart) {
        byPart = new Map();
        inPlaceCache.set(result, byPart);
    }
    let piece = byPart.get(key);
    if (!piece) {
        piece = { ...result, panels: result.panels.filter((panel) => panel.id.startsWith(key)) };
        byPart.set(key, piece);
    }
    return piece;
}

/** A part of a rigid box. On a combined sheet it keeps its place on it, to be painted from the whole sheet. */
function sheetPart(result: DielineResult, part: string): DielineResult {
    return result.combinedSheet ? inPlacePart(result, part) : cachedPart(result, part);
}

const inPlaceCache = new WeakMap<DielineResult, Map<string, DielineResult>>();

// In 128022 each short-wall gusset extends 0.5 mm past its parent hinge.
// Rigidly rotating that tip drives it through the tray floor. Split the
// preview at the hinge end and let the tiny triangle turn with the long
// wall instead. The original panel faces, cuts and creases stay intact.
function sleeveGussets(panels: Panel[]) {
    const revised = new Map<string, Panel>();
    for (const panel of panels) {
        if (!panel.id.startsWith('gusset-') || !panel.hinge || panel.foldAngle !== 90) continue;
        const [, side, end] = panel.id.split('-');
        const other = panels.find(p => p.id === `gusset-${end}-${side}`)!;
        const [tip, far] = panel.polygon;
        const at = panel.hinge.a;
        const u = (at.x - tip.x) / (far.x - tip.x);
        const diagonal = { x: at.x, y: tip.y + u * (far.y - tip.y) };
        revised.set(panel.id, { ...panel, polygon: [at, diagonal, ...panel.polygon.slice(1)] });
        revised.set(other.id, { ...other, polygon: [...other.polygon, diagonal, at] });
    }
    return panels.map(p => revised.get(p.id) ?? p);
}

/** One part's panels where they lie on the whole sheet, so the whole sheet's texture fits them. */
function inPlacePart(result: DielineResult, part: string): DielineResult {
    let byPart = inPlaceCache.get(result);
    if (!byPart) {
        byPart = new Map();
        inPlaceCache.set(result, byPart);
    }
    let piece = byPart.get(part);
    if (!piece) {
        const panels = result.panels.filter((panel) => panel.part === part);
        piece = { ...result, panels: result.previewTemplate === 128022 && part === 'drawer' ? sleeveGussets(panels) : panels };
        byPart.set(part, piece);
    }
    return piece;
}

/**
 * 360101 has a three-sided tray wrap, a separate strip over the rear wall
 * and a cover liner. Retain each face's coordinates on the seven-piece
 * artwork sheet while fitting the paper around the assembled boards.
 */
function book360101Assembly(result: DielineResult, progress: number, board: number): AssemblyPiece[] {
    const source = new Map(result.panels.map(panel => [panel.id, panel]));
    const box = (id: string) => bounds([source.get(id)!.polygon]);
    const floor = box('base-board-floor');
    const L = floor.width;
    const W = floor.height;
    const H = box('base-board-front').height;
    const common = { fold: 1, surface: 'main' };
    const none = new Quaternion();
    const face = (id: string, x: number, y: number, w: number, h: number, name = id): Panel => ({
        id: name, name: source.get(id)!.name, part: source.get(id)!.part,
        polygon: rect(x, y, w, h), textureBounds: box(id), side: 'outside', foldAngle: 0,
    });
    const bend = (parentId: string, a: Pt, b: Pt, foldAngle = 90) => ({ parentId, hinge: { a, b }, foldAngle });
    const piece = (key: string, panels: Panel[]): DielineResult => ({ ...sheetPart(result, key), panels });

    // The wrap's horizontal direction runs around the tray. Stand the strip
    // upright so artwork on the left and right walls retains its orientation.
    const upright = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI)
        .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2));
    const walls: Panel[] = [
        face('base-front', 0, 0, L, H),
        { ...face('base-left', -W, 0, W, H), ...bend('base-front', { x: 0, y: 0 }, { x: 0, y: H }) },
        { ...face('base-right', L, 0, W, H), ...bend('base-front', { x: L, y: 0 }, { x: L, y: H }) },
        { ...face('base-board-floor', 0, H, L, W, 'base-bottom'), ...bend('base-front', { x: 0, y: H }, { x: L, y: H }) },
    ];
    for (const side of ['front', 'left', 'right']) {
        const wall = walls.find(p => p.id === 'base-' + side)!;
        const { minX, maxX, width } = bounds([wall.polygon]);
        const rim = 'base-rim-' + side;
        // The front return already covers both front corners.
        const start = minX + (side === 'right' ? board : 0);
        const end = maxX - (side === 'left' ? board : 0);
        walls.push(
            { ...face(rim, start, -board, end - start, board), side: 'inside', ...bend(wall.id, { x: start, y: 0 }, { x: end, y: 0 }) },
            { ...face('base-turnin-' + side, minX + board, -H, width - 2 * board, H - board),
                side: 'inside', ...bend(rim, { x: minX, y: -board }, { x: maxX, y: -board }) },
        );
    }
    const rearWidth = L - 2 * board;
    const rear: Panel[] = [
        face('back-strip', 0, 0, rearWidth, H - board),
        { ...face('back-strip-rim', 0, -board, rearWidth, board), side: 'inside',
            ...bend('back-strip', { x: 0, y: 0 }, { x: rearWidth, y: 0 }) },
        { ...face('back-strip-turnin', 0, -board - 20, rearWidth, 20), side: 'inside',
            ...bend('back-strip-rim', { x: 0, y: -board }, { x: rearWidth, y: -board }) },
    ];
    const liner = sheetPart(result, 'liner');
    const pieces: AssemblyPiece[] = [
        { ...common, key: 'base', result: piece('base', walls), skin: 'outside', orientation: upright, position: [-L / 2, board + H, W / 2] },
        { ...common, key: 'back-strip', result: piece('back-strip', rear), skin: 'outside',
            orientation: upright, position: [-L / 2 + board, board + H, -W / 2 + board] },
        { ...common, key: 'liner', result: liner, skin: 'lining', orientation: none, position: centred(liner, none, 2 * board + PAPER_MM) },
    ];

    // Swivel the front board at the top of the spine. The bottom and spine
    // stay put. The liner meets the tray rim when the book closes.
    const cover = box('lid-back');
    const w = cover.width, d = cover.height;
    const high = H + 2 * PAPER_MM;
    const panels: Panel[] = [
        face('lid-back', 0, 0, w, d),
        { ...face('lid-spine', 0, -high, w, high), ...bend('lid-back', { x: 0, y: 0 }, { x: w, y: 0 }) },
        { ...face('lid-front', 0, -high - d, w, d), ...bend('lid-spine', { x: 0, y: -high }, { x: w, y: -high }, 90 * progress) },
    ];
    const position: [number, number, number] = [w / 2, board, -d / 2];
    pieces.push({ ...common, key: 'lid', result: piece('lid', panels), skin: 'inside', orientation: none, position });
    const folded = foldShape(panels, 1);
    for (const key of ['front', 'spine']) {
        const id = 'lid-liner-' + key;
        const paper = box(id);
        const panel = face(id, (w - paper.width) / 2, -high - (key === 'front' ? paper.height : 0), paper.width, paper.height);
        const target = 'lid-' + key;
        const origin = folded.place(target, { x: 0, y: 0 }).point.add(new Vector3(...position));
        pieces.push({
            ...common, key: id, result: piece('lid-liner', [panel]), skin: 'lining',
            orientation: new Quaternion().setFromRotationMatrix(folded.matrix(target)),
            position: [origin.x, origin.y, origin.z],
        });
    }
    return pieces;
}

/**
 * Open gift box (36011001): the tray board stands on the cover's back board;
 * the spine rises at the back, the front lies over the tray and the peaked
 * flap folds down the front wall onto the magnet. Opening swings the front
 * (and flap with it) up and back past upright, as a book cover.
 */
function openGiftAssembly(result: DielineResult, p: number, board: number): AssemblyPiece[] {
    const none = new Quaternion();
    const surface = result.combinedSheet ? { surface: 'main' } : {};
    const tray = sheetPart(result, 'base-board');
    const pieces: AssemblyPiece[] = [
        { key: 'base-board', ...surface, result: tray, skin: 'standing', fold: 1, orientation: none, position: centred(tray, none, 2 * board) },
    ];
    const cover = sheetPart(result, 'lid');
    const spine = cover.panels.find((panel) => panel.id === 'lid-spine');
    const front = cover.panels.find((panel) => panel.id === 'lid-front');
    if (!spine || !front) return pieces;
    const sb = bounds([spine.polygon]);
    const faceH = bounds([front.polygon]).height;
    const frontAngle = 90 - (1 - p) * BOOK_OPEN_DEG;
    const panels = cover.panels
        .filter((panel) => ['lid-back', 'lid-spine', 'lid-front', 'lid-flap'].includes(panel.id))
        .map((panel) => {
            if (panel.id === 'lid-back') {
                // Trim the wrap's chamfered turn-in: the board back is the plain face.
                return { ...panel, polygon: rect(sb.minX, sb.maxY, sb.width, faceH), creases: undefined };
            }
            if (panel.id === 'lid-front') return { ...panel, foldAngle: frontAngle };
            if (panel.id === 'lid-flap') {
                // The wrap overhangs the board flap by a turn-in; in 3D the
                // flap ends at the board's peaked edge, on the front wall:
                // a straight drop (the wrap's shoulder), then slopes to the
                // centre point (21 mm over the half width at defaults).
                // Clamping the wrap outline flat hid the point entirely.
                const fb = bounds([panel.polygon]);
                const straight = fb.maxY - panel.polygon[1].y;
                const peak = (sb.width / 2) * (21 / 95);
                const midX = (sb.minX + sb.maxX) / 2;
                const polygon = [
                    { x: sb.minX, y: fb.maxY },
                    { x: sb.minX, y: fb.maxY - straight },
                    { x: midX, y: fb.maxY - straight - peak },
                    { x: sb.maxX, y: fb.maxY - straight },
                    { x: sb.maxX, y: fb.maxY },
                ];
                // The magnet in the board flap, 17.5 mm below its hinge,
                // sized as the tray front's magnet hole.
                const trayHole = tray.panels.find((q) => q.id === 'base-board-front')?.holes?.[0];
                const magnetR = trayHole ? bounds([trayHole]).width / 2 : 7.5;
                const holes = [Array.from({ length: 24 }, (_, i) => {
                    const a = (i / 24) * Math.PI * 2;
                    return { x: midX + magnetR * Math.cos(a), y: fb.maxY - 17.5 + magnetR * Math.sin(a) };
                })];
                // Magnet closure: the flap lets go as the cover opens and
                // only folds down onto the front wall at the very end of
                // closing, as on the magnetic gift box.
                return { ...panel, polygon, holes, creases: undefined, foldAngle: 45 + 45 * smoothStep([0.85, 1], p) };
            }
            return panel;
        });
    const centre = new Vector3();
    for (const q of panels.find((panel) => panel.id === 'lid-back')!.polygon) centre.add(toWorld(q));
    centre.divideScalar(4);
    const position: [number, number, number] = [-centre.x, board, -centre.z];
    // Closed, the peaked flap edge lies flush on the tray front: draw it
    // as a seam on the flap's outer face or the closure reads as plain.
    let seam: AssemblyPiece['seam'];
    if (p > 0.999) {
        const flap = panels.find((panel) => panel.id === 'lid-flap')!;
        const shape = foldShape(panels, 1);
        seam = flap.polygon.slice(1, 4).map((q) => {
            const point = shape.place('lid-flap', q).point.add(new Vector3(...position));
            return [point.x, point.y, point.z + board + 0.05] as [number, number, number];
        });
    }
    pieces.push({ key: 'lid', ...surface, result: { ...cover, panels }, skin: 'inside', fold: 1, orientation: none, position, ...(seam ? { seam } : {}) });
    return pieces;
}

/**
 * Book box: the cover's back board lies under the tray, the spine stands at one end and the
 * front cover closes over the top. Opening swings only the front cover about the spine.
 */
function bookAssembly(result: DielineResult, p: number, board: number): AssemblyPiece[] {
    if (result.parts?.includes('back-strip')) return book360101Assembly(result, p, board);
    const none = new Quaternion();
    const part = (key: string) => sheetPart(result, key);
    const surface = result.combinedSheet ? { surface: 'main' } : {};
    const base = part('base');
    // The tray lies on the back board (y 0..board): its own floor board, then the walls standing on it.
    const basePos = centred(base, none, 2 * board);
    const pieces: AssemblyPiece[] = [{ key: 'base', ...surface, result: base, skin: 'standing', fold: 1, orientation: none, position: basePos }];
    if (result.parts?.includes('liner')) {
        const liner = part('liner');
        pieces.push({ key: 'liner', ...surface, result: liner, skin: 'lining', fold: 1, orientation: none, position: centred(liner, none, 2 * board + 0.3) });
    }

    const cover = part('lid');
    // Closed: front cover at 90° to the spine (flat over the tray); open: swung past upright.
    const frontAngle = 90 - (1 - p) * BOOK_OPEN_DEG;
    const faces = cover.panels.filter((panel) => panel.side === 'outside').flatMap((panel) => panel.polygon);
    const [x0, x1] = [Math.min(...faces.map((q) => q.x)), Math.max(...faces.map((q) => q.x))];
    const [y0, y1] = [Math.min(...faces.map((q) => q.y)), Math.max(...faces.map((q) => q.y))];
    const panels = cover.panels.map((panel) => {
        if (panel.id === 'lid-front') return { ...panel, foldAngle: frontAngle };
        if (panel.id === 'double-door-left-door' || panel.id === 'double-door-right-door') return { ...panel, foldAngle: frontAngle };
        // The paper left whole at the corners is pinched in over them: it ends at the board's edge.
        if (/^lid-turnin-(top|bottom)$/.test(panel.id)) return { ...panel, polygon: panel.polygon.map((q) => ({ x: Math.max(x0, Math.min(x1, q.x)), y: q.y })) };
        if (panel.id.startsWith('lid-turnin-')) return { ...panel, polygon: panel.polygon.map((q) => ({ x: q.x, y: Math.max(y0, Math.min(y1, q.y)) })) };
        return panel;
    });
    const back = panels.find((panel) => panel.id === 'lid-back');
    const centre = new Vector3();
    if (back) {
        for (const q of back.polygon) centre.add(toWorld(q));
        centre.divideScalar(back.polygon.length);
    }
    // The back board's inner face (local y = 0) sits at y = board, centred under the tray.
    pieces.push({ key: 'lid', ...surface, result: { ...cover, panels }, skin: 'inside', fold: 1, orientation: none, position: [-centre.x, board, -centre.z] });
    return pieces;
}

/** The double door box's sheets as they are put together: cut to the boards' corners, the hinge strips bent to their closed length. */
type DoubleDoorSheets = { tray: DielineResult; lid: DielineResult; left: DielineResult; right: DielineResult; half: number; bend: number };
const doubleDoorCache = new WeakMap<DielineResult, DoubleDoorSheets>();

/**
 * A hinge strip is cut a little longer than the way round the bottom board's edge (the paper bends in a
 * curve). In 3D it is that way exactly, straight across, so a closed door stands on the bottom board and
 * meets the other one in the middle. `from` is the crease that stays, `to` the far one; what lies beyond follows.
 */
function shortStrip(panels: Panel[], from: number, to: number, length: number): Panel[] {
    const way = Math.sign(to - from);
    const x = (v: number) => {
        const past = (v - from) * way;
        const strip = Math.abs(to - from);
        if (past <= 1e-6) return v;
        return from + way * (past < strip ? (past * length) / strip : past - strip + length);
    };
    const move = (q: Pt): Pt => ({ x: x(q.x), y: q.y });
    return panels.map((panel) =>
        panel.polygon.every((q) => (q.x - from) * way <= 1e-6)
            ? panel
            : { ...panel, textureBounds: bounds([panel.polygon]), polygon: panel.polygon.map(move), ...(panel.hinge ? { hinge: { a: move(panel.hinge.a), b: move(panel.hinge.b) } } : {}) },
    );
}

/** A lining goes over the rim and down to the board at the far end of its wall, not into it (on the sheet it has the rim to go round too). */
const lined = (panels: Panel[], board: number) =>
    panels.map((panel): Panel => {
        const wall = /-lining(-|$)/.test(panel.id) && panels.find((q) => q.id === panel.parentId);
        if (!wall || !panel.hinge) return panel;
        const along: 'x' | 'y' = Math.abs(panel.hinge.a.x - panel.hinge.b.x) > 1e-6 ? 'y' : 'x';
        const edge = panel.hinge.a[along];
        const limit = bounds([wall.polygon])[along === 'x' ? 'width' : 'height'] - board;
        return { ...panel, polygon: panel.polygon.map((q) => ({ ...q, [along]: edge + Math.max(-limit, Math.min(limit, q[along] - edge)) })) };
    });

function doubleDoorSheets(result: DielineResult, board: number): DoubleDoorSheets {
    const cached = doubleDoorCache.get(result);
    if (cached) return cached;
    const wrap = sheetPart(result, 'lid');
    const find = (id: string) => wrap.panels.find((panel) => panel.id === id)!;
    const b = bounds([find('lid-bottom').polygon]);
    // A side wall's outside is as far out of the bottom as makes the two half tops meet, and it stands on the bottom board.
    const out = bounds([find('lid-top-right').polygon]).width - b.width / 2;
    const length = Math.hypot(out, board);
    const strip = bounds([find('lid-strip-right').polygon]).width;

    // The corner ears go on the boards under the next panel's paper: nothing of them shows.
    const shown = (panel: Panel) => !/-ear(-|$)/.test(panel.id);
    const clamp = (panel: Panel): Panel => {
        // The turn-ins' mitred corners are pinched round the boards' corners: they end at the boards' edges.
        const inside = (poly: Pt[], box: { minX: number; maxX: number; minY: number; maxY: number }) =>
            poly.map((q) => ({ x: Math.max(box.minX, Math.min(box.maxX, q.x)), y: Math.max(box.minY, Math.min(box.maxY, q.y)) }));
        const all = { minX: -Infinity, maxX: Infinity, minY: -Infinity, maxY: Infinity };
        if (panel.id.startsWith('lid-flap-')) return { ...panel, polygon: inside(panel.polygon, { ...all, minX: b.minX, maxX: b.minX + b.width }) };
        const wing = /^(lid-wing-(?:left|right)-(?:back|front))-(turnin|lining)$/.exec(panel.id);
        if (!wing) return panel;
        const w = bounds([find(wing[1]).polygon]);
        const limit = wing[2] === 'turnin' ? { ...all, minX: w.minX, maxX: w.minX + w.width } : { ...all, minY: w.minY, maxY: w.minY + w.height };
        return { ...panel, polygon: inside(panel.polygon, limit) };
    };
    const [x0, x1] = [b.minX, b.minX + b.width];
    const lid = shortStrip(shortStrip(lined(wrap.panels.filter(shown).map(clamp), board), x1, x1 + strip, length), x0, x0 - strip, length);

    /** A connection paper hung from its glue flap, over the same creases as the wrap but on the boards' inside, its face up. */
    const connection = (side: 'left' | 'right'): DielineResult => {
        const sheet = sheetPart(result, `connect-${side}`);
        const by = (id: string) => sheet.panels.find((panel) => panel.id === `connect-${side}-${id}`)!;
        const [wall, hingeStrip, tab] = [by('wall'), by('strip'), by('tab')];
        const [glue, fold] = [tab.hinge!, hingeStrip.hinge!];
        const stackLayer = -board / PAPER_MM - 2;
        const panels: Panel[] = [
            { ...tab, hinge: undefined, parentId: undefined, foldAngle: 0, stackLayer },
            { ...hingeStrip, hinge: glue, parentId: tab.id, stackLayer },
            { ...wall, hinge: fold, parentId: hingeStrip.id, stackLayer },
        ];
        return { ...sheet, panels: shortStrip(panels, glue.a.x, fold.a.x, length) };
    };
    const tray = sheetPart(result, 'base');
    const sheets = { tray: { ...tray, panels: lined(tray.panels.filter(shown), board) }, lid: { ...wrap, panels: lid }, left: connection('left'), right: connection('right'), half: b.width / 2, bend: (Math.atan2(board, out) * 180) / Math.PI };
    doubleDoorCache.set(result, sheets);
    return sheets;
}

/**
 * Double door rigid gift box (Pacdora 362081), always put together: the tray stands on the bottom board and
 * does not move. The two doors, each a side wall with half the top and half the front and back, turn outwards
 * together about the bottom's left and right edges until (open, 0) they lie on their side walls beside it.
 */
function doubleDoorAssembly(result: DielineResult, p: number, board: number): AssemblyPiece[] {
    const none = new Quaternion();
    // Papers on the inside of the boards show their printed face: sheet turned over, left and right kept.
    const faceUp = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI);
    const surface = result.combinedSheet ? { surface: 'main' } : {};
    const { tray, lid, left, right, half, bend } = doubleDoorSheets(result, board);
    const turn = (panels: Panel[], way: 1 | -1) =>
        panels.map((panel) => {
            if (/-strip(-|$)/.test(panel.id)) return { ...panel, foldAngle: way * bend * p };
            if (/^lid-side-|^connect-.*-wall$/.test(panel.id)) return { ...panel, foldAngle: way * (90 - bend) * p };
            return panel;
        });
    const middle = (sheet: DielineResult, id: string) => {
        const b = bounds([sheet.panels.find((panel) => panel.id === id)!.polygon]);
        return { x: b.minX + b.width / 2, y: b.minY + b.height / 2 };
    };
    const bottom = middle(lid, 'lid-bottom');
    const floor = middle(tray, 'base-bottom');
    // On the bottom board, over the wrap's turn-ins.
    const trayY = board + PAPER_MM;
    const paper = result.parts?.includes('liner') ? sheetPart(result, 'liner') : null;
    const lining = paper ? middle(paper, 'liner-floor') : null;
    // The two doors meet along the middle of the top, the front and the back.
    const [face, wall] = ['lid-top-right', 'lid-side-right'].map((id) => bounds([lid.panels.find((panel) => panel.id === id)!.polygon]));
    const [high, deep, off] = [board + wall.width, face.height / 2, 0.05];
    const seam: AssemblyPiece['seam'] = [[0, board, deep + off], [0, high + off, deep + off], [0, high + off, -deep - off], [0, board, -deep - off]];
    const pieces: AssemblyPiece[] = [
        { key: 'base', ...surface, result: tray, skin: 'outside', fold: 1, orientation: none, position: [floor.x, trayY, -floor.y] },
        ...(paper && lining ? [{ key: 'liner', ...surface, result: paper, skin: 'lining' as const, fold: 1, orientation: faceUp, position: [-lining.x, trayY + board + 2 * PAPER_MM, -lining.y] as [number, number, number] }] : []),
        { key: 'lid', ...surface, result: { ...lid, panels: turn(lid.panels, 1) }, skin: 'outside', fold: 1, orientation: none, position: [bottom.x, 0, -bottom.y], ...(p > 0.999 ? { seam } : {}) },
    ];
    // The two versions of 362080 label opposite sides of the printed sheet
    // as left. Anchor the lining by its wall direction after the face-up flip.
    for (const [side, sheet] of [['left', left], ['right', right]] as const) {
        const glue = sheet.panels.find((panel) => panel.id.endsWith('-strip'))!.hinge!.a.x;
        const edge = middle(sheet, `connect-${side}-wall`).x > glue ? half : -half;
        pieces.push({ key: `connect-${side}`, ...surface, result: { ...sheet, panels: turn(sheet.panels, -1) }, skin: 'lining', fold: 1, orientation: faceUp, position: [edge - glue, 0, -middle(sheet, `connect-${side}-tab`).y] });
    }
    return pieces;
}

/** The magnetic gift box's sheets as they are put together: the cover is cut to fit the tray, its inside papers are laid on it. */
type MagneticGiftSheets = { tray: DielineResult; cover: DielineResult; linings: { on: string; result: DielineResult }[] };
const magneticGiftCache = new WeakMap<DielineResult, MagneticGiftSheets>();

/** The top opens quickly at first and comes to rest this far (degrees) from closed, leaning back over the spine. */
const GIFT_LID_OPEN_DEG = 115;
const GIFT_LID_EASE = 2.2;
/** The front flap lets go of the tray before that: it stays bent this much (degrees) while the top is open. */
const GIFT_FLAP_OPEN_DEG = 55;
const GIFT_FLAP_STEP: Step = [0.85, 1];

function magneticGiftSheets(result: DielineResult, board: number, partialFlap = false): MagneticGiftSheets {
    const cached = magneticGiftCache.get(result);
    if (cached) return cached;
    // The corner ears and the edges glued to the floor are under other papers: nothing of them shows.
    const trayWrap = sheetPart(result, 'base');
    const tray = { ...trayWrap, panels: lined(trayWrap.panels.filter((panel) => !/-(ear|glue)-/.test(panel.id)), board) };

    const wrap = sheetPart(result, 'lid');
    const box = (id: string) => bounds([wrap.panels.find((panel) => panel.id === id)!.polygon]);
    const [flap, top, spine, bottom] = ['lid-flap', 'lid-top', 'lid-spine', 'lid-bottom'].map(box);
    const wall = bounds([tray.panels.find((panel) => panel.id === 'base-back')!.polygon]).height;
    // On the sheet the cover has a little play round the tray. Closed, its top lies on the tray's rim, its
    // flap reaches the bottom board and the bottom ends under the flap: no gap shows between them.
    const high = 2 * board + wall + 4 * PAPER_MM;
    // 36101109's flap drops only part-way down the front; 36101102's reaches the bottom board.
    const size = { 'lid-flap': partialFlap ? flap.height : high - board - PAPER_MM, 'lid-top': top.height, 'lid-spine': high, 'lid-bottom': top.height };
    const ends = { top: top.minY, spine: spine.minY, bottom: bottom.minY };
    /** Down the sheet: every face keeps its place in the cover and gets its length in 3D. */
    const at = (y: number, face: keyof typeof size) => {
        const was = { 'lid-flap': flap, 'lid-top': top, 'lid-spine': spine, 'lid-bottom': bottom }[face];
        const start = { 'lid-flap': ends.top - size['lid-flap'], 'lid-top': ends.top, 'lid-spine': ends.spine, 'lid-bottom': ends.spine + high }[face];
        return start + (Math.max(0, Math.min(was.height, y - was.minY)) * size[face]) / was.height;
    };
    const faceOf = (id: string) => /^lid-(?:turnin-)?(flap|top|spine|bottom)/.exec(id)![0].replace('turnin-', '') as keyof typeof size;
    const paper = sheetPart(result, 'lid-liner');
    const [paperTop, paperFlap] = ['lid-liner-top', 'lid-liner-flap'].map((id) => bounds([paper.panels.find((panel) => panel.id === id)!.polygon]));
    /** The turn-ins go on under the inside paper: only what shows beside it is there in 3D. */
    const seen = { x: (top.width - paperTop.width) / 2 + 0.1, y: size['lid-flap'] - paperFlap.height + 0.1 };
    const underPaper = (panel: Panel): Pt[] => {
        if (!/^lid-turnin-(flap|top)/.test(panel.id)) return panel.polygon;
        if (panel.id === 'lid-turnin-flap') return panel.polygon.map((q) => ({ x: q.x, y: Math.max(flap.minY - seen.y, q.y) }));
        return panel.polygon.map((q) => ({ x: Math.max(top.minX - seen.x, Math.min(top.minX + top.width + seen.x, q.x)), y: q.y }));
    };
    const panels = wrap.panels.map((panel): Panel => {
        const face = faceOf(panel.id);
        const polygon = underPaper(panel);
        // The turn-ins on the two ends go straight back in from the edge; those on the sides keep to their face.
        const end = /^lid-turnin-(flap|bottom)$/.test(panel.id);
        const move = (q: Pt): Pt => {
            if (!end) return { x: q.x, y: at(q.y, face) };
            const edge = face === 'lid-flap' ? flap.minY : bottom.minY + bottom.height;
            return { x: q.x, y: at(edge, face) + q.y - edge };
        };
        // A hinge is on the line between two faces: it belongs to the face it turns.
        return { ...panel, textureBounds: bounds([polygon]), polygon: polygon.map(move), ...(panel.hinge ? { hinge: { a: move(panel.hinge.a), b: move(panel.hinge.b) } } : {}) };
    });
    const cover = { ...wrap, panels };

    const linings = paper.panels.map((panel) => {
        const on = panel.id.replace('lid-liner', 'lid');
        const face = bounds([panels.find((q) => q.id === on)!.polygon]);
        const b = bounds([panel.polygon]);
        const height = Math.min(b.height, face.height);
        // The flap's ends at the top, as the cover's does; the one on the spine starts there.
        const dy = on === 'lid-flap' ? face.minY + face.height - b.minY - b.height : face.minY - b.minY;
        const dx = face.minX + (face.width - b.width) / 2 - b.minX;
        const polygon = panel.polygon.map((q) => ({ x: q.x + dx, y: Math.max(face.minY, q.y + dy) }));
        const textureBounds = { ...b, height, minY: on === 'lid-flap' ? b.minY + b.height - height : b.minY };
        return { on, result: { ...paper, panels: [{ ...panel, polygon, textureBounds, parentId: undefined, hinge: undefined, foldAngle: 0 }] } };
    });
    const sheets = { tray, cover, linings };
    magneticGiftCache.set(result, sheets);
    return sheets;
}

/**
 * Magnetic gift box (Pacdora 36101102), always put together: the tray stands on the cover's bottom, against its
 * spine, and neither moves. As the box opens the front flap comes off the magnets, then the top turns up about the
 * spine's upper edge until it leans back.
 */
function magneticGiftAssembly(result: DielineResult, p: number, board: number, partialFlap = false): AssemblyPiece[] {
    const none = new Quaternion();
    const faceUp = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI);
    const surface = result.combinedSheet ? { surface: 'main' } : {};
    const { tray, cover, linings } = magneticGiftSheets(result, board, partialFlap);
    const opened = GIFT_LID_OPEN_DEG * (1 - p ** GIFT_LID_EASE);
    const bent = GIFT_FLAP_OPEN_DEG + (90 - GIFT_FLAP_OPEN_DEG) * smoothStep(GIFT_FLAP_STEP, p);
    const panels = cover.panels.map((panel) => (panel.id === 'lid-top' ? { ...panel, foldAngle: 90 - opened } : panel.id === 'lid-flap' ? { ...panel, foldAngle: bent } : panel));
    const middle = (sheet: DielineResult, id: string) => {
        const b = bounds([sheet.panels.find((panel) => panel.id === id)!.polygon]);
        return { x: b.minX + b.width / 2, y: b.minY + b.height / 2 };
    };
    const bottom = middle(cover, 'lid-bottom');
    const floor = middle(tray, 'base-bottom');
    const paper = sheetPart(result, 'liner');
    const lining = middle(paper, 'liner-floor');
    // On the cover's bottom board, over its turn-ins.
    const trayY = board + PAPER_MM;
    const at = new Vector3(bottom.x, 0, -bottom.y);
    const pieces: AssemblyPiece[] = [
        { key: 'base', ...surface, result: tray, skin: 'outside', fold: 1, orientation: none, position: [floor.x, trayY, -floor.y] },
        { key: 'liner', ...surface, result: paper, skin: 'lining', fold: 1, orientation: faceUp, position: [-lining.x, trayY + board + 2 * PAPER_MM, -lining.y] },
        { key: 'lid', ...surface, result: { ...cover, panels }, skin: 'outside', fold: 1, orientation: none, position: [at.x, at.y, at.z] },
    ];
    const folded = foldShape(panels, 1);
    for (const { on, result: sheet } of linings) {
        // On the board, over the turn-ins.
        const placed = folded.place(on, { x: 0, y: 0 });
        const position = placed.point.addScaledVector(placed.normal, board + PAPER_MM).add(at);
        pieces.push({ key: sheet.panels[0].id, ...surface, result: sheet, skin: 'lining', fold: 1, orientation: new Quaternion().setFromRotationMatrix(folded.matrix(on)), position: [position.x, position.y, position.z] });
    }
    return pieces;
}

type FishPieces = { body: DielineResult; head: DielineResult; turn: Quaternion; at: Vector3; centre: Vector3 };
const fishCache = new WeakMap<DielineResult, FishPieces>();

/**
 * The fish box's two pieces, and where the head piece goes: its wall on the plain face's diagonal at the head, by the
 * joining wall, standing on the face (its wings lie on both faces inside), the outside of its board flush with the walls.
 */
function fishPieces(result: DielineResult, board: number): FishPieces {
    const cached = fishCache.get(result);
    if (cached) return cached;
    const body = { ...result, panels: result.panels.filter((q) => !q.id.startsWith('head-')) };
    const head = { ...result, panels: result.panels.filter((q) => q.id.startsWith('head-')) };
    const [faceShape, headShape] = [foldShape(body.panels, 1), foldShape(head.panels, 1)];
    const back = body.panels.find((q) => q.id === 'back')!.polygon;
    const wall = head.panels.find((q) => q.id === 'head-wall')!.polygon;
    // The diagonal from the joining wall's top (A) to the top wall's end (B); in, towards the middle of the face.
    const [A, B] = [faceShape.place('back', back[7]).point, faceShape.place('back', back[0]).point];
    const mid = bounds([back]);
    const C = faceShape.place('back', { x: mid.minX + mid.width / 2, y: mid.minY + mid.height / 2 }).point;
    const along = B.clone().sub(A).normalize();
    const up = faceShape.place('back', back[0]).normal.normalize();
    const inward = C.clone().sub(A).projectOnPlane(up).projectOnPlane(along).normalize();
    // The head wall: its crease on the right from its tab's end to its cap's (a → b), across to the left crease (c).
    const frame = (x: Vector3, n: Vector3) => new Matrix4().makeBasis(x, n, x.clone().cross(n));
    const fit = (a: Pt, b: Pt, c: Pt, from: Vector3, way: Vector3) => {
        const [pa, pb, pc] = [a, b, c].map((q) => headShape.place('head-wall', q).point);
        const n = headShape.place('head-wall', a).normal.normalize();
        const turn = frame(way, inward).multiply(frame(pb.clone().sub(pa).normalize(), n).transpose());
        return { turn, at: from.clone().sub(pa.applyMatrix4(turn)), across: pc.clone().sub(headShape.place('head-wall', a).point).applyMatrix4(turn) };
    };
    // The tab towards the joining wall; if that turns the piece upside down, the other way round (the cap there).
    let placed = fit(wall[1], wall[2], wall[0], A, along);
    if (placed.across.dot(up) < 0) placed = fit(wall[0], wall[3], wall[1], B, along.clone().negate());
    const box = foldedBounds(head.panels, 1);
    const pieces = {
        body,
        head,
        turn: new Quaternion().setFromRotationMatrix(placed.turn),
        at: placed.at.add(up.multiplyScalar(board)),
        centre: box.getCenter(new Vector3()),
    };
    fishCache.set(result, pieces);
    return pieces;
}

/** Hanging fish box: the body folds over the slider's first half; then the head piece folds and goes in at the head. */
function fishHangAssembly(result: DielineResult, p: number, board: number): AssemblyPiece[] {
    const none = new Quaternion();
    const { body, head, turn, at, centre } = fishPieces(result, board);
    const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
    const smooth = (v: number) => v * v * (3 - 2 * v);
    const phase = ([a, b]: readonly [number, number]) => smooth(clamp01((p - a) / (b - a)));
    const pos = centred(body, none, board);
    const shift = new Vector3(...pos);
    // From beside the body as on the sheet, up over it and in at the head.
    const s = phase(FISH_HANG_STEPS.headIn);
    const from = centre.clone().add(shift);
    const to = centre.clone().applyQuaternion(turn).add(at).add(shift);
    const orientation = new Quaternion().slerpQuaternions(none, turn, s);
    const middle = from.lerp(to, s).add(new Vector3(0, 60 * Math.sin(Math.PI * s), 0));
    const position = middle.sub(centre.clone().applyQuaternion(orientation));
    return [
        { key: 'main', result: body, fold: clamp01(p / FISH_HANG_STEPS.body), orientation: none, position: pos },
        { key: 'head', surface: 'main', result: head, fold: phase(FISH_HANG_STEPS.headFold), orientation, position: [position.x, position.y, position.z] },
    ];
}
