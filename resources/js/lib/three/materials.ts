import { catalogueCaliper } from '../dieline/catalogueMeasurements';
import { octagon158080Caliper } from '@/lib/dieline/styles/octagon158080Stock';
import { measured0409Stock } from '@/lib/dieline/styles/fefco0409-profile';
import { isDivider311050 } from '@/lib/dieline/styles/insertDivider311050';
import { useSyncExternalStore } from 'react';
import type { BoxParams, Design } from '../../types/design';
import { boxKind, type BoxKind } from '../dieline/boxKind';
import { fromMm, roundThickness, toMm } from '../dieline/geometry';
import { boxMaxThickness, boxStock, CUSTOM_FLUTE_MIN, FLUTE_RANGE, hasBoxStock, measuredCartonStock, measuredFlipGiftStock, measuredTuckStock, PAPER_RANGE } from './boxStock';

// Keep this file free of `three` imports: the 2D editor bundles it (vite.config.js puts it in
// the 'editor-core' chunk), and importing Three.js here pulls all of Three into that chunk and
// drops resources/js/pages/editor.tsx from the Vite manifest (/editor then fails with a 500).
// Anything that needs Three.js objects goes in another lib/three file, e.g. bumpMaps.ts.

export type MaterialSpec = {
    label: string;
    outside: string;
    inside: string;
    roughness: number;
    bumpScale: number;
    group?: string | null;
    thicknessMm?: number | null;
    customizable?: boolean;
    sortOrder?: number;
    image_url?: string | null;
    /** 'greyboard' is the board inside a rigid box; everything else is what the box shows. */
    category?: string | null;
    /** Shown greyed out: too thick or too thin for the box at hand. */
    disabled?: boolean;
    /** Kinds of box that may use it (all when missing). */
    constructions?: BoxKind[];
};

const GROUP_ORDER = ['White Paperboard', 'Kraft Paperboard', 'Art Paper', 'Corrugated Board', 'Greyboard', 'Rigid & Wrap', 'Specialty'];

