import {useEffect, useRef, useState, type ClipboardEvent} from 'react';
import {closeDialog, createSheet, fail, findOpenReport, openReport, readSheet, sampleFiles, shareNative, snack} from '../actions';
import {messageOf} from '../lib/api';
import {downloadFile} from '../lib/files';
import {containerCheck, num, parseNumber, reportState} from '../lib/sheet';
import {tr, useApp, useT} from '../store';
import type {ReportSummary, SheetDraft} from '../types';
import {fileIcon} from './SheetView';
import {Icon, Modal, useFilePicker} from './ui';

export const MAX_ITEMS = 15;                  // the tally report form has 15 lines
const MAX_FILES = 10, MAX_SIZE = 8 * 1024 * 1024;
const HEADER: [string, string, number][] = [['containerNumber', 'containerNo', 20], ['containerLength', 'containerLength', 10], ['manifest', 'manifest', 50],
    ['declaredSeal', 'declaredSeal', 50], ['vesselName', 'vesselName', 80], ['voyage', 'voyage', 17], ['loadingPort', 'loadingPort', 50], ['shipAgent', 'shipAgent', 100],
    ['mainForwarder', 'mainForwarder', 100], ['internalFile', 'internalFile', 50], ['agentDeal', 'agentDeal', 50], ['barcode', 'barcodeText', 60]];
const COLUMNS: [string, string, number?][] = [['itemRef', 'itemRef', 50], ['marks', 'marks', 255], ['declared', 'declared'], ['weightKg', 'weightKg'], ['volumeM3', 'volumeM3'],
    ['goods', 'goods', 255], ['consignee', 'consignee', 150], ['forwarder', 'forwarder', 100]];
const NUMBERS = new Set(['declared', 'weightKg', 'volumeM3']);

/** A row keeps every value that was read from the paper, also those without a column here (cages, location...). */
export interface Row { key: number; values: Record<string, string>; extra: Record<string, unknown> }
let rowKey = 0;
const str = (v: unknown) => v == null ? '' : String(v);
export const newRow = (item: Record<string, unknown> = {}): Row => ({key: ++rowKey, extra: item, values: Object.fromEntries(COLUMNS.map(([k]) => [k, str(item[k])]))});
const used = (r: Row) => Object.values(r.values).some(v => v.trim());
export const badCell = (k: string, v: string) => {
    if (!NUMBERS.has(k)) return false;
    const n = parseNumber(v);
    return k === 'declared' ? !(Number.isInteger(n) && n! > 0) : n !== null && !(n >= 0);
};

/** Rows copied from Excel: filled from the clicked cell to the right and down, adding rows up to the limit. */
export function pasteInto(rows: Row[], at: number, column: string, text: string): Row[] {
    const first = COLUMNS.findIndex(([k]) => k === column), next = [...rows];
    text.replace(/\r/g, '').replace(/\n+$/, '').split('\n').forEach((line, i) => {
        if (at + i >= MAX_ITEMS) return;
        const row = next[at + i] ?? newRow(), values = {...row.values};
        line.split('\t').forEach((v, c) => { const k = COLUMNS[first + c]?.[0]; if (k) values[k] = v.trim(); });
        next[at + i] = {...row, values};
    });
    return next;
}

/** The text exactly as it will be created; null values stay empty. */
export function toSheet(extra: Record<string, unknown>, header: Record<string, string>, rows: Row[]) {
    return {...extra, ...Object.fromEntries(HEADER.map(([k]) => [k, header[k]?.trim() || null])),
        items: rows.filter(used).map(r => ({...r.extra, ...Object.fromEntries(COLUMNS.map(([k]) => [k, NUMBERS.has(k) ? parseNumber(r.values[k]) : r.values[k].trim() || null]))}))};
}

/**
 * Load a Sheet Tally: 1) files - several at once, the two sample pages are chosen from the start; 2) read and fill in;
 * 3) check, correct and create. Typing or pasting from Excel works without any file.
 */
