import {memo, useSyncExternalStore} from 'react';
import type {MouseEvent} from 'react';
import {editForm, editLine, openAddLoad, openDialog, requestApproval, showInSheet} from '../actions';
import {formula, isFilled, lineTotal, loads, palletsOf, patchLine, setCount, totals, touchLine, type Line} from '../lib/form';
import {ITEM_STATES, stateOf} from '../lib/sheet';
import {IssueButton} from './IssueDialog';
import {get, PHONE, useApp, useT} from '../store';
import type {PackageType} from '../types';
import {ContactManager} from './ContactManager';
import {Icon, useFlash} from './ui';

/** The package type's name in the screen language (English / Russian fall back to the Hebrew one). */
export const typeName = (p: PackageType, lang: string) => (lang === 'en' && p.nameEn) || (lang === 'ru' && p.nameRu) || p.name || '';

const onPhone = (changed: () => void) => { PHONE.addEventListener('change', changed); return () => PHONE.removeEventListener('change', changed); };

/**
 * The 15 lines of the paper form. A line with more than ten loads takes a second row of ten, and the lines below move down.
 * On a phone CSS turns every line into one card; data-label names its cells.
 */
export function LinesTable() {
    const form = useApp(s => s.form), types = useApp(s => s.settings.packageTypes);
    const t = useT(), sum = totals(form), lane = form.lane, phone = useSyncExternalStore(onPhone, () => PHONE.matches);
    const items = useApp(s => s.current?.sheet?.items);
    const last = form.lines.reduce((n, l, i) => isFilled(l) || l.packageType ? i : n, -1);
    return <>{items && <p className="tap-hint"><Icon name="touch_app"/> {t('doubleTapLine')}</p>}<div className="table-wrap">
        <table className="tally" id="linesTable">
            <thead>
            <tr>
                <th rowSpan={2} className="c-no">{t('lineNo')}</th>
                <th rowSpan={2} className="c-type"><span>{t('packageType')}</span><button type="button" className="th-help" title={t('guideTitle')} aria-label={t('guideTitle')} onClick={() => openDialog('guide')}><span className="msr" aria-hidden="true">help</span></button></th>
                <th rowSpan={2} className="c-marks">{t('marks')}</th>
                <th colSpan={lane + 2}>{t('packages')}</th>
                <th rowSpan={2} className="c-pallets">{t('pallets')}</th>
                <th rowSpan={2} className="c-note">{t('notes')}</th>
            </tr>
            <tr id="countHead">{Array.from({length: lane}, (_, i) => <th key={i} className="c-cnt">{i + 1}</th>)}<th className="c-add"/><th className="c-tot">{t('total')}</th></tr>
            </thead>
            <tbody id="linesBody">{form.lines.map((l, i) => <Row key={i} no={i + 1} line={l} spare={i > last + 1} types={types} lane={phone ? l.counts.length : lane}
                declared={items?.find(x => x.lineNo === i + 1)?.declared}/>)}</tbody>
            <tfoot><tr>
                <td colSpan={lane + 4} className="sum-label">{t('total')}</td>
                <td className="sum" id="grandTotal" data-label={t('totalPackages')}>{sum.packages}</td>
                <td className="sum" id="palletTotal" data-label={t('palletsShort')}>{sum.pallets}</td>
                <td className="no-sum"/>
            </tr></tfoot>
        </table>
    </div></>;
}

/** A double click on these has a meaning of its own: pressing twice, or selecting a typed value to correct it. */
const keepsDoubleClick = (target: Element) => !!target.closest('button, select')
    || target instanceof HTMLInputElement && target.dataset.f !== 'marks' && target.value !== '';

