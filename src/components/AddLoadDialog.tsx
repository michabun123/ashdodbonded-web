import {useEffect, useRef, useState} from 'react';
import {addLoadInReport, closeDialog} from '../actions';
import {freeColumn, loads} from '../lib/form';
import {standsAlone} from '../lib/packing';
import {num} from '../lib/sheet';
import {useApp, useT} from '../store';
import {typeName} from './LinesTable';
import {Icon, IconButton, Modal} from './ui';

const MAX = 99999;

/**
 * "+" of a line: how many packages came with this load? One pallet is the usual answer for types that stand by themselves, so
 * 1 is filled in; cartons on a pallet are counted by a person, the number of the last load is only offered.
 */
export function AddLoadDialog() {
    const no = useApp(s => s.openLine), form = useApp(s => s.form), types = useApp(s => s.settings.packageTypes), lang = useApp(s => s.lang);
    const line = form.lines[no - 1], last = loads(line).at(-1)?.qty;
    const [type, setType] = useState(line.packageType), [typed, setTyped] = useState<string | null>(null);
    const input = useRef<HTMLInputElement>(null), t = useT();
    const value = typed ?? (standsAlone(type, form.sheet) ? '1' : ''), qty = Number(value);          // null = not touched: follows the type
    const missing = type === '' ? 'chooseType' : !Number.isInteger(qty) || qty <= 0 || qty > MAX ? 'enterQty' : null;
    const [asked, setAsked] = useState(false);                        // Add was pressed too early: say what is missing
    useEffect(() => { input.current?.focus(); input.current?.select(); }, [type]);
    const step = (by: number) => setTyped(String(Math.min(MAX, Math.max(1, (Number.isInteger(qty) ? qty : 0) + by))));
    return <Modal className="add-load-dialog" dismissable onClose={closeDialog} title={`${t('addLoad')} · ${t('loadN', freeColumn(form, no) + 1)}`}>
        <form noValidate onSubmit={e => { e.preventDefault(); if (missing) setAsked(true); else addLoadInReport(no, type, qty); }}>
            <p className="al-line"><b>{no}</b><span dir="auto">{line.marks}</span></p>
            <h3>{t('whichPackage')}</h3>
            <div className="type-chips">{types.map(p => <button key={p.code} type="button" aria-pressed={p.code === type} onClick={() => setType(p.code)}>
                <Icon name={p.icon ?? 'package_2'}/>{typeName(p, lang) || p.code}</button>)}</div>
            <h3><label htmlFor="alQty">{t('howMany')}</label></h3>
            <div className="al-qty" dir="ltr">
                <IconButton icon="remove" title="−1" onClick={() => step(-1)} disabled={qty <= 1}/>
                <input ref={input} id="alQty" type="number" min="1" max={MAX} step="1" inputMode="numeric" autoComplete="off" value={value} onChange={e => setTyped(e.target.value)}/>
                <IconButton icon="add" title="+1" onClick={() => step(1)}/>
            </div>
            {last !== undefined && String(last) !== value && <button type="button" className="btn text al-last" onClick={() => setTyped(String(last))}><Icon name="history"/> <span>{t('likeLast', num(last))}</span></button>}
            {asked && missing && <p className="al-missing" role="alert"><Icon name="error"/> {t(missing)}</p>}
            <div className="ap-actions">
                <button type="submit" className="btn approve-btn"><Icon name="add"/> <span>{qty > 0 ? t('addN', num(qty)) : t('add')}</span></button>
                <button type="button" className="btn text" onClick={closeDialog}>{t('cancel')}</button>
            </div>
        </form>
    </Modal>;
}
