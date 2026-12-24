import { withBoard } from '@/lib/dieline/boxKind';
import { isManufactureTemplate, telescopicEditorMode } from '@/lib/dieline/catalogueMeasurements';
import { isMeasuredOpenTraySelection } from '@/lib/dieline/openTrayEditorSheet';
import {
    acceptsReverseTuck100010Reference,
    REVERSE_TUCK_100010_REFERENCE,
    doubleDoorManufactureAllowance,
    fromMm,
    roundSize,
    hasDepth,
    hasWidth,
    isCreaseSized,
    isRound,
    isStyleSupported,
    LIMITS,
    optionDefaults,
    round,
    styleOptions,
} from '@/lib/dieline/carry-handle-v3';
import { roundThickness } from '@/lib/dieline';
import { parseUploadedDielineFile, scaleUploadedDieline } from '@/lib/dieline/upload';
import { uploadAndActivateGlb, uploadAndActivatePhotoMockup } from '@/lib/three/customBoxUpload';
import { useBoxModels } from '@/components/boxes/useBoxModels';
import ThumbnailRenderer from '@/components/preview3d/ThumbnailRenderer';
import { cn } from '@/lib/utils';
import { useEditorStore } from '@/store/useEditorStore';
import type { BoxOptions, BoxParams } from '@/types/design';
import { ArrowRight, Box, Check, Image as ImageIcon, LayoutGrid, Loader2, Palette, Scissors, Search, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import MaterialPicker from './MaterialPicker';
import MeasuredMailerProof from './MeasuredMailerProof';
import { matchProduct } from './products';
import type { ProductItem } from './types';
import UnitSwitch from './UnitSwitch';

type Props = {
    products: ProductItem[];
    params: BoxParams | null;
    errors: string[];
    onPickProduct: (product: ProductItem) => void;
};

type DimKey = 'length' | 'width' | 'depth' | 'thickness';

/** A size in mm, in the box's unit. */
const inUnit = (vMm: number, unit: BoxParams['unit']) => roundSize(fromMm(vMm, unit), unit);

type RigidKey = 'boardThickness' | 'turnIn' | 'lidDepth' | 'lidClearance' | 'shoulderHeight';
const RIGID_FIELDS: {
    key: RigidKey;
    label: string;
    minMm: number;
    stepMm: number;
    stepIn: number;
    /** Value shown when none is set, in the box's unit. */
    fallback: (p: BoxParams) => number;
    /** Shown for these styles only (default: every rigid style). */
    only?: BoxParams['style'][];
    /** Hidden for these styles. */
    skip?: BoxParams['style'][];
    /** The paper tube's own name for it. */
    tubeLabel?: string;
}[] = [
    { key: 'boardThickness', label: 'Chipboard', minMm: LIMITS.thickness.min, stepMm: 0.1, stepIn: 0.01, fallback: (p) => p.thickness, skip: ['rigid-tube'] },
    { key: 'turnIn', label: 'Turn-in', minMm: 5, stepMm: 1, stepIn: 0.1, fallback: (p) => inUnit(isRound(p) ? 10 : p.style === 'rigid-double-door' ? 15 : p.style === 'rigid-magnetic-gift' ? 30 : p.style === 'rigid-flip-magnetic' ? 30.3 : p.style === 'lotion-lid-36601009' ? 15 : 18, p.unit), skip: ['rigid-double-door-open', 'rigid-magnetic', 'rigid-open-gift'], tubeLabel: 'Curled edge' },
    { key: 'lidDepth', label: 'Lid depth', minMm: 5, stepMm: 1, stepIn: 0.1, fallback: (p) => roundSize(p.depth / (isRound(p) ? 4 : 2), p.unit), tubeLabel: 'Lid height', skip: ['rigid-double-door', 'rigid-double-door-open', 'rigid-magnetic-gift', 'rigid-drawer', 'rigid-lid-base', 'lotion-lid-36601009', 'rigid-book', 'rigid-magnetic', 'long-sleeve-drawer', 'drawer-gift-36021001', 'rigid-open-gift'] },
    // The shoulder box's lid sits on the neck, not over the base, so it has no clearance to set.
    { key: 'lidClearance', label: 'Clearance', minMm: 0, stepMm: 0.1, stepIn: 0.01, fallback: (p) => inUnit(isRound(p) ? 0.5 : p.style === 'lotion-lid-36601009' ? 1.4 : 1.5, p.unit), skip: ['rigid-shoulder', 'rigid-magnetic', 'long-sleeve-drawer', 'rigid-open-gift'] },
    // The band of neck that shows between the lid and the base.
    { key: 'shoulderHeight', label: 'Neck band', minMm: 0, stepMm: 1, stepIn: 0.05, fallback: (p) => inUnit(11, p.unit), only: ['rigid-shoulder'] },
];

const FIELDS: { key: DimKey; label: string; short: string; minMm: number; stepMm: number; stepIn: number }[] = [
    { key: 'length', label: 'Length', short: 'L', minMm: LIMITS.dimension.min, stepMm: 1, stepIn: 0.1 },
    { key: 'width', label: 'Width', short: 'W', minMm: LIMITS.dimension.min, stepMm: 1, stepIn: 0.1 },
    { key: 'depth', label: 'Depth (Height)', short: 'D', minMm: LIMITS.dimension.min, stepMm: 1, stepIn: 0.1 },
    { key: 'thickness', label: 'Thickness', short: 'T', minMm: LIMITS.thickness.min, stepMm: 0.1, stepIn: 0.01 },
];

const minForUnit = (minMm: number, unit: 'mm' | 'in') => (minMm <= 0 ? 0 : roundSize(fromMm(minMm, unit), unit));

function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
    return (
        <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-xs font-bold tracking-[0.08em] text-slate-400 uppercase">{children}</h3>
            {aside}
        </div>
    );
}
/** A number input that only commits on blur / Enter, so typing does not flood the undo history. */
function DimensionInput({
    label,
    short,
    value,
    unit,
    min = 0,
    max,
    step = 'any',
    disabled = false,
    onCommit,
}: {
    label: string;
    short?: string;
    value: number;
    unit: string;
    min?: number;
    /** Typed values above it are brought down to it. */
    max?: number;
    step?: number | 'any';
    /** Shown but not editable (a stock that comes in one thickness only). */
    disabled?: boolean;
    onCommit: (v: number) => void;
}) {
    const displayValue = String(unit === 'mm' ? round(value, 2) : unit === 'in' ? round(value, 4) : value);
    const [text, setText] = useState(displayValue);
    useEffect(() => setText(displayValue), [displayValue]);

    const commit = () => {
        // Merely tabbing through a rounded display must not overwrite a stored dimension.
        if (text === displayValue) return;
        const typed = Number(text);
        if (!Number.isFinite(typed) || typed < 0 || (min > 0 && typed <= 0)) {
            setText(displayValue);
            return;
        }
        // Inside the limits, as Pacdora keeps a board inside its material's range.
        const n = Math.max(min, max === undefined ? typed : Math.min(typed, max));
        if (n !== value) onCommit(n);
        else setText(displayValue);
    };

    return (
        <label className="group flex flex-col gap-1.5">
            <span className="text-xs font-medium text-slate-600">{label}</span>
            <div className={cn(disabled && 'opacity-60', 'focus-within:border-brand-400 focus-within:ring-brand-500/20 flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 transition focus-within:bg-brand-50/30 focus-within:ring-4 hover:border-brand-300')}>
                {short && <span className="text-brand-600 text-[10px] font-bold">{short}</span>}
                <input
                    type="number"
                    inputMode="decimal"
                    min={min}
                    max={max}
                    step={step}
                    disabled={disabled}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onBlur={commit}
                    onKeyDown={(e) => {
                        if (e.key === '-' || e.key === 'e' || e.key === 'E') e.preventDefault();
                        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                    }}
                    className="w-full min-w-0 bg-transparent py-2 text-sm font-semibold text-slate-900 tabular-nums outline-none"
                />
                <span className="text-xs text-brand-600 font-medium">{unit}</span>
            </div>
        </label>
    );
}

