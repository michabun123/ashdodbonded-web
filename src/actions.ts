/* What the app does: every screen calls these functions, all data lives in store.ts. */
import {flushSync} from 'react-dom';
import {dirOf, type Lang} from './i18n';
import {api, ApiError, messageOf, REPORTS, request, SHEETS, upload} from './lib/api';
import {damageText} from './lib/damages';
import {downloadFile, sheetPage, sha256, shrinkImage, toDataUrl} from './lib/files';
import {addLoad, freeColumn, lineTotal, patchLine, setCount, setDamage, toBody, toForm, touchLine, type Form, canRollBack, rollBack, rollbackFor, loads, type Rollback} from './lib/form';
import {keepLabels, keepPallets, labelsOf, refreshPallets, removeOneLoad} from './lib/packing';
import {goodsName, liveProgress, stateOf} from './lib/sheet';
import {readJson, writeJson} from './lib/storage';
import {get, NARROW, normaliseSettings, set, tr, type AdminTab, type Dialog, type Snack} from './store';
import type {CommonDamage, ItemRecognition, Employee, JobRole, MailContact, OutboxItem, Photo, Report, ReportBody, ReportSummary, Settings, SheetDraft, User} from './types';

// ---------------------------------------------------------------- messages, language, panels
let snackTimer: ReturnType<typeof setTimeout>;
let snackId = 0;
export function snack(text: string, error = false, action?: Snack['action'], done = false) {
    clearTimeout(snackTimer);
    set({snack: {id: ++snackId, text, error, action, done}});
    snackTimer = setTimeout(() => set({snack: null}), action ? 5000 : 3500);
}
export const fail = (e: unknown) => snack(messageOf(e), true);

export function setLanguage(lang: Lang) {
    set({lang});
    try { localStorage.setItem('sclad.lang', lang); } catch { /* not remembered */ }
    applyLanguage();
    if (get().me) loadList().catch(fail);
}
export function applyLanguage() {
    const root = document.documentElement;
    root.lang = get().lang;
    root.dir = dirOf(get().lang);
    document.title = `${tr('appTitle')} | Tally Report`;
}
export const openDialog = (dialog: Dialog) => set({dialog});
export const closeDialog = () => set({dialog: null});
export const closeDrawerOnMobile = () => { if (NARROW.matches) set({drawer: false}); };
export async function openAdmin(tab: AdminTab = 'employees') {
    closeDrawerOnMobile();
    await loadDirectory();
    set({dialog: 'admin', adminTab: tab});
}

// ---------------------------------------------------------------- sign-in
async function startApp(user: User) {
    writeJson('sclad.me', user);                                  // lets the app open without network next time
    set({me: user, loginError: '', outbox: readJson<OutboxItem[]>(outboxKey(user.username), [])});
    await Promise.all([refreshSettings(), loadDirectory()]);
    fillForm(null);
    await loadList().catch(fail);
    void loadContacts();
    void syncOutbox();                                            // reports kept on the device while offline
}
export async function checkSession() {
    try {
        const user = await api<User | null>('/api/auth/me');
        if (user) await startApp(user);
    } catch (e) {
        const cached = readJson<User | null>('sclad.me', null);
        if (e instanceof ApiError && e.offline && cached) {        // no network: keep working, save on the device
            await startApp(cached);
            snack(tr('offlineStart'));
        } else set({loginError: messageOf(e)});
    }
    set({ready: true});
}
export async function login(username: string, password: string): Promise<void> {
    set({loginError: ''});
    if (!username || !password) return set({loginError: tr('fillLogin')});
    try {
        await startApp(await api<User>('/api/auth/login', 'POST', {username, password}));
    } catch (e) { set({loginError: messageOf(e)}); }
}
export async function logout() {
    await flushSave();
    const waiting = get().outbox.length;
    if (waiting && !confirm(tr('logoutPending', waiting))) return;
    try { localStorage.removeItem('sclad.me'); } catch { /* nothing kept */ }
    try { await api('/api/auth/logout', 'POST'); } catch { /* offline: still clear locally */ }
    navigator.serviceWorker?.controller?.postMessage('clearApi');
    set({me: null, current: null, localId: null, reports: [], photos: [], dialog: null, viewing: null});
}

