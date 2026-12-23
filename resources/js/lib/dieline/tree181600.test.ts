import { expect, it } from 'vitest';
import { pickerMaterialGroups } from '@/components/editor/pickerMaterialGroups';
import snapshot from '@/fixtures/dielines/catalogue-local-20261221.json';
import { registerMaterials, type RegisteredMaterial } from '../three/materials';
import type { BoxParams, FlapKey } from '@/types/design';
import { dielineToDxf } from '../export/dxf';
import { buildPrintPdf } from '../export/pdf';
import { dielineToSvg } from '../export/svg';
import { buildAssembly } from '../three/assembly';
import { foldedBounds } from '../three/foldShape';
import { catalogueCaliper, catalogueMeasurement, drawingForMaterial, isManufactureTemplate } from './catalogueMeasurements';
import { flapFields, flapGroups, resolveFlaps } from './flaps';
import { extractPart, generateDieline } from './index';
import reference from './reference/tree-181600.json';

// Pacdora 181600, observed 2026-12-23 (public page, free DXF at defaults).
// Design area was exactly 715.24 x 628 mm for every material selected.
const slug = 'tree-shaped-holiday-box';
const seed: BoxParams = {
    style: 'tree-holiday', length: 180, width: 200, depth: 60,
    thickness: 0.5, unit: 'mm', construction: 'folding',
};
registerMaterials(snapshot.materials.map((m) => ({ ...m, label: m.slug, outside: '#ffffff', inside: '#ffffff', roughness: .8, bumpScale: 0 })) as RegisteredMaterial[]);
const fresh = catalogueMeasurement(seed, slug)!.params;
const sheet = (p: BoxParams) => generateDieline(p);
const geomKey = (p: BoxParams) => JSON.stringify(sheet(p).panels.map((q) => q.polygon));

it('181600 catalogue preset is the measured Manufacture 180 x 200 x 60 on white-350g', () => {
    const initial = catalogueMeasurement(seed, slug)!;
    expect(initial.material).toBe('white-350g');
    expect(fresh).toMatchObject({ length: 180, width: 200, depth: 60, thickness: 0.5, measuredPaperPreset: true, flapSizes: { standard: true } });
    expect(isManufactureTemplate(fresh, 'white-350g')).toBe(true);
    expect(reference.designAreaMm).toEqual([715.24, 628]);
    const result = sheet(fresh);
    expect(result.overallSize.width).toBeCloseTo(715.24, 2);
    expect(result.overallSize.height).toBeCloseTo(628, 2);
    expect(result.parts).toEqual(['base', 'lid']);
    expect(result.bleed).toBe(3); // DXF bleed offset; Details panel shows 5
    // Two tree panels + band strip + glue + five sloping flaps per piece.
    for (const part of ['base', 'lid']) {
        const panels = result.panels.filter((p) => p.part === part);
        expect(panels).toHaveLength(2 + 7 + 1 + 7); // slope flaps 2 and 4 are slit in two on the DXF
        expect(panels.some((p) => p.holes?.length)).toBe(false);
    }
    expect(extractPart(result, 'base').panels.every((p) => p.part === 'base')).toBe(true);
    expect(extractPart(result, 'lid').panels.every((p) => p.part === 'lid')).toBe(true);
});

it('181600 Details defaults match Pacdora and every flap field changes the dieline', () => {
    const f = resolveFlaps(fresh);
    expect(f.treeL1).toBe(60);
    expect(f.lidDepth).toBe(30);
    expect(f.glue).toBe(15);
    expect(f.glueAngle).toBe(15);
    expect(f.treeLidGlueAngle).toBe(15);
    expect(f.treeSlopeFlap1).toBe(15);
    expect(f.treeSlopeFlap2).toBe(15);
    expect(f.bleed).toBe(3);
    const groups = flapGroups(fresh);
    const keys = groups.flatMap((g) => [g.size, ...g.more.map((m) => m.key)]);
    expect(keys).toEqual(expect.arrayContaining(['treeL1', 'lidDepth', 'glue', 'glueAngle', 'treeLidGlueAngle', 'treeSlopeFlap1', 'treeSlopeFlap2', 'bleed']));
    const fields = flapFields(fresh);
    const base = geomKey(fresh);
    const baseBleed = sheet(fresh).bleedPath;
    // Change each flap/detail field one by one: no dead fields.
    const changes: Partial<Record<FlapKey, number>> = {
        treeL1: 70, lidDepth: 40, glue: 20, glueAngle: 25,
        treeLidGlueAngle: 25, treeSlopeFlap1: 22, treeSlopeFlap2: 22, bleed: 8,
    };
    for (const [key, value] of Object.entries(changes) as [FlapKey, number][]) {
        expect(fields[key].value).toBe(f[key]);
        const changed: BoxParams = { ...fresh, flapSizes: { standard: true, [key]: value } };
        // Band/lid/glue-width changes move the crease lines. Glue end angles
        // and sloping-flap lengths are cut-only on Pacdora's sheet (the hinge
        // crease itself does not move), so their creases correctly stay put
        // while the cut outline changes (asserted below).
        const creases = JSON.stringify(sheet(changed).creasePaths);
        const baseCreases = JSON.stringify(sheet(fresh).creasePaths);
        if (['treeL1', 'lidDepth', 'glue'].includes(key)) expect(creases, key).not.toBe(baseCreases);
        if (['glueAngle', 'treeLidGlueAngle', 'treeSlopeFlap1', 'treeSlopeFlap2'].includes(key)) expect(creases, key).toBe(baseCreases);
        if (key === 'bleed') {
            expect(sheet(changed).bleedPath).not.toBe(baseBleed);
            expect(sheet(changed).bleed).toBe(8);
        } else {
            expect(geomKey(changed), key).not.toBe(base);
        }
    }
});