/** Base board and wrap-paper materials shared by the 2D canvas and the 3D preview. */
export const MATERIAL_COLORS: Record<string, MaterialSpec> = {
    // The plain paperboard grades are built in (mirroring LibrarySeeder), not only in the
    // admin library: that registers asynchronously, and until it lands materialColor()
    // returned the slug itself ('kraft-350g') as a colour, so plain kraft/white rendered
    // with an invalid texture base colour and no grain. The library still wins on arrival.
    'white-210g': { label: '210g white paperboard(0.27mm)', group: 'White Paperboard', thicknessMm: 0.27, sortOrder: 10, outside: '#f8fafc', inside: '#eef1f4', roughness: 0.72, bumpScale: 0, constructions: ['folding', 'tray'] },
    'white-250g': { label: '250g white paperboard(0.35mm)', group: 'White Paperboard', thicknessMm: 0.35, sortOrder: 20, outside: '#f8fafc', inside: '#eef1f4', roughness: 0.74, bumpScale: 0, constructions: ['folding', 'tray'] },
    'white-300g': { label: '300g white paperboard(0.42mm)', group: 'White Paperboard', thicknessMm: 0.42, sortOrder: 30, outside: '#f8fafc', inside: '#eef1f4', roughness: 0.76, bumpScale: 0, constructions: ['folding', 'tray'] },
    'white-350g': { label: '350g white paperboard(0.5mm)', group: 'White Paperboard', thicknessMm: 0.5, sortOrder: 40, outside: '#f8fafc', inside: '#eef1f4', roughness: 0.78, bumpScale: 0, constructions: ['folding', 'tray'] },
    'white-400g': { label: '400g white paperboard(0.55mm)', group: 'White Paperboard', thicknessMm: 0.55, sortOrder: 50, outside: '#f8fafc', inside: '#eef1f4', roughness: 0.8, bumpScale: 0, constructions: ['folding', 'tray'] },
    'kraft-190g': { label: '190g kraft paperboard(0.26mm)', group: 'Kraft Paperboard', thicknessMm: 0.26, sortOrder: 70, outside: '#c8a27a', inside: '#b98f63', roughness: 0.91, bumpScale: 0.14, constructions: ['folding', 'tray'] },
    'kraft-250g': { label: '250g kraft paperboard(0.33mm)', group: 'Kraft Paperboard', thicknessMm: 0.33, sortOrder: 80, outside: '#c8a27a', inside: '#b98f63', roughness: 0.92, bumpScale: 0.14, constructions: ['folding', 'tray'] },
    'kraft-350g': { label: '350g kraft paperboard(0.46mm)', group: 'Kraft Paperboard', thicknessMm: 0.46, sortOrder: 90, outside: '#c8a27a', inside: '#b98f63', roughness: 0.93, bumpScale: 0.15, constructions: ['folding', 'tray'] },
    'kraft-custom': { label: 'Custom kraft paperboard', group: 'Kraft Paperboard', customizable: true, sortOrder: 100, outside: '#c8a27a', inside: '#b98f63', roughness: 0.92, bumpScale: 0.14, constructions: ['folding', 'tray', 'paper', 'rigid'] },
    'art-350g': { label: '350g art paper(0.32mm)', group: 'Art Paper', thicknessMm: 0.32, sortOrder: 120, outside: '#fcfcfd', inside: '#f1f5f9', roughness: 0.45, bumpScale: 0, constructions: ['folding', 'tray'] },
    'art-custom': { label: 'Custom art paper', group: 'Art Paper', customizable: true, sortOrder: 130, outside: '#fcfcfd', inside: '#f1f5f9', roughness: 0.44, bumpScale: 0, constructions: ['folding', 'tray', 'paper', 'rigid'] },
    'corrugated-c': { label: 'C-flute', group: 'Corrugated Board', thicknessMm: 4, sortOrder: 171, outside: '#c8a27a', inside: '#b98f63', roughness: 0.92, bumpScale: 0.2, constructions: ['tray'] },
    'corrugated-be': { label: 'BE-flute', group: 'Corrugated Board', thicknessMm: 4, sortOrder: 172, outside: '#c8a27a', inside: '#b98f63', roughness: 0.92, bumpScale: 0.2, constructions: ['tray'] },
    'corrugated-a': { label: 'A-flute', group: 'Corrugated Board', thicknessMm: 5, sortOrder: 173, outside: '#c8a27a', inside: '#b98f63', roughness: 0.92, bumpScale: 0.2, constructions: ['tray'] },
    // Multiwall grades are offered only for templates with a corresponding stock list.
    'corrugated-bb': { label: 'BB-flute', group: 'Corrugated Board', thicknessMm: 6, sortOrder: 174, outside: '#c8a27a', inside: '#b98f63', roughness: 0.92, bumpScale: 0.2, constructions: ['corrugated'] },
    'corrugated-bc': { label: 'BC-flute', group: 'Corrugated Board', thicknessMm: 7, sortOrder: 175, outside: '#c8a27a', inside: '#b98f63', roughness: 0.92, bumpScale: 0.2, constructions: ['corrugated'] },
    'corrugated-ab': { label: 'AB-flute', group: 'Corrugated Board', thicknessMm: 8, sortOrder: 176, outside: '#c8a27a', inside: '#b98f63', roughness: 0.92, bumpScale: 0.2, constructions: ['corrugated'] },
    'corrugated-ac': { label: 'AC-flute', group: 'Corrugated Board', thicknessMm: 9, sortOrder: 177, outside: '#c8a27a', inside: '#b98f63', roughness: 0.92, bumpScale: 0.2, constructions: ['corrugated'] },
    'corrugated-aa': { label: 'AA-flute', group: 'Corrugated Board', thicknessMm: 9, sortOrder: 178, outside: '#c8a27a', inside: '#b98f63', roughness: 0.92, bumpScale: 0.2, constructions: ['corrugated'] },
    'kraft-120g': { label: '120g kraft paperboard(0.14mm)', group: 'Kraft Paperboard', thicknessMm: 0.14, sortOrder: 60, outside: '#c8a27a', inside: '#b98f63', roughness: 0.9, bumpScale: 0.12, constructions: ['paper', 'rigid'] },
    'white-custom': { label: 'Custom white paperboard', group: 'White Paperboard', customizable: true, sortOrder: 55, outside: '#f8fafc', inside: '#eef1f4', roughness: 0.75, bumpScale: 0, constructions: ['folding', 'tray', 'paper'] },
    'envelope-white-100g': { label: '100 gsm uncoated white paper', group: 'Envelope Paper', outside: '#f8fafc', inside: '#f8fafc', roughness: 0.8, bumpScale: 0, constructions: ['paper'] },
    'envelope-kraft-120g': { label: '120 gsm kraft paper', group: 'Envelope Paper', outside: '#c8a27a', inside: '#b98f63', roughness: 0.9, bumpScale: 0.1, constructions: ['paper'] },
    // Colours only: they stand for the white / kraft stock nearest the box's thickness (MaterialPicker).
    white: {
        label: 'White',
        group: 'White Paperboard',
        outside: '#f8fafc',
        inside: '#eef1f4',
        roughness: 0.78,
        bumpScale: 0,
        constructions: ['folding', 'tray'],
    },
    kraft: {
        label: 'Kraft',
        group: 'Kraft Paperboard',
        outside: '#c8a27a',
        inside: '#b98f63',
        roughness: 0.92,
        bumpScale: 0.14,
        constructions: ['folding', 'tray', 'paper', 'rigid'],
    },
    'art-157g': {
        label: '157g art paper(0.15mm)',
        group: 'Art Paper',
        thicknessMm: 0.15,
        sortOrder: 105,
        outside: '#fcfcfd',
        inside: '#f1f5f9',
        roughness: 0.42,
        bumpScale: 0,
        constructions: ['paper', 'rigid'],
    },
    'art-200g': {
        label: '200g art paper(0.2mm)',
        group: 'Art Paper',
        thicknessMm: 0.2,
        sortOrder: 110,
        outside: '#fcfcfd',
        inside: '#f1f5f9',
        roughness: 0.42,
        bumpScale: 0,
        constructions: ['folding', 'paper', 'rigid'],
    },
    'corrugated-e': {
        label: 'E-flute',
        group: 'Corrugated Board',
        thicknessMm: 1.5,
        sortOrder: 160,
        outside: '#c8a27a',
        inside: '#b98f63',
        roughness: 0.9,
        bumpScale: 0.18,
        constructions: ['tray', 'mailer', 'corrugated'],
    },
    'corrugated-n': { label: 'N-flute', group: 'Corrugated Board', thicknessMm: 1.0, sortOrder: 140, outside: '#c8a27a', inside: '#b98f63', roughness: 0.9, bumpScale: 0.18, constructions: ['tray', 'mailer'] },
    'corrugated-f': { label: 'F-flute', group: 'Corrugated Board', thicknessMm: 1.2, sortOrder: 150, outside: '#c8a27a', inside: '#b98f63', roughness: 0.9, bumpScale: 0.18, constructions: ['tray', 'mailer'] },
    'corrugated-custom': { label: 'Custom corrugated board', group: 'Corrugated Board', sortOrder: 180, outside: '#c8a27a', inside: '#b98f63', roughness: 0.9, bumpScale: 0.18, constructions: ['tray', 'mailer'], customizable: true },
    'corrugated-b': {
        label: 'B-flute',
        group: 'Corrugated Board',
        thicknessMm: 3,
        sortOrder: 170,
        outside: '#c8a27a',
        inside: '#b98f63',
        roughness: 0.92,
        bumpScale: 0.2,
        constructions: ['mailer', 'corrugated'],
    },
    ...Object.fromEntries(
        [1.5, 2, 2.5, 3].map((mm, i): [string, MaterialSpec] => [
            `greyboard-${String(mm).replace('.', '-')}`,
            {
                label: `${mm}mm greyboard`,
                category: 'greyboard',
                group: 'Greyboard',
                thicknessMm: mm,
                sortOrder: 191 + i,
                outside: '#a8a59e',
                inside: '#a8a59e',
                roughness: 0.95,
                bumpScale: 0.1,
                constructions: ['rigid'],
            },
        ]),
    ),
    transparent: {
        label: 'Transparent',
        group: 'Specialty',
        outside: '#e6f0f7',
        inside: '#e6f0f7',
        roughness: 0.15,
        bumpScale: 0,
        constructions: ['folding'],
    },
    'wrap-paper': {
        label: 'Wrap Paper',
        group: 'Rigid & Wrap',
        outside: '#f4f1ea',
        inside: '#e9e4d8',
        roughness: 0.68,
        bumpScale: 0.08,
        constructions: ['rigid'],
    },
    linen: {
        label: 'Linen',
        group: 'Rigid & Wrap',
        outside: '#ede7dc',
        inside: '#e2dacb',
        roughness: 0.88,
        bumpScale: 0.35,
        constructions: ['rigid'],
    },
    leatherette: {
        label: 'Leatherette',
        group: 'Rigid & Wrap',
        outside: '#2b2d34',
        inside: '#3a3d45',
        roughness: 0.56,
        bumpScale: 0.45,
        constructions: ['rigid'],
    },
};

