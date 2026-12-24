import FoldMappingPanel from '@/components/preview3d/FoldMappingPanel';
import PhotoMockupViewer from '@/components/preview3d/PhotoMockupViewer';
import type { SheetTextures } from '@/hooks/use-sheet-textures';
import { boardThickness, sheetBoxes, toMm } from '@/lib/dieline';
import { faceColorFor } from '@/lib/faceColors';
import { materialColor } from '@/lib/three/materials';
import { defaultMockupQuad } from '@/lib/three/perspective';
import { downloadDataUrl } from '@/lib/three/screenshot';
import { cn } from '@/lib/utils';
import { surfaceObjects, useEditorStore, type CameraPreset } from '@/store/useEditorStore';
import type { BoxParams, DielineResult } from '@/types/design';
import { AlertTriangle, Camera, Eye, Layers, Loader2, MousePointerClick, Package, PackageOpen, Pause, Play, Ruler, X } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { LOW_PRINT_DPI, lowDpiImages } from './objects';
import { formatSheetStatSize } from './sheetStatSize';
import { OnboardingCoachmark, type useOnboardingTour } from './OnboardingTour';

// Three.js is large; load the 3D view in its own chunk so the 2D editor paints first.
const Preview3D = lazy(() => import('@/components/preview3d/Preview3D'));

const PRESETS: { id: CameraPreset; label: string; short: string }[] = [
    { id: 'front', label: 'Front', short: 'F' },
    { id: 'back', label: 'Back', short: 'B' },
    { id: 'left', label: 'Left', short: 'L' },
    { id: 'right', label: 'Right', short: 'R' },
    { id: 'top', label: 'Top', short: 'T' },
    { id: 'bottom', label: 'Bottom', short: 'Bt' },
];

const CUBE_FACES: Record<CameraPreset, string> = {
    front: '4,9 15,9 15,20 4,20',
    back: '9,4 20,4 20,15 9,15',
    left: '4,9 9,4 9,15 4,20',
    right: '15,9 20,4 20,15 15,20',
    top: '4,9 9,4 20,4 15,9',
    bottom: '4,20 9,15 20,15 15,20',
};

/** A cube with the face the camera looks at filled in; faces at the back show with dashed edges. */
function ViewIcon({ view }: { view: CameraPreset }) {
    return (
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" aria-hidden>
            <polygon points={CUBE_FACES[view]} fill="currentColor" fillOpacity={0.35} stroke="none" />
            <path d="M9 4v11M9 15h11M9 15l-5 5" strokeDasharray="1.6 1.6" strokeOpacity={0.55} />
            <path d="M4 9h11v11H4zM4 9l5-5h11l-5 5M20 4v11l-5 5" />
        </svg>
    );
}

type Props = {
    /** The whole box (all parts), for the 3D view. */
    result: DielineResult | null;
    /** The sheet shown in the editor (the active part of a rigid box). */
    sheetResult?: DielineResult | null;
    sheetProductSlug?: string | null;
    params: BoxParams | null;
    textures?: SheetTextures | null;
    open?: boolean;
    onClose?: () => void;
    onRegisterCapture?: (fn: (() => string | null) | null) => void;
    tour?: ReturnType<typeof useOnboardingTour>;
};

function Card({ title, icon, children, aside }: { title: string; icon?: ReactNode; children: ReactNode; aside?: ReactNode }) {
    return (
        <section className="shrink-0 rounded-2xl border border-slate-200/80 bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-xs font-bold tracking-[0.08em] text-slate-400 uppercase">
                    {icon}
                    {title}
                </h3>
                {aside}
            </div>
            {children}
        </section>
    );
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
    return (
        <div className="rounded-xl bg-slate-50 px-3 py-2.5">
            <div className="text-[11px] font-medium text-slate-500">{label}</div>
            <div className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">{value}</div>
        </div>
    );
}