/** Drawn again only when its own line changes, so typing stays quick on slow phones. */
const Row = memo(function Row({no, line, spare, types, lane, declared}: {no: number; line: Line; spare: boolean; types: PackageType[]; lane: number; declared?: number}) {
    const lang = useApp(s => s.lang), closed = useApp(s => s.current?.status === 'CLOSED');
    const t = useT(), total = lineTotal(line), flash = useFlash<HTMLTableCellElement>(total);
    const type = line.packageType, patch = (p: Partial<Line>) => editLine(no, f => patchLine(f, no, p));
    const lanes = Math.ceil(line.counts.length / lane), state = declared !== undefined ? stateOf(line, declared) : line.issue ? 'issue' : closed && isFilled(line) ? 'done' : undefined;
    const row = `${isFilled(line) ? 'filled' : ''} ${spare ? 'spare' : ''} ${no % 2 ? '' : 'alt'}`;
    const cells = (n: number) => Array.from({length: lane}, (_, i) => {
        const c = n * lane + i, v = line.counts[c];
        return v === undefined ? <td key={c} className="cnt off"/> : <td key={c} className="cnt">
            <input type="number" min="0" inputMode="numeric" placeholder=" " data-c={c} aria-label={`${no}.${c + 1}`} value={v}
                   onClick={() => { if (v === '' && declared === undefined) editForm(f => touchLine(f, no, get().settings)); }}
                   onChange={e => editLine(no, f => touchLine(setCount(f, no, c, e.target.value, get().settings), no, get().settings))}/></td>;
    });
    const toCard = declared === undefined ? undefined : (e: MouseEvent) => { if (!keepsDoubleClick(e.target as Element)) showInSheet(no); };
    return <><tr data-line={no} data-state={state} className={row} onDoubleClick={toCard}>
        <td className="no" rowSpan={lanes}>{no}</td>
        <td className="type" rowSpan={lanes} data-label={t('packageType')}>
            <select aria-label={t('packageType')} value={type} onChange={e => patch({packageType: e.target.value})}>
                <option value=""/>
                {types.map(p => { const name = typeName(p, lang); return <option key={p.code} value={p.code}>{name ? `${p.code} · ${name}` : p.code}</option>; })}
                {type && !types.some(p => p.code === type) && <option>{type}</option>}
            </select></td>
        <td className="marks" rowSpan={lanes} data-label={t('marks')}>
            <input data-f="marks" aria-label={t('marks')} value={line.marks} onChange={e => editLine(no, f => touchLine(patchLine(f, no, {marks: e.target.value}), no, get().settings, false))}/></td>
        {cells(0)}
        <td className="add" rowSpan={lanes}><button type="button" className="add-load" title={t('addLoad')} aria-label={`${t('addLoad')} ${no}`} tabIndex={-1} onClick={() => openAddLoad(no)}><span className="msr" aria-hidden="true">add</span></button></td>
        <td className="total" rowSpan={lanes} data-label={t('total')} ref={flash}><span className="tot-calc" dir="ltr">{formula(line)}</span><b className="tot-v">{total}</b>
            {state === 'none' && <span className="tot-ok tot-none" role="img" aria-label={t('stNone')} title={t('stNone')}><Icon name={ITEM_STATES.none[1]}/></span>}
            {state === 'done' && <span className="tot-ok" role="img" aria-label={t('stDone')} title={t('stDone')}><Icon name="check_circle"/></span>}
            {state === 'partial' && <span className="tot-ok" role="img" aria-label={t('stPartial')} title={t('stPartial')}><Icon name="incomplete_circle"/></span>}
            {state === 'started' && !closed && <button type="button" className="tot-approve partial-btn" title={t('partialApprove')} aria-label={`${t('partialApprove')} ${no}`} onClick={() => requestApproval(no)}><Icon name="incomplete_circle"/></button>}
            {state === 'waiting' && !closed && <button type="button" className="tot-approve" title={t('approveItem')} aria-label={`${t('approveItem')} ${no}`} onClick={() => requestApproval(no)}><Icon name="check"/></button>}</td>
        <td className="pal" rowSpan={lanes} data-label={t('pallets')}>
            <input type="number" min="0" inputMode="numeric" data-f="pallets" aria-label={t('pallets')} className={!line.manualPallets && loads(line).length ? 'auto' : ''}
                   value={palletsOf(line)} onChange={e => editLine(no, f => patchLine(f, no, {pallets: e.target.value, manualPallets: e.target.value !== ''}), true)}/></td>
        <td className="note" rowSpan={lanes} data-label={t('notes')}>
            <div className="note-box"><input data-f="note" maxLength={500} dir="auto" aria-label={`${t('notes')} ${no}`} title={line.note} value={line.note} onChange={e => patch({note: e.target.value})}/>
                {(closed ? line.issue : isFilled(line)) && <IssueButton line={no} className="note-issue"/>}</div>
            {state === 'partial' && <ContactManager/>}</td>
    </tr>
        {Array.from({length: lanes - 1}, (_, n) => <tr key={n} data-line={no} data-state={state} className={`${row} lane`} onDoubleClick={toCard}>{cells(n + 1)}</tr>)}</>;
});