// ---------------------------------------------------------------- lists
export async function refreshSettings() {
    try {
        const settings = normaliseSettings(await api<Settings>('/api/v1/settings'));
        writeJson('sclad.settings', settings);
        set({settings});
    } catch { /* offline: the saved copy */ }
}
export async function loadDirectory() {
    try {
        const [roles, employees, damages] = await Promise.all([api<JobRole[]>('/api/v1/job-roles'), api<Employee[]>('/api/v1/employees'), api<CommonDamage[]>('/api/v1/common-damages')]);
        writeJson('sclad.directory', {roles, employees, damages});
        set({directory: {roles, employees, damages}});
    } catch { /* offline: the saved copy */ }
}
/** A name typed into a people field becomes an employee with the role of that field, without a visit to Settings. */
export async function addEmployee(fullName: string, reportField: string, role: string) {
    try {
        const saved = await api<Employee>('/api/v1/employees/from-report', 'POST', {fullName, reportField});
        set(s => ({directory: {...s.directory, employees: [...s.directory.employees.filter(e => e.id !== saved.id), saved]}}));
        snack(tr('employeeAdded', saved.fullName, role), false, undefined, true);
        await loadDirectory();
    } catch (e) { fail(e); }
}
/** A damage typed in a report is offered in every damage field from now on. */
export async function addDamage(text: string) {
    try {
        const saved = await api<CommonDamage>('/api/v1/common-damages/from-report', 'POST', {text, lang: get().lang});
        set(s => ({directory: {...s.directory, damages: [...s.directory.damages.filter(d => d.id !== saved.id), saved]}}));
        snack(tr('damageKept', damageText(saved, get().lang)), false, undefined, true);
        await loadDirectory();
    } catch (e) { fail(e); }
}
export async function loadContacts() {
    try {
        const contacts = await api<MailContact[]>('/api/v1/mail-contacts');
        writeJson('sclad.mailContacts', contacts);
        set({contacts});
    } catch { /* offline: the saved copy */ }
}
export async function loadList() {
    const query = get().query.trim();
    const page = await api<{content: ReportSummary[]}>(`${REPORTS}?size=50&q=${encodeURIComponent(query)}`);
    if (query === get().query.trim()) set({reports: page.content});       // a slower, older search never wins
}
let searchTimer: ReturnType<typeof setTimeout>;
export function search(query: string) {
    set({query});
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => loadList().catch(fail), 250);
}

// ---------------------------------------------------------------- the open report
export const isClosed = () => get().current?.status === 'CLOSED';
export const editForm = (change: (f: Form) => Form) => { if (!isClosed()) set(s => ({form: change(s.form)})); };

/** report = the server's report (null: a new one); content = what to show (a device copy may differ). */
export function fillForm(report: Report | null, content: Partial<ReportBody> | null = report as Partial<ReportBody> | null) {
    const before = get().current?.id;
    const form = {...toForm(content, get().settings, get().me?.fullName), sheet: !!report?.sheet};
    set(s => ({
        current: report, localId: null, invalid: [], approving: [], form: report?.status === 'DRAFT' ? refreshPallets(form) : form,
        ...(report && report.id === before ? {} : {photos: [], filter: 'all' as const, saveState: null, rollbacks: report ? savedRollbacks()[report.id] ?? {} : {}}),
        view: report?.sheet ? s.view : 'report'
    }));
    if (report && report.id !== before) void loadPhotos();
}
export async function newReport() { closeDrawerOnMobile(); await flushSave(); fillForm(null); }
export async function openReport(id: number, view: 'sheet' | 'report') {
    closeDrawerOnMobile();
    try {
        await flushSave();
        if (get().current?.id !== id) fillForm(await api<Report>(`${REPORTS}/${id}`));
        set({view: get().current?.sheet ? view : 'report'});
        window.scrollTo({top: 0});
    } catch (e) { fail(e); }
}

/** Saves the form (create or update). 'offline' = kept on the device instead. */
export async function persist(): Promise<'saved' | 'offline' | 'failed'> {
    if (isClosed()) return 'saved';
    await flushSave();                                            // counts from the cards first, never after
    const {form, current, localId} = get();
    set({invalid: []});
    if (!form.text.containerNumber.trim()) {
        set({invalid: ['containerNumber'], view: 'report'});
        snack(tr('containerRequired'), true);
        return 'failed';
    }
    try {
        const saved = current ? await api<Report>(`${REPORTS}/${current.id}`, 'PUT', toBody(form)) : await api<Report>(REPORTS, 'POST', toBody(form));
        fillForm(saved);
        if (localId) dropLocal(localId);
        await loadList().catch(() => {});
        return 'saved';
    } catch (e) {
        if (e instanceof ApiError && e.offline) { saveLocal(true); return 'offline'; }
        if (e instanceof ApiError) set({invalid: Object.keys(e.fields)});
        fail(e);
        return 'failed';
    }
}
export async function save() { if (await persist() === 'saved') snack(tr('saved')); }

const dropLocalOf = (reportId: number) => get().outbox.filter(i => i.serverId === reportId).forEach(i => dropLocal(i.localId));

