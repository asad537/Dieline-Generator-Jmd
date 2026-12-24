import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { flapMarks } from '../../components/editor/flapAnnotations';
import { pickBasicDimensions } from '../../components/editor/dielineAnnotations';
import type { BoxParams } from '../../types/design';
import { buildAssembly } from '../three/assembly';
import { catalogueMeasurement, isManufactureTemplate } from './catalogueMeasurements';
import { flapFields, flapGroups } from './flaps';
import { bounds } from './geometry';
import { generateDieline } from './index';
import readings from './reference/rigid-36201105.json';
import { svgPathToPolylines } from './svgPath';

/** Pacdora 36201105 DXF: sleeve drawer perfume 170x130x35, board 2, five sheets. */
const seed: BoxParams = {
    style: 'rigid-drawer', length: 170, width: 130, depth: 35, thickness: 2, unit: 'mm',
    construction: 'rigid', rigid: { boardThickness: 2, turnIn: 20, lidClearance: 1.5 },
};
const box = (over: Partial<BoxParams> = {}): BoxParams => ({ ...seed, rigidCoreProfile: 36201105, ...over });
const result = generateDieline(box());
const sheet = (part: string, r = result) => bounds(r.panels.filter((p) => p.part === part).map((p) => p.polygon));
const size = (part: string, r = result) => [Math.round(sheet(part, r).width * 10) / 10, Math.round(sheet(part, r).height * 10) / 10];
const pathBounds = (path: string) => bounds(svgPathToPolylines(path, { precise: true }).map((l) => l.pts));

