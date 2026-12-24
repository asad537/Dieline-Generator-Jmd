import { cn } from '@/lib/utils';
import { useEditorStore, type EditorTab } from '@/store/useEditorStore';
import { CloudUpload, Lightbulb, Package, Palette, Ruler, Scissors, Shapes, Sparkles, Type, X, type LucideIcon } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { OnboardingCoachmark, type useOnboardingTour } from './OnboardingTour';

const TABS: { id: EditorTab; label: string; title: string; hint: string; icon: LucideIcon; comingIn?: string; premium?: boolean }[] = [
    {
        id: 'ai',
        label: 'AI Designer',
        title: 'AI Designer',
        hint: 'Design & Customize Your Box with AI',
        icon: Sparkles,
        premium: true,
    },
    { id: 'box', label: 'Box Styles', title: 'Box Styles', hint: 'Choose a pre-made style or start from scratch', icon: Package },
    { id: 'basics', label: 'Box Details', title: 'Box Details', hint: 'Box dimensions, board material and surface finish', icon: Ruler },
    { id: 'flaps', label: 'Flap Details', title: 'Flap Details', hint: 'The flap sizes of this box, and its bleed', icon: Scissors },
    { id: 'text', label: 'Text', title: 'Text', hint: 'Headings, combos, quick text', icon: Type },
    { id: 'uploads', label: 'Uploads', title: 'Uploads', hint: 'Your logos and artwork', icon: CloudUpload },
    { id: 'elements', label: 'Design Elements', title: 'Design Elements', hint: 'Shapes, patterns, QR codes and barcodes', icon: Shapes },
];

/**
 * Dark tool rail plus the panel of the active tool.
 * On desktop (xl+), the panel sits inline; on tablet/narrow screens, it acts as a collapsible
 * slide-over drawer so the 2D canvas keeps maximum workspace. "Collapse" hides the panel on
 * desktop too; picking a tool opens it again. `footer` stays under every tool's panel.
 */
