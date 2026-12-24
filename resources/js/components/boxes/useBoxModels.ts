import { catalogueMeasurement } from '@/lib/dieline/catalogueMeasurements';
import type { ThumbnailLook } from '@/components/preview3d/ThumbnailRenderer';
import { generateDieline, isStyleSupported, newBoxParams } from '@/lib/dieline/carry-handle-v3';
import type { BoxParams, BoxStyle, DielineResult } from '@/types/design';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ProductItem } from '@/components/editor/types';

/** A box as the editor opens it, with its flat sheet; null when it cannot be drawn. */
export type BoxModel = { id: number; params: BoxParams; result: DielineResult; look: ThumbnailLook };

/** Brown corrugated; carton and rigid boxes blank white, shaded enough for their walls and flaps to stand out (as on Pacdora). */
export const LOOKS: Record<ProductItem['construction'], ThumbnailLook> = {
    folding: { outside: '#ffffff', inside: '#e4e6e9', light: 1.85 },
    corrugated: { outside: '#d9b48a', inside: '#cfa77a', light: 1.2 },
    rigid: { outside: '#ffffff', inside: '#e4e6e9', light: 1.85 },
};

/** How far shut a box is pictured, where a little open shows better what it is. The others are shut. */
const FOLDS: Partial<Record<BoxStyle, number>> = {
    mailer: 0.66,
    'flip-top-gift': 0.66,
    'square-mailer': 0.86, // its lid tips back before it shuts
    'flip-top-insert': 0.8, // half shut, over its insert
    'rigid-lid-base': 0.66,
    'rigid-magnetic': 0.66,
    'rigid-drawer': 0.66,
    'drawer-gift-36021001': 0.66,
    'rigid-book': 0.66,
    'rigid-double-door-open': 0.6,
    'rigid-double-door': 0.6,
    'rigid-magnetic-gift': 0.8,
    'rigid-flip-magnetic': 0.8,
    polygon: 0.78,
    folder: 0.78,
    'reverse-tuck': 0.88,
    'straight-tuck': 0.88,
    macaron: 0.88,
    'rigid-shoulder': 0.88,
    'lid-base': 0.88,
    'lotion-lid-36601009': 0.66, // rigid lid & base, as 366010
    'hex-lid-base': 0.95,
    'polygonal-lid-181220': 0.95,
    'roll-lid-base': 0.94,
    'lock-lid-base': 0.94,
    'flip-top': 0.88,
    'flip-top-easy': 0.88,
    'flip-top-handle': 0.88, // lid ajar, handle up
    'tuck-top-display': 0.8,
    cube: 0.95,
    drawer: 0.88,
    'gift-sleeve': 0.88,
    envelope: 0.88,
    'hinged-lid-tray': 0.88,
    'fefco-0421': 0.88,
    burger: 0.94,
    rsc: 0.94,
    'full-overlap': 0.94,
    'seal-end': 0.94,
};

/**
 * The boxes' 3D pictures, kept while the visitor moves between pages and, in the browser's storage,
 * for the next visit. A new build of the app draws them again: its files, and so this one's address,
 * change with the code that draws a box.
 */
const pictures = new Map<string, string>();
const STORED = 'box-picture:';
const version = import.meta.url;
let loaded = false;

function storage(): Storage | null {
    try {
        return typeof localStorage === 'undefined' ? null : localStorage;
    } catch {
        return null;
    }
}

/** The pictures stored by this build; those of older builds are thrown away. */
function loadPictures() {
    if (loaded) return;
    loaded = true;
    const store = storage();
    if (!store) return;
    for (const name of Object.keys(store)) {
        if (!name.startsWith(STORED)) continue;
        const [stamp, key] = JSON.parse(name.slice(STORED.length)) as [string, string];
        if (stamp !== version) store.removeItem(name);
        else pictures.set(key, store.getItem(name)!);
    }
}

function keepPicture(key: string, image: string) {
    pictures.set(key, image);
    try {
        storage()?.setItem(STORED + JSON.stringify([version, key]), image);
    } catch {
        // Storage full: the picture is drawn again on the next visit.
    }
}

function build(box: ProductItem): BoxModel | null {
    if (!isStyleSupported(box.default_params.style)) return null;
    try {
        const preset = box.construction === 'rigid' ? catalogueMeasurement(box.default_params, box.slug) : undefined;
        const params = newBoxParams(preset?.params ?? box.default_params);
        return { id: box.id, params, result: generateDieline(params), look: { ...LOOKS[box.construction], fold: FOLDS[params.style] ?? 1 } };
    } catch {
        return null;
    }
}

/**
 * The boxes as the editor opens them (each drawn when first asked for), and their 3D pictures: rendered
 * one by one, those in `shown` only, the ones on screen first. Give each box's card `watch(id)` as its
 * ref for that. `sharpness`: the renderer's pixel ratio, kept apart as their pictures differ in size.
 */
export function useBoxModels(boxes: ProductItem[], shown: ProductItem[], sharpness = 1) {
    loadPictures();
    const keyOf = useCallback((box: ProductItem) => `${sharpness}:${box.id}:${JSON.stringify(box.default_params)}`, [sharpness]);
    const models = useMemo(() => {
        const made = new Map<number, BoxModel | null>();
        const byId = new Map(boxes.map((box) => [box.id, box]));
        return {
            get(id: number): BoxModel | null | undefined {
                if (!made.has(id) && byId.has(id)) made.set(id, build(byId.get(id)!));
                return made.get(id);
            },
        };
    }, [boxes]);
    const [, setRendered] = useState(0);
    const onScreen = useOnScreen();

    const due = (box: ProductItem) => !box.thumbnail && !pictures.has(keyOf(box)) && !!models.get(box.id);
    const next = shown.find((box) => onScreen.ids.has(box.id) && due(box)) ?? shown.find(due);
    const onReady = useCallback(
        (id: number, image: string) => {
            const box = boxes.find((b) => b.id === id);
            if (box) keepPicture(keyOf(box), image);
            setRendered((n) => n + 1);
        },
        [boxes, keyOf],
    );

    return {
        models,
        job: next ? models.get(next.id)! : null,
        onReady,
        pictureOf: (box: ProductItem) => box.thumbnail ?? pictures.get(keyOf(box)),
        watch: onScreen.watch,
    };
}

/** Which cards are on screen, or nearly: those given `watch(id)` as their ref. */
function useOnScreen() {
    const [ids, setIds] = useState<Set<number>>(() => new Set());
    const observer = useMemo(
        () =>
            typeof IntersectionObserver === 'undefined'
                ? null
                : new IntersectionObserver(
                      (entries) =>
                          setIds((old) => {
                              const now = new Set(old);
                              for (const entry of entries) {
                                  const id = Number((entry.target as HTMLElement).dataset.boxId);
                                  if (entry.isIntersecting) now.add(id);
                                  else now.delete(id);
                              }
                              return now;
                          }),
                      { rootMargin: '200px 0px' },
                  ),
        [],
    );
    useEffect(() => () => observer?.disconnect(), [observer]);
    const refs = useRef(new Map<number, (el: HTMLElement | null) => void>());
    const watch = useCallback(
        (id: number) => {
            let ref = refs.current.get(id);
            if (!ref) {
                let seen: HTMLElement | null = null;
                ref = (el) => {
                    if (seen) observer?.unobserve(seen);
                    seen = el;
                    if (el) {
                        el.dataset.boxId = String(id);
                        observer?.observe(el);
                    }
                };
                refs.current.set(id, ref);
            }
            return ref;
        },
        [observer],
    );
    return { ids, watch };
}