export async function closeTally() {
    await flushSave();
    const {form, current} = get();
    if (!current) return;
    const items = current.sheet?.items ?? [];
    const counted = items.map(i => lineTotal(form.lines[i.lineNo - 1]));
    const sum = (n: number[]) => n.reduce((a, b) => a + b, 0);
    const differs = items.some((i, n) => counted[n] !== i.declared);
    const {waiting: {length: waiting}, completedItems} = liveProgress(items, form);
    if (items.length && completedItems === items.length) return set({dialog: 'finish'});
    if (!confirm(differs ? tr('closeMismatch', sum(counted), sum(items.map(i => i.declared))) : waiting ? tr('closeWaiting', waiting) : tr('confirmClose'))) return;
    try {
        await api(`${REPORTS}/${current.id}`, 'PUT', toBody(get().form));
        fillForm(await api<Report>(`${REPORTS}/${current.id}/close`, 'POST'));
        dropLocalOf(current.id);
        await loadList();
        snack(tr('tallyClosed'));
    } catch (e) { fail(e); }
}
/** A report without a sheet tally is complete: saved and locked, green. It can be opened again, so there is no question first. */
export async function completeReport() {
    if (isClosed() || get().current?.sheet || await persist() !== 'saved') return;
    const id = get().current!.id;
    try {
        fillForm(await api<Report>(`${REPORTS}/${id}/close`, 'POST'));
        await loadList();
        snack(tr('reportDone'), false, {label: tr('undo'), run: () => { if (get().current?.id === id) void reopenReport(); }}, true);
    } catch (e) { fail(e); }
}
/** Back to work: the completed report is yellow and can be changed again. */
export async function reopenReport() {
    const {current} = get();
    if (!current || current.sheet || !isClosed()) return;
    try {
        fillForm(await api<Report>(`${REPORTS}/${current.id}/reopen`, 'POST'));
        await loadList();
        snack(tr('reportOpen'));
    } catch (e) { fail(e); }
}
export async function deleteReport() {
    const {current} = get();
    if (!current || !confirm(tr(current.sheet ? 'confirmDeleteBoth' : 'confirmDelete'))) return;
    await flushSave();
    try {
        await api(`${REPORTS}/${current.id}`, 'DELETE');
        dropLocalOf(current.id);
        fillForm(null);
        await loadList();
        snack(tr('deleted'));
    } catch (e) { fail(e); }
}

/** Removes a container from the side list, also when another one is open. `what` tells the user which of several it is. */
export async function removeReport(r: ReportSummary, what: string) {
    if (!confirm(tr('confirmRemove', r.containerNumber, what))) return;
    try {
        await flushSave();
        await api(`${REPORTS}/${r.id}`, 'DELETE');
        dropLocalOf(r.id);
        if (get().current?.id === r.id) fillForm(null);
        await loadList();
        snack(tr('deleted'));
    } catch (e) { fail(e); }
}

/** An open (not closed) report of the same container, whatever way its number is written. */
export async function findOpenReport(container: string): Promise<ReportSummary | undefined> {
    const same = (s: string) => s.replace(/[^a-z0-9]/gi, '').toUpperCase();
    const page = await api<{content: ReportSummary[]}>(`${REPORTS}?size=50&q=${encodeURIComponent(container.trim())}`);
    return [...page.content, ...get().reports].find(r => r.status !== 'CLOSED' && same(r.containerNumber) === same(container));
}

// ---------------------------------------------------------------- counting (saved without a button when there is a Sheet Tally)
const itemAt = (line: number) => get().current?.sheet?.items.find(i => i.lineNo === line);