export default function EditorSidebar({
    panels,
    tour,
    footer,
}: {
    panels: Partial<Record<EditorTab, ReactNode>>;
    tour?: ReturnType<typeof useOnboardingTour>;
    footer?: ReactNode;
}) {
    const activeTab = useEditorStore((s) => s.activeTab);
    const octagon = useEditorStore((s) => s.design.source.kind === 'parametric' && s.design.source.params.style === 'polygon' && s.design.source.params.options?.sides === 8);
    const setActiveTab = useEditorStore((s) => s.setActiveTab);
    const doubleDoor = useEditorStore((s) => s.design.source.kind === 'parametric' && !!s.design.source.params.options?.doubleDoor);
    const hideFlaps = useEditorStore((s) => s.design.source.kind === 'parametric' && s.design.source.params.rigidCoreProfile !== 36201105 && s.design.source.params.rigidCoreProfile !== 36601008 && ['burger', 'tuck-top-display', 'rigid-lid-base', 'rigid-magnetic', 'rigid-drawer', 'rigid-shoulder', 'rigid-book', 'hexagon-tuck-variation', 'tray-handles', 'tuck-tongue-inserts', 'tuck-roof-type', 'tuck-lid', 'hanging-display', 'hook-window', 'fish-hang', 'insert-divider', 'insert-covered', 'insert-tuck', 'rigid-magnetic-gift', 'rigid-flip-magnetic'].includes(s.design.source.params.style));
    const [mobileOpen, setMobileOpen] = useState(false);
    const [collapsed, setCollapsed] = useState(false);
    useEffect(() => {
        if (hideFlaps && activeTab === 'flaps') setActiveTab('basics');
    }, [hideFlaps, activeTab, setActiveTab]);
    const visibleTabs = hideFlaps ? TABS.filter((t) => t.id !== 'flaps') : TABS;
    const tab = visibleTabs.find((t) => t.id === activeTab) ?? (hideFlaps && activeTab === 'flaps' ? TABS.find((t) => t.id === 'basics')! : TABS[0]);
    const panel = panels[tab.id];

    const onSelectTab = (id: EditorTab) => {
        if (id === activeTab && !collapsed) {
            // Tab is active and panel is open: close it
            setCollapsed(true);
        } else {
            // Tab is inactive or panel is collapsed: open it
            setActiveTab(id);
            setMobileOpen(true);
            setCollapsed(false);
        }
    };

    const navContent = (
        <nav
            className="from-brand-800 via-brand-900 to-brand-950 relative z-30 flex h-full w-[68px] shrink-0 flex-col items-center gap-1.5 overflow-y-auto bg-gradient-to-b py-3 [scrollbar-width:none] sm:w-[84px] sm:py-4"
            aria-label="Editor tools"
        >
            {visibleTabs.map(({ id, label, icon: Icon, premium }) => {
                const active = activeTab === id && !collapsed;
                return (
                    <button
                        key={id}
                        type="button"
                        onClick={() => onSelectTab(id)}
                        aria-pressed={active}
                        className={cn(
                            'group focus-visible:ring-brand-300 relative flex w-[58px] flex-col items-center gap-1.5 rounded-2xl py-1.5 text-center text-xs leading-tight transition focus-visible:ring-2 focus-visible:outline-none sm:w-[70px]',
                            premium
                                ? active
                                    ? 'font-extrabold text-white drop-shadow-[0_1px_5px_rgb(255_255_255/0.35)]'
                                    : 'text-brand-50 font-bold hover:text-white'
                                : active
                                  ? 'font-semibold text-white'
                                  : 'text-brand-100/75 font-medium hover:text-white',
                        )}
                    >
                        {active && (
                            <span className="from-brand-200 to-brand-400 shadow-brand-300/60 absolute top-1/2 -left-1.5 h-9 w-1 -translate-y-1/2 rounded-r-full bg-gradient-to-b shadow-[0_0_10px] sm:-left-[7px]" />
                        )}
                        {/* Icon tile: frosted glass when idle, lit white tile when active; AI uses primary brand shimmer. */}
                        <span
                            className={cn(
                                'relative flex size-10 items-center justify-center rounded-[13px] transition duration-200',
                                premium
                                    ? active
                                        ? 'to-brand-100 text-brand-800 shadow-brand-950/40 bg-gradient-to-br from-white shadow-lg ring-2 ring-brand-200'
                                        : 'from-brand-300/55 via-brand-400/35 to-brand-200/40 text-white ring-1 ring-brand-200/70 shadow-[0_0_18px_-2px_rgba(110,231,183,0.65),inset_0_1px_0_rgb(255_255_255/0.35)] group-hover:from-brand-300/70 group-hover:to-brand-200/60 group-hover:ring-brand-100 bg-gradient-to-br group-hover:-translate-y-0.5'
                                    : active
                                      ? 'to-brand-100 text-brand-700 shadow-brand-950/40 bg-gradient-to-br from-white shadow-lg ring-1 ring-white/70'
                                      : 'bg-white/[0.06] shadow-[inset_0_1px_0_rgb(255_255_255/0.08)] ring-1 ring-white/[0.09] group-hover:-translate-y-0.5 group-hover:bg-white/[0.12] group-hover:ring-white/20',
                            )}
                        >
                            <Icon
                                className={cn(
                                    premium ? 'size-[22px] transition' : 'size-5 transition',
                                    premium
                                        ? active
                                            ? 'fill-brand-300/50 text-brand-700'
                                            : 'fill-brand-200/45 text-white drop-shadow-[0_0_5px_rgb(255_255_255/0.45)]'
                                        : active
                                          ? 'fill-brand-300/45'
                                          : 'fill-white/[0.07] group-hover:fill-white/15',
                                )}
                                strokeWidth={premium ? 2.1 : active ? 2 : 1.75}
                            />
                            {premium && (
                                <span
                                    className={cn(
                                        'absolute -top-1 -right-1 rounded-full border px-1 py-px text-[8px] leading-none font-extrabold tracking-wide shadow-sm',
                                        active
                                            ? 'border-brand-700 bg-brand-700 text-white ring-2 ring-white'
                                            : 'border-white/80 bg-white text-brand-700',
                                    )}
                                >
                                    AI
                                </span>
                            )}
                        </span>
                        {label}
                    </button>
                );
            })}
        </nav>
    );

    return (
        <aside className="relative flex h-full shrink-0">
            {tour ? (
                <OnboardingCoachmark stepId="tools" tour={tour} className="flex h-full">
                    {navContent}
                </OnboardingCoachmark>
            ) : (
                navContent
            )}

            {mobileOpen && (
                <div
                    aria-hidden
                    onClick={() => setMobileOpen(false)}
                    className="fixed inset-0 top-16 z-20 bg-slate-950/25 backdrop-blur-[1px] xl:hidden"
                />
            )}

            <div
                className={cn(
                    'fixed inset-y-0 top-16 left-[68px] z-30 flex w-[288px] flex-col border-r border-slate-200/80 bg-white shadow-2xl transition-transform duration-200 ease-out sm:left-[84px] sm:w-[300px] xl:static xl:z-auto xl:translate-x-0 xl:shadow-none',
                    mobileOpen && !collapsed ? 'translate-x-0' : '-translate-x-[calc(100%+6rem)] xl:translate-x-0',
                    collapsed && 'hidden xl:hidden',
                )}
            >
                <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-slate-100 bg-white px-5 pt-4 pb-2">
                    <div className="min-w-0 flex-1">
                        <h2 className="flex items-center gap-2.5 text-base font-bold tracking-tight text-slate-900">
                            <tab.icon className="size-5 shrink-0 text-slate-700" strokeWidth={1.9} />
                            <span className="truncate">{tab.title}</span>
                        </h2>
                        <p className="mt-0.5 text-[13px] text-slate-500">{doubleDoor && tab.id === 'basics' ? 'Box dimensions and custom thickness' : tab.hint}</p>
                    </div>
                    <button
                        type="button"
                        onClick={() => setCollapsed(true)}
                        aria-label="Close tools panel"
                        className="focus-visible:ring-brand-500/60 -mr-2 flex size-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:ring-2 focus-visible:outline-none"
                    >
                        <X className="size-4.5" />
                    </button>
                </div>
                <div
                    className={cn(
                        'min-h-0 flex-1',
                        tab.id === 'ai'
                            ? 'flex flex-col overflow-hidden'
                            : tab.id === 'box'
                              ? 'overflow-hidden py-2 pr-3.5 pl-5'
                              : 'overflow-x-hidden overflow-y-auto py-2 pr-3.5 pl-5 [scrollbar-width:thin]',
                    )}
                >
                    {/* Keep Box Styles mounted while other tools are active so generated thumbnails stay cached. */}
                    {panels.box && (
                        <div className={cn('h-full min-h-0', tab.id !== 'box' && 'hidden')} aria-hidden={tab.id !== 'box'}>
                            {panels.box}
                        </div>
                    )}
                    {tab.id !== 'box' && (panel ?? (
                        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-5 py-8 text-center">
                            <span className="text-brand-500 flex size-11 items-center justify-center rounded-2xl bg-white shadow-sm">
                                <tab.icon className="size-5" />
                            </span>
                            <p className="text-[13px] leading-relaxed text-slate-500">{tab.comingIn}</p>
                        </div>
                    ))}
                </div>
                {footer}
            </div>
        </aside>
    );
}
