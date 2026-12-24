import { bounds, flapFields, flapGroups, isRadius, mirrorPolygonX, toMm, type FlapGroupKey } from '@/lib/dieline';
import type { BoxSide } from '@/store/useEditorStore';
import type { BoxParams, CartonFlapKey, DielineResult, FlapKey, Pt } from '@/types/design';
import { constructionMarks } from './constructionMarks';
import { Circle, FabricText, Line, Path, Rect, type FabricObject } from 'fabric';
import { bleedPlace, boxFlapPlaces, type FlapPlace, type FlapPlaces } from './boxFlapPlaces';

/**
 * A flap size on the dieline: its number, centred at `at`, with the arrow it measures, or a lead from
 * the number `to` what it sets when that is too small for an arrow.
 */
export type FlapMark = { key: FlapKey; text: string; at: Pt; line?: { a: Pt; b: Pt }; to?: Pt; alsoTo?: Pt; via?: Pt; font?: number; guide?: { a: Pt; b: Pt }; reference?: boolean; readOnly?: boolean; thin?: boolean; keepPosition?: boolean };

const COLOR = '#0f5b53';
const LABEL_TEXT = '#ffffff';
/** The size being pointed at in the panel. */
const HINT_COLOR = '#ea580c';
/** Width of a character of the labels' font, in ems. */
const CHAR_EM = 0.58;
/** Room left and right of the number on its label, in ems. */
const PAD_EM = 0.45;

/** Size (mm) of the numbers on the sheet. */
const fontFor = (result: DielineResult) => Math.max(6, Math.max(result.overallSize.width, result.overallSize.height) * 0.029);

function mailerMarks(result: DielineResult, params: BoxParams, side: BoxSide, focus: FlapGroupKey | null): FlapMark[] {
    const fields = flapFields(params);
    const panel = (id: string) => result.panels.find((p) => p.id === id)!;
    const box = (id: string) => bounds([panel(id).polygon]);
    const [base, corner, inner, dust, front, frontLeft] = ['base', 'ear-front-left', 'side-left-inner', 'lid-dust-left', 'lid-front-ear-right', 'lid-front-ear-left'].map(box);
    const font = fontFor(result) * 0.7;
    const holes = panel('base').holes!.slice(0, fields.mailerLockCount.value).map((h) => bounds([h]));
    const hole = holes[0];
    const second = holes[1];
    const centerY = (b: typeof base) => (b.minY + b.maxY) / 2;
    const lineX = hole.minX - font * 0.35;
    const pitchX = hole.maxX + font * 0.75;
    const tabDepth = toMm(fields.mailerTabDepth.value, params.unit);
    const nearest = (id: string, target: Pt) => panel(id).polygon.reduce((best, p) =>
        Math.hypot(p.x - target.x, p.y - target.y) < Math.hypot(best.x - target.x, best.y - target.y) ? p : best);
    const marks: (FlapMark & { group: FlapGroupKey; detailOnly?: boolean })[] = [];
    const add = (group: FlapGroupKey, key: FlapKey, text: string, at: Pt, options: Pick<FlapMark, 'line' | 'to' | 'via' | 'readOnly'> & { detailOnly?: boolean } = {}) => {
        const unit = fields[key].unit;
        marks.push({ group, key, text: unit && unit !== '°' ? `${text} ${unit}` : text, at, ...options });
    };
    const horizontal = (x1: number, x2: number, y: number) => ({ a: { x: Math.min(x1, x2), y }, b: { x: Math.max(x1, x2), y } });
    const h = (fieldsKey: FlapKey, group: FlapGroupKey, x1: number, x2: number, y: number, labelOffset = 1) =>
        add(group, fieldsKey, String(fields[fieldsKey].value), { x: (x1 + x2) / 2, y: y + font * labelOffset }, { line: horizontal(x1, x2, y) });
    h('mailerFront', 'mailerFront', front.minX, front.maxX, front.minY + font * 0.9, 2.3);
    add('mailerFront', 'mailerFrontRadius', String(fields.mailerFrontRadius.value), { x: frontLeft.minX - font * 2.5, y: frontLeft.maxY + font * 0.15 }, { via: { x: frontLeft.minX - font * 0.5, y: frontLeft.maxY + font * 0.15 }, to: nearest('lid-front-ear-left', { x: frontLeft.minX, y: frontLeft.maxY }) });
    h('mailerLidSide', 'mailerLidSide', dust.minX, dust.maxX, centerY(dust), 2.3);
    const angleText = `${fields.mailerLidAngle.value}°`;
    // Place the two angle callouts on the left, as in the reference, with the
    // leader outside the text and pointing to the corresponding sloped cut.
    const angleX = dust.minX + dust.width * 0.44;
    add('mailerLidSide', 'mailerLidAngle', angleText,
        { x: angleX, y: dust.minY - font * 2.8 },
        {
            to: { x: angleX, y: dust.minY },
            via: { x: angleX, y: dust.minY - font * 1.3 }
        });
    add('mailerLidSide', 'mailerLidAngle', angleText,
        { x: angleX, y: dust.maxY + font * 2.7 },
        {
            to: { x: angleX, y: dust.maxY },
            via: { x: angleX, y: dust.maxY + font * 1.3 }
        });
    add('mailerLidSide', 'mailerLidRadius', String(fields.mailerLidRadius.value), { x: dust.minX - font * 3.3, y: dust.maxY - font * 1.6 }, { via: { x: dust.minX - font * 0.6, y: dust.maxY - font * 1.6 }, to: nearest('lid-dust-left', { x: dust.minX, y: dust.maxY }) });
    h('mailerInner', 'mailerInner', inner.minX, inner.maxX, inner.minY + inner.height * 0.72, 2.3);
    const flatEdge = inner.minX + tabDepth;
    add('mailerInner', 'mailerInnerBody', String(fields.mailerInnerBody.value), { x: (flatEdge + inner.maxX) / 2, y: inner.minY + inner.height * 0.32 + font * 2.3 }, { line: horizontal(flatEdge, inner.maxX, inner.minY + inner.height * 0.32), readOnly: true });
    h('mailerCorner', 'mailerCorner', corner.minX, corner.maxX, centerY(corner), 2.3);
    add('mailerLockCount', 'mailerSlotLength', String(fields.mailerSlotLength.value), { x: lineX - font * 3, y: centerY(hole) }, { line: { a: { x: lineX, y: hole.minY }, b: { x: lineX, y: hole.maxY } } });
    if (second) add('mailerLockCount', 'mailerSlotPitch', String(fields.mailerSlotPitch.value), { x: pitchX + font * 2.5, y: (centerY(hole) + centerY(second)) / 2 }, { line: { a: { x: pitchX, y: centerY(hole) }, b: { x: pitchX, y: centerY(second) } } });
    const lid = box('lid');
    add('mailerLidSide', 'mailerLidRelief', String(fields.mailerLidRelief.value), { x: lid.maxX - font * 3, y: lid.maxY - font * 1.5 }, { via: { x: lid.maxX - font * 1.3, y: lid.maxY - font * 1.5 }, to: { x: lid.maxX, y: lid.maxY } });
    const rightGapY = (lid.maxY + base.minY) / 2;
    add('mailerCorner', 'mailerCornerSetback', String(fields.mailerCornerSetback.value), { x: base.maxX + font * 4.5, y: rightGapY }, { line: horizontal(base.maxX - font * 1.4, base.maxX + font * 1.4, rightGapY) });
    add('mailerCorner', 'mailerCornerSetback', String(fields.mailerCornerSetback.value), { x: base.minX + font * 3.5, y: base.maxY }, { line: horizontal(base.minX - font * 0.8, base.minX + font * 0.8, base.maxY) });
    const innerSetback = toMm(fields.mailerInnerSetback.value, params.unit);
    add('mailerInner', 'mailerInnerSetback', String(fields.mailerInnerSetback.value), { x: inner.maxX + font * 2.5, y: base.maxY }, { line: horizontal(inner.maxX - innerSetback, inner.maxX, base.maxY) });
    add('mailerLockCount', 'mailerSlotOffset', String(fields.mailerSlotOffset.value), { x: base.minX + font * 3, y: base.minY + font * 1.1 }, { via: { x: base.minX + font * 1.5, y: base.minY + font * 1.1 }, to: { x: (hole.minX + hole.maxX) / 2, y: base.minY }, readOnly: true });
    add('mailerCorner', 'mailerCornerRadius', String(fields.mailerCornerRadius.value), { x: lid.minX + font * 3, y: lid.maxY + font * 0.1 }, { via: { x: lid.minX + font * 1.5, y: lid.maxY + font * 1.1 }, to: { x: lid.minX, y: lid.maxY } });
    add('mailerLockCount', 'mailerSlotWidth', String(fields.mailerSlotWidth.value), { x: hole.maxX + font * 3.5, y: hole.minY - font * 1.5 }, { to: { x: (hole.minX + hole.maxX) / 2, y: hole.minY }, detailOnly: true });
    add('mailerLockCount', 'mailerTabDepth', String(fields.mailerTabDepth.value), { x: inner.minX - font * 2.5, y: centerY(hole) }, { to: { x: inner.minX, y: centerY(hole) }, detailOnly: true });
    add('mailerLockCount', 'mailerTabClearance', String(fields.mailerTabClearance.value), { x: inner.minX - font * 2.5, y: hole.maxY + font * 2 }, { to: { x: inner.minX, y: hole.maxY }, detailOnly: true });
    add('mailerFront', 'mailerFrontChamfer', String(fields.mailerFrontChamfer.value), { x: frontLeft.maxX - font * 1.2, y: frontLeft.minY - font * 1.4 }, { to: { x: frontLeft.maxX, y: frontLeft.minY }, detailOnly: true });
    if (focus === 'bleed') add('bleed', 'bleed', String(fields.bleed.value), { x: inner.minX - font * 2, y: inner.minY + inner.height * 0.8 }, { to: { x: inner.minX - toMm(fields.bleed.value, params.unit), y: inner.minY + inner.height * 0.8 } });
    const mirror = (p: Pt) => side === 'inside' ? { x: result.overallSize.width - p.x, y: p.y } : p;
    return marks.filter((mark) => (focus === null ? !mark.detailOnly : mark.group === focus)).map((mark) => {
        const a = mark.line && mirror(mark.line.a), b = mark.line && mirror(mark.line.b);
        return {
            ...mark, at: mirror(mark.at),
            ...(mark.to ? { to: mirror(mark.to) } : {}),
            ...(mark.via ? { via: mirror(mark.via) } : {}),
            ...(a && b ? { line: { a: a.x <= b.x && a.y <= b.y ? a : b, b: a.x <= b.x && a.y <= b.y ? b : a } } : {})
        };
    });
}

