import { BLEED_MM, centroid, flapFields, flapGroups, flapLabel, mirrorPathX, mirrorPolygonX, panelLetters, sheetBoxes } from '@/lib/dieline';
import { faceColorFor, faceIdOf } from '@/lib/faceColors';
import { surfaceObjects, useEditorStore, type BoxSide } from '@/store/useEditorStore';
import type { CanvasObject, DielineResult, FlapKey, Pt } from '@/types/design';
import { ActiveSelection, Canvas, FabricText, Group, Path, Point, Polygon, Textbox, util, type FabricObject, type TPointerEventInfo } from 'fabric';
import {
    useCallback,
    useEffect,
    useImperativeHandle,
    useMemo,
    useRef,
    useState,
    type PointerEvent as ReactPointerEvent,
    type WheelEvent as ReactWheelEvent,
    type Ref,
} from 'react';
import { buildOverallDimensionSpecs, createDimensionFabricObjects, hasLeftOverallDimension, pickBasicDimensions } from './dielineAnnotations';
import { referenceMarks } from './referenceMarks';
import { gableMarks } from './gableMeasurements';
import { carryMarks } from './carryMeasurements';
import { flipTopMarks } from './flipTopMeasurements';
import { displayMarks } from './displayMeasurements';
import { buttonholeMarks } from './buttonholeMeasurements';
import { drawerMarks } from './drawerMeasurements';
import { drawingForMaterial } from '@/lib/dieline/catalogueMeasurements';
import { pizzaMarks } from './pizzaMeasurements';
import { selfLockMarks } from './trayFlapMeasurements';
import { flapLabelAt, flapMarkObjects, flapMarks, hintFlapMark, type FlapLabelBox } from './flapAnnotations';
import { FlapInput } from './FlapDetails';
import { applyToFabric, buildGroup, createFabricObject, explodeGroup, propsKey, readText, readTransform, type BoundObject } from './objects';
import { telescopeSlits, visibleTelescopeSlits } from './telescopeSlitPreview';
import { fefco0331CreasePairs, fefco0331LidSlots, visibleFefco0331Crease, visibleFefco0331LidSlots } from './fefco0331Preview';

export type PanelAnchor = { panelId: string; x: number; y: number };

export type CanvasController = {
    zoomIn: () => void;
    zoomOut: () => void;
    fit: () => void;
    getZoom: () => number;
    /** Groups the current multi-selection (Ctrl+G). */
    group: () => void;
    /** Splits the selected group back into its objects (Ctrl+Shift+G). */
    ungroup: () => void;
    /** True while a Fabric text object is actively being edited on the canvas. */
    isEditingText: () => boolean;
};

type Props = {
    result: DielineResult | null;
    side: BoxSide;
    material: string;
    faceColors: Record<string, string>;
    selectedPanelId: string | null;
    onSelectPanel: (id: string | null) => void;
    onPanelAnchor?: (anchor: PanelAnchor | null) => void;
    onZoomChange?: (zoom: number) => void;
    controllerRef?: Ref<CanvasController>;
    readOnly?: boolean;
    hideOverallDimensions?: boolean;
};

const MIN_ZOOM = 0.05;
const MAX_ZOOM = 40;
/** Zoom per wheel pixel (exponential): 100px, one mouse notch, ≈ 25% in or out. */
const WHEEL_ZOOM_SPEED = 0.0022;
/** Empty space kept around the bleed when fitting, in mm. */
const FIT_MARGIN_MM = 12;
/** Screen space reserved for the overlays when fitting, in CSS px. */
const FIT_INSET_PX = { top: 64, bottom: 88, side: 32 };
/** Small vertical offset that places the fitted dieline slightly below center. */
const FIT_VERTICAL_OFFSET_PX = 32;
/** Where the line legend over the canvas's top-left corner ends (px). */
const LEGEND_PX = { right: 116, bottom: 178 };
/** Minimum scrollbar thumb height in CSS px so it remains easy to drag at high zoom. */
const MIN_THUMB_PX = 36;

type ScrollState = {
    visible: boolean;
    ratio: number;
    thumbFraction: number;
};

/** A sheet name may run this far (mm) past its sheet's width, into the gap before the next column. */
const SHEET_LABEL_ROOM = 24;
/** Average width of a character of the sheet names, in em (bold Arial). */
const LABEL_CHAR_EM = 0.55;

const COLORS = {
    cut: '#1e3a8a',
    crease: '#ef4444',
    bleed: '#22c55e',
    safe: '#0ea5e9',
    selected: '#18776d',
};

/** Marks objects that belong to the locked dieline layer (not user content, not exported as design). */
const DIELINE_LAYER = 'dieline-layer';

/**
 * Line weights of the dieline overlay in CSS pixels. They stay this thick at every zoom (a real
 * knife line is a hairline, so the drawing should not thicken as you zoom in): the objects carry
 * their screen weight here and applyScreenStrokes() turns it into scene units (mm) for the
 * current zoom.
 */
type ScreenStroke = { width: number; dash?: number[] };
const SCREEN_STROKE = {
    cut: { width: 1.2 },
    crease: { width: 1.1, dash: [4, 3] },
    bleed: { width: 1.2 },
    safe: { width: 1, dash: [5, 4] },
    turnIn: { width: 1, dash: [4, 3] },
    uploaded: { width: 1.3 },
    uploadedFold: { width: 1.3, dash: [6, 5] },
    tagging: { width: 2.2 },
    taggingFold: { width: 2.2, dash: [6, 5] },
} as const satisfies Record<string, ScreenStroke>;

type LayerObject = FabricObject & {
    layer?: string;
    /** The board out to the bleed, drawn under the panels. */
    bleedArea?: boolean;
    panelId?: string;
    taggedLineId?: string;
    taggedLineTag?: 'cut' | 'fold';
    screenStroke?: ScreenStroke;
    telescopePreview?: { commands: Path['path']; slits: ReturnType<typeof telescopeSlits>; lidSlots?: ReturnType<typeof fefco0331LidSlots> };
    fefco0331CreasePreview?: { commands: Path['path']; pairs: ReturnType<typeof fefco0331CreasePairs>; cutGaps: { x: number; y: number; width: number; maxWidth: number; minVisiblePx: number }[] };
};

/** Give a dieline line its screen weight (see SCREEN_STROKE), sized for `zoom` right away. */
function withScreenStroke<T extends FabricObject>(obj: T, stroke: ScreenStroke, zoom: number): T {
    const o = obj as T & LayerObject;
    o.screenStroke = stroke;
    o.set({ strokeWidth: stroke.width / zoom, strokeDashArray: stroke.dash ? stroke.dash.map((d) => d / zoom) : null });
    return obj;
}

const isTyping = () => {
    const el = document.activeElement as HTMLElement | null;
    const tag = (el?.tagName ?? '').toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || !!el?.isContentEditable;
};

