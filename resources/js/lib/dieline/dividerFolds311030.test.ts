import { describe, expect, it } from 'vitest';
import type { BoxParams } from '../../types/design';
import { flapGroups, generateDieline, resolveFlaps } from './index';
import { flapFields } from './flaps';
import { catalogueMeasurement, drawingForMaterial } from './catalogueMeasurements';
import { boxStock } from '../three/boxStock';
import { materialFor, thicknessRange, withMaterialBoard } from '../three/materials';
import { dielineToDxf } from '../export/dxf';
import { dielineToSvg } from '../export/svg';
import { parseDxfDieline } from './upload';
import { foldedBounds } from '../three/foldShape';
import { styleOrientation } from '../three/foldTree';
import reference from './reference/divider-folds-311030.json';

/**
 * Pacdora 311030 Inserts/Dividers Folds, from its downloaded DXF
 * (202 × 154 × 52 mm, B-flute, 3 mm; see reference/divider-folds-311030.json).
 * Sheet 516 × 258, twelve folds, bleed 5 mm to 526 × 268.
 */
const params: BoxParams = {
    style: 'divider-folds', unit: 'mm', construction: 'folding',
    length: 202, width: 154, depth: 52, thickness: 3,
};
const slug = 'custom-dimensions-inserts-dividers-folds';