/**
 * The flap sizes shown on the dieline while the Flap Details tab is open: the main size of each
 * flap, or with `focus` everything that can be set on that one. Flaps that come in pairs are
 * measured once.
 */
export function flapMarks(result: DielineResult, params: BoxParams | null, side: BoxSide, focus: FlapGroupKey | null): FlapMark[] {
    // Pacdora 36018007: its Details sizes are the rigid fields (turn-in, lid depth,
    // neck band); mark them in blue on the sheets they belong to, with the bleed.
    if (params?.style === 'rigid-shoulder' && params.rigidCoreProfile === 36018007) {
        const sheetW = result.overallSize.width;
        const mir = (q: Pt): Pt => side === 'inside' ? { x: sheetW - q.x, y: q.y } : q;
        const box = (id: string) => {
            const panel = result.panels.find((q) => q.id === id);
            return panel ? bounds([panel.polygon]) : null;
        };
        const turnIn = box('base-turnin-left');
        const lidWall = box('lid-board-left');
        const frame = box('sleeve-a-board-long');
        const baseWrap = result.panels.filter((q) => q.part === 'base');
        if (!turnIn || !lidWall || !frame || !baseWrap.length) return [];
        const wrap = bounds(baseWrap.map((q) => q.polygon));
        const font = Math.max(7, fontFor(result) * 0.55);
        const value = (mm: number) => params.unit === 'in' ? `${Math.round((mm / 25.4) * 10000) / 10000} in` : `${Math.round(mm * 100) / 100} mm`;
        const turnInMm = toMm(params.rigid?.turnIn ?? 20, params.unit);
        const lidMm = toMm(params.rigid?.lidDepth ?? 25, params.unit);
        const bandMm = toMm(params.rigid?.shoulderHeight ?? 23, params.unit);
        const mark = (key: FlapKey, text: string, at: Pt, a: Pt, b: Pt): FlapMark => ({
            key, text, at: mir(at), line: { a: mir(a), b: mir(b) }, font, reference: true, readOnly: true,
        });
        return [
            // The turn-in proper, inside its rim strip on the base wrap's left wall.
            mark('glue', `Turn-in ${value(turnInMm)}`,
                { x: turnIn.minX + turnInMm / 2, y: (turnIn.minY + turnIn.maxY) / 2 },
                { x: turnIn.minX, y: (turnIn.minY + turnIn.maxY) / 2 },
                { x: turnIn.minX + turnInMm, y: (turnIn.minY + turnIn.maxY) / 2 }),
            mark('lidDepth', `Lid depth ${value(lidMm)}`,
                { x: (lidWall.minX + lidWall.maxX) / 2, y: (lidWall.minY + lidWall.maxY) / 2 },
                { x: lidWall.minX, y: (lidWall.minY + lidWall.maxY) / 2 },
                { x: lidWall.maxX, y: (lidWall.minY + lidWall.maxY) / 2 }),
            // The band of interior frame above the base: the frame's top bandMm.
            mark('dust', `Neck band ${value(bandMm)}`,
                { x: frame.minX + font * 4, y: frame.minY + bandMm / 2 },
                { x: frame.minX + font * 2, y: frame.minY },
                { x: frame.minX + font * 2, y: frame.minY + bandMm }),
            mark('bleed', `Bleed ${value(3)}`,
                { x: wrap.minX + font * 3, y: wrap.maxY - font },
                { x: wrap.minX - 3, y: wrap.maxY - font },
                { x: wrap.minX, y: wrap.maxY - font }),
        ];
    }
    const groups = flapGroups(params);
    if (!params || !groups.length) return [];
    {
    const sheetW = result.overallSize.width;
    const x = (v: number) => side === 'inside' ? sheetW - v : v;
    const fields = flapFields(params);
    const part = (id: string) => { const p = result.panels.find(q => q.id === id); if (!p) return null; const b = bounds([side === 'inside' ? mirrorPolygonX(p.polygon, sheetW) : p.polygon]); return { ...b, midX: (b.minX + b.maxX) / 2 }; };
    if (params.style === 'pillow') {
        const glue = part('glue');
        const back = part('back-l-top');
        if (!glue || !back) return [];
        const font = fontFor(result);
        const format = (key: FlapKey) => `${fields[key].value} ${fields[key].unit}`;
        const notch = { x: side === 'inside' ? back.maxX : back.minX, y: back.minY };
        const mm = (key: FlapKey) => fields[key].value * (fields[key].unit === 'in' ? 25.4 : 1);
        const direction = side === 'inside' ? -1 : 1;
        const thumb = mm('tuck');
        const depth = mm('lock');
        const thumbLine = { a: { x: notch.x, y: notch.y - thumb / 2 }, b: { x: notch.x, y: notch.y + thumb / 2 } };
        const depthLine = { a: { x: Math.min(notch.x, notch.x + direction * depth), y: notch.y }, b: { x: Math.max(notch.x, notch.x + direction * depth), y: notch.y } };
        const bleed = mm('bleed');
        // Short dimensions cannot fit their label between arrowheads. Place the
        // chip beside the measured segment, with clearance based on its width.
        const chipHalfWidth = (key: FlapKey) => (format(key).length * CHAR_EM / 2 + PAD_EM) * font;
        const glueLabelX = Math.min(sheetW - chipHalfWidth('glue'), glue.midX + chipHalfWidth('glue') + font * 0.7);
        const bleedLineX = Math.max(glue.minX, glue.midX - font * 2);
        const bleedLabelX = bleedLineX - chipHalfWidth('bleed') - font * 0.7;
        const marks: (FlapMark & { group: FlapGroupKey })[] = [
            { key: 'tuck', group: 'tuck', text: format('tuck'), at: { x: notch.x + direction * font * 3, y: notch.y - font }, ...(thumb > 0 ? { line: thumbLine } : {}) },
            ...(focus === 'tuck' ? [{ key: 'lock' as FlapKey, group: 'tuck' as FlapGroupKey, text: format('lock'), at: { x: notch.x + direction * font * 3, y: notch.y + font }, ...(depth > 0 ? { line: depthLine } : {}) }] : []),
            { key: 'glue', group: 'glue', text: format('glue'), at: { x: glueLabelX, y: (glue.minY + glue.maxY) / 2 }, line: { a: { x: glue.midX, y: glue.minY }, b: { x: glue.midX, y: glue.maxY } } },
            // Bleed starts at the printable face's crease: the glue flap itself
            // is excluded from the printable outline by buildDielineResult.
            { key: 'bleed', group: 'bleed', text: format('bleed'), at: { x: bleedLabelX, y: glue.maxY - bleed / 2 }, ...(bleed > 0 ? { line: { a: { x: bleedLineX, y: glue.maxY - bleed }, b: { x: bleedLineX, y: glue.maxY } } } : {}) },
        ];
        return marks.filter((m) => !focus || m.group === focus);
    }
    if (['shopping-bag', 'envelope', 'insert', 'folder', 'polygon'].includes(params.style)) {
        return constructionMarks(result, params, groups, fields, groups.some(g => g.key === focus) ? focus : null, side === 'inside');
    }
    if (params.style === 'rsc' && fields.rscMain) {
        const panel = (id: string) => result.panels.find((p) => p.id === id);
        const glue = panel('glue'), main = panel('top-back'), sideFlap = panel('top-side-1'), wall = panel('side-1');
        if (!glue || !main?.hinge || !sideFlap?.hinge || !wall) return [];
        const gb = bounds([glue.polygon]), mb = bounds([main.polygon]), sb = bounds([sideFlap.polygon]), wb = bounds([wall.polygon]);
        const font = fontFor(result);
        const line = (a: Pt, b: Pt) => { const ax = x(a.x), bx = x(b.x); return { a: { x: Math.min(ax, bx), y: a.y }, b: { x: Math.max(ax, bx), y: b.y } }; };
        const marks: FlapMark[] = [
            { key: 'glue', text: '', at: { x: x((gb.minX + gb.maxX) / 2), y: gb.minY + gb.height / 2 + font * 1.5 }, line: line({ x: gb.minX, y: gb.minY + gb.height / 2 }, { x: gb.maxX, y: gb.minY + gb.height / 2 }) },
            { key: 'rscMain', text: '', at: { x: x(mb.minX + mb.width / 2) + font * 2, y: (mb.minY + main.hinge.a.y) / 2 }, line: line({ x: mb.minX + mb.width / 2, y: mb.minY }, { x: mb.minX + mb.width / 2, y: main.hinge.a.y }) },
            { key: 'rscSide', text: '', at: { x: x(sb.minX + sb.width / 2) + font * 2, y: (sb.minY + sideFlap.hinge.a.y) / 2 }, line: line({ x: sb.minX + sb.width / 2, y: sb.minY }, { x: sb.minX + sb.width / 2, y: sideFlap.hinge.a.y }) },
            { key: 'rscShared', text: '', at: { x: x(wb.maxX) + font * 1.7, y: sideFlap.hinge.a.y + font * 2 }, to: { x: x(wb.maxX), y: sideFlap.hinge.a.y } },
            { key: 'rscFold', text: '', at: { x: x(wb.minX) + font * 1.7, y: sideFlap.hinge.a.y + font * 2 }, to: { x: x(wb.minX), y: sideFlap.hinge.a.y } },
        ];
        return marks.filter((m) => focus === null || m.key === focus).map((m) => ({ ...m, text: `${fields[m.key].value} ${fields[m.key].unit}` }));
    }
    }
    if (params.style === 'mailer' && params.options?.sweetBox) {
        const { width, height } = result.overallSize;
        const turn = (p: Pt): Pt => ({ x: width - p.x, y: height - p.y });
        const unturned = {
            ...result, panels: result.panels.map((panel) => ({
                ...panel,
                polygon: panel.polygon.map(turn),
                ...(panel.holes ? { holes: panel.holes.map((hole) => hole.map(turn)) } : {}),
            }))
        };
        const position = (p: Pt): Pt => {
            const rotated = turn(p);
            return side === 'inside' ? { x: width - rotated.x, y: rotated.y } : rotated;
        };
        return mailerMarks(unturned, params, 'outside', focus).map((mark) => ({
            ...mark,
            at: position(mark.at),
            ...(mark.to ? { to: position(mark.to) } : {}),
            ...(mark.via ? { via: position(mark.via) } : {}),
            ...(mark.line ? { line: { a: position(mark.line.a), b: position(mark.line.b) } } : {}),
        }));
    }
    if (params.style === 'mailer') return mailerMarks(result, params, side, focus);
    if (params.style === 'fefco-0331') {
        const fields = flapFields(params);
        const base = result.panels.find((p) => p.id === 'base-base'), lid = result.panels.find((p) => p.id === 'lid-base');
        if (!base || !lid) return [];
        const b = bounds([base.polygon]), l = bounds([lid.polygon]);
        const bs = bounds(result.panels.filter((p) => p.part === 'base').map((p) => p.polygon));
        const ls = bounds(result.panels.filter((p) => p.part === 'lid').map((p) => p.polygon));
        const f = Math.max(5, fontFor(result) * 0.43);
        const mir = (p: Pt) => side === 'inside' ? { x: result.overallSize.width - p.x, y: p.y } : p;
        const line = (key: FlapKey, at: Pt, a: Pt, z: Pt): FlapMark => ({ key, text: `${fields[key].value} ${params.unit}`, at: mir(at), line: { a: mir(a), b: mir(z) }, font: f, thin: true });
        const leader = (key: FlapKey, at: Pt, to: Pt): FlapMark => ({ key, text: `${fields[key].value} ${params.unit}`, at: mir(at), to: mir(to), font: f, thin: true });
        const midY = (l.minY + l.maxY) / 2;
        const marks: FlapMark[] = [
            line('telescopeTrayCorner', { x: bs.minX + f * 3, y: (bs.minY + b.minY) / 2 }, { x: bs.minX + (b.minX - bs.minX) / 2, y: bs.minY }, { x: bs.minX + (b.minX - bs.minX) / 2, y: b.minY }),
            line('telescopeLidCorner', { x: (ls.minX + l.minX) / 2, y: l.minY - f * 2 }, { x: ls.minX, y: l.minY - f }, { x: l.minX, y: l.minY - f }),
            leader('telescopeShared', { x: b.maxX - f * 4, y: b.minY + f * 3 }, { x: b.maxX, y: b.minY }),
            line('telescopeLidHeight', { x: l.minX - f * 3, y: l.minY + f * 3 }, { x: l.minX - toMm(fields.telescopeLidHeight.value, params.unit), y: l.minY + f }, { x: l.minX, y: l.minY + f }),
            leader('telescopeFoldOffset', { x: b.minX + f * 4, y: b.minY + f * 2 }, { x: b.minX, y: b.minY }),
            line('telescopeSpacing', { x: (bs.maxX + ls.minX) / 2, y: midY + f * 2 }, { x: bs.maxX, y: midY }, { x: ls.minX, y: midY }),
            leader('bleed', { x: b.minX + f * 5, y: b.maxY - f * 3 }, { x: (b.minX + b.maxX) / 2, y: bs.maxY + toMm(fields.bleed.value, params.unit) }),
        ];
        return focus ? marks.filter((mark) => mark.key === focus) : marks;
    }
    if (params.style === 'fefco-0300') {
        const fields = flapFields(params);
        const base = result.panels.find((p) => p.id === 'base-base');
        const lid = result.panels.find((p) => p.id === 'lid-base');
        if (!base || !lid) return [];
        const b = bounds([base.polygon]), l = bounds([lid.polygon]);
        const baseSheet = bounds(result.panels.filter((p) => p.part === 'base').map((p) => p.polygon));
        const lidSheet = bounds(result.panels.filter((p) => p.part === 'lid').map((p) => p.polygon));
        const f = Math.max(5, fontFor(result) * 0.43);
        const mir = (p: Pt) => side === 'inside' ? { x: result.overallSize.width - p.x, y: p.y } : p;
        const make = (key: 'telescopeFit' | 'telescopeTrayCorner' | 'telescopeLidCorner' | 'telescopeShared' | 'telescopeLidHeight' | 'telescopeFoldOffset' | 'telescopeSpacing' | 'bleed', x: number, y: number, tx: number, ty: number): FlapMark => ({ key, text: `${fields[key].value} ${params.unit}`, at: mir({ x, y }), to: mir({ x: tx, y: ty }) });
        const measure = (key: 'telescopeTrayCorner' | 'telescopeLidCorner' | 'telescopeLidHeight' | 'telescopeSpacing', at: Pt, a: Pt, end: Pt): FlapMark => ({ key, text: `${fields[key].value} ${params.unit}`, at: mir(at), line: { a: mir(a), b: mir(end) }, font: f, thin: true });
        const gapY = Math.min(baseSheet.maxY, lidSheet.maxY) * 0.55;
        const marks = [
            measure('telescopeTrayCorner', { x: baseSheet.maxX - f * 2.5, y: baseSheet.minY + f * 3 }, { x: baseSheet.maxX - (baseSheet.maxX - b.maxX) / 2, y: baseSheet.minY }, { x: baseSheet.maxX - (baseSheet.maxX - b.maxX) / 2, y: b.minY }),
            measure('telescopeLidCorner', { x: lidSheet.maxX - f * 2.5, y: lidSheet.minY + f * 3 }, { x: (l.maxX + lidSheet.maxX) / 2, y: lidSheet.minY }, { x: (l.maxX + lidSheet.maxX) / 2, y: l.minY }),
            make('telescopeShared', b.maxX - f * 5, b.minY + f * 2, b.maxX, b.minY),
            make('telescopeFoldOffset', b.minX + f * 5, b.minY + f * 2, b.minX, b.minY),
            measure('telescopeSpacing', { x: (baseSheet.maxX + lidSheet.minX) / 2, y: gapY + f * 2 }, { x: baseSheet.maxX, y: gapY }, { x: lidSheet.minX, y: gapY }),
            make('telescopeFit', l.minX + f * 5, l.minY + f * 3, l.minX, l.minY),
            measure('telescopeLidHeight', { x: (l.maxX + lidSheet.maxX) / 2, y: (l.minY + l.maxY) / 2 + f * 2 }, { x: l.maxX, y: (l.minY + l.maxY) / 2 }, { x: lidSheet.maxX, y: (l.minY + l.maxY) / 2 }),
            make('bleed', b.minX + f * 5, b.maxY - f * 3, (b.minX + b.maxX) / 2, baseSheet.maxY + toMm(fields.bleed.value, params.unit)),
        ];
        return (focus ? marks.filter((m) => m.key === focus) : marks).map((mark) => ({ ...mark, font: f, thin: true }));
    }
    if (params.style === 'fefco-0217') {
        const fields = flapFields(params);
        const panel = (id: string) => result.panels.find((p) => p.id === id);
        const glue = panel('glue'), handle = panel('handle-back'), sideFlap = panel('top-gable-1'), bottom = panel('bottom-front-tab');
        if (!glue || !handle || !sideFlap) return [];
        const g = bounds([glue.polygon]), h = bounds([handle.polygon]), s = bounds([sideFlap.polygon]);
        const bot = bottom ? bounds([bottom.polygon]) : g;
        const sheet = bounds(result.panels.map((p) => p.polygon));
        const font = fontFor(result);
        const mirror = (p: Pt) => side === 'inside' ? { x: result.overallSize.width - p.x, y: p.y } : p;
        const mark = (group: FlapGroupKey, key: FlapKey, at: Pt, to: Pt): FlapMark & { group: FlapGroupKey } => ({ group, key, text: `${fields[key].value} ${params.unit}`, at: mirror(at), to: mirror(to) });
        const sideSlot = sideFlap.holes?.[0];
        const sb = sideSlot ? bounds([sideSlot]) : s;
        const handleSlot = handle.holes?.[0];
        const hb = handleSlot ? bounds([handleSlot]) : h;
        const glueY = (g.minY + g.maxY) / 2;
        const ga = mirror({ x: g.minX, y: glueY }), gb = mirror({ x: g.maxX, y: glueY });
        const marks = [
            { group: 'fefcoGlue' as FlapGroupKey, key: 'fefcoGlue' as FlapKey, text: `${fields.fefcoGlue.value} ${params.unit}`, at: mirror({ x: g.minX + font * 2.5, y: glueY + font * 1.5 }), line: { a: ga.x <= gb.x ? ga : gb, b: ga.x <= gb.x ? gb : ga } },
            { group: 'fefcoHandle' as FlapGroupKey, key: 'fefcoHandle' as FlapKey, text: `${fields.fefcoHandle.value} ${params.unit}`, at: mirror({ x: h.maxX - font * 3, y: (h.minY + h.maxY) / 2 }), line: { a: mirror({ x: h.maxX - font * 0.8, y: h.minY }), b: mirror({ x: h.maxX - font * 0.8, y: h.maxY }) } },
            mark('fefcoSlot', 'fefcoSlot', { x: hb.minX + font * 2, y: h.maxY + font * 3 }, { x: hb.minX, y: (hb.minY + hb.maxY) / 2 }),
            mark('fefcoOffset', 'fefcoOffset', { x: sb.maxX + font * 3, y: sb.maxY + font * 2 }, { x: (sb.minX + sb.maxX) / 2, y: sb.maxY }),
            mark('fefcoSnap', 'fefcoSnap', { x: (bot.minX + bot.maxX) / 2 + font * 2, y: bot.maxY - font * 2 }, { x: (bot.minX + bot.maxX) / 2, y: bot.maxY }),
            mark('bleed', 'bleed', { x: sheet.maxX - font * 5, y: (g.minY + g.maxY) / 2 + font * 2 }, { x: sheet.maxX + toMm(fields.bleed.value, params.unit), y: (g.minY + g.maxY) / 2 }),
        ];
        return focus ? marks.filter((m) => m.group === focus) : marks;
    }
    if (params.style === 'sleeve') {
        const fields = flapFields(params);
        const glue = result.panels.find((p) => p.id === 'glue');
        const face = result.panels.find((p) => p.id === 'bottom');
        if (!glue || !face) return [];
        const g = bounds([glue.polygon]), f = bounds([face.polygon]);
        const font = fontFor(result) * 0.6;
        const mirror = (p: Pt) => side === 'inside' ? { x: result.overallSize.width - p.x, y: p.y } : p;
        const a = mirror({ x: g.minX, y: (g.minY + g.maxY) / 2 });
        const b = mirror({ x: g.maxX, y: (g.minY + g.maxY) / 2 });
        const notchBottom = face.polygon.slice(1, -2).reduce((best, p) => p.y > best.y ? p : best, face.polygon[0]);
        const radius = toMm(fields.sleeveThumb.value, params.unit);
        const notch = face.polygon.slice(1, -2).reduce((best, p) => Math.hypot(p.x - (notchBottom.x + radius * 0.7), p.y - (notchBottom.y * 0.7 + f.minY * 0.3)) < Math.hypot(best.x - (notchBottom.x + radius * 0.7), best.y - (notchBottom.y * 0.7 + f.minY * 0.3)) ? p : best, notchBottom);
        const top = result.panels.find((p) => p.id === 'top')!;
        const topBounds = bounds([top.polygon]);
        const offset = toMm(fields.sleeveThumbOffset.value, params.unit);
        const offsetY = topBounds.minY + font * 1.5;
        const offsetA = mirror({ x: topBounds.maxX - offset, y: offsetY });
        const offsetB = mirror({ x: topBounds.maxX, y: offsetY });
        const marks: (FlapMark & { group: FlapGroupKey })[] = [
            { group: 'sleeveGlue', key: 'sleeveGlue', text: `${fields.sleeveGlue.value} ${params.unit}`, at: mirror({ x: g.minX + font * 2, y: (g.minY + g.maxY) / 2 + font * 2 }), line: { a: a.x <= b.x ? a : b, b: a.x <= b.x ? b : a } },
            { group: 'sleeveGlue', key: 'sleeveGT', text: `${fields.sleeveGT.value}°`, at: mirror({ x: g.minX + font * 4, y: g.minY + font * 3 }), to: mirror({ x: (glue.polygon[0].x + glue.polygon[1].x) / 2, y: (glue.polygon[0].y + glue.polygon[1].y) / 2 }) },
            { group: 'sleeveThumb', key: 'sleeveThumb', text: `${fields.sleeveThumb.value} ${params.unit}`, at: mirror({ x: notch.x + font * 2.3, y: notch.y + font * 1.4 }), to: mirror(notch) },
            { group: 'sleeveThumb', key: 'sleeveThumbOffset', text: `${fields.sleeveThumbOffset.value} ${params.unit}`, at: mirror({ x: topBounds.maxX - offset / 2, y: offsetY + font * 1.7 }), line: { a: offsetA.x <= offsetB.x ? offsetA : offsetB, b: offsetA.x <= offsetB.x ? offsetB : offsetA } },
            { group: 'bleed', key: 'bleed', text: `${fields.bleed.value} ${params.unit}`, at: mirror({ x: f.maxX - font * 2, y: f.maxY - font * 2 }), to: mirror({ x: f.maxX, y: f.maxY + toMm(fields.bleed.value, params.unit) }) },
        ];
        return (focus ? marks.filter((mark) => mark.group === focus) : marks).map((mark) => ({ ...mark, thin: true }));
    }
    if (params.style === 'flip-top-rectangle-150083') {
        // Pacdora Details style: plain blue numbers on the dieline at each flap,
        // clickable to edit, matching the Flap Details fields one-for-one.
        const fields = flapFields(params);
        const panel = (id: string) => result.panels.find((q) => q.id === id);
        const [gusset, lidSide, lidReturn, tuck, wing, base] =
            ['gusset-front-left', 'lid-side-left', 'lid-return-left', 'tuck', 'tuck-wing-left', 'base'].map(panel);
        if (!gusset || !lidSide || !lidReturn || !tuck || !wing || !base) return [];
        const b = (q: typeof gusset) => bounds([q.polygon]);
        const [gb, ab, rb, tb, wb, bb] = [b(gusset), b(lidSide), b(lidReturn), b(tuck), b(wing), b(base)];
        const font = fontFor(result) * 0.55;
        const mirror = (q: Pt) => side === 'inside' ? { x: result.overallSize.width - q.x, y: q.y } : q;
        const seg = (a: Pt, z: Pt) => {
            const [ma, mz] = [mirror(a), mirror(z)];
            return { a: ma.x + ma.y <= mz.x + mz.y ? ma : mz, b: ma.x + ma.y <= mz.x + mz.y ? mz : ma };
        };
        const mark = (group: FlapGroupKey, key: FlapKey, at: Pt, extra: Pick<FlapMark, 'line' | 'to'> = {}): FlapMark & { group: FlapGroupKey } =>
            ({ group, key, text: String(fields[key].value), at: mirror(at), ...extra, font, thin: true, reference: true });
        const tabTipYs = lidReturn.polygon.filter((q) => Math.abs(q.x - rb.minX) < 0.01).map((q) => q.y);
        const tabY = tabTipYs.length >= 2 ? (tabTipYs[0] + tabTipYs[1]) / 2 : (rb.minY + rb.maxY) / 2;
        const gussetY = gb.minY + gb.height * 0.55;
        const lidY = ab.minY + ab.height * 0.3;
        const marks: (FlapMark & { group: FlapGroupKey })[] = [
            mark('cornerFlap', 'cornerFlap', { x: (gb.minX + gb.maxX) / 2, y: gussetY - font * 1.1 },
                { line: seg({ x: gb.minX, y: gussetY }, { x: gb.maxX, y: gussetY }) }),
            mark('cornerFlap', 'cornerRadius', { x: gb.minX + font * 2, y: gb.maxY - font * 1.6 },
                { to: mirror({ x: gb.minX + font * 0.4, y: gb.maxY - font * 0.4 }) }),
            mark('lidFlap', 'lidFlap', { x: (ab.minX + ab.maxX) / 2, y: lidY - font * 1.1 },
                { line: seg({ x: ab.minX, y: lidY }, { x: ab.maxX, y: lidY }) }),
            mark('lidFlap', 'innerWall', { x: (rb.minX + rb.maxX) / 2, y: lidY - font * 1.1 },
                { line: seg({ x: rb.maxX - toMm(fields.innerWall.value, params.unit), y: lidY }, { x: rb.maxX, y: lidY }) }),
            // On the first lock tab (two tabs from W = 225 up, not the pair centre).
            mark('lidFlap', 'slotLength', { x: rb.minX + font * 2.2, y: tabY },
                { line: seg({ x: rb.minX + font * 0.8, y: tabY - toMm(fields.slotLength.value, params.unit) / 2 },
                    { x: rb.minX + font * 0.8, y: tabY + toMm(fields.slotLength.value, params.unit) / 2 }) }),
            mark('tuck', 'tuck', { x: (tb.minX + tb.maxX) / 2, y: (tb.minY + tb.maxY) / 2 },
                { line: seg({ x: (tb.minX + tb.maxX) / 2, y: tb.minY }, { x: (tb.minX + tb.maxX) / 2, y: tb.maxY }) }),
            mark('tuck', 'wing', { x: (wb.minX + wb.maxX) / 2, y: (wb.minY + wb.maxY) / 2 - font * 1.1 },
                { line: seg({ x: wb.minX, y: (wb.minY + wb.maxY) / 2 }, { x: wb.maxX, y: (wb.minY + wb.maxY) / 2 }) }),
            mark('bleed', 'bleed', { x: bb.minX + font * 3, y: bb.maxY - font * 1.8 },
                { to: mirror({ x: bb.minX + font * 3, y: bb.maxY + toMm(fields.bleed.value, params.unit) }) }),
        ];
        return focus ? marks.filter((m) => m.group === focus)
            : marks.filter((m) => !['cornerRadius', 'innerWall', 'slotLength', 'wing'].includes(m.key));
    }
    if (params.style === 'flip-top-renovate') {
        // Pacdora Details style: plain blue numbers on the dieline at each flap,
        // clickable to edit, matching the Flap Details fields one-for-one.
        const fields = flapFields(params);
        const panel = (id: string) => result.panels.find((p) => p.id === id);
        const [wing, lid, tip, sleeve, glue, base, bottom] =
            ['wing-left', 'lid', 'tip-flap', 'sleeve-2', 'sleeve-glue', 'base', 'bottom-flap'].map(panel);
        if (!wing || !lid || !sleeve || !base || !bottom) return [];
        const b = (p: typeof wing) => bounds([p.polygon]);
        const [wb, lb, sb, bb, bot] = [b(wing), b(lid), b(sleeve), b(base), b(bottom)];
        const tb = tip ? b(tip) : null;
        const gb = glue ? b(glue) : null;
        const font = fontFor(result) * 0.55;
        const mirror = (p: Pt) => side === 'inside' ? { x: result.overallSize.width - p.x, y: p.y } : p;
        const seg = (a: Pt, z: Pt) => {
            const [ma, mz] = [mirror(a), mirror(z)];
            return { a: ma.x + ma.y <= mz.x + mz.y ? ma : mz, b: ma.x + ma.y <= mz.x + mz.y ? mz : ma };
        };
        const mark = (group: FlapGroupKey, key: FlapKey, at: Pt, extra: Pick<FlapMark, 'line' | 'to'> = {}): FlapMark & { group: FlapGroupKey } =>
            ({ group, key, text: String(fields[key].value), at: mirror(at), ...extra, font, thin: true, reference: true });
        const wingY = wb.minY + wb.height * 0.3;
        const lidX = lb.maxX - Math.min(14, lb.width * 0.12);
        const sleeveY = sb.minY + sb.height * 0.35;
        const gapY = bb.minY + bb.height / 2;
        const marks: (FlapMark & { group: FlapGroupKey })[] = [
            mark('renovateWing', 'renovateWing', { x: (wb.minX + wb.maxX) / 2, y: wingY - font * 1.1 },
                { line: seg({ x: wb.minX, y: wingY }, { x: wb.maxX, y: wingY }) }),
            mark('renovateLid', 'renovateLid', { x: lidX - font * 2.2, y: (lb.minY + lb.maxY) / 2 },
                { line: seg({ x: lidX, y: lb.minY }, { x: lidX, y: lb.maxY }) }),
            ...(tb ? [mark('renovateLid', 'renovateTip', { x: (tb.minX + tb.maxX) / 2, y: lb.minY + font * 1.6 },
                { line: seg({ x: (tb.minX + tb.maxX) / 2, y: tb.minY }, { x: (tb.minX + tb.maxX) / 2, y: tb.maxY }) })] : []),
            mark('renovateSleeve', 'renovateSleeve', { x: (sb.minX + sb.maxX) / 2, y: sleeveY - font * 1.1 },
                { line: seg({ x: sb.minX, y: sleeveY }, { x: sb.maxX, y: sleeveY }) }),
            ...(gb ? [mark('renovateSleeve', 'renovateGlue', { x: (gb.minX + gb.maxX) / 2 + font * 2.4, y: (gb.minY + gb.maxY) / 2 },
                { line: seg({ x: (gb.minX + gb.maxX) / 2, y: gb.minY }, { x: (gb.minX + gb.maxX) / 2, y: gb.maxY }) })] : []),
            mark('partGap', 'partGap', { x: (sb.maxX + wb.minX) / 2, y: gapY - font * 1.6 },
                { line: seg({ x: sb.maxX, y: gapY }, { x: wb.minX, y: gapY }) }),
            mark('bleed', 'bleed', { x: bot.minX + font * 3, y: bot.maxY - font * 1.8 },
                { to: mirror({ x: bot.minX + font * 3, y: bot.maxY + toMm(fields.bleed.value, params.unit) }) }),
        ];
        // Main sizes always; tip/glue sub-fields when their group is open.
        return focus ? marks.filter((m) => m.group === focus)
            : marks.filter((m) => m.key !== 'renovateTip' && m.key !== 'renovateGlue');
    }
    if (params.style === 'drawer-gift-36021001') {
        // Pacdora Details style: plain blue numbers on the dieline at each
        // flap, clickable to edit, matching the Flap Details fields.
        const fields = flapFields(params);
        const panel = (id: string) => result.panels.find((q) => q.id === id);
        const [end, sideFlap, glue, caseBoard, drawerWrap] =
            ['drawer-end-flap', 'drawer-side-flap-1', 'drawer-glue-2', 'case-board-face-2', 'drawer-face-4'].map(panel);
        if (!end || !sideFlap || !glue || !caseBoard || !drawerWrap) return [];
        const b = (q: typeof end) => bounds([q.polygon]);
        const [eb, sb, gb, cb, db] = [b(end), b(sideFlap), b(glue), b(caseBoard), b(drawerWrap)];
        const font = fontFor(result) * 0.55;
        const mirror = (q: Pt) => side === 'inside' ? { x: result.overallSize.width - q.x, y: q.y } : q;
        const seg = (a: Pt, z: Pt) => {
            const [ma, mz] = [mirror(a), mirror(z)];
            return { a: ma.x + ma.y <= mz.x + mz.y ? ma : mz, b: ma.x + ma.y <= mz.x + mz.y ? mz : ma };
        };
        const mark = (group: FlapGroupKey, key: FlapKey, at: Pt, extra: Pick<FlapMark, 'line' | 'to'> = {}): FlapMark & { group: FlapGroupKey } =>
            ({ group, key, text: String(fields[key].value), at: mirror(at), ...extra, font, thin: true, reference: true });
        const endY = eb.minY + eb.height * 0.3;
        const sideY = sb.minY + sb.height * 0.55;
        const glueY = (gb.minY + gb.maxY) / 2;
        const caseY = cb.minY + cb.height * 0.35;
        const marks: (FlapMark & { group: FlapGroupKey })[] = [
            mark('drawerGiftEndFlap', 'drawerGiftEndFlap', { x: (eb.minX + eb.maxX) / 2, y: endY - font * 1.1 },
                { line: seg({ x: eb.minX, y: endY }, { x: eb.maxX, y: endY }) }),
            mark('drawerGiftEndFlap', 'drawerGiftSideFlap', { x: (sb.minX + sb.maxX) / 2, y: sideY - font * 1.1 },
                { line: seg({ x: sb.minX, y: sideY }, { x: sb.maxX, y: sideY }) }),
            mark('drawerGiftGlue', 'drawerGiftGlue', { x: (gb.minX + gb.maxX) / 2, y: glueY - font * 1.1 },
                { line: seg({ x: gb.minX, y: glueY }, { x: gb.maxX, y: glueY }) }),
            mark('drawerGiftCaseDepth', 'drawerGiftCaseDepth', { x: (cb.minX + cb.maxX) / 2, y: caseY - font * 1.1 },
                { line: seg({ x: cb.minX, y: caseY }, { x: cb.maxX, y: caseY }) }),
            mark('bleed', 'bleed', { x: db.minX + font * 3, y: db.maxY - font * 1.8 },
                { to: mirror({ x: db.minX + font * 3, y: db.maxY + toMm(fields.bleed.value, params.unit) }) }),
        ];
        return (focus ? marks.filter((m) => m.group === focus) : marks).map(({ group: _group, ...m }) => m);
    }
    if (params.style === 'tray') {
        const fields = flapFields(params);
        const text = (key: 'trayFlap' | 'trayRim' | 'trayInnerInset' | 'trayFoldOffset' | 'bleed') => `${fields[key].value} ${fields[key].unit}`;
        const part = result.panels.find((p) => p.id === 'corner-back-left');
        if (!part) return [];
        const b = bounds([part.polygon]);
        const font = fontFor(result) * 0.7;
        const mirror = (p: Pt) => side === 'inside' ? { x: result.overallSize.width - p.x, y: p.y } : p;
        const a = mirror({ x: b.minX, y: (b.minY + b.maxY) / 2 });
        const end = mirror({ x: b.maxX, y: (b.minY + b.maxY) / 2 });
        const flapMid = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
        const marks: FlapMark[] = [{ key: 'trayFlap', text: text('trayFlap'), at: mirror({ x: b.maxX + font * 4.5, y: flapMid.y }), to: mirror({ x: b.maxX, y: flapMid.y }), line: { a: a.x < end.x ? a : end, b: a.x < end.x ? end : a } }];
        const base = bounds([result.panels.find((p) => p.id === 'base')!.polygon]);
        const rim = bounds([result.panels.find((p) => p.id === 'left-rim')!.polygon]);
        const small = (key: 'trayRim' | 'trayInnerInset' | 'trayFoldOffset', x: number, y: number, labelX: number, labelY: number) => {
            marks.push({ key, text: text(key), at: mirror({ x: labelX, y: labelY }), to: mirror({ x, y }) });
        };
        small('trayRim', (rim.minX + rim.maxX) / 2, base.minY + base.height * 0.5, rim.maxX + font * 4, base.minY + base.height * 0.5 + font * 2.5);
        small('trayInnerInset', rim.minX, base.minY + toMm(fields.trayInnerInset.value, params.unit), rim.minX - font * 4, base.minY + font * 3);
        small('trayFoldOffset', base.maxX - toMm(fields.trayFoldOffset.value, params.unit), base.minY, base.maxX - font * 3, base.minY + font * 3);
        const bleedSize = toMm(fields.bleed.value, params.unit);
        marks.push({ key: 'bleed', text: text('bleed'), at: mirror({ x: base.maxX - font * 5, y: b.minY + font * 1.6 }), to: mirror({ x: base.maxX - font, y: b.minY - bleedSize }) });
        return focus ? marks.filter((mark) => mark.key === focus) : marks;
    }
    if (params.style === 'tuck-snap-lock') {
        // Pacdora 156004 Details: blue numbers at each flap (glue 15,
        // tuck 28, dust 22, snap 15, bleed), updating with the field.
        const fields = flapFields(params);
        const panel = (id: string) => result.panels.find((p) => p.id === id);
        const [tuckP, dustP, snapP, glueP, tongueP] =
            ['top-tuck', 'snap-side-1', 'snap-flap', 'glue-1', 'snap-tongue'].map(panel);
        if (!tuckP || !dustP || !snapP || !glueP || !tongueP) return [];
        const [tuck, dust, glue, tongue] = [tuckP, dustP, glueP, tongueP].map((p) => bounds([p.polygon]));
        const font = fontFor(result) * 0.65;
        const mirror = (p: Pt): Pt => (side === 'inside' ? { x: result.overallSize.width - p.x, y: p.y } : p);
        const text = (key: FlapKey) => `${fields[key].value} ${fields[key].unit}`;
        const mm = (key: FlapKey) => toMm(fields[key].value, params.unit);
        type Mark = FlapMark & { group: FlapGroupKey };
        const line = (group: FlapGroupKey, key: FlapKey, at: Pt, a: Pt, b: Pt): Mark =>
            ({ group, key, text: text(key), at: mirror(at), line: { a: mirror(a), b: mirror(b) }, font, thin: true, reference: true });
        const cx = (tuck.minX + tuck.maxX) / 2;
        const marks: Mark[] = [
            // Tuck 28: tab tip to the finger-notch foot below the lid edge.
            line('tuck', 'tuck', { x: cx + font * 3.2, y: tuck.minY + mm('tuck') / 2 },
                { x: cx, y: tuck.minY }, { x: cx, y: tuck.minY + mm('tuck') }),
            // Dust 22: measured down the snap side flap from its crease.
            line('dust', 'dust', { x: dust.minX + dust.width * 0.25 + font * 3.2, y: dust.minY + mm('dust') / 2 },
                { x: dust.minX + dust.width * 0.25, y: dust.minY }, { x: dust.minX + dust.width * 0.25, y: dust.minY + mm('dust') }),
            // Snap 15: measured along the snap tongue from its fold.
            line('snap', 'lock', { x: tongue.maxX + font * 3.2, y: tongue.minY + mm('lock') / 2 },
                { x: tongue.maxX, y: tongue.minY }, { x: tongue.maxX, y: tongue.minY + mm('lock') }),
            // Glue 15: overlap width at the inner glue panel's free edge.
            line('glue', 'glue', { x: glue.minX + mm('glue') / 2, y: (glue.minY + glue.maxY) / 2 + font * 2 },
                { x: glue.minX, y: (glue.minY + glue.maxY) / 2 }, { x: glue.minX + mm('glue'), y: (glue.minY + glue.maxY) / 2 }),
            line('bleed', 'bleed', { x: dust.minX + font * 3.2, y: dust.maxY - font * 2 },
                { x: dust.minX, y: dust.maxY }, { x: dust.minX - mm('bleed'), y: dust.maxY }),
        ];
        return (focus ? marks.filter((mark) => mark.group === focus) : marks).map(({ group: _group, ...mark }) => mark);
    }
    if (params.style === 'tuck-round-lock') {
        // Pacdora 110080 Details: every flap size is a blue number on the
        // dieline at its flap (glue, side strip, lid wall, arch, slot,
        // round lock, bottom, bleed), updating with the field it sets.
        const fields = flapFields(params);
        const panel = (id: string) => result.panels.find((p) => p.id === id);
        const [glueP, backP, frontP, lidP, archP, sideP, bottomWallP, bottomTuckP] =
            ['glue', 'back', 'front', 'lid-wall', 'arch-flap', 'side-strip', 'bottom-wall', 'bottom-tuck'].map(panel);
        if (!glueP || !backP || !frontP || !lidP || !archP || !sideP || !bottomWallP || !bottomTuckP) return [];
        const [glue, back, front, lid, arch, strip] = [glueP, backP, frontP, lidP, archP, sideP].map((p) => bounds([p.polygon]));
        const bottom = { minY: bounds([bottomWallP.polygon]).minY, maxY: bounds([bottomTuckP.polygon]).maxY };
        const slot = archP.holes?.[0] ? bounds([archP.holes[0]]) : arch;
        const font = fontFor(result) * 0.65;
        const mirror = (p: Pt): Pt => (side === 'inside' ? { x: result.overallSize.width - p.x, y: p.y } : p);
        const text = (key: FlapKey) => `${isRadius(key) ? 'R ' : ''}${fields[key].value} ${fields[key].unit}`;
        const mm = (key: FlapKey) => toMm(fields[key].value, params.unit);
        const rise = mm('roundLockRise');
        const lockCx = (back.minX + back.maxX) / 2;
        const lockCy = front.minY + front.height * (67.5 / 310);
        const neckHalf = mm('roundLockNeck') / 2;
        const slotCx = (slot.minX + slot.maxX) / 2;
        const xIn = front.minX + Math.min(30, front.width * 0.15);
        type Mark = FlapMark & { group: FlapGroupKey };
        const line = (group: FlapGroupKey, key: FlapKey, at: Pt, a: Pt, b: Pt): Mark =>
            ({ group, key, text: text(key), at: mirror(at), line: { a: mirror(a), b: mirror(b) }, font, thin: true, reference: true });
        const lead = (group: FlapGroupKey, key: FlapKey, at: Pt, to: Pt): Mark =>
            ({ group, key, text: text(key), at: mirror(at), to: mirror(to), font, thin: true, reference: true });
        const backMidY = (back.minY + back.maxY) / 2;
        const marks: Mark[] = [
            line('roundLockGlue', 'roundLockGlue', { x: glue.maxX + font * 3.2, y: backMidY - font * 2 }, { x: glue.minX, y: backMidY - font * 2 }, { x: glue.maxX, y: backMidY - font * 2 }),
            line('roundLockGlue', 'roundLockSide', { x: strip.minX - font * 3.2, y: backMidY - font * 2 }, { x: strip.minX, y: backMidY - font * 2 }, { x: strip.maxX, y: backMidY - font * 2 }),
            line('roundLockLidWall', 'roundLockRise', { x: xIn + font * 3.2, y: rise / 2 }, { x: xIn, y: arch.minY }, { x: xIn, y: arch.minY + rise }),
            line('roundLockLidWall', 'roundLockArch', { x: xIn + font * 3.2, y: (arch.minY + rise + arch.maxY) / 2 }, { x: xIn, y: arch.minY + rise }, { x: xIn, y: arch.maxY }),
            line('roundLockLidWall', 'roundLockLidWall', { x: xIn + font * 3.2, y: (lid.minY + lid.maxY) / 2 }, { x: xIn, y: lid.minY }, { x: xIn, y: lid.maxY }),
            line('roundLockSlotWidth', 'roundLockSlotWidth', { x: slotCx, y: slot.minY - font * 2.2 }, { x: slot.minX, y: slot.minY - font }, { x: slot.maxX, y: slot.minY - font }),
            line('roundLockSlotWidth', 'roundLockSlotHeight', { x: slot.maxX + font * 3.2, y: (slot.minY + slot.maxY) / 2 }, { x: slot.maxX + font, y: slot.minY }, { x: slot.maxX + font, y: slot.maxY }),
            lead('roundLockRadius', 'roundLockRadius', { x: lockCx - mm('roundLockRadius') - font * 3.2, y: lockCy }, { x: lockCx - mm('roundLockRadius'), y: lockCy }),
            line('roundLockRadius', 'roundLockNeck', { x: lockCx, y: lockCy + mm('roundLockRadius') + font * 2.6 }, { x: lockCx - neckHalf, y: lockCy + mm('roundLockRadius') + font * 1.4 }, { x: lockCx + neckHalf, y: lockCy + mm('roundLockRadius') + font * 1.4 }),
            line('roundLockBottom', 'roundLockBottom', { x: xIn + font * 3.2, y: (bottom.minY + bottom.maxY) / 2 }, { x: xIn, y: bottom.minY }, { x: xIn, y: bottom.maxY }),
            lead('bleed', 'bleed', { x: front.maxX - font * 3.2, y: front.maxY - font * 2 }, { x: front.maxX, y: front.maxY + mm('bleed') }),
        ];
        return (focus ? marks.filter((mark) => mark.group === focus) : marks).map(({ group: _group, ...mark }) => mark);
    }
    const fields = flapFields(params);
    const font = fontFor(result);
    // Pacdora 110090 / 181220 Details show plain blue numbers on the flaps, no chip and no
    // unit (the unit is in the Details panel), like its other templates.
    const pacdora110090 = params.style === 'tuck-lid-110090' || params.style === 'fefco-0421' || params.style === 'christmas-heart-112060' || params.style === 'polygonal-lid-181220' || params.style === 'barbie-favor-112100' || params.rigidCoreProfile === 36201105 || params.style === 'back-open-auto-lock' || params.rigidCoreProfile === 36601008;
    const text = (key: FlapKey) => {
        const { value, unit } = fields[key];
        if (pacdora110090) return unit === '°' ? `${value}°` : `${value}`;
        const number = unit === '°' ? `${value}°` : `${value} ${unit}`;
        return isRadius(key) ? `R ${number}` : number;
    };
    /** Half the width of a label. */
    const half = (key: FlapKey) => (text(key).length * CHAR_EM * font) / 2 + PAD_EM * font;

    const tuck = tuckPlaces(result, params, side, font, half);
    const box = boxFlapPlaces(result, params, font, half);
    const sheetW = result.overallSize.width;
    const mirror = (q: Pt): Pt => (side === 'inside' ? { x: sheetW - q.x, y: q.y } : q);
    const placed = (key: FlapKey): FlapPlace | null => {
        // A tuck carton's own flaps are placed for the side that is shown, the rest seen from the outside.
        if (tuck[key]) return tuck[key]();
        const place = box[key]?.();
        if (!place) return null;
        const { at, line, to, alsoTo } = place;
        return { at: mirror(at), ...(line ? { line: { a: mirror(line.a), b: mirror(line.b) } } : {}), ...(to ? { to: mirror(to) } : {}), ...(alsoTo ? { alsoTo: mirror(alsoTo) } : {}) };
    };

    // Pacdora 181600 shows every Details number on the sheet at once
    // (15, 15°, 15, 60, 72, 30, 15, 30, 15°), not just group sizes.
    const keys = params.style === 'tree-holiday' && focus === null
        ? groups.flatMap((g) => [g.size, ...g.more.map((f) => f.key)])
        : groups.flatMap((g) => (focus === null ? [g.size] : g.key === focus ? [g.size, ...g.more.map((f) => f.key)] : []));
    return keys.flatMap((key) => {
        const place = placed(key);
        return place ? [{ key, text: text(key), ...place, ...(params.options?.cosmeticsJar ? { thin: true } : {}), ...(pacdora110090 ? { reference: true, thin: true, font: font * 0.62 } : {}) }] : [];
    });
}