export function countItem(line: number, qty: number) {
    const {form, settings, current} = get();
    const item = itemAt(line);
    if (!item || isClosed() || !(qty > 0)) return;
    const counted = addLoad(form, line, qty, item.marks || goodsName(item), settings);
    if (!counted) return snack(tr('tooManyLoads'), true);
    set({form: keepPallets(form, counted.form, line)});
    queueSave();
    askApproval(form);
    if (navigator.userActivation?.isActive) navigator.vibrate?.(15);
    const report = current!.id;
    snack(tr('countedN', line, qty), false, {label: tr('undo'), run: () => {
        set({snack: null});
        if (get().current?.id === report && get().form.lines[line - 1].counts[counted.column] === String(qty)) removeLoad(line, counted.column);
    }});
}
/** "All counted": the item is complete, so the approval popup opens at once. A mistake is taken back with rollbackItem. */
export function countRest(line: number) {
    const item = itemAt(line), before = get().form;
    if (!item) return;
    countItem(line, item.declared - lineTotal(before.lines[line - 1]));
    const after = get().form;
    if (after === before) return;                                 // closed, or no free column
    clearTimeout(doneTimer);
    askNow();                                                     // other items counted a moment ago
    rememberRollbacks({[line]: rollbackFor(before, after, line)});
    if (stateOf(after.lines[line - 1], item.declared) === 'waiting') requestApproval(line);
}
/** The same for an item that became complete on another device, where the state before is not known: its last load is taken away. */
export function rollbackLoad(line: number) {
    const last = loads(get().form.lines[line - 1]).at(-1);
    if (isClosed() || !last) return;
    leaveApproval(line);
    removeLoad(line, last.column);
    snack(tr('rolledBack', line, lineTotal(get().form.lines[line - 1])));
}
/** A mistaken approval, or closing with a condition, is taken back: the count, the labels and the note stay. The server forgets who approved. */
export function rollbackApproval(line: number) {
    const l = get().form.lines[line - 1];
    if (isClosed() || !(l.approved || l.partial)) return;
    editForm(f => patchLine(f, line, {approved: false, partial: false}));      // without asking for the approval again at once
    queueSave();
    snack(tr('openAgain', line));
}
/** The states before items became complete, per report: kept on the device, so a reload or another container does not lose them. */
const ROLLBACKS = 'sclad.rollbacks', savedRollbacks = () => readJson<Record<number, Record<number, Rollback>>>(ROLLBACKS, {});
function rememberRollbacks(added: Record<number, Rollback>) {
    const {current, rollbacks} = get();
    if (!current) return;
    const all = {...rollbacks, ...added};
    set({rollbacks: all});
    writeJson(ROLLBACKS, Object.fromEntries(Object.entries({...savedRollbacks(), [current.id]: all}).slice(-20)));      // the newest 20 reports
}
/** Back to the state before the item became complete: 7 / 9, with the condition it was closed with. */
export function rollbackItem(line: number) {
    const {form, rollbacks} = get(), r = rollbacks[line];
    if (isClosed() || !canRollBack(form, line, r)) return;
    leaveApproval(line);
    editForm(f => rollBack(f, line, r));                           // nothing new is complete: no question to ask
    queueSave();
    snack(tr('rolledBack', line, lineTotal(r.before)));
}
/** A change made on a Sheet Tally card or in its popup: applied and saved by itself. */
function editItem(change: (f: Form) => Form) {
    const before = get().form;
    editForm(change);
    queueSave();
    askApproval(before);
}
/** A change of one line in the table of the Tally Report. With a Sheet Tally behind it the item follows and it is saved by itself. */
export function editLine(line: number, change: (f: Form) => Form, palletsByHand = false) {
    const follow = (f: Form) => keepLabels(f, palletsByHand ? change(f) : keepPallets(f, change(f), line), line);
    if (get().current?.sheet) editItem(follow); else editForm(follow);
}
/** From a card to its line in the report: scrolled to the middle and marked for a moment. */
export function showInReport(line: number) {
    set({dialog: null, view: 'report'});
    setTimeout(() => {
        const rows = document.querySelectorAll(`#linesBody [data-line="${line}"]`);
        rows[0]?.scrollIntoView({block: 'center'});
        rows.forEach(r => r.classList.add('found'));
        setTimeout(() => rows.forEach(r => r.classList.remove('found')), 2600);
    });
}
/** From a line of the report to its card. The filter is cleared, because it may hide that card. */
export function showInSheet(line: number) {
    if (!itemAt(line)) return;
    set({dialog: null, view: 'sheet', filter: 'all'});
    setTimeout(() => {
        const card = document.querySelector(`.item-card[data-line="${line}"]`);
        card?.scrollIntoView({block: 'center'});
        card?.classList.add('found');
        setTimeout(() => card?.classList.remove('found'), 2600);
    });
}
/** From an item to its line in the Tally Report, with the window for the next load open. */
export function countInReport(line: number) {
    set({dialog: null, view: 'report'});
    setTimeout(() => {
        document.querySelector(`#linesBody [data-line="${line}"]`)?.scrollIntoView({block: 'center'});
        openAddLoad(line);
    });
}

/** "+" on a line of the report: a window asks how many packages this load has. The same for every package type. */
export function openAddLoad(line: number) {
    if (isClosed()) return;
    if (freeColumn(get().form, line) < 0) return snack(tr('tooManyLoads'), true);
    set({dialog: 'addLoad', openLine: line});
}
/** The answer of that window: written into the next free cell, which is then shown. */
export function addLoadInReport(line: number, packageType: string, qty: number) {
    const {form, settings, current} = get(), column = freeColumn(form, line);
    if (column < 0 || !(qty > 0) || isClosed()) return;
    flushSync(() => {
        set({dialog: null});
        editLine(line, f => touchLine(setCount(patchLine(f, line, {packageType}), line, column, String(qty), settings), line, settings));
    });
    showCell(line, column);
    const report = current?.id;
    snack(tr('countedN', line, qty), false, {label: tr('undo'), run: () => {
        set({snack: null});
        if (get().current?.id === report && get().form.lines[line - 1].counts[column] === String(qty)) removeLoad(line, column);
    }});
}
function showCell(line: number, column: number) {
    const cell = document.querySelector<HTMLInputElement>(`#linesBody [data-line="${line}"] [data-c="${column}"]`);
    if (!cell) return;
    cell.scrollIntoView({block: 'nearest', inline: 'center'});
    cell.classList.remove('flash');
    void cell.offsetWidth;                                        // restart the animation
    cell.classList.add('flash');
}

