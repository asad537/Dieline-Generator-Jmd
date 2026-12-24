import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pickerMaterialGroups } from '@/components/editor/pickerMaterialGroups';
import { pickBasicDimensions } from '@/components/editor/dielineAnnotations';
import { flapMarks } from '@/components/editor/flapAnnotations';
import snapshot from '@/fixtures/dielines/catalogue-local-20261221.json';
import { registerMaterials, thicknessRange, type RegisteredMaterial } from '../three/materials';
registerMaterials(snapshot.materials.map((m) => ({ ...m, label: m.slug, outside: '#ffffff', inside: '#ffffff', roughness: .8, bumpScale: 0 })) as RegisteredMaterial[]);
import type { BoxParams } from '@/types/design';
import { buildAssembly } from '../three/assembly';
import { pieceWorldBounds } from '../three/cameraFraming';
import { dielineToDxf } from '../export/dxf';
import { buildPrintPdf } from '../export/pdf';
import { dielineToSvg } from '../export/svg';
import { catalogueMeasurement, isManufactureTemplate } from './catalogueMeasurements';
import { resolveFlaps } from './flaps';
import { generateDieline, newBoxParams } from './index';
import { svgPathToPolylines } from './svgPath';

/**
 * Pacdora 188260 square box with lid, 120 x 120 x 161 mm on white-350g (t=0.5),
 * built from the Pacdora DXF fixture below (cut bounds 374.5 x 635.75, bleed 3).
 * Only this size/stock is DXF-verified; the stock list, thickness range and flap
 * bounds are local and unverified against Pacdora.
 */
const slug = 'square-box-with-lid';
const seed: BoxParams = { style: 'square-lid-base', length: 120, width: 120, depth: 161, thickness: 0.5, unit: 'mm', construction: 'folding' };
const initial = catalogueMeasurement(seed, slug)!;
const fresh = newBoxParams(initial.params);
const sheet = generateDieline(fresh);

