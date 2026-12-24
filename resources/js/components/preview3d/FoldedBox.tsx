import { corrugatedEdgeWavePitch } from '@/lib/three/bumpMaps';
import { signedArea } from '@/lib/dieline/geometry';
import { faceColorFor, faceIdOf } from '@/lib/faceColors';
import { classifyExtrudedEdgeGroups, type EdgeCoverage } from '@/lib/three/edgeExposure';
import { hasCurvedFolds } from '@/lib/three/foldShape';
import { buildFoldTree, nodeFoldAngleDeg, nodeQuaternion, panelFoldProgress, type FoldNode } from '@/lib/three/foldTree';
import { layerFade, panelLayers, stackLift } from '@/lib/three/layers';
import type { ResolvedFinishProps } from '@/lib/three/materials';
import { rigidPlate, type RigidSkin } from '@/lib/three/rigidSkin';
import type { BoxParams, DielineResult, Pt } from '@/types/design';
import { memo, useEffect, useMemo } from 'react';
import { BufferGeometry, CylinderGeometry, ExtrudeGeometry, Path, Quaternion, Shape, Vector2, Vector3, type Texture } from 'three';
import BentPanels from './BentPanels';
import { createOutline, setOutlineSegment } from './outline';
import PanelMaterials from './PanelMaterials';
import PanelOutline from './PanelOutline';

type Props = {
    result: DielineResult;
    /** Rigid boxes: which side of the sheet the greyboard is on. */
    skin?: RigidSkin;
    wrapCoverEdge?: boolean;
    /** Where the assembly put this piece (see lib/three/assembly.ts). */
    orientation: Quaternion;
    position: [number, number, number];
    scale?: [number, number, number];
    plainEdges?: boolean;
    seam?: [number, number, number][];
    hingeRotation?: {
        pivot: [number, number, number];
        axis: [number, number, number];
        angle: number;
    };
    /** 0 = flat, 1 = folded. */
    progress: number;
    thickness: number;
    construction?: BoxParams['construction'];
    outsideColor: string;
    insideColor: string;
    faceColors: Record<string, string>;
    /** Printed sheet textures in dieline space (Dev 2's texture canvases). */
    outsideTexture?: Texture | null;
    insideTexture?: Texture | null;
    bumpMap?: Texture | null;
    edgeTexture?: Texture | null;
    edgeCoverage?: EdgeCoverage;
    finishProps?: ResolvedFinishProps;
    transparent?: boolean;
    xRay?: boolean;
    selectedPanelId: string | null;
    onSelectPanel?: (id: string, side?: 'inside' | 'outside') => void;
};

/**
 * Extruded board for one panel, authored relative to the panel's pivot (hinge start).
 * Shape space is world X/Z before the mesh rotation, so dieline X is mirrored (see foldTree).
 * Caps get UVs in sheet space (u = x / sheet width, v = 1 - y / sheet height) so one texture
 * of the whole printed sheet lands on every panel in the right place.
 */