// 310190, 302 × 202 × 52 mm Manufacture. The selector starts at the upper
// end of each observed interval. Keep AA on other templates at its own caliper.
const tripleWall = { bcb: 11, bac: 12, baa: 13, aca: 14, aaa: 15 };
for (const [code, thicknessMm] of Object.entries(tripleWall)) {
    MATERIAL_COLORS['corrugated-' + code] = {
        ...MATERIAL_COLORS['corrugated-aa'], label: code.toUpperCase() + '-flute', thicknessMm, sortOrder: 168 + thicknessMm,
    };
}
const MULTIWALL_MATERIALS = new Set(['bb', 'bc', 'ab', 'ac', 'aa', ...Object.keys(tripleWall)].map(code => 'corrugated-' + code));
export const MATERIAL_OPTIONS = Object.entries(MATERIAL_COLORS)
    .filter(([value]) => !MULTIWALL_MATERIALS.has(value))
    .map(([value, m]) => ({ value, label: m.label }));

/** A material from the admin library (Filament → /api/library). */
export type RegisteredMaterial = MaterialSpec & { slug: string };

/** Slugs of the admin's active materials, in their order; null until the library has loaded. */
let adminSlugs: string[] | null = null;
let version = 0;
const listeners = new Set<() => void>();

/**
 * Adds the admin's materials (they win over a built-in with the same slug). From then on the
 * picker offers exactly the admin's active list; built-ins stay known so older designs still
 * draw in the right colour.
 */
