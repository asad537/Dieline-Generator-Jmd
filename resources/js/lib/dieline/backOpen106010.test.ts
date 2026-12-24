import { describe, expect, it } from 'vitest';
import { buildOverallDimensionSpecs, pickBasicDimensions } from '@/components/editor/dielineAnnotations';
import { flapMarks } from '@/components/editor/flapAnnotations';
import type { BoxParams } from '@/types/design';
import { dielineToDxf } from '../export/dxf';
import { buildPrintPdf } from '../export/pdf';
import { dielineToSvg } from '../export/svg';
import { boxStock } from '../three/boxStock';
import { buildFoldTree, panelMatrices, styleOrientation } from '../three/foldTree';
import { foldShape } from '../three/foldShape';
import { thicknessRange } from '../three/materials';
import { catalogueMeasurement, drawingForMaterial, isManufactureTemplate } from './catalogueMeasurements';
import { resolveFlaps } from './flaps';
import { bounds, flapFields, flapGroups, generateDieline, isStyleSupported } from './index';
import { backOpen106010Flaps } from './styles/backOpen106010Flaps';

// Pacdora 106010 back-open auto-lock bottom, from the Pacdora DXF
// downloaded 2026-12-24 (back_open_boxes_auto_lock_bottom_
// 120.6_60.6_161.6_mm.dxf; two copies of the net offset 30/60):
// 350g white paperboard t=0.5, Manufacture 120.6 x 60.6 x 161.6 mm,
// sheet 377.9 x 284.75, bleed 3. Lid hinged on the FRONT panel
// (tuck inserts at the back), glue 16, tuck 15, dust 38, auto-lock
// hook 18 past W/2. Coordinates below are DXF cuts/folds normalized
// to the cut outline's top-left. Corrugated DXFs (2026-12-24): N t=1
// 377.4 x 284.5, F t=1.2 377.4 x 284.3, E t=1.5 377.4 x 284,
// B t=3 377.4 x 282.5, bleed 5; greyed C/BE/A/multiwall, N/F/E/B and
// Custom enabled. Live Details fields (15/22/35/28) differ from the
// DXF flap sizes (16/15/38/18); fields keep the DXF sizes.
// Parametric size DXFs (sess-1338815756): -10 72.36x36.36x96.96
// sheet 229.94x174.75 glue 13; -17 180.9x90.9x242.4 sheet
// 562.1x430.5 glue 19; bleed 3 at all three sizes.
const base: BoxParams = {
    style: 'back-open-auto-lock', length: 120.6, width: 60.6, depth: 161.6,
    thickness: 0.5, unit: 'mm', construction: 'folding',
};
const fresh = catalogueMeasurement(base, 'back-open-auto-lock')!;