let doneTimer: ReturnType<typeof setTimeout>;
let countedBefore: {id: number; form: Form} | null = null;
/** Asks to approve an item as soon as its count is complete. Waits for a pause: "3" may be the beginning of "32". */
function askApproval(before: Form) {
    const {current} = get();
    if (!current?.sheet || isClosed()) return;
    if (countedBefore?.id !== current.id) countedBefore = {id: current.id, form: before};
    clearTimeout(doneTimer);
    doneTimer = setTimeout(askNow, 900);
}
function askNow() {
    const {current: now, form} = get(), from = countedBefore;
    countedBefore = null;
    if (!from || !now?.sheet || now.id !== from.id) return;
    const items = now.sheet.items, was = liveProgress(items, from.form).waiting;
    const complete = liveProgress(items, form).waiting.filter(line => !was.includes(line));
    const before = complete.filter(line => lineTotal(from.form.lines[line - 1]) < lineTotal(form.lines[line - 1]));      // not when there was too much
    if (before.length) rememberRollbacks(Object.fromEntries(before.map(line => [line, rollbackFor(from.form, form, line)])));
    requestApproval(...complete);
}
/** Puts items in the queue of the approval popup. */
export const requestApproval = (...lines: number[]) => set(s => ({approving: [...new Set([...s.approving, ...lines])]}));
/** "Not yet", or the answer was given: the popup goes on to the next complete item. */
export const leaveApproval = (line: number) => set(s => ({approving: s.approving.filter(l => l !== line)}));
/** Labels exist for what is counted now; another count needs other labels. */
export const hasLabels = (line: number) => { const l = get().form.lines[line - 1]; return l.labelsPrinted === lineTotal(l); };
/** For now a simulation: the labels are shown on the screen, "Print" only records that they were printed. */
/** The worker knows better how many pallets there are: as many labels will be printed. */
export const setPallets = (line: number, pallets: number) =>
    editItem(f => keepLabels(f, patchLine(f, line, {manualPallets: true, pallets: String(pallets)}), line));
export function labelsPrinted(line: number) {
    const {form} = get();
    editItem(f => patchLine(f, line, {labelsPrinted: lineTotal(f.lines[line - 1])}));
    snack(tr('labelsDone', labelsOf(form, line).length), false, undefined, true);
}
/** After the last item the tally itself can be finished. */
function itemFinished(message: string, line: number) {
    const report = get().current?.id, is = liveProgress(get().current?.sheet?.items ?? [], get().form);
    if (is.completedItems === is.items) set({dialog: 'finish', snack: null});
    else snack(message, false, {label: tr('undo'), run: () => { if (get().current?.id === report) rollbackApproval(line); }}, true);
}
/** The employee confirms that the item is complete: it turns green. The server records who did it. */
export function approveItem(line: number) {
    leaveApproval(line);
    const {current, form} = get(), items = current?.sheet?.items ?? [], item = itemAt(line);
    if (!item || isClosed() || !liveProgress(items, form).waiting.includes(line) || !hasLabels(line)) return;
    editItem(f => patchLine(f, line, {approved: true}));
    itemFinished(tr('itemDone', goodsName(item)), line);
}
/** The item is finished with less than declared; the note says why. */
export function finishPartially(line: number, note: string) {
    leaveApproval(line);
    const item = itemAt(line);
    if (!item || isClosed() || !note || !hasLabels(line) || stateOf(get().form.lines[line - 1], item.declared) !== 'started') return;
    editItem(f => patchLine(f, line, {note, partial: true}));
    itemFinished(tr('itemPartial', goodsName(item)), line);
}
/**
 * Closes the tally and sends it to the office. Two steps: when only the e-mail fails the tally stays closed, the window
 * stays open and the same button sends again.
 */
export async function finishTally(note: string, send: boolean) {
    try {
        await flushSave();
        const {current, form} = get();
        if (!current) return;
        if (!isClosed()) {
            await api(`${REPORTS}/${current.id}`, 'PUT', toBody(form));
            fillForm(await api<Report>(`${REPORTS}/${current.id}/close`, 'POST', {note}));
            dropLocalOf(current.id);
            await loadList().catch(() => {});
        }
        if (send) await api(`${REPORTS}/${current.id}/send-to-office`, 'POST');
        set({dialog: null});
        snack(tr(send ? 'sentToOffice' : 'tallyClosed'), false, undefined, true);
    } catch (e) { fail(e); }
}
/** The window for a problem with an item: missing, less or more than declared, damaged. */
export function openIssue(line: number) {
    leaveApproval(line);
    set({dialog: 'issue', openLine: line});
}
/** The problem is recorded with its note: the item is marked in its own colour and is not approved. */
export function saveIssue(line: number, note: string) {
    if (isClosed()) return;
    set({dialog: null});
    editLine(line, f => patchLine(f, line, {note, issue: true, approved: false, partial: false}));
    snack(tr('issueSaved', line));
}
/** The item goes back to what its count says; a complete one is offered for approval. The note and the photos stay. */
export function solveIssue(line: number, note: string) {
    if (isClosed()) return;
    set({dialog: null});
    editLine(line, f => patchLine(f, line, {note, issue: false}));
    snack(tr('issueSolved', line));
}
export const setItemNote = (line: number, note: string) => editItem(f => patchLine(f, line, {note}));
export const removeLoad = (line: number, column: number) => editItem(f => removeOneLoad(f, line, column, get().settings));
export const setItemType = (line: number, packageType: string) => editItem(f => keepLabels(f, keepPallets(f, patchLine(f, line, {packageType}), line), line));
export const setItemDamage = (line: number, text: string) => editItem(f => setDamage(f, line, text));
export function stepItem(by: number) {
    const lines = get().current?.sheet?.items.map(i => i.lineNo) ?? [];
    set({openLine: lines[(lines.indexOf(get().openLine) + by + lines.length) % lines.length]});
}