export default function RightPanel({ result, sheetResult, sheetProductSlug, params, textures, open = false, onClose, onRegisterCapture, tour }: Props) {
    const sheet = sheetResult ?? result;
    const activeSide = useEditorStore((s) => s.activeSide);
    const setActiveSide = useEditorStore((s) => s.setActiveSide);
    const foldProgress = useEditorStore((s) => s.foldProgress);
    const xRay = useEditorStore((s) => s.xRay);
    const toggleXRay = useEditorStore((s) => s.toggleXRay);
    const cameraPreset = useEditorStore((s) => s.cameraPreset);
    const setCameraPreset = useEditorStore((s) => s.setCameraPreset);
    const source = useEditorStore((s) => s.design.source);
    const updateUploadedPanels = useEditorStore((s) => s.updateUploadedPanels);
    const updateMockupQuad = useEditorStore((s) => s.updateMockupQuad);
    const designName = useEditorStore((s) => s.designMeta.name);
    const material = useEditorStore((s) => s.design.material);
    const finish = useEditorStore((s) => s.design.finish);
    const faceColors = useEditorStore((s) => s.design.faceColors);
    const setFaceColor = useEditorStore((s) => s.setFaceColor);
    const selectedPanelId = useEditorStore((s) => s.selectedPanelId);
    const setSelectedPanelId = useEditorStore((s) => s.setSelectedPanelId);
    const activePart = useEditorStore((s) => s.activePart);
    const setSelectedObjectIds = useEditorStore((s) => s.setSelectedObjectIds);
    const objects = useEditorStore((s) => surfaceObjects(s.design, activePart, activeSide));
    const dpiWarnings = useMemo(() => lowDpiImages(objects), [objects]);
    const captureRef = useRef<(() => string | null) | null>(null);
    const [modelError, setModelError] = useState<string | null>(null);

    const registerCapture = useCallback(
        (fn: (() => string | null) | null) => {
            captureRef.current = fn;
            onRegisterCapture?.(fn);
        },
        [onRegisterCapture],
    );

    const downloadScreenshot = () => {
        const dataUrl = captureRef.current?.();
        if (!dataUrl) return;
        const base = (designName || params?.style || 'dieline').toLowerCase().replace(/[^a-z0-9-_]+/g, '-');
        const suffix = source.kind === 'photo-mockup' ? 'mockup' : '3d';
        downloadDataUrl(`${base}-${suffix}.png`, dataUrl);
    };

    const size = useMemo(
        () =>
            params
                ? {
                      length: toMm(params.length, params.unit),
                      width: toMm(params.width, params.unit),
                      depth: toMm(params.depth, params.unit),
                      // A rigid box in 3D is as thick as the greyboard its dieline is drawn for.
                      thickness: toMm(boardThickness(params), params.unit),
                  }
                : null,
        [params],
    );

    const rigid = !!result?.parts?.length;
    const isPhotoMockup = source.kind === 'photo-mockup';
    const isGlbModel = source.kind === 'uploaded-model';
    const selectedPanel = result?.panels.find((p) => p.id === selectedPanelId) ?? null;

    const studioCard = (
        <section className="relative shrink-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-2 shadow-sm shadow-slate-900/[0.03]">
            <div className="flex flex-col gap-3">
                <div className="editor-studio relative h-60 w-full overflow-hidden rounded-xl ring-1 ring-slate-900/5">
                    <div className="pointer-events-none absolute top-2.5 left-2.5 z-10 flex items-center gap-1.5 rounded-full bg-white/85 px-2.5 py-1 text-[10px] font-semibold tracking-wide text-slate-700 uppercase shadow-sm ring-1 ring-slate-900/5 backdrop-blur">
                        <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />
                        {isPhotoMockup ? 'Photo Mockup' : isGlbModel ? '3D Model' : 'Live 3D'}
                    </div>
                    <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1">
                        <button
                            type="button"
                            onClick={downloadScreenshot}
                            title={isPhotoMockup ? 'Export mockup PNG' : 'Export 3D PNG screenshot'}
                            className="flex items-center gap-1 rounded-full bg-white/85 px-2 py-1 text-[10px] font-semibold tracking-wide text-slate-700 uppercase shadow-sm ring-1 ring-slate-900/5 backdrop-blur transition hover:bg-white focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none"
                        >
                            <Camera className="size-3" />
                            PNG
                        </button>
                        {!isPhotoMockup && (
                            <button
                                type="button"
                                onClick={toggleXRay}
                                className={cn(
                                    'flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-semibold tracking-wide uppercase shadow-sm ring-1 backdrop-blur transition focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none',
                                    xRay ? 'bg-brand-900 text-white ring-white/30' : 'bg-white/85 text-slate-700 ring-slate-900/5 hover:bg-white',
                                )}
                            >
                                <Eye className="size-3" />
                                X-Ray
                            </button>
                        )}
                    </div>
                    {isPhotoMockup ? (
                        <PhotoMockupViewer
                            photoUrl={source.photoUrl}
                            quad={source.quad}
                            textures={textures}
                            onChangeQuad={updateMockupQuad}
                            onResetQuad={() => updateMockupQuad(defaultMockupQuad())}
                            onRegisterCapture={registerCapture}
                        />
                    ) : (
                        <>
                            <Suspense fallback={<div className="flex h-full items-center justify-center text-xs text-white/80">Loading 3D…</div>}>
                                <Preview3D
                                    result={result}
                                    style={params?.style}
                                    construction={params?.construction}
                                    textures={textures}
                                    size={size}
                                    progress={foldProgress}
                                    material={material}
                                    finish={finish}
                                    xRay={xRay}
                                    faceColors={faceColors}
                                    cameraPreset={cameraPreset}
                                    selectedPanelId={selectedPanelId}
                                    onSelectPanel={(id, side) => {
                                        const innerWall = id?.match(/^drawer-(top|bottom|left|right)-wall$/);
                                        if (params?.style === 'rigid-magnetic' && side === 'inside' && innerWall) {
                                            const turnInId = `drawer-${innerWall[1]}-tab`;
                                            if (result?.panels.some((panel) => panel.id === turnInId && panel.part === 'base')) {
                                                setActiveSide('outside');
                                                setSelectedPanelId(turnInId);
                                                return;
                                            }
                                        }
                                        // The cover's bottom panel continues underneath the tray.
                                        // Its exposed face and edges belong to the cover wrap.
                                        if (params?.style === 'rigid-magnetic' && id === 'lid-bottom') {
                                            setActiveSide('outside');
                                            setSelectedPanelId(id);
                                            return;
                                        }
                                        const clickedPanel = id ? result?.panels.find((panel) => panel.id === id) : undefined;
                                        if (params?.style === 'rigid-magnetic'
                                            && (clickedPanel?.part === 'liner' || clickedPanel?.part === 'lid-liner')) {
                                            setActiveSide('inside');
                                            setSelectedPanelId(id);
                                            return;
                                        }
                                        if (side && (params?.style === 'rigid-drawer' || params?.style === 'rigid-magnetic')) setActiveSide(side);
                                        setSelectedPanelId(id);
                                    }}
                                    onRegisterCapture={registerCapture}
                                    onModelLoadError={setModelError}
                                />
                            </Suspense>
                            {!result && !isGlbModel && (
                                <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-xs text-white/80">
                                    3D preview appears when this box style has a dieline.
                                </div>
                            )}
                            {modelError && isGlbModel && (
                                <div className="absolute inset-x-4 bottom-16 rounded-xl bg-rose-950/90 p-2.5 text-center text-xs text-rose-200">
                                    {modelError}
                                </div>
                            )}
                        </>
                    )}
                </div>

                {/* Camera presets, docked at the bottom of the 3D viewer */}
                {!isPhotoMockup && (
                    <div className="grid grid-cols-3 gap-1.5">
                        {PRESETS.map((p) => {
                            const active = cameraPreset === p.id;
                            return (
                                <button
                                    key={p.id}
                                    type="button"
                                    title={`${p.label} view`}
                                    aria-pressed={active}
                                    onClick={() => setCameraPreset(p.id)}
                                    className={cn(
                                        'focus-visible:ring-brand-400 flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition focus-visible:ring-2 focus-visible:outline-none',
                                        active
                                            ? 'bg-brand-600 ring-brand-300 text-white shadow-md ring-2'
                                            : 'bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                                    )}
                                >
                                    <ViewIcon view={p.id} />
                                    {p.label}
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Fold / Open / Play / Close inside the same 3D container */}
            {!isPhotoMockup && !isGlbModel && <FoldControls style={params?.style} rigid={rigid} />}
        </section>
    );

    return (
        <>
            {open && <div aria-hidden onClick={onClose} className="fixed inset-0 top-16 z-20 bg-slate-950/25 backdrop-blur-[1px] xl:hidden" />}
            <aside
                aria-label="3D preview and inspector"
                className={cn(
                    'fixed inset-y-0 top-16 right-0 z-30 flex w-[300px] max-w-[92vw] shrink-0 flex-col gap-2.5 overflow-y-auto border-l border-slate-200/80 bg-slate-50/95 p-2.5 shadow-2xl transition-transform duration-200 ease-out [scrollbar-width:thin] sm:w-[320px] xl:static xl:z-auto xl:h-full xl:translate-x-0 xl:bg-slate-50/80 xl:shadow-none',
                    open ? 'translate-x-0' : 'translate-x-full xl:translate-x-0',
                )}
            >
                {onClose && (
                    <div className="flex items-center justify-between px-1 xl:hidden">
                        <span className="text-xs font-bold tracking-wide text-slate-500 uppercase">3D Preview & Export</span>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Close inspector drawer"
                            className="flex size-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500/60 focus-visible:outline-none"
                        >
                            <X className="size-4" />
                        </button>
                    </div>
                )}

                {tour ? (
                    <OnboardingCoachmark stepId="preview-3d" tour={tour}>
                        {studioCard}
                    </OnboardingCoachmark>
                ) : (
                    studioCard
                )}

                {source.kind === 'uploaded-dieline' && (
                    <FoldMappingPanel
                        panels={source.panels}
                        selectedPanelId={selectedPanelId}
                        onSelectPanel={setSelectedPanelId}
                        onChangePanels={(panels) => updateUploadedPanels(panels, true)}
                    />
                )}

                {/* Selected panel */}
                <Card title="Panel" icon={<MousePointerClick className="size-3.5" />}>
                    {selectedPanel ? (
                        <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                                <div className="truncate text-sm font-semibold text-slate-900">{selectedPanel.name}</div>
                                <div className="text-[11px] text-slate-500">Fill colour · {activeSide}</div>
                            </div>
                            <label
                                className="relative size-10 shrink-0 cursor-pointer overflow-hidden rounded-xl border border-slate-200 shadow-inner"
                                style={{ background: faceColorFor(faceColors, activeSide, selectedPanel.id) ?? materialColor(material, activeSide) }}
                            >
                                <input
                                    type="color"
                                    aria-label={`${selectedPanel.name} colour`}
                                    value={toHexColor(faceColorFor(faceColors, activeSide, selectedPanel.id) ?? materialColor(material, activeSide))}
                                    onChange={(e) => setFaceColor(selectedPanel.id, e.target.value)}
                                    className="absolute inset-0 cursor-pointer opacity-0"
                                />
                            </label>
                        </div>
                    ) : (
                        <p className="text-xs leading-relaxed text-slate-500">Click a panel on the dieline or on the 3D box to colour it.</p>
                    )}
                </Card>

                {/* Sheet facts */}
                {sheet && (
                    <Card title="Sheet" icon={<Ruler className="size-3.5" />}>
                        <div className="grid grid-cols-2 gap-2">
                            {(sheet.editorHeight || sheet.editorWidth) && (
                                <Stat label="Editor size" value={`${sheet.editorWidth ?? sheet.overallSize.width} × ${sheet.editorHeight?.labelMm ?? sheet.overallSize.height} mm`} />
                            )}
                            {(sheet.editorStack ?? sheetBoxes(sheet)).map((box) => (
                                <Stat
                                    key={box.part ?? 'sheet'}
                                    label={box.part ? `${box.part[0].toUpperCase()}${box.part.slice(1)} flat size` : sheet.editorHeight || sheet.editorWidth ? 'Cut size' : 'Flat size'}
                                    value={
                                        <>
                                            {sheet.editorHeight && sheet.editorHeight.mm === box.height
                                                ? `${Number(box.width.toFixed(3))} × ${Number(box.height.toFixed(3))}`
                                                : formatSheetStatSize(params ? sheetProductSlug : null, box)}
                                            <span className="ml-0.5 text-[10px] font-medium text-slate-400">mm</span>
                                        </>
                                    }
                                />
                            ))}
                            <Stat label="Panels" value={sheet.panels.length} />
                        </div>
                        <div className="mt-3 flex items-center justify-between gap-x-2">
                            <Legend color="#1e3a8a" label="Cut" />
                            <Legend color="#ef4444" label="Crease" dashed />
                            <Legend color="#be123c" label="Bleed" />
                            <Legend color="#22c55e" label="Safe" dashed />
                            {sheet.panels.some((p) => p.id.includes('turnin-')) && <Legend color="#d97706" label="Turn-in" dashed />}
                        </div>
                    </Card>
                )}

                {dpiWarnings.length > 0 && (
                    <Card
                        title="Print quality"
                        icon={<AlertTriangle className="size-3.5 text-amber-500" />}
                        aside={
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700 tabular-nums">
                                {dpiWarnings.length} low DPI
                            </span>
                        }
                    >
                        <p className="mb-2 text-xs text-slate-600">Images below 300 DPI may print blurry. Click an item to select and resize it.</p>
                        <ul className="flex flex-col gap-1.5">
                            {dpiWarnings.map(({ object, dpi }, idx) => (
                                <li key={object.id}>
                                    <button
                                        type="button"
                                        onClick={() => setSelectedObjectIds([object.id])}
                                        className={cn(
                                            'flex w-full items-center justify-between rounded-xl border px-2.5 py-1.5 text-left text-xs transition hover:border-slate-300',
                                            dpi < LOW_PRINT_DPI
                                                ? 'border-rose-200 bg-rose-50/60 text-rose-800'
                                                : 'border-amber-200 bg-amber-50/60 text-amber-800',
                                        )}
                                    >
                                        <span className="truncate font-medium">{String(object.props.name || `Image ${idx + 1}`)}</span>
                                        <span className="font-bold tabular-nums">{dpi} DPI</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </Card>
                )}

                {result?.chipboard && (
                    <Card title="Chipboard cutting list" icon={<Layers className="size-3.5" />}>
                        <ul className="divide-y divide-slate-100 text-xs">
                            {result.chipboard.map((c) => (
                                <li key={c.name} className="flex items-center justify-between gap-2 py-1.5">
                                    <span className="text-slate-600">{c.name}</span>
                                    <span className="flex items-center gap-2 font-semibold text-slate-900 tabular-nums">
                                        {c.width} × {c.height}
                                        <span className="rounded-md bg-slate-100 px-1.5 py-px text-[10px] font-bold text-slate-500">
                                            ×{c.quantity}
                                        </span>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </Card>
                )}
            </aside>
        </>
    );
}

/** Integrated Fold slider + Open / Play / Close controls inside the 3D container. */
function FoldControls({ style, rigid }: { style?: BoxParams['style']; rigid: boolean }) {
    const foldProgress = useEditorStore((s) => s.foldProgress);
    const setFoldProgress = useEditorStore((s) => s.setFoldProgress);
    const [animatingTo, setAnimatingTo] = useState<number | null>(null);
    const [playing, setPlaying] = useState(false);
    const rafRef = useRef<number | null>(null);
    const timerRef = useRef<number | null>(null);
    const playingRef = useRef(false);

    const cancelAnimation = () => {
        playingRef.current = false;
        setPlaying(false);
        if (rafRef.current !== null) {
            cancelAnimationFrame(rafRef.current);
            rafRef.current = null;
        }
        if (timerRef.current !== null) {
            window.clearTimeout(timerRef.current);
            timerRef.current = null;
        }
    };

    useEffect(() => cancelAnimation, []);

    const runStep = (target: number, onDone?: () => void) => {
        const start = useEditorStore.getState().foldProgress;
        const dist = Math.abs(target - start);
        if (dist < 0.001) {
            setFoldProgress(target);
            setAnimatingTo(null);
            onDone?.();
            return;
        }
        // A paper tube, a cake bag, a tuck top display, a cube box and a double-walled box with lid are put together one step after another: give each its time.
        const fullDurationMs = style === 'hex-lid-base' || style === 'roll-lid-base' || style === 'lock-lid-base' || style === 'flower-lid-base' || style === 'square-lid-base' || style === 'four-sided-corner-flip-top' || style === 'double-ears-lid-base' || style === 'flip-top-easy' || style === 'tuck-top-display' || style === 'cube' || style === 'square-mailer' || style === 'flip-top-insert' || style === 'gift-sleeve' || style === 'cake-gable' || style === 'polygonal-lid-181220' ? 8000 : style === 'rigid-tube' || style === 'cake-bag' ? 6000 : rigid ? 1600 : 3400;
        const durationMs = Math.max(280, fullDurationMs * dist);
        const startedAt = performance.now();
        setAnimatingTo(target);

        const tick = (now: number) => {
            const t = Math.min(1, (now - startedAt) / durationMs);
            setFoldProgress(start + (target - start) * t);
            if (t < 1) {
                rafRef.current = requestAnimationFrame(tick);
            } else {
                rafRef.current = null;
                setFoldProgress(target);
                setAnimatingTo(null);
                onDone?.();
            }
        };

        rafRef.current = requestAnimationFrame(tick);
    };

    const animateTo = (target: number) => {
        cancelAnimation();
        runStep(target);
    };

    const togglePlay = () => {
        if (playingRef.current) {
            cancelAnimation();
            setAnimatingTo(null);
            return;
        }
        cancelAnimation();
        playingRef.current = true;
        setPlaying(true);

        const loop = (nextTarget: 0 | 1) => {
            if (!playingRef.current) return;
            runStep(nextTarget, () => {
                if (!playingRef.current) return;
                timerRef.current = window.setTimeout(() => {
                    loop(nextTarget === 1 ? 0 : 1);
                }, 650);
            });
        };

        const current = useEditorStore.getState().foldProgress;
        loop(current >= 0.95 ? 0 : 1);
    };

    const percent = Math.round(foldProgress * 100);
    const isOpen = percent === 0;
    const isClosed = percent === 100;

    return (
        <div className="mt-3 border-t border-slate-100 pt-3">
            <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                    {(style === 'rigid-drawer' || style === 'long-sleeve-drawer' || style === 'drawer-gift-36021001') ? 'Drawer' : (style === 'rigid-double-door' || style === 'rigid-double-door-open') ? 'Doors' : rigid && style !== 'rigid-tube' ? 'Lid' : 'Fold'}
                </span>
                <span className="bg-brand-50 text-brand-700 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums">
                    {percent}%
                </span>
            </div>
            <div className="relative">
                <input
                    id="fold-progress"
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={foldProgress}
                    aria-label="Open or close the box"
                    onChange={(e) => {
                        cancelAnimation();
                        setAnimatingTo(null);
                        setFoldProgress(Number(e.target.value));
                    }}
                    className="fold-range w-full cursor-pointer"
                    style={{ background: `linear-gradient(90deg, #135f58 0%, #269486 ${percent}%, #dcebe8 ${percent}%, #e9eff1 100%)` }}
                />
            </div>
            <div className="mt-2.5 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1" role="group" aria-label="Animate the box">
                <button
                    type="button"
                    onClick={() => animateTo(0)}
                    aria-pressed={isOpen}
                    className={cn(
                        'focus-visible:ring-brand-500/60 flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition focus-visible:ring-2 focus-visible:outline-none',
                        !playing && (isOpen || animatingTo === 0)
                            ? 'text-brand-700 bg-white shadow-sm ring-1 ring-slate-900/5'
                            : 'text-slate-500 hover:text-slate-900',
                    )}
                >
                    {animatingTo === 0 && !playing ? <Loader2 className="size-3.5 animate-spin" /> : <PackageOpen className="size-3.5" />}
                    Open
                </button>
                <button
                    type="button"
                    onClick={togglePlay}
                    aria-pressed={playing}
                    className={cn(
                        'focus-visible:ring-brand-500/60 flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition focus-visible:ring-2 focus-visible:outline-none',
                        playing ? 'bg-brand-700 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900',
                    )}
                >
                    {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
                    {playing ? 'Pause' : 'Play'}
                </button>
                <button
                    type="button"
                    onClick={() => animateTo(1)}
                    aria-pressed={isClosed}
                    className={cn(
                        'focus-visible:ring-brand-500/60 flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition focus-visible:ring-2 focus-visible:outline-none',
                        !playing && (isClosed || animatingTo === 1)
                            ? 'text-brand-700 bg-white shadow-sm ring-1 ring-slate-900/5'
                            : 'text-slate-500 hover:text-slate-900',
                    )}
                >
                    {animatingTo === 1 && !playing ? <Loader2 className="size-3.5 animate-spin" /> : <Package className="size-3.5" />}
                    Close
                </button>
            </div>
        </div>
    );
}

/** <input type="color"> only accepts #rrggbb. */
function toHexColor(color: string): string {
    return /^#[0-9a-f]{6}$/i.test(color) ? color : '#ffffff';
}

function Legend({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
    return (
        <span className="flex items-center gap-1.5 text-[11px] text-slate-500">
            <span className="inline-block w-4 border-t-2" style={{ borderColor: color, borderStyle: dashed ? 'dashed' : 'solid' }} />
            {label}
        </span>
    );
}