describe('sleeve drawer perfume 36201105 DXF exact', () => {
    it('catalogue seed opens on the measured profile, manufacture size', () => {
        const fresh = catalogueMeasurement(seed, 'sleeve-drawer-perfume-box');
        expect(fresh?.material).toBe('wrap-paper');
        expect(fresh?.params.rigidCoreProfile).toBe(36201105);
        expect(isManufactureTemplate(box())).toBe(true);
        expect(result.parts).toEqual(['drawer', 'liner', 'sleeve', 'drawer-board', 'sleeve-board']);
        expect(result.sheetLabels).toHaveLength(5);
        expect(result.drawerOpensRight).toBe(true);
    });

    it('DXF fixture bounds: five parts, cuts/folds/bleeds layers', () => {
        const dxf = readFileSync('resources/js/fixtures/dielines/sleeve-drawer-perfume-36201105-170x130x35-greyboard-2mm-reference.dxf', 'utf8');
        const lines = dxf.split(/\r?\n/).map((l) => l.trim());
        const layerBounds: Record<string, [number, number, number, number]> = {};
        let layer = '';
        let inEntities = false;
        for (let i = 0; i + 1 < lines.length; i += 2) {
            const [code, value] = [lines[i], lines[i + 1]];
            if (code === '2' && value === 'ENTITIES') inEntities = true;
            if (!inEntities) continue;
            if (code === '0' && value === 'ENDSEC') break;
            if (code === '8') layer = value;
            if ((code === '10' || code === '11') && layer) {
                const x = Number(value), y = Number(lines[i + 3]);
                const b = layerBounds[layer] ?? [1e9, 1e9, -1e9, -1e9];
                b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y);
                b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y);
                layerBounds[layer] = b;
            }
        }
        // Overall DXF: cuts 322.3 wide, stacked parts to 1760.1; bleed +3 on paper parts only.
        expect(layerBounds.cuts.map((v) => Math.round(v * 10) / 10)).toEqual([30, 63, 352.3, 1760.1]);
        expect(layerBounds.bleeds[0]).toBe(27);
        expect(layerBounds.bleeds[2]).toBeCloseTo(355.3, 5);
        expect(layerBounds.folds[0]).toBe(35);
    });

    it('five sheet sizes edge-to-edge from the DXF', () => {
        expect(size('liner')).toEqual([165, 125]);
        expect(size('drawer')).toEqual([322.3, 282.3]);
        expect(size('sleeve')).toEqual([236.4, 375.8]);
        expect(size('drawer-board')).toEqual([240, 200]);
        expect(size('sleeve-board')).toEqual([234, 354]);
        expect(result.chipboard?.map((c) => [c.width, c.height])).toEqual([[240, 200], [173, 354], [41, 136]]);
    });

    it('recorded cut/fold/bleed paths per part, boards without bleed', () => {
        const sheets = (readings as Record<string, Record<string, { cut: string; folds: string; bleed: string }>>)['2'];
        const sizes: Record<string, [number, number]> = {
            'drawer-board': [240, 200], drawer: [322.3, 282.3], liner: [165, 125],
            'sleeve-board': [234, 354], sleeve: [236.4, 375.8],
        };
        for (const [part, [w, h]] of Object.entries(sizes)) {
            const cut = pathBounds(result.partPaths![part].cutPath);
            expect([Math.round(cut.width * 10) / 10, Math.round(cut.height * 10) / 10], part).toEqual([w, h]);
            expect(result.partPaths![part].creasePaths.length, part).toBe(sheets[part].folds ? sheets[part].folds.split(' ').length : 0);
        }
        expect(result.partPaths!['drawer-board'].bleedPath).toBe('');
        expect(result.partPaths!['sleeve-board'].bleedPath).toBe('');
        for (const part of ['drawer', 'liner', 'sleeve']) {
            const bleed = pathBounds(result.partPaths![part].bleedPath);
            expect([Math.round(bleed.width * 10) / 10, Math.round(bleed.height * 10) / 10], part)
                .toEqual([sizes[part][0] + 6, sizes[part][1] + 6]);
        }
        expect(result.bleed).toBe(3);
    });

    it('flap details with blue labels, edits regenerate', () => {
        expect(flapGroups(box()).map((g) => [g.key, g.label])).toEqual([
            ['glue', 'Sleeve glue tab'], ['tuck', 'Sleeve end flap'], ['dust', 'Drawer turn-in'], ['bleed', 'Bleed'],
        ]);
        const fields = flapFields(box());
        expect([fields.glue.value, fields.tuck.value, fields.dust.value, fields.bleed.value]).toEqual([20, 20, 33, 3]);
        const marks = flapMarks(result, box(), 'outside', null);
        expect(marks.map((m) => [m.key, m.text, m.reference])).toEqual([
            ['glue', '20', true], ['tuck', '20', true], ['dust', '33', true], ['bleed', '3', true],
        ]);
        const edited = generateDieline(box({ flapSizes: { glue: 12, tuck: 10, dust: 20 } }));
        expect(sheet('sleeve', edited).width).toBeCloseTo(228.4, 5);
        expect(sheet('sleeve', edited).height).toBeCloseTo(365.8, 5);
        expect(sheet('drawer', edited).height).toBeCloseTo(256.3, 5);
    });

    it('dimensions inside panels and thickness/custom regenerate', () => {
        expect(pickBasicDimensions(result, 'outside', box()).map((d) => Math.round(d.valueMm * 100) / 100))
            .toEqual([170, 130, 35]);
        const thick = generateDieline(box({ thickness: 3, rigid: { boardThickness: 3, turnIn: 20, lidClearance: 1.5 } }));
        expect(sheet('liner', thick).width).toBe(163);
        expect(sheet('sleeve-board', thick).width).toBe(237);
        const custom = generateDieline(box({ length: 150, width: 100, depth: 30 }));
        expect([sheet('drawer-board', custom).width, sheet('drawer-board', custom).height]).toEqual([210, 160]);
        expect(custom.panels.every((p) => p.polygon.length >= 2)).toBe(true);
    });

    it('3D closed inside sleeve, open slides drawer and liner out', () => {
        const closed = buildAssembly('rigid-drawer', result, 1, 2);
        const open = buildAssembly('rigid-drawer', result, 0, 2);
        expect(closed.map((p) => p.key)).toEqual(['sleeve', 'drawer', 'liner']);
        expect(open[0].position).toEqual(closed[0].position);
        // drawerOpensRight: the tray travels +X clear of the sleeve mouth.
        expect(open[1].position[0] - closed[1].position[0]).toBeGreaterThan(100);
        expect(open[2].position[0] - closed[2].position[0])
            .toBeCloseTo(open[1].position[0] - closed[1].position[0], 6);
        expect(open[1].position[1]).toBeCloseTo(closed[1].position[1], 6);
        expect(closed[1].result.panels.some((p) => p.id === 'sleeve-back')).toBe(false);
        expect(closed[0].result.panels.some((p) => p.id === 'sleeve-back')).toBe(true);
    });
});