/**
 * Size of an uploaded dieline and the unit it was read in, with the parser's warnings. When the
 * unit was a guess (pixels, or no unit at all) the customer types the real width and the whole
 * drawing is rescaled (plan: "units se asli size; user ek dimension confirm kare").
 */
function UploadedSize() {
    const source = useEditorStore((s) => s.design.source);
    const setSource = useEditorStore((s) => s.setSource);
    const [draft, setDraft] = useState('');
    if (source.kind !== 'uploaded-dieline' || !source.widthMm || !source.heightMm) return null;
    const width = source.widthMm;
    const height = source.heightMm;

    // Once the customer has checked the size, the "check the size" warnings are done with.
    const sizeSettled = () => (source.warnings ?? []).filter((w) => !w.includes('Check the size below'));

    const confirm = (realWidth: number) => {
        if (!(realWidth > 0)) return;
        setSource({ ...scaleUploadedDieline(source, realWidth / width), scaleConfirmed: true, warnings: sizeSettled() });
        setDraft('');
    };

    return (
        <div
            className={cn(
                'mt-2.5 rounded-2xl border p-3 text-xs',
                source.scaleConfirmed ? 'border-slate-200 bg-slate-50/70' : 'border-amber-300 bg-amber-50',
            )}
        >
            <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800">Size</span>
                <span className="text-slate-600 tabular-nums">
                    {round(width, 1)} × {round(height, 1)} mm
                </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500">
                Read in {source.unit ?? 'mm'} · {source.panels.length} panel{source.panels.length === 1 ? '' : 's'}
                {source.foldMapped ? ' · folds mapped' : ''}
            </p>
            {(source.warnings ?? []).map((w) => (
                <p key={w} className="mt-1.5 text-[11px] text-amber-800">
                    {w}
                </p>
            ))}
            <form
                className="mt-2 flex items-center gap-1.5"
                onSubmit={(e) => {
                    e.preventDefault();
                    confirm(Number(draft));
                }}
            >
                <input
                    type="number"
                    min={1}
                    step="0.1"
                    inputMode="decimal"
                    aria-label="Real width in mm"
                    placeholder={`Real width (${round(width, 1)} mm)`}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs tabular-nums"
                />
                <button
                    type="submit"
                    disabled={!(Number(draft) > 0)}
                    className="bg-brand-700 h-8 shrink-0 rounded-lg px-2.5 text-[11px] font-semibold text-white disabled:opacity-40"
                >
                    Rescale
                </button>
                {!source.scaleConfirmed && (
                    <button
                        type="button"
                        onClick={() => setSource({ ...source, scaleConfirmed: true, warnings: sizeSettled() })}
                        className="h-8 shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-700"
                    >
                        Size is right
                    </button>
                )}
            </form>
        </div>
    );
}