const pathBounds = (path: string) => {
    const nums = [...path.matchAll(/-?\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
    const xs = nums.filter((_, i) => i % 2 === 0);
    const ys = nums.filter((_, i) => i % 2 === 1);
    return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
};

describe('Inserts/Dividers Folds 311030 (DXF exact)', () => {
    it('opens at 202 × 154 × 52 on B-flute from the catalogue', () => {
        const preset = catalogueMeasurement(params, slug);
        expect(preset?.material).toBe(reference.material);
        expect(preset?.params).toMatchObject({
            length: reference.lengthMm, width: reference.widthMm,
            depth: reference.depthMm, thickness: reference.thicknessMm,
        });
        expect(materialFor(params, 'white-350g')).toBe('corrugated-b');
    });

    it('matches the DXF sheet, panels and twelve fold lines exactly', () => {
        const d = generateDieline(params);
        expect(d.overallSize).toEqual({ width: 516, height: 258 });
        expect(d.panels).toHaveLength(19);
        expect([...d.creasePaths].sort()).toEqual([
            'M0 206 L202 206', 'M0 52 L202 52',
            'M202 52 L202 206', 'M204 0 L204 50.5', 'M204 207.5 L204 258',
            'M254 53.5 L254 204.5', 'M262 53.5 L262 204.5',
            'M312 0 L312 50.5', 'M312 207.5 L312 258', 'M314 52 L314 206',
            'M314 206 L516 206', 'M314 52 L516 52',
        ].sort());
        const box = (id: string) => {
            const p = d.panels.find((q) => q.id === id)!;
            const xs = p.polygon.map((q) => q.x);
            const ys = p.polygon.map((q) => q.y);
            return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
        };
        expect(box('base-left')).toEqual([0, 52, 202, 206]);
        expect(box('wall-left')).toEqual([202, 53.5, 254, 204.5]);
        expect(box('band')).toEqual([254, 53.5, 262, 204.5]);
        expect(box('wall-right')).toEqual([262, 53.5, 314, 204.5]);
        expect(box('base-right')).toEqual([314, 52, 516, 206]);
        expect(box('strap-front')).toEqual([243, 50.5, 273, 53.5]);
        expect(box('strap-back')).toEqual([243, 204.5, 273, 207.5]);
        // Cut outline reaches the DXF notch and rounded strap tabs.
        expect(d.cutPath).toContain('243 50.5');
        expect(d.cutPath).toContain('273 204.5');
        expect(pathBounds(d.cutPath)).toEqual({ minX: 0, maxX: 516, minY: 0, maxY: 258 });
    });

    it('matches the DXF bleed polygon, notch included', () => {
        const d = generateDieline(params);
        expect(d.bleedPath).toBe(
            'M-5 -5 L248 -5 L248 48.5 L268 48.5 L268 -5 L521 -5 L521 263 '
            + 'L268 263 L268 209.5 L248 209.5 L248 263 L-5 263 Z',
        );
        expect(resolveFlaps(params)).toMatchObject({ cornerFlap: 39, glue: 8, bleed: 5 });
        const paper = drawingForMaterial({ ...params, thickness: 0.5 }, 'white-350g');
        expect(resolveFlaps(paper).bleed).toBe(3);
        expect(pathBounds(generateDieline(paper).bleedPath))
            .toEqual({ minX: -3, maxX: 519, minY: -3, maxY: 261 });
    });

    it('folds open-to-closed into two trays sharing the divider', () => {
        const { panels } = generateDieline(params);
        const flat = foldedBounds(panels, 0, styleOrientation(params.style));
        const flatSize = [flat.max.x - flat.min.x, flat.max.y - flat.min.y, flat.max.z - flat.min.z]
            .sort((a, b) => a - b);
        expect(flatSize[1]).toBeCloseTo(258, 0);
        expect(flatSize[2]).toBeCloseTo(516, 0);
        const closed = foldedBounds(panels, 1, styleOrientation(params.style));
        const size = [closed.max.x - closed.min.x, closed.max.y - closed.min.y, closed.max.z - closed.min.z]
            .sort((a, b) => a - b);
        // Height is the 52 mm wall plus the 1.5 mm strap tab below the crease;
        // footprint is W by 2L − band.
        expect(size[0]).toBeCloseTo(53.5, 0);
        expect(size[1]).toBeCloseTo(154, 0);
        expect(size[2]).toBeCloseTo(396, 0);
    });

    it('matches the parametric DXFs at 0.6x, 1x and 1.5x (sess-1338815756)', () => {
        // B-flute DXFs: corner flap floor(3D/4) = 23/39/58, band 8, overhang
        // 2, strap the remainder 20.4/30/44, bleed 5 with its notch.
        const sizes = [
            {
                length: 121.2, width: 92.4, depth: 31.2, sheet: [312.8, 154.8], corner: 23,
                strap: [146.2, 29.7, 166.6, 32.7], cornerMax: 27.2,
                bleed: 'M-5 -5 L151.2 -5 L151.2 27.7 L161.6 27.7 L161.6 -5 L317.8 -5 L317.8 159.8 '
                    + 'L161.6 159.8 L161.6 127.1 L151.2 127.1 L151.2 159.8 L-5 159.8 Z',
            },
            {
                length: 202, width: 154, depth: 52, sheet: [516, 258], corner: 39,
                strap: [243, 50.5, 273, 53.5], cornerMax: 48,
                bleed: 'M-5 -5 L248 -5 L248 48.5 L268 48.5 L268 -5 L521 -5 L521 263 '
                    + 'L268 263 L268 209.5 L248 209.5 L248 263 L-5 263 Z',
            },
            {
                length: 303, width: 231, depth: 78, sheet: [770, 387], corner: 58,
                strap: [363, 76.5, 407, 79.5], cornerMax: 74,
                bleed: 'M-5 -5 L368 -5 L368 74.5 L402 74.5 L402 -5 L775 -5 L775 392 '
                    + 'L402 392 L402 312.5 L368 312.5 L368 392 L-5 392 Z',
            },
        ];
        for (const size of sizes) {
            const q: BoxParams = { ...params, length: size.length, width: size.width, depth: size.depth };
            const d = generateDieline(q);
            expect(d.overallSize.width, `sheet ${size.depth}`).toBeCloseTo(size.sheet[0], 6);
            expect(d.overallSize.height, `sheet ${size.depth}`).toBeCloseTo(size.sheet[1], 6);
            expect(resolveFlaps(q), `flaps ${size.depth}`).toMatchObject({ cornerFlap: size.corner, glue: 8, bleed: 5 });
            const strap = d.panels.find((panel) => panel.id === 'strap-front')!;
            const xs = strap.polygon.map((pt) => pt.x);
            const ys = strap.polygon.map((pt) => pt.y);
            expect([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
                .map((v) => Math.round(v * 10) / 10), `strap ${size.depth}`).toEqual(size.strap);
            expect(d.bleedPath, `bleed ${size.depth}`).toBe(size.bleed);
            expect(d.creasePaths, `creases ${size.depth}`).toHaveLength(12);
            // Corner min 5; max leaves 12 mm of strap: D + band/2 - over - 6.
            expect(flapFields(q).cornerFlap, `corner bounds ${size.depth}`)
                .toMatchObject({ value: size.corner, min: 5, max: size.cornerMax });
            expect(flapFields(q).glue, `band bounds ${size.depth}`).toMatchObject({ value: 8, min: 2 });
            expect(flapFields(q).bleed, `bleed bounds ${size.depth}`).toMatchObject({ value: 5, min: 0, max: 15 });
        }
        // An edited corner past the max clamps to it, keeping 12 mm of strap;
        // a bleed at least half the strap closes the bleed notch.
        const clamped = { ...params, flapSizes: { cornerFlap: 999 } };
        expect(resolveFlaps(clamped).cornerFlap).toBe(48);
        const strap = generateDieline(clamped).panels.find((panel) => panel.id === 'strap-front')!;
        const xs = strap.polygon.map((pt) => pt.x);
        expect(Math.max(...xs) - Math.min(...xs)).toBe(12);
        expect(generateDieline({ ...params, flapSizes: { bleed: 15 } }).bleedPath)
            .toBe('M-15 -15 L531 -15 L531 273 L-15 273 Z');
    });

    it('stays parametric at custom sizes, edited thickness and flap details', () => {
        const custom: BoxParams = { ...params, length: 160, width: 120, depth: 40 };
        expect(generateDieline(custom).overallSize).toEqual({ width: 408, height: 200 });
        expect(resolveFlaps(custom).cornerFlap).toBe(30);
        // E-flute DXF: strap stays 3 mm tall (capped), corner crease 1 mm over.
        const thin = generateDieline({ ...params, thickness: 1.5 });
        const strap = thin.panels.find((p) => p.id === 'strap-front')!;
        const ys = strap.polygon.map((q) => q.y);
        expect(Math.max(...ys) - Math.min(...ys)).toBe(3);
        expect(thin.creasePaths).toContain('M203 0 L203 50.5');
        const edited = { ...params, flapSizes: { cornerFlap: 30, glue: 12, bleed: 0 } };
        const e = generateDieline(edited);
        expect(e.overallSize).toEqual({ width: 520, height: 258 });
        expect(e.bleedPath).toBe('');
        expect(flapGroups(params).map((g) => g.label)).toEqual(['Corner flaps', 'Bleed']);
    });

    it('enables flutes to A with multiwall greyed, thickness editable', () => {
        for (const stock of ['corrugated-n', 'corrugated-f', 'corrugated-e', 'corrugated-b',
            'corrugated-c', 'corrugated-be', 'corrugated-a', 'corrugated-custom',
            'white-350g', 'kraft-250g', 'art-200g', 'white-custom']) {
            expect(boxStock(params, stock), stock).toBe('on');
        }
        for (const stock of ['corrugated-bb', 'corrugated-bc', 'corrugated-ab']) {
            expect(boxStock(params, stock), stock).not.toBe('on');
        }
        expect(withMaterialBoard(params, 'corrugated-e').thickness).toBe(1.5);
        expect(withMaterialBoard(params, 'corrugated-b').thickness).toBe(3);
        expect(withMaterialBoard(params, 'corrugated-a').thickness).toBe(5);
        expect(thicknessRange(params, 'corrugated-b')).toEqual({ min: 2.5, max: 3, fixed: false });
        expect(thicknessRange(params, 'corrugated-custom')?.fixed).toBe(false);
    });

    it('exports cut, crease and bleed layers at sheet size (DXF and SVG)', () => {
        const d = generateDieline(params);
        const dxf = dielineToDxf(d);
        expect(dxf).toContain('BLEED');
        const imported = parseDxfDieline(dxf, 'divider-folds.dxf');
        expect(imported.lines.filter((x) => x.tag === 'fold')).toHaveLength(12);
        expect(imported.lines.filter((x) => x.tag === 'cut').length).toBeGreaterThan(20);
        const svg = dielineToSvg(d, { params });
        expect(svg).toContain(d.cutPath);
        expect(svg).toContain(d.bleedPath);
    });

    it('matches Pacdora overall on every flute (DXFs 2026-12-24)', () => {
        for (const [thickness, width] of [
            [1, 511], [1.2, 511.8], [1.5, 512], [3, 516], [4, 519], [4, 519], [5, 522],
        ] as const) {
            const sheet = generateDieline({ ...params, thickness });
            expect(sheet.overallSize.width, `t${thickness}`).toBeCloseTo(width, 6);
            expect(sheet.overallSize.height, `t${thickness}`).toBeCloseTo(258, 6);
            expect(sheet.bleed).toBe(5);
            expect(sheet.creasePaths).toHaveLength(12);
            for (const progress of [0, 0.5, 1]) {
                const b = foldedBounds(sheet.panels, progress, styleOrientation(params.style));
                expect([b.min.x, b.max.x, b.min.y, b.max.y, b.min.z, b.max.z].every(Number.isFinite)).toBe(true);
            }
        }
    });
});