function usePanelGeometry(node: FoldNode, thickness: number, sheet: { width: number; height: number }, foldPlane: 'inside' | 'center', printedFaceOnly: boolean, clipOffsets?: Map<number, Vector3>, coverEdge = false, flute = false, edgeCoverage?: EdgeCoverage) {
    const polygon = node.panel.polygon;
    const holes = node.panel.holes;
    const wrappedBoard = (node.panel.part === 'drawer' && /^drawer-(base|(top|bottom|left|right)-wall)$/.test(node.panel.id) && node.panel.side === 'outside') || coverEdge;
    const { x: ox, y: oy } = node.origin;
    const geometry = useMemo(() => {
        const shape = new Shape();
        polygon.forEach((p, i) => {
            const x = -(p.x - ox);
            const y = p.y - oy;
            if (i === 0) shape.moveTo(x, y);
            else shape.lineTo(x, y);
        });
        shape.closePath();
        // Windows, handle holes and slots go right through the board.
        for (const hole of holes ?? []) {
            const path = new Path();
            hole.forEach((p, i) => {
                const x = -(p.x - ox);
                const y = p.y - oy;
                if (i === 0) path.moveTo(x, y);
                else path.lineTo(x, y);
            });
            path.closePath();
            shape.holes.push(path);
        }

        const source = node.panel.textureBounds;
        const minX = Math.min(...polygon.map((p) => p.x));
        const minY = Math.min(...polygon.map((p) => p.y));
        const width = Math.max(...polygon.map((p) => p.x)) - minX;
        const height = Math.max(...polygon.map((p) => p.y)) - minY;
        const uv = (vertices: ArrayLike<number>, i: number) => {
            const x = ox - vertices[i * 3];
            const y = vertices[i * 3 + 1] + oy;
            const sx = source && width ? source.minX + (x - minX) * source.width / width : x;
            const sy = source && height ? source.minY + (y - minY) * source.height / height : y;
            return new Vector2(sx / sheet.width, 1 - sy / sheet.height);
        };
        const pitch = corrugatedEdgeWavePitch(thickness);

        const g: BufferGeometry = new ExtrudeGeometry(shape, {
            depth: thickness,
            bevelEnabled: false,
            curveSegments: 1,
            UVGenerator: {
                generateTopUV: (_g, vertices, a, b, c) => [uv(vertices, a), uv(vertices, b), uv(vertices, c)],
                generateSideWallUV: (_g, vertices, a, b, c, d) => {
                    const ex = vertices[c * 3] - vertices[a * 3];
                    const ey = vertices[c * 3 + 1] - vertices[a * 3 + 1];
                    const len = Math.hypot(ex, ey) || 1;
                    const ux = ex / len;
                    const uy = ey / len;
                    const wallUv = (idx: number) => {
                        if (wrappedBoard) {
                            // Sample the printed boundary in sheet coordinates, inset
                            // half a millimetre to avoid filtering across a cut.
                            const edge = uv(vertices, idx);
                            edge.x += Math.sign((minX + width / 2) - edge.x * sheet.width) * Math.abs(uy) * 0.5 / sheet.width;
                            edge.y -= Math.sign((minY + height / 2) - (1 - edge.y) * sheet.height) * Math.abs(ux) * 0.5 / sheet.height;
                            return edge;
                        }
                        const dx = vertices[idx * 3] - vertices[a * 3];
                        const dy = vertices[idx * 3 + 1] - vertices[a * 3 + 1];
                        const along = (dx * ux + dy * uy) / pitch;
                        const through = thickness > 0 ? vertices[idx * 3 + 2] / thickness : 0;
                        return new Vector2(along, through);
                    };
                    return [wallUv(a), wallUv(b), wallUv(c), wallUv(d)];
                },
            },
        });

        if (foldPlane === 'center') {
            g.translate(0, 0, -thickness / 2);
        }

        const sidePositions = flute && clipOffsets?.size ? g.getAttribute('position').clone() : null;
        if (clipOffsets?.size) {
            const positions = g.getAttribute('position');
            for (let i = 0; i < positions.count; i++) {
                for (const [index, offset] of clipOffsets) {
                    const point = polygon[index];
                    if (Math.abs(positions.getX(i) + point.x - ox) < 0.001 && Math.abs(positions.getY(i) - point.y + oy) < 0.001) {
                        positions.setXYZ(i, positions.getX(i) + offset.x, positions.getY(i) + offset.z, positions.getZ(i) - offset.y);
                        break;
                    }
                }
            }
            positions.needsUpdate = true;
            g.computeVertexNormals();
        }

        // ExtrudeGeometry puts both caps in group 0 (first half z = inside, second half z = outside).
        const caps = g.groups.find((gr) => gr.materialIndex === 0);
        if (caps) {
            const half = caps.count / 2;
            // Bonded turn-ins share the wall's rim. Rendering a second set of
            // cut edges or a back face produces a visible stripe at the fold.
            g.groups = printedFaceOnly ? [] : g.groups.filter((gr) => gr !== caps);
            if (!printedFaceOnly) g.addGroup(caps.start, half, 0); // inside
            g.addGroup(caps.start + half, half, 2); // outside
        }
        if (flute && !printedFaceOnly) classifyExtrudedEdgeGroups(g, node, sidePositions ?? undefined, edgeCoverage);
        return g;
    }, [polygon, holes, ox, oy, thickness, sheet.width, sheet.height, foldPlane, printedFaceOnly, wrappedBoard, clipOffsets, node, flute, edgeCoverage]);

    useEffect(() => () => geometry.dispose(), [geometry]);
    return geometry;
}
type Segment = { a: Pt; b: Pt };

