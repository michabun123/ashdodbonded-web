/*
 * The tally report form as plain data. Every change is a pure function, so the report table and the Sheet Tally cards
 * work on the same numbers and the rules can be tested without a browser.
 */
import type {LineData, ReportBody, RemarkData, Settings} from '../types';

export const ROWS = 15;
const REMARK_ROWS = 8;
export const TEXT_FIELDS = ['pageNumber', 'pageCount', 'vesselName', 'workManager', 'containerNumber', 'storekeeperName',
    'containerSize', 'customer', 'forkliftOperators', 'seal1', 'seal2', 'workers', 'manifest', 'gush',
    'unloadingDate', 'startTime', 'endTime', 'signature', 'closedByName', 'closedDate'] as const;
export const YES_NO = ['cleaningDone', 'hazmatLabelsRemoved', 'weighed', 'sorted'] as const;
export type TextField = typeof TEXT_FIELDS[number];
export type YesNoField = typeof YES_NO[number];
const NUMERIC = new Set<string>(['pageNumber', 'pageCount']);

/** counts: whole lanes of Form.lane cells. approved: an employee confirmed that the item is complete. issue: a problem was recorded, the note says what it is.
 *  labelsPrinted: the count for which labels were printed (the labels themselves are per pallet, see labelsOf). partial: finished with less than declared, the note says why. */
