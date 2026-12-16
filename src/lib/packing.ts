/*
 * What stands behind every load of a report line: 32 cartons on pallet 1, 34 on pallet 2, one whole pallet. The Sheet Tally
 * shows these loads under the item, so a number typed in the Tally Report is seen there at once.
 * Reports of version 24 also wrote parts into the quantity remark; they are still read, so old loads keep their own type:
 *   "4 PAL × 20 CTN = 80 CTN"    the cartons are counted: 4 loads of 20
 *   "4 PAL × 20 CTN (80 CTN)"    the pallets are counted: 1 load of 4
 *   "3 DRUM"                     3 packages of another type than the line has
 */
import type {Settings} from '../types';
import {loads, palletsOf, patchLine, setCount, type Form} from './form';

export const PALLET = 'PAL';
const CARTON = 'CTN', STANDS_ALONE = new Set([PALLET, 'CAGE', 'CRADLE']);
/**
 * Does every piece move by itself? On a Sheet Tally everything but cartons does: 3 cases entered at once are 3 pallet places.
 * Cartons share a pallet, one pallet per load. A report written by hand keeps its old rule: the cell is what stood on one pallet.
 */
export const standsAlone = (type: string, sheet = false) => sheet ? type !== CARTON : STANDS_ALONE.has(type);
const SEPARATOR = '; ', CODE = '([A-Z0-9_-]+)';
const INNER = new RegExp(`^(\\d+) ${CODE} × (\\d+) ${CODE} = \\d+ ${CODE}$`), OUTER = new RegExp(`^(\\d+) ${CODE} × (\\d+) ${CODE} \\(\\d+ ${CODE}\\)$`);
const PLAIN = new RegExp(`^(\\d+) ${CODE}$`);

interface Part { text: string; type: string; loads: number[]; pallets: number }

const remarkOf = (f: Form, line: number) => f.remarks.find(r => Number(r.lineNo) === line)?.quantity ?? '';
function readPart(text: string): Part | null {
    let m = INNER.exec(text);
    if (m) return {text, type: m[4], loads: Array(Number(m[1])).fill(Number(m[3])), pallets: Number(m[1])};
    m = OUTER.exec(text);
    if (m) return {text, type: m[2], loads: [Number(m[1])], pallets: Number(m[1])};
    m = PLAIN.exec(text);
    return m && {text, type: m[2], loads: [Number(m[1])], pallets: m[2] === PALLET ? Number(m[1]) : 1};
}
/** The parts in the remark of a line; other text there belongs to the clerk and is never touched. */
export const partsOf = (f: Form, line: number) => remarkOf(f, line).split(SEPARATOR).flatMap(t => readPart(t) ?? []);

/** One load as the Sheet Tally shows it; pallet = which pallet of the item it is, null when the type stands by itself. */
export interface LoadLine { column: number; qty: number; type: string; pallet: number | null }
export function loadLines(f: Form, line: number): LoadLine[] {
    const l = f.lines[line - 1], all = loads(l).map(x => ({...x, type: l.packageType, own: false}));
    partsOf(f, line).forEach(p => p.loads.forEach(q => {
        const load = all.findLast(x => !x.own && x.qty === q);
        if (load) { load.type = p.type; load.own = true; }
    }));
    let pallet = 0;
    return all.map(({column, qty, type}) => ({column, qty, type, pallet: type && !standsAlone(type, f.sheet) ? ++pallet : null}));
}

function setRemark(f: Form, line: number, quantity: string): Form {
    return {...f, remarks: f.remarks.map(r => Number(r.lineNo) === line ? {...r, quantity} : r)};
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

/** Pallets that follow from the count: as written in the parts; of the rest every piece that moves by itself, or one per load. */
function expectedPallets(f: Form, line: number): number {
    const l = f.lines[line - 1], parts = partsOf(f, line), single = f.sheet ? standsAlone(l.packageType, true) : l.packageType === PALLET;
    const rest = parts.reduce<number[]>((left, p) => without(left, p.loads) ?? left, loads(l).map(x => x.qty));
    return parts.reduce((s, p) => s + p.pallets, 0) + rest.reduce((s, q) => s + (single ? q : q || !f.sheet ? 1 : 0), 0);
}

/** Keeps the pallet number in step with a change, unless somebody typed another number by hand. */
export function keepPallets(before: Form, after: Form, line: number): Form {
    const l = after.lines[line - 1];
    if ((Number(palletsOf(before.lines[line - 1])) || 0) !== expectedPallets(before, line)) return after;
    const pallets = expectedPallets(after, line), manualPallets = pallets !== loads(l).length;
    return patchLine(after, line, {manualPallets, pallets: manualPallets ? String(pallets) : ''});
}

/**
 * Lines counted before version 30 have one pallet per load, also for pieces that move by themselves. They are corrected when an
 * open report is loaded; what was printed or approved stays as it was.
 */
export function refreshPallets(f: Form): Form {
    return f.lines.reduce((g, l, i) => {
        if (!g.sheet || l.manualPallets || l.labelsPrinted || l.approved || l.partial || !loads(l).length) return g;
        const pallets = expectedPallets(g, i + 1);
        return pallets === loads(l).length ? g : patchLine(g, i + 1, {manualPallets: true, pallets: String(pallets)});
    }, f);
}

/** One label: the pallet it is for and how many packages stand on it (null = a piece by itself, or not known). */
export interface Label { pallet: number; qty: number | null; type: string }
/**
 * As many labels (madbekot) as pallets, always: 3 pallets are 3 labels, 35 cartons as 15 + 15 + 5 too. The loads only say whether
 * the item is complete. A number of pallets set by hand wins over the count.
 */
export function labelsOf(f: Form, line: number): Label[] {
    const l = f.lines[line - 1], typed = Number(palletsOf(l)) || 0;
    if (typed && typed !== expectedPallets(f, line)) return Array.from({length: typed}, (_, i) => ({pallet: i + 1, qty: null, type: l.packageType}));
    return loadLines(f, line).flatMap((x): Omit<Label, 'pallet'>[] => standsAlone(x.type, f.sheet) ? Array(x.qty).fill({qty: null, type: x.type})
        : x.qty ? [{qty: x.qty, type: x.type}] : []).map((x, i) => ({...x, pallet: i + 1}));
}
/** Another number of labels (other package type, pallets typed by hand) needs printing and approving again. */
export function keepLabels(before: Form, after: Form, line: number): Form {
    const l = after.lines[line - 1];
    return (l.labelsPrinted || l.approved || l.partial) && labelsOf(before, line).length !== labelsOf(after, line).length
        ? patchLine(after, line, {labelsPrinted: 0, approved: false, partial: false}) : after;
}

const dropPart = (f: Form, line: number, text: string): Form => {
    const all = remarkOf(f, line).split(SEPARATOR), at = all.lastIndexOf(text);
    return at < 0 ? f : setRemark(f, line, all.filter((_, i) => i !== at).join(SEPARATOR));
};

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