/** Creases that are no edge to the eye: board bending without a crease, and a piece of the same face. */
function plainJoins(node: FoldNode): Segment[] {
    return [node, ...node.children].flatMap(({ panel }) => (panel.hinge && (panel.hingeKind === 'bend' || panel.faceOf) ? [panel.hinge] : []));
}

/**
 * The outline of a panel's faces, in the space of usePanelGeometry's mesh. A rigid box's plates are
 * outlined on the printed face only: on the other side lies another board or its paper.
 */
function useOutlineGeometry(node: FoldNode, thickness: number, foldPlane: 'inside' | 'center', _printedFaceOnly: boolean, clipOffsets?: Map<number, Vector3>) {
    const geometry = useMemo(() => {
        const { polygon, holes } = node.panel;
        const top = foldPlane === 'center' ? thickness / 2 : thickness;
        // Both faces: a cover piece (skin 'inside') shows its printed face
        // on the underside, so outlining only the top face left its edges
        // unlined. The hidden face's outline is depth-tested away by its
        // own plate.
        const faces = [top, top - thickness];
        const joins = plainJoins(node);
        const onJoin = (p: Pt, { a, b }: Segment) => {
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
            return Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y) < 0.05;
        };
        const segments: [Vector3, Vector3, Vector3][] = [];
        [polygon, ...(holes ?? [])].forEach((ring, r) => {
            const place = (index: number, z: number) => {
                const offset = r === 0 ? clipOffsets?.get(index) : undefined;
                const p = new Vector3(-(ring[index].x - node.origin.x), ring[index].y - node.origin.y, z);
                return offset ? p.add(new Vector3(offset.x, offset.z, -offset.y)) : p;
            };
            // Into the board: to the inside of the outline, away from a hole.
            const side = Math.sign(signedArea(ring)) * (r === 0 ? 1 : -1);
            ring.forEach((p, i) => {
                const next = (i + 1) % ring.length;
                const q = ring[next];
                const length = Math.hypot(q.x - p.x, q.y - p.y);
                if (length < 1e-6 || joins.some((join) => onJoin(p, join) && onJoin(q, join))) return;
                const inward = new Vector3((side * (q.y - p.y)) / length, (side * (q.x - p.x)) / length, 0);
                for (const z of faces) segments.push([place(i, z), place(next, z), inward]);
            });
        });
        const g = createOutline(segments.length);
        segments.forEach(([a, b, inward], k) => setOutlineSegment(g, k, a, b, inward));
        return g;
    }, [node, thickness, foldPlane, _printedFaceOnly, clipOffsets]);
    useEffect(() => () => geometry.dispose(), [geometry]);
    return geometry;
}

