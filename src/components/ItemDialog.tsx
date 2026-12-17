import {useEffect, useState} from 'react';
import {closeDialog, countInReport, openIssue, requestApproval, setItemDamage, setItemNote, setItemType, stepItem} from '../actions';
import {lineTotal, loads, palletsOf} from '../lib/form';
import {goodsIcon, goodsName, ITEM_STATES, num, percent, stateOf} from '../lib/sheet';
import {useApp, useReadonly, useT} from '../store';
import {typeName} from './LinesTable';
import {DamageField} from './DamageField';
import {IssueButton} from './IssueDialog';
import {Loads} from './Loads';
import {PhotoBox} from './Photos';
import {RollbackButton} from './RollbackButton';
import {Barcode, Icon, IconButton, Modal} from './ui';

/** One item: count, loads so far, package type, damage, photos and all the details from the paper. */
export function ItemDialog() {
    const no = useApp(s => s.openLine), items = useApp(s => s.current?.sheet?.items ?? NONE), line = useApp(s => s.form.lines[s.openLine - 1]);
    const types = useApp(s => s.settings.packageTypes), lang = useApp(s => s.lang);
    const saved = useApp(s => s.form.remarks.find(r => Number(r.lineNo) === s.openLine)?.damage ?? '');
    const readonly = useReadonly(), t = useT();
    const approval = useApp(s => s.current?.lines?.find(l => l.lineNo === s.openLine));
    const [damage, setDamage] = useState(saved), [note, setNote] = useState(line.note);
    useEffect(() => { setDamage(saved); setNote(line.note); }, [no]);                       // another item was opened
    const item = items.find(i => i.lineNo === no);
    if (!item) return null;

    const count = loads(line).length, actual = lineTotal(line), state = stateOf(line, item.declared), left = item.declared - actual, [label, icon] = ITEM_STATES[state];
    const keepDamage = () => { if (damage.trim() !== saved) setItemDamage(no, damage.trim()); };
    const keepNote = () => { if (note.trim() !== line.note) setItemNote(no, note.trim()); };
    const leave = (then: () => void) => { keepDamage(); keepNote(); then(); };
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
                {(state === 'done' || state === 'partial') && approval?.approvedBy && approval.approvedAt && <small className="it-by">{t('approvedBy', approval.approvedBy,
                    new Date(approval.approvedAt).toLocaleString(lang === 'he' ? 'he-IL' : lang, {dateStyle: 'short', timeStyle: 'short'}))}</small>}
                <div className="bar"><i style={{width: `${percent(actual, item.declared)}%`}}/></div>
            </div>
            {!readonly && state === 'waiting' && <div className="it-add"><button type="button" className="btn approve-btn" onClick={() => leave(() => requestApproval(no))}>
                <Icon name="check"/> <span>{t('approveItem')}</span></button></div>}
            {(state === 'waiting' || state === 'done' || state === 'partial') && <RollbackButton line={no}/>}
            {!readonly && state === 'started' && <div className="it-add"><button type="button" className="btn partial-btn" onClick={() => leave(() => requestApproval(no))}>
                <Icon name="incomplete_circle"/> <span>{t('partialApprove')}</span></button></div>}
            {(!readonly || line.issue) && <div className="it-add"><IssueButton line={no} className={`btn ${line.issue || state === 'over' ? 'issue-btn' : 'outlined'}`} open={n => leave(() => openIssue(n))}/></div>}
            <h3><Icon name="forklift"/><span>{t('loadsTitle')}</span><span className="spacer"/>{count > 0 && <small>{t('palletsNow', palletsOf(line))}</small>}</h3>
            {count ? <Loads line={no}/> : <span className="hint">{t('noLoads')}</span>}
            {!readonly && <div className="it-add"><button type="button" className="btn filled" onClick={() => leave(() => countInReport(no))}><Icon name="assignment"/> <span>{t('countInReport')}</span></button></div>}
            {count > 0 && <>
            <h3><Icon name="package_2"/><span>{t('whichPackage')}</span></h3>
            <div className="type-chips">{types.map(p => <button key={p.code} type="button" aria-pressed={p.code === line.packageType} disabled={readonly} onClick={() => setItemType(no, p.code)}>
                <Icon name={p.icon ?? 'package_2'}/>{typeName(p, lang) || p.code}</button>)}</div></>}
            <h3><Icon name="sticky_note_2"/><span>{t('notes')}</span></h3>
            <div className="it-damage">
                <input maxLength={500} dir="auto" data-f="note" aria-label={t('notes')} disabled={readonly} value={note} onChange={e => setNote(e.target.value)} onBlur={keepNote}/>
            </div>
            <h3><Icon name="report_problem"/><span>{t('damageHere')}</span></h3>
            <div className="it-damage">
                <DamageField value={damage} onChange={setDamage} onBlur={keepDamage}/>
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
