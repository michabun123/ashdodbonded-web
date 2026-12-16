/*
 * How an item is packed: "4 PAL", "4 PAL × 20 CTN". The count itself stays in the load columns of the report line. What the
 * columns cannot say is written as short parts into the quantity remark of the same line, so it is saved, printed and
 * readable without this program:
 *   "4 PAL × 20 CTN = 80 CTN"    the cartons are counted: 4 loads of 20
 *   "4 PAL × 20 CTN (80 CTN)"    the pallets are counted: 1 load of 4
 *   "3 DRUM"                     3 packages of another type than the line has
 */
import type {Settings} from '../types';
import {addLoad, lineTotal, loads, newRemark, palletsOf, patchLine, setCount, type Form} from './form';

export const PALLET = 'PAL';
const MAX_REMARK = 500, SEPARATOR = '; ', CODE = '([A-Z0-9_-]+)';
const INNER = new RegExp(`^(\\d+) ${CODE} × (\\d+) ${CODE} = \\d+ ${CODE}$`), OUTER = new RegExp(`^(\\d+) ${CODE} × (\\d+) ${CODE} \\(\\d+ ${CODE}\\)$`);
const PLAIN = new RegExp(`^(\\d+) ${CODE}$`);

/** qty packages of a type; inside = what is on each of them; countInside = those are what the paper declares. */
export interface Packing { type: string; qty: number; inside?: {type: string; qty: number}; countInside?: boolean }
interface Part { text: string; loads: number[]; pallets: number }

const remarkOf = (f: Form, line: number) => f.remarks.find(r => Number(r.lineNo) === line)?.quantity ?? '';
function readPart(text: string): Part | null {
    let m = INNER.exec(text);
    if (m) return {text, loads: Array(Number(m[1])).fill(Number(m[3])), pallets: Number(m[1])};
    m = OUTER.exec(text);
    if (m) return {text, loads: [Number(m[1])], pallets: Number(m[1])};
    m = PLAIN.exec(text);
    return m && {text, loads: [Number(m[1])], pallets: m[2] === PALLET ? Number(m[1]) : 1};
}
/** The parts of a line that were written here; other text in the remark belongs to the clerk and is never touched. */
export const partsOf = (f: Form, line: number) => remarkOf(f, line).split(SEPARATOR).flatMap(t => readPart(t) ?? []);

export interface Entry { text: string; qty: number; part: boolean; column: number }
/** What was added to a line, one entry for each thing that can be removed: the written parts, then the other loads. */
export function entriesOf(f: Form, line: number): Entry[] {
    const l = f.lines[line - 1], rest = loads(l);
    const parts = partsOf(f, line).map(p => {
        p.loads.forEach(q => { const at = rest.findLastIndex(x => x.qty === q); if (at >= 0) rest.splice(at, 1); });
        return {text: p.text, qty: p.loads.reduce((a, b) => a + b, 0), part: true, column: -1};
    });
    return [...parts, ...rest.map(x => ({text: `${x.qty} ${l.packageType}`.trim(), qty: x.qty, part: false, column: x.column}))];
}

function setRemark(f: Form, line: number, quantity: string): Form {
    const at = f.remarks.findIndex(r => Number(r.lineNo) === line);
    if (at < 0) return quantity ? {...f, remarks: [...f.remarks, newRemark(line, {quantityRemark: quantity})]} : f;
    return {...f, remarks: f.remarks.map((r, i) => i === at ? {...r, quantity} : r)};
}

/** Takes the given loads out of a list; null when one of them is not there. */
function without(all: number[], used: number[]): number[] | null {
    const rest = [...all];
    for (const q of used) {
        const at = rest.lastIndexOf(q);
        if (at < 0) return null;
        rest.splice(at, 1);
    }
    return rest;
}