/** Rounded crease fillet bridging the outer edge gap along a folded hinge. */
function useHingeFilletGeometry(
    hinge: { a: { x: number; y: number }; b: { x: number; y: number } } | undefined,
    thickness: number,
    radius: number,
    sheet: { width: number; height: number },
) {
    const data = useMemo(() => {
        if (!hinge || thickness <= 0.1) return null;
        const dx = -(hinge.b.x - hinge.a.x);
        const dz = hinge.b.y - hinge.a.y;
        const len = Math.hypot(dx, dz);
        if (len < 1) return null;

        const r = Math.min(radius, thickness * 0.495);
        const geom = new CylinderGeometry(r, r, len, 10, 1, true);
        const uvAttr = geom.getAttribute('uv');
        const posAttr = geom.getAttribute('position');
        for (let i = 0; i < posAttr.count; i++) {
            const t = posAttr.getY(i) / len + 0.5;
            const sx = hinge.a.x + (hinge.b.x - hinge.a.x) * t;
            const sy = hinge.a.y + (hinge.b.y - hinge.a.y) * t;
            uvAttr.setXY(i, sx / sheet.width, 1 - sy / sheet.height);
        }
        uvAttr.needsUpdate = true;

        const dir = new Vector3(dx / len, 0, dz / len);
        const quat = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir);
        const mid: [number, number, number] = [dx / 2, 0, dz / 2];
        return { geom, quat, mid };
    }, [hinge, thickness, radius, sheet.width, sheet.height]);

    useEffect(() => () => data?.geom.dispose(), [data]);
    return data;
}

type NodeProps = Omit<Props, 'result' | 'orientation' | 'position' | 'hingeRotation' | 'seam'> & {
    node: FoldNode;
    sheet: { width: number; height: number };
    foldPlane: 'inside' | 'center';
    /** Stacking layer per panel when closed (lib/three/layers.ts). */
    layers: Map<string, number>;
    snapLock: boolean;
    hasGripTabs: boolean;
    isGableBox: boolean;
    gableBottomDepth: number;
    showBottomSeams: boolean;
    selfLockTray: boolean;
    clipOffsets?: Map<number, Vector3>;
};

