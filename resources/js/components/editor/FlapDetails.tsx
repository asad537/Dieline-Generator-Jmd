import { carryHandleSettings, type CarryField } from '@/lib/dieline/carryHandleSettings';
import { drawingForMaterial } from '@/lib/dieline/catalogueMeasurements';
import { flapFields, fromMm, round, flapGroups, flapLabel, flapsChanged, isCount, type FlapGroup } from '@/lib/dieline';
import { cn } from '@/lib/utils';
import { useEditorStore } from '@/store/useEditorStore';
import type { BoxParams, FlapKey } from '@/types/design';
import { ChevronRight, MousePointerClick, RotateCcw, Scissors } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import UnitSwitch from './UnitSwitch';
import SelfLockFlapDetails from './TrayDetailsPanel';
import PizzaDetailsPanel from './PizzaDetailsPanel';
import DrawerDetailsPanel from './DrawerDetailsPanel';
import GableDetailsPanel from './GableDetailsPanel';

type PillowKey = 'thumb' | 'thumbDepth' | 'glue' | 'bleed';

function PillowDetails({ params }: { params: BoxParams }) {
    const update = useEditorStore((s) => s.updateParams);
    const open = useEditorStore((s) => s.flapFocus);
    const setOpen = useEditorStore((s) => s.setFlapFocus);
    const setHint = useEditorStore((s) => s.setFlapHint);
    const factor = params.unit === 'in' ? 25.4 : 1;
    const values = params.pillowDetails ?? {};
    const resolved = flapFields(params);
    const specs: { key: PillowKey; label: string; value: number; min: number; max: number }[] = [
        { key: 'thumb', label: 'Thumb cut', ...resolved.tuck },
        { key: 'thumbDepth', label: 'Y · Thumb cut depth', ...resolved.lock },
        { key: 'glue', label: 'Glue flap', ...resolved.glue },
        { key: 'bleed', label: 'Bleed', ...resolved.bleed },
    ];
    const field = (key: PillowKey) => specs.find((s) => s.key === key)!;
    const input = (key: PillowKey) => {
        const s = field(key);
        const hint: FlapKey = key === 'thumb' ? 'tuck' : key === 'thumbDepth' ? 'lock' : key;
        return <span onMouseEnter={() => setHint(hint)} onMouseLeave={() => setHint(null)} onFocus={() => setHint(hint)} onBlur={() => setHint(null)}><PillowInput label={s.label} value={s.value} min={s.min} max={s.max} unit={params.unit} onChange={(v) => update({ pillowDetails: { ...values, [key]: v * factor } })} /></span>;
    };
    const groups: { key: PillowKey; label: string; more: PillowKey[] }[] = [
        { key: 'thumb', label: 'Thumb cut', more: ['thumbDepth'] },
        { key: 'glue', label: 'Glue flap', more: [] },
        { key: 'bleed', label: 'Bleed', more: [] },
    ];
    return <div className="flex flex-col gap-3">
        <p className="border-brand-100 bg-brand-50/70 text-brand-900 flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-relaxed"><MousePointerClick className="text-brand-600 mt-0.5 size-4 shrink-0" />Change a size here to update the dieline.</p>
        <div className="flex items-center justify-between"><h3 className="text-xs font-bold tracking-[0.08em] text-slate-400 uppercase">Flap sizes</h3><UnitSwitch params={params} /></div>
        <div className="flex flex-col gap-2">
            {groups.map((group) => {
                const focus = group.key === 'thumb' ? 'tuck' : (group.key as 'glue' | 'bleed');
                return (
                    <div key={group.key} className={cn('rounded-2xl border p-2.5 transition', open === focus ? 'border-brand-300 bg-brand-50/40' : 'border-slate-200 bg-slate-50/70')}>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setOpen(open === focus ? null : focus)}
                                aria-expanded={open === focus}
                                className="focus-visible:ring-brand-500/60 flex min-w-0 flex-1 items-center gap-1.5 rounded-lg py-1.5 text-left text-sm font-semibold text-slate-800 focus-visible:ring-2 focus-visible:outline-none"
                            >
                                <ChevronRight className={cn('size-4 shrink-0 text-slate-400 transition-transform', open === focus && 'text-brand-600 rotate-90')} />
                                <span className="truncate" title={group.label}>{group.label}</span>
                            </button>
                            {input(group.key)}
                        </div>
                        {open === focus && (
                            <div className="mt-2 flex flex-col gap-2 border-t border-slate-200/80 pt-2.5 pl-[22px]">
                                {group.more.map((key) => (
                                    <div key={key} className="flex items-center justify-between gap-2">
                                        <span className="min-w-0">
                                            <span className="block truncate text-xs font-medium text-slate-600" title={field(key).label}>{field(key).label}</span>
                                            <Range {...field(key)} unit={params.unit} />
                                        </span>
                                        {input(key)}
                                    </div>
                                ))}
                                <p className="text-[11px] text-slate-500">
                                    {group.label}: <Range inline {...field(group.key)} unit={params.unit} />
                                </p>
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
        <button type="button" onClick={() => update({ pillowDetails: undefined })} disabled={!params.pillowDetails} className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-brand-300 hover:bg-brand-50 disabled:pointer-events-none disabled:opacity-45"><RotateCcw className="size-3.5" />Reset flap sizes</button>
    </div>;
}

function PillowInput({ label, value, min, max, unit, disabled, onChange }: { label: string; value: number; min: number; max: number; unit: string; disabled?: boolean; onChange: (value: number) => void }) {
    const display = value;
    const [text, setText] = useState(String(display));
    useEffect(() => setText(String(display)), [display]);
    return <span className="flex shrink-0 flex-col items-end gap-0.5">
        <span className="focus-within:border-brand-400 focus-within:ring-brand-500/20 flex w-[92px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 transition focus-within:ring-4 hover:border-brand-300">
            <input type="number" aria-label={label} min={min} max={max} step="any" value={text} disabled={disabled} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} onBlur={() => { const n = Number(text); if (text.trim() && Number.isFinite(n)) { const next = Math.max(min, Math.min(max, n)); setText(String(next)); if (next !== value) onChange(next); } else setText(String(display)); }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === '-' || e.key === 'e' || e.key === 'E') e.preventDefault(); }} className="w-full min-w-0 [appearance:textfield] bg-transparent py-1.5 text-sm font-semibold text-slate-900 tabular-nums outline-none disabled:opacity-40 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" /><span className="text-brand-600 text-xs font-medium">{unit}</span>
        </span>
    </span>;
}

function CarryControls({ params: source }: { params: BoxParams }) {
    const stock = useEditorStore((s) => s.design.material);
    const params = drawingForMaterial(source, stock);
    const fields = carryHandleSettings(params);
    const setFocus = useEditorStore((s) => s.setFlapFocus);
    const setOpen = useEditorStore((s) => s.setTrayOpenGroups);
    const reset = useEditorStore((s) => s.resetFlapSizes);
    const display = (mm: number) => round(fromMm(mm, params.unit), params.unit === 'in' ? 4 : 2);
    const labels: [CarryField, string][] = [
        ['gableSD', 'Opening width'], ['gableHT', 'Opening height'],
        ['gableHR1', 'Side flap length (KD1)'], ['gableBleed', 'Bleed'],
    ];
    return <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold tracking-wider text-slate-500 uppercase">Carry handle</h3>
            <button type="button" onClick={reset} className="text-xs font-medium text-teal-700">Reset</button>
        </div>
        {labels.map(([key, label]) => {
            const { value, min, max } = fields[key];
            return <label key={key} className="flex items-center justify-between gap-2 text-sm"
                onFocus={() => { setOpen([]); setFocus(key); }}>
                {label}
                <FlapInput field={key} label={label} unit={params.unit} value={display(value)} min={display(min)} max={display(max)} />
            </label>;
        })}
        <GableDetailsPanel params={params} />
    </div>;
}

type Field = { value: number; min: number; max: number; unit: string };

/**
 * The flap sizes of the box, those its style has (lib/dieline/flaps.ts). While this tab is open the canvas
 * shows them on the dieline instead of the box's size; opening a row shows only that flap's.
 */
export default function FlapDetails({ params }: { params: BoxParams | null }) {
    const focus = useEditorStore((s) => s.flapFocus);
    const setFocus = useEditorStore((s) => s.setFlapFocus);
    const resetFlapSizes = useEditorStore((s) => s.resetFlapSizes);
    const measuredStock = useEditorStore((s) => params?.style === 'square-lid-base' || params?.frontTab151120 || (params?.measuredPaperPreset && (params.options?.buttonholeFaceCream || params.options?.bodyLotion || params.style === 'four-corner-tray' || params.style === 'insert-support' || params.style === 'insert-tuck' || params.style === 'insert-covered' || params.style === 'inserts-dividers' || params.style === 'tray' || params.style === 'self-lock-tray' || params.style === 'insert' || params.style === 'half-slotted' || params.style === 'rsc' || params.style === 'full-overlap' || params.style === 'mailer' || params.style === 'five-panel-folder' || params.style === 'double-snap-lock' || params.style === 'cake-gable' || params.style === 'flip-top-gift' || params.style === 'flip-top-insert' || params.style === 'square-mailer' || params.style === 'gift-sleeve' || params.style === 'tuck-round-lock' || params.style === 'tuck-snap-lock' || params.style === 'lock-lid-base' || params.style === 'roll-lid-base' || params.style === 'gable')) || params?.snapLock102010 || params?.autoLock105014 ||
        (params?.measuredPaperPreset && (params.options?.partyFavor || params.options?.arcOverlap || params.options?.perfumeLid || params.style === 'hex-lid-base' || params.style === 'house-gift' || params.style === 'folder' || params.style === 'polygon' || params.style === 'cord-gable' || params.style === 'flip-top-easy' || params.style === 'flip-top-renovate' || params.style === 'flower-lid-base' || params.style === 'double-ears-lid-base' || (params.options?.window && (params.options.hangTab || params.options.doubleTray || params.style === 'hinged-lid-tray')))) ? s.design.material : null);
    const drawing = params && measuredStock ? drawingForMaterial(params, measuredStock) : params;
    const groups = flapGroups(drawing);
    if (params && (params.frontTab151120 || (params.measuredPaperPreset && params.style === 'gable') || params.options?.buttonholeFaceCream || params.options?.bodyLotion || params.options?.partyFavor || params.options?.arcOverlap || params.options?.perfumeLid) && measuredStock) return <GableDetailsPanel params={drawingForMaterial(params, measuredStock)} />;

    if (params?.style === 'pillow') return <PillowDetails params={params} />;
    if (params?.options?.buttonholeFaceCream || params?.options?.bodyLotion || params?.options?.partyFavor || params?.options?.arcOverlap || params?.options?.perfumeLid) return <GableDetailsPanel params={params} />;

    if (params?.style === 'carry-handle') return <CarryControls params={params} />;
    if ((params?.style === 'gable' || params?.style === 'flip-top' || params?.style === 'display')) return <GableDetailsPanel params={params} />;
    if (params?.style === 'drawer') return <DrawerDetailsPanel params={params} />;
    if (params?.style === 'hinged-lid-tray' && !params.options?.window) return <PizzaDetailsPanel params={params} />;
    if (params?.style === 'self-lock-tray') return <SelfLockFlapDetails params={measuredStock ? drawingForMaterial(params, measuredStock) : params} />;

    if (!params || !groups.length) {
        return (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-5 py-8 text-center">
                <span className="text-brand-500 flex size-11 items-center justify-center rounded-2xl bg-white shadow-sm">
                    <Scissors className="size-5" />
                </span>
                <p className="text-[13px] leading-relaxed text-slate-500">
                    On this box the flap sizes are worked out from its length, width and height.
                </p>
            </div>
        );
    }

    const fields = flapFields(drawing ?? params);
    return (
        <div className="flex flex-col gap-3">
            <p className="border-brand-100 bg-brand-50/70 text-brand-900 flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-relaxed">
                <MousePointerClick className="text-brand-600 mt-0.5 size-4 shrink-0" />
                Change a size here, or click its number on the dieline.
            </p>
            <div className="mt-1 flex items-center justify-between">
                <h3 className="text-xs font-bold tracking-[0.08em] text-slate-400 uppercase">Flap sizes</h3>
                <UnitSwitch params={params} />
            </div>
            <div className="flex flex-col gap-2">
                {groups.map((group) => (
                    <FlapRow
                        key={group.key}
                        group={group}
                        fields={fields}
                        name={(key) => flapLabel(params, key)}
                        open={focus === group.key}
                        onToggle={() => setFocus(focus === group.key ? null : group.key)}
                    />
                ))}
            </div>
            <button
                type="button"
                disabled={!flapsChanged(params)}
                onClick={resetFlapSizes}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-45"
            >
                <RotateCcw className="size-3.5" />
                Reset flap sizes
            </button>
        </div>
    );
}

type FlapRowProps = { group: FlapGroup; fields: Record<FlapKey, Field>; name: (key: FlapKey) => string; open: boolean; onToggle: () => void };

function FlapRow({ group, fields, name, open, onToggle }: FlapRowProps) {
    const setHint = useEditorStore((s) => s.setFlapHint);
    /** Pointing at a size, or typing in it, picks out its number on the dieline. */
    const hints = (key: FlapKey) => ({
        onMouseEnter: () => setHint(key),
        onMouseLeave: () => setHint(null),
        onFocus: () => setHint(key),
        onBlur: () => setHint(null),
    });
    return (
        <div className={cn('rounded-2xl border p-2.5 transition', open ? 'border-brand-300 bg-brand-50/40' : 'border-slate-200 bg-slate-50/70')}>
            <div className="flex items-center gap-2">
                <button
                    type="button"
                    onClick={onToggle}
                    aria-expanded={open}
                    className="focus-visible:ring-brand-500/60 flex min-w-0 flex-1 items-center gap-1.5 rounded-lg py-1.5 text-left text-sm font-semibold text-slate-800 focus-visible:ring-2 focus-visible:outline-none"
                >
                    <ChevronRight className={cn('size-4 shrink-0 text-slate-400 transition-transform', open && 'text-brand-600 rotate-90')} />
                    <span className="leading-tight" title={group.label}>{group.label}</span>
                </button>
                <span {...hints(group.size)}>
                    <FlapInput field={group.size} label={group.label} {...fields[group.size]} />
                </span>
            </div>
            {open && (
                <div className="mt-2 flex flex-col gap-2 border-t border-slate-200/80 pt-2.5 pl-[22px]">
                    {group.more.map((f) => (
                        <div key={f.key} {...hints(f.key)} className="flex items-center justify-between gap-2">
                            <span className="min-w-0">
                                <span className="block text-xs leading-tight font-medium text-slate-600">
                                    {f.code && <span className="mr-1.5 font-semibold text-slate-900">{f.code}</span>}
                                    {f.label}
                                </span>
                                {!f.readOnly && <Range {...fields[f.key]} />}
                            </span>
                            {f.readOnly ? (
                                <span aria-label={`${name(f.key)}: ${fields[f.key].value} ${fields[f.key].unit}`} className="w-[92px] rounded-xl border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-right text-sm font-semibold text-slate-600 tabular-nums">
                                    {fields[f.key].value} <span className="text-xs font-medium">{fields[f.key].unit}</span>
                                </span>
                            ) : <FlapInput field={f.key} label={name(f.key)} {...fields[f.key]} />}
                        </div>
                    ))}
                    <p className="text-[11px] text-slate-500">
                        {group.label}: <Range inline {...fields[group.size]} />
                    </p>
                </div>
            )}
        </div>
    );
}

function Range({ min, max, unit, inline }: Field & { inline?: boolean }) {
    const gap = unit === '°' || !unit ? '' : ' ';
    return (
        <span className={cn('text-[11px] text-slate-400 tabular-nums', !inline && 'block')}>
            {min} – {max}
            {gap}
            {unit}
        </span>
    );
}

/**
 * A flap size to type in. It is applied on Enter or on leaving the field, within the limits the box
 * allows. Also laid over a number on the canvas (`onDone` then closes it).
 */
export function FlapInput({
    field,
    label,
    value,
    min,
    max,
    unit,
    onDone,
}: Field & { field: FlapKey; label: string; onDone?: () => void }) {
    const setFlapSize = useEditorStore((s) => s.setFlapSize);
    const [text, setText] = useState(String(value));
    useEffect(() => setText(String(value)), [value]);
    /** Escape was pressed: leaving the field must not apply what was typed. */
    const cancelled = useRef(false);

    const commit = () => {
        if (cancelled.current) {
            cancelled.current = false;
            return;
        }
        const n = Number(text);
        const next = text.trim() === '' || !Number.isFinite(n) ? value : Math.max(min, Math.min(max, isCount(field) ? Math.round(n) : n));
        setText(String(next));
        if (next !== value) setFlapSize(field, next);
        onDone?.();
    };

    const input = (
        <span
            className={cn(
                'focus-within:border-brand-400 focus-within:ring-brand-500/20 flex w-[92px] shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 transition focus-within:ring-4 hover:border-brand-300',
                onDone && 'shadow-lg',
            )}
        >
            <input
                type="number"
                inputMode="decimal"
                step={isCount(field) ? 1 : 'any'}
                min={min}
                max={max}
                aria-label={label}
                title={`${min} – ${max} ${unit}`}
                autoFocus={!!onDone}
                onFocus={(e) => e.target.select()}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onBlur={commit}
                onKeyDown={(e) => {
                    if (e.key === '-' || e.key === 'e' || e.key === 'E') e.preventDefault();
                    if (e.key === 'Enter') e.currentTarget.blur();
                    if (e.key === 'Escape') {
                        cancelled.current = true;
                        setText(String(value));
                        e.currentTarget.blur();
                        onDone?.();
                    }
                }}
                className="w-full min-w-0 [appearance:textfield] bg-transparent py-1.5 text-sm font-semibold text-slate-900 tabular-nums outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <span className="text-brand-600 text-xs font-medium">{unit}</span>
        </span>
    );
    if (!onDone) return input;
    // On the canvas the field says which size it is.
    return (
        <span className="relative flex">
            <span className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-white">
                {label}
            </span>
            {input}
        </span>
    );
}