export default function BoxSettings({ products, onPickProduct }: Omit<Props, 'errors'>) {
    const source = useEditorStore((s) => s.design.source);
    const setSource = useEditorStore((s) => s.setSource);
    const lineTaggingMode = useEditorStore((s) => s.lineTaggingMode);
    const setLineTaggingMode = useEditorStore((s) => s.setLineTaggingMode);
    const dielineInputRef = useRef<HTMLInputElement>(null);
    const glbInputRef = useRef<HTMLInputElement>(null);
    const photoInputRef = useRef<HTMLInputElement>(null);
    const [dielineError, setDielineError] = useState<string | null>(null);
    const [customBusy, setCustomBusy] = useState<'glb' | 'photo' | null>(null);
    const [query, setQuery] = useState('');
    const [category, setCategory] = useState<ProductItem['construction'] | 'all'>('all');

    const onUploadDieline = async (file: File | undefined) => {
        if (!file) return;
        setDielineError(null);
        try {
            const parsed = await parseUploadedDielineFile(file);
            setSource({ kind: 'uploaded-dieline', ...parsed });
            setLineTaggingMode(true);
        } catch (e) {
            setDielineError((e as Error).message || 'Could not parse dieline file.');
        } finally {
            if (dielineInputRef.current) dielineInputRef.current.value = '';
        }
    };

    const onUploadGlb = async (file: File | undefined) => {
        if (!file) return;
        setDielineError(null);
        setCustomBusy('glb');
        try {
            await uploadAndActivateGlb(file);
        } catch (e) {
            setDielineError((e as Error).message || 'Could not load 3D GLB model.');
        } finally {
            setCustomBusy(null);
            if (glbInputRef.current) glbInputRef.current.value = '';
        }
    };

    const onUploadPhoto = async (file: File | undefined) => {
        if (!file) return;
        setDielineError(null);
        setCustomBusy('photo');
        try {
            await uploadAndActivatePhotoMockup(file);
        } catch (e) {
            setDielineError((e as Error).message || 'Could not upload mockup photo.');
        } finally {
            setCustomBusy(null);
            if (photoInputRef.current) photoInputRef.current.value = '';
        }
    };

    // Derive the card state from the same source that owns the selection. Using the
    // `params` prop here can briefly pair a new source with stale derived params.
    const matched = source.kind === 'parametric' ? matchProduct(products, source.params) : undefined;

    // Search and construction filter over the catalogue (only the constructions it has).
    const categories = useMemo(
        () => (['folding', 'corrugated', 'rigid'] as const).filter((c) => products.some((p) => p.construction === c)),
        [products],
    );
    const needle = query.trim().toLowerCase();
    const shown = products.filter(
        (p) =>
            (category === 'all' || p.construction === category) &&
            (!needle || p.name.toLowerCase().includes(needle) || p.style.toLowerCase().replace(/-/g, ' ').includes(needle)),
    );
    // The boxes' 3D pictures, the same as in the box library: those on screen are drawn first.
    const pictures = useBoxModels(products, shown);

    return (
        <div className="flex h-full min-h-0 flex-col">
            <ThumbnailRenderer job={pictures.job} onReady={pictures.onReady} />
            <section className="-mx-5 flex min-h-0 flex-1 flex-col overflow-hidden px-5">
                <a
                    href="/boxes"
                    className="border-brand-200 bg-brand-50 text-brand-800 hover:bg-brand-100 focus-visible:ring-brand-500/50 mb-2 flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset"
                >
                    <LayoutGrid className="size-4 shrink-0" />
                    <span className="flex-1">Browse by category</span>
                    <ArrowRight className="size-4 shrink-0" />
                </a>
                <label className="focus-within:border-brand-400 focus-within:ring-brand-100 flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 transition focus-within:bg-white focus-within:ring-4">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                        <Search className="size-4 shrink-0 text-slate-400" />
                        <input
                            type="search"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search box styles…"
                            aria-label="Search box styles"
                            className="w-full min-w-0 bg-transparent py-2.5 text-sm text-slate-800 outline-none placeholder:text-slate-400"
                        />
                    </div>
                </label>
                <div className="mt-2 flex shrink-0 items-center justify-between gap-2">
                    <div className="mt-1 flex min-w-0 flex-nowrap gap-1.5 overflow-x-auto overflow-y-hidden pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="radiogroup" aria-label="Construction">
                    {(['all', ...categories] as const).map((c) => (
                        <button
                            key={c}
                            type="button"
                            role="radio"
                            aria-checked={category === c}
                            onClick={() => setCategory(c)}
                            className={cn(
                                'shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold capitalize transition',
                                category === c
                                    ? 'bg-brand-700 text-white shadow-sm'
                                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
                            )}
                        >
                            {c}
                        </button>
                    ))}
                    </div>
                </div>

                <div className="mt-3 -mr-5 w-full min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto [scrollbar-width:thin]">
                    {shown.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
                            No box style matches &ldquo;{query}&rdquo;.
                        </div>
                    ) : (
                    <div className="grid min-w-0 grid-cols-2 gap-2.5 pt-2 pr-2">
                    {shown.map((product) => {
                        const active = source.kind === 'parametric' && matched?.id === product.id;
                        const picture = pictures.pictureOf(product);
                        return (
                            <button
                                key={product.id}
                                ref={pictures.watch(product.id)}
                                type="button"
                                aria-pressed={active}
                                aria-label={`Select ${product.name}`}
                                onClick={(event) => {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    onPickProduct(product);
                                }}
                                className={cn(
                                    'group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border text-center transition-transform duration-150 ease-out motion-reduce:transition-none',
                                    active
                                        ? 'border-2 border-brand-600 bg-brand-50'
                                        : 'border-slate-200 bg-white hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md hover:shadow-slate-200/80',
                                )}
                            >
                                {active && (
                                    <span
                                        aria-hidden="true"
                                        className="bg-brand-700 absolute top-1.5 right-1.5 z-20 flex size-5 items-center justify-center rounded-full text-white shadow-sm ring-2 ring-white"
                                    >
                                        <Check className="size-3" strokeWidth={3} />
                                    </span>
                                )}
                                <div
                                    className={cn(
                                        'relative z-10 flex h-[88px] items-center justify-center p-2.5',
                                        active ? 'bg-brand-50' : 'bg-gradient-to-b from-slate-50 to-white',
                                    )}
                                >
                                    <div className="relative z-10 flex h-full w-full items-center justify-center">
                                        {picture ? (
                                            <img src={picture} alt="" className="h-full w-full object-contain drop-shadow-[0_6px_6px_rgba(15,23,42,0.12)]" />
                                        ) : (
                                            <span className="flex size-14 items-center justify-center rounded-full bg-gradient-to-br from-brand-50 to-white text-brand-700">
                                                <svg viewBox="0 0 48 48" className="size-9" fill="none" aria-hidden="true">
                                                    <path d="M24 5.5 41 14.5v19L24 43 7 33.5v-19L24 5.5Z" fill="currentColor" fillOpacity=".08" />
                                                    <path d="M24 5.5 41 14.5 24 24 7 14.5 24 5.5Z" fill="currentColor" fillOpacity=".13" />
                                                    <path d="M7 14.5 24 24m0 0 17-9.5M24 24v19m0-37.5 17 9v19L24 43 7 33.5v-19L24 5.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                                                    <path d="m15.5 10 17 9.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                                                </svg>
                                            </span>
                                        )}
                                    </div>
                                </div>
                                <div className="relative z-10 px-2 pt-1 pb-2.5">
                                    <div className="flex min-h-8 items-center justify-center">
                                        <span
                                            className={cn(
                                                'line-clamp-2 text-xs leading-4 font-semibold',
                                                active ? 'text-brand-900' : 'text-slate-800',
                                            )}
                                        >
                                            {product.name}
                                        </span>
                                    </div>
                                    <div className="mt-0.5 flex min-h-[18px] items-center justify-center gap-1 text-[11px] text-slate-500 capitalize">
                                        {product.construction}
                                        {!isStyleSupported(product.default_params.style) && (
                                            <span className="rounded-full bg-slate-100 px-1.5 py-px text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                                                Soon
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </button>
                        );
                    })}
                    </div>
                    )}
                </div>
            </section>

            {/* Custom upload (Dieline / 3D / Photo) section - will be enabled in later stage */}
            {/*
            <section>
                <SectionTitle>Custom upload (Dieline / 3D / Photo)</SectionTitle> */}
            {/*
            <section>
                <input
                    ref={dielineInputRef}
                    type="file"
                    accept=".svg,.dxf,image/svg+xml"
                    className="hidden"
                    onChange={(e) => void onUploadDieline(e.target.files?.[0])}
                />
                <input
                    ref={glbInputRef}
                    type="file"
                    accept=".glb,model/gltf-binary"
                    className="hidden"
                    onChange={(e) => void onUploadGlb(e.target.files?.[0])}
                />
                <input
                    ref={photoInputRef}
                    type="file"
                    accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                    className="hidden"
                    onChange={(e) => void onUploadPhoto(e.target.files?.[0])}
                />
                <div className="flex flex-col gap-2">
                    <button
                        type="button"
                        onClick={() => dielineInputRef.current?.click()}
                        className="hover:border-brand-400 hover:bg-brand-50/50 hover:text-brand-700 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-3 py-2.5 text-xs font-semibold text-slate-700 transition"
                    >
                        <Upload className="size-3.5" />
                        Upload custom dieline (SVG / DXF)
                    </button>
                    <div className="grid grid-cols-2 gap-2">
                        <button
                            type="button"
                            disabled={customBusy !== null}
                            onClick={() => glbInputRef.current?.click()}
                            className="hover:border-brand-400 hover:bg-brand-50/50 hover:text-brand-700 flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-2.5 py-2 text-[11px] font-semibold text-slate-700 transition disabled:opacity-60"
                        >
                            {customBusy === 'glb' ? <Loader2 className="size-3.5 animate-spin" /> : <Box className="size-3.5" />}
                            {customBusy === 'glb' ? 'Validating…' : '3D GLB'}
                        </button>
                        <button
                            type="button"
                            disabled={customBusy !== null}
                            onClick={() => photoInputRef.current?.click()}
                            className="hover:border-brand-400 hover:bg-brand-50/50 hover:text-brand-700 flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-2.5 py-2 text-[11px] font-semibold text-slate-700 transition disabled:opacity-60"
                        >
                            {customBusy === 'photo' ? <Loader2 className="size-3.5 animate-spin" /> : <ImageIcon className="size-3.5" />}
                            {customBusy === 'photo' ? 'Uploading…' : 'Photo mockup'}
                        </button>
                    </div>
                </div>

                {dielineError && <p className="mt-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700">{dielineError}</p>}
                {source.kind === 'uploaded-dieline' && <UploadedSize />}
                {source.kind === 'uploaded-dieline' && (
                    <div className="mt-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
                        <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-800">Line tagging</span>
                            <span className="text-[11px] text-slate-500 tabular-nums">
                                {(source.lines ?? []).filter((l) => l.tag === 'cut').length} cut ·{' '}
                                {(source.lines ?? []).filter((l) => l.tag === 'fold').length} fold
                            </span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500">
                            Enable tagging, then click any line on the canvas to switch it between Cut (solid) and Fold (dashed).
                        </p>
                        <button
                            type="button"
                            aria-pressed={lineTaggingMode}
                            onClick={() => setLineTaggingMode(!lineTaggingMode)}
                            className={cn(
                                'mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition',
                                lineTaggingMode
                                    ? 'bg-rose-600 text-white shadow-sm'
                                    : 'border border-slate-200 bg-white text-slate-700 hover:border-slate-300',
                            )}
                        >
                            <Scissors className="size-3.5" />
                            {lineTaggingMode ? 'Tagging active (click lines)' : 'Tag cut / fold lines'}
                        </button>
                    </div>
                )}
            </section>
            */}
        </div>
    );
}

/** A row of buttons picking one value (same look as the mm / in switch). */
function Segmented<T extends string | number>({
    label,
    value,
    options,
    onChange,
}: {
    label: string;
    value: T;
    options: { value: T; label: string }[];
    onChange: (v: T) => void;
}) {
    return (
        <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-slate-500">{label}</span>
            <div className="flex rounded-xl bg-slate-100 p-0.5 text-xs font-semibold" role="radiogroup" aria-label={label}>
                {options.map((o) => (
                    <button
                        key={String(o.value)}
                        type="button"
                        role="radio"
                        aria-checked={value === o.value}
                        onClick={() => onChange(o.value)}
                        className={cn(
                            'flex-1 rounded-lg px-2 py-1.5 transition',
                            value === o.value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700',
                        )}
                    >
                        {o.label}
                    </button>
                ))}
            </div>
        </div>
    );
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
    return (
        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2">
            <span>
                <span className="block text-xs font-semibold text-slate-800">{label}</span>
                <span className="block text-xs text-slate-500">{hint}</span>
            </span>
            <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="accent-brand-600 size-4" />
        </label>
    );
}

/** Variations the current style supports (lib/dieline STYLE_OPTIONS): bottom, window, hang tab, … */
function StyleOptions({ params }: { params: BoxParams }) {
    const updateParams = useEditorStore((s) => s.updateParams);
    const keys = styleOptions(params.style);
    if (!keys.length) return null;
    const defaults = optionDefaults(params.style);
    const o = params.options ?? {};
    const set = (patch: Partial<BoxOptions>) => updateParams({ options: { ...o, ...patch } });
    const holes = o.holes ?? defaults.holes;

    return (
        <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3">
            <div className="text-xs font-bold tracking-[0.08em] text-slate-400 uppercase">Style options</div>
            {keys.includes('bottom') && (
                <Segmented
                    label="Bottom"
                    value={o.bottom ?? defaults.bottom}
                    options={[
                        { value: 'tuck', label: 'Tuck' },
                        { value: 'snap-lock', label: 'Snap lock' },
                        { value: 'auto-lock', label: 'Auto lock' },
                    ]}
                    onChange={(bottom) => set({ bottom })}
                />
            )}
            {keys.includes('sides') && (
                <Segmented
                    label="Shape"
                    value={o.sides ?? defaults.sides}
                    options={[
                        { value: 6, label: 'Hexagon' },
                        { value: 8, label: 'Octagon' },
                    ]}
                    onChange={(sides) => set({ sides })}
                />
            )}
            {keys.includes('flaps') && (
                <Segmented
                    label="Flaps"
                    value={o.flaps ?? defaults.flaps}
                    options={[
                        { value: 'rsc', label: 'Meet (RSC)' },
                        { value: 'fol', label: 'Overlap' },
                        { value: 'hsc', label: 'Open top' },
                    ]}
                    onChange={(flaps) => set({ flaps })}
                />
            )}
            {keys.includes('holes') && (
                <>
                    <div className="grid grid-cols-2 gap-2.5">
                        <DimensionInput
                            label="Rows"
                            value={holes.rows}
                            unit=""
                            min={1}
                            step={1}
                            onCommit={(rows) => set({ holes: { ...holes, rows: Math.max(1, Math.min(12, Math.round(rows))) } })}
                        />
                        <DimensionInput
                            label="Columns"
                            value={holes.cols}
                            unit=""
                            min={1}
                            step={1}
                            onCommit={(cols) => set({ holes: { ...holes, cols: Math.max(1, Math.min(12, Math.round(cols))) } })}
                        />
                    </div>
                    <Segmented
                        label="Hole shape"
                        value={holes.shape}
                        options={[
                            { value: 'round', label: 'Round' },
                            { value: 'square', label: 'Square' },
                        ]}
                        onChange={(shape) => set({ holes: { ...holes, shape } })}
                    />
                </>
            )}
            {keys.includes('window') && (
                <Toggle label="Window" hint="Cut-out to show the product" checked={!!o.window} onChange={(window) => set({ window })} />
            )}
            {keys.includes('hangTab') && (
                <Toggle label="Hang tab" hint="Euro slot for retail pegs" checked={!!o.hangTab} onChange={(hangTab) => set({ hangTab })} />
            )}
        </div>
    );
}

/** Inside dimensions, units, board thickness and board material controls (Basics sidebar tab). */
export function BoxBasics({ params, errors }: Pick<Props, 'params' | 'errors'>) {
    const updateParams = useEditorStore((s) => s.updateParams);
    const source = useEditorStore((s) => s.design.source);
    const inBoxUnit = (mm: number) => (params ? roundThickness(fromMm(mm, params.unit), params.unit) : mm);
    const [doubleDoorSizeMode, setDoubleDoorSizeMode] = useState<'manufacture' | 'inside'>('manufacture');
    const measuredOctagon = params?.style === 'octagon-flip-top';
    const showDoubleDoorSizeMode = params?.style === 'rigid-double-door-open' || params?.style === 'rigid-double-door';
    const magneticSize = params?.rigidCoreProfile === 36101102 && params.style === 'rigid-magnetic-gift';
    const currentSizeMode = showDoubleDoorSizeMode ? doubleDoorSizeMode : 'manufacture';
    const manufactureSize = magneticSize || params?.rigidCoreProfile === 360101 || params?.rigidCoreProfile === 361011 || params?.rigidCoreProfile === 360180 || (showDoubleDoorSizeMode && doubleDoorSizeMode === 'manufacture');
    const allowance = (key: DimKey) => magneticSize ? (key === 'depth' ? params.thickness : 0)
        : params && manufactureSize ? doubleDoorManufactureAllowance(params, key) : 0;
    const reverseTuckReferenceAvailable = !!params && acceptsReverseTuck100010Reference(params);
    const reference = REVERSE_TUCK_100010_REFERENCE;
    const material = useEditorStore((s) => s.design.material);
    const telescopicMode = params?.style === 'lid-base' ? telescopicEditorMode(params, material) : undefined;
    const isReverseTuckReference = reverseTuckReferenceAvailable && material === reference.material &&
        Object.entries(reference.params).every(([key, value]) => params?.[key as keyof BoxParams] === value);

    return (
        <div className="flex flex-col gap-7">
            {params ? (
                <section>
                    <SectionTitle
                        aside={<UnitSwitch params={params} />}
                    >
                        {telescopicMode === 'outer' ? 'Outer dimensions' : telescopicMode === 'inside' ? 'Inner dimensions' : manufactureSize || isManufactureTemplate(params, material) || isReverseTuckReference || isMeasuredOpenTraySelection(source, material) ? 'Manufacture dimensions' : reverseTuckReferenceAvailable ? 'Box dimensions' : isCreaseSized(params) ? 'Crease to crease size' : 'Inside size'}
                    </SectionTitle>
                    {reverseTuckReferenceAvailable && (
                        <button
                            type="button"
                            className="mb-3 text-left text-xs font-medium text-brand-600 hover:underline disabled:opacity-60"
                            disabled={isReverseTuckReference}
                            onClick={() => {
                                useEditorStore.getState().setMaterial(reference.material);
                                updateParams(reference.params);
                            }}
                        >
                            {isReverseTuckReference ? 'Pacdora reference: 120 × 60 × 160 mm, 350g white paperboard' : 'Load Pacdora reference: 120 × 60 × 160 mm, 350g white paperboard'}
                        </button>
                    )}
                    {telescopicMode && material === 'kraft-250g' && (
                        <label className="mb-3 flex items-center justify-between gap-2 text-xs font-semibold text-slate-600">
                            Size mode
                            <select className="rounded-lg border border-slate-200 bg-white px-2 py-1" value={telescopicMode}
                                onChange={(e) => {
                                    const mode = e.target.value;
                                    if (mode === 'inside' || mode === 'outer' || mode === 'manufacture') updateParams({ telescopicSizeMode: mode });
                                }}>
                                <option value="manufacture">Manufacture dimensions</option>
                                <option value="inside">Inner dimensions</option>
                                <option value="outer">Outer dimensions</option>
                            </select>
                        </label>
                    )}
                    {showDoubleDoorSizeMode && (
                        <label className="mb-3 flex items-center justify-between gap-2 text-xs font-semibold text-slate-600">
                            Size mode
                            <select className="rounded-lg border border-slate-200 bg-white px-2 py-1" value={doubleDoorSizeMode}
                                onChange={(e) => setDoubleDoorSizeMode(e.target.value === 'inside' ? 'inside' : 'manufacture')}>
                                <option value="manufacture">Manufacture dimensions</option>
                                <option value="inside">Inside dimensions</option>
                            </select>
                        </label>
                    )}
                    <div className="grid grid-cols-2 gap-2.5">
                        {/* The hexagon, octagon and paper tube have no width, the presentation folder and envelope no height (lib/dieline/size.ts). */}
                        {FIELDS.filter(
                            (f) =>
                                (f.key !== 'width' || hasWidth(params)) &&
                                (f.key !== 'depth' || hasDepth(params)) &&
                                // The board's thickness sits under the material (MaterialPicker); a rigid box's is the
                                // Chipboard field below, and only the tube has it here.
                                (f.key !== 'thickness' || (params.construction === 'rigid' && isRound(params))),
                        ).map((f) => (
                            <DimensionInput
                                key={f.key}
                                disabled={measuredOctagon}
                                label={f.key === 'length' && isRound(params) ? 'Diameter' : f.label}
                                short={f.key === 'length' && isRound(params) ? 'Ø' : f.short}
                                value={manufactureSize ? params[f.key] + allowance(f.key) : params[f.key]}
                                unit={params.unit}
                                min={minForUnit(f.minMm, params.unit) + allowance(f.key)}
                                max={f.key === 'thickness' ? inBoxUnit(LIMITS.thickness.max) : undefined}
                                step={params.unit === 'in' ? f.stepIn : f.stepMm}
                                onCommit={(v) => updateParams(f.key === 'length' && !hasWidth(params) ? { length: v, width: v } : { [f.key]: manufactureSize ? round(v - allowance(f.key), 8) : v })}
                            />
                        ))}
                    </div>
                    {source.kind === 'parametric' && !params.options?.doubleDoor && <StyleOptions params={params} />}
                    {params.construction === 'rigid' && (
                        <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-3">
                            <div className="mb-2.5 text-[11px] font-bold tracking-[0.08em] text-slate-400 uppercase">{params.options?.doubleDoor ? 'Custom thickness' : 'Rigid construction'}</div>
                            <div className="grid grid-cols-2 gap-2.5">
                                {RIGID_FIELDS.filter((f) => (!params.options?.doubleDoor || f.key === 'boardThickness') && (!f.only || f.only.includes(params.style)) && !f.skip?.includes(params.style)).map((f) => (
                                    <DimensionInput
                                        key={f.key}
                                        label={(isRound(params) && f.tubeLabel) || f.label}
                                        value={Number(params.rigid?.[f.key] ?? f.fallback(params))}
                                        unit={params.unit}
                                        min={minForUnit(f.minMm, params.unit)}
                                        max={f.key === 'boardThickness' ? inBoxUnit(LIMITS.thickness.max) : undefined}
                                        step={params.unit === 'in' ? f.stepIn : f.stepMm}
                                        onCommit={(v) =>
                                            updateParams({
                                                ...(f.key === 'boardThickness' ? withBoard(params, v, currentSizeMode) : {}),
                                                rigid: { boardThickness: params.thickness, turnIn: inUnit(18, params.unit), ...params.rigid, [f.key]: v },
                                            })
                                        }
                                    />
                                ))}
                            </div>
                        </div>
                    )}
                    {errors.length > 0 && (
                        <ul className="mt-3 space-y-1 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                            {errors.map((e) => (
                                <li key={e}>{e}</li>
                            ))}
                        </ul>
                    )}
                </section>
            ) : (
                source.kind === 'uploaded-dieline' && (
                    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-600">
                        Custom uploaded dieline active. Scale its size in the <span className="font-semibold text-slate-800">Box Styles</span> tab, or
                        choose its board material below.
                    </div>
                )
            )}

            {measuredOctagon && !params.measuredPaperPreset ? (
                <section>
                    <SectionTitle>Reference stock</SectionTitle>
                    <p className="text-xs text-slate-600">E-flute corrugated board · 1.5 mm · Fixed Manufacture size</p>
                </section>
            ) : !params?.options?.doubleDoor && <MaterialPicker params={params} doubleDoorSizeMode={currentSizeMode} />}
            {params?.style === 'mailer' && <MeasuredMailerProof />}

            {/* Finish options */}
            {!params?.options?.doubleDoor && <FinishOptions />}
        </div>
    );
}

