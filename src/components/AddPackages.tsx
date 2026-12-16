import {useEffect, useState} from 'react';
import {addPackageType, countRest, packItems} from '../actions';
import {insideTotal, PALLET, packingText, type Packing} from '../lib/packing';
import {num} from '../lib/sheet';
import {useApp, useT} from '../store';
import {typeName} from './LinesTable';
import {Icon} from './ui';

interface Row { loose: string; pallets: string; each: string }
const EMPTY: Row = {loose: '', pallets: '', each: ''};
const whole = (v: string) => Math.max(0, Math.floor(Number(v) || 0));

/** Counting in the item window as one table: a row for every package type, loose or on pallets. "Add" takes everything filled in. */
export function AddPackages({line, left}: {line: number; left: number}) {
    const types = useApp(s => s.settings.packageTypes), lang = useApp(s => s.lang), admin = useApp(s => s.me?.role === 'ADMIN');
    const t = useT();
    const [rows, setRows] = useState<Record<string, Row>>({}), [choice, setChoice] = useState<boolean | null>(null);
    const clear = () => { setRows({}); setChoice(null); };
    useEffect(clear, [line]);                                               // another item was opened

    const hasPallet = types.some(p => p.code === PALLET);
    const row = (code: string) => rows[code] ?? EMPTY;
    const edit = (code: string, change: Partial<Row>) => setRows(all => ({...all, [code]: {...(all[code] ?? EMPTY), ...change}}));
    const loose: Packing[] = types.map(p => ({type: p.code, qty: whole(row(p.code).loose)})).filter(p => p.qty > 0);
    const stacked: Packing[] = types.map(p => ({type: PALLET, qty: whole(row(p.code).pallets), inside: {type: p.code, qty: whole(row(p.code).each)}}))
        .filter(p => p.qty > 0 && p.inside.qty > 0);
    const half = types.some(p => (whole(row(p.code).pallets) > 0) !== (whole(row(p.code).each) > 0));     // only one of the two numbers
    const pallets = stacked.reduce((s, p) => s + p.qty, 0), inside = stacked.reduce((s, p) => s + insideTotal(p), 0);
    const countInside = choice ?? inside + loose.reduce((s, p) => s + p.qty, 0) <= left;
    const all = [...stacked.map(p => ({...p, countInside})), ...loose];

    const field = (code: string, f: keyof Row, label: string) =>
        <input type="number" min="1" inputMode="numeric" placeholder="0" data-type={code} data-f={f} aria-label={label} value={row(code)[f]}
               onFocus={e => e.target.select()} onChange={e => edit(code, {[f]: e.target.value})}/>;
    return <div className="it-adder">
        <form noValidate onSubmit={e => { e.preventDefault(); if (all.length && !half && packItems(line, all)) clear(); }}>
            <table className="pack-table">
                <thead>
                <tr><th rowSpan={hasPallet ? 2 : 1} className="pt-type">{t('colType')}</th><th rowSpan={hasPallet ? 2 : 1}>{t('colQty')}</th>{hasPallet && <th colSpan={2} className="pt-on"><Icon name="pallet"/> {t('colOnPallets')}</th>}</tr>
                {hasPallet && <tr><th className="pt-on">{t('colPallets')}</th><th className="pt-on">{t('colEach')}</th></tr>}
                </thead>
                <tbody>{types.map(p => {
                    const name = typeName(p, lang) || p.code, r = row(p.code);
                    return <tr key={p.code} className={whole(r.loose) || whole(r.pallets) || whole(r.each) ? 'filled' : ''}>
                        <th scope="row" className="pt-type"><span><Icon name={p.icon ?? 'package_2'}/>{name}</span></th>
                        <td>{field(p.code, 'loose', `${name}: ${t('quantity')}`)}</td>
                        {hasPallet && (p.code === PALLET ? <td colSpan={2} className="pt-none">—</td> : <>
                            <td>{field(p.code, 'pallets', `${name}: ${t('colPallets')}`)}</td>
                            <td className="pt-each">{field(p.code, 'each', `${name}: ${t('colEach')}`)}</td></>)}
                    </tr>;
                })}</tbody>
            </table>
            {stacked.length > 0 && <div className="pw-count" role="group" aria-label={t('countWhat')}><small>{t('countWhat')}</small>
                <button type="button" data-count="outer" aria-pressed={!countInside} onClick={() => setChoice(false)}>{t('countPallets', num(pallets))}</button>
                <button type="button" data-count="inner" aria-pressed={countInside} onClick={() => setChoice(true)}>{t('countUnits', num(inside))}</button></div>}
            {half && <p className="pack-half" role="status"><Icon name="info"/> {t('fillBoth')}</p>}
            <div className="it-add">
                <button type="submit" className="btn filled" disabled={!all.length || half}><Icon name="add_task"/> <span>{t('addQty')}</span>{all.length > 0 && !half && <bdi dir="ltr">{all.map(packingText).join(' + ')}</bdi>}</button>
                {left > 0 && !all.length && !half && <button type="button" className="btn tonal" onClick={() => countRest(line)}><Icon name="done_all"/> <span>{t('countRest')}</span> ({num(left)})</button>}
            </div>
        </form>
        {admin && <NewType/>}
    </div>;
}

/** A type that is missing from the list. The server lets only administrators add one. */
function NewType() {
    const [open, setOpen] = useState(false), [code, setCode] = useState(''), [name, setName] = useState(''), [busy, setBusy] = useState(false);
    const t = useT(), valid = /^[a-z0-9_-]{1,20}$/i.test(code.trim());
    const save = async () => {
        setBusy(true);
        const added = await addPackageType(code, name);
        setBusy(false);
        if (added) { setOpen(false); setCode(''); setName(''); }
    };
    if (!open) return <button type="button" className="btn text new-type" onClick={() => setOpen(true)}><Icon name="add"/> <span>{t('newType')}</span></button>;
    return <form className="new-type-form" noValidate onSubmit={e => { e.preventDefault(); if (valid && !busy) void save(); }}>
        <input dir="ltr" maxLength={20} autoComplete="off" placeholder={t('newTypeCode')} aria-label={t('newTypeCode')} value={code} onChange={e => setCode(e.target.value)}/>
        <input dir="auto" maxLength={60} autoComplete="off" placeholder={t('newTypeName')} aria-label={t('newTypeName')} value={name} onChange={e => setName(e.target.value)}/>
        <button type="submit" className="btn tonal" disabled={!valid || busy}><Icon name="add"/> <span>{t('saveType')}</span></button>
    </form>;
}
