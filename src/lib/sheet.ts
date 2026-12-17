import type {ReportSummary, SheetItem} from '../types';
import {lineTotal, type Form, type Line} from './form';

/** waiting = the count is complete, an employee has not approved it yet. issue = an employee recorded a problem, whatever the count is.
 *  partial = finished with less than declared. */
export type ItemState = 'none' | 'started' | 'waiting' | 'done' | 'over' | 'issue' | 'partial';
/** State -> text key and icon. Colour is never the only sign. */
export const ITEM_STATES: Record<ItemState, [string, string]> = {none: ['stNone', 'hourglass_top'], started: ['stStarted', 'pending'],
    waiting: ['stWaiting', 'pending_actions'], done: ['stDone', 'check_circle'], over: ['stOver', 'error'], issue: ['stIssue', 'report_problem'],
    partial: ['stPartial', 'incomplete_circle']};

const GOODS_ICONS: [RegExp, string][] = [[/furn|chair|table|sofa/i, 'chair'], [/pizza|oven/i, 'local_pizza'], [/pipe|tube/i, 'plumbing'],
    [/valve|cylinder/i, 'valve'], [/crate|plast/i, 'deployed_code'], [/cloth|textil|shoe|garment/i, 'apparel'], [/food|drink|wine|beer/i, 'restaurant'],
    [/chemic|paint|acid/i, 'science'], [/elect|cable|lamp|light/i, 'bolt'], [/machin|engine|motor|parts/i, 'precision_manufacturing'],
    [/paper|book|print/i, 'menu_book'], [/toy|game/i, 'toys'], [/medic|pharm/i, 'medication'], [/tyre|tire|wheel|auto|car\b/i, 'tire_repair'],
    [/glass|ceram|tile/i, 'grid_view'], [/wood|timber/i, 'forest']];

export const num = (n: unknown, digits = 0) => Number(n ?? 0).toLocaleString('en-US', {minimumFractionDigits: digits, maximumFractionDigits: 3});
export const percent = (a: number, b: number) => b ? Math.min(100, Math.round(a / b * 100)) : 0;
export function stateOf(line: Line, declared: number): ItemState {
    const actual = lineTotal(line);
    if (line.issue) return 'issue';
    if (actual > declared) return 'over';
    if (actual === declared) return line.approved ? 'done' : 'waiting';
    if (actual === 0) return 'none';
    return line.partial && line.note.trim() ? 'partial' : 'started';
}
export const goodsName = (i: SheetItem) => (i.goods ?? '').replace(/^\s*STC\s*[;:,]\s*/i, '') || i.consignee || i.marks || `#${i.lineNo}`;
export const goodsIcon = (i: SheetItem) => GOODS_ICONS.find(([re]) => re.test(i.goods ?? ''))?.[1] ?? 'package_2';

/** ISO 6346: the last digit of a container number checks the rest. null = not a full number yet. */
export function containerCheck(text: string): boolean | null {
    const c = text.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!/^[A-Z]{4}\d{7}$/.test(c)) return null;
    const value = (ch: string) => {
        if (/\d/.test(ch)) return Number(ch);
        const n = ch.charCodeAt(0) - 55;
        return n + Math.floor((n - 1) / 10);                  // 11, 22 and 33 are skipped
    };
    const sum = [...c.slice(0, 10)].reduce((s, ch, i) => s + value(ch) * 2 ** i, 0);
    return sum % 11 % 10 === Number(c[10]);
}

export const parseNumber = (v: string) => { const s = v.replace(/[,\s]/g, ''); return s === '' ? null : Number(s); };

/** Progress of the open container from the numbers on the screen, with the same rules as the server's list. completed = approved or partially done; waiting = lines to approve. */
export function liveProgress(items: SheetItem[], f: Form) {
    const actual = items.map(i => lineTotal(f.lines[i.lineNo - 1])), states = items.map(i => stateOf(f.lines[i.lineNo - 1], i.declared));
    return {items: items.length, completedItems: states.filter(s => s === 'done' || s === 'partial').length, declared: items.reduce((s, i) => s + i.declared, 0), actual: actual.reduce((a, b) => a + b, 0),
        waiting: items.filter((_, n) => states[n] === 'waiting').map(i => i.lineNo)};
}

/** State of a container in the side list. "ready" = everything is counted and approved, but the report is still open. */
export function reportState(r: Pick<ReportSummary, 'status' | 'sheet'>): 'none' | 'started' | 'ready' | 'done' {
    if (r.status === 'CLOSED') return r.sheet ? 'done' : 'ready';             // without a sheet it is "completed" and can be opened again
    if (!r.sheet) return 'started';
    if (r.sheet.items > 0 && r.sheet.completedItems === r.sheet.items) return 'ready';
    return r.sheet.actual > 0 ? 'started' : 'none';
}