let pending: {id: number; body: ReportBody} | null = null;
let saveTimer: ReturnType<typeof setTimeout>;
let running: Promise<void> | null = null;
/** The form is copied now, so the save stays correct even if another container is opened meanwhile. */
function queueSave() {
    const {current, form} = get();
    if (!current || isClosed()) return;
    pending = {id: current.id, body: toBody(form)};
    set({saveState: 'savingNow'});
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flushSave, 500);
}
/** Sends what is waiting. One request at a time, so an older count never wins over a newer one. */
export async function flushSave(): Promise<void> {
    clearTimeout(saveTimer);
    running ??= sendPending().finally(() => { running = null; });
    await running;
    if (pending) await flushSave();
}
async function sendPending() {
    while (pending) {
        const job = pending;
        pending = null;
        try {
            const saved = await api<Report>(`${REPORTS}/${job.id}`, 'PUT', job.body);
            if (get().current?.id === job.id) set({current: saved});
            dropLocalOf(job.id);
            if (!pending) {
                if (get().current?.id === job.id) set({saveState: 'savedNow'});
                loadList().catch(() => {});
            }
        } catch (e) {
            if (!(e instanceof ApiError && e.offline)) { set({saveState: null}); fail(e); }
            else if (get().current?.id === job.id) { saveLocal(true); set({saveState: 'savedHere'}); }
        }
    }
}

// ---------------------------------------------------------------- reports kept on this device
const outboxKey = (user = get().me?.username) => `sclad.outbox.${user ?? '_'}`;
function writeOutbox(outbox: OutboxItem[]): boolean {
    if (!writeJson(outboxKey(), outbox)) { snack(tr('errorChip'), true); return false; }
    set({outbox});
    return true;
}
/** auto = kept because the network was down; sent by itself later. */
export function saveLocal(auto = false): boolean {
    const {current, localId, outbox, form} = get();
    if (isClosed()) return false;
    const id = localId ?? outbox.find(i => current && i.serverId === current.id)?.localId ?? `L${Date.now()}`;
    const item: OutboxItem = {localId: id, serverId: current?.id ?? null, savedAt: new Date().toISOString(), auto, error: null, body: toBody(form), sheet: current?.sheet ?? null};
    const list = outbox.some(i => i.localId === id) ? outbox.map(i => i.localId === id ? item : i) : [item, ...outbox];
    if (!writeOutbox(list)) return false;
    set({localId: id});
    snack(tr(auto ? 'savedOffline' : 'savedOnDevice'));
    return true;
}
export function dropLocal(id: string) {
    writeOutbox(get().outbox.filter(i => i.localId !== id));
    if (get().localId === id) set(s => ({localId: null, saveState: s.saveState === 'savedHere' ? 'savedNow' : s.saveState}));
}
export async function openLocal(item: OutboxItem) {
    closeDrawerOnMobile();
    await flushSave();
    fillForm(item.serverId ? {id: item.serverId, status: 'DRAFT', containerNumber: String(item.body.containerNumber ?? ''), sheet: item.sheet} : null, item.body);
    set({localId: item.localId});
}
async function pushLocal(item: OutboxItem) {
    const saved = item.serverId ? await api<Report>(`${REPORTS}/${item.serverId}`, 'PUT', item.body) : await api<Report>(REPORTS, 'POST', item.body);
    // counted again while it was being sent: keep the newer copy for the next round
    if (get().outbox.find(i => i.localId === item.localId)?.savedAt !== item.savedAt) return;
    const open = get().localId === item.localId;
    dropLocal(item.localId);
    if (open) fillForm(saved);
}
export async function sendLocal(item: OutboxItem) {
    try {
        await pushLocal(item);
        snack(tr('saved'));
        loadList().catch(() => {});
    } catch (e) {
        const error = e instanceof ApiError && e.offline ? null : messageOf(e);
        writeOutbox(get().outbox.map(i => i.localId === item.localId ? {...i, error} : i));
        fail(e);
    }
}
let syncing = false;
/** Only the automatic copies, unless all. */
export async function syncOutbox(all = false) {
    if (syncing || !get().me || !navigator.onLine) return;
    syncing = true;
    let sent = 0;
    try {
        for (const item of get().outbox.filter(i => all || i.auto)) {
            try { await pushLocal(item); sent++; } catch (e) {
                if (e instanceof ApiError && e.offline) break;                  // still no network: try later
                writeOutbox(get().outbox.map(i => i.localId === item.localId ? {...i, error: messageOf(e)} : i));
            }
        }
    } finally { syncing = false; }
    if (sent) { snack(tr('syncedN', sent)); loadList().catch(() => {}); }
}