/**
 * Where a tuck carton's flap sizes go: measured on the top flaps, the small sizes spread over both
 * tucks or both top dust flaps, for room. Empty on any other box.
 */
function tuckPlaces(result: DielineResult, params: BoxParams, side: BoxSide, font: number, half: (key: FlapKey) => number): FlapPlaces {
    const fields = flapFields(params);
    const sheetW = result.overallSize.width;
    const x = (v: number) => (side === 'inside' ? sheetW - v : v);
    const part = (id: string) => {
        const p = result.panels.find((q) => q.id === id);
        if (!p) return null;
        const b = bounds([side === 'inside' ? mirrorPolygonX(p.polygon, sheetW) : p.polygon]);
        const creaseXs = p.hinge ? [x(p.hinge.a.x), x(p.hinge.b.x)] : [b.minX, b.maxX];
        return { ...b, midX: (b.minX + b.maxX) / 2, creaseY: p.hinge?.a.y ?? b.maxY, creaseMinX: Math.min(...creaseXs), creaseMaxX: Math.max(...creaseXs) };
    };
    const [glue, tuck, lid, dust, wall] = ['glue', 'top-tuck', 'top-lid', 'top-dust-1', 'side-2'].map(part);
    if (!glue || !tuck || !lid || !dust || !wall) return {};
    const [tuck2, lid2] = ['bottom-tuck', 'bottom-lid'].map(part);
    const [side1, dust2] = ['side-1', 'top-dust-2'].map(part);
    if (!side1 || !dust2) return {};

    /** The dust flap's sloping side is the one away from the lid. */
    const slope = lid.midX < dust.midX ? { x: dust.maxX, s: 1 } : { x: dust.minX, s: -1 };
    /** The last side wall's free edge, where the bleed is measured. */
    const edge = wall.midX > sheetW / 2 ? { x: wall.maxX, s: 1 } : { x: wall.minX, s: -1 };

    const mm = (key: FlapKey) => fields[key].value * (fields[key].unit === 'in' ? 25.4 : 1);
    /** How far the tuck's corners are in from its sides' feet. */
    const tuckLean = (mm('tuck') - mm('lockOffset')) * Math.tan((fields.tuckAngle.value * Math.PI) / 180);

    /**
     * The end the lock cut's small sizes are shown on: the bottom tuck, or the top one (below what is
     * there already) on a bottom without a tuck. `d` points from the tuck into the lid.
     */
    const end = tuck2 && lid2 ? { tuck: tuck2, lid: lid2, d: -1, row: 0 } : { tuck, lid, d: 1, row: 1 };
    // Long numbers (inches) or a short lid: the two columns do not fit side by side, so they take turns.
    const lidKeys: FlapKey[] = ['lock', 'lockOffset', 'lockNotch', 'tuckGap'];
    const turns = Math.max(...lidKeys.map(half)) * 4 + font * 0.5 > lid.width;
    /** A place on a lid: in the left or right column, `row` rows in from the tuck's crease. */
    const onLid = (e: { tuck: typeof tuck; lid: typeof lid; d: number }, key: FlapKey, right: boolean, row: number): Pt => ({
        x: right ? e.lid.maxX - half(key) - 1 : e.lid.minX + half(key) + 1,
        y: e.tuck.creaseY + e.d * font * (1.8 + (turns ? row * 2 + (right ? 1 : 0) : row) * 1.8),
    });
    const lidEdgeY = end.d > 0 ? end.lid.minY : end.lid.maxY;

    /**
     * The dust flap's small sizes, as a column of numbers beside a wall corner, each with a lead to its
     * feature: those of the flap's lid end over the lid next to it (the first dust flap), those of its
     * far end over the wall before the other dust flap. `into` points from the corner into the flap.
     * With the lid on the front that far end is at the sheet's edge, where long numbers run off the
     * canvas: they go to the first dust flap's far end, and its round and angle to the other flap's.
     */
    /** How far the dust flap's own number, from its arrow (0.84 of the way across), reaches past the slope. */
    const past = font * 0.6 + half('dust') * 2 - dust.width * 0.84;
    const lidCorner = { x: slope.s > 0 ? side1.minX : side1.maxX, into: slope.s };
    const farAtEdge = slope.s !== edge.s;
    const farCorner = farAtEdge
        ? { x: slope.s > 0 ? side1.maxX : side1.minX, into: -slope.s, off: Math.max(0, past - font * 1.2) }
        : { x: slope.s > 0 ? wall.minX : wall.maxX, into: slope.s };
    const taper = farAtEdge ? { x: edge.s > 0 ? dust2.maxX : dust2.minX, s: edge.s } : slope;
    const beside = (corner: { x: number; into: number; off?: number }, key: FlapKey, row: number, x: number, y: number) => ({
        at: { x: corner.x - corner.into * (half(key) + font * 1.6 + (corner.off ?? 0)), y: dust.creaseY + font * 1.8 * row },
        to: { x: corner.x + corner.into * x, y: dust.creaseY - y },
    });

    return {
        glue: () => {
            const y = glue.minY + glue.height * 0.6;
            return { at: { x: glue.midX, y: y + font * 1.3 }, line: { a: { x: glue.minX, y }, b: { x: glue.maxX, y } } };
        },
        glueAngle: () => ({ at: { x: glue.midX, y: glue.minY - font * 1.0 } }),
        tuck: () => ({
            at: { x: tuck.midX + half('tuck') + font * 0.6, y: (tuck.minY + tuck.creaseY) / 2 },
            line: { a: { x: tuck.midX, y: tuck.minY }, b: { x: tuck.midX, y: tuck.creaseY } },
        }),
        tuckRadius: () => {
            const r = mm('tuckRadius') * 0.3;
            return {
                at: { x: tuck.midX, y: tuck.minY - font * 1.4 },
                to: { x: tuck.maxX - r - tuckLean, y: tuck.minY + r },
            };
        },
        // Beside the tuck, over the dust flap, and past the tuck's own number.
        tuckAngle: () => ({
            at: {
                x:
                    slope.s > 0
                        ? Math.max(lid.maxX + font * 1.4, tuck.midX + half('tuck') * 2 + font) + half('tuckAngle')
                        : lid.minX - half('tuckAngle') - font * 1.4,
                y: tuck.minY + font * 0.4,
            },
            to: { x: slope.s > 0 ? tuck.maxX - tuckLean / 2 : tuck.minX + tuckLean / 2, y: (tuck.minY + lid.minY) / 2 },
        }),
        tuckGap: () => ({ at: onLid({ tuck, lid, d: 1 }, 'tuckGap', true, 0), to: { x: lid.maxX - mm('tuckGap') / 2, y: lid.minY } }),
        lockOffset: () => ({ at: onLid(end, 'lockOffset', false, end.row), to: { x: end.tuck.creaseMinX, y: (end.tuck.creaseY + lidEdgeY) / 2 } }),
        lockNotch: () => ({ at: onLid(end, 'lockNotch', true, end.row), to: { x: end.tuck.creaseMaxX, y: end.tuck.creaseY + end.d * mm('lockNotch') } }),
        lockRadius: () => ({
            // Outside the bottom tuck, where nothing else is.
            at: end.row ? onLid(end, 'lockRadius', false, 2) : { x: end.tuck.midX, y: end.tuck.maxY + font * 1.4 },
            to: { x: end.row ? end.tuck.creaseMinX : end.tuck.creaseMaxX, y: lidEdgeY },
        }),
        lock: () => {
            const y = tuck.creaseY + font * 0.6;
            return { at: { x: lid.minX + half('lock') + 1, y: y + font * 1.2 }, line: { a: { x: lid.minX, y }, b: { x: tuck.creaseMinX, y } } };
        },
        dust: () => {
            // Beside the straight side, clear of the rounded corner.
            const lineX = slope.x - slope.s * dust.width * 0.84;
            return {
                at: { x: lineX + slope.s * (half('dust') + font * 0.6), y: dust.minY + dust.height * 0.55 },
                line: { a: { x: lineX, y: dust.minY }, b: { x: lineX, y: dust.creaseY } },
            };
        },
        dustAngle: () => {
            // Clear of the round's number, which is on that flap.
            const clear = farAtEdge ? Math.max(0, half('dustRadius') - dust2.width / 2) : 0;
            const x = taper.x + taper.s * (half('dustAngle') + font * 0.5 + clear);
            const y = dust.minY + dust.height * 0.55;
            // A long number on the flap (inches) reaches over the slope: the angle goes below the crease.
            const over = !farAtEdge && past > 0;
            return over ? { at: { x, y: dust.creaseY + font * 3.6 }, to: { x: slope.x - slope.s * dust.width * 0.08, y } } : { at: { x, y } };
        },
        dustRadius: () => {
            if (!farAtEdge) return { at: { x: slope.x, y: dust.minY - font * 1.3 } };
            const r = mm('dustRadius') * 0.3;
            const lean = (mm('dust') - mm('dustFoot')) * Math.tan((fields.dustAngle.value * Math.PI) / 180) + mm('dustShoulderWidth');
            return { at: { x: dust2.midX, y: dust2.minY + dust2.height * 0.55 }, to: { x: taper.x - taper.s * (lean + r), y: dust2.minY + r } };
        },
        dustLidTop: () => beside(lidCorner, 'dustLidTop', -2, mm('dustLidTop'), mm('dust')),
        dustLidGap: () => beside(lidCorner, 'dustLidGap', -1, mm('dustLidGap'), mm('dustLidFoot')),
        dustLidFoot: () => beside(lidCorner, 'dustLidFoot', 0, mm('dustLidGap') * 0.65, mm('dustLidFoot') * 0.5),
        dustRelief: () => beside(lidCorner, 'dustRelief', 1, mm('dustRelief'), mm('dustOffset') - mm('dustRelief')),
        dustOffset: () => ({
            at: { x: side1.midX, y: dust.creaseY + font * 1.8 },
            to: { x: lidCorner.x, y: dust.creaseY - mm('dustOffset') / 2 },
        }),
        dustShoulderWidth: () =>
            beside(farCorner, 'dustShoulderWidth', -2, mm('dustGap') + mm('dustShoulderWidth'), mm('dustFoot') + mm('dustShoulderHeight')),
        dustShoulderHeight: () =>
            beside(farCorner, 'dustShoulderHeight', -1, mm('dustGap') + mm('dustShoulderWidth') / 2, mm('dustFoot') + mm('dustShoulderHeight') / 2),
        dustFoot: () => beside(farCorner, 'dustFoot', 0, mm('dustGap'), mm('dustFoot') / 2),
        dustGap: () => beside(farCorner, 'dustGap', 1, mm('dustGap') / 2, 0),
        bleed: () => {
            const { value, unit } = fields.bleed;
            return bleedPlace(edge.x, edge.s, unit === 'in' ? value * 25.4 : value, wall.minY + wall.height * 0.5, half('bleed'), font);
        },
    };
}

