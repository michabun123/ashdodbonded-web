import {useEffect} from 'react';
import {closeDrawerOnMobile, dropLocal, importReportFile, newReport, openAdmin, openDialog, openLocal, openReport, removeReport, search, sendLocal, syncOutbox} from '../actions';
import {liveProgress, percent, reportState} from '../lib/sheet';
import {NARROW, set, tr, useApp, useT} from '../store';
import type {OutboxItem, ReportSummary} from '../types';
import {Icon, IconButton, useFilePicker} from './ui';

/** Side list: load, new, import, search, and the history with both documents under their container. */
export function Drawer() {
    const open = useApp(s => s.drawer), me = useApp(s => s.me)!, query = useApp(s => s.query), reports = useApp(s => s.reports), outbox = useApp(s => s.outbox);
    const t = useT();
    const [pickImport, importInput] = useFilePicker(f => void importReportFile(f[0]), {accept: '.json,application/json'});
    useEffect(() => {
        const key = (e: KeyboardEvent) => { if (e.key === 'Escape') closeDrawerOnMobile(); };
        document.addEventListener('keydown', key);
        return () => document.removeEventListener('keydown', key);
    }, []);
    const groups = new Map<string, ReportSummary[]>();
    reports.forEach(r => groups.set(r.containerNumber, [...groups.get(r.containerNumber) ?? [], r]));
    return <>
        {open && NARROW.matches && <div className="scrim" onClick={() => set({drawer: false})}/>}
        <aside className={`drawer ${open ? '' : 'hidden'}`}>
            <button className="btn filled wide" type="button" onClick={() => { closeDrawerOnMobile(); openDialog('load'); }}><Icon name="post_add"/> <span>{t('loadSheet')}</span></button>
            <button className="btn tonal wide" type="button" onClick={newReport}><Icon name="add"/> <span>{t('newReport')}</span></button>
            <button className="btn tonal wide import-entry" type="button" onClick={pickImport}><Icon name="upload_file"/> <span>{t('importReport')}</span></button>
            {importInput}
            {me.role === 'ADMIN' && <button className="btn tonal wide admin-entry" type="button" onClick={() => openAdmin()}><Icon name="admin_panel_settings"/> <span>{t('admin')}</span></button>}
            <div className="field outlined search"><Icon name="search" className="lead"/>
                <input id="search" placeholder=" " autoComplete="off" value={query} onChange={e => search(e.target.value)}/><label htmlFor="search">{t('search')}</label></div>
            {outbox.length > 0 && <section className="device-box">
                <div className="device-head"><Icon name="smartphone"/><span>{t('onDevice')}</span><span className="chip local">{outbox.length}</span><span className="spacer"/>
                    <IconButton className="small-icon" icon="cloud_sync" title={t('sendAll')} onClick={() => void syncOutbox(true)}/></div>
                <ul className="list device-list">{outbox.map(i => <LocalReport key={i.localId} item={i}/>)}</ul>
            </section>}
            <ul className="list" id="reportList">
                {[...groups].map(([container, list]) => <Container key={container} container={container} list={list}/>)}
                {!reports.length && <li className="empty">{t('noReports')}</li>}
            </ul>
        </aside>
    </>;
}