export interface Line { packageType: string; marks: string; counts: string[]; pallets: string; manualPallets: boolean; note: string; approved: boolean; issue: boolean; labelsPrinted: number; partial: boolean }
export interface Remark { key: number; lineNo: string; damage: string; quantity: string; keep: boolean }
export interface Form {
    direction: 'IMPORT' | 'EXPORT'; text: Record<TextField, string>; yesNo: Record<YesNoField, '' | 'true' | 'false'>;
    lane: number; lines: Line[]; remarks: Remark[];
    /** A Sheet Tally stands behind the report: its items are counted piece by piece, see standsAlone in packing.ts. */
    sheet?: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');
export const today = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;   // the clerk's own day, not UTC
const clock = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

let remarkKey = 0;
export const newRemark = (lineNo: number, data: Partial<RemarkData> = {}, keep = false): Remark =>
    ({key: ++remarkKey, lineNo: String(data.lineNo ?? lineNo), damage: data.damageRemark ?? '', quantity: data.quantityRemark ?? '', keep});

// ---------------------------------------------------------------- reading values
export const loads = (l: Line) => l.counts.flatMap((v, column) => v === '' ? [] : [{column, qty: Number(v) || 0}]);
export const lineTotal = (l: Line) => loads(l).reduce((s, c) => s + c.qty, 0);
export const isFilled = (l: Line) => l.marks.trim() !== '' || l.note.trim() !== '' || l.issue || l.counts.some(v => v !== '');
/** One pallet / cage per load, unless typed by hand. */
export const palletsOf = (l: Line) => l.manualPallets ? l.pallets : String(loads(l).length || '');

export function totals(f: Form) {
    return f.lines.reduce((t, l) => ({
        packages: t.packages + lineTotal(l), loads: t.loads + loads(l).length,
        pallets: t.pallets + (Number(palletsOf(l)) || 0), lines: t.lines + (isFilled(l) ? 1 : 0)
    }), {packages: 0, loads: 0, pallets: 0, lines: 0});
}

/** "4 × 15 + 12 =": equal loads in a row are grouped, so the worker sees how the total was reached. */
export function formula(l: Line): string {
    const parts: {v: number; n: number}[] = [];
    loads(l).forEach(({qty}) => { const last = parts.at(-1); last?.v === qty ? last.n++ : parts.push({v: qty, n: 1}); });
    return loads(l).length > 1 ? parts.map(p => p.n > 1 ? `${p.n} × ${p.v}` : p.v).join(' + ') + ' =' : '';
}

// ---------------------------------------------------------------- changes
const blankLine = (lane: number): Line => ({packageType: '', marks: '', counts: Array(lane).fill(''), pallets: '', manualPallets: false, note: '', approved: false, issue: false, labelsPrinted: 0, partial: false});
/** Every line has its own lanes: as many as its loads need, and one more as soon as no cell is free (up to the maximum). */
function inLanes(counts: string[], lane: number, max: number): string[] {
    const used = counts.findLastIndex(v => v !== '') + 1;
    let size = Math.max(1, Math.ceil(used / lane)) * lane;
    if (used === size && !counts.slice(0, used).includes('')) size += lane;
    return Array.from({length: Math.min(size, Math.max(max, used))}, (_, i) => counts[i] ?? '');
}
export const patchLine = (f: Form, line: number, patch: Partial<Line>): Form =>
    ({...f, lines: f.lines.map((l, i) => i === line - 1 ? {...l, ...patch} : l)});
const started = (f: Form): Form => f.text.startTime ? f : {...f, text: {...f.text, startTime: clock()}};

/** First touch of a row: the usual package type is chosen and the work has started. */
export function touchLine(f: Form, line: number, s: Settings, counting = true): Form {
    const l = f.lines[line - 1];
    const g = !l.packageType && s.packageTypes.length ? patchLine(f, line, {packageType: s.packageTypes[0].code}) : f;
    return counting ? started(g) : g;
}

export function setCount(f: Form, line: number, column: number, value: string, s: Settings): Form {
    const l = f.lines[line - 1];
    if (l.counts[column] === value) return f;
    // another count needs other labels and another approval
    return patchLine(f, line, {approved: false, partial: false, labelsPrinted: 0, counts: inLanes(l.counts.map((v, i) => i === column ? value : v), f.lane, s.maxColumns)});
}

/** The next free cell of a line; -1 when the line is full. */
export const freeColumn = (f: Form, line: number) => f.lines[line - 1].counts.indexOf('');

/** One load counted on a Sheet Tally card: written into the report line exactly as if it was typed there. */
export function addLoad(f: Form, line: number, qty: number, marks: string, s: Settings): {form: Form; column: number} | null {
    const column = freeColumn(f, line);
    if (column < 0) return null;
    const g = f.lines[line - 1].marks ? f : patchLine(f, line, {marks});
    return {form: started(setCount(g, line, column, String(qty), s)), column};
}

/** The state of a line before it became complete. It can be restored while the complete count is still there. */
export interface Rollback { before: Line; counts: string; startTime: string }
const countsOf = (l: Line) => JSON.stringify(loads(l));
export const rollbackFor = (before: Form, after: Form, line: number): Rollback =>
    ({before: before.lines[line - 1], counts: countsOf(after.lines[line - 1]), startTime: before.text.startTime});
export const canRollBack = (f: Form, line: number, r?: Rollback): r is Rollback => !!r && countsOf(f.lines[line - 1]) === r.counts;
/**
 * Back to the count before, also to "closed with a condition" when it was. What was written since then stays: note, problem,
 * marks and package type. The labels of the earlier count are valid only for the same package type.
 */
export function rollBack(f: Form, line: number, r: Rollback): Form {
    const {counts, pallets, manualPallets, packageType, labelsPrinted, partial} = r.before, same = packageType === f.lines[line - 1].packageType;
    const g = patchLine(f, line, {counts, pallets, manualPallets, approved: false, labelsPrinted: same ? labelsPrinted : 0, partial: same && partial});
    return totals(g).loads ? g : {...g, text: {...g.text, startTime: r.startTime}};      // nothing is counted: the work has not started
}

export function setDamage(f: Form, line: number, damage: string): Form {
    const at = f.remarks.findIndex(r => Number(r.lineNo) === line);
    if (at < 0) return damage ? {...f, remarks: [...f.remarks, newRemark(line, {damageRemark: damage})]} : f;
    return {...f, remarks: f.remarks.map((r, i) => i === at ? {...r, damage} : r)};
}

// ---------------------------------------------------------------- server data <-> form
export function toForm(data: Partial<ReportBody> | null, s: Settings, storekeeper = ''): Form {
    const d = data ?? {direction: 'IMPORT', unloadingDate: today(), pageNumber: 1, pageCount: 1, storekeeperName: storekeeper};
    const given = (d.lines ?? []) as LineData[], remarks = (d.remarks ?? []) as RemarkData[];
    const lane = s.minColumns;
    const lines = Array.from({length: ROWS}, (_, i) => {
        const l = given.find(x => x.lineNo === i + 1), line = blankLine(lane);
        if (!l) return line;
        line.packageType = l.packageType ?? '';
        line.marks = l.marks ?? '';
        line.counts = inLanes((l.counts ?? []).map(v => v == null ? '' : String(v)), lane, s.maxColumns);
        line.note = l.note ?? '';
        line.approved = l.approved === true;
        line.issue = l.issue === true;
        line.labelsPrinted = l.labelsPrinted ?? 0;
        line.partial = l.partial === true;
        line.pallets = l.pallets == null ? '' : String(l.pallets);
        line.manualPallets = l.pallets != null && l.pallets !== loads(line).length;
        return line;
    });
    return {
        direction: d.direction ?? 'IMPORT', lane, lines,
        text: Object.fromEntries(TEXT_FIELDS.map(k => [k, d[k] == null ? '' : String(d[k]).slice(0, k.endsWith('Time') ? 5 : undefined)])) as Form['text'],
        yesNo: Object.fromEntries(YES_NO.map(k => [k, d[k] == null ? '' : String(d[k])])) as Form['yesNo'],
        remarks: [...remarks.map((r, i) => newRemark(i + 1, r)),
            ...Array.from({length: Math.max(0, REMARK_ROWS - remarks.length)}, (_, i) => newRemark(remarks.length + i + 1))]
    };
}

export function toBody(f: Form): ReportBody {
    const body: ReportBody = {direction: f.direction, lines: [], remarks: []};
    TEXT_FIELDS.forEach(k => { const v = f.text[k].trim(); body[k] = v === '' ? null : NUMERIC.has(k) ? Number(v) : v; });
    YES_NO.forEach(k => { body[k] = f.yesNo[k] === '' ? null : f.yesNo[k] === 'true'; });
    body.lines = f.lines.flatMap((l, i) => isFilled(l) ? [{
        lineNo: i + 1, packageType: l.packageType || null, marks: l.marks || null,
        counts: l.counts.map(v => v === '' ? null : Number(v)), pallets: palletsOf(l) === '' ? null : Number(palletsOf(l)),
        note: l.note.trim() || null, approved: l.approved, issue: l.issue, labelsPrinted: l.labelsPrinted, partial: l.partial
    }] : []);
    body.remarks = f.remarks.filter(r => r.damage || r.quantity)
        .map(r => ({lineNo: Number(r.lineNo) || 1, damageRemark: r.damage || null, quantityRemark: r.quantity || null}));
    return body;
}