export function registerMaterials(materials: RegisteredMaterial[]): void {
    for (const { slug, ...spec } of materials) MATERIAL_COLORS[slug] = spec;
    adminSlugs = materials.length ? materials.map((m) => m.slug) : null;
    version++;
    listeners.forEach((l) => l());
}

/** Re-renders a component when admin materials arrive (colours, picker). */
export function useMaterialsVersion(): number {
    return useSyncExternalStore(
        (listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        () => version,
        () => version,
    );
}

export type MaterialOption = MaterialSpec & { value: string };
export type MaterialGroup = { group: string; items: MaterialOption[] };

const isGreyboard = (spec: MaterialSpec) => spec.category === 'greyboard';
const fits = (spec: MaterialSpec, kind?: BoxKind) => !kind || !spec.constructions?.length || spec.constructions.includes(kind);

/** The materials on offer for a kind of box (all of them when none is given), in the library's order. */
function offered(kind: BoxKind | undefined, greyboard: boolean): MaterialOption[] {
    const slugs = adminSlugs ?? MATERIAL_OPTIONS.map((o) => o.value);
    return slugs
        .map((value) => ({ value, ...MATERIAL_COLORS[value] }))
        .filter((m) => m.label !== undefined && isGreyboard(m) === greyboard && fits(m, kind) && !MULTIWALL_MATERIALS.has(m.value));
}

/** Greyboards for the inside of a rigid box, thinnest first. */
export const greyboards = (): MaterialOption[] => offered('rigid', true).sort((a, b) => (a.thicknessMm ?? 0) - (b.thicknessMm ?? 0));

/** The material nearest a thickness (mm). */
export function nearestMaterial<T extends { thicknessMm?: number | null }>(items: T[], mm: number): T | undefined {
    const off = (m: T) => (m.thicknessMm ? Math.abs(m.thicknessMm - mm) : Infinity);
    return items.reduce<T | undefined>((best, m) => (!best || off(m) < off(best) ? m : best), undefined);
}

/** N-flute, the thinnest corrugated board. */
const THINNEST_FLUTE_MM = 0.8;

/** What each kind of box starts with; with more than one, the one nearest the box's thickness. */
const DEFAULT_MATERIALS: Record<BoxKind, string[]> = {
    folding: ['white'],
    tray: ['white'],
    paper: ['art-157g', 'art-200g'],
    mailer: ['corrugated-e', 'corrugated-b'],
    corrugated: ['corrugated-e', 'corrugated-b'],
    rigid: ['wrap-paper'],
};

/**
 * The material for a box just picked: the same family as the current one (kraft stays kraft) in the
 * weight or flute nearest the new box's thickness, or that kind of box's usual one when it cannot
 * be made of that family. A rigid box only wears its material as a wrap, so there it is kept as is.
 */
export function materialFor(params: BoxParams, current: Design['material']): Design['material'] {
    if (params.style === 'octagon-flip-top') return 'corrugated-e';
    if (params.style === 'divider-folds') return 'corrugated-b'; // 311030 opens on B-flute
    if (params.options?.lockFlipTop || params.options?.bodyLotion) return 'white-350g';
    if (params.options?.arcOverlap || params.options?.perfumeLid) return 'corrugated-e';
    if (params.style === 'tuck-tongue-inserts') return 'corrugated-e';
    if (params.style === 'tuck-bottom-buckles') return 'white-350g';
    const kind = boxKind(params);
    const mm = toMm(params.thickness, params.unit);
    const spec = MATERIAL_COLORS[current];
    // Not a weight that is too thick or too thin for this very box (the kind's own stock always goes).
    const goes = (slug: string) => DEFAULT_MATERIALS[kind].includes(slug) || !['greyed', 'none'].includes(boxStock(params, slug) ?? 'on');
    const suits = !!spec && !isGreyboard(spec) && fits(spec, kind) && (!MULTIWALL_MATERIALS.has(current) || boxStock(params, current) === 'on');
    // A custom colour (#rrggbb) says nothing about the stock, so it suits any box.
    if (current.startsWith('#')) return current;
    // A tray or display drawn in flute starts in flute, whatever paperboard the last box was in.
    const tooThin = kind === 'tray' && spec?.group !== 'Corrugated Board' && mm >= THINNEST_FLUTE_MM;
    if (suits && !tooThin && (kind === 'rigid' || !spec.thicknessMm)) return current;
    // A box whose own board is thin starts in paperboard: flute is there for the customer to pick.
    const tooThick = spec?.group === 'Corrugated Board' && mm < THINNEST_FLUTE_MM;
    if (spec && kind !== 'rigid' && !tooThick && !tooThin) {
        const family = offered(kind, false).filter((m) => m.group === spec.group && m.thicknessMm && goes(m.value));
        const nearest = nearestMaterial(family, mm);
        if (nearest) return nearest.value;
    }
    const usual = (tooThin ? ['corrugated-e'] : DEFAULT_MATERIALS[kind])
        .map((value) => ({ value, ...MATERIAL_COLORS[value] }))
        // Not one the admin has switched off ('white' is a colour, not an item of the library).
        .filter((m) => !adminSlugs || m.value === 'white' || adminSlugs.includes(m.value));
    return (nearestMaterial(usual, mm) ?? nearestMaterial(offered(kind, false), mm))?.value ?? DEFAULT_MATERIALS[kind][0];
}

/** The box with the board its material comes in, so its sizes agree with the weight or flute on show. */
export function withMaterialBoard(params: BoxParams, material: Design['material']): BoxParams {
    const kind = boxKind(params);
    const spec = MATERIAL_COLORS[material];
    const goes = spec && (fits(spec, kind) || boxStock(params, material) === 'on');
    const mm = goes && kind !== 'rigid' ? catalogueCaliper(params, material, spec.thicknessMm) : null;
    if (mm) return { ...params, thickness: roundThickness(fromMm(mm, params.unit), params.unit) };
    // A custom board keeps the box's thickness, brought inside what that board allows on this box.
    if (!spec?.customizable) return params;
    const now = toMm(params.thickness, params.unit);
    const fit = clampThickness(now, thicknessRange(params, material), material);
    return fit === now ? params : { ...params, thickness: roundThickness(fromMm(fit, params.unit), params.unit) };
}

/** What a kind of box may be made of (for a rigid box its wrap papers), grouped. */
export function materialGroups(kind?: BoxKind): MaterialGroup[] {
    return grouped(offered(kind, false));
}

function grouped(items: MaterialOption[]): MaterialGroup[] {
    const byGroup = new Map<string, MaterialOption[]>();
    for (const item of items) {
        const group = item.group || 'Other';
        byGroup.set(group, [...(byGroup.get(group) ?? []), item]);
    }

    const orderIndex = (name: string) => {
        const idx = GROUP_ORDER.indexOf(name);
        return idx === -1 ? GROUP_ORDER.length : idx;
    };

    return [...byGroup.entries()]
        .sort(([a], [b]) => orderIndex(a) - orderIndex(b) || a.localeCompare(b))
        .map(([group, items]) => ({
            group,
            items: [...items].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.label.localeCompare(b.label)),
        }));
}