function Container({container, list}: {container: string; list: ReportSummary[]}) {
    const openId = useApp(s => s.localId ? null : s.current?.id), view = useApp(s => s.view);
    const current = useApp(s => list.some(r => r.id === s.current?.id) ? s.current : null), form = useApp(s => list.some(r => r.id === s.current?.id) ? s.form : null);
    const t = useT(), first = list[0], out = first.direction === 'EXPORT';
    const active = (id: number, v: string) => openId === id && view === v ? 'active' : '';
    return <li className="box">
        <div className="box-head"><span className={`avatar ${out ? 'export' : ''}`}><Icon name={out ? 'north_east' : 'south_west'}/></span>
            <span className="l1" dir="ltr">{container}</span><span className="l2">{[t(out ? 'export' : 'import'), first.vesselName, first.customer].filter(Boolean).join(' · ')}</span></div>
        {list.map(r => {
            // the open container follows every count at once, the others come from the server
            const live = r.id === current?.id && current.sheet && form && liveProgress(current.sheet.items, form);
            const s = live || r.sheet, state = reportState({status: r.status, sheet: s});
            return <section key={r.id} className={`visit ${openId === r.id ? 'current' : ''}`} data-state={state}>
                {openId === r.id && <div className="visit-now"><i className="pulse"/>{t('workingNow')}</div>}
                <div className="visit-head"><span className="visit-state"><Icon name={STATE_ICON[state]}/>{t(STATE_TEXT[state])}</span><span className="visit-date" dir="ltr">{r.unloadingDate}</span>
                    {!closedReport(r) && <IconButton className="small-icon danger" icon="delete" title={t('removeFromList')}
                        onClick={() => void removeReport(r, [t(STATE_TEXT[state]), s && t('reportHint', s.actual, s.declared)].filter(Boolean).join(', '))}/>}</div>
                {s && <div className="visit-progress"><span className="bar"><i style={{width: `${percent(s.actual, s.declared)}%`}}/></span><span>{t('itemsDone', s.completedItems, s.items)}</span></div>}
                {s && <DocButton view="sheet" icon="dashboard" title={t('sheetTally')} hint={t('sheetHint', s.items, s.declared)} active={active(r.id, 'sheet')} id={r.id}/>}
                <DocButton view="report" icon="assignment" title={t('tallyReport')} hint={s ? t('reportHint', s.actual, s.declared) : t('reportHintPlain')} active={active(r.id, 'report')} id={r.id}/>
            </section>;
        })}
    </li>;
}

const closedReport = (r: ReportSummary) => r.status === 'CLOSED';              // a closed report is kept: the server refuses to delete it
const STATE_ICON = {none: 'radio_button_unchecked', started: 'pending', ready: 'task_alt', done: 'lock'};
const STATE_TEXT = {none: 'stateNone', started: 'stateStarted', ready: 'stateReady', done: 'stateDone'};

/** One of the two documents; each has its own colour, so they are told apart before reading. */
function DocButton({view, icon, title, hint, active, id}: {view: 'sheet' | 'report'; icon: string; title: string; hint: string; active: string; id: number}) {
    return <button type="button" className={`doc ${active}`} data-view={view} aria-current={active ? 'true' : undefined} onClick={() => openReport(id, view)}>
        <span className="doc-tile"><Icon name={icon}/></span><span className="dn">{title}<small>{hint}</small></span><Icon name="chevron_right" className="doc-go"/></button>;
}

function LocalReport({item}: {item: OutboxItem}) {
    const localId = useApp(s => s.localId), lang = useApp(s => s.lang);
    const t = useT(), when = new Date(item.savedAt).toLocaleString(lang === 'he' ? 'he-IL' : lang, {dateStyle: 'short', timeStyle: 'short'});
    return <li className={`local ${item.localId === localId ? 'active' : ''}`} onClick={() => openLocal(item)}>
        <span className="avatar local"><Icon name="smartphone"/></span>
        <span className="l1">{String(item.body.containerNumber ?? '') || t('noContainer')}</span>
        <span className={`chip ${item.error ? 'error' : item.auto ? 'pending' : 'local'}`} title={item.error ?? undefined}>{t(item.error ? 'errorChip' : item.auto ? 'pendingChip' : 'localChip')}</span>
        <span className="l2">{[item.serverId ? `#${item.serverId}` : null, item.body.vesselName, when].filter(Boolean).join(' · ')}</span>
        <span className="local-acts" onClick={e => e.stopPropagation()}>
            <IconButton className="small-icon up" icon="cloud_upload" title={t('sendToServer')} onClick={() => void sendLocal(item)}/>
            <IconButton className="small-icon danger del" icon="delete" title={t('deleteLocal')} onClick={() => { if (confirm(tr('confirmDeleteLocal'))) dropLocal(item.localId); }}/>
        </span>
    </li>;
}
