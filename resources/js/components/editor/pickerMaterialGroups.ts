import { materialGroups, materialGroupsFor, type MaterialGroup } from '@/lib/three/materials';
import type { BoxParams } from '@/types/design';

/** Stock availability shared by the editor and the catalogue regression sweep. */
export function pickerMaterialGroups(params: BoxParams | null): MaterialGroup[] {
    const baseGroups = materialGroupsFor(params);
    const envelopeMaterials = new Set(['white-210g', 'white-250g', 'white-custom', 'kraft-120g', 'kraft-190g', 'kraft-250g', 'kraft-custom', 'art-200g', 'art-350g', 'art-custom']);
    const sleeveMaterials = new Set(['white-210g', 'white-250g', 'white-300g', 'white-350g', 'white-custom', 'kraft-190g', 'kraft-250g', 'kraft-350g', 'kraft-custom', 'art-200g', 'art-350g', 'art-custom']);
    const displayMaterials = new Set(['white-210g', 'white-250g', 'white-300g', 'white-350g', 'white-400g', 'white-custom', 'kraft-190g', 'kraft-250g', 'kraft-350g', 'kraft-custom', 'art-200g', 'art-350g', 'art-custom', 'corrugated-n', 'corrugated-f', 'corrugated-e', 'corrugated-b', 'corrugated-c', 'corrugated-be', 'corrugated-a', 'corrugated-custom']);
    const giftTuckFlutes = new Set(['corrugated-n', 'corrugated-f', 'corrugated-e', 'corrugated-b', 'corrugated-custom']);
    const cosmeticsMaterials = new Set(['white-210g', 'white-250g', 'white-300g', 'white-350g', 'white-400g', 'kraft-120g', 'kraft-190g', 'kraft-250g', 'kraft-350g', 'kraft-custom', 'art-200g', 'art-350g', 'art-custom', ...giftTuckFlutes]);
    const groups = params?.style === 'tuck-roof-type' && params.flapSizes?.standard
        ? baseGroups.map(group => ({ ...group, items: group.items.map(item =>
            ['corrugated-c', 'corrugated-be'].includes(item.value) ? { ...item, disabled: true } : item) }))
        : params?.style === 'tuck-auto-lock-bottom' && params.flapSizes?.standard
        ? baseGroups.map(group => ({ ...group, items: group.items.map(item =>
            item.value === 'white-400g' || item.value.startsWith('corrugated-') ? { ...item, disabled: true } : item) }))
        : params?.options?.lockFlipTop
        ? materialGroups().map(group => ({
            ...group,
            items: group.items.filter(item => item.value === 'white-custom' ||
                (cosmeticsMaterials.has(item.value) && item.value !== 'kraft-120g')),
        })).filter(group => group.items.length > 0)
        : params?.options?.bodyLotion && params.measuredPaperPreset && params.style === 'reverse-tuck'
            && params.options.bottom === 'tuck' && params.unit === 'mm' && params.construction === 'folding'
            && params.length === 60 && params.width === 45 && params.depth === 120
        ? baseGroups
        : params?.options?.bodyLotion
        ? materialGroups().filter((group) => ['White Paperboard', 'Kraft Paperboard', 'Art Paper', 'Corrugated Board'].includes(group.group))
        : params?.options?.perfumeLid
        ? materialGroups().map(group => ({
            ...group, items: group.items.filter(item => item.value === 'white-custom' || cosmeticsMaterials.has(item.value))
                .map(item => item.value === 'kraft-120g' ? { ...item, disabled: true } : item),
        })).filter(group => group.items.length > 0)
        : params?.options?.cosmeticsJar
        ? baseGroups.filter((group) => ['White Paperboard', 'Kraft Paperboard', 'Art Paper', 'Corrugated Board'].includes(group.group))
            .map((group) => ({ ...group, items: group.items.filter((item) => cosmeticsMaterials.has(item.value)).map((item) => ({ ...item, disabled: item.value === 'kraft-120g' || item.disabled })) }))
            .filter((group) => group.items.length > 0)
        : params?.style === 'straight-tuck' && params.options?.giftTuckEnd
        ? baseGroups.filter((group) => ['White Paperboard', 'Kraft Paperboard', 'Art Paper', 'Corrugated Board'].includes(group.group))
            .map((group) => ({ ...group, items: group.items.filter((item) => group.group !== 'Corrugated Board' || giftTuckFlutes.has(item.value)).sort((a, b) => Number(!!a.customizable) - Number(!!b.customizable)) }))
            .filter((group) => group.items.length > 0)
        : params?.style === 'envelope'
        ? baseGroups.map((group) => ({ ...group, items: group.items.filter((item) => envelopeMaterials.has(item.value)) })).filter((group) => group.items.length > 0)
        : params?.style === 'sleeve'
          ? baseGroups.map((group) => ({ ...group, items: group.items.filter((item) => sleeveMaterials.has(item.value)).sort((a, b) => Number(!!a.customizable) - Number(!!b.customizable)) })).filter((group) => group.items.length > 0)
        : params?.style === 'display'
          ? baseGroups.map((group) => ({ ...group, items: group.items.filter((item) => displayMaterials.has(item.value)).sort((a, b) => Number(!!a.customizable) - Number(!!b.customizable)) })).filter((group) => group.items.length > 0)
        : params?.style === 'hinged-lid-tray' && params.options?.window
          ? baseGroups.map((group) => ({ ...group, items: group.items.filter((item) => displayMaterials.has(item.value) && item.value !== 'corrugated-a').sort((a, b) => Number(!!a.customizable) - Number(!!b.customizable)) })).filter((group) => group.items.length > 0)
        : params?.style === 'flower-lid-base' || params?.style === 'square-lid-base'
          ? // Pacdora 163020/188260: white-400g shown greyed (188260 corrugated N/F/Custom on, E+ greyed via boxStock).
            baseGroups.map((group) => ({ ...group, items: group.items.map((item) => item.value === 'white-400g' ? { ...item, disabled: true } : item) })).filter((group) => group.items.length > 0)
        : params?.style === 'hex-lid-base' || params?.style === 'roll-lid-base' || params?.style === 'fefco-0300' || params?.style === 'fefco-0331'
          ? // Pacdora's lists for these boxes (161080, 160160): what is too thick or too thin for their double walls is shown greyed out, last.
            baseGroups
                .map((group) => ({
                    ...group,
                    items: group.items
                        .filter((item) => displayMaterials.has(item.value) || item.value === 'kraft-120g')
                        .map((item) => ({ ...item, disabled:
                                params.style === 'roll-lid-base' || params.style === 'fefco-0300' || params.style === 'fefco-0331'
                                    ? item.value === 'kraft-120g'
                                    : group.group === 'Corrugated Board' && !['corrugated-n', 'corrugated-f', 'corrugated-custom'].includes(item.value),
                        }))
                        .sort((a, b) => Number(a.disabled) - Number(b.disabled) || Number(!!a.customizable) - Number(!!b.customizable)),
                }))
                .filter((group) => group.items.length > 0)
        : baseGroups;
    return groups;
}