export default function DielineCanvas({
    result,
    side,
    faceColors,
    selectedPanelId,
    onSelectPanel,
    onPanelAnchor,
    onZoomChange,
    controllerRef,
    readOnly = false,
    hideOverallDimensions = false,
}: Props) {
    const containerRef = useRef<HTMLDivElement>(null);
    const canvasElRef = useRef<HTMLCanvasElement>(null);
    const canvasRef = useRef<Canvas | null>(null);
    const scrollTrackRef = useRef<HTMLDivElement>(null);
    const scrollDragRef = useRef<{ startY: number; startRatio: number; maxTop: number } | null>(null);
    const horizontalScrollTrackRef = useRef<HTMLDivElement>(null);
    const horizontalScrollDragRef = useRef<{ startX: number; startRatio: number; maxLeft: number } | null>(null);
    const resultRef = useRef<DielineResult | null>(null);
    const [vScroll, setVScroll] = useState<ScrollState>({ visible: false, ratio: 0, thumbFraction: 1 });
    const [hScroll, setHScroll] = useState<ScrollState>({ visible: false, ratio: 0, thumbFraction: 1 });
    const fittedFor = useRef<string | null>(null);
    const userAdjustedViewRef = useRef(false);
    const onSelectPanelRef = useRef(onSelectPanel);
    const onPanelAnchorRef = useRef(onPanelAnchor);
    const onZoomChangeRef = useRef(onZoomChange);
    const readOnlyRef = useRef(readOnly);
    onSelectPanelRef.current = onSelectPanel;
    onPanelAnchorRef.current = onPanelAnchor;
    onZoomChangeRef.current = onZoomChange;
    readOnlyRef.current = readOnly;

    // User objects: the store is the source of truth, Fabric shows it.
    const activePart = useEditorStore((s) => s.activePart);
    const showTurnInWarning = useEditorStore((s) => s.showTurnInWarning);
    const lineTaggingMode = useEditorStore((s) => s.lineTaggingMode);
    const canvasTool = useEditorStore((s) => s.canvasTool);
    const showCutCrease = useEditorStore((s) => s.showCutCrease);
    const showSafeLine = useEditorStore((s) => s.showSafeLine);
    const showBleedLine = useEditorStore((s) => s.showBleedLine);
    const showBasicDimensions = useEditorStore((s) => s.showBasicDimensions);
    const showOverallDimensions = useEditorStore((s) => s.showOverallDimensions);
    const source = useEditorStore((s) => s.design.source);
    // Flap Details tab: the canvas shows the flap sizes instead of the box's; a click on one edits it.
    const flapTab = useEditorStore((s) => s.activeTab === 'flaps');
    const flapFocus = useEditorStore((s) => s.flapFocus);
    const trayOpenGroups = useEditorStore((s) => s.trayOpenGroups);
    const stock = useEditorStore((s) => s.design.material);
    const flapSource = flapTab && !readOnly && source.kind === 'parametric' && (flapGroups(source.params).length || referenceMarks(source.params)) ? source.params : null;
    // Reference annotations must use the same grade as the rendered dieline,
    // including grades that share a caliper but differ in tab geometry.
    const flapParams = useMemo(() => flapSource && drawingForMaterial(flapSource, stock), [flapSource, stock]);
    const showFlaps = !!flapParams;
    const flapHint = useEditorStore((s) => s.flapHint);
    const flapLabels = useRef<FlapLabelBox[]>([]);
    const flapParts = useRef<ReturnType<typeof flapMarkObjects>['parts']>(new Map());
    const [flapEdit, setFlapEdit] = useState<{ key: FlapKey; x: number; y: number } | null>(null);
    const objects = useEditorStore((s) => surfaceObjects(s.design, s.activePart, side));
    const selectedObjectIds = useEditorStore((s) => s.selectedObjectIds);
    const fabricObjects = useRef(new Map<string, BoundObject>());
    const latestObjects = useRef<CanvasObject[]>(objects);
    const latestSelection = useRef<string[]>(selectedObjectIds);
    const sideRef = useRef(side);
    const selectedPanelIdRef = useRef(selectedPanelId);
    const canvasToolRef = useRef(canvasTool);
    const effectiveShowOverallDimensions = showOverallDimensions && !hideOverallDimensions;
    const showOverallDimensionsRef = useRef(effectiveShowOverallDimensions);
    /** Which printed surface (part + side) the Fabric objects currently show. */
    const shownSurface = useRef(`${activePart}:${side}`);
    const buildToken = useRef(0);
    const inFlight = useRef(new Map<string, number>());
    const groupRef = useRef<() => void>(() => { });
    const ungroupRef = useRef<() => void>(() => { });
    /** True while we change the Fabric selection ourselves, so its events are not echoed back. */
    const selecting = useRef(false);
    latestObjects.current = objects;
    latestSelection.current = selectedObjectIds;
    sideRef.current = side;
    selectedPanelIdRef.current = selectedPanelId;
    canvasToolRef.current = canvasTool;
    showOverallDimensionsRef.current = effectiveShowOverallDimensions;

    /** Panels at the bottom, user objects in store order, dieline lines on top as an overlay. */
    const restack = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const all = canvas.getObjects() as LayerObject[];
        const bleedArea = all.filter((o) => o.layer === DIELINE_LAYER && o.bleedArea);
        const panels = all.filter((o) => o.layer === DIELINE_LAYER && o.panelId);
        const lines = all.filter((o) => o.layer === DIELINE_LAYER && !o.panelId && !o.bleedArea);
        const users = latestObjects.current.map((o) => fabricObjects.current.get(o.id)).filter((o): o is BoundObject => !!o);
        [...bleedArea, ...panels, ...users, ...lines].forEach((o, i) => {
            if (canvas.getObjects().indexOf(o) !== i) canvas.moveObjectTo(o, i);
        });
    }, []);

    /** Makes the Fabric selection match the store's selectedObjectIds. */
    const syncSelection = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const wanted = latestSelection.current;
        const current = canvas.getActiveObjects().map((o) => (o as BoundObject).objectId);
        if (wanted.length === current.length && wanted.every((id) => current.includes(id))) return;
        selecting.current = true;
        canvas.discardActiveObject();
        const objs = wanted.map((id) => fabricObjects.current.get(id)).filter((o): o is BoundObject => !!o);
        if (objs.length === 1) canvas.setActiveObject(objs[0]);
        else if (objs.length > 1) canvas.setActiveObject(new ActiveSelection(objs, { canvas }));
        selecting.current = false;
        canvas.requestRenderAll();
    }, []);

    const emitPanelAnchor = useCallback(() => {
        const cb = onPanelAnchorRef.current;
        if (!cb) return;
        const canvas = canvasRef.current;
        const dieline = resultRef.current;
        const panelId = selectedPanelIdRef.current;
        if (!canvas || !dieline || !panelId) {
            cb(null);
            return;
        }
        const panel = dieline.panels.find((p) => p.id === panelId);
        if (!panel || panel.polygon.length < 3) {
            cb(null);
            return;
        }
        const poly = sideRef.current === 'inside' ? mirrorPolygonX(panel.polygon, dieline.overallSize.width) : panel.polygon;
        const c = centroid(poly);
        const screen = util.transformPoint(new Point(c.x, c.y), canvas.viewportTransform);
        const cw = canvas.getWidth();
        const ch = canvas.getHeight();
        if (screen.x < 0 || screen.x > cw || screen.y < 0 || screen.y > ch) {
            cb(null);
            return;
        }
        cb({ panelId, x: screen.x, y: screen.y });
    }, []);

    const getScrollBounds = useCallback(() => {
        const canvas = canvasRef.current;
        const dieline = resultRef.current;
        if (!canvas || !dieline) return null;
        const cw = canvas.getWidth();
        const ch = canvas.getHeight();
        const zoom = canvas.getZoom();
        if (!cw || !ch || !zoom) return null;
        const extra = showOverallDimensionsRef.current ? Math.max(24, Math.max(dieline.overallSize.width, dieline.overallSize.height) * 0.068) : 0;
        const pad = BLEED_MM + FIT_MARGIN_MM;
        const contentLeft = -pad - (hasLeftOverallDimension(dieline) ? extra : 0);
        const contentRight = dieline.overallSize.width + pad + extra;
        const contentTop = -pad - (dieline.editorStack ? extra : 0);
        const contentBottom = dieline.overallSize.height + pad + extra;
        const leftInset = Math.min(FIT_INSET_PX.side, cw * 0.05);
        const rightInset = leftInset;
        const topInset = Math.min(FIT_INSET_PX.top, ch * 0.15);
        const bottomInset = Math.min(FIT_INSET_PX.bottom, ch * 0.2);
        const visibleW = Math.max(1, cw - leftInset - rightInset);
        const visibleH = Math.max(1, ch - topInset - bottomInset);
        const contentW = (contentRight - contentLeft) * zoom;
        const contentH = (contentBottom - contentTop) * zoom;
        const vpt4Max = leftInset - contentLeft * zoom;
        const vpt4Min = cw - rightInset - contentRight * zoom;
        const vpt5Max = topInset - contentTop * zoom;
        const vpt5Min = ch - bottomInset - contentBottom * zoom;
        const spanX = vpt4Max - vpt4Min;
        const spanY = vpt5Max - vpt5Min;
        return { canvas, cw, ch, visibleW, visibleH, contentW, contentH, vpt4Max, vpt4Min, vpt5Max, vpt5Min, spanX, spanY };
    }, []);

    const syncScroll = useCallback(() => {
        const b = getScrollBounds();
        if (!b) {
            setVScroll({ visible: false, ratio: 0, thumbFraction: 1 });
            setHScroll({ visible: false, ratio: 0, thumbFraction: 1 });
            return;
        }
        const verticalVisible = b.spanY > 1;
        const horizontalVisible = b.spanX > 1;
        const vpt4 = b.canvas.viewportTransform[4];
        const vpt5 = b.canvas.viewportTransform[5];
        setVScroll({
            visible: verticalVisible,
            ratio: verticalVisible ? Math.max(0, Math.min(1, (b.vpt5Max - vpt5) / b.spanY)) : 0,
            thumbFraction: verticalVisible ? Math.max(0.05, Math.min(1, b.visibleH / b.contentH)) : 1,
        });
        setHScroll({
            visible: horizontalVisible,
            ratio: horizontalVisible ? Math.max(0, Math.min(1, (b.vpt4Max - vpt4) / b.spanX)) : 0,
            thumbFraction: horizontalVisible ? Math.max(0.05, Math.min(1, b.visibleW / b.contentW)) : 1,
        });
    }, [getScrollBounds]);

    const scrollToRatio = useCallback(
        (nextRatio: number) => {
            const b = getScrollBounds();
            if (!b || b.spanY <= 1) return;
            userAdjustedViewRef.current = true;
            const ratio = Math.max(0, Math.min(1, nextRatio));
            const nextVpt5 = b.vpt5Max - ratio * b.spanY;
            const dpr = window.devicePixelRatio || 1;
            const vpt = [...b.canvas.viewportTransform] as [number, number, number, number, number, number];
            vpt[4] = Math.round(vpt[4] * dpr) / dpr;
            vpt[5] = Math.round(nextVpt5 * dpr) / dpr;
            b.canvas.setViewportTransform(vpt);
            b.canvas.requestRenderAll();
            emitPanelAnchor();
            syncScroll();
        },
        [getScrollBounds, emitPanelAnchor, syncScroll],
    );

    const scrollHorizontallyToRatio = useCallback(
        (nextRatio: number) => {
            const b = getScrollBounds();
            if (!b || b.spanX <= 1) return;
            userAdjustedViewRef.current = true;
            const ratio = Math.max(0, Math.min(1, nextRatio));
            const nextVpt4 = b.vpt4Max - ratio * b.spanX;
            const dpr = window.devicePixelRatio || 1;
            const vpt = [...b.canvas.viewportTransform] as [number, number, number, number, number, number];
            vpt[4] = Math.round(nextVpt4 * dpr) / dpr;
            b.canvas.setViewportTransform(vpt);
            b.canvas.requestRenderAll();
            emitPanelAnchor();
            syncScroll();
        },
        [getScrollBounds, emitPanelAnchor, syncScroll],
    );

    /** Re-size the dieline overlay's strokes so they keep their SCREEN_STROKE pixel weight at the current zoom. */
    const applyScreenStrokes = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const zoom = canvas.getZoom() || 1;
        const visit = (obj: FabricObject) => {
            const o = obj as LayerObject;
            if (o.screenStroke) withScreenStroke(o, o.screenStroke, zoom);
            if (o.telescopePreview && obj instanceof Path) {
                const minSlotGapPx = o.telescopePreview.lidSlots ? 1.5 : 3;
                const vertical = visibleTelescopeSlits(o.telescopePreview.commands, o.telescopePreview.slits, zoom, minSlotGapPx);
                obj.set('path', o.telescopePreview.lidSlots ? visibleFefco0331LidSlots(vertical, o.telescopePreview.lidSlots, zoom, 1.5) : vertical);
                obj.dirty = true;
            }
            if (o.fefco0331CreasePreview && obj instanceof Path) {
                obj.set('path', visibleFefco0331Crease(o.fefco0331CreasePreview.commands, o.fefco0331CreasePreview.pairs, zoom, o.fefco0331CreasePreview.cutGaps));
                obj.dirty = true;
            }
            if (obj instanceof Group) {
                obj.getObjects().forEach(visit);
                obj.dirty = true;
            }
        };
        canvas
            .getObjects()
            .filter((o) => (o as LayerObject).layer === DIELINE_LAYER)
            .forEach(visit);
    }, []);

    const emitZoom = useCallback(() => {
        const canvas = canvasRef.current;
        setFlapEdit(null);
        if (canvas) onZoomChangeRef.current?.(canvas.getZoom());
        applyScreenStrokes();
        canvas?.requestRenderAll();
        emitPanelAnchor();
        syncScroll();
    }, [applyScreenStrokes, emitPanelAnchor, syncScroll]);

    const fit = useCallback(() => {
        const canvas = canvasRef.current;
        const dieline = resultRef.current;
        if (!canvas || !dieline) return;
        userAdjustedViewRef.current = false;
        const extra = showOverallDimensionsRef.current ? Math.max(24, Math.max(dieline.overallSize.width, dieline.overallSize.height) * 0.068) : 0;
        const pad = BLEED_MM + FIT_MARGIN_MM;
        const extraLeft = hasLeftOverallDimension(dieline) ? extra : 0;
        const w = dieline.overallSize.width + pad * 2 + extra + extraLeft;
        const extraTop = dieline.editorStack ? extra : 0;
        const h = dieline.overallSize.height + pad * 2 + extra + extraTop;
        const cw = canvas.getWidth();
        const ch = canvas.getHeight();
        if (!cw || !ch) return;
        // Keep the sheet clear of the floating controls (view pill on top, toolbars at the bottom).
        const top = Math.min(FIT_INSET_PX.top, ch * 0.15);
        const bottom = Math.min(FIT_INSET_PX.bottom, ch * 0.2);
        const side = Math.min(FIT_INSET_PX.side, cw * 0.05);
        const zoom = Math.max(MIN_ZOOM, Math.min((cw - 2 * side) / w, (ch - top - bottom) / h));
        const x = (cw - (dieline.overallSize.width + extra - extraLeft) * zoom) / 2;
        const spare = ch - top - bottom - (dieline.overallSize.height + extra + extraTop) * zoom;
        let y = top + extraTop * zoom + spare / 2 + FIT_VERTICAL_OFFSET_PX;
        // A height arrow on the left can end up behind the legend: move down clear of it, as far as there is room.
        if (extraLeft && x - extraLeft * zoom < LEGEND_PX.right) {
            const boxes = sheetBoxes(dieline);
            const leftTop = boxes[sideRef.current === 'inside' ? boxes.length - 1 : 0].y;
            const down = LEGEND_PX.bottom - (y + leftTop * zoom);
            if (down > 0) y += Math.min(down, Math.max(0, spare / 2));
        }
        canvas.setViewportTransform([zoom, 0, 0, zoom, x, y]);
        canvas.requestRenderAll();
        emitZoom();
    }, [emitZoom]);

    const zoomBy = useCallback(
        (factor: number) => {
            const canvas = canvasRef.current;
            if (!canvas) return;
            userAdjustedViewRef.current = true;
            const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, canvas.getZoom() * factor));
            canvas.zoomToPoint(new Point(canvas.getWidth() / 2, canvas.getHeight() / 2), zoom);
            emitZoom();
        },
        [emitZoom],
    );

    const groupSelection = useCallback(() => {
        const canvas = canvasRef.current;
        const active = canvas?.getActiveObject();
        if (!canvas || !(active instanceof ActiveSelection)) return;
        const members = active.getObjects() as BoundObject[];
        const side = sideRef.current;
        const group = buildGroup(active, members, latestObjects.current, side);
        if (!group) return;
        selecting.current = true;
        canvas.discardActiveObject();
        selecting.current = false;
        useEditorStore.getState().replaceObjects(side, members.map((m) => m.objectId!).filter(Boolean), [group]);
    }, []);

    const ungroupSelection = useCallback(() => {
        const canvas = canvasRef.current;
        const active = canvas?.getActiveObject();
        if (!canvas || !(active instanceof Group) || active instanceof ActiveSelection) return;
        const objectId = (active as Group & BoundObject).objectId;
        const side = sideRef.current;
        const obj = latestObjects.current.find((o) => o.id === objectId);
        if (!obj || obj.type !== 'group') return;
        const children = explodeGroup(active, obj);
        selecting.current = true;
        canvas.discardActiveObject();
        selecting.current = false;
        useEditorStore.getState().replaceObjects(side, [obj.id], children);
    }, []);

    groupRef.current = groupSelection;
    ungroupRef.current = ungroupSelection;

    useImperativeHandle(
        controllerRef,
        () => ({
            zoomIn: () => zoomBy(1.25),
            zoomOut: () => zoomBy(1 / 1.25),
            fit,
            getZoom: () => canvasRef.current?.getZoom() ?? 1,
            group: groupSelection,
            ungroup: ungroupSelection,
            isEditingText: () => canvasRef.current?.getActiveObjects().some((o) => o instanceof Textbox && o.isEditing) ?? false,
        }),
        [fit, zoomBy, groupSelection, ungroupSelection],
    );

    // Create the Fabric canvas once, with zoom (wheel) and pan (Space/Alt + drag, or middle mouse).
    useEffect(() => {
        const el = canvasElRef.current;
        const container = containerRef.current;
        if (!el || !container) return;

        const canvas = new Canvas(el, {
            // Transparent: the dotted drafting grid behind the canvas is CSS (.editor-grid).
            backgroundColor: '',
            enableRetinaScaling: true,
            preserveObjectStacking: true,
            selection: true,
            fireMiddleClick: true,
            stopContextMenu: true,
            // Pixels of slack around thin strokes for objects that hit-test per pixel (tagged dieline lines).
            targetFindTolerance: 6,
        });
        canvasRef.current = canvas;
        const boundObjects = fabricObjects.current;
        const activeBuilds = inFlight.current;

        let spaceDown = false;
        let panning = false;
        let last: { x: number; y: number } | null = null;
        /** The flap size the button went down on; it opens for editing when the button comes up. */
        let pressed: FlapLabelBox | undefined;

        const onWheel = (opt: TPointerEventInfo<WheelEvent>) => {
            const e = opt.e;
            userAdjustedViewRef.current = true;
            // Wheel delta in pixels: some browsers/mice report lines (deltaMode 1) or pages (2).
            let px = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 800 : e.deltaY;
            // Trackpad pinch arrives as ctrl+wheel with small deltas: amplify so it keeps up with the fingers.
            if (e.ctrlKey) px *= 3;
            // One mouse notch (~100px) zooms ~25%; clamp so a fast flick cannot jump wildly.
            const factor = Math.exp(-Math.max(-250, Math.min(250, px)) * WHEEL_ZOOM_SPEED);
            const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, canvas.getZoom() * factor));
            canvas.zoomToPoint(new Point(e.offsetX, e.offsetY), zoom);
            snapViewportToPixelGrid();
            canvas.requestRenderAll();
            e.preventDefault();
            e.stopPropagation();
            emitZoom();
        };

        const onDown = (opt: TPointerEventInfo) => {
            const e = opt.e as MouseEvent;
            setFlapEdit(null);
            pressed = !spaceDown && !e.altKey && !e.button ? flapLabelAt(flapLabels.current, canvas.getScenePoint(opt.e)) : undefined;
            if (pressed) {
                canvas.selection = false;
                return;
            }
            if (canvasToolRef.current === 'pan' || spaceDown || e.altKey || e.button === 1) {
                panning = true;
                last = { x: e.clientX, y: e.clientY };
                canvas.selection = false;
                canvas.setCursor('move');
                return;
            }
            const target = opt.target as LayerObject | undefined;
            if (target?.taggedLineId && target.taggedLineTag) {
                const nextTag = target.taggedLineTag === 'cut' ? 'fold' : 'cut';
                useEditorStore.getState().setUploadedLineTag(target.taggedLineId, nextTag);
                return;
            }
            onSelectPanelRef.current(target?.panelId ?? null);
        };

        const snapViewportToPixelGrid = () => {
            const dpr = window.devicePixelRatio || 1;
            const vpt = [...canvas.viewportTransform] as [number, number, number, number, number, number];
            vpt[4] = Math.round(vpt[4] * dpr) / dpr;
            vpt[5] = Math.round(vpt[5] * dpr) / dpr;
            canvas.setViewportTransform(vpt);
        };

        const onMove = (opt: TPointerEventInfo) => {
            if (!panning || !last) {
                if (flapLabelAt(flapLabels.current, canvas.getScenePoint(opt.e))) canvas.setCursor('pointer');
                return;
            }
            const e = opt.e as MouseEvent;
            userAdjustedViewRef.current = true;
            canvas.relativePan(new Point(e.clientX - last.x, e.clientY - last.y));
            snapViewportToPixelGrid();
            last = { x: e.clientX, y: e.clientY };
            canvas.requestRenderAll();
            emitPanelAnchor();
            syncScroll();
        };

        const onUp = () => {
            if (pressed) {
                const at = util.transformPoint(new Point(pressed.x, pressed.y), canvas.viewportTransform);
                setFlapEdit({ key: pressed.key, x: at.x, y: at.y });
                pressed = undefined;
                canvas.selection = canvasToolRef.current !== 'pan' && !spaceDown;
                return;
            }
            if (!panning) return;
            panning = false;
            last = null;
            snapViewportToPixelGrid();
            const inPan = canvasToolRef.current === 'pan' || spaceDown;
            canvas.selection = !inPan;
            canvas.setCursor(inPan ? 'move' : 'default');
            canvas.requestRenderAll();
        };

        const editingText = () => canvas.getActiveObjects().some((o) => o instanceof Textbox && o.isEditing);
        const onKeyDown = (e: KeyboardEvent) => {
            if (isTyping() || editingText()) return;
            if (e.code === 'Space') {
                spaceDown = true;
                canvas.defaultCursor = 'move';
                canvas.setCursor('move');
                e.preventDefault();
                return;
            }
            const store = useEditorStore.getState();
            const mod = e.ctrlKey || e.metaKey;
            const key = e.key.toLowerCase();
            if (!mod && !e.altKey && (key === 'v' || key === 'h')) {
                store.setCanvasTool(key === 'h' ? 'pan' : 'select');
                e.preventDefault();
                return;
            }
            if (readOnlyRef.current) return;
            const ids = store.selectedObjectIds;
            if (mod && key === 'v') {
                store.pasteObjects(sideRef.current);
                e.preventDefault();
                return;
            }
            if (!ids.length) return;
            const list = surfaceObjects(store.design, store.activePart, sideRef.current);
            const unlockedIds = ids.filter((id) => !list.find((o) => o.id === id)?.locked);
            if (e.key.startsWith('Arrow') && !mod && !e.altKey) {
                // Nudge 1 mm, or 10 mm with Shift.
                const step = e.shiftKey ? 10 : 1;
                const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
                const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
                const patches = unlockedIds.map((id) => {
                    const o = list.find((x) => x.id === id)!;
                    return { id, props: { left: Number(o.props.left ?? 0) + dx, top: Number(o.props.top ?? 0) + dy } };
                });
                if (patches.length) store.updateObjects(sideRef.current, patches);
                e.preventDefault();
                return;
            }
            if (mod && key === 'c') {
                store.copyObjects(sideRef.current, ids);
                e.preventDefault();
                return;
            }
            if (mod && key === 'g') {
                if (e.shiftKey) ungroupRef.current();
                else groupRef.current();
                e.preventDefault();
                return;
            }
            if (e.key === 'Delete' || e.key === 'Backspace') {
                const unlocked = ids.filter((id) => !list.find((o) => o.id === id)?.locked);
                if (unlocked.length) store.removeObjects(sideRef.current, unlocked);
                e.preventDefault();
            } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
                store.duplicateObjects(sideRef.current, ids);
                e.preventDefault();
            }
        };

        // Fabric -> store: one undo step per finished drag / scale / rotate / text edit.
        const commit = (target: FabricObject | undefined) => {
            if (!target) return;
            const objs = (target instanceof ActiveSelection ? target.getObjects() : [target]) as BoundObject[];
            const patches = objs.filter((o) => o.objectId).map((o) => ({ id: o.objectId!, props: { ...readTransform(o), ...readText(o) } }));
            if (!patches.length) return;
            useEditorStore.getState().updateObjects(sideRef.current, patches);
            // Fabric already shows these values; mark them as applied so the store sync leaves them alone.
            const st = useEditorStore.getState();
            const fresh = surfaceObjects(st.design, st.activePart, sideRef.current);
            for (const o of objs) {
                const obj = fresh.find((x) => x.id === o.objectId);
                if (obj) o.propsKey = propsKey(obj);
            }
        };
        const onSelection = () => {
            if (selecting.current) return;
            const ids = canvas
                .getActiveObjects()
                .map((o) => (o as BoundObject).objectId)
                .filter((id): id is string => !!id);
            useEditorStore.getState().setSelectedObjectIds(ids);
        };
        canvas.on('object:modified', (e) => commit(e.target));
        canvas.on('text:editing:exited', (e) => commit(e.target));
        canvas.on('selection:created', onSelection);
        canvas.on('selection:updated', onSelection);
        canvas.on('selection:cleared', onSelection);
        const onKeyUp = (e: KeyboardEvent) => {
            if (e.code === 'Space') {
                spaceDown = false;
                const inPan = canvasToolRef.current === 'pan';
                canvas.selection = !inPan && !panning;
                canvas.skipTargetFind = inPan;
                canvas.defaultCursor = inPan ? 'move' : 'default';
                canvas.setCursor(panning || inPan ? 'move' : 'default');
            }
        };

        canvas.on('mouse:wheel', onWheel);
        canvas.on('mouse:down', onDown);
        canvas.on('mouse:move', onMove);
        canvas.on('mouse:up', onUp);
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);

        const resize = () => {
            const rect = container.getBoundingClientRect();
            const width = Math.round(rect.width);
            const height = Math.round(rect.height);
            if (width < 1 || height < 1) return;
            canvas.setDimensions({ width, height });
            if (fittedFor.current && !userAdjustedViewRef.current) fit();
            else {
                canvas.requestRenderAll();
                emitPanelAnchor();
                syncScroll();
            }
        };
        const observer = new ResizeObserver(resize);
        observer.observe(container);
        resize();

        return () => {
            observer.disconnect();
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('keyup', onKeyUp);
            canvasRef.current = null;
            boundObjects.clear();
            activeBuilds.clear();
            void canvas.dispose();
        };
    }, [emitZoom, emitPanelAnchor, syncScroll, fit]);

    // (Re)draw the locked dieline layer whenever the dieline, side or colours change.
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || !result) return;
        resultRef.current = result;

        canvas
            .getObjects()
            .filter((o) => (o as LayerObject).layer === DIELINE_LAYER)
            .forEach((o) => canvas.remove(o));

        const locked = {
            selectable: false,
            hasControls: false,
            lockMovementX: true,
            lockMovementY: true,
            objectCaching: false,
            strokeUniform: true,
            excludeFromExport: true,
        } as const;

        // The inside of the sheet is the mirror image of the outside.
        const w = result.overallSize.width;
        const inside = side === 'inside';
        const path = (d: string) => (inside ? mirrorPathX(d, w) : d);
        const polygon = (p: Pt[]) => (inside ? mirrorPolygonX(p, w) : p);

        // Fabric places polygons and paths at their own coordinates, so 1 scene unit = 1 mm.
        const baseFill = '#ffffff';
        const visiblePanels = source.kind === 'parametric' && source.params.options?.partyFavor && !showBleedLine
            ? result.panels.filter((panel) => !panel.id.startsWith('party-between-'))
            : result.panels;
        const panelObjects = visiblePanels.map((panel) =>
            Object.assign(
                new Polygon(polygon(panel.polygon), {
                    ...locked,
                    fill: faceColorFor(faceColors, side, faceIdOf(panel)) ?? baseFill,
                    stroke: faceIdOf(panel) === selectedPanelId ? COLORS.selected : undefined,
                    strokeWidth: faceIdOf(panel) === selectedPanelId ? 2 : 0,
                    hoverCursor: 'pointer',
                    evented: true,
                }),
                { panelId: faceIdOf(panel) },
            ),
        );

        // Letter labels (A, B, C …) on each panel, so the customer can say "panel B".
        const letters = panelLetters(visiblePanels);
        const isDark = (hex: string) => {
            const h = hex.replace('#', '');
            if (h.length < 6) return false;
            const r = parseInt(h.slice(0, 2), 16);
            const g = parseInt(h.slice(2, 4), 16);
            const b = parseInt(h.slice(4, 6), 16);
            return 0.299 * r + 0.587 * g + 0.114 * b < 140;
        };
        // Dimension lines that run across panels — the letter is nudged aside only on
        // these panels; everywhere else it stays centred.
        const dimSegsForLabels = showBasicDimensions && !showFlaps ? pickBasicDimensions(result, side, source.kind === 'parametric' ? source.params : null) : [];
        const distToSeg = (px: number, py: number, x1: number, y1: number, x2: number, y2: number) => {
            const dx = x2 - x1;
            const dy = y2 - y1;
            const l2 = dx * dx + dy * dy;
            if (l2 === 0) return Math.hypot(px - x1, py - y1);
            let t = ((px - x1) * dx + (py - y1) * dy) / l2;
            t = Math.max(0, Math.min(1, t));
            return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
        };
        // With the flap sizes shown the letters would only be in their way.
        const panelLabelObjects = (showFlaps ? [] : visiblePanels)
            .filter((panel) => letters.has(panel.id))
            .map((panel) => {
                const poly = polygon(panel.polygon);
                const xs = poly.map((q) => q.x);
                const ys = poly.map((q) => q.y);
                const minX = Math.min(...xs);
                const minY = Math.min(...ys);
                const bw = Math.max(...xs) - minX;
                const bh = Math.max(...ys) - minY;
                const c = centroid(poly);
                const fill = faceColorFor(faceColors, side, faceIdOf(panel));
                // Does a dimension line pass through this panel's centre? If so, nudge
                // the letter to the top-left corner; otherwise keep it centred.
                const near = dimSegsForLabels.some((s) => distToSeg(c.x, c.y, s.x1, s.y1, s.x2, s.y2) < Math.min(bw, bh) * 0.3);
                const flipTopLock = source.kind === 'parametric' && source.params.style === 'flip-top' && panel.id === 'front';
                return new Textbox(letters.get(panel.id) ?? '', {
                    ...locked,
                    evented: false,
                    left: near || flipTopLock ? minX + bw * 0.18 : c.x,
                    top: near || flipTopLock ? minY + bh * 0.18 : c.y,
                    width: Math.max(bw, 10),
                    originX: 'center',
                    originY: 'center',
                    fontSize: Math.max(4, Math.min(11, Math.min(bw, bh) * 0.16)),
                    fontWeight: '600',
                    fontFamily: 'Arial, sans-serif',
                    textAlign: 'center',
                    charSpacing: 20,
                    fill: fill && isDark(fill) ? 'rgba(255,255,255,0.7)' : 'rgba(71,85,105,0.5)',
                });
            });

        // A combined sheet (Pacdora style): each sheet's name just above its top-left corner, all in
        // one size, as large as the sheet allows without a name running into the next column's.
        const sheetLabels = result.sheetLabels ?? [];
        const labelSize = Math.min(
            Math.max(12, Math.min(32, Math.max(result.overallSize.width, result.overallSize.height) * 0.022)),
            ...sheetLabels.map((l) => (l.width + SHEET_LABEL_ROOM) / (LABEL_CHAR_EM * l.text.length)),
        );
        const sheetLabelObjects = sheetLabels.map(
            (label) =>
                new FabricText(label.text, {
                    ...locked,
                    evented: false,
                    left: inside ? w - label.x - label.width : label.x,
                    top: label.y,
                    originX: 'left',
                    originY: 'bottom',
                    fontSize: labelSize,
                    fontWeight: '600',
                    fontFamily: 'Arial, sans-serif',
                    fill: 'rgb(30,41,59)',
                }),
        );

        const lineStyle = { ...locked, evented: false, fill: '' };
        const zoom = canvas.getZoom() || 1;
        const line = (d: string, stroke: string, weight: ScreenStroke) => withScreenStroke(new Path(path(d), { ...lineStyle, stroke }), weight, zoom);
        const turnInShades = showTurnInWarning
            ? result.panels
                .filter((p) => p.id.includes('turnin-'))
                .map((p) =>
                    withScreenStroke(
                        new Polygon(polygon(p.polygon), {
                            ...locked,
                            evented: false,
                            fill: 'rgba(245, 158, 11, 0.22)',
                            stroke: '#d97706',
                        }),
                        SCREEN_STROKE.turnIn,
                        zoom,
                    ),
                )
            : [];

        const hasInteractiveUploadedLines = source.kind === 'uploaded-dieline' && !!source.lines?.length;
        const makeCutLine = () => {
            const is0331 = source.kind === 'parametric' && source.params.style === 'fefco-0331';
            const isTelescope = source.kind === 'parametric' && (source.params.style === 'fefco-0300' || is0331);
            const cutLine = line(result.cutPath, COLORS.cut, isTelescope ? { width: 0.8 } : SCREEN_STROKE.cut);
            if (isTelescope) {
                const slits = telescopeSlits(result.panels, w, inside);
                const lidSlots = is0331 ? fefco0331LidSlots(result.panels, w, inside) : undefined;
                (cutLine as LayerObject).telescopePreview = { commands: cutLine.path, slits, lidSlots };
                const minSlotGapPx = lidSlots ? 1.5 : 3;
                const vertical = visibleTelescopeSlits(cutLine.path, slits, zoom, minSlotGapPx);
                cutLine.set('path', lidSlots ? visibleFefco0331LidSlots(vertical, lidSlots, zoom, 1.5) : vertical);
            }
            return cutLine;
        };
        const lines = [
            ...(showBleedLine || (flapParams && ['envelope', 'insert', 'folder', 'polygon', 'shopping-bag', 'rigid-double-door-open'].includes(flapParams.style) && (!flapFocus || flapFocus === 'bleed')) ? [line(result.bleedPath, COLORS.bleed, SCREEN_STROKE.bleed)] : []),
            ...(showSafeLine ? [line(result.safePath, COLORS.safe, SCREEN_STROKE.safe)] : []),
            ...(showCutCrease && !hasInteractiveUploadedLines
                ? [
                    makeCutLine(),
                    ...result.creasePaths.map((d) => {
                        const creaseLine = line(d, COLORS.crease, SCREEN_STROKE.crease);
                        if (source.kind === 'parametric' && source.params.style === 'fefco-0331') {
                            const pairs = fefco0331CreasePairs(result.panels, w, inside);
                            const slits = telescopeSlits(result.panels, w, inside);
                            const lidSlots = fefco0331LidSlots(result.panels, w, inside);
                            const cutGaps = [
                                ...slits.map((slit) => ({ x: slit.wall, y: slit.closedY, width: Math.abs(slit.edge - slit.wall), maxWidth: slit.maxGap, minVisiblePx: 1.5 })),
                                ...lidSlots.map((slot) => ({ x: slot.x, y: slot.wall, width: Math.abs(slot.edge - slot.wall), maxWidth: slot.maxGap, minVisiblePx: 1.5 })),
                                ...slits.flatMap((slit) => pairs.filter((pair) => pair.axis === 'y').flatMap((pair) => [pair.first, pair.second].filter((y) => y >= slit.top - 0.02 && y <= slit.bottom + 0.02).map((y) => ({ x: slit.wall, y, width: Math.abs(slit.edge - slit.wall), maxWidth: slit.maxGap, minVisiblePx: 1.5 })))),
                                ...lidSlots.flatMap((slot) => pairs.filter((pair) => pair.axis === 'x').flatMap((pair) => [pair.first, pair.second].filter((x) => x >= slot.minX - 0.02 && x <= slot.maxX + 0.02).map((x) => ({ x, y: slot.wall, width: Math.abs(slot.edge - slot.wall), maxWidth: slot.maxGap, minVisiblePx: 1.5 })))),
                            ];
                            (creaseLine as LayerObject).fefco0331CreasePreview = { commands: creaseLine.path, pairs, cutGaps };
                            creaseLine.set('path', visibleFefco0331Crease(creaseLine.path, pairs, zoom, cutGaps));
                        }
                        return creaseLine;
                    }),
                    ...(result.solidCreasePaths ?? []).map((d) => line(d, COLORS.crease, SCREEN_STROKE.cut)),
                ]
                : []),
        ];

        const unit = source.kind === 'parametric' ? source.params.unit : 'mm';
        const basicDimensionSpecs = showBasicDimensions && !showFlaps ? pickBasicDimensions(result, side, source.kind === 'parametric' ? source.params : null) : [];
        const rigidParams =
            source.kind === 'parametric' && ['rigid-magnetic', 'rigid-drawer'].includes(source.params.style)
                ? source.params
                : null;
        const dimensionSpecsForDisplay = rigidParams
            ? (() => {
                const toMm = (value: number) => (rigidParams.unit === 'in' ? value * 25.4 : value);
                const exactDimensions = [rigidParams.length, rigidParams.width, rigidParams.depth].map(toMm);
                return basicDimensionSpecs.map((spec, index) =>
                    index < exactDimensions.length ? { ...spec, valueMm: exactDimensions[index] } : spec,
                );
            })()
            : basicDimensionSpecs;
        const dimensionSpecs = [
            ...dimensionSpecsForDisplay,
            ...(effectiveShowOverallDimensions && !showFlaps ? buildOverallDimensionSpecs(result, side) : []),
        ];
        const dimensionObjects = dimensionSpecs.length ? createDimensionFabricObjects(dimensionSpecs, unit, result.overallSize) : [];

        const readMarks = flapParams ? referenceMarks(flapParams) : undefined;
        const marks = showFlaps && flapParams ? (readMarks ? readMarks(result, flapParams, side, flapFocus, trayOpenGroups) : flapParams.options?.buttonholeFaceCream ? buttonholeMarks(result, flapParams, side, flapFocus, trayOpenGroups) : flapParams.style === 'display' ? displayMarks(result, flapParams, side, flapFocus, trayOpenGroups) : flapParams.style === 'carry-handle' ? carryMarks(result, flapParams, side, flapFocus, trayOpenGroups) : flapParams.style === 'flip-top' ? flipTopMarks(result, flapParams, side, flapFocus, trayOpenGroups) : flapParams.style === 'gable' ? gableMarks(result, flapParams, side, flapFocus, trayOpenGroups) : flapParams.style === 'drawer' ? drawerMarks(result, flapParams, side, flapFocus, trayOpenGroups) : flapParams.style === 'self-lock-tray' ? selfLockMarks(result, flapParams, side, flapFocus, trayOpenGroups) : flapParams.style === 'hinged-lid-tray' ? pizzaMarks(result, flapParams, side, flapFocus, trayOpenGroups) : flapMarks(result, flapParams, side, flapFocus)) : [];
        const flaps = flapMarkObjects((showBleedLine || readMarks || flapParams?.style === 'rigid-double-door-open' ? marks : marks.filter(mark => mark.key !== 'bleed')).map((mark) => ({
            ...mark,
            text: source.kind === 'parametric' && /^-?\d+(?:\.\d+)?$/.test(mark.text) && mark.key !== 'trayLongLocks' && mark.key !== 'trayShortLocks' && source.params.style !== 'tuck-lid-110090' && source.params.style !== 'christmas-heart-112060' && source.params.style !== 'polygonal-lid-181220' && source.params.style !== 'barbie-favor-112100'
                ? `${mark.text} ${source.params.unit}` : mark.text,
        })), result, !!readMarks, !!flapParams && ['fefco-0217', 'fefco-0300', 'fefco-0331', 'flower-lid-base', 'square-lid-base', 'double-ears-lid-base'].includes(flapParams.style));
        flapLabels.current = readMarks ? [] : flaps.boxes;
        flapParts.current = flaps.parts;
        hintFlapMark(flaps.parts, useEditorStore.getState().flapHint);

        const uploadedLines =
            showCutCrease && hasInteractiveUploadedLines
                ? source.lines!.map((l) =>
                    Object.assign(
                        withScreenStroke(
                            new Path(path(l.path), {
                                ...locked,
                                fill: '',
                                evented: lineTaggingMode,
                                // Hit the stroke itself, not the bounding box: otherwise a click anywhere inside
                                // the outer cut outline (and on the fold lines within it) toggled the outline.
                                perPixelTargetFind: true,
                                hoverCursor: lineTaggingMode ? 'pointer' : 'default',
                                stroke: l.tag === 'cut' ? COLORS.cut : COLORS.crease,
                            }),
                            lineTaggingMode
                                ? l.tag === 'fold'
                                    ? SCREEN_STROKE.taggingFold
                                    : SCREEN_STROKE.tagging
                                : l.tag === 'fold'
                                    ? SCREEN_STROKE.uploadedFold
                                    : SCREEN_STROKE.uploaded,
                            zoom,
                        ),
                        { taggedLineId: l.id, taggedLineTag: l.tag },
                    ),
                )
                : [];

        // Panels stay separate objects so they can be clicked; the line work is one non-interactive group.
        // Keep measurement arrows above flap label chips so a nearby chip cannot
        // hide the arrowhead or dimension line.
        const groupItems = [...turnInShades, ...lines, ...flaps.objects, ...dimensionObjects];
        const linesGroup = groupItems.length ? new Group(groupItems, { ...locked, evented: false, subTargetCheck: false }) : null;

        // A sheet with its own bleed shows it as board, so the gaps between its flaps are not seen through.
        // A bleed the customer has set is only a line, like the usual one.
        const ownBleed = result.bleed && !(source.kind === 'parametric' && source.params.flapSizes && source.params.style !== 'envelope');
        const bleedArea = ownBleed && showBleedLine ? [Object.assign(new Path(path(result.bleedPath), { ...locked, evented: false, fill: baseFill }), { bleedArea: true })] : [];
        const layer = [...bleedArea, ...panelObjects, ...(linesGroup ? [linesGroup] : []), ...uploadedLines, ...panelLabelObjects, ...sheetLabelObjects];
        layer.forEach((obj) => Object.assign(obj, { layer: DIELINE_LAYER }));
        canvas.add(...layer);
        restack();
        canvas.requestRenderAll();

        // Fit on first draw and whenever the box style, construction, or overall size changes.
        const sourceKey =
            source.kind === 'parametric'
                ? `${source.kind}:${source.params.style}:${source.params.construction}`
                : source.kind === 'uploaded-dieline'
                    ? `${source.kind}:${source.fileId}`
                    : source.kind;
        const key = `${sourceKey}:${result.overallSize.width}x${result.overallSize.height}`;
        if (fittedFor.current !== key) {
            // A flap size changes the sheet a little: keep the view the customer has zoomed to.
            const keepView = showFlaps && userAdjustedViewRef.current && fittedFor.current?.startsWith(`${sourceKey}:`);
            fittedFor.current = key;
            if (keepView) syncScroll();
            else fit();
        } else {
            syncScroll();
        }
    }, [
        result,
        side,
        faceColors,
        selectedPanelId,
        showTurnInWarning,
        lineTaggingMode,
        showCutCrease,
        showSafeLine,
        showBleedLine,
        showBasicDimensions,
        effectiveShowOverallDimensions,
        showFlaps,
        flapParams,
        flapFocus,
        trayOpenGroups,
        source,
        fit,
        restack,
        syncScroll,
    ]);

    // The size pointed at in the Flap Details panel stands out on the dieline.
    useEffect(() => {
        hintFlapMark(flapParts.current, flapHint);
        canvasRef.current?.requestRenderAll();
    }, [flapHint]);

    // Sync canvas interaction mode when switching between Select and Pan tools.
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const inPan = canvasTool === 'pan';
        canvas.selection = !inPan;
        canvas.skipTargetFind = inPan;
        canvas.defaultCursor = inPan ? 'move' : 'default';
        canvas.setCursor(inPan ? 'move' : 'default');
        canvas.requestRenderAll();
    }, [canvasTool]);

    // Keep floating Face color button anchored whenever the selected panel, sheet or side changes.
    useEffect(() => {
        emitPanelAnchor();
    }, [selectedPanelId, result, side, emitPanelAnchor]);

    // Store -> Fabric: add, update, remove and reorder user objects for the visible side.
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const map = fabricObjects.current;

        const surface = `${activePart}:${side}`;
        if (shownSurface.current !== surface) {
            selecting.current = true;
            canvas.discardActiveObject();
            selecting.current = false;
            map.forEach((fo) => canvas.remove(fo));
            map.clear();
            inFlight.current.clear();
            shownSurface.current = surface;
        }

        const wanted = new Map(objects.map((o) => [o.id, o]));
        const stale = objects.filter((o) => map.has(o.id) && map.get(o.id)!.propsKey !== propsKey(o));
        // Objects inside a multi-selection use selection-relative coordinates: drop it before updating them.
        if (stale.length && canvas.getActiveObject() instanceof ActiveSelection) {
            selecting.current = true;
            canvas.discardActiveObject();
            selecting.current = false;
        }

        for (const [id, fo] of map) {
            if (!wanted.has(id)) {
                canvas.remove(fo);
                map.delete(id);
                inFlight.current.delete(id);
            }
        }

        const finish = () => {
            if (canvasRef.current !== canvas || shownSurface.current !== surface) return;
            restack();
            syncSelection();
            canvas.requestRenderAll();
        };

        for (const obj of objects) {
            const fo = map.get(obj.id);
            if (fo && applyToFabric(fo, obj)) continue;
            // Keep any existing object visible while its replacement builds asynchronously, so rapid
            // updates (e.g. dragging the colour picker on an icon) never blank out the artwork.
            if (inFlight.current.has(obj.id)) continue;

            const token = ++buildToken.current;
            inFlight.current.set(obj.id, token);
            void (async () => {
                try {
                    while (canvasRef.current === canvas && shownSurface.current === surface && inFlight.current.get(obj.id) === token) {
                        const target = latestObjects.current.find((o) => o.id === obj.id);
                        if (!target) break;
                        const current = map.get(obj.id);
                        if (current && applyToFabric(current, target)) {
                            finish();
                            break;
                        }
                        const builtKey = propsKey(target);
                        const created = await createFabricObject(target);
                        if (canvasRef.current !== canvas || shownSurface.current !== surface || inFlight.current.get(obj.id) !== token) {
                            break;
                        }
                        const latest = latestObjects.current.find((o) => o.id === obj.id);
                        if (!latest || !created) break;

                        applyToFabric(created, latest);
                        const prev = map.get(obj.id);
                        if (prev) {
                            selecting.current = true;
                            canvas.remove(prev);
                            selecting.current = false;
                        }
                        map.set(obj.id, created);
                        canvas.add(created);
                        finish();

                        if (created.propsKey === propsKey(latest) || propsKey(latest) === builtKey) break;
                    }
                } finally {
                    if (inFlight.current.get(obj.id) === token) {
                        inFlight.current.delete(obj.id);
                    }
                }
            })();
        }

        finish();
    }, [objects, side, activePart, restack, syncSelection]);

    // Selection changed from outside the canvas (toolbar, sidebar, undo).
    useEffect(() => {
        syncSelection();
    }, [selectedObjectIds, syncSelection]);

    const thumbPercent = Math.max(5, Math.min(100, vScroll.thumbFraction * 100));
    const thumbHeightCss = `clamp(${MIN_THUMB_PX}px, ${thumbPercent}%, 100%)`;
    const horizontalThumbPercent = Math.max(5, Math.min(100, hScroll.thumbFraction * 100));
    const horizontalThumbWidthCss = `clamp(${MIN_THUMB_PX}px, ${horizontalThumbPercent}%, 100%)`;

    const getVerticalThumbMetrics = () => {
        const track = scrollTrackRef.current;
        if (!track) return null;
        const rect = track.getBoundingClientRect();
        const thumbPx = Math.min(rect.height, Math.max(MIN_THUMB_PX, (thumbPercent / 100) * rect.height));
        const maxTop = Math.max(1, rect.height - thumbPx);
        return { rect, thumbPx, maxTop };
    };

    const getHorizontalThumbMetrics = () => {
        const track = horizontalScrollTrackRef.current;
        if (!track) return null;
        const rect = track.getBoundingClientRect();
        const thumbPx = Math.min(rect.width, Math.max(MIN_THUMB_PX, (horizontalThumbPercent / 100) * rect.width));
        const maxLeft = Math.max(1, rect.width - thumbPx);
        return { rect, thumbPx, maxLeft };
    };

    const onTrackPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
        const m = getVerticalThumbMetrics();
        if (!m) return;
        scrollToRatio((e.clientY - m.rect.top - m.thumbPx / 2) / m.maxTop);
    };

    const onThumbPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
        e.stopPropagation();
        const m = getVerticalThumbMetrics();
        if (!m) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        scrollDragRef.current = { startY: e.clientY, startRatio: vScroll.ratio, maxTop: m.maxTop };
    };

    const onThumbPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
        const drag = scrollDragRef.current;
        if (!drag) return;
        scrollToRatio(drag.startRatio + (e.clientY - drag.startY) / drag.maxTop);
    };

    const onThumbPointerEnd = () => {
        scrollDragRef.current = null;
    };

    const onHorizontalTrackPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
        const m = getHorizontalThumbMetrics();
        if (!m) return;
        scrollHorizontallyToRatio((e.clientX - m.rect.left - m.thumbPx / 2) / m.maxLeft);
    };

    const onHorizontalThumbPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
        e.stopPropagation();
        const m = getHorizontalThumbMetrics();
        if (!m) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        horizontalScrollDragRef.current = { startX: e.clientX, startRatio: hScroll.ratio, maxLeft: m.maxLeft };
    };

    const onHorizontalThumbPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
        const drag = horizontalScrollDragRef.current;
        if (!drag) return;
        scrollHorizontallyToRatio(drag.startRatio + (e.clientX - drag.startX) / drag.maxLeft);
    };

    const onHorizontalThumbPointerEnd = () => {
        horizontalScrollDragRef.current = null;
    };

    const onTrackWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
        e.stopPropagation();
        const b = getScrollBounds();
        if (!b || b.spanY <= 1) return;
        scrollToRatio(vScroll.ratio + e.deltaY / b.spanY);
    };

    const onHorizontalTrackWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
        e.stopPropagation();
        const b = getScrollBounds();
        if (!b || b.spanX <= 1) return;
        scrollHorizontallyToRatio(hScroll.ratio + (e.deltaX || e.deltaY) / b.spanX);
    };

    return (
        <div
            className="absolute inset-0 grid overflow-hidden"
            style={{
                gridTemplateColumns: `minmax(0, 1fr) ${vScroll.visible ? '12px' : '0px'}`,
                gridTemplateRows: `minmax(0, 1fr) ${hScroll.visible ? '12px' : '0px'}`,
            }}
        >
            <div ref={containerRef} className="relative col-start-1 row-start-1 min-h-0 min-w-0 overflow-hidden">
                <canvas ref={canvasElRef} />
                {flapEdit && flapParams && flapFields(flapParams)[flapEdit.key] && (
                    <div className="absolute z-20 -translate-x-1/2 -translate-y-1/2" style={{ left: flapEdit.x, top: flapEdit.y }}>
                        <FlapInput key={flapEdit.key} field={flapEdit.key} label={flapParams.style === 'pillow' && flapEdit.key === 'tuck' ? 'Thumb cut' : flapParams.style === 'pillow' && flapEdit.key === 'lock' ? 'Thumb cut depth' : flapLabel(flapParams, flapEdit.key)} {...flapFields(flapParams)[flapEdit.key]} onDone={() => setFlapEdit(null)} />
                    </div>
                )}
            </div>
            {vScroll.visible && (
                <div
                    role="scrollbar"
                    aria-label="Scroll dieline vertically"
                    aria-orientation="vertical"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(vScroll.ratio * 100)}
                    onPointerDown={onTrackPointerDown}
                    onWheel={onTrackWheel}
                    className="relative z-20 col-start-2 row-start-1 flex cursor-default justify-center border-l border-slate-200/80 bg-slate-50/95 py-2"
                >
                    <div ref={scrollTrackRef} className="relative h-full w-1.5">
                        <div
                            onPointerDown={onThumbPointerDown}
                            onPointerMove={onThumbPointerMove}
                            onPointerUp={onThumbPointerEnd}
                            onPointerCancel={onThumbPointerEnd}
                            style={{ height: thumbHeightCss, top: `calc((100% - ${thumbHeightCss}) * ${vScroll.ratio})` }}
                            className="absolute inset-x-0 cursor-default rounded-full bg-slate-400/75 transition-colors hover:bg-slate-500 active:bg-slate-600"
                        />
                    </div>
                </div>
            )}

            {hScroll.visible && (
                <div
                    role="scrollbar"
                    aria-label="Scroll dieline horizontally"
                    aria-orientation="horizontal"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(hScroll.ratio * 100)}
                    onPointerDown={onHorizontalTrackPointerDown}
                    onWheel={onHorizontalTrackWheel}
                    className="relative z-20 col-start-1 row-start-2 flex cursor-default items-center border-t border-slate-200/80 bg-slate-50/95 px-2"
                >
                    <div ref={horizontalScrollTrackRef} className="relative h-1.5 w-full">
                        <div
                            onPointerDown={onHorizontalThumbPointerDown}
                            onPointerMove={onHorizontalThumbPointerMove}
                            onPointerUp={onHorizontalThumbPointerEnd}
                            onPointerCancel={onHorizontalThumbPointerEnd}
                            style={{ width: horizontalThumbWidthCss, left: `calc((100% - ${horizontalThumbWidthCss}) * ${hScroll.ratio})` }}
                            className="absolute inset-y-0 cursor-default rounded-full bg-slate-400/75 transition-colors hover:bg-slate-500 active:bg-slate-600"
                        />
                    </div>
                </div>
            )}
            {vScroll.visible && hScroll.visible && <div aria-hidden="true" className="col-start-2 row-start-2 border-l border-t border-slate-200/80 bg-slate-50/95" />}
        </div>
    );
}