/** Pallets that follow from the loads: as written in the parts; of the rest one per load, or each one of a PAL line. */
function expectedPallets(f: Form, line: number): number {
    const l = f.lines[line - 1], parts = partsOf(f, line);
    const rest = parts.reduce<number[]>((left, p) => without(left, p.loads) ?? left, loads(l).map(x => x.qty));
    return parts.reduce((s, p) => s + p.pallets, 0) + rest.reduce((s, q) => s + (l.packageType === PALLET ? q : 1), 0);
}

/** Keeps the pallet number in step with a change, unless somebody typed another number by hand. */
export function keepPallets(before: Form, after: Form, line: number): Form {
    const l = after.lines[line - 1];
    if ((Number(palletsOf(before.lines[line - 1])) || 0) !== expectedPallets(before, line)) return after;
    const pallets = expectedPallets(after, line), manualPallets = pallets !== loads(l).length;
    return patchLine(after, line, {manualPallets, pallets: manualPallets ? String(pallets) : ''});
}

export const insideTotal = (p: Packing) => p.inside ? p.qty * p.inside.qty : 0;
export const packingText = (p: Packing) => `${p.qty} ${p.type}${p.inside ? ` × ${p.inside.qty} ${p.inside.type}` : ''}`;

/** Several packings at once: all of them or, when one does not fit, none. */
export const addPackings = (f: Form, line: number, all: Packing[], marks: string, s: Settings): Form | null =>
    all.reduce<Form | null>((g, p) => g && addPacking(g, line, p, marks, s), f);

/** Adds packages to a line; null when there is no room for the loads or for the remark. */
export function addPacking(f: Form, line: number, p: Packing, marks: string, s: Settings): Form | null {
    const inner = !!p.inside && !!p.countInside, counted = inner ? p.inside!.type : p.type;
    const before = f.lines[line - 1];
    let g: Form = lineTotal(before) === 0 || !before.packageType ? patchLine(f, line, {packageType: counted}) : f;
    for (const qty of inner ? Array<number>(p.qty).fill(p.inside!.qty) : [p.qty]) {
        const added = addLoad(g, line, qty, marks, s);
        if (!added) return null;
        g = added.form;
    }
    const total = insideTotal(p);
    const part = p.inside ? `${p.qty} ${p.type} × ${p.inside.qty} ${p.inside.type} ${inner ? `= ${total} ${p.inside.type}` : `(${total} ${p.inside.type})`}`
        : g.lines[line - 1].packageType !== p.type ? `${p.qty} ${p.type}` : '';
    if (part) {
        const remark = [remarkOf(g, line).trim(), part].filter(Boolean).join(SEPARATOR);
        if (remark.length > MAX_REMARK) return null;
        g = setRemark(g, line, remark);
    }
    return keepPallets(f, g, line);
}

const dropPart = (f: Form, line: number, text: string): Form => {
    const all = remarkOf(f, line).split(SEPARATOR), at = all.lastIndexOf(text);
    return at < 0 ? f : setRemark(f, line, all.filter((_, i) => i !== at).join(SEPARATOR));
};
const dropLoad = (f: Form, line: number, qty: number, s: Settings): Form => {
    const load = loads(f.lines[line - 1]).filter(l => l.qty === qty).at(-1);
    return load ? setCount(f, line, load.column, '', s) : f;
};

/** Removes a part together with its loads. */
export function removePart(f: Form, line: number, text: string, s: Settings): Form {
    const part = readPart(text);
    if (!part) return f;
    return keepPallets(f, dropPart(part.loads.reduce((g, q) => dropLoad(g, line, q, s), f), line, text), line);
}

/** Removes one load; a part that lost its loads is no longer true and goes too (its other loads stay). */
export function removeOneLoad(f: Form, line: number, column: number, s: Settings): Form {
    let g = setCount(f, line, column, '', s);
    let left = loads(g.lines[line - 1]).map(l => l.qty);
    for (const p of partsOf(g, line)) {
        const rest = without(left, p.loads);
        if (rest) left = rest; else g = dropPart(g, line, p.text);
    }
    return keepPallets(f, g, line);
}
