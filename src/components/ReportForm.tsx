import {useState, type InputHTMLAttributes, type ReactNode} from 'react';
import {closeTally, completeReport, deleteReport, editForm, openDialog, reopenReport, save, saveLocal, share} from '../actions';
import {totals, YES_NO, type TextField, type YesNoField} from '../lib/form';
import {useApp, useReadonly, useT} from '../store';
import {LinesTable} from './LinesTable';
import {People} from './People';
import {Remarks} from './Remarks';
import {SaveBadge} from './SheetView';
import {Field, Icon, Segmented, useFlash} from './ui';

const SIZES = ["20'", "40'", "40' HC", "45'"];
const setText = (name: TextField, value: string) => editForm(f => ({...f, text: {...f.text, [name]: value}}));

/** TALLY REPORT: what was really counted, with the same fields as the paper form. */
export function ReportForm() {
    const readonly = useReadonly();
    return <form id="form" className={readonly ? 'readonly' : ''} noValidate onSubmit={e => { e.preventDefault(); void save(); }}>
        <Hero/>
        <Shipment/>
        <Packages/>
        <Remarks/>
        <Closing/>
        <Actions/>
    </form>;
}

/** One text field of the report, connected to the store. */
function Text({name, ...input}: {name: TextField} & InputHTMLAttributes<HTMLInputElement>) {
    const value = useApp(s => s.form.text[name]), invalid = useApp(s => s.invalid.includes(name));
    const t = useT();
    return <Field label={t(name)} name={name} value={value} invalid={invalid} autoComplete="off" {...input} onChange={e => setText(name, e.target.value)}/>;
}

export function CardHead({icon, title, children}: {icon: string; title: string; children?: ReactNode}) {
    return <div className="card-head"><span className="card-icon msr" aria-hidden="true">{icon}</span><h2>{title}</h2>{children}</div>;
}

/** Summary on top: container, direction, shipment and the live totals. */
function Hero() {
    const form = useApp(s => s.form), alone = useApp(s => !!s.current && !s.current.sheet), done = useReadonly();
    const t = useT(), sum = totals(form), out = form.direction === 'EXPORT', x = form.text;
    const kpi = (icon: string, value: string | number, label: string, main = '') =>
        <div className={`kpi ${main}`}><Icon name={icon}/><span className="kpi-v">{value}</span><span className="kpi-l">{t(label)}</span></div>;
    return <section className={`hero ${out ? 'export' : ''}`} data-state={alone ? done ? 'ready' : 'started' : undefined}>
        <div className="hero-id">
            <span className="hero-icon"><Icon name={out ? 'north_east' : 'south_west'}/></span>
            <div className="hero-text">
                <div className="hero-title">{x.containerNumber.trim() || t('newReport')}</div>
                <div className="hero-sub">{[t(out ? 'export' : 'import'), x.vesselName, x.customer, x.containerSize, x.unloadingDate].map(v => v.trim()).filter(Boolean).join(' · ')}</div>
                {alone && <span className="hero-state"><Icon name={done ? 'task_alt' : 'pending'}/> {t(done ? 'stateReady' : 'stateStarted')}</span>}
            </div>
        </div>
        <div className="kpis">
            {kpi('inventory_2', sum.packages.toLocaleString(), 'totalPackages', 'primary')}
            {kpi('forklift', sum.loads, 'loadsTitle')}
            {kpi('pallet', sum.pallets, 'palletsShort')}
            {kpi('format_list_numbered', sum.lines, 'linesTitle')}
        </div>
    </section>;
}

function Shipment() {
    const direction = useApp(s => s.form.direction), text = useApp(s => s.form.text);
    const t = useT();
    const page = (name: TextField) => <input type="number" min="1" name={name} className="mini" aria-label={t('page')} value={text[name]} onChange={e => setText(name, e.target.value)}/>;
    const size = text.containerSize;
    return <section className="card">
        <CardHead icon="local_shipping" title={t('shipment')}>
            <Segmented name="direction" value={direction} onChange={v => editForm(f => ({...f, direction: v as typeof direction}))}
                       options={[['IMPORT', <><Icon name="south_west"/> <span>{t('import')}</span></>], ['EXPORT', <><Icon name="north_east"/> <span>{t('export')}</span></>]]}/>
            <div className="page-no"><span>{t('page')}</span> {page('pageNumber')} / {page('pageCount')}</div>
        </CardHead>
        <div className="grid">
            <Text name="vesselName"/>
            <People name="workManager" role="WORK_MANAGER" icon="engineering" single/>
            <Text name="containerNumber" required maxLength={20} dir="ltr"/>
            <People name="storekeeperName" role="STOREKEEPER" icon="warehouse" single/>
            <div className="field outlined">
                <select name="containerSize" value={size} aria-label={t('containerSize')} onChange={e => setText('containerSize', e.target.value)}>
                    <option value=""/>
                    {[...SIZES, ...(size && !SIZES.includes(size) ? [size] : [])].map(v => <option key={v}>{v}</option>)}
                </select><label aria-hidden="true">{t('containerSize')}</label>
            </div>
            <Text name="customer"/>
            <People name="forkliftOperators" role="FORKLIFT_OPERATORS" icon="forklift"/>
            <Text name="seal1" dir="ltr"/>
            <Text name="seal2" dir="ltr"/>
            <People name="workers" role="WORKERS" icon="construction"/>
            <Text name="manifest" dir="ltr"/>
            <Text name="gush"/>
            <Text name="unloadingDate" type="date"/>
        </div>
    </section>;
}