// ---------------------------------------------------------------- damage photos
export const photoUrl = (p: Photo) => `${REPORTS}/${get().current?.id}/photos/${p.id}/image`;
export const photoLabel = (p: Photo) => p.lineNo ? `${tr('lineShort')} ${p.lineNo}` : tr('generalPhoto');
async function loadPhotos() {
    const id = get().current?.id;
    const photos = id ? await api<Photo[]>(`${REPORTS}/${id}/photos`).catch(() => []) : [];
    if (get().current?.id === id) set({photos});
}
export async function addPhotos(files: File[], lineNo: number | null) {
    if (!files.length || isClosed() || await persist() !== 'saved') return;     // the report must exist first
    const id = get().current!.id;
    let added = 0;
    for (const file of files) {
        snack(tr('uploading'));
        try {
            const fields: [string, string | Blob, string?][] = [['file', await shrinkImage(file), 'photo.jpg']];
            if (lineNo) fields.push(['lineNo', String(lineNo)]);
            await upload(`${REPORTS}/${id}/photos`, fields);
            added++;
        } catch (e) { fail(e); break; }
    }
    await loadPhotos();
    if (added === files.length) snack(tr('photoAdded'));
}
export async function deletePhoto(p: Photo) {
    if (!confirm(tr('confirmDeletePhoto'))) return;
    try {
        await api(`${REPORTS}/${get().current!.id}/photos/${p.id}`, 'DELETE');
        set({viewing: null});
        await loadPhotos();
        snack(tr('photoDeleted'));
    } catch (e) { fail(e); }
}

// ---------------------------------------------------------------- loading a Sheet Tally
/** Which item is on the photo? Only a suggestion: nothing is counted or stored. */
export const recognizeItem = async (photo: File) =>
    upload<ItemRecognition>(`${SHEETS}/${get().current!.sheet!.id}/recognitions`, [['file', await shrinkImage(photo), 'photo.jpg']]);

/** The two sample pages, served by the app itself: the same on a computer and on a phone. */
export const sampleFiles = (): Promise<File[]> => Promise.all([1, 2].map(async n =>
    new File([await (await request(`${SHEETS}/samples/${n}`)).blob()], `cage${n}.jpg`, {type: 'image/jpeg'})));

interface Reading { id: string; status: 'READING' | 'DONE' | 'FAILED'; sheet: SheetDraft | null; error: string | null }
/** Reads the files on the server. Nothing is saved: the clerk checks the result first. null = cancelled. */
export async function readSheet(files: File[], cancelled: () => boolean): Promise<SheetDraft | null> {
    const pages = await Promise.all(files.map(sheetPage)), hashes = await Promise.all(files.map(sha256));
    const fields: [string, string | Blob, string?][] = [...pages.map(p => ['file', p, p.name] as [string, Blob, string]), ...hashes.map(h => ['sha256', h] as [string, string])];
    const {id} = await upload<Reading>(`${SHEETS}/readings`, fields);
    for (const until = Date.now() + 200_000; !cancelled() && Date.now() < until;) {
        const r = await api<Reading>(`${SHEETS}/readings/${id}`);
        if (r.status === 'DONE') return r.sheet;
        if (r.status === 'FAILED') throw new Error(r.error ?? tr('readFailed'));
        await new Promise(done => setTimeout(done, 1200));
    }
    if (cancelled()) return null;
    throw new Error(tr('readFailed'));
}
/** Creates both documents of the container and keeps the papers with it. */
export async function createSheet(body: unknown, files: File[]) {
    await flushSave();
    const report = await api<Report>(SHEETS, 'POST', body);
    let failed = 0;
    for (const f of files) {
        try {
            const p = await sheetPage(f);
            await upload(`${SHEETS}/${report.sheet!.id}/documents`, [['file', p, p.name]]);
        } catch { failed++; }
    }
    fillForm(report);
    set({view: 'sheet', dialog: null});
    window.scrollTo({top: 0});
    if (failed) snack(tr('docsFailed', failed), true); else snack(tr('sheetLoaded'));
    await loadList().catch(() => {});
}