describe('106010 back-open auto-lock bottom', () => {
    it('preset: 120.6 x 60.6 x 161.6, white-350g, Manufacture, standard flaps', () => {
        expect(isStyleSupported('back-open-auto-lock')).toBe(true);
        expect(fresh.material).toBe('white-350g');
        expect(fresh.params).toMatchObject({ ...base, flapSizes: { standard: true }, measuredPaperPreset: true });
        expect(isManufactureTemplate(fresh.params)).toBe(true);
        expect(drawingForMaterial(fresh.params, 'corrugated-e').measuredEditorStock).toBe('corrugated-e');
    });

    it('DXF pattern: lid hinged on front (back-open), dust + glue, auto-lock bottom, no front lock tab', { timeout: 30000 }, () => {
        const sheet = generateDieline(fresh.params);
        const ids = sheet.panels.map((p) => p.id);
        expect(ids).toEqual(expect.arrayContaining([
            'back', 'side-1', 'front', 'side-2', 'glue', 'top-lid', 'top-tuck',
            'top-dust-1', 'top-dust-2', 'bottom-side-1', 'bottom-side-2',
            'bottom-back', 'bottom-back-hook', 'bottom-back-glue-tab',
            'bottom-front', 'bottom-front-hook', 'bottom-front-glue-tab',
        ]));
        expect(ids).not.toContain('front-lock-tab');
        const panel = (id: string) => sheet.panels.find((p) => p.id === id)!;
        expect(panel('top-lid').parentId).toBe('front');
        // DXF folds (y flipped): lid crease, tuck crease, dust creases,
        // wall creases stopping 0.2 above the bottom crease, diagonal
        // auto-lock glue-tab creases.
        expect(sheet.creasePaths).toHaveLength(14);
        expect(sheet.creasePaths).toEqual(expect.arrayContaining([
            'M197.2 74.85 L317.8 74.85', 'M205.2 15 L309.8 15',
            'M137.02 75.35 L196.135 75.35', 'M318.865 75.35 L377.9 75.35',
            'M16 75.35 L16 236.25', 'M136.6 75.35 L136.6 236.25',
            'M197.2 74.85 L197.2 236.25', 'M317.8 74.85 L317.8 236.25',
            'M16.4 236.45 L136.2 236.45', 'M137 236.45 L196.8 236.45',
            'M197.6 236.45 L317.4 236.45', 'M318.2 236.45 L377.9 236.45',
            'M106.254 266.75 L130.72 242.284', 'M287.454 266.75 L311.92 242.284',
        ]));
        // DXF cut corners: tuck, dust feet/shoulders/tops, glue foot,
        // auto-lock hook/tab/side-flap feet.
        const cut = sheet.cutPath;
        for (const pt of ['197.7 14.25', '317.3 14.25', '205.7 0', '309.3 0',
            '136.9 69.35', '139.9 66.35', '153.754 37.35', '192.7 37.35', '193.7 71.85',
            '321.3 71.85', '322.3 37.35', '361.046 37.35', '374.9 66.35', '377.9 69.35',
            '0 79.637', '20.699 284.75', '62.3 284.75', '76.3 269.09', '124.254 284.75',
            '134.6 246.164', '148.028 266.75', '166.5 266.75', '329.228 266.75', '347.6 266.75',
        ]) expect(cut, pt).toContain(pt);
        expect(sheet.dxfBleed).toBe(true);
        expect(panel('top-tuck').parentId).toBe('top-lid');
        expect(panel('bottom-back-glue-tab').hinge).toBeTruthy();
        expect(sheet.overallSize).toEqual({ width: 377.9, height: 284.75 });
        expect(sheet.bleed).toBe(3);
        expect(sheet.cutPath).not.toMatch(/NaN|Infinity/);
        expect(sheet.creasePaths.length).toBeGreaterThan(10);
        expect(sheet.bleedPath).toBeTruthy();
        expect(bounds([panel('front').polygon]).width).toBeCloseTo(120.6, 5);
    });

    it('every material grade/flute + edited thickness changes geometry; bleed paper 3 / corrugated 5', () => {
        const grades: [string, number][] = [
            ['art-200g', 0.2], ['kraft-190g', 0.26], ['white-210g', 0.27], ['art-350g', 0.32],
            ['kraft-250g', 0.33], ['white-250g', 0.35], ['white-300g', 0.42], ['kraft-350g', 0.46],
            ['white-350g', 0.5], ['white-400g', 0.55],
            ['corrugated-n', 1], ['corrugated-f', 1.2], ['corrugated-e', 1.5], ['corrugated-b', 3],
        ];
        const heights = new Set<number>();
        for (const [stock, t] of grades) {
            expect(boxStock(fresh.params, stock), stock).toBe('on');
            const sheet = generateDieline({ ...fresh.params, thickness: t, measuredEditorStock: stock });
            expect(sheet.bleed, stock).toBe(stock.startsWith('corrugated-') ? 5 : 3);
            expect(sheet.cutPath, stock).not.toMatch(/NaN|Infinity/);
            heights.add(sheet.overallSize.height);
        }
        expect(heights.size).toBeGreaterThan(8);
        // Thickness decreased and increased on the same flute.
        const thin = generateDieline({ ...fresh.params, thickness: 1.1, measuredEditorStock: 'corrugated-e' });
        const thick = generateDieline({ ...fresh.params, thickness: 2, measuredEditorStock: 'corrugated-e' });
        expect(thin.cutPath).not.toBe(thick.cutPath);
        expect(thin.bleed).toBe(5);
        // Editable thickness ranges, not locked.
        expect(thicknessRange(fresh.params, 'corrugated-e')).toMatchObject({ fixed: false });
        expect(thicknessRange(fresh.params, 'white-custom')).toMatchObject({ fixed: false });
    }, 30000);

    it('greyed grades stay greyed: kraft-120g and flutes past B', () => {
        for (const slug of ['kraft-120g', 'corrugated-c', 'corrugated-be', 'corrugated-a',
            'corrugated-bb', 'corrugated-bc', 'corrugated-ab', 'corrugated-ac', 'corrugated-aa',
            'corrugated-bcb', 'corrugated-bac', 'corrugated-baa', 'corrugated-aca', 'corrugated-aaa']) {
            expect(boxStock(fresh.params, slug), slug).toBe('greyed');
        }
        for (const slug of ['white-custom', 'kraft-custom', 'art-custom', 'corrugated-custom',
            'corrugated-n', 'corrugated-f', 'corrugated-e', 'corrugated-b']) {
            expect(boxStock(fresh.params, slug), slug).toBe('on');
        }
    });

    it('corrugated DXFs: overall, creases and cuts exact per flute (N/F/E/B)', { timeout: 60000 }, () => {
        const flutes: [string, number, number, string[], string[]][] = [
            ['corrugated-n', 1, 284.5,
                ['M138.015 75.6 L195.337 75.6', 'M319.663 75.6 L377.4 75.6', 'M16.4 236.2 L136.2 236.2', 'M197.2 74.6 L317.8 74.6'],
                ['206.2 0', '308.8 0', '137.6 69.6', '140.6 66.6', '154.454 37.6', '192.2 37.6', '193.2 71.6', '374.4 66.6', '347.1 266.5']],
            ['corrugated-f', 1.2, 284.3,
                ['M138.334 75.6 L194.936 75.6', 'M320.064 75.6 L377.4 75.6', 'M16.4 236 L136.2 236', 'M197.2 74.4 L317.8 74.4'],
                ['206.4 0', '308.6 0', '137.8 69.6', '154.654 37.6', '192 37.6', '124.749 284.3']],
            ['corrugated-e', 1.5, 284,
                ['M138.84 75.6 L194.405 75.6', 'M320.595 75.6 L377.4 75.6', 'M16.714 235.7 L135.886 235.7',
                 'M137.314 235.7 L196.486 235.7', 'M106.647 266 L130.759 241.887', 'M16 75.6 L16 235.4'],
                ['206.7 0', '308.3 0', '138.1 69.6', '154.954 37.6', '191.7 37.6', '124.647 284', '148.342 266', '166.186 266']],
            ['corrugated-b', 3, 282.5,
                ['M140.364 74.6 L191.964 74.6', 'M323.036 74.6 L377.4 74.6', 'M17.52 234.2 L135.08 234.2',
                 'M138.12 234.2 L195.68 234.2', 'M106.902 264.5 L130.484 240.918', 'M136.6 74.6 L136.6 233.5', 'M16 74.6 L16 233.5'],
                ['208.2 0', '306.8 0', '139.6 68.6', '142.6 65.6', '156.454 36.6', '189.2 36.6', '191.2 68.6',
                 '22.112 282.5', '124.902 282.5', '149.148 264.5', '165.38 264.5', '325.8 36.6']],
        ];
        for (const [stock, t, height, creases, cuts] of flutes) {
            const sheet = generateDieline({ ...fresh.params, thickness: t, measuredEditorStock: stock });
            expect(sheet.overallSize, stock).toEqual({ width: 377.4, height });
            expect(sheet.bleed, stock).toBe(5);
            expect(sheet.creasePaths, stock).toHaveLength(14);
            expect(sheet.creasePaths, stock).toEqual(expect.arrayContaining(creases));
            for (const pt of cuts) expect(sheet.cutPath, `${stock} ${pt}`).toContain(pt);
            expect(sheet.cutPath + sheet.creasePaths.join(' '), stock).not.toMatch(/NaN|Infinity/);
            expect(sheet.panels.every((panel) => panel.polygon.length > 2), stock).toBe(true);
            expect(buildOverallDimensionSpecs(sheet).map((d) => d.valueMm), stock).toEqual([377.4, height]);
        }
        // Edited thickness within a flute regenerates at the DXF height
        // rule (285.5 - t) and stays finite; flap edit on B too.
        for (const [stock, t, height] of [['corrugated-e', 1.1, 284.4], ['corrugated-e', 2, 283.5], ['corrugated-b', 2.5, 283]] as const) {
            const sheet = generateDieline({ ...fresh.params, thickness: t, measuredEditorStock: stock });
            expect(sheet.overallSize, `${stock} ${t}`).toEqual({ width: 377.4, height });
            expect(sheet.cutPath, `${stock} ${t}`).not.toMatch(/NaN|Infinity/);
        }
        const edited = generateDieline({ ...fresh.params, thickness: 3, measuredEditorStock: 'corrugated-b', flapSizes: { standard: true, tuck: 12 } });
        expect(edited.overallSize).toEqual({ width: 377.4, height: 279.5 });
        expect(edited.cutPath).not.toMatch(/NaN|Infinity/);
    });

    it('flap Details groups/fields and blue flap labels on the dieline', { timeout: 30000 }, () => {
        const groups = flapGroups(fresh.params);
        expect(groups.map((g) => g.key)).toEqual(['glue', 'tuck', 'dust', 'autoLock', 'bleed']);
        const fields = flapFields(fresh.params);
        expect(fields.glue.value).toBe(16);
        expect(fields.tuck.value).toBe(15);
        expect(fields.dust.value).toBe(38);
        expect(fields.autoHook.value).toBe(18);
        expect(fields.bleed.value).toBe(3);
        const corr = { ...fresh.params, thickness: 1.5, measuredEditorStock: 'corrugated-e' };
        expect(flapFields(corr).bleed.value).toBe(5);
        const sheet = generateDieline(fresh.params);
        const marks = flapMarks(sheet, fresh.params, 'outside', null);
        expect(marks.length).toBeGreaterThanOrEqual(4);
        expect(marks.every((m) => m.reference && m.thin)).toBe(true);
        // Blue labels carry the DXF flap sizes: glue 16, tuck 15, dust 38,
        // auto-lock hook 18, bleed 3.
        const texts = marks.map((m) => m.text);
        for (const label of ['16', '15', '38', '18', '3']) expect(texts, label).toContain(label);
        // Edited flap size regenerates the net.
        const edited = generateDieline({ ...fresh.params, flapSizes: { standard: true, tuck: 12 } });
        expect(edited.overallSize.height).not.toBe(sheet.overallSize.height);
        for (const flapSizes of [{ glue: 12 }, { dust: 30 }, { autoHook: 14 }, { bleed: 5 }]) {
            const changed = generateDieline({ ...fresh.params, flapSizes: { standard: true, ...flapSizes } });
            expect(changed.cutPath + changed.bleedPath, JSON.stringify(flapSizes)).not.toBe(sheet.cutPath + sheet.bleedPath);
        }
    });

    it('dimension lines inside panels + large overall dimension lines', () => {
        const sheet = generateDieline(fresh.params);
        const dims = pickBasicDimensions(sheet, 'outside', fresh.params);
        expect(dims.map((d) => d.valueMm)).toEqual([120.6, 60.6, 161.6]);
        expect(dims.every((d) => d.placement === 'inside')).toBe(true);
        const overall = buildOverallDimensionSpecs(sheet);
        expect(overall.map((d) => d.valueMm)).toEqual([377.9, 284.75]);
    });

    it('3D open/close folds finite, front-facing upright', () => {
        const sheet = generateDieline(fresh.params);
        const tree = buildFoldTree(sheet.panels);
        for (const fold of [0, 0.5, 0.73, 1]) {
            const matrices = panelMatrices(tree, fold);
            expect([...matrices.values()].every((m) => m.elements.every(Number.isFinite))).toBe(true);
        }
        expect(styleOrientation('back-open-auto-lock').length()).toBeCloseTo(1, 6);
        // Closed: lid spans front-to-back on top, tuck hangs inside the
        // BACK wall (back-open), dust under the lid, bottom flush.
        const closed = foldShape(sheet.panels, 1);
        const at = (id: string) => sheet.panels.find((p) => p.id === id)!.polygon
            .map((q) => closed.place(id, q).point);
        const lid = at('top-lid'), tuck = at('top-tuck'), dust = at('top-dust-1');
        expect(Math.max(...lid.map((v) => v.y)) - Math.min(...lid.map((v) => v.y))).toBeCloseTo(60.6, 1);
        expect(Math.min(...tuck.map((v) => v.y))).toBeGreaterThan(55);
        expect(Math.min(...dust.map((v) => v.z))).toBeGreaterThan(Math.min(...lid.map((v) => v.z)));
        for (const id of ['bottom-back', 'bottom-front', 'bottom-side-1', 'bottom-side-2']) {
            const zs = at(id).map((v) => v.z);
            expect(Math.max(...zs) - Math.min(...zs), id).toBeLessThan(0.01);
        }
        // Open (fold 0) is the flat net; lid parent is the front wall.
        expect(sheet.panels.find((p) => p.id === 'top-tuck')!.parentId).toBe('top-lid');
    });

    it('3D at B t=3: front-hinge lid, tuck at back, auto-lock bottom assembled', { timeout: 60000 }, () => {
        const sheet = generateDieline({ ...fresh.params, thickness: 3, measuredEditorStock: 'corrugated-b' });
        expect(sheet.overallSize).toEqual({ width: 377.4, height: 282.5 });
        const tree = buildFoldTree(sheet.panels);
        for (const fold of [0, 0.5, 0.73, 1]) {
            const matrices = panelMatrices(tree, fold);
            expect([...matrices.values()].every((m) => m.elements.every(Number.isFinite)), `fold ${fold}`).toBe(true);
        }
        expect(sheet.panels.find((p) => p.id === 'top-lid')!.parentId).toBe('front');
        expect(sheet.panels.find((p) => p.id === 'top-tuck')!.parentId).toBe('top-lid');
        const closed = foldShape(sheet.panels, 1);
        const at = (id: string) => sheet.panels.find((p) => p.id === id)!.polygon
            .map((q) => closed.place(id, q).point);
        const lid = at('top-lid'), tuck = at('top-tuck'), dust = at('top-dust-1');
        // Lid spans the width on top; tuck hangs inside the back wall.
        expect(Math.max(...lid.map((v) => v.y)) - Math.min(...lid.map((v) => v.y))).toBeCloseTo(60.6, 1);
        expect(Math.min(...tuck.map((v) => v.y))).toBeGreaterThan(55);
        expect(Math.min(...dust.map((v) => v.z))).toBeGreaterThan(Math.min(...lid.map((v) => v.z)));
        // Auto-lock bottom: side + long flaps and hooks all land in one
        // plane at the base, hooks reaching past the middle to lock.
        const baseZ = Math.min(...at('bottom-back').map((v) => v.z));
        for (const id of ['bottom-back', 'bottom-front', 'bottom-side-1', 'bottom-side-2',
            'bottom-back-hook', 'bottom-front-hook', 'bottom-back-glue-tab', 'bottom-front-glue-tab']) {
            const zs = at(id).map((v) => v.z);
            expect(Math.max(...zs) - Math.min(...zs), id).toBeLessThan(0.01);
            expect(Math.abs(zs[0] - baseZ), id).toBeLessThan(0.01);
        }
        const hookYs = [...at('bottom-back-hook'), ...at('bottom-front-hook')].map((v) => v.y);
        expect(Math.min(...hookYs)).toBeLessThan(30.3);
        expect(Math.max(...hookYs)).toBeGreaterThan(30.3);
    });


    it('parametric DXFs at 0.6x and 1.5x: overall, creases, cuts, fields, bleed exact', { timeout: 60000 }, () => {
        // sess-1338815756 DXFs -10 (72.36x36.36x96.96, sheet
        // 229.94x174.75, glue 13) and -17 (180.9x90.9x242.4, sheet
        // 562.1x430.5, glue 19), white 350g t=0.5, bleed 3 both.
        // Flaps: tuck 13/25, dust 25/58, hook 11/27.5, lock 8/11,
        // tuck radius 7/13, dust radius 6/14, dust foot 6/9,
        // notch 4.046/5.46, tab inset 0.5/2.
        const cases = [
            {
                size: { length: 72.36, width: 36.36, depth: 96.96 },
                overall: { width: 229.94, height: 174.75 },
                flaps: { glue: 13, tuck: 13, dust: 25, autoHook: 11, lock: 8, tuckRadius: 7, dustRadius: 6, dustFoot: 6, autoRelief: 4.046, autoTabGap: 0.5 },
                creases: [
                    'M121.72 48.61 L194.08 48.61', 'M129.72 13 L186.08 13',
                    'M85.78 49.11 L120.655 49.11', 'M195.145 49.11 L229.94 49.11',
                    'M13 49.11 L13 145.37', 'M85.36 49.11 L85.36 145.37',
                    'M121.72 48.61 L121.72 145.37', 'M194.08 48.61 L194.08 145.37',
                    'M13.4 145.57 L84.96 145.57', 'M85.76 145.57 L121.32 145.57',
                    'M122.12 145.57 L193.68 145.57', 'M194.48 145.57 L229.94 145.57',
                    'M67.134 163.75 L80.894 149.99', 'M175.854 163.75 L189.614 149.99',
                ],
                cuts: ['129.22 0', '186.58 0', '122.22 12.25', '193.58 12.25',
                    '97.127 24.11', '117.22 24.11', '118.22 45.61', '85.66 43.11',
                    '88.66 40.11', '91.28 28.76', '0 52.593', '0 128.847', '16.027 174.75',
                    '42.18 174.75', '48.008 168.922', '49.18 163.75', '67.134 163.75',
                    '78.134 174.75', '80.717 149.813', '84.86 153.956', '92.377 163.75',
                    '103.14 163.75', '211.76 163.75'],
            },
            {
                size: { length: 180.9, width: 90.9, depth: 242.4 },
                overall: { width: 562.1, height: 430.5 },
                flaps: { glue: 19, tuck: 25, dust: 58, autoHook: 27.5, lock: 11, tuckRadius: 13, dustRadius: 14, dustFoot: 9, autoRelief: 5.46, autoTabGap: 2 },
                creases: [
                    'M290.8 115.15 L471.7 115.15', 'M301.8 25 L460.7 25',
                    'M200.32 115.65 L289.735 115.65', 'M472.765 115.65 L562.1 115.65',
                    'M19 115.65 L19 357.35', 'M199.9 115.65 L199.9 357.35',
                    'M290.8 115.15 L290.8 357.35', 'M471.7 115.15 L471.7 357.35',
                    'M19.4 357.55 L199.5 357.55', 'M200.3 357.55 L290.4 357.55',
                    'M291.2 357.55 L471.3 357.55', 'M472.1 357.55 L562.1 357.55',
                    'M154.404 403 L194.02 363.384', 'M426.204 403 L465.82 363.384',
                ],
                cuts: ['304.3 0', '458.2 0', '291.3 24.25', '471.2 24.25',
                    '224.956 57.65', '286.3 57.65', '287.3 112.15', '200.2 106.65',
                    '203.2 103.65', '211.315 68.501', '0 120.741', '0 333.081', '25.856 430.5',
                    '85.95 430.5', '108.278 408.172', '109.45 403', '154.404 403',
                    '181.904 430.5', '193.843 363.207', '197.9 367.264', '216.842 403',
                    '244.95 403', '516.65 403'],
            },
        ] as const;
        for (const { size, overall, flaps, creases, cuts } of cases) {
            const params = { ...fresh.params, ...size };
            const sheet = generateDieline(params);
            expect(sheet.overallSize, JSON.stringify(size)).toEqual(overall);
            expect(sheet.bleed).toBe(3);
            expect(sheet.dxfBleed).toBe(true);
            expect(sheet.bleedPath).toBeTruthy();
            expect(sheet.creasePaths).toHaveLength(14);
            expect(sheet.creasePaths).toEqual(expect.arrayContaining([...creases]));
            for (const pt of cuts) expect(sheet.cutPath, pt).toContain(pt);
            expect(sheet.cutPath + sheet.creasePaths.join(' ')).not.toMatch(/NaN|Infinity/);
            expect(resolveFlaps(params)).toMatchObject(flaps);
            const fields = flapFields(params);
            expect([fields.glue.value, fields.tuck.value, fields.dust.value, fields.autoHook.value, fields.bleed.value])
                .toEqual([flaps.glue, flaps.tuck, flaps.dust, flaps.autoHook, 3]);
            expect(pickBasicDimensions(sheet, 'outside', params).map((d) => d.valueMm))
                .toEqual([size.length, size.width, size.depth]);
            expect(buildOverallDimensionSpecs(sheet).map((d) => d.valueMm))
                .toEqual([overall.width, overall.height]);
            const tree = buildFoldTree(sheet.panels);
            for (const fold of [0, 1]) {
                expect([...panelMatrices(tree, fold).values()]
                    .every((m) => m.elements.every(Number.isFinite)), `fold ${fold}`).toBe(true);
            }
        }
        // Min/max clamps outside the measured widths; linear between.
        expect(backOpen106010Flaps(100, 20, 100)).toMatchObject(
            { glue: 13, tuck: 13, dust: 25, autoHook: 11, tuckRadius: 7, dustRadius: 6, autoRelief: 4.046, autoTabGap: 0.5 });
        expect(backOpen106010Flaps(400, 150, 400)).toMatchObject(
            { glue: 19, tuck: 25, dust: 58, autoHook: 27.5, lock: 11, tuckRadius: 13, dustRadius: 14, dustFoot: 9, autoRelief: 5.46, autoTabGap: 2 });
        expect(backOpen106010Flaps(100, 48.48, 200)).toMatchObject(
            { glue: 14.5, tuck: 14, dust: 31.5, autoHook: 14.5 });
        // Editing one flap keeps the other parametric defaults.
        const edited = generateDieline({ ...fresh.params, length: 180.9, width: 90.9, depth: 242.4, flapSizes: { standard: true, tuck: 20 } });
        expect(edited.overallSize).toEqual({ width: 562.1, height: 425.5 });
        expect(resolveFlaps({ ...fresh.params, length: 180.9, width: 90.9, depth: 242.4, flapSizes: { standard: true, tuck: 20 } }))
            .toMatchObject({ glue: 19, tuck: 20, dust: 58, autoHook: 27.5 });
    });

    it('custom size regenerates; SVG/DXF/PDF exports carry the sheet', { timeout: 30000 }, async () => {
        const custom = generateDieline({ ...fresh.params, length: 90, width: 50, depth: 140 });
        expect(custom.overallSize.width).toBeLessThan(377.9);
        const sheet = generateDieline(fresh.params);
        const svg = dielineToSvg(sheet);
        expect(svg).toContain('377.9');
        expect(svg).not.toMatch(/NaN|Infinity/);
        const dxf = dielineToDxf(sheet);
        expect(dxf).toContain('SECTION');
        expect(dxf).toContain('BLEED');
        expect(dxf).not.toMatch(/NaN|Infinity/);
        const pdf = await buildPrintPdf([{ result: sheet }], { title: '106010', params: fresh.params, material: 'white-350g' });
        expect(pdf.length).toBeGreaterThan(1000);
        expect(new TextDecoder().decode(pdf.slice(0, 4))).toBe('%PDF');
    });
});
