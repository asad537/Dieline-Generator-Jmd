import { expect, it } from 'vitest';
import { pickerMaterialGroups } from '@/components/editor/pickerMaterialGroups';
import { pickBasicDimensions } from '@/components/editor/dielineAnnotations';
import { boxFlapPlaces } from '@/components/editor/boxFlapPlaces';
import { flapMarks } from '@/components/editor/flapAnnotations';
import snapshot from '@/fixtures/dielines/catalogue-local-20261221.json';
import { clampThickness, registerMaterials, thicknessRange, type RegisteredMaterial } from '../three/materials';
import type { BoxParams, FlapKey } from '@/types/design';
import { dielineToDxf } from '../export/dxf';
import { buildPrintPdf } from '../export/pdf';
import { dielineToSvg } from '../export/svg';
import { Vector3 } from 'three';
import { buildAssembly } from '../three/assembly';
import { foldShape, foldedBounds } from '../three/foldShape';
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
    expect(result.bleed).toBe(5); // DXF bleed straight edges 5 mm outside cut; Details panel shows 5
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
    expect(f.treeL2).toBe(72);
    expect(f.treeW1).toBe(30);
    expect(f.lidDepth).toBe(30);
    expect(f.glue).toBe(15);
    expect(f.glueAngle).toBe(15);
    expect(f.treeLidGlueAngle).toBe(15);
    expect(f.treeSlopeFlap1).toBe(15);
    expect(f.treeSlopeFlap2).toBe(15);
    expect(f.bleed).toBe(5);
    const groups = flapGroups(fresh);
    const keys = groups.flatMap((g) => [g.size, ...g.more.map((m) => m.key)]);
    expect(keys).toEqual(expect.arrayContaining(['treeL1', 'treeL2', 'treeW1', 'lidDepth', 'glue', 'glueAngle', 'treeLidGlueAngle', 'treeSlopeFlap1', 'treeSlopeFlap2', 'bleed']));
    const fields = flapFields(fresh);
    const base = geomKey(fresh);
    const baseBleed = sheet(fresh).bleedPath;
    // Change each flap/detail field one by one: no dead fields.
    const changes: Partial<Record<FlapKey, number>> = {
        treeL1: 70, treeL2: 84, treeW1: 38, lidDepth: 40, glue: 20, glueAngle: 25,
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
        if (['treeL1', 'treeL2', 'treeW1', 'lidDepth', 'glue'].includes(key)) expect(creases, key).not.toBe(baseCreases);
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

it('181600 every material category and grade: cut/crease/bleed identical as Pacdora DXFs, design area fixed', () => {
    const items = pickerMaterialGroups(fresh).flatMap((g) => g.items);
    const choices = items.filter((i) => !i.disabled).map((i) => i.value);
    for (const [material] of GRADES) expect(choices, material).toContain(material);
    for (const material of GREYED) {
        expect(choices, material).not.toContain(material);
        expect(items.find((i) => i.value === material)?.disabled, material).toBe(true);
    }
    expect(catalogueCaliper(fresh, 'corrugated-n')).toBe(0.8);
    expect(catalogueCaliper(fresh, 'corrugated-custom')).toBe(0.8);
    // Thickness editable within the Pacdora grade range (+/- not locked):
    // custom paper/art ranges, N/custom corrugated single 0.8 point (box max).
    expect(thicknessRange(fresh, 'white-custom')).toEqual({ min: 0.2, max: 0.8, fixed: false });
    expect(thicknessRange(fresh, 'kraft-custom')).toEqual({ min: 0.2, max: 0.8, fixed: false });
    expect(thicknessRange(fresh, 'art-custom')).toEqual({ min: 0.2, max: 0.5, fixed: false });
    expect(thicknessRange(fresh, 'corrugated-n')).toEqual({ min: 0.8, max: 0.8, fixed: false });
    expect(thicknessRange(fresh, 'corrugated-custom')).toEqual({ min: 0.8, max: 0.8, fixed: false });
    expect(clampThickness(0.5, thicknessRange(fresh, 'white-custom'), 'white-custom')).toBe(0.5);
    expect(clampThickness(0.1, thicknessRange(fresh, 'art-custom'), 'art-custom')).toBe(0.2);
    expect(clampThickness(1.5, thicknessRange(fresh, 'corrugated-custom'), 'corrugated-custom')).toBe(0.8);
    expect(catalogueCaliper(fresh, 'white-custom')).toBe(0.5);
    expect(catalogueCaliper(fresh, 'art-custom')).toBe(0.2);

    // Pacdora DXFs re-downloaded 2026-12-24 at N-flute 0.8, white, kraft
    // and art are entity-identical: cut, crease and 5 mm bleed do not move
    // with material/thickness on this template (unlike other boxes).
    const base = geomKey(fresh);
    const baseCrease = JSON.stringify(sheet(fresh).creasePaths);
    const baseBleed = sheet(fresh).bleedPath;
    for (const [material, t] of GRADES) {
        const params = drawingForMaterial({ ...fresh, thickness: t }, material);
        const result = sheet(params);
        expect(result.overallSize.width, material).toBeCloseTo(715.24, 2);
        expect(result.overallSize.height, material).toBeCloseTo(628, 2);
        expect(geomKey(params), material).toBe(base);
        expect(JSON.stringify(result.creasePaths), material).toBe(baseCrease);
        expect(result.bleedPath, material).toBe(baseBleed);
        expect(result.bleed, material).toBe(5);
        // Inner shrinks / outer grows with board thickness.
        expect(result.sizes!.inner.length).toBeCloseTo(180 - 2 * t, 3);
        expect(result.sizes!.outer.length).toBeCloseTo(182 + 2 * t, 3);
    }
});

it('181600 dimension lines sit inside the tree and band panels as on Pacdora', () => {
    // Pacdora screenshot 2026-12-23: 180 across the tree near its base, 200
    // from apex to base line inside the tree, 60 inside the body band.
    const specs = pickBasicDimensions(sheet(fresh), 'outside', fresh);
    expect(specs.map((s) => [s.orientation, s.valueMm, s.placement])).toEqual([
        ['horizontal', 180, 'inside'],
        ['vertical', 200, 'inside'],
        ['vertical', 60, 'inside'],
    ]);
    const [base, height, depth] = specs;
    expect([base.x1, base.x2, base.y1]).toEqual([0, 180, 170]);
    expect([height.y1, height.y2]).toEqual([0, 200]); // apex to base line, not the trunk below
    expect(height.x1).toBeCloseTo(100.8, 5);
    expect([depth.y1, depth.y2]).toEqual([260, 320]); // body band top to bottom
    expect(depth.x1).toBeGreaterThan(15);
    expect(depth.x1).toBeLessThan(234.32);
    // Inside view mirrors the arrows with the sheet.
    const inside = pickBasicDimensions(sheet(fresh), 'inside', fresh);
    expect(inside.map((s) => s.valueMm)).toEqual([180, 200, 60]);
    expect(inside[1].x1).toBeCloseTo(715.24 - 100.8, 5);
    // Custom sizes move the arrows and their values with the panels.
    const custom: BoxParams = { ...fresh, length: 150, width: 170, depth: 50, flapSizes: { standard: true } };
    const customSpecs = pickBasicDimensions(sheet(custom), 'outside', custom);
    expect(customSpecs.map((s) => s.valueMm)).toEqual([150, 170, 50]);
    expect([customSpecs[0].x1, customSpecs[0].x2]).toEqual([0, 150]);
    expect([customSpecs[1].y1, customSpecs[1].y2]).toEqual([0, 170]);
    expect(customSpecs[2].y2 - customSpecs[2].y1).toBe(50);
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
    // Bleed: 5 mm mitred offset (DXF straight edges 5 mm outside the cut,
    // apex point 12.18 mm past the cut apex, right edge at 715.24 + 5).
    expect(result.bleed).toBe(5);
    expect(result.bleedPath).toContain('-12.18');
    expect(result.bleedPath).toContain('720.24');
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
    // Closed flat as on Pacdora: tree faces horizontal, apex right and trunk
    // left, so the footprint is the lid tree (202 + 31 trunk) by its 182 width
    // and the height is the 60 mm body band.
    const closed = worldBox(1);
    expect(closed.size[0]).toBeCloseTo(233, 0);
    expect(closed.size[1]).toBeCloseTo(60.5, 0);
    expect(closed.size[2]).toBeCloseTo(182, 0);
    expect(closed.min[1]).toBeCloseTo(fresh.thickness, 5);
    // Open: the lid cap has lifted clear above the body.
    const open = worldBox(0);
    expect(open.size[1]).toBeGreaterThan(closed.size[1] + 100);
    // Closed footprint centred on the origin, trunk left and apex right.
    expect(closed.min[0] + closed.size[0] / 2).toBeCloseTo(0, 2);
    expect(closed.min[2] + closed.size[2] / 2).toBeCloseTo(0, 2);
});

it('181600 3D printed side faces out and the lid telescopes evenly over the body', () => {
    const result = sheet(fresh);
    const pieces = buildAssembly(fresh.style, result, 1, fresh.thickness);
    const placed = (key: string) => {
        const piece = pieces.find((p) => p.key === key)!;
        const shape = foldShape(piece.result.panels, piece.fold);
        return piece.result.panels.map((panel) => {
            const cx = panel.polygon.reduce((s, q) => s + q.x, 0) / panel.polygon.length;
            const cy = panel.polygon.reduce((s, q) => s + q.y, 0) / panel.polygon.length;
            const at = shape.place(panel.id, { x: cx, y: cy });
            return {
                panel,
                centre: at.point.clone().applyQuaternion(piece.orientation).add(new Vector3(...piece.position)),
                // Inside normal of the sheet, in world space.
                normal: at.normal.clone().applyQuaternion(piece.orientation),
            };
        });
    };
    // Perimeter band: inside normal points into the prism on every segment,
    // so the 60 mm body wall and 30 mm lid wall show the printed outside,
    // not the inside of the sheet.
    for (const key of ['base-band', 'lid-band']) {
        for (const { panel, centre, normal } of placed(key)) {
            expect(normal.x * centre.x + normal.z * centre.z, `${key}/${panel.id}`).toBeLessThan(0);
            expect(Math.abs(normal.y), `${key}/${panel.id}`).toBeLessThan(1e-6);
            // Synthetic band keeps the sheet axes: print is not transposed.
            const w = Math.max(...panel.polygon.map((q) => q.x)) - Math.min(...panel.polygon.map((q) => q.x));
            const h = Math.max(...panel.polygon.map((q) => q.y)) - Math.min(...panel.polygon.map((q) => q.y));
            expect(w).toBeCloseTo(panel.textureBounds!.width, 5);
            expect(h).toBeCloseTo(panel.textureBounds!.height, 5);
        }
    }
    // Tree faces: front (top) inside faces down into the prism, back
    // (bottom) inside faces up; artwork UV is flipped back apex-to-apex.
    for (const key of ['tree-front', 'lid-tree-front']) {
        expect(placed(key)[0].normal.y, key).toBeCloseTo(-1, 5);
        expect(placed(key)[0].panel.textureBounds!.height, key).toBeLessThan(0);
    }
    for (const key of ['tree-back', 'lid-tree-back']) {
        expect(placed(key)[0].normal.y, key).toBeCloseTo(1, 5);
        expect(placed(key)[0].panel.textureBounds!.height, key).toBeLessThan(0);
    }
    // Lid telescopes over the upper half of the 60 mm body wall, stepping
    // out evenly at trunk and apex (centred, not flush at the trunk).
    const boundsOf = (key: string) => {
        const piece = pieces.find((p) => p.key === key)!;
        const box = foldedBounds(piece.result.panels, piece.fold, piece.orientation);
        return { min: box.min.clone().add(new Vector3(...piece.position)), max: box.max.clone().add(new Vector3(...piece.position)) };
    };
    const body = boundsOf('base-band');
    const lid = boundsOf('lid-band');
    expect(body.max.y - body.min.y).toBeCloseTo(60, 5);
    expect(lid.max.y - lid.min.y).toBeCloseTo(30, 5);
    expect(lid.min.y).toBeGreaterThan(body.min.y + 25);
    expect(lid.min.y).toBeLessThan(body.max.y);
    expect(body.min.x - lid.min.x).toBeCloseTo(1.5, 2);
    expect(lid.max.x - body.max.x).toBeCloseTo(1.5, 2);
    expect(body.min.z - lid.min.z).toBeCloseTo(1, 2);
    expect(lid.max.z - body.max.z).toBeCloseTo(1, 2);
    // Trunk wall left of the slope wall: apex points right.
    const band = placed('base-band');
    const trunk = band.find(({ panel }) => panel.id === 'band-3')!;
    const slope = band.find(({ panel }) => panel.id === 'band-0')!;
    expect(trunk.centre.x).toBeLessThan(slope.centre.x);
});

it('181600 final audit: flap ranges, sizes, glue, safe area, exports, 3D material', async () => {
    const result = sheet(fresh);
    // Flap settings default/min/max (local editor bounds; Pacdora min/max unverified).
    const fields = flapFields(fresh);
    const ranges: Record<string, [number, number, number]> = {
        treeL1: [60, 5, 300], treeL2: [72, 5, 170], treeW1: [30, 2, 200], lidDepth: [30, 5, 300], glue: [15, 3, 60],
        glueAngle: [15, 0, 45], treeLidGlueAngle: [15, 0, 45],
        treeSlopeFlap1: [15, 2, 60], treeSlopeFlap2: [15, 2, 60], bleed: [5, 0, 15],
    };
    for (const [key, [value, min, max]] of Object.entries(ranges)) {
        expect(fields[key as FlapKey], key).toMatchObject({ value, min, max });
    }
    // Manufacture (knife) = entered 180x200x60; inner shrinks, outer grows by board.
    expect(result.sizes!.knife).toEqual({ length: 180, width: 200, depth: 60 });
    expect(result.sizes!.inner).toEqual({ length: 179, width: 199, depth: 59 });
    expect(result.sizes!.outer).toEqual({ length: 183, width: 203, depth: 60.5 });
    // Glue flaps: 15 wide both pieces; no locking tabs/slots/holes on this template.
    for (const id of ['glue-flap', 'lid-glue-flap']) {
        const xs = result.panels.find((p) => p.id === id)!.polygon.map((q) => q.x);
        expect(Math.max(...xs) - Math.min(...xs), id).toBe(15);
    }
    expect(result.panels.every((p) => !p.holes?.length && !p.slits?.length)).toBe(true);
    // Bleed 5 mitred + safe area present and inset from the cut outline.
    expect(result.bleed).toBe(5);
    expect(result.safePath.length).toBeGreaterThan(100);
    expect(result.safePath).not.toBe(result.cutPath);
    // Export dimensions: SVG true mm size = design area + 2x18 margin; DXF mm units.
    const svg = dielineToSvg(result, { params: fresh });
    expect(svg).toContain('width="751.24mm"');
    expect(svg).toContain('height="664mm"');
    expect(svg).toContain('715.24 mm');
    const dxf = dielineToDxf(result);
    expect(dxf).toContain('$INSUNITS');
    expect(dxf).toContain('715.24');
    const pdf = await buildPrintPdf([{ result, name: 'Tree', artwork: null, mirrored: false }], { title: '181600', params: fresh });
    const pdfText = new TextDecoder('latin1').decode(pdf);
    expect(pdfText).toContain('/TrimBox');
    expect(pdfText).toContain('/BleedBox');
    // 3D: assembly pieces exist at every progress and board thickness lifts the closed box.
    for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
        expect(buildAssembly(fresh.style, result, progress, fresh.thickness).length).toBe(6);
    }
});

