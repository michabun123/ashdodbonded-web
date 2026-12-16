import {useEffect, useState} from 'react';
import {closeDialog, removeLoad, removePacking, setItemDamage, setItemType, stepItem} from '../actions';
import {lineTotal, loads, palletsOf} from '../lib/form';
import {partsOf} from '../lib/packing';
import {goodsIcon, goodsName, ITEM_STATES, num, percent, stateOf} from '../lib/sheet';
import {useApp, useReadonly, useT} from '../store';
import {AddPackages} from './AddPackages';
import {typeName} from './LinesTable';
import {PhotoBox} from './Photos';
import {Barcode, Icon, IconButton, Modal} from './ui';

/** One item: count, loads so far, package type, damage, photos and all the details from the paper. */
export function ItemDialog() {
    const no = useApp(s => s.openLine), items = useApp(s => s.current?.sheet?.items ?? NONE), line = useApp(s => s.form.lines[s.openLine - 1]);
    const types = useApp(s => s.settings.packageTypes), lang = useApp(s => s.lang);
    const saved = useApp(s => s.form.remarks.find(r => Number(r.lineNo) === s.openLine)?.damage ?? '');
    const form = useApp(s => s.form), parts = partsOf(form, no);
    const readonly = useReadonly(), t = useT();
    const [damage, setDamage] = useState(saved);
    useEffect(() => { setDamage(saved); }, [no]);                       // another item was opened
    const item = items.find(i => i.lineNo === no);
    if (!item) return null;

    const actual = lineTotal(line), state = stateOf(actual, item.declared), left = item.declared - actual, [label, icon] = ITEM_STATES[state];
    const keepDamage = () => { if (damage.trim() !== saved) setItemDamage(no, damage.trim()); };
    const leave = (then: () => void) => { keepDamage(); then(); };
    const facts = ([['consignee', item.consignee], ['forwarder', item.forwarder], ['marks', item.marks], ['weightKg', item.weightKg != null && num(item.weightKg)],
        ['volumeM3', item.volumeM3 != null && num(item.volumeM3, 2)], ['packageCode', item.packageCode], ['cages', item.cages], ['palletsOnly', item.pallets],
        ['location', item.location], ['locationNotes', item.locationNotes]] as const).filter(([, v]) => v || v === 0);
    return <Modal className="item" dismissable onClose={() => leave(closeDialog)}>
        <div data-state={state} style={{display: 'contents'}}>
            <div className="dialog-head">
                <span className="ic-icon"><Icon name={goodsIcon(item)}/></span>
                <div className="it-names"><h2 dir="auto">{goodsName(item)}</h2><small>{t('item')} {no} / {items.length}</small></div>
                <IconButton className="flip" icon="chevron_left" title={t('prevItem')} onClick={() => leave(() => stepItem(-1))}/>
                <IconButton className="flip" icon="chevron_right" title={t('nextItem')} onClick={() => leave(() => stepItem(1))}/>
                <IconButton icon="close" title={t('closeDialog')} onClick={() => leave(closeDialog)}/>
            </div>
            <div className="it-progress">
                <div className="it-count" dir="ltr"><b>{num(actual)}</b><span>/ {num(item.declared)}</span></div>
                <div className="it-state"><Icon name={icon}/>{t(label)}{left > 0 ? ` · ${t('remaining')} ${num(left)}` : left < 0 ? ` · +${num(-left)}` : ''}</div>
                <div className="bar"><i style={{width: `${percent(actual, item.declared)}%`}}/></div>
            </div>
            {!readonly && <AddPackages line={no} left={left}/>}
            <h3><Icon name="forklift"/><span>{t('loadsSoFar')}</span></h3>
            <div className="load-chips">
                {loads(line).map(l => <button key={l.column} type="button" className="load-chip" disabled={readonly} title={t('removeLoad')} onClick={() => removeLoad(no, l.column)}>{num(l.qty)}{!readonly && <Icon name="close"/>}</button>)}
                {!loads(line).length && <span className="hint">{t('noLoads')}</span>}
            </div>
            {loads(line).length > 0 && <div className="pack-parts"><span className="pack-pallets"><Icon name="pallet"/>{t('palletsNow', palletsOf(line))}</span>
                {parts.map((p, i) => <button key={i} type="button" className="load-chip" dir="ltr" disabled={readonly} title={t('removePart')} onClick={() => removePacking(no, p.text)}>{p.text}{!readonly && <Icon name="close"/>}</button>)}</div>}
            <h3><Icon name="package_2"/><span>{t('whichPackage')}</span></h3>
            <div className="type-chips">{types.map(p => <button key={p.code} type="button" aria-pressed={p.code === line.packageType} disabled={readonly} onClick={() => setItemType(no, p.code)}>
                <Icon name={p.icon ?? 'package_2'}/>{typeName(p, lang) || p.code}</button>)}</div>
            <h3><Icon name="report_problem"/><span>{t('damageHere')}</span></h3>
            <div className="it-damage">
                <input maxLength={500} dir="auto" aria-label={t('damageHere')} disabled={readonly} value={damage} onChange={e => setDamage(e.target.value)} onBlur={keepDamage}/>
            </div>
            <h3><Icon name="photo_camera"/><span>{t('itemPhotos')}</span></h3>
            <PhotoBox lineNo={no}/>
            <h3><Icon name="info"/><span>{t('details')}</span></h3>
            <dl className="it-facts">{facts.map(([k, v]) => <div key={k} className={k === 'marks' ? 'wide' : ''}><dt>{t(k)}</dt><dd dir="auto">{v}</dd></div>)}</dl>
            <Barcode text={item.itemRef}/>
        </div>
    </Modal>;
}
const NONE: never[] = [];