/** Surface finish options (Lamination, Foil, Spot UV) */
function FinishOptions() {
    const finish = useEditorStore((s) => s.design.finish);
    const setFinish = useEditorStore((s) => s.setFinish);

    return (
        <section className="mb-4">
            <SectionTitle>Finish</SectionTitle>
            <div className="flex flex-col gap-3">
                {/* Lamination */}
                <div>
                    <div className="mb-2 text-[11px] font-semibold text-slate-600 uppercase tracking-wide">Lamination</div>
                    <div className="grid grid-cols-3 gap-1.5">
                        {(['matte', 'gloss', 'soft-touch'] as const).map((lam) => (
                            <button
                                key={lam}
                                type="button"
                                onClick={() => setFinish({ lamination: lam })}
                                className={cn(
                                    'rounded-lg py-1.5 text-[11px] font-semibold capitalize transition',
                                    (finish?.lamination ?? 'matte') === lam
                                        ? 'bg-brand-700 text-white shadow-sm'
                                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
                                )}
                            >
                                {lam}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Foil */}
                <div>
                    <div className="mb-2 text-[11px] font-semibold text-slate-600 uppercase tracking-wide">Foil</div>
                    <div className="grid grid-cols-2 gap-1.5">
                        {(['none', 'gold', 'silver'] as const).map((foil) => (
                            <button
                                key={foil}
                                type="button"
                                onClick={() => setFinish({ foil })}
                                className={cn(
                                    'rounded-lg px-2.5 py-1.5 text-[11px] font-semibold capitalize transition',
                                    (finish?.foil ?? 'none') === foil
                                        ? 'bg-brand-700 text-white shadow-sm'
                                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
                                )}
                            >
                                {foil === 'none' ? 'No Foil' : `${foil} Foil`}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Spot UV */}
                <div>
                    <div className="mb-2 text-[11px] font-semibold text-slate-600 uppercase tracking-wide">Special Effects</div>
                    <button
                        type="button"
                        onClick={() => setFinish({ spotUv: !finish?.spotUv })}
                        className={cn(
                            'w-full rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition',
                            finish?.spotUv ? 'bg-brand-700 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
                        )}
                    >
                        Spot UV
                    </button>
                </div>
            </div>
        </section>
    );
}
