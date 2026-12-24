import { describe, expect, it } from 'vitest';
import type { BoxParams, BoxStyle } from '../../types/design';
import { buildFoldTree, styleOrientation } from '../three/foldTree';
import { foldedBounds } from '../three/foldShape';
import { area, distance, generateDieline, mergeSegments, SUPPORTED_STYLES, union, type Segment } from './index';

/** Same defaults as database/seeders/ProductSeeder.php. */
const DEFAULTS: Record<string, BoxParams> = {
    mailer: { style: 'mailer', length: 220, width: 160, depth: 70, thickness: 1.5, unit: 'mm', construction: 'corrugated' },
    'reverse-tuck': { style: 'reverse-tuck', length: 100, width: 60, depth: 140, thickness: 0.4, unit: 'mm', construction: 'folding' },
    'straight-tuck': { style: 'straight-tuck', length: 100, width: 60, depth: 140, thickness: 0.4, unit: 'mm', construction: 'folding' },
    burger: { style: 'burger', length: 115, width: 115, depth: 85, thickness: 0.4, unit: 'mm', construction: 'folding' },
    tray: { style: 'tray', length: 180, width: 120, depth: 45, thickness: 0.5, unit: 'mm', construction: 'folding' },
    sleeve: { style: 'sleeve', length: 150, width: 100, depth: 40, thickness: 0.35, unit: 'mm', construction: 'folding' },
};

function pathToSegments(d: string): Segment[] {
    const segs: Segment[] = [];
    for (const sub of d.split('M').filter((s) => s.trim())) {
        const closed = sub.includes('Z');
        const nums = sub.replace(/[LZ]/g, ' ').trim().split(/\s+/).map(Number);
        const pts = [];
        for (let i = 0; i < nums.length; i += 2) pts.push({ x: nums[i], y: nums[i + 1] });
        if (closed) pts.push(pts[0]);
        for (let i = 0; i < pts.length - 1; i++) segs.push({ a: pts[i], b: pts[i + 1] });
    }
    return segs;
}

const length = (segs: Segment[]) => segs.reduce((s, x) => s + distance(x.a, x.b), 0);

it('supports the original styles, the 15 added ones (styles-extra.test.ts) and the corrugated / folding extras', () => {
    expect([...SUPPORTED_STYLES].sort()).toEqual([
        'auto-bottom',
        'barbie-gift',
        'burger',
        'buttonhole-ampoule',
        'cake-bag',
        'cake-gable',
        'carry-handle',
        'cord-gable',
        'cube',
        'display',
        'double-ears-lid-base',
        'double-snap-lock',
        'drawer',
        'envelope',
        'fefco-0217',
        'fefco-0300',
        'fefco-0331',
        'fefco-0409',
        'fish-hang',
        'five-panel-folder',
        'flip-cover-151070',
        'flip-top',
        'flip-top-easy',
        'flip-top-gift',
        'flip-top-insert',
        'flip-top-rectangle-150083',
        'flip-top-renovate',
        'flower-lid-base',
        'folder',
        'four-corner-tray',
        'four-sided-corner-flip-top',
        'full-overlap',
        'gable',
        'gift-sleeve',
        'half-slotted',
        'hanging-display',
        'hex-lid-base',
        'hexagon-tuck-variation',
        'hinged-lid-tray',
        'hook-window',
        'house-gift',
        'insert',
        'insert-covered',
        'divider-folds',
        'insert-divider',
        'insert-support',
        'insert-tuck',
        'inserts-dividers',
        'lid-base',
        'lock-lid-base',
        'macaron',
        'mailer',
        'octagon-flip-top',
        'pillow',
        'polygon',
        'popcorn',
        'reverse-tuck',
        'rigid-book',
        'rigid-double-door',
        'rigid-double-door-open',
        'rigid-drawer',
        'rigid-lid-base',
        'rigid-magnetic',
        'rigid-magnetic-gift',
        'rigid-open-gift',
        'rigid-shoulder',
        'rigid-tube',
        'roll-lid-base',
        'rsc',
        'seal-end',
        'self-lock-tray',
        'shopping-bag',
        'sleeve',
        'square-mailer',
        'straight-tuck',
        'tray',
        'tray-handles',
        'tree-holiday',
        'tuck-auto-lock-bottom',
        'tuck-bottom-buckles',
        'tuck-lid',
        'tuck-lid-110090',
        'tuck-roof-type',
        'tuck-round-lock',
        'tuck-tongue-inserts',
        'tuck-top-display',
    ]);
});

describe.each(Object.keys(DEFAULTS))('%s', (style) => {
    const params = DEFAULTS[style];
    const result = generateDieline(params);

    it('has a single root and every other panel hangs off a hinge', () => {
        const ids = new Set(result.panels.map((p) => p.id));
        expect(ids.size).toBe(result.panels.length);
        expect(result.panels.filter((p) => !p.parentId)).toHaveLength(1);
        for (const p of result.panels) {
            if (p.parentId) {
                expect(ids.has(p.parentId), p.id).toBe(true);
                expect(p.hinge, p.id).toBeDefined();
            }
        }
        const roots = buildFoldTree(result.panels);
        const count = (n: (typeof roots)[number]): number => 1 + n.children.reduce((s, c) => s + count(c), 0);
        expect(count(roots[0])).toBe(result.panels.length);
    });

    it('panels never overlap on the sheet', () => {
        const total = result.panels.reduce((s, p) => s + area(p.polygon), 0);
        const merged = union(result.panels.map((p) => p.polygon)).reduce((s, p) => s + area(p), 0);
        expect(merged).toBeCloseTo(total, 0);
    });

    it('never cuts along a crease', () => {
        const cuts = pathToSegments(result.cutPath);
        for (const p of result.panels) {
            if (!p.hinge) continue;
            expect(length(mergeSegments(cuts, [p.hinge])), p.id).toBeCloseTo(length(mergeSegments(cuts)), 3);
        }
    });

    it('folds into a box of the requested inside size', () => {
        const box = foldedBounds(result.panels, 1, styleOrientation(params.style as BoxStyle));
        const size = [box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z].sort((a, b) => a - b);
        const wanted = [params.length, params.width, params.depth].sort((a, b) => a - b);
        if (result.foldPlane === 'center') {
            expect(result.sizes?.inner).toEqual({ length: params.length, width: params.width, depth: params.depth });
            // Centerline bounds include double-wall pockets / dust-flap clearance offsets.
            const tolerance = 11 * params.thickness + 1;
            size.forEach((s, i) => {
                expect(s).toBeGreaterThanOrEqual(wanted[i] - 0.01);
                expect(s).toBeLessThanOrEqual(wanted[i] + tolerance);
            });
            return;
        }
        // Burger clamshell walls flare slightly outward and its lid is a board thickness bigger.
        const tolerance = params.style === 'burger' ? 16 : 2 * params.thickness + 0.01;
        size.forEach((s, i) => {
            expect(s).toBeGreaterThanOrEqual(wanted[i] - 0.01);
            expect(s).toBeLessThanOrEqual(wanted[i] + tolerance);
        });
    });

    it('stands upright: depth is the height', () => {
        const box = foldedBounds(result.panels, 1, styleOrientation(params.style as BoxStyle));
        const extra = result.foldPlane === 'center' ? 2.5 * params.thickness + 0.5 : params.thickness + 0.01;
        expect(box.max.y - box.min.y).toBeGreaterThanOrEqual(params.depth - 0.01);
        expect(box.max.y - box.min.y).toBeLessThanOrEqual(params.depth + extra);
    });

    it('matches the snapshot', () => {
        expect(result).toMatchSnapshot();
    });
});
