import {useEffect, useState} from 'react';
import {countItem, countRest, requestApproval, showInReport} from '../actions';
import {api, SHEETS} from '../lib/api';
import {lineTotal} from '../lib/form';
import {goodsIcon, goodsName, ITEM_STATES, num, percent, stateOf, type ItemState} from '../lib/sheet';
import {set, useApp, useReadonly, useT} from '../store';
import type {Sheet, SheetDocument, SheetItem} from '../types';
import {ContactManager} from './ContactManager';
import {IssueButton} from './IssueDialog';
import {Loads} from './Loads';
import {PhotoBox} from './Photos';
import {RollbackButton} from './RollbackButton';
import {Barcode, Icon, useFlash, useTaps} from './ui';

const SAVE_ICONS = {savingNow: 'sync', savedNow: 'cloud_done', savedHere: 'smartphone'};

/**
 * SHEET TALLY: one card per item of the papers. Item N is line N of the tally report and its count is stored only there,
 * so a tap here and a number typed in the report are the same number.
 */
export function SheetView() {
    const sheet = useApp(s => s.current!.sheet!), lines = useApp(s => s.form.lines), filter = useApp(s => s.filter);
    const readonly = useReadonly(), t = useT(), canRecognize = useApp(s => !!s.settings.sheetReading);
    const items = sheet.items.map(item => {
        const actual = lineTotal(lines[item.lineNo - 1]);
        return {item, actual, state: stateOf(lines[item.lineNo - 1], item.declared)};
    });
    const sum = (f: (i: typeof items[number]) => number) => items.reduce((a, i) => a + f(i), 0);
    const declared = sum(i => i.item.declared), counted = sum(i => i.actual), left = sum(i => Math.max(0, i.item.declared - i.actual));
    const amount = (s: ItemState) => items.filter(i => i.state === s).length;
    const share = percent(declared - left, declared), shown = items.filter(i => filter === 'all' || filter === i.state);
    const finished = amount('done') + amount('partial') === items.length;
    const stat = (icon: string, value: string | number, label: string) => <div className="st"><Icon name={icon}/><b>{value}</b><small>{t(label)}</small></div>;
    return <section className="sheet-view">
        <header className="sheet-hero">
            <div className="sh-main">
                <div className="sh-title-row"><h1 dir="ltr">{sheet.containerNumber}</h1><SaveBadge/></div>
                <Facts sheet={sheet}/>
                <Originals sheetId={sheet.id}/>
            </div>
            <div className="ring" style={{'--p': share} as React.CSSProperties} data-state={amount('over') ? 'over' : finished ? 'done' : counted ? 'started' : 'none'}>
                <b dir="ltr">{left ? Math.min(share, 99) : share}%</b><small>{t('counted')}</small></div>
        </header>
        <section className="cont-photos">
            <span className="card-icon msr" aria-hidden="true">add_a_photo</span>
            <div className="cp-text"><b>{t('containerPhotos')}</b><small>{t('containerPhotosHint')}</small></div>
            <PhotoBox lineNo={null}/>
        </section>
        {finished && !readonly && <div className="all-done">
            <div><b>{t('allDone')}</b><span>{t('allDoneHint')}</span></div>
            <button type="button" className="btn filled" onClick={() => set({dialog: 'finish'})}><Icon name="send"/> <span>{t('finishSend')}</span></button>
        </div>}
        {canRecognize && !readonly && <section className="cont-photos">
            <span className="card-icon msr" aria-hidden="true">image_search</span>
            <div className="cp-text"><b>{t('recognizeTitle')}</b><small>{t('recognizeShort')}</small></div>
            <button type="button" className="btn filled" onClick={() => set({dialog: 'recognize'})}><Icon name="photo_camera"/> <span>{t('recognizeStart')}</span></button>
        </section>}
        <div className="state-filters">
            {([['all', items.length, 'all', 'apps'], ...(Object.keys(ITEM_STATES) as ItemState[]).map(k => [k, amount(k), ...ITEM_STATES[k]])] as ['all' | ItemState, number, string, string][])
                .filter(([k, n]) => k !== 'over' && k !== 'waiting' && k !== 'issue' && k !== 'partial' || n)
                .map(([k, n, label, icon]) => <button key={k} type="button" data-filter={k} aria-pressed={filter === k} onClick={() => set({filter: k})}><Icon name={icon}/>{t(label)}<b>{n}</b></button>)}
        </div>
        <p className="tap-hint"><Icon name="touch_app"/> {t('doubleTapHint')}</p>
        <div className="item-cards">
            {shown.map(i => <ItemCard key={i.item.lineNo} {...i} readonly={readonly}/>)}
            {!shown.length && <p className="no-match">{t('noMatch')}</p>}
        </div>
        <footer className="sheet-stats">
            {stat('category', items.length, 'statItems')}{stat('inventory_2', num(declared), 'statDeclared')}{stat('task_alt', num(counted), 'counted')}
            {stat('hourglass_bottom', num(left), 'remaining')}{stat('weight', num(sum(i => Number(i.item.weightKg ?? 0))), 'weightKg')}{stat('deployed_code', num(sum(i => Number(i.item.volumeM3 ?? 0)), 2), 'volumeM3')}
            <Barcode text={sheet.barcode}/>
        </footer>
    </section>;
}

