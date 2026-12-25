import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { BoxParams, DesignPartKey } from '@/types/design';
import { flapMarks } from '../../components/editor/flapAnnotations';
import { buildOverallDimensionSpecs, pickBasicDimensions } from '../../components/editor/dielineAnnotations';
import { dielineToDxf } from '../export/dxf';
import { buildPrintPdf } from '../export/pdf';
import { dielineToSvg } from '../export/svg';
import { buildAssembly } from '../three/assembly';
import { pieceWorldBounds } from '../three/cameraFraming';
import { catalogueMeasurement, isManufactureTemplate } from './catalogueMeasurements';
import { flapFields, flapGroups } from './flaps';
import { bounds } from './geometry';
import { extractPart, generateDieline } from './index';
import { DRAWER_GIFT_36021001 } from './styles/drawer-gift-36021001';

/**
 * Pacdora 36021001 Drawer Gift Box. Evidence: the signed-in DXF downloaded
 * 2026-12-24 at the defaults 185 x 133 x 100 mm on 2 mm board, kept as
 * fixtures/dielines/drawer-gift-36021001-185x133x100-board-2mm-reference.dxf
 * (six pieces: drawer board, drawer front board, case board, case end
 * board, drawer wrap, case wrap). Other sizes, boards and flap edits
 * follow the same formulas but are not Pacdora-measured.
 */
const slug = 'drawer-gift-box-36021001';
const seed: BoxParams = {
    style: 'drawer-gift-36021001', length: 185, width: 133, depth: 100, thickness: 2,
    unit: 'mm', construction: 'rigid', rigid: { boardThickness: 2, turnIn: 25, lidClearance: 2 },
};
const preset = catalogueMeasurement(seed, slug)!;
const params = preset.params;
const sheet = generateDieline(params);

const partSize = (part: DesignPartKey) => {
    const b = bounds(sheet.panels.filter((p) => p.part === part).map((p) => p.polygon));
    return [b.width, b.height];
};

/** Split the reference DXF into its six pieces (stacked bands, top first). */
function referencePieces(): string[] {
    const text = readFileSync(
        new URL('../../fixtures/dielines/drawer-gift-36021001-185x133x100-board-2mm-reference.dxf', import.meta.url),
        'utf8',
    );
    const lines = text.split(/\r?\n/);
    type Ent = { lines: string[]; ys: number[] };
    const ents: Ent[] = [];
    let inEntities = false;
    let cur: Ent | null = null;
    for (let i = 0; i + 1 < lines.length; i += 2) {
        const code = lines[i].trim();
        const value = lines[i + 1].trim();
        if (code === '2' && value === 'ENTITIES') inEntities = true;
        if (!inEntities) continue;
        if (code === '0') {
            if (value === 'ENDSEC') break;
            cur = { lines: [], ys: [] };
            ents.push(cur);
        }
        if (!cur) continue;
        cur.lines.push(code, value);
        if (code === '20' || code === '21') cur.ys.push(Number(value));
    }
    // Bands by overlapping height intervals: pieces sit ~87 mm apart,
    // entities inside a piece chain together. Highest first (DXF y is up).
    const sorted = [...ents].sort((a, b) => Math.min(...a.ys) - Math.min(...b.ys));
    const bands: Ent[][] = [];
    let bandMax = -Infinity;
    for (const ent of sorted) {
        if (!bands.length || Math.min(...ent.ys) > bandMax + 60) {
            bands.push([]);
            bandMax = -Infinity;
        }
        bands[bands.length - 1].push(ent);
        bandMax = Math.max(bandMax, Math.max(...ent.ys));
    }
    return bands.reverse()
        .map((band) => ['0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES', ...band.flatMap((e) => e.lines), '0', 'ENDSEC', '0', 'EOF', ''].join('\n'));
}

