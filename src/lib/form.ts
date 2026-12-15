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

export interface Line { packageType: string; marks: string; counts: string[]; pallets: string; manualPallets: boolean }
export interface Remark { key: number; lineNo: string; damage: string; quantity: string; keep: boolean }
export interface Form {
    direction: 'IMPORT' | 'EXPORT'; text: Record<TextField, string>; yesNo: Record<YesNoField, '' | 'true' | 'false'>;
    cols: number; lines: Line[]; remarks: Remark[];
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
export const isFilled = (l: Line) => l.marks.trim() !== '' || l.counts.some(v => v !== '');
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
const blankLine = (cols: number): Line => ({packageType: '', marks: '', counts: Array(cols).fill(''), pallets: '', manualPallets: false});
const withCols = (f: Form, cols: number): Form => cols <= f.cols ? f
    : {...f, cols, lines: f.lines.map(l => ({...l, counts: [...l.counts, ...Array(cols - l.counts.length).fill('')]}))};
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
    const g = patchLine(f, line, {counts: f.lines[line - 1].counts.map((v, i) => i === column ? value : v)});
    // a full row opens one more column for everybody, up to the configured maximum
    return value !== '' && column === g.cols - 1 && g.cols < s.maxColumns ? withCols(g, g.cols + 1) : g;
}

/** The next free column of a line (opening one if needed); null when the line is full. */
export function freeColumn(f: Form, line: number, s: Settings): {form: Form; column: number} | null {
    const at = f.lines[line - 1].counts.indexOf('');
    if (at >= 0) return {form: f, column: at};
    return f.cols < s.maxColumns ? {form: withCols(f, f.cols + 1), column: f.cols} : null;
}

/** One load counted on a Sheet Tally card: written into the report line exactly as if it was typed there. */
export function addLoad(f: Form, line: number, qty: number, marks: string, s: Settings): {form: Form; column: number} | null {
    const free = freeColumn(f, line, s);
    if (!free) return null;
    const g = free.form.lines[line - 1].marks ? free.form : patchLine(free.form, line, {marks});
    return {form: started(setCount(g, line, free.column, String(qty), s)), column: free.column};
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
    const widest = Math.max(0, ...given.map(l => (l.counts ?? []).length));
    const cols = Math.min(Math.max(s.minColumns, widest + 1), s.maxColumns);
    const lines = Array.from({length: ROWS}, (_, i) => {
        const l = given.find(x => x.lineNo === i + 1), line = blankLine(cols);
        if (!l) return line;
        line.packageType = l.packageType ?? '';
        line.marks = l.marks ?? '';
        line.counts = line.counts.map((_, c) => l.counts?.[c] == null ? '' : String(l.counts[c]));
        line.pallets = l.pallets == null ? '' : String(l.pallets);
        line.manualPallets = l.pallets != null && l.pallets !== loads(line).length;
        return line;
    });
    return {
        direction: d.direction ?? 'IMPORT', cols, lines,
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
        counts: l.counts.map(v => v === '' ? null : Number(v)), pallets: palletsOf(l) === '' ? null : Number(palletsOf(l))
    }] : []);
    body.remarks = f.remarks.filter(r => r.damage || r.quantity)
        .map(r => ({lineNo: Number(r.lineNo) || 1, damageRemark: r.damage || null, quantityRemark: r.quantity || null}));
    return body;
}
