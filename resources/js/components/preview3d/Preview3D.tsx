import type { SheetTextures } from '@/hooks/use-sheet-textures';
import { buildDielineResult } from '@/lib/dieline/result';
import { buildAssembly, type AssemblyPiece } from '@/lib/three/assembly';
import { getCorrugatedEdgeTexture, getMaterialBumpMap } from '@/lib/three/bumpMaps';
import { computeFitDistance, pieceWorldBounds } from '@/lib/three/cameraFraming';
import { assemblyEdgeCoverage, type EdgeCoverage } from '@/lib/three/edgeExposure';
import { foldedBounds } from '@/lib/three/foldShape';
import { hasCorrugatedCore, materialColor, resolveFinishProps, useMaterialsVersion, type ResolvedFinishProps } from '@/lib/three/materials';
import { compositeStudioPng } from '@/lib/three/screenshot';
import { useEditorStore, type CameraPreset } from '@/store/useEditorStore';
import type { BoxParams, BoxStyle, Design, DielineResult, UvFace } from '@/types/design';
import { ContactShadows, OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
    Box3,
    CanvasTexture,
    type DirectionalLight,
    NeutralToneMapping,
    PMREMGenerator,
    RepeatWrapping,
    SRGBColorSpace,
    Vector3 as ThreeVector3,
    type PerspectiveCamera,
    type Texture,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import FoldedBox from './FoldedBox';
import GlbViewer from './GlbViewer';

type Props = {
    result: DielineResult | null;
    style?: BoxStyle;
    construction?: BoxParams['construction'];
    textures?: SheetTextures | null;
    size: { length: number; width: number; depth: number; thickness: number } | null;
    progress: number;
    material: string;
    finish?: Design['finish'];
    xRay?: boolean;
    faceColors: Record<string, string>;
    cameraPreset: CameraPreset;
    selectedPanelId: string | null;
    onSelectPanel?: (id: string | null, side?: 'inside' | 'outside') => void;
    onRegisterCapture?: (capture: (() => string | null) | null) => void;
    onModelLoadError?: (message: string) => void;
};

/** Direction from the box centre to the camera for each preset (Y up, +Z = front). */
const PRESET_DIRECTIONS: Record<CameraPreset, [number, number, number]> = {
    front: [0.35, 0.45, 1],
    back: [-0.35, 0.45, -1],
    left: [-1, 0.45, 0.35],
    right: [1, 0.45, -0.35],
    top: [0, 1, 0.0001],
    bottom: [0, -1, 0.0001],
};

/**
 * Frames the box or flat dieline so every corner fits cleanly inside the 35° viewport.
 * Fits new boxes and presets while preserving the current zoom as the box opens or closes.
 */
function CameraRig({
    preset,
    bounds,
    sceneKey,
    progress,
    follow = false,
    reverseFront = false,
    centeredFront = false,
    faceOn = false,
}: {
    preset: CameraPreset;
    bounds: Box3;
    sceneKey: string;
    progress: number;
    /** Zoom out and in with the box as it opens and closes (its parts spread far wider than the closed box). */
    follow?: boolean;
    reverseFront?: boolean;
    centeredFront?: boolean;
    faceOn?: boolean;
}) {
    const camera = useThree((s) => s.camera);
    const controls = useThree((s) => s.controls) as unknown as { target: ThreeVector3; update: () => void } | null;
    const lastFramedRef = useRef<string | null>(null);
    const lastPresetSceneRef = useRef<string | null>(null);
    const lastProgressRef = useRef<number | null>(null);
    const lastFitRef = useRef<number | null>(null);

    const boundsKey = `${bounds.min.x.toFixed(1)},${bounds.min.y.toFixed(1)},${bounds.min.z.toFixed(1)}:${bounds.max.x.toFixed(1)},${bounds.max.y.toFixed(1)},${bounds.max.z.toFixed(1)}`;
    const presetSceneKey = `${preset}|${sceneKey}`;

    useEffect(() => {
        if (!controls) return;
        const progressChanged = lastProgressRef.current !== null && lastProgressRef.current !== progress;
        lastProgressRef.current = progress;
        const key = `${presetSceneKey}|${boundsKey}`;
        if (lastFramedRef.current === key) return;
        const resetDirection = lastPresetSceneRef.current !== presetSceneKey;
        lastFramedRef.current = key;
        lastPresetSceneRef.current = presetSceneKey;

        const centre = bounds.getCenter(new ThreeVector3());
        const dir = new ThreeVector3(...PRESET_DIRECTIONS[preset]).normalize();
        if (faceOn && preset === 'front') dir.set(...PRESET_DIRECTIONS.top).normalize();
        if (centeredFront && preset === 'front') dir.set(0, .48, 1).normalize();
        if (reverseFront) dir.set(-dir.x, dir.y, -dir.z);
        if (!resetDirection) {
            const currentDir = camera.position.clone().sub(controls.target);
            if (currentDir.lengthSq() > 1e-4) dir.copy(currentDir.normalize());
        }

        const persp = camera as PerspectiveCamera;
        const fit = () => computeFitDistance(bounds, dir, { fovDeg: persp.fov || 35, aspect: persp.aspect || 1, fillX: 0.78, fillY: 0.72 });
        const keep = progressChanged && !resetDirection;
        let distance = keep ? camera.position.distanceTo(controls.target) : fit();
        if (follow) {
            // The customer's own zoom is kept as a share of the distance that fits the box.
            const now = fit();
            distance = keep && lastFitRef.current ? (distance / lastFitRef.current) * now : now;
            lastFitRef.current = now;
        }
        if (persp.far < distance * 20) {
            persp.far = distance * 20;
            persp.updateProjectionMatrix();
        }

        camera.position.copy(centre).addScaledVector(dir, distance);
        camera.lookAt(centre);
        controls.target.copy(centre);
        controls.update();
    }, [preset, bounds, boundsKey, presetSceneKey, camera, controls, progress, follow, reverseFront, centeredFront, faceOn]);

    return null;
}

/** Everything the assembly currently occupies, in world mm (including hinged lids). */
function assemblyBounds(style: BoxStyle | undefined, result: DielineResult, thickness: number, progress: number): Box3 {
    const box = new Box3();
    for (const piece of buildAssembly(style, result, progress, thickness)) {
        box.union(pieceWorldBounds(piece));
    }
    return box;
}

/**
 * Soft studio reflections (three's built-in RoomEnvironment, nothing downloaded). Without an
 * environment, metals have nothing to reflect: gold / silver foil rendered dark brown, and
 * gloss, clearcoat and spot UV looked the same as matte.
 */
function StudioEnvironment() {
    const gl = useThree((s) => s.gl);
    const scene = useThree((s) => s.scene);

    useEffect(() => {
        const pmrem = new PMREMGenerator(gl);
        const room = new RoomEnvironment();
        const env = pmrem.fromScene(room, 0.04).texture;
        scene.environment = env;
        scene.environmentIntensity = ENVIRONMENT_INTENSITY;
        return () => {
            scene.environment = null;
            env.dispose();
            room.dispose();
            pmrem.dispose();
        };
    }, [gl, scene]);

    return null;
}

/** Brightness of the light that follows the camera (see HeadLight). */
const HEAD_LIGHT_INTENSITY = 0.95;
/** Added to it as the camera goes round behind the box, where the fixed lights do not reach. */
const HEAD_LIGHT_BEHIND = 1.2;

/**
 * A light that rides along with the camera, a little above and to the left of it, aimed at what
 * the camera looks at. The fixed studio lights all come from the front, so a panel turned away
 * from them (the back, a side, the bottom) was lit at about two thirds: artwork printed there
 * looked dull and dark next to the same artwork in the 2D editor. With this light, whichever
 * face the customer turns towards them shows its print in its true colours, while the fixed
 * lights still shade the faces turned away so the box keeps its depth.
 */
function HeadLight() {
    const light = useRef<DirectionalLight>(null);
    const up = useMemo(() => new ThreeVector3(), []);
    const right = useMemo(() => new ThreeVector3(), []);
    useFrame(({ camera, controls }) => {
        const l = light.current;
        if (!l) return;
        const target = (controls as unknown as { target?: ThreeVector3 } | null)?.target;
        const distance = target ? camera.position.distanceTo(target) : 500;
        up.setFromMatrixColumn(camera.matrixWorld, 1);
        right.setFromMatrixColumn(camera.matrixWorld, 0);
        l.position.copy(camera.position).addScaledVector(up, distance * 0.35).addScaledVector(right, -distance * 0.2);
        if (target) l.target.position.copy(target);
        const ahead = target && distance ? (camera.position.z - target.z) / distance : 1;
        l.intensity = HEAD_LIGHT_INTENSITY + HEAD_LIGHT_BEHIND * Math.max(0, Math.min(1, 0.5 - ahead));
        l.target.updateMatrixWorld();
    });
    return <directionalLight ref={light} intensity={HEAD_LIGHT_INTENSITY} />;
}

/** Exposes a synchronous high-res PNG capture function for the live WebGL viewport. */
function CaptureRig({ onRegisterCapture }: { onRegisterCapture?: (capture: (() => string | null) | null) => void }) {
    const gl = useThree((s) => s.gl);
    const scene = useThree((s) => s.scene);
    const camera = useThree((s) => s.camera);

    useEffect(() => {
        if (!onRegisterCapture) return;
        onRegisterCapture(() => {
            gl.render(scene, camera);
            return compositeStudioPng(gl.domElement, true);
        });
        return () => onRegisterCapture(null);
    }, [gl, scene, camera, onRegisterCapture]);

    return null;
}

const ENVIRONMENT_INTENSITY = 0.35;

/** Folding thickness used for an uploaded dieline (it has no box params). */
const UPLOADED_BOARD_MM = 0.5;

/**
 * Wraps a texture canvas for three.js and re-uploads it when the editor redraws it.
 * The inside sheet is drawn mirrored (as the editor shows it), so it is flipped back here.
 */
function useSheetTexture(canvas: HTMLCanvasElement | null | undefined, version: number, mirrored: boolean) {
    // (one texture per canvas; see PieceTextures for several printed parts)
    const invalidate = useThree((s) => s.invalidate);
    const maxAnisotropy = useThree((s) => s.gl.capabilities.getMaxAnisotropy());
    const texture = useMemo(() => {
        if (!canvas) return null;
        const t = new CanvasTexture(canvas);
        t.colorSpace = SRGBColorSpace;
        // As sharp as the GPU allows on faces seen at a slant (sides, top, a flap swinging shut).
        t.anisotropy = Math.max(1, maxAnisotropy);
        if (mirrored) {
            t.wrapS = RepeatWrapping;
            t.repeat.x = -1;
            t.offset.x = 1;
        }
        return t;
    }, [canvas, mirrored, maxAnisotropy]);

    useEffect(() => {
        if (texture) texture.needsUpdate = true;
        // The canvas is redrawn in place (e.g. colours cleared on a style change). Re-upload it
        // and request a frame, so an idle camera still shows the new texture instead of a stale one.
        invalidate();
    }, [texture, version, invalidate]);
    useEffect(() => () => texture?.dispose(), [texture]);
    return texture;
}

/** How strongly the emboss / deboss height map lifts the surface in the 3D view. */
const RELIEF_BUMP_SCALE = 4;

/** The emboss / deboss height map as a texture (linear data, not a colour image). */
function useReliefTexture(canvas: HTMLCanvasElement | null | undefined, version: number) {
    const invalidate = useThree((s) => s.invalidate);
    const texture = useMemo(() => (canvas ? new CanvasTexture(canvas) : null), [canvas]);
    useEffect(() => {
        if (texture) texture.needsUpdate = true;
        invalidate();
    }, [texture, version, invalidate]);
    useEffect(() => () => texture?.dispose(), [texture]);
    return texture;
}

export default function Preview3D({
    result: generatedResult,
    style,
    construction,
    textures,
    size,
    progress,
    material,
    finish,
    xRay = false,
    faceColors,
    cameraPreset,
    selectedPanelId,
    onSelectPanel,
    onRegisterCapture,
    onModelLoadError,
}: Props) {
    const containerRef = useRef<HTMLDivElement>(null);
    // Fold mapping (Sprint 3): an uploaded dieline is folded straight from its mapped panels,
    // so changing the base panel or an angle in FoldMappingPanel updates the 3D view live.
    const source = useEditorStore((s) => s.design.source);
    const updateModelUvLayout = useEditorStore((s) => s.updateModelUvLayout);
    const uploadedPanels = source.kind === 'uploaded-dieline' ? source.panels : null;
    const isGlbModel = source.kind === 'uploaded-model';
    const result = useMemo(
        () => (uploadedPanels ? (uploadedPanels.length ? buildDielineResult(uploadedPanels) : null) : generatedResult),
        [uploadedPanels, generatedResult],
    );
    // An uploaded dieline has no params: size the scene from its folded panels instead.
    const boxSize = useMemo(() => {
        if (isGlbModel) return { length: 160, width: 160, depth: 160, thickness: UPLOADED_BOARD_MM };
        if (size || !result) return size;
        const box = foldedBounds(result.panels, 1);
        return {
            length: box.max.x - box.min.x || 100,
            width: box.max.z - box.min.z || 100,
            depth: box.max.y - box.min.y || 50,
            thickness: UPLOADED_BOARD_MM,
        };
    }, [isGlbModel, size, result]);
    const pieces = useMemo(
        () => (!isGlbModel && result && boxSize ? buildAssembly(style, result, progress, boxSize.thickness) : []),
        [isGlbModel, result, style, progress, boxSize],
    );
    // The admin material library registers after first render: without subscribing, the
    // finish/bump memos kept the pre-library spec (plain, no kraft grain) for the session.
    const materialsVersion = useMaterialsVersion();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- materialsVersion is the registry change signal
    const finishProps = useMemo(() => resolveFinishProps(material, finish), [material, finish, materialsVersion]);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- materialsVersion is the registry change signal
    const bumpMap = useMemo(() => getMaterialBumpMap(material), [material, materialsVersion]);
    const corrugatedCore = hasCorrugatedCore(material, construction);
    const edgeTexture = useMemo(() => (corrugatedCore ? getCorrugatedEdgeTexture() : null), [corrugatedCore]);
    const closedOpaque = progress >= 0.99 && !xRay && material !== 'transparent' && !!edgeTexture;
    const thickness = boxSize?.thickness;
    const edgeCoverage = useMemo(() => closedOpaque && result && thickness
        ? assemblyEdgeCoverage(buildAssembly(style, result, 1, thickness), thickness)
        : undefined, [closedOpaque, result, thickness, style]);
    const extent = boxSize ? Math.max(boxSize.length, boxSize.width, boxSize.depth) : 200;
    const cameraBounds = useMemo(() => {
        if (isGlbModel) {
            const half = extent * 0.5;
            return new Box3(new ThreeVector3(-half, 0, -half), new ThreeVector3(half, extent, half));
        }
        return result && boxSize ? assemblyBounds(style, result, boxSize.thickness, progress) : null;
    }, [isGlbModel, extent, result, style, boxSize, progress]);
    const frameExtent = useMemo(() => {
        if (!cameraBounds) return extent;
        const s = cameraBounds.getSize(new ThreeVector3());
        return Math.max(s.x, s.y, s.z, extent);
    }, [cameraBounds, extent]);
    // A closed box can be much smaller than its extended tray or hinged lid.
    // Follow the measured assembly through the full motion, retaining manual zoom.
    const measuredRigid = source.kind === 'parametric' && source.params.construction === 'rigid' &&
        (source.params.rigidCoreProfile !== undefined || ((style === 'rigid-drawer' || style === 'long-sleeve-drawer') && !!source.params.flapSizes?.standard));
    const sceneKey =
        source.kind === 'uploaded-model'
            ? `glb:${source.glbUrl}`
            : source.kind === 'uploaded-dieline'
              ? `upload:${source.fileId}`
              : `param:${style ?? ''}:${JSON.stringify(source.kind === 'parametric' ? source.params.options : null)}`;

    const mainSurface = textures?.surfaces.main ?? (textures ? Object.values(textures.surfaces)[0] : undefined);

    const handleUvExtracted = (uvLayout: UvFace[]) => {
        if (source.kind === 'uploaded-model' && uvLayout.length > 0 && source.uvLayout.length === 0) {
            updateModelUvLayout(uvLayout);
        }
    };

    return (
        <div ref={containerRef} className="relative h-full w-full">
            <Canvas
                shadows="percentage"
                dpr={[1, 2]}
                camera={{ fov: 35, near: 1, far: frameExtent * 50, position: [frameExtent, frameExtent, frameExtent * 2] }}
                onPointerMissed={() => onSelectPanel?.(null)}
                // Neutral (Khronos PBR) tone mapping keeps panel colours true to the picked hex;
                // the default ACES Filmic desaturates and hue-shifts saturated colours (blue → cyan).
                gl={{ preserveDrawingBuffer: true, antialias: true, alpha: true, toneMapping: NeutralToneMapping }}
            >
                {/* Transparent: the studio gradient behind the canvas is CSS (.editor-studio). */}
                {/* Neutral grey bounce from below: a blue-violet ground colour turned the box's underside navy. */}
                {/* Softer ambient + a key light from the upper left: top, front and side faces read as different
                    shades instead of one flat white (a white box on a light studio was hard to see). */}
                <hemisphereLight args={['#ffffff', '#9aa3ad', 0.4]} />
                <StudioEnvironment />
                <CaptureRig onRegisterCapture={onRegisterCapture} />
                {/* Kept below full white: with more light the top, front and inside of a blank white box all clip to the
                    same white and its parts cannot be told apart. */}
                {/* Most of the light on the face in view comes with the camera (HeadLight), so print
                    reads true on every side; the fixed lights below are softer and only shade. */}
                <HeadLight />
                <directionalLight
                    position={[-frameExtent * 1.1, frameExtent * 2.4, frameExtent * 1.4]}
                    intensity={1.25}
                    castShadow
                    shadow-mapSize={[2048, 2048]}
                    shadow-camera-left={-frameExtent * 2}
                    shadow-camera-right={frameExtent * 2}
                    shadow-camera-top={frameExtent * 2}
                    shadow-camera-bottom={-frameExtent * 2}
                    shadow-camera-far={frameExtent * 10}
                    // World units are mm; these stop self-shadow stripes ("acne") on thin boards.
                    shadow-bias={-0.0005}
                    shadow-normalBias={0.6}
                />
                <directionalLight position={[frameExtent * 1.5, frameExtent * 0.6, frameExtent * 0.4]} intensity={0.2} />
                {/* A soft fill from below and in front: with only the hemisphere's ground bounce the
                    bottom (seen from below while its flaps close) was a dull grey slab, not white board. */}
                <directionalLight position={[frameExtent * 0.5, -frameExtent * 2, frameExtent * 0.6]} intensity={0.75} />

                {isGlbModel && source.glbUrl && (
                    <GlbViewer
                        glbUrl={source.glbUrl}
                        extent={extent}
                        textureCanvas={mainSurface?.outside}
                        textureVersion={textures?.version ?? 0}
                        reliefCanvas={mainSurface?.relief}
                        bumpMap={bumpMap}
                        finishProps={finishProps}
                        outsideColor={materialColor(material, 'outside')}
                        xRay={xRay}
                        transparent={material === 'transparent'}
                        selectedPanelId={selectedPanelId}
                        onSelectPanel={onSelectPanel}
                        onUvLayoutExtracted={handleUvExtracted}
                        onLoadError={onModelLoadError}
                    />
                )}

                {!isGlbModel &&
                    boxSize &&
                    pieces.map((piece) => (
                        <PieceBox
                            key={piece.key}
                            piece={piece}
                            textures={textures?.surfaces[piece.surface ?? piece.key]}
                            version={textures?.version ?? 0}
                            thickness={boxSize.thickness}
                            construction={construction}
                            material={material}
                            finishProps={finishProps}
                            bumpMap={bumpMap}
                            edgeTexture={edgeTexture}
                            edgeCoverage={edgeCoverage?.get(piece.key)}
                            xRay={xRay}
                            faceColors={faceColors}
                            selectedPanelId={selectedPanelId}
                            onSelectPanel={onSelectPanel}
                        />
                    ))}

                <ContactShadows
                    position={[0, -0.5, 0]}
                    scale={frameExtent * 6}
                    far={frameExtent}
                    blur={2.2}
                    opacity={0.85}
                    color="#0b3b38"
                    resolution={512}
                />
                {/* Drag rotates, scroll zooms (OrbitControls defaults). The zoom-out limit follows the
                    assembly actually on show: a flat 163020 sheet is ~8x the closed cube, and the
                    fit distance on a narrow panel passed extent*20, so the controls clamped the
                    camera back in and clipped the sheet. */}
                <OrbitControls makeDefault enableDamping minDistance={extent * 0.1} maxDistance={Math.max(extent * 20, frameExtent * 3)} />
                {cameraBounds && <CameraRig preset={cameraPreset} bounds={cameraBounds} sceneKey={sceneKey + (result?.previewTemplate ?? '') + (measuredRigid ? ':rigid' : '')} progress={progress} faceOn={result?.previewTemplate === 187000} centeredFront={measuredRigid || style === 'flip-cover-151070'} follow={measuredRigid || !!result?.previewTemplate || style === 'flip-cover-151070' || style === 'rigid-tube' || style === 'cube' || style === 'square-mailer' || style === 'flip-top-insert' || style === 'gift-sleeve' || style === 'tuck-top-display' || style === 'hex-lid-base' || style === 'flower-lid-base' || style === 'polygonal-lid-181220' || style === 'tree-holiday' || style === 'tuck-round-lock' || style === 'flip-top-renovate' || style === 'tuck-lid-110090' || style === 'roll-lid-base' || style === 'lock-lid-base' || style === 'flip-top-easy' || style === 'rigid-double-door' || style === 'rigid-double-door-open' || style === 'rigid-magnetic-gift' || style === 'long-sleeve-drawer' || style === 'christmas-heart-112060' || style === 'fefco-0421' || style === 'flip-top-rectangle-150083' || style === 'rigid-flip-magnetic' || style === 'four-sided-corner-flip-top' || style === 'lotion-lid-36601009' || style === 'square-lid-base' || style === 'fefco-0300' || style === 'fefco-0331'} reverseFront={style === 'burger' || style === 'hinged-lid-tray'} />}
                {cameraBounds && <CameraRig preset={cameraPreset} bounds={cameraBounds} sceneKey={sceneKey + (result?.previewTemplate ?? '') + (measuredRigid ? ':rigid' : '')} progress={progress} faceOn={result?.previewTemplate === 187000} centeredFront={measuredRigid || style === 'flip-cover-151070'} follow={measuredRigid || !!result?.previewTemplate || style === 'flip-cover-151070' || style === 'rigid-tube' || style === 'cube' || style === 'square-mailer' || style === 'flip-top-insert' || style === 'gift-sleeve' || style === 'tuck-top-display' || style === 'hex-lid-base' || style === 'flower-lid-base' || style === 'double-ears-lid-base' || style === 'tree-holiday' || style === 'tuck-round-lock' || style === 'flip-top-renovate' || style === 'tuck-lid-110090' || style === 'roll-lid-base' || style === 'lock-lid-base' || style === 'flip-top-easy' || style === 'rigid-double-door' || style === 'rigid-double-door-open' || style === 'rigid-magnetic-gift' || style === 'fefco-0300' || style === 'fefco-0331'} reverseFront={style === 'burger' || style === 'hinged-lid-tray'} />}
                {cameraBounds && <CameraRig preset={cameraPreset} bounds={cameraBounds} sceneKey={sceneKey + (result?.previewTemplate ?? '') + (measuredRigid ? ':rigid' : '')} progress={progress} faceOn={result?.previewTemplate === 187000} centeredFront={measuredRigid || style === 'flip-cover-151070'} follow={measuredRigid || !!result?.previewTemplate || style === 'flip-cover-151070' || style === 'rigid-tube' || style === 'cube' || style === 'square-mailer' || style === 'flip-top-insert' || style === 'gift-sleeve' || style === 'tuck-top-display' || style === 'hex-lid-base' || style === 'flower-lid-base' || style === 'tree-holiday' || style === 'tuck-round-lock' || style === 'tuck-snap-lock' || style === 'flip-top-renovate' || style === 'tuck-lid-110090' || style === 'roll-lid-base' || style === 'lock-lid-base' || style === 'flip-top-easy' || style === 'rigid-double-door' || style === 'rigid-double-door-open' || style === 'rigid-magnetic-gift' || style === 'rigid-flip-magnetic' || style === 'fefco-0300' || style === 'fefco-0331'} reverseFront={style === 'burger' || style === 'hinged-lid-tray'} />}
            </Canvas>
        </div>
    );
}

/** One assembly piece with its own outside / inside sheet textures. */
function PieceBox({
    piece,
    textures,
    version,
    thickness,
    construction,
    material,
    finishProps,
    bumpMap,
    edgeTexture,
    edgeCoverage,
    xRay,
    faceColors,
    selectedPanelId,
    onSelectPanel,
}: {
    piece: AssemblyPiece;
    textures?: { outside: HTMLCanvasElement | null; inside: HTMLCanvasElement | null; relief?: HTMLCanvasElement | null };
    version: number;
    thickness: number;
    construction?: BoxParams['construction'];
    material: string;
    finishProps: ResolvedFinishProps;
    bumpMap: Texture | null;
    edgeTexture: Texture | null;
    edgeCoverage?: EdgeCoverage;
    xRay: boolean;
    faceColors: Record<string, string>;
    selectedPanelId: string | null;
    onSelectPanel?: (id: string | null, side?: 'inside' | 'outside') => void;
}) {
    const outsideTexture = useSheetTexture(textures?.outside, version, false);
    const insideTexture = useSheetTexture(textures?.inside, version, true);
    const reliefTexture = useReliefTexture(textures?.relief, version);
    return (
        <FoldedBox
            result={piece.result}
            skin={piece.skin}
            wrapCoverEdge={piece.wrapCoverEdge}
            orientation={piece.orientation}
            position={piece.position}
            scale={piece.scale}
            plainEdges={piece.plainEdges}
            seam={piece.seam}
            hingeRotation={piece.hingeRotation}
            progress={piece.fold}
            outsideTexture={outsideTexture}
            insideTexture={insideTexture}
            // Emboss / deboss relief wins over the paper grain (one bump map per face).
            bumpMap={reliefTexture ?? bumpMap}
            edgeTexture={edgeTexture}
            edgeCoverage={edgeCoverage}
            finishProps={reliefTexture ? { ...finishProps, bumpScale: RELIEF_BUMP_SCALE } : finishProps}
            transparent={material === 'transparent'}
            xRay={xRay}
            thickness={piece.thickness ?? thickness}
            construction={construction}
            outsideColor={materialColor(material, 'outside')}
            insideColor={materialColor(material, 'inside')}
            faceColors={faceColors}
            selectedPanelId={selectedPanelId}
            onSelectPanel={(id, side) => onSelectPanel?.(id, side)}
        />
    );
}