/** Offered only by the boxes whose list names them. */
const THICK_FLUTES = ['corrugated-c', 'corrugated-be', 'corrugated-a'];

/**
 * The picker's list for a box. Where Pacdora's own list is known it is that one, in its order: what can be
 * used, the custom board, then greyed out what is too thick or too thin (too light a kraft comes first).
 * An admin's own materials join it by the kind of box they are ticked for.
 */
function isMeasured0409PickerSize(params: BoxParams) {
    return params.style === 'fefco-0409' &&
        ([['length', 305], ['width', 202], ['depth', 62]] as const).every(
            ([axis, mm]) => Math.abs(toMm(params[axis], params.unit) - mm) < (params.unit === 'in' ? 0.0013 : 0.000001),
        );
}

export function materialGroupsFor(params: BoxParams | null): MaterialGroup[] {
    const kind = params ? boxKind(params) : undefined;
    if (!params || kind === 'rigid' || !hasBoxStock(params)) {
        return materialGroups(kind).map((g) => ({ ...g, items: g.items.filter((item) => !THICK_FLUTES.includes(item.value)) }));
    }
    // Pacdora 151010: at the measured 305 × 202 × 62 mm Manufacture setting,
    // AC and AA remain listed but cannot be chosen. This changes the picker only.
    const measured0409 = isMeasured0409PickerSize(params);
    // 311050 opens on E-flute, but E is disabled in its stock selector.
    const measuredDivider = isDivider311050(params);
    const carton = measuredCartonStock(params);
    const multiwall = [...MULTIWALL_MATERIALS].map(value => ({
        value, ...MATERIAL_COLORS[value],
        ...(value === 'corrugated-ab' && measuredFlipGiftStock(params) ? { thicknessMm: 7 } : {}),
        ...(((measuredTuckStock(params) || carton) && value === 'corrugated-aa') || (carton && value === 'corrugated-bcb') ? { thicknessMm: 10 } : {}),
    }));
    const giftTuckStockOnly = ['tuck-lid', 'tuck-roof-type', 'tuck-tongue-inserts', 'tuck-bottom-buckles', 'tuck-auto-lock-bottom'].includes(params.style);
    const listedStockOnly = params.style === 'house-gift' || giftTuckStockOnly;
    const items = [...offered(undefined, false), ...multiwall].flatMap((item) => {
        const stock = boxStock(params, item.value);
        if (giftTuckStockOnly && stock !== 'on') return [];
        const state = stock ?? (fits(item, kind) ? 'on' : 'none');
        if (listedStockOnly && (!['White Paperboard', 'Kraft Paperboard', 'Art Paper', 'Corrugated Board'].includes(item.group ?? '') || state !== 'on')) return [];
        const unavailableAtMeasured0409 = measured0409 && ['corrugated-ac', 'corrugated-aa'].includes(item.value);
        if (unavailableAtMeasured0409 || (measuredDivider && item.value === 'corrugated-e')) return [{ ...item, disabled: true }];
        // The live row's committed material-library value takes precedence;
        // use the observed 0409 defaults only when serving the built-in row.
        const fallback0409Thickness = measured0409 && !adminSlugs?.includes(item.value)
            ? item.value === 'corrugated-n' ? 1 : item.value === 'corrugated-f' ? 1.2 : undefined
            : undefined;
        return state === 'none' ? [] : [{ ...item, ...(fallback0409Thickness === undefined ? {} : { thicknessMm: fallback0409Thickness }), disabled: state === 'greyed' }];
    });
    if (params.style === 'tray-handles') {
        for (let i = items.length - 1; i >= 0; i--) {
            if (items[i].disabled && items[i].group === 'Corrugated Board') items.splice(i, 1);
        }
    }
    const place = (item: MaterialOption) => (params.style === 'tray-handles' && item.value === 'kraft-350g' ? 1 : item.disabled ? (item.value === 'kraft-120g' ? 0 : item.customizable ? 2 : 3) : item.customizable ? 2 : 1);
    let shown = items;
    if (params.style === 'tuck-lid-110090' || params.style === 'christmas-heart-112060') {
        // Show this template's swept calipers in the labels.
        shown = shown.map((item) => {
            const mm = catalogueCaliper(params, item.value, item.thicknessMm);
            if (!mm || item.customizable) return item;
            const base = item.label.replace(/\([0-9.]+mm\)$/, '').trim();
            return { ...item, thicknessMm: mm, label: `${base}(${mm}mm)` };
        });
    }
    return grouped(shown).map((g) => ({ ...g, items: [...g.items].sort((a, b) => place(a) - place(b)) }));
}

