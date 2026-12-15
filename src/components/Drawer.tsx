import {Fragment, useEffect} from 'react';
import {closeDrawerOnMobile, dropLocal, importReportFile, newReport, openAdmin, openDialog, openLocal, openReport, search, sendLocal, syncOutbox} from '../actions';
import {percent} from '../lib/sheet';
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
    const t = useT(), first = list[0], out = first.direction === 'EXPORT';
    const active = (id: number, v: string) => openId === id && view === v ? 'active' : '';
    return <li className="box">
        <div className="box-head"><span className={`avatar ${out ? 'export' : ''}`}><Icon name={out ? 'north_east' : 'south_west'}/></span>
            <span className="l1" dir="ltr">{container}</span><span className="l2">{[t(out ? 'export' : 'import'), first.vesselName, first.customer].filter(Boolean).join(' · ')}</span></div>
        {list.map(r => {
            const s = r.sheet, closed = r.status === 'CLOSED';
            return <Fragment key={r.id}>
                {s && <button type="button" className={`doc ${active(r.id, 'sheet')}`} data-view="sheet"
                              data-state={s.completedItems === s.items ? 'done' : s.actual ? 'started' : 'none'} onClick={() => openReport(r.id, 'sheet')}>
                    <Icon name="dashboard"/><span className="dn">{t('sheetTally')}</span><span className="dp" dir="ltr">{s.completedItems}/{s.items}</span>
                    <span className="bar"><i style={{width: `${percent(s.actual, s.declared)}%`}}/></span></button>}
                <button type="button" className={`doc ${active(r.id, 'report')}`} data-view="report" onClick={() => openReport(r.id, 'report')}>
                    <Icon name="assignment"/><span className="dn">{t('tallyReport')}<small>{r.unloadingDate}</small></span>
                    <span className={`chip ${closed ? 'closed' : 'draft'}`}>{t(closed ? 'closed' : 'draft')}</span></button>
            </Fragment>;
        })}
    </li>;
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
