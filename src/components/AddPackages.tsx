import {useEffect, useState, type ReactNode} from 'react';
import {addPackageType, countItem, countRest, packItem} from '../actions';
import {CARTON, insideFits, PALLET, type Packing} from '../lib/packing';
import {num} from '../lib/sheet';
import {useApp, useT} from '../store';
import {typeName} from './LinesTable';
import {Icon} from './ui';

type Mode = 'modeUnits' | 'modePallets' | 'modePalletsWith' | 'modeOther';
const MODES: [Mode, string][] = [['modeUnits', 'package_2'], ['modePallets', 'pallet'], ['modePalletsWith', 'stacks'], ['modeOther', 'category']];
const whole = (v: string) => Math.max(0, Math.floor(Number(v) || 0));

/** Counting in the item window: packages, whole pallets, pallets with packages on them, or packages of another type. */
export function AddPackages({line, left}: {line: number; left: number}) {
    const types = useApp(s => s.settings.packageTypes), lang = useApp(s => s.lang), admin = useApp(s => s.me?.role === 'ADMIN');
    const lineType = useApp(s => s.form.lines[line - 1].packageType);
    const t = useT();
    const [mode, setMode] = useState<Mode>('modeUnits'), [qty, setQty] = useState('1'), [each, setEach] = useState('1');
    const [inside, setInside] = useState(''), [other, setOther] = useState(''), [choice, setChoice] = useState<boolean | null>(null);
    useEffect(() => { setMode('modeUnits'); setQty('1'); setEach('1'); setChoice(null); setOther(''); }, [line]);      // another item was opened

    const hasPallet = types.some(p => p.code === PALLET), contents = types.filter(p => p.code !== PALLET);
    const on = inside || (contents.find(p => p.code === CARTON) ?? contents[0])?.code || '';
    const nameOf = (code: string) => { const p = types.find(x => x.code === code); return (p && typeName(p, lang)) || code; };
    const base: Packing = {type: PALLET, qty: whole(qty), inside: {type: on, qty: whole(each)}};
    const countInside = choice ?? insideFits(base, left), total = base.qty * base.inside!.qty;
    const packing: Packing = mode === 'modePalletsWith' ? {...base, countInside} : {type: mode === 'modePallets' ? PALLET : other, qty: whole(qty)};
    const ready = packing.qty > 0 && !!packing.type && (mode !== 'modePalletsWith' || total > 0);

    const add = () => {
        if (mode === 'modeUnits') countItem(line, whole(qty));
        else if (!ready || !packItem(line, packing)) return;
        setQty('1');
        setChoice(null);
    };
    const chips = (list: typeof types, value: string, pick: (code: string) => void) => <div className="type-chips">{list.map(p =>
        <button key={p.code} type="button" aria-pressed={p.code === value} onClick={() => pick(p.code)}><Icon name={p.icon ?? 'package_2'}/>{typeName(p, lang) || p.code}</button>)}</div>;
    return <div className="it-adder">
        <div className="add-modes" role="group" aria-label={t('addWhat')}>{MODES.filter(([m]) => hasPallet || m === 'modeUnits' || m === 'modeOther').map(([m, icon]) =>
            <button key={m} type="button" data-mode={m} aria-pressed={mode === m} onClick={() => { setMode(m); setChoice(null); }}><Icon name={icon}/><span>{t(m)}</span></button>)}</div>
        {mode === 'modeOther' && <>
            {chips(types.filter(p => p.code !== lineType), other, setOther)}
            {admin && <NewType onAdded={setOther}/>}
        </>}
        <form className="it-add" noValidate onSubmit={e => { e.preventDefault(); add(); }}>
            {mode === 'modePalletsWith' ? <>
                <Labelled label={t('howManyPallets')}><Stepper label={t('howManyPallets')} value={qty} onChange={setQty}/></Labelled>
                <Labelled label={t('onEach')}><Stepper label={t('onEach')} value={each} onChange={setEach}/></Labelled>
                <div className="pw-inside"><small>{t('insideType')}</small>{chips(contents, on, setInside)}</div>
                <div className="pw-count" role="group" aria-label={t('countWhat')}><small>{t('countWhat')}</small>
                    <button type="button" data-count="outer" aria-pressed={!countInside} onClick={() => setChoice(false)}>{num(base.qty)} {nameOf(PALLET)}</button>
                    <button type="button" data-count="inner" aria-pressed={countInside} onClick={() => setChoice(true)}>{num(total)} {nameOf(on)}</button></div>
            </> : <Stepper label={t('quantity')} value={qty} onChange={setQty}/>}
            <button type="submit" className="btn filled" disabled={mode !== 'modeUnits' && !ready}><Icon name="add_task"/> <span>{t('addQty')}</span></button>
            {mode === 'modeUnits' && left > 0 && <button type="button" className="btn tonal" onClick={() => countRest(line)}><Icon name="done_all"/> <span>{t('countRest')}</span> ({num(left)})</button>}
        </form>
    </div>;
}

const Labelled = ({label, children}: {label: string; children: ReactNode}) => <div className="pw-field"><small>{label}</small>{children}</div>;

function Stepper({label, value, onChange}: {label: string; value: string; onChange: (v: string) => void}) {
    const step = (by: number) => onChange(String(Math.max(1, (Number(value) || 0) + by)));
    return <div className="stepper" dir="ltr">
        <button type="button" aria-label={`${label} -1`} onClick={() => step(-1)}><Icon name="remove"/></button>
        <input type="number" min="1" inputMode="numeric" aria-label={label} value={value} onFocus={e => e.target.select()} onChange={e => onChange(e.target.value)}/>
        <button type="button" aria-label={`${label} +1`} onClick={() => step(1)}><Icon name="add"/></button>
    </div>;
}

/** A type that is missing from the list. The server lets only administrators add one. */
function NewType({onAdded}: {onAdded: (code: string) => void}) {
    const [open, setOpen] = useState(false), [code, setCode] = useState(''), [name, setName] = useState(''), [busy, setBusy] = useState(false);
    const t = useT(), valid = /^[a-z0-9_-]{1,20}$/i.test(code.trim());
    const save = async () => {
        setBusy(true);
        const added = await addPackageType(code, name);
        setBusy(false);
        if (added) { onAdded(added); setOpen(false); setCode(''); setName(''); }
    };
    if (!open) return <button type="button" className="btn text new-type" onClick={() => setOpen(true)}><Icon name="add"/> <span>{t('newType')}</span></button>;
    return <form className="new-type-form" noValidate onSubmit={e => { e.preventDefault(); if (valid && !busy) void save(); }}>
        <input dir="ltr" maxLength={20} autoComplete="off" placeholder={t('newTypeCode')} aria-label={t('newTypeCode')} value={code} onChange={e => setCode(e.target.value)}/>
        <input dir="auto" maxLength={60} autoComplete="off" placeholder={t('newTypeName')} aria-label={t('newTypeName')} value={name} onChange={e => setName(e.target.value)}/>
        <button type="submit" className="btn tonal" disabled={!valid || busy}><Icon name="add"/> <span>{t('saveType')}</span></button>
    </form>;
}