/** Rendering stock is distinct from the shape's construction family. Colour-only legacy
 * materials keep the family fallback; registered paperboard or kraft never has a flute core. */
export function hasCorrugatedCore(material: Design['material'], construction?: BoxParams['construction']): boolean {
    if (construction === 'rigid') return false;
    const spec = MATERIAL_COLORS[material];
    if (material === 'transparent') return false;
    if (material === 'white' || material === 'kraft' || material.startsWith('#')) return construction === 'corrugated';
    if (spec?.group) return spec.group === 'Corrugated Board';
    // An inactive library stock can still be stored in an earlier design.
    if (/^(white|kraft|art)-(\d+g|custom)$/.test(material)) return false;
    return construction === 'corrugated';
}

export function materialColor(material: Design['material'], side: 'outside' | 'inside'): string {
    const known = MATERIAL_COLORS[material];
    if (known) return known[side];
    // A custom material is stored as a CSS colour (e.g. "#ff8800").
    return material;
}

export type ResolvedFinishProps = {
    roughness: number;
    metalness: number;
    clearcoat: number;
    clearcoatRoughness: number;
    bumpScale: number;
    foilTint: string | null;
};

/** Computes physical material properties for board + lamination + foil + spot UV. */
export function resolveFinishProps(material: Design['material'], finish?: Design['finish']): ResolvedFinishProps {
    const spec = MATERIAL_COLORS[material];
    let roughness = spec?.roughness ?? 0.78;
    let metalness = 0;
    let clearcoat = 0;
    let clearcoatRoughness = 0.4;
    const bumpScale = spec?.bumpScale ?? 0;
    let foilTint: string | null = null;

    if (finish?.lamination === 'gloss') {
        roughness = 0.22;
        clearcoat = 0.8;
        clearcoatRoughness = 0.12;
    } else if (finish?.lamination === 'soft-touch') {
        roughness = 0.96;
        clearcoat = 0.15;
        clearcoatRoughness = 0.78;
    } else if (finish?.lamination === 'matte') {
        roughness = Math.max(roughness, 0.84);
    }

    if (finish?.spotUv) {
        clearcoat = Math.max(clearcoat, 0.92);
        clearcoatRoughness = Math.min(clearcoatRoughness, 0.08);
    }

    if (finish?.foil === 'gold') {
        metalness = 0.85;
        roughness = 0.22;
        foilTint = '#d4af37';
    } else if (finish?.foil === 'silver') {
        metalness = 0.88;
        roughness = 0.2;
        foilTint = '#d8dee9';
    }

    return { roughness, metalness, clearcoat, clearcoatRoughness, bumpScale, foilTint };
}

