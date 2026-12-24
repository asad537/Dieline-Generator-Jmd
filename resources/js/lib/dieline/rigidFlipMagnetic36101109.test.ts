import { describe, expect, it } from 'vitest';
import { pickBasicDimensions } from '../../components/editor/dielineAnnotations';
import type { BoxParams } from '../../types/design';
import { buildAssembly } from '../three/assembly';
import { bounds } from './geometry';
import { boxKind, extractPart, flipMagneticSizes, generateDieline, isStyleSupported, withBoard } from './index';

/** Pacdora 36101109 DXF: 184x130x42.15 t2, 6 sheets (fixture in fixtures/dielines). */
const box = (over: Partial<BoxParams> = {}): BoxParams => ({
    style: 'rigid-flip-magnetic', length: 184, width: 130, depth: 40.15, thickness: 2, unit: 'mm',
    construction: 'rigid', rigid: { boardThickness: 2, turnIn: 30.3, lidDepth: 44.65, lidClearance: 1.5, magnet: true }, ...over,
});
const result = generateDieline(box());
const sheet = (part: string, r = result) => bounds(r.panels.filter((p) => p.part === part).map((p) => p.polygon));
const panel = (id: string, r = result) => r.panels.find((p) => p.id === id)!;

describe('flip-top magnetic perfume 36101109 DXF exact', () => {
    it('supported rigid, six sheets in Pacdora order', () => {
        expect(isStyleSupported('rigid-flip-magnetic')).toBe(true);
        expect(boxKind(box())).toBe('rigid');
        expect(result.parts).toEqual(['base-board', 'base', 'liner', 'lid-board', 'lid', 'lid-liner']);
        expect(result.sheetLabels?.map((l) => l.text)).toEqual([
            'Hard board paper of interior box', 'Outside - Wrapping paper of interior box', 'Inside - Wrapping paper of interior box',
            'Hard board paper of cover box', 'Outside - Wrapping paper of cover box', 'Inside - Wrapping paper of cover box']);
    });
    it('DXF sheet sizes edge-to-edge', () => {
        const s = flipMagneticSizes(box());
        expect(s.tray).toEqual({ length: 184, width: 130, height: 42.15 });
        expect(s.cover).toEqual({ length: 190, flap: 44.65, top: 135.5, spine: 47.65, bottom: 135.5 });
        expect([sheet('base-board').width, sheet('base-board').height]).toEqual([268.3, 214.3]);
        expect(sheet('base').width).toBeCloseTo(364.3, 0); expect(sheet('base').height).toBeCloseTo(310.3, 0);
        expect([sheet('liner').width, sheet('liner').height]).toEqual([179, 125]);
        expect(sheet('lid-board').width).toBeCloseTo(190, 6); expect(sheet('lid-board').height).toBeCloseTo(363.3, 6);
        expect(sheet('lid').width).toBeCloseTo(254.6, 1); expect(sheet('lid').height).toBeCloseTo(427.9, 1);
        expect(result.chipboard?.map((c) => [c.width, c.height])).toEqual([[268.3, 214.3], [190, 363.3]]);
    });
    it('flap details: front flap 44.65, turn-in 30.3, magnets DXF centres', () => {
        expect(bounds([panel('lid-flap').polygon]).height).toBeCloseTo(44.95, 1);
        expect(flipMagneticSizes(box()).magnetXs).toEqual([27.5, 92, 156.5]);
        expect(panel('base-board-front').holes).toHaveLength(3);
        expect(panel('lid-spine').parentId).toBe('lid-bottom');
        expect(panel('lid-flap').parentId).toBe('lid-top');
    });
    it('cut/crease/bleed, board no bleed, dimensions inside', () => {
        expect(result.cutPath.length).toBeGreaterThan(0);
        expect(result.creasePaths.length).toBeGreaterThan(0);
        expect(result.bleedPath.length).toBeGreaterThan(0);
        expect(extractPart(result, 'base-board').bleedPath).toBe('');
        expect(pickBasicDimensions(result, 'outside', box()).map((d) => Math.round(d.valueMm * 100) / 100)).toEqual([184, 130, 42.15]);
    });
    it('thickness/flap/turn-in/custom regenerate', () => {
        expect(flipMagneticSizes(box({ thickness: 3, rigid: { boardThickness: 3, turnIn: 30.3, lidDepth: 44.65, lidClearance: 1.5 } })).tray.height).toBe(43.15);
        expect(withBoard(box(), 3)).toMatchObject({ thickness: 3, rigid: { boardThickness: 3 } });
        const deep = generateDieline(box({ rigid: { boardThickness: 2, turnIn: 30.3, lidDepth: 30, lidClearance: 1.5 } }));
        expect(bounds([panel('lid-flap', deep).polygon]).height).toBeCloseTo(30.3, 1);
        expect(generateDieline(box({ length: 150, width: 100, depth: 35 })).panels.every((p) => p.polygon.length >= 3)).toBe(true);
    });
    it('3D closed flap down, open about spine', () => {
        const closed = buildAssembly('rigid-flip-magnetic', result, 1, 2);
        const open = buildAssembly('rigid-flip-magnetic', result, 0, 2);
        const lp = (pieces: typeof closed, id: string) => pieces.find((p) => p.key === 'lid')!.result.panels.find((p) => p.id === id)!;
        expect(lp(closed, 'lid-top').foldAngle).toBe(90);
        expect(lp(closed, 'lid-flap').foldAngle).toBe(90);
        expect(lp(open, 'lid-top').foldAngle).toBeLessThan(0);
        expect(bounds([lp(closed, 'lid-flap').polygon]).height).toBeCloseTo(44.95, 1);
    });
});