function ItemCard({item, actual, state, readonly}: {item: SheetItem; actual: number; state: ItemState; readonly: boolean}) {
    const shots = useApp(s => s.photos.filter(p => p.lineNo === item.lineNo).length), note = useApp(s => s.form.lines[item.lineNo - 1].note);
    const t = useT(), flash = useFlash<HTMLElement>(actual), [label, icon] = ITEM_STATES[state], name = goodsName(item);
    const tap = useTaps(() => set({dialog: 'item', openLine: item.lineNo}), () => showInReport(item.lineNo));
    return <article className="item-card" data-line={item.lineNo} data-state={state}>
        <button type="button" className="ic-main" onClick={tap}>
            <span className="ic-top">
                <span className="ic-icon"><Icon name={goodsIcon(item)}/></span>
                <span className="ic-names"><b dir="auto">{name}</b><small dir="auto">{item.consignee ?? item.marks}</small></span>
                <span className="ic-no">{item.lineNo}</span>
            </span>
            <span className="ic-progress">
                <span className="ic-count" dir="ltr"><b className="v" ref={flash}>{num(actual)}</b><span>/ {num(item.declared)}</span></span>
                <span className="ic-state"><Icon name={icon}/><span className="l">{t(label)}</span></span>
            </span>
            <span className="bar"><i style={{width: `${percent(actual, item.declared)}%`}}/></span>
            <Loads line={item.lineNo} last={4}/>
            {note && <span className="ic-note" dir="auto"><Icon name="sticky_note_2"/>{note}</span>}
            {state === 'partial' && <ContactManager/>}
            <span className="ic-meta">
                <span><Icon name="weight"/>{num(item.weightKg)} kg</span><span><Icon name="deployed_code"/>{num(item.volumeM3, 2)} m³</span>
                {shots > 0 && <span className="ic-photos"><Icon name="photo_camera"/><b>{shots}</b></span>}
            </span>
        </button>
        {!readonly && actual < item.declared && <div className="ic-quick">
            <button type="button" className="q-one" title={t('countOne')} aria-label={`${t('countOne')}: ${name}`} onClick={() => countItem(item.lineNo, 1)}><Icon name="add"/>1</button>
            <button type="button" className="q-all" aria-label={`${t('countRest')}: ${name}`} onClick={() => countRest(item.lineNo)}><Icon name="done_all"/><span>{t('countRest')}</span></button>
            <IssueButton line={item.lineNo} className="q-issue"/>
        </div>}
        {!readonly && (state === 'over' || state === 'issue' && actual >= item.declared) && <div className="ic-approve"><IssueButton line={item.lineNo} className="btn issue-btn"/></div>}
        {!readonly && state === 'started' && <div className="ic-approve ic-partial"><button type="button" className="btn partial-btn" aria-label={`${t('partialApprove')}: ${name}`} onClick={() => requestApproval(item.lineNo)}>
            <Icon name="incomplete_circle"/> <span>{t('partialApprove')}</span></button></div>}
        {!readonly && state === 'waiting' && <div className="ic-approve"><button type="button" className="btn approve-btn" aria-label={`${t('approveItem')}: ${name}`} onClick={() => requestApproval(item.lineNo)}>
            <Icon name="check"/> <span>{t('approveItem')}</span></button></div>}
        {(state === 'waiting' || state === 'done' || state === 'partial') && <RollbackButton line={item.lineNo}/>}
    </article>;
}

export function SaveBadge() {
    const state = useApp(s => s.saveState);
    const t = useT();
    return <span className="save-state" role="status" data-key={state ?? ''} hidden={!state}>{state && <><Icon name={SAVE_ICONS[state]}/>{t(state)}</>}</span>;
}

function Facts({sheet: s}: {sheet: Sheet}) {
    const t = useT();
    const facts: [string, string | null | undefined | false, string][] = [['directions_boat', [s.vesselName, s.voyage].filter(Boolean).join(' / '), 'vesselName'],
        ['description', s.manifest, 'manifest'], ['lock', s.declaredSeal, 'declaredSeal'], ['straighten', s.containerLength && `${s.containerLength}'`, 'containerLength'],
        ['anchor', s.loadingPort, 'loadingPort'], ['support_agent', s.shipAgent, 'shipAgent'], ['handshake', s.mainForwarder, 'mainForwarder'], ['folder', s.internalFile, 'internalFile'],
        ['tag', s.agentDeal, 'agentDeal'], ['print', s.printedAt?.slice(0, 16).replace('T', ' '), 'printedAt']];
    return <div className="facts">{facts.filter(f => f[1]).map(([icon, value, key]) =>
        <span key={key} className="fact"><Icon name={icon}/><span><small>{t(key)}</small><b dir="ltr">{value}</b></span></span>)}</div>;
}

/** The papers themselves: photos and PDF open in a new tab, Excel / Word are downloaded. */
function Originals({sheetId}: {sheetId: number}) {
    const [docs, setDocs] = useState<SheetDocument[]>([]);
    const t = useT();
    useEffect(() => {
        let stale = false;
        setDocs([]);
        api<SheetDocument[]>(`${SHEETS}/${sheetId}/documents`).then(d => { if (!stale) setDocs(d); }).catch(() => { /* offline */ });
        return () => { stale = true; };
    }, [sheetId]);
    return <div className="doc-links">{docs.map((d, n) => <a key={d.id} className="doc-link" target="_blank" rel="noopener" href={`${SHEETS}/${sheetId}/documents/${d.id}`} title={d.fileName}>
        <Icon name={fileIcon(d.contentType)}/>{t('originals')} · {t('page1', n + 1)}</a>)}</div>;
}
export const fileIcon = (type: string) => type.startsWith('image/') ? 'image' : type.includes('pdf') ? 'picture_as_pdf' : type.includes('sheet') || type.includes('excel') || type.includes('csv') ? 'table_view' : 'description';