export function LoadDialog() {
    const canRead = useApp(s => !!s.settings.sheetReading);
    const t = useT();
    const [files, setFiles] = useState<File[]>([]), [samples, setSamples] = useState<File[]>([]);
    const [header, setHeader] = useState<Record<string, string>>({}), [extra, setExtra] = useState<Record<string, unknown>>({});
    const [rows, setRows] = useState<Row[]>(() => [newRow(), newRow(), newRow()]);
    const [reading, setReading] = useState(false), [note, setNote] = useState<{ok: boolean; text: string} | null>(null);
    const [creating, setCreating] = useState(false), [checked, setChecked] = useState(false), [over, setOver] = useState(false);
    const [twin, setTwin] = useState<ReportSummary | null>(null);               // the same container, already in the list
    const seconds = useSeconds(reading), run = useRef(0), review = useRef<HTMLHeadingElement>(null);

    useEffect(() => {
        let stale = false;
        sampleFiles().then(f => { if (!stale) { setSamples(f); setFiles(now => now.length ? now : f); } }).catch(() => { /* offline: no samples */ });
        return () => { stale = true; run.current++; };                    // closing the window stops waiting for a reading
    }, []);

    const onlySamples = files.length === samples.length && files.every(f => samples.includes(f));
    const addFiles = (more: File[]) => {
        const good = more.filter(f => { const ok = f.size <= MAX_SIZE || f.type.startsWith('image/'); if (!ok) snack(tr('fileTooBig', f.name), true); return ok; });
        if (!good.length) return;
        const next = [...(onlySamples ? [] : files), ...good];            // own files replace the samples
        if (next.length > MAX_FILES) snack(tr('maxFiles', MAX_FILES), true);
        setFiles(next.slice(0, MAX_FILES));
        setNote(null);
    };
    const [pick, input] = useFilePicker(addFiles, {multiple: true, accept: 'image/*,.heic,.heif,.pdf,.xlsx,.xls,.docx,.csv,.txt'});

    const fill = (d: SheetDraft) => {
        const {items, ...rest} = d;
        setExtra(rest);
        setHeader(Object.fromEntries(HEADER.map(([k]) => [k, str(rest[k])])));
        setRows(items.slice(0, MAX_ITEMS).map(i => newRow(i as Record<string, unknown>)));
        setChecked(false);
    };
    const read = async () => {
        const id = ++run.current;
        setReading(true);
        setNote(null);
        try {
            const draft = await readSheet(files, () => run.current !== id);
            if (!draft || run.current !== id) return;
            fill(draft);
            setNote({ok: true, text: 'readDone'});
            setTimeout(() => review.current?.scrollIntoView({behavior: 'smooth', block: 'start'}));
        } catch (e) {
            if (run.current === id) setNote({ok: false, text: messageOf(e)});
        } finally { if (run.current === id) setReading(false); }
    };
    const saveToDevice = async () => {
        if (files.length === 1 && await shareNative(files[0], files[0].name, '')) return;
        files.forEach((f, i) => setTimeout(() => downloadFile(f), i * 400));      // a browser drops downloads started together
        snack(tr('downloaded'));
    };

    const missing = !header.containerNumber?.trim(), filled = rows.filter(used);
    const create = async (again = false) => {
        setChecked(true);
        if (missing) return snack(tr('containerRequired'), true);
        if (!filled.length || filled.some(r => COLUMNS.some(([k]) => badCell(k, r.values[k])))) return snack(tr('needItem'), true);
        setCreating(true);
        if (!again) {
            const found = await findOpenReport(header.containerNumber).catch(() => undefined);
            if (found) { setTwin(found); setCreating(false); return; }
        }
        setTwin(null);
        try { await createSheet(toSheet(extra, header, rows), files); } catch (e) { fail(e); setCreating(false); }
    };
    const edit = (key: number, k: string, v: string) => setRows(rs => rs.map(r => r.key === key ? {...r, values: {...r.values, [k]: v}} : r));
    const paste = (e: ClipboardEvent, at: number, k: string) => {
        const text = e.clipboardData.getData('text');
        if (!/[\t\n]/.test(text.trim())) return;
        e.preventDefault();
        setRows(rs => pasteInto(rs, at, k, text));
    };
    const sum = (k: string) => filled.reduce((s, r) => s + (parseNumber(r.values[k]) || 0), 0);
    const valid = containerCheck(header.containerNumber ?? '');

    return <Modal className="loader" onClose={closeDialog} title={t('loadTitle')}>
        <form noValidate onSubmit={e => { e.preventDefault(); void create(); }}>
            <h3><i>1</i><span>{t('step1')}</span></h3>
            <button type="button" className={`drop ${over ? 'over' : ''}`} onClick={pick} onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
                    onDrop={e => { e.preventDefault(); setOver(false); addFiles([...e.dataTransfer.files]); }}>
                <Icon name="upload_file"/><b>{t('dropFiles')}</b><small>{t('dropHint')}</small></button>{input}
            <div className="ld-files-row">
                <div className="file-chips">{files.map((f, i) => <span key={`${f.name}-${i}`} className="file-chip"><Icon name={fileIcon(f.type || f.name)}/><span dir="auto">{f.name}</span>
                    <button type="button" aria-label={`${t('delete')} ${f.name}`} onClick={() => { setFiles(files.filter(x => x !== f)); setNote(null); }}><Icon name="close"/></button></span>)}</div>
                <span className="spacer"/>
                {samples.length > 0 && !onlySamples && <button type="button" className="btn text small" onClick={() => { setFiles(samples); setNote(null); }}><Icon name="restart_alt"/> <span>{t('sampleFiles')}</span></button>}
                {files.length > 0 && <button type="button" className="btn text small" onClick={saveToDevice}><Icon name="download"/> <span>{t('saveToDevice')}</span></button>}
            </div>
            <div className="ld-read">
                {reading
                    ? <><button type="button" className="btn filled" disabled><Icon name="progress_activity" className="spin"/> <span>{t('readingNow', files.length, seconds)}</span></button>
                        <button type="button" className="btn text" onClick={() => { run.current++; setReading(false); }}>{t('stopReading')}</button></>
                    : <button type="button" className={`btn ${note?.ok ? 'tonal' : 'filled'}`} disabled={!files.length} onClick={read}><Icon name="document_scanner"/> <span>{t('readFill')}</span></button>}
            </div>
            {!canRead && files.length > 0 && !onlySamples && !note && <p className="ld-note"><Icon name="info"/>{t('readOff')}</p>}
            {note && <p className={`ld-note ${note.ok ? 'ok' : ''}`} role="status"><Icon name={note.ok ? 'task_alt' : 'warning'}/>{note.ok ? t(note.text) : note.text}</p>}

            <h3 ref={review}><i>2</i><span>{t('step2')}</span>{valid !== null && <span className={`ld-check ${valid ? 'ok' : 'bad'}`}><Icon name={valid ? 'verified' : 'warning'}/>{t(valid ? 'checkOk' : 'checkBad')}</span>}</h3>
            <div className="grid">{HEADER.map(([k, label, max]) => <div key={k} className={`field outlined ${k === 'containerNumber' ? 'required' : ''} ${checked && missing && k === 'containerNumber' ? 'invalid' : ''}`}>
                <input name={k} maxLength={max} placeholder=" " dir="auto" autoComplete="off" aria-label={t(label)} value={header[k] ?? ''} onChange={e => { setHeader({...header, [k]: e.target.value}); setTwin(null); }}/><label aria-hidden="true">{t(label)}</label></div>)}</div>

            <h3><i>3</i><span>{t('step3')}</span><small>{t('pasteHint')}</small></h3>
            <div className="table-wrap"><table className="ld-table">
                <thead><tr><th/>{COLUMNS.map(([k, label]) => <th key={k}>{t(label)}</th>)}<th/></tr></thead>
                <tbody>{rows.map((r, i) => <tr key={r.key}><td className="n">{i + 1}</td>
                    {COLUMNS.map(([k, label, max]) => <td key={k} className={`c-${k}`}><input maxLength={max} inputMode={max ? undefined : 'decimal'} dir="auto" autoComplete="off" aria-label={`${t(label)} ${i + 1}`}
                        className={checked && used(r) && badCell(k, r.values[k]) ? 'bad' : ''} value={r.values[k]} onChange={e => edit(r.key, k, e.target.value)} onPaste={e => paste(e, i, k)}/></td>)}
                    <td><button type="button" className="icon-btn small-icon ld-del" aria-label={`${t('deleteRow')} ${i + 1}`} onClick={() => setRows(rows.filter(x => x !== r))}><Icon name="close"/></button></td></tr>)}</tbody>
            </table></div>
            <button type="button" className="btn text" onClick={() => rows.length < MAX_ITEMS ? setRows([...rows, newRow()]) : snack(tr('maxItems', MAX_ITEMS), true)}><Icon name="add"/> <span>{t('addItem')}</span></button>
            {twin && <div className="ld-twin" role="alert"><Icon name="content_copy"/><span>{t('duplicateFound', twin.containerNumber, t(TWIN_TEXT[reportState(twin)]))}</span>
                <button type="button" className="btn filled" onClick={() => { closeDialog(); void openReport(twin.id, 'sheet'); }}><Icon name="folder_open"/> <span>{t('openExisting')}</span></button>
                <button type="button" className="btn text" onClick={() => void create(true)}>{t('createAnyway')}</button></div>}
            <div className="dialog-actions ld-actions">
                <span className="hint">{`${filled.length} ${t('items')} · ${num(sum('declared'))} ${t('declared')} · ${num(sum('weightKg'))} kg · ${num(sum('volumeM3'), 2)} m³`}</span><span className="spacer"/>
                <button type="submit" className={`btn ${note?.ok || filled.length ? 'filled' : 'tonal'}`} disabled={creating || reading}><Icon name="library_add_check"/> <span>{t('createBoth')}</span></button>
            </div>
        </form>
    </Modal>;
}

const TWIN_TEXT = {none: 'stateNone', started: 'stateStarted', ready: 'stateReady', done: 'stateDone'};

function useSeconds(active: boolean): number {
    const [s, setS] = useState(0);
    useEffect(() => {
        setS(0);
        if (!active) return;
        const timer = setInterval(() => setS(x => x + 1), 1000);
        return () => clearInterval(timer);
    }, [active]);
    return s;
}