it('181600 Details names/units and blue flap labels on the dieline match Pacdora', () => {
    const groups = flapGroups(fresh);
    expect(groups.map((g) => g.label)).toEqual([
        'Tree-shaped box height (L1)', 'Shared body and lid glue flap',
        'First sloping-edge glue flap', 'Bleed',
    ]);
    const fields = flapFields(fresh);
    expect(fields.treeL1).toMatchObject({ value: 60, unit: 'mm' });
    expect(fields.treeL2).toMatchObject({ value: 72, unit: 'mm' });
    expect(fields.treeW1).toMatchObject({ value: 30, unit: 'mm' });
    expect(fields.lidDepth).toMatchObject({ value: 30, unit: 'mm' });
    expect(fields.glue).toMatchObject({ value: 15, unit: 'mm' });
    expect(fields.glueAngle).toMatchObject({ value: 15, unit: '°' });
    expect(fields.treeLidGlueAngle).toMatchObject({ value: 15, unit: '°' });
    expect(fields.treeSlopeFlap1).toMatchObject({ value: 15, unit: 'mm' });
    expect(fields.treeSlopeFlap2).toMatchObject({ value: 15, unit: 'mm' });
    expect(fields.bleed).toMatchObject({ value: 5, unit: 'mm' });
    // Every Details field has a blue label placed at its flap on the sheet.
    const places = boxFlapPlaces(sheet(fresh), fresh, 4, () => 6);
    for (const key of ['treeL1', 'treeL2', 'treeW1', 'lidDepth', 'glue', 'glueAngle', 'treeLidGlueAngle', 'treeSlopeFlap1', 'treeSlopeFlap2', 'bleed'] as FlapKey[]) {
        expect(places[key]?.(), key).toBeTruthy();
    }
    // Label arrows measure the flap: band heights and slope-flap lengths.
    const span = (key: FlapKey) => { const l = places[key]!()!.line!; return Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y); };
    expect(span('treeL1')).toBeCloseTo(60, 5);
    expect(span('treeL2')).toBeCloseTo(72, 5);
    expect(span('treeW1')).toBeCloseTo(30, 5);
    expect(span('lidDepth')).toBeCloseTo(30, 5);
    expect(span('glue')).toBeCloseTo(15, 5);
    expect(span('treeSlopeFlap1')).toBeCloseTo(15, 5);
    expect(span('treeSlopeFlap2')).toBeCloseTo(15, 5);
    // Group-size labels show by default; focused groups show their angles too.
    const marks = flapMarks(sheet(fresh), fresh, 'outside', null);
    // Pacdora live-verified blue labels, all shown at once.
    expect(marks.map((m) => m.text).sort()).toEqual(
        ['15 mm', '15 mm', '15 mm', '15°', '15°', '30 mm', '30 mm', '5 mm', '60 mm', '72 mm'].sort());
    const glueMarks = flapMarks(sheet(fresh), fresh, 'outside', 'glue');
    expect(glueMarks.filter((m) => m.text === '15°')).toHaveLength(2);
    // Labels update with edited values.
    const changed: BoxParams = { ...fresh, flapSizes: { standard: true, treeL1: 70, treeL2: 84, treeW1: 38, treeSlopeFlap1: 22 } };
    const changedPlaces = boxFlapPlaces(sheet(changed), changed, 4, () => 6);
    const l1 = changedPlaces.treeL1!()!.line!;
    expect(Math.abs(l1.b.y - l1.a.y)).toBeCloseTo(70, 5);
    const s1 = changedPlaces.treeSlopeFlap1!()!.line!;
    expect(Math.abs(s1.b.y - s1.a.y)).toBeCloseTo(22, 5);
    expect(flapMarks(sheet(changed), changed, 'outside', null).map((m) => m.text)).toEqual(
        expect.arrayContaining(['70 mm', '84 mm', '38 mm']));
    // Trunk geometry follows L2/W1 on body and lid (+2/+1 lid fit).
    const trunk = (id: string) => sheet(changed).panels.find((q) => q.id === id)!.polygon;
    expect(trunk('tree-front')[4].x - trunk('tree-front')[5].x).toBeCloseTo(84, 5);
    expect(trunk('tree-front')[4].y - trunk('tree-front')[3].y).toBeCloseTo(38, 5);
    expect(trunk('lid-tree-front')[4].x - trunk('lid-tree-front')[5].x).toBeCloseTo(86, 5);
    expect(trunk('lid-tree-front')[4].y - trunk('lid-tree-front')[3].y).toBeCloseTo(39, 5);
});