function Packages() {
    const loadCount = useApp(s => totals(s.form).loads);
    const t = useT();
    return <section className="card">
        <CardHead icon="inventory_2" title={t('packages')}>
            <span className="hint">{t('packagesHint')}</span>
            <span className="spacer"/>
            <SaveBadge/>
            <button type="button" className="guide-btn" onClick={() => openDialog('guide')}><Icon name="school"/><span>{t('guideButton')}</span></button>
            <span className="chip draft">{loadCount} {t('loads')}</span>
        </CardHead>
        <LinesTable/>
    </section>;
}

function Closing() {
    const yesNo = useApp(s => s.form.yesNo);
    const t = useT();
    const answer = (name: YesNoField, value: string) => editForm(f => ({...f, yesNo: {...f.yesNo, [name]: value}}));
    return <section className="card">
        <CardHead icon="task_alt" title={t('closing')}/>
        <div className="grid">
            <Text name="startTime" type="time"/>
            <Text name="endTime" type="time"/>
            <Text name="signature"/>
            <Text name="closedByName"/>
            <Text name="closedDate" type="date"/>
        </div>
        <div className="checks">{YES_NO.map(name => <div key={name} className="yesno"><span>{t(name)}</span>
            <Segmented name={name} value={yesNo[name]} options={[['true', t('yes')], ['false', t('no')]]} onChange={v => answer(name, v)}/></div>)}</div>
    </section>;
}

const SHARE: ['pdf' | 'docx' | 'whatsapp' | 'email' | 'json', string, string, string, string][] = [
    ['pdf', 'pdf', 'picture_as_pdf', 'exportPdf', ''], ['docx', 'word', 'description', 'exportDocx', ''], ['whatsapp', 'wa', '', 'sendWhatsapp', ''],
    ['email', 'mail', 'mail', 'sendEmail', 'emailShort'], ['json', 'json', 'file_save', 'exportReport', 'exportShort']];
const PLAIN: Record<string, string> = {pdf: 'PDF', docx: 'Word', whatsapp: 'WhatsApp'};

/** The bar at the bottom: total, share, close, save. */
function Actions() {
    const form = useApp(s => s.form), hasReport = useApp(s => !!s.current), sheet = useApp(s => !!s.current?.sheet);
    const readonly = useReadonly(), t = useT(), sum = totals(form);
    const bar = useFlash<HTMLDivElement>(sum.packages);
    const [busy, setBusy] = useState(false);
    const run = async (work: () => Promise<unknown>) => {           // no double saves or downloads
        if (busy) return;
        setBusy(true);
        try { await work(); } finally { setBusy(false); }
    };
    return <div className="actions">
        <div className="bar-total" ref={bar} role="status" aria-live="polite">
            <span className="bt-l">{t('total')}</span><b>{sum.packages.toLocaleString()}</b><span className="bt-s"><span>{sum.loads}</span> <span>{t('loads')}</span></span>
        </div>
        {hasReport && !readonly && <button type="button" className="btn text danger" id="btnDelete" onClick={deleteReport}><Icon name="delete"/> <span>{t('delete')}</span></button>}
        <div className="share-bar" role="group">
            {SHARE.map(([kind, cls, icon, title, label]) => <button key={kind} type="button" className={`share-btn ${cls}`} title={t(title)} disabled={busy} onClick={() => run(() => share(kind))}>
                {icon ? <Icon name={icon}/> : <WhatsApp/>}<span className="lbl">{PLAIN[kind] ?? t(label)}</span></button>)}
        </div>
        <span className="spacer"/>
        {!sheet && (readonly
            ? <button type="button" className="btn outlined" id="btnReopen" disabled={busy} onClick={() => run(reopenReport)}><Icon name="undo"/> <span>{t('rollback')}</span></button>
            : <button type="button" className="btn approve-btn" id="btnComplete" disabled={busy || !sum.loads} onClick={() => run(completeReport)}><Icon name="check"/> <span>{t('complete')}</span></button>)}
        {sheet && !readonly && <button type="button" className="btn tonal" id="btnClose" onClick={closeTally}><Icon name="lock"/> <span>{t('closeTally')}</span></button>}
        <button type="button" className="btn tonal" id="btnSaveLocal" title={t('saveOnDeviceHint')} disabled={readonly} onClick={() => saveLocal()}><Icon name="save_as"/> <span>{t('saveOnDevice')}</span></button>
        <button type="submit" className="btn filled" id="btnSave" disabled={readonly}><Icon name="cloud_upload"/> <span>{t('save')}</span></button>
    </div>;
}

const WhatsApp = () => <svg className="wa-logo" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.3-.4.8-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.2-.2-.4-.3Z"/></svg>;