const PanelNode = memo(function PanelNode({ node, sheet, foldPlane, snapLock, showBottomSeams, clipOffsets, isGableBox, gableBottomDepth, selfLockTray, edgeCoverage, ...props }: NodeProps) {
    const angleDeg = useMemo(() => nodeFoldAngleDeg(node, props.progress), [node, props.progress]);
    const layer = props.layers.get(node.panel.id) ?? 0;
    // A rigid box: board or paper, inside or outside the fold plane (lib/three/rigidSkin.ts).
    const turned = node.panel.foldAngle ? Math.min(1, Math.abs(angleDeg / node.panel.foldAngle)) : 1;
    const plate = props.skin ? rigidPlate(node.panel, props.skin, props.thickness, layer, turned) : null;
    const cornerWrap = props.skin === 'standing' && node.panel.id.startsWith('drawer-flap-');
    const drawerReturn = cornerWrap || (props.skin === 'standing' && /^drawer-(top|bottom|left|right)-(gap|tab|tip)$/.test(node.panel.id));
    const wrappedWall = props.skin === 'standing' && node.children.some(
        ({ panel }) => /^drawer-(top|bottom|left|right)-gap$/.test(panel.id),
    );
    // Corner paper tucks underneath the side wrap. The exposed returns
    // sit just above their backing so only one printed face shows.
    // The wrap crease is the outside bottom corner. Build the board into
    // the drawer so the printed floor and wall meet on the same hinge.
    const drawerBase = node.panel.wrapFloorDepth !== undefined;
    const previewPlate = drawerBase && plate ? { thickness: node.panel.wrapFloorDepth ?? plate.thickness, at: 0 }
        : drawerReturn && plate ? { ...plate, at: cornerWrap ? 0.01 : -0.01 } : plate;
    // Cover the clearance around the snap-lock tongue in the 3D preview, while keeping the
    // manufacturing dieline and hinge unchanged. The small overlap sits inside the notch.
    const previewNode = useMemo(() => {
        // The locking tabs cover the base openings when the tray is folded shut.
        // Keep the original holes in the dieline and while the tray is open.
        if (selfLockTray && node.panel.id === 'base' && props.progress >= 0.99 && !props.xRay) {
            return { ...node, panel: { ...node.panel, holes: undefined } };
        }
        if (!isGableBox || node.panel.id !== 'bottom-front-tab' || !node.panel.hinge) return node;
        const points = node.panel.polygon;
        const cx = (Math.min(...points.map((p) => p.x)) + Math.max(...points.map((p) => p.x))) / 2;
        const hingeY = node.panel.hinge.a.y;
        const overlap = Math.max(1.2, props.thickness * 1.5);
        const polygon = points.map((p) => ({ x: p.x + (p.x < cx ? -overlap : overlap), y: p.y + (p.y > hingeY + 0.01 ? overlap : 0) }));
        return { ...node, panel: { ...node.panel, polygon } };
    }, [node, isGableBox, selfLockTray, props.progress >= 0.99, props.xRay, props.thickness]);
    const coverEdge = !!props.wrapCoverEdge && node.panel.id === 'lid-bottom';
    const flute = !props.skin && !props.plainEdges && !coverEdge && !!props.edgeTexture;
    const geometry = usePanelGeometry(previewNode, previewPlate?.thickness ?? props.thickness, sheet, foldPlane, drawerReturn, node.panel.id === 'front' ? clipOffsets : undefined, coverEdge, flute, edgeCoverage);
    const outline = useOutlineGeometry(previewNode, previewPlate?.thickness ?? props.thickness, foldPlane, !!plate, node.panel.id === 'front' ? clipOffsets : undefined);
    const tabClosed = node.children.some((child) => child.panel.faceOf === node.panel.id && panelFoldProgress(child, props.progress) >= 1);
    const seamGeometry = useMemo(() => {
        if (!snapLock || !node.panel.id.startsWith('bottom-')) return null;
        const polygon = node.panel.polygon;
        const hinges = [node.panel.hinge, ...node.children.filter((child) => child.panel.faceOf === node.panel.id).map((child) => child.panel.hinge)].filter(
            (hinge): hinge is NonNullable<typeof hinge> => !!hinge,
        );
        const onLine = (point: { x: number; y: number }, hinge: { a: { x: number; y: number }; b: { x: number; y: number } }) => {
            const dx = hinge.b.x - hinge.a.x;
            const dy = hinge.b.y - hinge.a.y;
            return Math.abs((point.x - hinge.a.x) * dy - (point.y - hinge.a.y) * dx) < 0.01 * Math.hypot(dx, dy);
        };
        const vertices: Vector3[] = [];
        const z = (foldPlane === 'center' ? props.thickness / 2 : props.thickness) + 0.02;
        for (let i = 0; i < polygon.length; i++) {
            const a = polygon[i];
            const b = polygon[(i + 1) % polygon.length];
            if (node.panel.id === 'bottom-front-tab') continue;
            if (node.panel.id.startsWith('bottom-side-')) {
                const dx = Math.abs(b.x - a.x);
                const dy = Math.abs(b.y - a.y);
                if (dx < 1 || Math.abs(dx - dy) > 0.05 * Math.max(dx, dy)) continue;
            }
            const alongHinge = hinges.some((hinge) => onLine(a, hinge) && onLine(b, hinge));
            const closedFrontEdge = node.panel.id === 'bottom-front' && tabClosed && node.children.some((child) => child.panel.hinge && onLine(a, child.panel.hinge) && onLine(b, child.panel.hinge));
            if (alongHinge && !closedFrontEdge) continue;
            vertices.push(new Vector3(-(a.x - node.origin.x), a.y - node.origin.y, z), new Vector3(-(b.x - node.origin.x), b.y - node.origin.y, z));
        }
        return new BufferGeometry().setFromPoints(vertices);
    }, [snapLock, node, foldPlane, props.thickness, tabClosed]);
    useEffect(() => () => seamGeometry?.dispose(), [seamGeometry]);
    const quaternion = useMemo(() => nodeQuaternion(node, props.progress), [node, props.progress]);
    const showFillet = foldPlane === 'center' && node.panel.hingeKind !== 'bend' && Math.abs(angleDeg) > 2;
    const fillet = useHingeFilletGeometry(
        showFillet ? node.panel.hinge : undefined,
        props.thickness,
        node.panel.hingeRadius ?? props.thickness * 0.495,
        sheet,
    );
    const selected = props.selectedPanelId === faceIdOf(node.panel);
    const isGableLockFlap = node.panel.id.startsWith('top-gable-');
    const isGableBottom = isGableBox && node.panel.id.startsWith('bottom-');
    const isGableRoof = (node.panel.id === 'top-front' || node.panel.id === 'top-back') && node.children.some((child) => child.panel.id.startsWith('handle-') && child.panel.hingeKind === 'bend');
    const outsideFace = faceColorFor(props.faceColors, 'outside', faceIdOf(node.panel));
    const insideFace = faceColorFor(props.faceColors, 'inside', faceIdOf(node.panel));
    const translucent = props.transparent || props.xRay;
    // Always pass all three values: R3F does not reset a prop that disappears, so spreading {}
    // when X-Ray / Transparent is turned off left the box see-through.
    const transparency = {
        transparent: translucent,
        opacity: props.xRay ? 0.28 : props.transparent ? 0.45 : 1,
        depthWrite: !translucent,
    };
    // three.js compiles opaque materials with alpha forced to 1 and does not recompile when
    // `transparent` flips, so the materials are remounted (key) when translucency changes.
    const highlight = { emissive: selected ? '#18776d' : '#000000', emissiveIntensity: selected ? 0.25 : 0 };
    const finish = props.finishProps;
    const outsideBaseColor = finish?.foilTint ?? outsideFace ?? props.outsideColor;
    // Flaps that close flat against a wall sit one board further in per layer (+Y = inwards),
    // instead of sharing the wall's plane and flickering through it.
    const panelProgress = panelFoldProgress(node, props.progress);
    const lift = previewPlate
        ? previewPlate.at + previewPlate.thickness // the plate's mesh hangs below its own origin
        : stackLift(node.panel, layer, layerFade(panelProgress, node.panel.stackFade)) * props.thickness;
    const wrapMap = drawerBase || wrappedWall || coverEdge ? props.outsideTexture : null;
    const edgeMap = wrapMap ?? (flute ? (props.edgeTexture ?? null) : null);

    return (
        <group position={node.offset}>
            {fillet && (
                <mesh geometry={fillet.geom} position={fillet.mid} quaternion={fillet.quat} castShadow={!translucent} receiveShadow>
                    <meshPhysicalMaterial
                        key={`fillet-${translucent}-${props.bumpMap?.uuid ?? 'flat'}-${props.outsideTexture?.uuid ?? 'flat'}`}
                        color={props.outsideTexture ? (finish?.foilTint ?? '#ffffff') : outsideBaseColor}
                        map={props.outsideTexture ?? null}
                        bumpMap={props.bumpMap ?? null}
                        bumpScale={finish?.bumpScale ?? 0}
                        roughness={finish?.roughness ?? 0.8}
                        metalness={finish?.metalness ?? 0}
                        clearcoat={finish?.clearcoat ?? 0}
                        clearcoatRoughness={finish?.clearcoatRoughness ?? 0.4}
                        wireframe={props.xRay}
                        {...transparency}
                        {...highlight}
                    />
                </mesh>
            )}
            <group quaternion={quaternion}>
                {/* Shape XY → world XZ: rotate +90° about X so (x, y, 0) lands on (x, 0, y). */}
                <mesh
                    geometry={geometry}
                    position={[0, lift, 0]}
                    rotation={[Math.PI / 2, 0, 0]}
                    castShadow={!translucent && !isGableLockFlap && !isGableBottom && !drawerReturn}
                    receiveShadow={!isGableLockFlap && !isGableBottom && !drawerReturn}
                    onClick={(e) => {
                        e.stopPropagation();
                        const materialIndex = e.face?.materialIndex;
                        const side = materialIndex === 0 ? 'inside' : materialIndex === 2 ? 'outside' : undefined;
                        props.onSelectPanel?.(faceIdOf(node.panel), node.panel.reverseTextureSides && side ? (side === 'inside' ? 'outside' : 'inside') : side);
                    }}
                >
                    <PanelMaterials
                        insideColor={coverEdge ? outsideBaseColor : wrappedWall || drawerReturn ? props.insideColor : node.panel.reverseTextureSides ? outsideBaseColor : insideFace ?? props.insideColor}
                        outsideColor={node.panel.reverseTextureSides ? insideFace ?? props.insideColor : outsideBaseColor}
                        insideTexture={coverEdge ? props.outsideTexture : wrappedWall || drawerReturn ? undefined : node.panel.reverseTextureSides ? props.outsideTexture : props.insideTexture}
                        outsideTexture={node.panel.reverseTextureSides ? props.insideTexture : props.outsideTexture}
                        bumpMap={props.bumpMap}
                        edgeMap={edgeMap}
                        plainEdgeColor={flute ? outsideBaseColor : undefined}
                        edgeColor={wrapMap ? '#ffffff' : isGableBottom ? (insideFace ?? props.insideColor) : plate || props.plainEdges || isGableRoof || isGableLockFlap ? outsideBaseColor : undefined}
                        finish={finish}
                        translucent={!!translucent}
                        xRay={props.xRay}
                        transparentPanel={props.transparent}
                        selected={selected}
                    />
                </mesh>
                {/* Not a gable box's lock tab once it is in: the floor laid over it (below) would cut its lines to pieces. */}
                {!translucent && !(isGableBox && node.panel.id === 'bottom-front-tab' && panelProgress >= 1) && <PanelOutline geometry={outline} thickness={previewPlate?.thickness ?? props.thickness} position={[0, lift, 0]} rotation={[Math.PI / 2, 0, 0]} />}
                {isGableBox && node.panel.id === 'bottom-back' && panelProgress >= 1 && gableBottomDepth > 0 && node.panel.hinge && !translucent && (
                    <mesh position={[-Math.abs(node.panel.hinge.b.x - node.panel.hinge.a.x) / 2, props.thickness * 3.1 + 0.02, gableBottomDepth / 2]} rotation={[-Math.PI / 2, 0, 0]}>
                        <planeGeometry args={[Math.abs(node.panel.hinge.b.x - node.panel.hinge.a.x), gableBottomDepth]} />
                        <meshStandardMaterial color={insideFace ?? props.insideColor} roughness={0.9} />
                    </mesh>
                )}
                {seamGeometry && showBottomSeams && !translucent && (
                    <lineSegments geometry={seamGeometry} position={[0, lift, 0]} rotation={[Math.PI / 2, 0, 0]}>
                        <lineBasicMaterial color="#6b7280" transparent opacity={0.35} depthWrite={false} />
                    </lineSegments>
                )}
                {node.children.map((child) => (
                    <PanelNode key={child.panel.id} node={child} sheet={sheet} foldPlane={foldPlane} snapLock={snapLock} isGableBox={isGableBox} gableBottomDepth={gableBottomDepth} showBottomSeams={showBottomSeams} edgeCoverage={edgeCoverage} selfLockTray={selfLockTray} clipOffsets={clipOffsets} {...props} />
                ))}
            </group>
        </group>
    );
});