describe('188260 square box with lid (DXF fixture)', () => {
    it('fresh preset is 120x120x161 white-350g on one sheet at DXF overall size', { timeout: 120_000 }, () => {
        expect(initial.material).toBe('white-350g');
        expect(fresh).toMatchObject({ style: 'square-lid-base', length: 120, width: 120, depth: 161, thickness: 0.5 });
        expect(isManufactureTemplate(fresh, 'white-350g')).toBe(true);
        expect(sheet.parts).toBeUndefined();
        expect(sheet.overallSize.width).toBeCloseTo(374.5, 3);
        expect(sheet.overallSize.height).toBeCloseTo(635.75, 3);
        expect(sheet.sizes?.knife).toEqual({ length: 120, width: 120, depth: 161 });
        expect(sheet.bleed).toBe(3);
        expect(sheet.dxfBleed).toBe(true);
        expect(sheet.bleedPath.length).toBeGreaterThan(0);
        expect(sheet.safePath.length).toBeGreaterThan(0);
        const ids = sheet.panels.map((p) => p.id);
        expect(ids).toHaveLength(25);
        for (const id of ['base', 'back', 'front', 'lid', 'tuck',
            'side-back-left', 'side-front-left', 'side-back-right', 'side-front-right',
            'dust-back-left', 'dust-back-right', 'dust-front-left', 'dust-front-right',
            'divider-back', 'divider-front', 'divider-back-glue', 'divider-front-glue',
            'lining-back', 'lining-front',
            'gusset-left', 'gusset-left-back', 'gusset-left-front',
            'gusset-right', 'gusset-right-back', 'gusset-right-front']) {
            expect(ids, id).toContain(id);
        }
        // Every panel but the base hangs on a crease hinge.
        expect(sheet.panels.filter((p) => p.hinge)).toHaveLength(24);
    });

    it('generator matches the DXF fixture point by point (cut, arc and fold)', { timeout: 120_000 }, () => {
        // DXF sheet -> generator sheet: x - 30, 698.75 - y (cut bounds 374.5 x 635.75).
        const text = readFileSync(new URL('../../fixtures/dielines/square-lid-188260-120x120x161-white-350g-0.5mm-reference.dxf', import.meta.url), 'utf8');
        const lines = text.split(/\r?\n/);
        type Ent = { type: string; layer: string; v: Record<string, number[]> };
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
                cur = { type: value, layer: '', v: {} };
                ents.push(cur);
                continue;
            }
            if (!cur) continue;
            if (code === '8') cur.layer = value;
            else (cur.v[code] ??= []).push(Number(value));
        }
        const map = (x: number, y: number) => ({ x: x - 30, y: 698.75 - y });
        const distToSeg = (p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) => {
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
            return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
        };
        const distToPaths = (p: { x: number; y: number }, paths: { pts: { x: number; y: number }[]; closed?: boolean }[]) =>
            Math.min(...paths.flatMap(({ pts, closed }) => [...pts.slice(1).map((b, i) => distToSeg(p, pts[i], b)),
                ...(closed && pts.length > 2 ? [distToSeg(p, pts[pts.length - 1], pts[0])] : [])]));
        const cutPaths = svgPathToPolylines(sheet.cutPath, { precise: true });
        const creasePaths = sheet.creasePaths.flatMap((d) => svgPathToPolylines(d, { precise: true }));
        let checked = 0;
        for (const e of ents) {
            if (e.layer === 'cuts' && e.type === 'LINE') {
                const a = map(e.v['10'][0], e.v['20'][0]);
                const b = map(e.v['11'][0], e.v['21'][0]);
                for (const p of [a, b, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }]) {
                    expect(distToPaths(p, cutPaths), `cut ${JSON.stringify(p)}`).toBeLessThan(0.06);
                    checked++;
                }
            } else if (e.layer === 'cuts' && e.type === 'ARC') {
                const [cx, cy, r] = [e.v['10'][0], e.v['20'][0], e.v['40'][0]];
                const a0 = e.v['50'][0];
                let a1 = e.v['51'][0];
                if (a1 < a0) a1 += 360;
                for (let i = 0; i <= 4; i++) {
                    const rad = ((a0 + (a1 - a0) * i / 4) * Math.PI) / 180;
                    const p = map(cx + r * Math.cos(rad), cy + r * Math.sin(rad));
                    expect(distToPaths(p, cutPaths), `arc ${JSON.stringify(p)}`).toBeLessThan(0.12);
                    checked++;
                }
            } else if (e.layer === 'folds' && e.type === 'LINE') {
                const a = map(e.v['10'][0], e.v['20'][0]);
                const b = map(e.v['11'][0], e.v['21'][0]);
                if (Math.hypot(a.x - b.x, a.y - b.y) < 0.01) continue;
                for (const p of [a, b, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }]) {
                    expect(distToPaths(p, creasePaths), `fold ${JSON.stringify(p)}`).toBeLessThan(0.06);
                    checked++;
                }
            }
        }
        expect(checked).toBeGreaterThan(300);
        // Reverse: no spurious cut/crease of ours away from the DXF lines.
        const dxfSegs = (layer: string) => ents.filter((e) => e.layer === layer).flatMap((e) => {
            if (e.type === 'LINE') return [[map(e.v['10'][0], e.v['20'][0]), map(e.v['11'][0], e.v['21'][0])]];
            if (e.type !== 'ARC') return [];
            const [cx, cy, r] = [e.v['10'][0], e.v['20'][0], e.v['40'][0]];
            const a0 = e.v['50'][0];
                let a1 = e.v['51'][0];
            if (a1 < a0) a1 += 360;
            const pts = Array.from({ length: 17 }, (_, i) => {
                const rad = ((a0 + (a1 - a0) * i / 16) * Math.PI) / 180;
                return map(cx + r * Math.cos(rad), cy + r * Math.sin(rad));
            });
            return pts.slice(1).map((b, i) => [pts[i], b]);
        });
        const sample = (paths: { pts: { x: number; y: number }[]; closed?: boolean }[]) => paths.flatMap(({ pts, closed }) => {
            const ring = closed && pts.length > 2 ? [...pts, pts[0]] : pts;
            return ring.slice(1).flatMap((b, i) => {
                const a = ring[i];
                const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 5));
                return Array.from({ length: n + 1 }, (_, k) => ({ x: a.x + (b.x - a.x) * k / n, y: a.y + (b.y - a.y) * k / n }));
            });
        });
        for (const [paths, layer] of [[cutPaths, 'cuts'], [creasePaths, 'folds']] as const) {
            const segs = dxfSegs(layer);
            for (const p of sample(paths)) {
                const d = Math.min(...segs.map(([a, b]) => distToSeg(p, a, b)));
                expect(d, `${layer} reverse ${JSON.stringify(p)}`).toBeLessThan(0.12);
            }
        }
    });

    it('materials: paperboard enabled, white-400g/kraft-120g/corrugated greyed (unverified list)', { timeout: 120_000 }, () => {
        const items = pickerMaterialGroups(fresh).flatMap((g) => g.items);
        const disabled = items.filter((i) => i.disabled).map((i) => i.value);
        expect(disabled).toContain('white-400g');
        expect(disabled).toContain('kraft-120g');
        const corrugated = items.filter((i) => i.value.startsWith('corrugated-'));
        expect(corrugated.length).toBeGreaterThan(0);
        expect(corrugated.every((i) => i.disabled)).toBe(true);
        const enabled = items.filter((i) => !i.disabled).map((i) => i.value).sort();
        expect(enabled).toEqual([
            'art-200g', 'art-350g', 'art-custom',
            'kraft-190g', 'kraft-250g', 'kraft-350g', 'kraft-custom',
            'white-210g', 'white-250g', 'white-300g', 'white-350g', 'white-custom',
        ].sort());
    });

    it('thickness editable 0.1-0.5; every grade/thickness regenerates cut+crease+bleed', { timeout: 120_000 }, () => {
        for (const material of ['white-350g', 'white-custom', 'kraft-custom', 'art-custom']) {
            expect(thicknessRange(fresh, material), material).toEqual({ min: 0.1, max: 0.5, fixed: false });
        }
        const seen = new Set<string>();
        for (const t of [0.27, 0.35, 0.42, 0.5, 0.26, 0.33, 0.46, 0.2, 0.32, 0.1, 0.3]) {
            const result = generateDieline({ ...fresh, thickness: t });
            expect(seen.has(result.cutPath), `t=${t}`).toBe(false);
            seen.add(result.cutPath);
            expect(result.creasePaths.length).toBeGreaterThanOrEqual(20); // collinear creases merge
            expect(result.bleedPath.length).toBeGreaterThan(0);
            // Thinner board: wider half sides, taller front wall, so the sheet grows.
            if (t < 0.5) {
                expect(result.overallSize.width, `t=${t}`).toBeGreaterThan(sheet.overallSize.width);
                expect(result.overallSize.height, `t=${t}`).toBeGreaterThan(sheet.overallSize.height);
            }
        }
    });

    it('flap defaults from the DXF; every Details field changes the dieline, with blue labels', { timeout: 120_000 }, () => {
        expect(resolveFlaps(fresh)).toMatchObject({ glue: 16, tuck: 14.25, dust: 60, bleed: 3 });
        for (const flapSizes of [{ glue: 24 }, { tuck: 22 }, { dust: 45 }]) {
            const changed = generateDieline({ ...fresh, flapSizes: { ...fresh.flapSizes, ...flapSizes } });
            expect(changed.cutPath, JSON.stringify(flapSizes)).not.toBe(sheet.cutPath);
        }
        const bled = generateDieline({ ...fresh, flapSizes: { ...fresh.flapSizes, bleed: 5 } });
        expect(bled.bleedPath).not.toBe(sheet.bleedPath);
        expect(bled.cutPath).toBe(sheet.cutPath);

        const marks = flapMarks(sheet, fresh, 'outside', null);
        expect(marks.map((m) => [m.key, m.text])).toEqual([
            ['glue', '16 mm'], ['tuck', '14.3 mm'], ['dust', '60 mm'], ['bleed', '3 mm'], // labels round to 0.1 mm
        ]);
        for (const m of marks) {
            expect(m.line, m.key).toBeTruthy();
            const span = Math.hypot(m.line!.b.x - m.line!.a.x, m.line!.b.y - m.line!.a.y);
            expect(span, m.key).toBeCloseTo(resolveFlaps(fresh)[m.key as 'glue' | 'tuck' | 'dust' | 'bleed'], 4);
        }
    });

    it('dimension arrows inside the panels: 120 / 120 / 161 and the lid', { timeout: 120_000 }, () => {
        for (const side of ['outside', 'inside'] as const) {
            const specs = pickBasicDimensions(sheet, side, fresh);
            expect(specs.map((s) => [s.orientation, s.valueMm, s.color, s.placement])).toEqual([
                ['horizontal', 120, '#008cff', 'inside'],
                ['vertical', 120, '#008cff', 'inside'],
                ['vertical', 161, '#008cff', 'inside'],
                ['horizontal', 120, '#008cff', 'inside'],
            ]);
        }
    });

    it('parametric custom size and inches keep generating the sheet', { timeout: 120_000 }, () => {
        const custom = generateDieline({ ...fresh, length: 160, width: 100, depth: 200 });
        expect(custom.cutPath).not.toBe(sheet.cutPath);
        expect(custom.panels).toHaveLength(25);
        const inch: BoxParams = { ...fresh, unit: 'in', length: 120 / 25.4, width: 120 / 25.4, depth: 161 / 25.4, thickness: 0.5 / 25.4 };
        expect(generateDieline(inch).overallSize.width).toBeCloseTo(sheet.overallSize.width, 0);
        expect(generateDieline(inch).overallSize.height).toBeCloseTo(sheet.overallSize.height, 0);
    });

    it('exports SVG, DXF and PDF with cut/crease/bleed at sheet size', { timeout: 120_000 }, async () => {
        const svg = dielineToSvg(sheet, { params: fresh });
        expect(svg).toContain(sheet.cutPath);
        const dxf = dielineToDxf(sheet);
        expect(dxf).toContain('CUT');
        expect(dxf).toContain('FOLD');
        expect(dxf).toContain('BLEED');
        const bytes = await buildPrintPdf([{ name: 'Outside', result: sheet, artwork: null }], { title: 'Square box with lid', params: fresh });
        expect(new TextDecoder('latin1').decode(bytes.slice(0, 5))).toBe('%PDF-');
    });

    it('3D: flat sheet folds to the closed 120x120x161 box, lid shut on top', { timeout: 120_000 }, () => {
        const at = (p: number) => buildAssembly('square-lid-base', sheet, p, 0.5);
        expect(at(0).map((p) => p.key)).toEqual(['main']);
        const closed = pieceWorldBounds(at(1)[0]);
        // Closed footprint is the square, height the 161 wall (plus board/lid).
        expect(closed.max.x - closed.min.x).toBeCloseTo(120, 1);
        expect(closed.max.z - closed.min.z).toBeCloseTo(120.5, 1);
        expect(closed.min.y).toBeCloseTo(0.5, 1);
        expect(closed.max.y).toBeCloseTo(161.5, 1);
        for (let i = 0; i <= 20; i++) {
            expect(pieceWorldBounds(at(i / 20)[0]).min.y, `at ${i / 20}`).toBeGreaterThan(-1);
        }
    });
});