// ---------------------------------------------------------------- export, share, report file
export async function fetchExport(format: string): Promise<File> {
    const {current} = get();
    const res = await request(`${REPORTS}/${current!.id}/export?format=${format}`);
    const cd = res.headers.get('Content-Disposition') ?? '';
    const star = /filename\*=UTF-8''([^;]+)/i.exec(cd)?.[1], plain = /filename="?([^";]+)"?/i.exec(cd)?.[1];
    const name = star ? decodeURIComponent(star) : plain && !plain.startsWith('=?') ? plain : `tally-${current!.id}.${format}`;
    const blob = await res.blob();
    return new File([blob], name, {type: blob.type});
}
/** Short text for WhatsApp / e-mail: container, direction, shipment and totals. */
export function shareText(): string {
    const r = get().current!;
    return [`${tr('appTitle')} — ${r.containerNumber}`,
        [tr(r.direction === 'EXPORT' ? 'export' : 'import'), r.vesselName, r.customer, r.unloadingDate].filter(Boolean).join(' · '),
        `${tr('totalPackages')}: ${r.totalPackages} · ${tr('palletsShort')}: ${r.totalPallets}`, tr(r.status !== 'CLOSED' ? 'draft' : r.sheet ? 'closed' : 'stateReady')].join('\n');
}
/** The phone's share sheet (WhatsApp, Gmail...). False when there is none. */
export async function shareNative(file: File, title = file.name, text = shareText()): Promise<boolean> {
    if (!navigator.canShare?.({files: [file]})) return false;
    try { await navigator.share({files: [file], title, text}); } catch (e) { return (e as Error).name === 'AbortError'; }
    return true;
}
export async function share(kind: 'pdf' | 'docx' | 'whatsapp' | 'email' | 'json') {
    const state = await persist();
    if (state === 'offline') setTimeout(() => snack(tr('exportOffline'), true, {label: tr('printPdf'), run: () => window.print()}), 2500);
    if (state !== 'saved') return;
    if (kind === 'email') { await loadContacts(); return openDialog('mail'); }
    snack(tr('preparing'));
    try {
        if (kind === 'json') { await exportReportFile(); return snack(tr('downloaded')); }
        const file = await fetchExport(kind === 'docx' ? 'docx' : 'pdf');
        if (kind !== 'whatsapp') { downloadFile(file); return snack(tr('downloaded')); }
        if (await shareNative(file)) return;
        // computer: the PDF is downloaded and WhatsApp Web opens with the text; the user attaches the file
        downloadFile(file);
        window.open(`https://wa.me/?text=${encodeURIComponent(shareText())}`, '_blank', 'noopener');
        snack(tr('attachHint'));
    } catch (e) { fail(e); }
}

const FILE_FORMAT = 'sclad-tally-report', FILE_VERSION = 1;
interface FilePhoto { lineNo?: number | null; caption?: string | null; data: string }
async function exportReportFile() {
    const current = get().current!;
    const photos: FilePhoto[] = [];
    for (const p of await api<Photo[]>(`${REPORTS}/${current.id}/photos`)) {         // a file is never written with a photo missing
        photos.push({lineNo: p.lineNo, caption: p.caption, data: await toDataUrl(await (await request(photoUrl(p))).blob())});
    }
    const content = {format: FILE_FORMAT, version: FILE_VERSION, exportedAt: new Date().toISOString(),
        source: {id: current.id, status: current.status, createdBy: current.createdBy}, report: toBody(get().form), photos};
    const name = (current.containerNumber || 'report').replace(/[^A-Za-z0-9_-]/g, '_');
    downloadFile(new File([JSON.stringify(content, null, 2)], `tally-${name}-${current.id}.json`, {type: 'application/json'}));
}
/** Always a NEW DRAFT; the server checks the report and every photo exactly like typed ones. */
export async function importReportFile(file: File) {
    const content = await file.text().then(JSON.parse).catch(() => null) as {format?: string; version?: number; report?: ReportBody; photos?: FilePhoto[]} | null;
    if (content?.format !== FILE_FORMAT || content.version !== FILE_VERSION || !content.report || typeof content.report !== 'object') return snack(tr('importBad'), true);
    snack(tr('importing'));
    try {
        await flushSave();
        const created = await api<Report>(REPORTS, 'POST', content.report);
        // creating fills empty fields (start time, storekeeper) with "now" and "me": put the file's own values back
        const saved = await api<Report>(`${REPORTS}/${created.id}`, 'PUT', content.report);
        let failed = 0;
        for (const p of Array.isArray(content.photos) ? content.photos : []) {
            try {
                const m = /^data:(image\/(?:jpeg|png));base64,(.+)$/.exec(p.data)!;
                const fields: [string, string | Blob, string?][] = [['file', new Blob([Uint8Array.from(atob(m[2]), c => c.charCodeAt(0))], {type: m[1]}), 'photo']];
                if (p.lineNo) fields.push(['lineNo', String(p.lineNo)]);
                if (p.caption) fields.push(['caption', p.caption]);
                await upload(`${REPORTS}/${saved.id}/photos`, fields);
            } catch { failed++; }
        }
        fillForm(saved);
        closeDrawerOnMobile();
        await loadList().catch(() => {});
        if (failed) snack(tr('importPhotos', failed), true); else snack(tr('imported'));
    } catch (e) { fail(e); }
}