/** A thin line where two parts of a closed box meet, as on a snap lock bottom. */
function Seam({ points }: { points: [number, number, number][] }) {
    const geometry = useMemo(() => {
        const at = points.map((q) => new Vector3(...q));
        return new BufferGeometry().setFromPoints(at.slice(1).flatMap((q, i) => [at[i], q]));
    }, [points]);
    useEffect(() => () => geometry.dispose(), [geometry]);
    return (
        <lineSegments geometry={geometry}>
            <lineBasicMaterial color="#6b7280" transparent opacity={0.6} depthWrite={false} />
        </lineSegments>
    );
}

/** Folds one piece's panels around their hinges and puts it where the assembly says. */
export default function FoldedBox({ result, orientation, position, scale, hingeRotation, seam, ...props }: Props) {
    const roots = useMemo(() => buildFoldTree(result.panels), [result]);
    const layers = useMemo(() => panelLayers(result.panels), [result]);
    const bends = useMemo(() => hasCurvedFolds(result.panels), [result]);
    const snapLock =
        result.panels.some((panel) => panel.id === 'bottom-front-tab' && panel.parentId === 'bottom-front') ||
        result.panels.some((panel) => panel.id === 'bottom-front' && panel.foldCurve?.some((point) => point.angle > 90));
    const bottomFlaps = useMemo(() => {
        const out: FoldNode[] = [];
        const walk = (n: FoldNode) => {
            if (n.panel.id.startsWith('bottom-') && n.panel.id !== 'bottom-front-tab') out.push(n);
            n.children.forEach(walk);
        };
        roots.forEach(walk);
        return out;
    }, [roots]);
    const showBottomSeams = snapLock && bottomFlaps.some((n) => panelFoldProgress(n, props.progress) < 1);
    const sheet = result.overallSize;
    const isGableBox = result.panels.some((panel) => panel.id === 'top-gable-1');
    const selfLockTray = result.panels.some((panel) => panel.id === 'inner-back-left') && result.panels.some((panel) => panel.id === 'inner-left') && result.panels.some((panel) => panel.id === 'base' && (panel.holes?.length ?? 0) === 10);
    const sideHinge = result.panels.find((panel) => panel.id === 'bottom-side-1')?.hinge;
    const gableBottomDepth = sideHinge ? Math.hypot(sideHinge.b.x - sideHinge.a.x, sideHinge.b.y - sideHinge.a.y) : 0;
    const foldPlane = result.foldPlane ?? 'inside';
    // Board that bends (a pillow box) needs meshes that follow its curve; flat panels stay rigid plates.
    const content = bends ? (
        <BentPanels result={result} {...props} />
    ) : (
        roots.map((root) => <PanelNode key={root.panel.id} node={root} sheet={sheet} foldPlane={foldPlane} snapLock={snapLock} isGableBox={isGableBox} gableBottomDepth={gableBottomDepth} hasGripTabs={result.panels.some(p => p.id.includes('-grip-'))} selfLockTray={selfLockTray} showBottomSeams={showBottomSeams} layers={layers} {...props} />)
    );

    const hingeQuaternion = useMemo(() => {
        if (!hingeRotation) return null;
        return new Quaternion().setFromAxisAngle(new Vector3(...hingeRotation.axis), hingeRotation.angle);
    }, [hingeRotation]);

    if (hingeRotation && hingeQuaternion) {
        const [px, py, pz] = hingeRotation.pivot;
        const relPos: [number, number, number] = [position[0] - px, position[1] - py, position[2] - pz];
        return (
            <group position={hingeRotation.pivot} quaternion={hingeQuaternion}>
                <group position={relPos}>
                    <group quaternion={orientation} scale={scale ?? 1}>{content}</group>
                </group>
            </group>
        );
    }

    return (
        <>
            <group position={position}>
                <group quaternion={orientation} scale={scale ?? 1}>{content}</group>
            </group>
            {seam && !props.transparent && !props.xRay && <Seam points={seam} />}
        </>
    );
}