/** The thickness a box may have in a material, in mm; `fixed` when the stock comes in one thickness only. */
export type ThicknessRange = { min: number; max: number; fixed: boolean };

/** White and kraft standing for their nearest stock: from the thinnest stock to the custom board's top. */
const COLOUR_RANGE: Record<string, readonly [number, number]> = { white: [0.2, 0.8], kraft: [0.14, 0.8] };

/**
 * How thick the board may be in a material, as Pacdora allows it (2026-12-18, the same rules on every
 * box; docs/pacdora-thickness-limits.md): a flute within its own range, cut off at the thickest board
 * the box takes; custom paperboard and art paper within theirs; custom corrugated board from N-flute up
 * to the box's thickest; a fixed weight only at its own thickness. Null when nothing is known (a rigid
 * box's wrap, a custom colour, a material an admin has added): then only the editor's general limits hold.
 */
export function thicknessRange(params: BoxParams | null, material: string): ThicknessRange | null {
    if (params?.style === 'flip-top-rectangle-150083') {
        // 150083: N/F + custom corrugated on (E+ greyed); thickness editable
        // inside each flute's Pacdora range, never locked to the caliper.
        const ranges: Record<string, readonly [number, number]> = {
            'white-custom': [.2, .8], 'kraft-custom': [.2, .8], 'art-custom': [.2, .5],
            'corrugated-n': [.8, 1], 'corrugated-f': [1, 1.2], 'corrugated-custom': [.8, 1.2],
        };
        const range = ranges[material];
        if (range) return { min: range[0], max: range[1], fixed: false };
    }
    if (params?.style === 'tuck-round-lock' || params?.style === 'tuck-snap-lock') {
        // Pacdora 110080 sweep 2026-12-23: thickness is editable inside each
        // stock's range, never locked to the selection caliper. 156004
        // (sweep 2026-12-24) also enables C/BE, so its custom board runs
        // to the BE bottom, 4 mm.
        const snap = params.style === 'tuck-snap-lock';
        const ranges: Record<string, readonly [number, number]> = {
            'white-custom': [.2, .8], 'kraft-custom': [.2, .8], 'art-custom': [.2, .5],
            'corrugated-n': [.8, 1], 'corrugated-f': [1, 1.2], 'corrugated-e': [1.1, 2],
            'corrugated-b': [2.5, 3], 'corrugated-custom': [.8, snap ? 4 : 3],
            ...(snap ? { 'corrugated-c': [3.5, 4] as const, 'corrugated-be': [4, 4] as const } : {}),
        };
        const range = ranges[material];
        if (range) return { min: range[0], max: range[1], fixed: false };
    }
    // 157080: thickness is editable inside Pacdora's range for every enabled
    // flute/custom grade (B-flute 2.5-3 mm on the page, 2026-12-23), even when
    // the deployed material library names the stock with a caliper suffix
    // (e.g. corrugated-b-275), which otherwise fell through to a locked
    // fixed-thickness spec. Fixed paper weights keep their own caliper.
    // 151240 takes N-flute only, so the generic box-max logic below caps
    // N and corrugated custom at the single 0.8 mm point (as on 181600);
    // paper customs stay editable in PAPER_RANGE.
    if (params?.style === 'flip-top-renovate') {
        const slug = material.toLowerCase();
        if (slug.includes('custom')) {
            if (slug.includes('art')) return { min: 0.2, max: 0.5, fixed: false };
            if (slug.includes('corrugated') || slug.includes('flute')) return { min: CUSTOM_FLUTE_MIN, max: 3, fixed: false };
            return { min: 0.2, max: 0.8, fixed: false };
        }
        const flute = /(?:corrugated-|^)(n|f|e|b)(?:-flute|flute)?(?:-|$)/.exec(slug)?.[1]
            ?? /^([nfeb])-flute/.exec(slug)?.[1];
        if (flute && FLUTE_RANGE[flute]) {
            const [min, max] = FLUTE_RANGE[flute];
            return { min, max, fixed: false };
        }
    }
    if (params?.style === 'tuck-lid-110090' && material === 'corrugated-custom') return { min: 0.8, max: 4, fixed: false };
    // 112060 enables flutes to B only, so custom corrugated caps at B's top (3).
    if (params?.style === 'christmas-heart-112060' && material === 'corrugated-custom') return { min: 0.8, max: 3, fixed: false };
    // 110090: flutes stay editable inside their Pacdora range (B-flute 2.5~3, as
    // the user screenshot shows), paper customs inside theirs; only fixed-weight
    // paper grades lock, via the generic rules below.
    if (params && measuredCartonStock(params)) {
        if (material === 'corrugated-aa') return { min: 9, max: 10, fixed: false };
        if (material === 'corrugated-bcb') return { min: 10, max: 10, fixed: true };
    }
    if (params && measuredTuckStock(params) && material.startsWith('corrugated-')) {
        const code = material.slice('corrugated-'.length);
        const max = code === 'aa' ? 10 : Object.hasOwn(tripleWall, code) ? tripleWall[code as keyof typeof tripleWall] : undefined;
        if (max) return { min: max - 1, max, fixed: false };
    }
    if (params && isDivider311050(params)) {
        if (material === 'corrugated-e') return { min: 1.5, max: 1.5, fixed: true };
        if (material === 'corrugated-f') return { min: 1, max: 1, fixed: true };
        if (material === 'corrugated-custom') return { min: CUSTOM_FLUTE_MIN, max: 1, fixed: false };
    }
    if (params?.style === 'hex-lid-base' && params.measuredPaperPreset && params.flapSizes?.standard) {
        // The 161080 editor accepts thinner custom paper and fixes F at one millimetre.
        if (material === 'corrugated-f') return { min: 1, max: 1, fixed: true };
        if (material === 'white-custom' || material === 'kraft-custom') return { min: .1, max: .8, fixed: false };
        if (material === 'art-custom') return { min: .1, max: .5, fixed: false };
    }
    if (params?.style === 'square-lid-base') {
        // 188260: paper thickness editable 0.1-0.5 mm, never locked to the grade;
        // corrugated N 0.8-1, F 1-1.2, custom 0.8-1.2 (E and thicker are greyed).
        if (/^(white|kraft|art)-/.test(material)) return { min: .1, max: .5, fixed: false };
        if (material === 'corrugated-n') return { min: .8, max: 1, fixed: false };
        if (material === 'corrugated-f') return { min: 1, max: 1.2, fixed: false };
        if (material === 'corrugated-custom') return { min: .8, max: 1.2, fixed: false };
    }
    if (params?.style === 'flower-lid-base' && params.measuredPaperPreset) {
        // Pacdora 163020 (design-area sweep 2026-12-23): every custom stock ranges 0.1-0.5 mm
        // (white/kraft custom start .5, art custom starts .2); 0.5 is the box's thickest board,
        // so fixed grades stay editable only inside the same 0.1-0.5 window, not locked.
        if (/^(white|kraft|art)-/.test(material)) return { min: .1, max: .5, fixed: false };
    }
    if (params?.style === 'octagon-flip-top') {
        const t = octagon158080Caliper(params, material);
        if (t !== undefined) return { min: t, max: t, fixed: true };
    }
    if (params && material === 'corrugated-ab' && (measuredFlipGiftStock(params) || measured0409Stock(params) === '151010-ab7')) {
        return { min: 7, max: 7, fixed: true };
    }
    if (params && boxKind(params) === 'rigid') return null;
    if (params && material === 'corrugated-custom' && isMeasured0409PickerSize(params)) {
        return { min: CUSTOM_FLUTE_MIN, max: 7, fixed: false };
    }
    // The measured F selectors lock to 1 mm. N and custom remain adjustable.
    if (material === 'corrugated-f' && (params?.cakeBagStock || params?.frontTab151120 ||
        (params?.flapSizes?.standard && (params.style === 'buttonhole-ampoule' || params.style === 'macaron'))))
        return { min: 1, max: 1, fixed: true };
    const boxMax = params ? boxMaxThickness(params) : null;
    const flute = /^corrugated-([a-z]+)$/.exec(material)?.[1];
    if (flute && FLUTE_RANGE[flute]) {
        const [min, top] = FLUTE_RANGE[flute];
        // A flute the box does not take (shown greyed) keeps its own range.
        const max = boxMax !== null && boxMax >= min ? Math.min(top, boxMax) : top;
        return { min, max, fixed: false };
    }
    if (material === 'corrugated-custom') return { min: CUSTOM_FLUTE_MIN, max: Math.max(boxMax ?? FLUTE_RANGE.ab[1], CUSTOM_FLUTE_MIN), fixed: false };
    const paper = PAPER_RANGE[material] ?? COLOUR_RANGE[material];
    if (paper) return { min: paper[0], max: paper[1], fixed: false };
    const spec = MATERIAL_COLORS[material];
    if (spec?.thicknessMm && !spec.customizable && !isGreyboard(spec)) return { min: spec.thicknessMm, max: spec.thicknessMm, fixed: true };
    return null;
}

/** A thickness (mm) brought inside a range; custom corrugated board that is too thin starts at 1.5 mm, as on Pacdora. */
export function clampThickness(mm: number, range: ThicknessRange | null, material?: string): number {
    if (!range) return mm;
    if (mm < range.min && material === 'corrugated-custom') return Math.min(Math.max(1.5, range.min), range.max);
    return Math.min(Math.max(mm, range.min), range.max);
}