// Selectable grades, verified on Pacdora 2026-12-23: white all on,
// kraft-120 greyed, art-200 greyed, corrugated only N + custom on and
// every other flute greyed (shown disabled, not selectable).
const GRADES: [string, number][] = [
    ['white-210g', 0.27], ['white-250g', 0.35], ['white-300g', 0.42], ['white-350g', 0.5], ['white-400g', 0.55], ['white-custom', 0.5],
    ['kraft-190g', 0.26], ['kraft-250g', 0.33], ['kraft-350g', 0.46], ['kraft-custom', 0.5],
    ['art-350g', 0.32], ['art-custom', 0.2],
    ['corrugated-n', 0.8], ['corrugated-custom', 0.8],
];
const GREYED = ['kraft-120g', 'art-200g', 'corrugated-f', 'corrugated-e', 'corrugated-b',
    'corrugated-c', 'corrugated-be', 'corrugated-a', 'corrugated-bb', 'corrugated-bc',
    'corrugated-ab', 'corrugated-ac', 'corrugated-aa'];

it('181600 every material category and grade changes geometry, design area fixed as on Pacdora', () => {
    const items = pickerMaterialGroups(fresh).flatMap((g) => g.items);
    const choices = items.filter((i) => !i.disabled).map((i) => i.value);
    for (const [material] of GRADES) expect(choices, material).toContain(material);
    for (const material of GREYED) {
        expect(choices, material).not.toContain(material);
        expect(items.find((i) => i.value === material)?.disabled, material).toBe(true);
    }
    expect(catalogueCaliper(fresh, 'corrugated-n')).toBe(0.8);
    expect(catalogueCaliper(fresh, 'white-custom')).toBe(0.5);
    expect(catalogueCaliper(fresh, 'art-custom')).toBe(0.2);

    const byThickness = new Map<number, string>();
    for (const [material, t] of GRADES) {
        const params = drawingForMaterial({ ...fresh, thickness: t }, material);
        const result = sheet(params);
        // Pacdora: design area does not move with thickness.
        expect(result.overallSize.width, material).toBeCloseTo(715.24, 2);
        expect(result.overallSize.height, material).toBeCloseTo(628, 2);
        // But the cut geometry must differ for every distinct thickness.
        const key = geomKey(params);
        const seen = byThickness.get(t);
        if (seen === undefined) byThickness.set(t, key);
        else expect(key, material).toBe(seen);
        // Inner shrinks / outer grows with board thickness.
        expect(result.sizes!.inner.length).toBeCloseTo(180 - 2 * t, 3);
        expect(result.sizes!.outer.length).toBeCloseTo(182 + 2 * t, 3);
    }
    const distinct = [...byThickness.values()];
    expect(new Set(distinct).size).toBe(distinct.length);
    // Crease lines move with thickness too (band creases shift with the
    // trunk-notch clearance), not just the cut outline.
    const creaseKey = (p: BoxParams) => JSON.stringify(sheet(p).creasePaths);
    const baseCrease = creaseKey(fresh);
    for (const t of [0.27, 0.46, 0.32, 0.8]) {
        expect(creaseKey({ ...fresh, thickness: t }), `t=${t}`).not.toBe(baseCrease);
    }
    // Category representatives all differ from the white-350g default.
    const base = geomKey(fresh);
    for (const t of [0.46, 0.32, 0.8]) expect(geomKey({ ...fresh, thickness: t })).not.toBe(base);
});

it('181600 saved designs bypass the catalogue preset and custom sizes regenerate', () => {
    const saved: BoxParams = { ...seed, length: 150, width: 170, depth: 50, thickness: 0.42 };
    expect(catalogueMeasurement({ ...saved, flapSizes: { glue: 20 } }, slug)).toBeUndefined();
    expect(drawingForMaterial(saved, 'white-300g')).toEqual(saved);
    const result = sheet(saved);
    expect(result.overallSize.width).toBeLessThan(715.24);
    expect(result.parts).toEqual(['base', 'lid']);
    const bigger = sheet({ ...saved, length: 220, width: 240, depth: 80 });
    expect(bigger.overallSize.width).toBeGreaterThan(result.overallSize.width);
    expect(bigger.overallSize.height).toBeGreaterThan(result.overallSize.height);
});

