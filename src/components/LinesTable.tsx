import {memo, useRef} from 'react';
import {flushSync} from 'react-dom';
import {editForm, editLine, isClosed, openDialog} from '../actions';
import {formula, freeColumn, isFilled, lineTotal, loads, palletsOf, patchLine, setCount, totals, touchLine, type Line} from '../lib/form';
import {get, useApp, useT} from '../store';
import type {PackageType} from '../types';
import {useFlash} from './ui';

/** The package type's name in the screen language (English / Russian fall back to the Hebrew one). */
export const typeName = (p: PackageType, lang: string) => (lang === 'en' && p.nameEn) || (lang === 'ru' && p.nameRu) || p.name || '';

/** The 15 lines of the paper form. On a phone CSS turns every line into a card; data-label names its cells. */
export function LinesTable() {
    const form = useApp(s => s.form), types = useApp(s => s.settings.packageTypes);
    const t = useT(), sum = totals(form), cols = form.cols;
    const body = useRef<HTMLTableSectionElement>(null);
    const last = form.lines.reduce((n, l, i) => isFilled(l) || l.packageType ? i : n, -1);

    /** "+": the next empty cell of the line, ready for the count to be typed. */
    const add = (line: number) => {
        const s = get().settings, free = freeColumn(get().form, line, s);
        if (!free || isClosed()) return;
        flushSync(() => editForm(() => touchLine(free.form, line, s)));
        const cell = body.current?.querySelector<HTMLInputElement>(`[data-line="${line}"] [data-c="${free.column}"]`);
        cell?.focus();
        cell?.select();
    };
    return <div className="table-wrap">
        <table className="tally" id="linesTable">
            <thead>
            <tr>
                <th rowSpan={2} className="c-no">{t('lineNo')}</th>
                <th rowSpan={2} className="c-type"><span>{t('packageType')}</span><button type="button" className="th-help" title={t('guideTitle')} aria-label={t('guideTitle')} onClick={() => openDialog('guide')}><span className="msr" aria-hidden="true">help</span></button></th>
                <th rowSpan={2} className="c-marks">{t('marks')}</th>
                <th colSpan={cols + 2}>{t('packages')}</th>
                <th rowSpan={2} className="c-pallets">{t('pallets')}</th>
            </tr>
            <tr id="countHead">{Array.from({length: cols}, (_, i) => <th key={i} className="c-cnt">{i + 1}</th>)}<th className="c-add"/><th className="c-tot">{t('total')}</th></tr>
            </thead>
            <tbody id="linesBody" ref={body}>{form.lines.map((l, i) => <Row key={i} no={i + 1} line={l} spare={i > last + 1} types={types} add={add}/>)}</tbody>
            <tfoot><tr>
                <td colSpan={cols + 4} className="sum-label">{t('total')}</td>
                <td className="sum" id="grandTotal" data-label={t('totalPackages')}>{sum.packages}</td>
                <td className="sum" id="palletTotal" data-label={t('palletsShort')}>{sum.pallets}</td>
            </tr></tfoot>
        </table>
    </div>;
}

/** Drawn again only when its own line changes, so typing stays quick on slow phones. */
const Row = memo(function Row({no, line, spare, types, add}: {no: number; line: Line; spare: boolean; types: PackageType[]; add: (line: number) => void}) {
    const lang = useApp(s => s.lang);
    const t = useT(), total = lineTotal(line), flash = useFlash<HTMLTableCellElement>(total);
    const type = line.packageType, patch = (p: Partial<Line>) => editLine(no, f => patchLine(f, no, p));
    return <tr data-line={no} className={`${isFilled(line) ? 'filled' : ''} ${spare ? 'spare' : ''}`}>
        <td className="no">{no}</td>
        <td className="type" data-label={t('packageType')}>
            <select aria-label={t('packageType')} value={type} onChange={e => patch({packageType: e.target.value})}>
                <option value=""/>
                {types.map(p => { const name = typeName(p, lang); return <option key={p.code} value={p.code}>{name ? `${p.code} · ${name}` : p.code}</option>; })}
                {type && !types.some(p => p.code === type) && <option>{type}</option>}
            </select></td>
        <td className="marks" data-label={t('marks')}>
            <input data-f="marks" aria-label={t('marks')} value={line.marks} onChange={e => editLine(no, f => touchLine(patchLine(f, no, {marks: e.target.value}), no, get().settings, false))}/></td>
        {line.counts.map((v, c) => <td key={c} className="cnt">
            <input type="number" min="0" inputMode="numeric" placeholder=" " data-c={c} aria-label={`${no}.${c + 1}`} value={v}
                   onClick={() => { if (v === '') editForm(f => touchLine(f, no, get().settings)); }}
                   onChange={e => editLine(no, f => touchLine(setCount(f, no, c, e.target.value, get().settings), no, get().settings))}/></td>)}
        <td className="add"><button type="button" className="add-load" title={t('addLoad')} aria-label={`${t('addLoad')} ${no}`} tabIndex={-1} onClick={() => add(no)}><span className="msr" aria-hidden="true">add</span></button></td>
        <td className="total" data-label={t('total')} ref={flash}><span className="tot-calc" dir="ltr">{formula(line)}</span><b className="tot-v">{total}</b></td>
        <td className="pal" data-label={t('pallets')}>
            <input type="number" min="0" inputMode="numeric" data-f="pallets" aria-label={t('pallets')} className={!line.manualPallets && loads(line).length ? 'auto' : ''}
                   value={palletsOf(line)} onChange={e => editLine(no, f => patchLine(f, no, {pallets: e.target.value, manualPallets: e.target.value !== ''}), true)}/></td>
    </tr>;
});