describe('36021001 Drawer Gift Box', () => {
    it('fresh catalogue selection gets the standard preset; edited seeds bypass it', { timeout: 120_000 }, () => {
        expect(preset.material).toBe('wrap-paper');
        expect(params.flapSizes).toEqual({ standard: true });
        expect(isManufactureTemplate(params)).toBe(true);
        expect(catalogueMeasurement({ ...seed, length: 190 }, slug)).toBeUndefined();
        expect(catalogueMeasurement({ ...seed, flapSizes: { drawerGiftGlue: 18 } }, slug)).toBeUndefined();
    });

    it('six pieces at the DXF cut sizes, stacked in DXF order', { timeout: 120_000 }, () => {
        expect(sheet.parts).toEqual(DRAWER_GIFT_36021001.parts);
        expect(sheet.combinedSheet).toBe(true);
        DRAWER_GIFT_36021001.parts.forEach((part, i) => {
            const [w, h] = partSize(part);
            expect(w, part).toBeCloseTo(DRAWER_GIFT_36021001.partSizes[i][0], 3);
            expect(h, part).toBeCloseTo(DRAWER_GIFT_36021001.partSizes[i][1], 3);
        });
        expect(sheet.editorStack?.map((s) => s.part)).toEqual(DRAWER_GIFT_36021001.parts);
        expect(sheet.chipboard?.map((c) => [c.part, c.width, c.height])).toEqual([
            ['case-board', 155, 490],
            ['case-end-board', 106, 139],
            ['drawer-board', 185, 466],
            ['drawer-front-board', 100, 133],
        ]);
    });

    it('every piece matches the Pacdora DXF cut, crease and bleed edge to edge', async () => {
        const comparator = '../../../../scripts/compare-dieline-dxf.mjs';
        const { compareDielineDxf } = await import(comparator);
        const reference = referencePieces();
        expect(reference).toHaveLength(6);
        DRAWER_GIFT_36021001.parts.forEach((part, i) => {
            const local = dielineToDxf(extractPart(sheet, part));
            const report = compareDielineDxf(reference[i], local, 0.02);
            for (const [layer, result] of Object.entries(report.layers) as [string, { status: string }][]) {
                expect(['sampled match', 'absent in both; not checked'], `${part} ${layer}: ${JSON.stringify(result)}`)
                    .toContain(result.status);
            }
        });
    });

    it('board pieces carry no bleed; wraps carry the 3 mm bleed', { timeout: 120_000 }, () => {
        for (const part of DRAWER_GIFT_36021001.parts) {
            const dxf = dielineToDxf(extractPart(sheet, part));
            expect(dxf.includes('BLEED'), part).toBe(part === 'case' || part === 'drawer');
            expect(dxf).toContain('CUT');
        }
        expect(sheet.bleed).toBe(3);
        expect(sheet.dxfBleed).toBe(true);
    });

    it('Details fields default to the DXF values and every edit moves the dieline', { timeout: 120_000 }, () => {
        expect(flapGroups(params).map((g) => g.label)).toEqual(['End cover flap', 'Glue flap', 'Case depth', 'Bleed']);
        const fields = Object.fromEntries(Object.entries(flapFields(params)).map(([k, f]) => [k, f.value]));
        expect(fields).toMatchObject({
            drawerGiftEndFlap: 99.6, drawerGiftSideFlap: 15, drawerGiftGlue: 20, drawerGiftCaseDepth: 155, bleed: 3,
        });
        const edited = (flapSizes: BoxParams['flapSizes']) => generateDieline({ ...params, flapSizes });
        const sizeOf = (result: typeof sheet, part: DesignPartKey) => {
            const b = bounds(result.panels.filter((p) => p.part === part).map((p) => p.polygon));
            return [b.width, b.height];
        };
        // End cover flap +10 widens both wraps by 10.
        expect(sizeOf(edited({ drawerGiftEndFlap: 109.6 }), 'case')[0]).toBeCloseTo(293.7, 3);
        expect(sizeOf(edited({ drawerGiftEndFlap: 109.6 }), 'drawer')[0]).toBeCloseTo(317.7, 3);
        // Glue flap +5 widens both wraps by 5.
        expect(sizeOf(edited({ drawerGiftGlue: 25 }), 'case')[0]).toBeCloseTo(288.7, 3);
        expect(sizeOf(edited({ drawerGiftGlue: 25 }), 'drawer')[0]).toBeCloseTo(312.7, 3);
        // Case depth drives the case tube and its wrap only.
        expect(sizeOf(edited({ drawerGiftCaseDepth: 140 }), 'case-board')[0]).toBeCloseTo(140, 3);
        expect(sizeOf(edited({ drawerGiftCaseDepth: 140 }), 'case')[0]).toBeCloseTo(268.7, 3);
        expect(sizeOf(edited({ drawerGiftCaseDepth: 140 }), 'drawer-board')[0]).toBeCloseTo(185, 3);
        // Side flap widens the side flaps themselves (wrap outline unchanged
        // while the end flap is wider, so check the panel).
        const sideWidth = (result: typeof sheet) => bounds([result.panels.find((p) => p.id === 'case-side-flap-1')!.polygon]).width;
        expect(sideWidth(sheet)).toBeCloseTo(15, 3);
        expect(sideWidth(edited({ drawerGiftSideFlap: 20 }))).toBeCloseTo(20, 3);
        // Bleed changes the bleed path only.
        expect(edited({ bleed: 5 }).bleedPath).not.toBe(sheet.bleedPath);
        expect(edited({ bleed: 5 }).cutPath).toBe(sheet.cutPath);
    });

    it('blue flap labels sit on the pieces for every Details field', { timeout: 120_000 }, () => {
        const marks = flapMarks(sheet, params, 'outside', null);
        const byKey = Object.fromEntries(marks.map((m) => [m.key, m]));
        expect(byKey.drawerGiftEndFlap?.text).toBe('99.6');
        expect(byKey.drawerGiftSideFlap?.text).toBe('15');
        expect(byKey.drawerGiftGlue?.text).toBe('20');
        expect(byKey.drawerGiftCaseDepth?.text).toBe('155');
        expect(byKey.bleed?.text).toBe('3');
        for (const mark of marks) expect(mark.reference).toBe(true);
    });

    it('inside dimension lines carry L/W/D and overall arrows carry every piece', { timeout: 120_000 }, () => {
        const dims = pickBasicDimensions(sheet, 'outside', params);
        expect(dims.map((d) => d.valueMm).sort((a, b) => a - b)).toEqual([100, 133, 185]);
        const custom = generateDieline({ ...params, length: 200, width: 150, depth: 80 });
        expect(pickBasicDimensions(custom, 'outside', { ...params, length: 200, width: 150, depth: 80 })
            .map((d) => d.valueMm).sort((a, b) => a - b)).toEqual([80, 150, 200]);
        const overall = buildOverallDimensionSpecs(sheet);
        expect(overall.map((s) => Math.round(s.valueMm * 10) / 10)).toEqual(expect.arrayContaining([185, 466, 100, 133, 155, 490, 106, 139, 307.7, 492.8, 283.7, 516.8]));
    });

    it('board thickness is editable and moves the finger joints and case fit', { timeout: 120_000 }, () => {
        const thinner = generateDieline({ ...params, thickness: 1.5, rigid: { boardThickness: 1.5, turnIn: 25, lidClearance: 2 } });
        const thicker = generateDieline({ ...params, thickness: 3, rigid: { boardThickness: 3, turnIn: 25, lidClearance: 2 } });
        const sizeOf = (result: typeof sheet, part: DesignPartKey) => {
            const b = bounds(result.panels.filter((p) => p.part === part).map((p) => p.polygon));
            return [b.width, b.height];
        };
        // Case panels are size + 2 x board + clearance: 105/138 at 1.5, 108/141 at 3.
        expect(sizeOf(thinner, 'case-end-board')).toEqual([105, 138]);
        expect(sizeOf(thicker, 'case-end-board')).toEqual([108, 141]);
        expect(sizeOf(thinner, 'case-board')[1]).toBeCloseTo(486, 3);
        expect(sizeOf(thicker, 'case-board')[1]).toBeCloseTo(498, 3);
        // Drawer tube itself is the ordered size at any board.
        expect(sizeOf(thinner, 'drawer-board')).toEqual([185, 466]);
        expect(sizeOf(thicker, 'drawer-front-board')).toEqual([100, 133]);
    });

    it('custom sizes regenerate every piece', { timeout: 120_000 }, () => {
        const custom = generateDieline({ ...params, length: 200, width: 150, depth: 80 });
        const sizeOf = (part: DesignPartKey) => {
            const b = bounds(custom.panels.filter((p) => p.part === part).map((p) => p.polygon));
            return [b.width, b.height];
        };
        expect(sizeOf('drawer-board')).toEqual([200, 460]);
        expect(sizeOf('drawer-front-board')).toEqual([80, 150]);
        expect(sizeOf('case-board')).toEqual([170, 484]);
        expect(sizeOf('case-end-board')).toEqual([86, 156]);
    });

    it('3D: case stands still, drawer slides out of it', { timeout: 120_000 }, () => {
        const closed = buildAssembly(params.style, sheet, 1, 2);
        const half = buildAssembly(params.style, sheet, 0.5, 2);
        const open = buildAssembly(params.style, sheet, 0, 2);
        // Only the wraps are drawn; the boards lie inside them (their finger
        // teeth striped through the wrap at the seam corner).
        expect(closed.map((piece) => piece.key).sort()).toEqual(['case', 'drawer']);
        const box = (assembly: typeof closed, key: string) => pieceWorldBounds(assembly.find((piece) => piece.key === key)!);
        for (const key of ['case']) {
            expect(box(open, key)).toEqual(box(closed, key));
        }
        const drawerClosed = box(closed, 'drawer');
        const drawerHalf = box(half, 'drawer');
        const drawerOpen = box(open, 'drawer');
        // Slides straight out along -X. Pacdora live: mid-slider it is
        // already slid out; it slides back in only near the closed end.
        expect(drawerHalf.min.x).toBeCloseTo(drawerOpen.min.x, 3);
        expect(drawerHalf.min.x).toBeLessThan(drawerClosed.min.x);
        const drawerSliding = box(buildAssembly(params.style, sheet, 0.85, 2), 'drawer');
        expect(drawerSliding.min.x).toBeGreaterThan(drawerOpen.min.x);
        expect(drawerSliding.min.x).toBeLessThan(drawerClosed.min.x);
        expect(drawerOpen.min.y).toBeCloseTo(drawerClosed.min.y, 3);
        expect(drawerOpen.min.z).toBeCloseTo(drawerClosed.min.z, 3);
        // Closed: drawer cross-section inside the case, front standing proud
        // of the case mouth; open: mostly clear of the case.
        const caseBoard = box(closed, 'case');
        expect(drawerClosed.min.y).toBeGreaterThan(caseBoard.min.y);
        expect(drawerClosed.max.y).toBeLessThan(caseBoard.max.y);
        expect(drawerClosed.min.z).toBeGreaterThan(caseBoard.min.z);
        expect(drawerClosed.max.z).toBeLessThan(caseBoard.max.z);
        expect(drawerClosed.min.x).toBeLessThan(caseBoard.min.x);
        expect(drawerClosed.max.x).toBeLessThan(caseBoard.max.x);
        expect(drawerOpen.max.x).toBeLessThan(caseBoard.min.x + 60);
        // Assembled height is the ordered depth plus the case fit.
        expect(caseBoard.max.y - caseBoard.min.y).toBeCloseTo(106.6, 1);
        expect(caseBoard.max.z - caseBoard.min.z).toBeCloseTo(139.6, 1);
    });

    it('exports SVG, DXF and PDF for the sheet and each piece', async () => {
        const svg = dielineToSvg(sheet, { params });
        expect(svg).toContain(sheet.cutPath);
        const dxf = dielineToDxf(sheet);
        expect(dxf).toContain('CUT');
        expect(dxf).toContain('FOLD');
        expect(dxf).toContain('BLEED');
        const bytes = await buildPrintPdf([{ name: 'Outside', result: sheet, artwork: null }], { title: 'Drawer Gift Box', params });
        expect(new TextDecoder('latin1').decode(bytes.slice(0, 5))).toBe('%PDF-');
    });
});