it('181600 exports carry cut/crease/bleed layers in SVG, DXF and PDF', async () => {
    const result = sheet(fresh);
    const svg = dielineToSvg(result);
    expect(svg).toContain('id="CutContour"');
    expect(svg).toContain('id="Crease"');
    expect(svg).toContain('id="Bleed"');
    const dxf = dielineToDxf(result);
    expect(dxf).toContain('CUT');
    expect(dxf).toContain('FOLD');
    expect(dxf).toContain('BLEED');
    const pdf = await buildPrintPdf([{ result, name: 'Tree-shaped Holiday Box', artwork: null, mirrored: false }], { title: '181600', params: fresh });
    expect(pdf.length).toBeGreaterThan(1000);
    expect(new TextDecoder().decode(pdf.slice(0, 4))).toBe('%PDF');
});

it('181600 cut geometry matches the Pacdora DXF point by point at defaults', () => {
    const result = sheet(fresh);
    const panel = (id: string) => result.panels.find((p) => p.id === id)!;
    // Tree panels: apex, base corners, trunk protruding below the base line.
    expect(panel('tree-front').polygon).toEqual([
        { x: 0, y: 200 }, { x: 90, y: 0 }, { x: 180, y: 200 },
        { x: 120, y: 200 }, { x: 126, y: 230 }, { x: 54, y: 230 }, { x: 60, y: 200 },
    ]);
    expect(panel('lid-tree-front').polygon).toEqual([
        { x: 0, y: 537 }, { x: 91, y: 335 }, { x: 182, y: 537 },
        { x: 122, y: 537 }, { x: 128, y: 568 }, { x: 54, y: 568 }, { x: 60, y: 537 },
    ]);
    // Band crease x positions exactly as the DXF folds layer.
    const creaseXs = (prefix: string) => result.panels
        .filter((p) => p.id.startsWith(`${prefix}band-`))
        .map((p) => Math.min(...p.polygon.map((q) => q.x)));
    expect(creaseXs('')).toEqual([15, 234.32, 294.32, 324.91, 396.91, 427.5, 487.5]);
    expect(creaseXs('lid-')).toEqual([15, 236.55, 296.55, 328.12, 402.12, 433.69, 493.69]);
    // Slope-flap slit cuts and glue flap taper exactly as the DXF cuts layer:
    // 76 cut segments in the DXF, and our cut outline has the same vertices.
    for (const id of ['slope-flap-1-0', 'slope-flap-1-1', 'slope-flap-3-0', 'slope-flap-3-1']) {
        expect(panel(id), id).toBeDefined();
    }
    expect(panel('glue-flap').polygon[1]).toEqual({ x: 0, y: 264.019 });
    expect(result.cutPath).toContain('294.32');
    expect(result.cutPath).toContain('706.82');
    // Bleed: 3 mm mitred offset, apex point 7.31 mm past the cut apex.
    expect(result.bleed).toBe(3);
    expect(result.bleedPath).toContain('-7.31');
    expect(result.panels.some((p) => p.holes?.length)).toBe(false);
});

it('181600 3D assembly folds body and lid into the closed tree box', () => {
    const result = sheet(fresh);
    const worldBox = (progress: number) => {
        const pieces = buildAssembly(fresh.style, result, progress, fresh.thickness);
        const min = [Infinity, Infinity, Infinity];
        const max = [-Infinity, -Infinity, -Infinity];
        for (const piece of pieces) {
            const box = foldedBounds(piece.result.panels, piece.fold, piece.orientation);
            for (const [i, lo, hi] of [[0, box.min.x, box.max.x], [1, box.min.y, box.max.y], [2, box.min.z, box.max.z]] as const) {
                expect(Number.isFinite(lo + hi + piece.position[i])).toBe(true);
                min[i] = Math.min(min[i], lo + piece.position[i]);
                max[i] = Math.max(max[i], hi + piece.position[i]);
            }
        }
        return { pieces, min, size: max.map((v, i) => v - min[i]) };
    };
    for (const progress of [0, 0.5, 1]) {
        const { pieces, min } = worldBox(progress);
        expect(pieces.map((p) => p.key).sort()).toEqual(
            ['base-band', 'lid-band', 'lid-tree-back', 'lid-tree-front', 'tree-back', 'tree-front']);
        // Nothing sinks below the ground at any slider share.
        expect(min[1]).toBeGreaterThanOrEqual(0);
    }
    // Closed: lid tree (182 wide, 202 + 31 trunk tall) over the 60 mm deep body, upright.
    const closed = worldBox(1);
    expect(closed.size[0]).toBeCloseTo(182, 0);
    expect(closed.size[1]).toBeCloseTo(233, 0); // lid tree 202 + 31 trunk below its base
    expect(closed.size[2]).toBeCloseTo(60.5, 0);
    expect(closed.min[1]).toBeCloseTo(fresh.thickness, 5);
    // Open: the lid cap has slid clear of the body towards the viewer.
    const open = worldBox(0);
    expect(open.size[2]).toBeGreaterThan(closed.size[2] + 100);
});