/** Where a number is on the sheet, to find the one that was clicked. */
export type FlapLabelBox = { key: FlapKey; x: number; y: number; width: number; height: number };

export const flapLabelAt = (boxes: FlapLabelBox[], p: Pt) =>
    boxes.find((b) => Math.abs(p.x - b.x) <= b.width / 2 && Math.abs(p.y - b.y) <= b.height / 2);

export function flapMarkObjects(marks: FlapMark[], result: DielineResult, spread = false, trayStyle = false): {
    objects: FabricObject[];
    boxes: FlapLabelBox[];
    /** What each size is drawn with, to make it stand out (hintFlapMark). */
    parts: Map<FlapKey, FabricObject[]>;
} {
    const font = trayStyle ? Math.max(4, Math.max(result.overallSize.width, result.overallSize.height) * 0.026) : fontFor(result);
    const common = { selectable: false, evented: false, objectCaching: false, excludeFromExport: true } as const;
    const objects: FabricObject[] = [];
    const labels: FabricObject[] = [];
    const boxes: FlapLabelBox[] = [];
    const parts = new Map<FlapKey, FabricObject[]>();
    const placed: { left: number; right: number; top: number; bottom: number }[] = [];
    for (const { key, text, at: wanted, line, to, alsoTo, via, guide, font: itemFont, reference, readOnly, thin, keepPosition } of marks) {
        let at = wanted;
        const estimatedWidth = Math.max(font * 2, text.length * CHAR_EM * font + PAD_EM * font * 2);
        const labelHeight = font * 1.45;
        const overlaps = (x: number, y: number) => placed.some((r) =>
            x + estimatedWidth / 2 + 2 > r.left && x - estimatedWidth / 2 - 2 < r.right &&
            y + labelHeight / 2 + 2 > r.top && y - labelHeight / 2 - 2 < r.bottom,
        );
        if (spread && !keepPosition && overlaps(at.x, at.y)) {
            const offsets = Array.from({ length: 8 }, (_, i) => (i + 1) * font * 1.65).flatMap((d) =>
                [[0, -d], [0, d], [-d, 0], [d, 0], [-d, -d], [d, -d], [-d, d], [d, d]],
            );
            const spot = offsets.find(([dx, dy]) => !overlaps(at.x + dx, at.y + dy));
            if (spot) at = { x: at.x + spot[0], y: at.y + spot[1] };
        }
        placed.push({ left: at.x - estimatedWidth / 2 - 2, right: at.x + estimatedWidth / 2 + 2, top: at.y - labelHeight / 2 - 2, bottom: at.y + labelHeight / 2 + 2 });
        const from = objects.length;
        const color = reference ? '#008cff' : trayStyle ? '#0084ff' : COLOR;
        const labelFont = reference ? (itemFont ?? font) * 1.4 : (itemFont ?? font);
        if (guide) {
            objects.push(new Line([guide.a.x, guide.a.y, guide.b.x, guide.b.y], { ...common, stroke: color, strokeWidth: 0.65, strokeUniform: true }));
        }
        if (alsoTo) {
            objects.push(new Line([at.x, at.y, alsoTo.x, alsoTo.y], { ...common, stroke: color, strokeWidth: thin ? 0.65 : 1.25, strokeUniform: true }));
        }
        if (to) {
            const dot = labelFont * (thin ? 0.07 : 0.16);
            const start = via ? (Math.abs(via.x - at.x) < 0.01
                ? { x: at.x, y: at.y + Math.sign(via.y - at.y) * labelFont * 0.65 }
                : { x: at.x + (reference && key === 'mailerCornerRadius' ? -Math.sign(via.x - at.x) * labelFont * 0.7 : Math.sign(via.x - at.x) * labelFont * 0.7), y: reference && key === 'mailerCornerRadius' ? via.y : at.y }) : at;
            if (via) objects.push(new Line([start.x, start.y, via.x, via.y], { ...common, stroke: color, strokeWidth: thin ? 0.65 : 1.25, strokeUniform: true }));
            if (reference && key === 'mailerCornerRadius' && via) {
                objects.push(new Line([at.x, via.y - labelFont * 0.85, at.x, via.y], { ...common, stroke: color, strokeWidth: 1.25, strokeUniform: true }));
            }
            const origin = via ?? start;
            objects.push(new Line([origin.x, origin.y, to.x, to.y], { ...common, stroke: color, strokeWidth: thin ? 0.65 : 1.25, strokeUniform: true }));
            const arrowLeader = thin || key === 'trayRim' || key === 'trayInnerInset' || key === 'trayFoldOffset' || key.startsWith('fefco') || key.startsWith('telescope') || key === 'bleed' && !reference;
            if ((reference && (key === 'mailerLidAngle' || key === 'mailerLidRadius' || key === 'mailerFrontRadius')) || arrowLeader) {
                const dx = to.x - origin.x;
                const dy = to.y - origin.y;
                const length = Math.hypot(dx, dy) || 1;
                const ux = dx / length, uy = dy / length;
                const size = labelFont * 0.3;
                const bx = to.x - ux * size, by = to.y - uy * size;
                objects.push(new Path(`M ${to.x} ${to.y} L ${bx - uy * size * 0.4} ${by + ux * size * 0.4} L ${bx + uy * size * 0.4} ${by - ux * size * 0.4} Z`, { ...common, fill: color }));
            }
            if (!reference && !arrowLeader) objects.push(new Circle({ ...common, left: to.x, top: to.y, originX: 'center', originY: 'center', radius: dot, fill: color, strokeWidth: 0 }));
        }
        if (line && (line.a.x !== line.b.x || line.a.y !== line.b.y)) {
            const { a, b } = line;
            const span = Math.hypot(b.x - a.x, b.y - a.y);
            const [ux, uy] = [(b.x - a.x) / span, (b.y - a.y) / span];
            const head = Math.min(labelFont * (thin ? 0.25 : 0.45), span * 0.35);
            const wing = head * 0.42;
            objects.push(new Line([a.x, a.y, b.x, b.y], { ...common, stroke: color, strokeWidth: thin ? 0.65 : 1.75, strokeUniform: true }));
            for (const [p, s] of [
                // Arrow tips meet the two ends of the dimension, facing outward.
                [a, 1],
                [b, -1],
            ] as const) {
                const back = [1, -1].map((k) => `L ${p.x + s * head * ux - k * wing * uy} ${p.y + s * head * uy + k * wing * ux}`);
                objects.push(new Path(`M ${p.x} ${p.y} ${back.join(' ')} Z`, { ...common, fill: color }));
            }
        }
        const label = new FabricText(reference && key === 'mailerCornerRadius' ? '' : text, {
            ...common,
            left: at.x,
            top: at.y,
            originX: 'center',
            originY: 'center',
            fontSize: labelFont,
            fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
            fontWeight: reference ? '400' : '700',
            fill: reference ? color : LABEL_TEXT,
        });
        const width = label.width + PAD_EM * 2 * labelFont;
        const height = labelFont * 1.45;
        const chip = reference || trayStyle ? null : new Rect({ ...common, left: at.x, top: at.y, originX: 'center', originY: 'center', width, height, rx: font * 0.35, ry: font * 0.35, fill: COLOR, strokeWidth: 0 });
        if (chip) labels.push(chip);
        labels.push(label);
        parts.set(key, [...(parts.get(key) ?? []), ...objects.slice(from), ...(chip ? [chip] : [label])]);
        // A little slack around small numbers, so they are easy to hit.
        if (!readOnly) boxes.push({ key, x: at.x, y: at.y, width: width + labelFont * 0.3, height: height + labelFont * 0.3 });
    }
    return { objects: [...objects, ...labels], boxes, parts };
}

/** Makes one size stand out among the others (null: none). */
export function hintFlapMark(parts: Map<FlapKey, FabricObject[]>, hint: FlapKey | null): void {
    for (const [key, objects] of parts) {
        const color = key === hint ? HINT_COLOR : objects.some((o) => o instanceof FabricText) ? '#008cff' : COLOR;
        for (const o of objects) {
            o.set(o instanceof Line ? { stroke: color } : { fill: color });
            o.group?.set({ dirty: true });
        }
    }
}
