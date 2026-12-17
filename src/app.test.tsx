import {act, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {beforeEach, expect, it, vi} from 'vitest';
import {App} from './App';

vi.mock('./lib/files', async original => ({...await original<object>(), shrinkImage: async (f: Blob) => f}));
import {addLoadInReport, approveItem, checkSession, labelsPrinted, fillForm, flushSave} from './actions';
import {get, set} from './store';
import type {Report} from './types';

const report: Report = {
    id: 7, status: 'DRAFT', containerNumber: 'CSQU3054383', direction: 'IMPORT',
    sheet: {id: 3, containerNumber: 'CSQU3054383', items: [{lineNo: 1, goods: 'PIZZA OVEN', declared: 4, actual: 0}, {lineNo: 2, goods: 'CHAIRS', declared: 2, actual: 0}]},
    lines: [], remarks: []
};
let calls: {url: string; method: string; body: unknown}[];
let offline: boolean;
let mailDown: boolean;
let guess: object | null;
const forklift = {id: 5, name: 'Forklift driver', icon: 'forklift', reportField: 'FORKLIFT_OPERATORS', active: true};
let employees: object[];
let damages: object[];
let alone: object;                                                // what makes the report one without a sheet tally

beforeEach(async () => {
    await flushSave();                                            // an autosave of the test before must not land in this one
    calls = [];
    offline = false;
    mailDown = false;
    guess = null;
    employees = [];
    alone = {};
    damages = [{id: 1, text: 'Torn box', active: true}, {id: 2, text: 'Wet box', active: true}];
    localStorage.clear();
    vi.stubGlobal('fetch', vi.fn(async (url: string, o: RequestInit = {}) => {
        const method = o.method ?? 'GET', body = typeof o.body === 'string' ? JSON.parse(o.body) : o.body;
        calls.push({url, method, body});
        if (offline) throw new TypeError('network');
        const json = (data: unknown) => new Response(JSON.stringify(data), {status: 200});
        if (url === '/api/auth/me') return json({username: 'anna', fullName: 'Anna', role: 'CLERK'});
        if (url === '/api/v1/settings') return json({packageTypes: [{code: 'CTN', nameEn: 'Carton'}, {code: 'PAL', nameEn: 'Pallet'}], minColumns: 10, maxColumns: 40, sheetReading: false, officeEmail: 'office@example.com'});
        if (url.startsWith('/api/v1/tally-reports?')) return json({content: []});
        if (url.startsWith('/api/v1/sheets/samples/')) return new Response(new Uint8Array([1]), {status: 200});
        if (url === '/api/v1/job-roles') return json([forklift]);
        if (url === '/api/v1/common-damages') return json(damages);
        if (url === '/api/v1/common-damages/from-report') {
            const added = {id: 8, text: (body as {text: string}).text, active: true};
            damages.push(added);
            return json(added);
        }
        if (url === '/api/v1/employees') return json(employees);
        if (url === '/api/v1/employees/from-report') {
            const added = {id: 1, fullName: (body as {fullName: string}).fullName, active: true, roleIds: [5]};
            employees.push(added);
            return json(added);
        }
        if (url.endsWith('/recognitions')) return guess ? json(guess) : new Response(JSON.stringify({detail: 'try again'}), {status: 502});
        if (url.endsWith('/close')) return json({...report, ...alone, status: 'CLOSED'});
        if (url.endsWith('/reopen')) return json({...report, ...alone, status: 'DRAFT'});
        if (url.endsWith('/send-to-office')) return mailDown ? new Response(JSON.stringify({detail: 'mail is down'}), {status: 502}) : new Response('', {status: 202});
        if (method === 'PUT') return json({...report, ...alone, ...(body as object)});
        if (url === '/api/v1/sheets') return json(report);
        return json([]);
    }));
    set({lang: 'en', me: null, ready: false, current: null, view: 'report', dialog: null, drawer: true});
    render(<App/>);
    await act(checkSession);
});

const openSheet = () => act(() => { fillForm(report); set({view: 'sheet'}); });
const puts = () => calls.filter(c => c.method === 'PUT');

it('a tap on a card is a number in the report, and is saved by itself', async () => {
    openSheet();
    fireEvent.click(document.querySelector(".q-one")!);
    await act(flushSave);
    expect(puts()).toHaveLength(1);
    expect(puts()[0].body).toMatchObject({lines: [{lineNo: 1, packageType: null, marks: 'PIZZA OVEN', counts: expect.arrayContaining([1])}]});
    act(() => set({view: 'report'}));
    expect((document.querySelector('[data-line="1"] [data-c="0"]') as HTMLInputElement).value).toBe('1');
});

it('a number typed in the report moves the card', () => {
    openSheet();
    act(() => set({view: 'report'}));
    fireEvent.change(document.querySelector('[data-line="2"] [data-c="0"]')!, {target: {value: '2'}});
    act(() => set({view: 'sheet'}));
    const card = () => document.querySelector('.item-card[data-line="2"]')!.getAttribute('data-state');
    expect(card()).toBe('waiting');
    act(() => { labelsPrinted(2); approveItem(2); });
    expect(card()).toBe('done');
});

it('"All counted" asks for the approval at once, and can be rolled back before and after it', () => {
    openSheet();
    const card = () => document.querySelector<HTMLElement>('.item-card[data-line="1"]')!;
    const popup = () => document.querySelector('.dialog.approve');
    const line = () => get().form.lines[0];
    fireEvent.click(card().querySelector('.q-one')!);
    const before = line(), all = () => fireEvent.click(card().querySelector('.q-all')!);
    expect(card().querySelector('.rollback-btn')).toBeNull();
    all();
    expect(popup()!.querySelector('.rollback-btn')!.textContent).toContain('Rollback to 1');
    fireEvent.click(popup()!.querySelector('.rollback-btn')!);
    expect(popup()).toBeNull();
    expect(line()).toEqual(before);
    all();
    act(() => { labelsPrinted(1); approveItem(1); });
    expect(card().dataset.state).toBe('done');
    fireEvent.click(card().querySelector('.rollback-btn')!);       // first the approval
    expect(card().dataset.state).toBe('waiting');
    expect(popup()).toBeNull();
    fireEvent.click(card().querySelector('.rollback-btn')!);       // then the count
    expect(line()).toEqual(before);
    expect(card().dataset.state).toBe('started');
    expect(card().querySelector('.rollback-btn')).toBeNull();
});

it('a mistaken approval or closing is taken back, also when the report was opened again', async () => {
    const line = (lineNo: number, count: number, more: object) => ({lineNo, packageType: 'CASE', marks: 'M', counts: [count], pallets: 1, labelsPrinted: count, ...more});
    act(() => { fillForm({...report, lines: [line(1, 4, {approved: true}), line(2, 1, {partial: true, note: 'one is lost'})]} as Report); set({view: 'sheet'}); });
    const card = (no: number) => document.querySelector<HTMLElement>(`.item-card[data-line="${no}"]`)!;
    const back = (no: number) => fireEvent.click(card(no).querySelector('.rollback-btn')!);
    expect([card(1).dataset.state, card(2).dataset.state]).toEqual(['done', 'partial']);
    back(1);
    back(2);
    expect([card(1).dataset.state, card(2).dataset.state]).toEqual(['waiting', 'started']);
    expect(card(2).querySelector('.rollback-btn')).toBeNull();
    expect(document.querySelector('.dialog.approve')).toBeNull();
    await act(flushSave);
    expect(puts().at(-1)!.body).toMatchObject({lines: [{lineNo: 1, approved: false, labelsPrinted: 4}, {lineNo: 2, partial: false, note: 'one is lost'}]});
    act(() => approveItem(1));
    fireEvent.click(screen.getByRole('button', {name: 'Undo'}));
    expect(card(1).dataset.state).toBe('waiting');
    act(() => { fillForm({...report, status: 'CLOSED', lines: [line(1, 4, {approved: true})]} as Report); set({view: 'sheet'}); });
    expect(document.querySelector('.rollback-btn')).toBeNull();
});

it('every item waiting for the approval can go back to the count before its last load', async () => {
    const line = (lineNo: number, counts: number[]) => ({lineNo, packageType: 'CTN', marks: 'M', counts, pallets: counts.length, labelsPrinted: 4});
    act(() => { fillForm({...report, lines: [line(1, [3, 1]), line(2, [2])]} as Report); set({view: 'sheet'}); });       // opened again: nothing is remembered
    const button = (no: number) => document.querySelector<HTMLElement>(`.item-card[data-line="${no}"] .rollback-btn`);
    const state = (no: number) => document.querySelector<HTMLElement>(`.item-card[data-line="${no}"]`)!.dataset.state;
    expect([button(1)!.textContent, button(2)!.textContent]).toEqual([expect.stringContaining('Rollback to 3'), expect.stringContaining('Rollback to 0')]);
    fireEvent.click(button(1)!);
    fireEvent.click(button(2)!);
    expect([state(1), state(2), button(1), button(2)]).toEqual(['started', 'none', null, null]);
    await act(flushSave);
    expect(puts().at(-1)!.body).toMatchObject({lines: [{lineNo: 1, approved: false}, {lineNo: 2, approved: false}]});
    expect(get().form.lines[0].counts.filter(Boolean)).toEqual(['3']);
});

it('a rollback restores "closed with a condition", also after a reload', () => {
    const before = {lineNo: 1, packageType: 'CTN', marks: 'M', counts: [3], pallets: 1, labelsPrinted: 3, partial: true, note: 'one is lost'};
    const open = (id: number, line: object) => act(() => { fillForm({...report, id, lines: [line]} as Report); set({view: 'sheet'}); });
    const card = () => document.querySelector<HTMLElement>('.item-card[data-line="1"]')!;
    open(8, before);
    expect(card().dataset.state).toBe('partial');
    vi.useFakeTimers();
    try {
        fireEvent.click(card().querySelector('.q-one')!);          // not "All counted": the last one was found
        act(() => { vi.advanceTimersByTime(1000); });
    } finally { vi.useRealTimers(); }
    expect(card().dataset.state).toBe('waiting');
    act(() => { fillForm(null); });
    open(8, {...before, counts: [3, 1], pallets: 2, labelsPrinted: 0, partial: false});
    expect(card().querySelector('.rollback-btn')!.textContent).toContain('Rollback to 3');
    fireEvent.click(card().querySelector('.rollback-btn')!);
    expect(card().dataset.state).toBe('partial');
    expect(get().form.lines[0]).toMatchObject({labelsPrinted: 3, note: 'one is lost', approved: false});
});

it('Settings show the common damages in the chosen language, with the other languages beside it', async () => {
    const put = () => calls.filter(c => c.method === 'PUT' && c.url.endsWith('/common-damages/1')).at(-1)!.body;
    act(() => set(s => ({lang: 'ru', dialog: 'admin', adminTab: 'damages', directory: {...s.directory, damages: [{id: 1, text: 'קרטון קרוע', textEn: 'Torn carton', textRu: 'Коробка порвана', sortOrder: 10, active: true}, {id: 2, text: 'שריטה', active: true}]}})));
    const heads = () => [...document.querySelectorAll('.dir-table th')].slice(0, 3).map(x => x.textContent);
    const first = () => document.querySelector<HTMLInputElement>('.dir-table tbody input')!;
    expect(heads()).toEqual(['Русский', 'עברית', 'English']);
    expect(first().value).toBe('Коробка порвана');
    act(() => set({lang: 'en'}));
    expect([heads()[0], first().value]).toEqual(['English', 'Torn carton']);
    expect(document.querySelectorAll<HTMLInputElement>('.dir-table tbody tr:nth-child(2) input')[0].placeholder).toBe('שריטה');
    fireEvent.change(first(), {target: {value: 'Torn box'}});
    await act(async () => { fireEvent.click(document.querySelector('.dir-table tbody tr .acts button')!); });
    expect(put()).toMatchObject({text: 'קרטון קרוע', textEn: 'Torn box', textRu: 'Коробка порвана'});
});

it('a report without a sheet tally is completed, and rolled back when it needs changes', async () => {
    alone = {sheet: null, lines: [{lineNo: 1, packageType: 'CTN', marks: 'M', counts: [5], pallets: 1}]};
    act(() => { fillForm({...report, ...alone} as Report); set({view: 'report'}); });
    const hero = () => document.querySelector<HTMLElement>('.hero')!.dataset.state, row = () => document.querySelector<HTMLElement>('tr[data-line="1"]')!.dataset.state;
    expect([hero(), document.querySelector('#btnClose')]).toEqual(['started', null]);
    await act(async () => { fireEvent.click(document.querySelector('#btnComplete')!); });
    expect(calls.filter(c => c.method !== 'GET').map(c => c.url.split('/').pop())).toEqual([String(report.id), 'close']);      // saved first
    expect([hero(), row(), document.querySelector('#btnComplete')]).toEqual(['ready', 'done', null]);
    await act(async () => { fireEvent.click(document.querySelector('#btnReopen')!); });
    expect([hero(), row(), get().current!.status]).toEqual(['started', undefined, 'DRAFT']);
    act(() => { fillForm({...report, status: 'CLOSED'} as Report); });
    expect(document.querySelector('#btnReopen')).toBeNull();          // a closed sheet tally stays closed
});

it('a rollback to nothing clears the start time, and another count ends the offer', () => {
    openSheet();
    const all = () => fireEvent.click(document.querySelector('.item-card[data-line="1"] .q-all')!);
    all();
    expect(get().form.text.startTime).not.toBe('');
    fireEvent.click(document.querySelector('.dialog.approve .rollback-btn')!);
    expect([get().form.text.startTime, get().form.lines[0].counts.join('')]).toEqual(['', '']);
    all();
    act(() => set({view: 'report', approving: []}));
    type(1, 0, '2');
    act(() => set({view: 'sheet'}));
    expect(document.querySelector('.rollback-btn')).toBeNull();
});

it('without network the count stays on the device', async () => {
    openSheet();
    offline = true;
    fireEvent.click(document.querySelector('.q-all')!);
    await act(flushSave);
    expect(get().saveState).toBe('savedHere');
    expect(JSON.parse(localStorage.getItem('sclad.outbox.anna')!)[0]).toMatchObject({serverId: 7, auto: true});
});

it('a closed report cannot be changed', () => {
    act(() => { fillForm({...report, status: 'CLOSED'}); set({view: 'report'}); });
    fireEvent.change(document.querySelector('[data-line="1"] [data-c="0"]')!, {target: {value: '9'}});
    expect(get().form.lines[0].counts[0]).toBe('');
    expect((document.getElementById('btnSave') as HTMLButtonElement).disabled).toBe(true);
});

it('loading starts with the two sample files; own files in other formats replace them', async () => {
    act(() => set({dialog: 'load'}));
    await waitFor(() => expect(document.querySelectorAll('.file-chip')).toHaveLength(2));
    const input = document.querySelector<HTMLInputElement>('.dialog input[type=file]')!;
    expect(input.multiple).toBe(true);
    fireEvent.change(input, {target: {files: [new File(['a'], 'list.xlsx'), new File(['b'], 'page.pdf', {type: 'application/pdf'}), new File(['c'], 'p.heic')]}});
    expect([...document.querySelectorAll('.file-chip')].map(c => c.textContent)).toEqual([expect.stringContaining('list.xlsx'), expect.stringContaining('page.pdf'), expect.stringContaining('p.heic')]);
});

it('the header stays while scrolling both ways; arrows appear', () => {
    const scroll = (y: number) => act(() => { Object.defineProperty(window, 'scrollY', {value: y, configurable: true}); window.dispatchEvent(new Event('scroll')); });
    const away = () => document.querySelector('.top-app-bar')!.classList.contains('away');
    scroll(400);
    expect(away()).toBe(false);
    expect((screen.getByRole('button', {name: 'Go to the top'}) as HTMLButtonElement).disabled).toBe(false);
    scroll(300);
    expect(away()).toBe(false);
    scroll(0);
    expect(screen.queryByRole('button', {name: 'Go to the top'})).toBeNull();
});

it('a new page offers loading a sheet without opening the menu', () => {
    fireEvent.click(document.querySelector('.start-card button')!);
    expect(get().dialog).toBe('load');
    act(() => { set({dialog: null}); fillForm(report); });
    expect(document.querySelector('.start-card')).toBeNull();
});

it('only the open container is marked as the one in work', () => {
    const row = (id: number) => ({id, direction: 'IMPORT' as const, status: 'DRAFT' as const, containerNumber: 'CSQU3054383', sheet: {items: 2, completedItems: 0, declared: 6, actual: 0}});
    act(() => { set({reports: [row(7), row(8)]}); fillForm(report); });
    expect(document.querySelectorAll('.visit')).toHaveLength(2);
    expect(document.querySelectorAll('.visit.current')).toHaveLength(1);
    expect(document.querySelector('.visit.current')!.getAttribute('data-state')).toBe('none');
});

it('removing from the list deletes that container and keeps the open one', async () => {
    const row = (id: number) => ({id, direction: 'IMPORT' as const, status: id === 9 ? 'CLOSED' as const : 'DRAFT' as const, containerNumber: 'CSQU3054383', sheet: null});
    vi.stubGlobal('confirm', () => true);
    act(() => { set({reports: [row(7), row(8), row(9)]}); fillForm(report); });
    const buttons = document.querySelectorAll('.visit-head .danger');
    expect(buttons).toHaveLength(2);                              // not for the closed one
    await act(async () => { fireEvent.click(buttons[1]); });
    await waitFor(() => expect(calls.filter(c => c.method === 'DELETE').map(c => c.url)).toEqual(['/api/v1/tally-reports/8']));
    expect(get().current?.id).toBe(7);
});

it('the language menu survives its own opening click, changes the language and closes', () => {
    const menu = () => document.querySelector('.menu');
    fireEvent.click(document.querySelector('.flag-btn')!);
    fireEvent.click(document.querySelector('.lang-menu')!);       // a real click reaches the document after the menu is shown
    expect(menu()).not.toBeNull();
    fireEvent.click(screen.getByText('Русский'));
    expect(get().lang).toBe('ru');
    expect(menu()).toBeNull();
    fireEvent.click(document.querySelector('.flag-btn')!);
    fireEvent.click(document.body);
    expect(menu()).toBeNull();
});

const row7 = {id: 7, direction: 'IMPORT' as const, status: 'DRAFT' as const, containerNumber: 'CSQU3054383', sheet: {items: 2, completedItems: 0, declared: 6, actual: 0}};
const type = (line: number, column: number, value: string) => fireEvent.change(document.querySelector(`[data-line="${line}"] [data-c="${column}"]`)!, {target: {value}});
const chosen = (line: number, code: string) => fireEvent.change(document.querySelector(`#linesBody [data-line="${line}"] select`)!, {target: {value: code}});
const rows = (line: number) => [...document.querySelectorAll(`.item-card[data-line="${line}"] .load-line`)].map(r => [r.querySelector('.ll-name')!.textContent, r.querySelector('.ll-qty')!.textContent]);

it('every count in the Tally Report is a row under the item, and is saved without a button', async () => {
    openSheet();
    act(() => set({view: 'report'}));
    chosen(1, 'CTN');
    type(1, 0, '32');
    type(1, 1, '34');
    chosen(2, 'PAL');
    type(2, 0, '1');
    await act(flushSave);
    expect(puts().at(-1)!.body).toMatchObject({lines: [{lineNo: 1, packageType: 'CTN', pallets: 2}, {lineNo: 2, packageType: 'PAL', pallets: 1}]});
    act(() => set({view: 'sheet'}));
    expect(rows(1)).toEqual([['Pallet 1', '32'], ['Pallet 2', '34']]);
    expect(rows(2)).toEqual([['Pallet', '1']]);
    expect(document.querySelector('.item-card[data-line="2"] .load-line .msr')!.textContent).toBe('pallet');
});

it('the side list follows the open container at once: red, yellow, green', () => {
    openSheet();
    act(() => set({reports: [row7], view: 'report'}));
    const visit = () => document.querySelector('.visit')!.getAttribute('data-state');
    expect(visit()).toBe('none');
    type(1, 0, '4');
    expect(document.querySelector('.visit-progress')!.textContent).toBe('0 of 2 items');
    act(() => { labelsPrinted(1); approveItem(1); });
    expect(visit()).toBe('started');
    expect(document.querySelector('.visit-progress')!.textContent).toBe('1 of 2 items');
    type(2, 0, '2');
    expect(visit()).toBe('started');                              // counted, not approved
    act(() => { labelsPrinted(2); approveItem(2); });
    expect(visit()).toBe('ready');
    type(2, 0, '');
    expect(visit()).toBe('started');
});

it('asks to approve a complete item, but not while a number is being typed', () => {
    vi.useFakeTimers();
    try {
        openSheet();
        act(() => set({view: 'report', snack: null}));
        const pause = () => act(() => { vi.advanceTimersByTime(1000); });
        const sign = () => document.querySelector('[data-line="1"] .tot-ok')?.getAttribute('aria-label');
        expect(sign()).toBe('Not started');
        expect(document.querySelector('[data-line="3"] .tot-ok')).toBeNull();        // no item on this line
        type(1, 0, '4');                                          // the beginning of 40
        expect(sign()).toBeUndefined();
        type(1, 0, '40');
        pause();
        const popup = () => document.querySelector('.dialog.approve');
        const printLabels = () => {
            expect(popup()!.querySelector<HTMLButtonElement>('.approve-btn')!.disabled).toBe(true);
            fireEvent.click(popup()!.querySelector('.ap-print')!);
            expect(document.querySelectorAll('.ticket')).toHaveLength(1);        // one load of cartons = one pallet
            fireEvent.click(document.querySelector('.dialog.labels .btn.filled')!);
            expect(document.querySelector('.dialog.labels')).toBeNull();
        };
        expect(popup()).toBeNull();
        type(1, 0, '4');
        pause();
        expect(popup()!.textContent).toContain('PIZZA OVEN');
        expect(document.activeElement!.tagName).toBe('H2');        // an Enter typed after the number approves nothing
        fireEvent.click(screen.getByRole('button', {name: 'Not yet'}));
        expect(popup()).toBeNull();
        expect(get().form.lines[0].approved).toBe(false);
        fireEvent.click(document.querySelector('[data-line="1"] .tot-approve')!);
        printLabels();
        fireEvent.click(popup()!.querySelector('.approve-btn')!);
        expect(popup()).toBeNull();
        expect(document.querySelector('[data-line="1"] .tot-ok')).not.toBeNull();
        expect(get().snack).toMatchObject({text: 'Completed: PIZZA OVEN', done: true});
        type(2, 0, '2');
        pause();
        printLabels();
        fireEvent.click(popup()!.querySelector('.approve-btn')!);
        expect(get().dialog).toBe('finish');
    } finally { vi.useRealTimers(); }
});

it('3 cases entered at once get 3 labels, and the number of pallets can be corrected before printing', async () => {
    openSheet();
    act(() => set({view: 'report'}));
    act(() => addLoadInReport(1, 'CASE', 3));
    fireEvent.click(document.querySelector('#linesBody [data-line="1"] .partial-btn')!);
    fireEvent.click(document.querySelector('.dialog.approve .ap-print')!);
    const tickets = () => [...document.querySelectorAll('.ticket p')].map(x => x.textContent);
    expect(tickets()).toEqual(['Pallet 1 · CASE', 'Pallet 2 · CASE', 'Pallet 3 · CASE']);
    const pallets = document.querySelector<HTMLInputElement>('.lb-pallets input')!;
    fireEvent.change(pallets, {target: {value: ''}});
    expect(tickets()).toHaveLength(3);                            // still typing
    fireEvent.change(pallets, {target: {value: '2'}});
    expect(tickets()).toHaveLength(2);
    fireEvent.click(document.querySelector('.dialog.labels .btn.filled')!);
    await act(flushSave);
    expect(puts().at(-1)!.body).toMatchObject({lines: [{lineNo: 1, pallets: 2, labelsPrinted: 3}]});
});

it('a common damage is chosen, and a new one is added on the fly; every row can upload a photo', async () => {
    openSheet();
    act(() => set({view: 'report'}));
    const field = document.querySelector<HTMLInputElement>('#remarksBody .rm-dmg input')!;
    const options = () => [...document.querySelectorAll('.damage-menu li')];
    const option = (text: string) => options().find(o => o.textContent!.includes(text))!;
    fireEvent.focus(field);
    expect(options().map(o => o.querySelector('.pm-name')!.textContent)).toEqual(['Torn box', 'Wet box']);
    fireEvent.click(option('Wet box'));
    expect(field.value).toBe('Wet box');
    fireEvent.change(field, {target: {value: 'Wet box, Bent corner'}});
    await act(async () => { fireEvent.click(option('Add "Bent corner"')); });
    expect(calls.find(c => c.url.endsWith('/common-damages/from-report'))!.body).toEqual({text: 'Bent corner', lang: 'en'});
    expect(get().directory.damages).toHaveLength(3);
    expect(get().form.remarks[0].damage).toBe('Wet box, Bent corner');
    fireEvent.keyDown(field, {key: 'ArrowDown'});
    fireEvent.keyDown(field, {key: 'Enter'});
    expect(field.value).toBe('Wet box, Bent corner, Torn box');
    fireEvent.blur(field);
    expect(options()).toHaveLength(0);
    expect(document.querySelectorAll('#remarksBody tr:first-child .row-cam')).toHaveLength(2);       // camera and upload
});

it('a problem needs a note, marks the line and blocks the approval until it is solved', async () => {
    openSheet();
    act(() => set({view: 'report'}));
    const row = () => document.querySelector<HTMLElement>('#linesBody [data-line="1"]')!;
    type(1, 0, '3');                                              // 3 of 4
    fireEvent.click(row().querySelector('.note-issue')!);
    const popup = () => document.querySelector('.dialog.issue');
    expect(popup()!.textContent).toContain('1 missing');
    expect(popup()!.querySelectorAll('.photo-acts button')).toHaveLength(2);        // camera, or a picture from the device
    fireEvent.click(popup()!.querySelector('[type=submit]')!);
    expect(popup()!.querySelector('[role=alert]')).not.toBeNull();
    fireEvent.change(document.querySelector('#isNote')!, {target: {value: ' one is missing '}});
    fireEvent.click(popup()!.querySelector('[type=submit]')!);
    expect(popup()).toBeNull();
    expect(row().dataset.state).toBe('issue');
    await act(flushSave);
    expect(puts().at(-1)!.body).toMatchObject({lines: [{lineNo: 1, note: 'one is missing', issue: true, approved: false}]});
    type(1, 0, '4');                                              // found, but the problem is still open
    expect(row().dataset.state).toBe('issue');
    fireEvent.click(row().querySelector('.note-issue')!);
    fireEvent.click(screen.getByRole('button', {name: /Problem solved/}));
    expect(row().dataset.state).toBe('waiting');
    expect(get().form.lines[0].note).toBe('one is missing');
    await act(flushSave);
});

it('partially done needs labels and a note; the finished tally goes to the office, also at the second try', async () => {
    openSheet();
    act(() => set({view: 'report'}));
    type(1, 0, '3');                                              // 3 of 4
    fireEvent.click(document.querySelector('#linesBody [data-line="1"] .partial-btn')!);
    const popup = () => document.querySelector('.dialog.approve.partial');
    const finish = () => popup()!.querySelector<HTMLButtonElement>('.approve-btn')!;
    expect(finish().disabled).toBe(true);
    fireEvent.click(popup()!.querySelector('.ap-print')!);
    expect([...document.querySelectorAll('.ticket header')].map(x => x.textContent)).toEqual(['PIZZA OVEN1 / 1']);
    expect(document.querySelector('.ticket p')!.textContent).toBe('Pallet 1 · 3 Carton');
    fireEvent.click(document.querySelector('.dialog.labels .btn.filled')!);
    expect(finish().disabled).toBe(true);                          // labels are printed, the note is still missing
    expect(popup()!.textContent).toContain('Write why the item is closed with a condition');
    fireEvent.change(document.querySelector('#apNote')!, {target: {value: '   '}});
    expect(finish().disabled).toBe(true);
    fireEvent.change(document.querySelector('#apNote')!, {target: {value: 'one is lost'}});
    expect(finish().disabled).toBe(false);
    fireEvent.click(finish());
    expect(document.querySelector<HTMLElement>('#linesBody [data-line="1"]')!.dataset.state).toBe('partial');
    expect(document.querySelector('#linesBody [data-line="1"] .contact-mgr')!.textContent).toContain('Contact the work manager');
    type(2, 0, '2');
    act(() => { labelsPrinted(2); approveItem(2); });
    const last = () => document.querySelector('.dialog.finish');
    expect(last()!.textContent).toContain('one is lost');
    expect(last()!.textContent).toContain('office@example.com');
    fireEvent.change(document.querySelector('#finNote')!, {target: {value: 'all in hall 2'}});
    mailDown = true;
    await act(async () => { fireEvent.submit(last()!.querySelector('form')!); });
    await waitFor(() => expect(last()!.textContent).toContain('the e-mail was not sent'));
    expect(puts().at(-1)!.body).toMatchObject({lines: [{lineNo: 1, partial: true, labelsPrinted: 3, note: 'one is lost'}, {lineNo: 2, approved: true, labelsPrinted: 2}]});
    expect(calls.find(x => x.url.endsWith('/close'))!.body).toEqual({note: 'all in hall 2'});
    mailDown = false;
    await act(async () => { fireEvent.submit(last()!.querySelector('form')!); });
    await waitFor(() => expect(last()).toBeNull());
    expect(calls.filter(x => x.url.endsWith('/close'))).toHaveLength(1);
});

it('a pallet number typed by hand stays', async () => {
    openSheet();
    act(() => set({view: 'report'}));
    type(1, 0, '4');
    fireEvent.change(document.querySelector('[data-line="1"] [data-f=pallets]')!, {target: {value: '9'}});
    type(1, 1, '3');
    await act(flushSave);
    expect(puts().at(-1)!.body).toMatchObject({lines: [{lineNo: 1, pallets: 9}]});
});

it('the item window lists the loads, removes one and leads to the line of the report', async () => {
    openSheet();
    fireEvent.click(document.querySelector('.q-one')!);
    fireEvent.click(document.querySelector('.q-one')!);
    act(() => set({dialog: 'item', openLine: 1}));
    expect(document.querySelector('.pack-table')).toBeNull();
    fireEvent.click(document.querySelector('.dialog.item .load-line .danger')!);
    expect(document.querySelectorAll('.dialog.item .load-line')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', {name: /Count in the Tally Report/}));
    expect(get().view).toBe('report');
    await waitFor(() => expect(get()).toMatchObject({dialog: 'addLoad', openLine: 1}));
    await act(flushSave);
});

it('+ asks how many packages the load has and adds it to the line', async () => {
    openSheet();
    act(() => set({view: 'report'}));
    const plus = (line: number) => fireEvent.click(document.querySelector(`#linesBody [data-line="${line}"] .add-load`)!);
    const popup = () => document.querySelector('.add-load-dialog');
    const qty = () => document.querySelector<HTMLInputElement>('#alQty')!;
    const submit = () => popup()!.querySelector<HTMLButtonElement>('[type=submit]')!;
    plus(1);
    fireEvent.click(submit());                                    // too early: it says what is missing, nothing is guessed
    expect(popup()!.querySelector('[role=alert]')!.textContent).toContain('Choose how it is packed');
    fireEvent.click(screen.getByRole('button', {name: 'Pallet'}));
    expect(qty().value).toBe('1');
    fireEvent.click(submit());
    expect(popup()).toBeNull();
    expect(get().form.lines[0]).toMatchObject({packageType: 'PAL', counts: ['1', ...Array(9).fill('')]});
    plus(2);
    fireEvent.click(screen.getByRole('button', {name: 'Carton'}));
    expect(qty().value).toBe('');
    fireEvent.change(qty(), {target: {value: '32'}});
    fireEvent.submit(popup()!.querySelector('form')!);
    plus(2);
    fireEvent.click(screen.getByRole('button', {name: /Same as the last load: 32/}));
    fireEvent.click(screen.getByRole('button', {name: '+1'}));
    fireEvent.click(submit());
    expect(get().form.lines[1].counts.slice(0, 3)).toEqual(['32', '33', '']);
    fireEvent.click(screen.getByRole('button', {name: 'Undo'}));
    expect(get().form.lines[1].counts.slice(0, 3)).toEqual(['32', '', '']);
    await act(flushSave);
    expect(puts().at(-1)!.body).toMatchObject({lines: [{lineNo: 1, packageType: 'PAL'}, {lineNo: 2, packageType: 'CTN'}]});
});

it('the tenth load opens a second row of ten under its own line only', async () => {
    openSheet();
    act(() => set({view: 'report'}));
    for (let i = 0; i < 10; i++) type(1, i, '5');
    const trs = (line: number) => document.querySelectorAll(`#linesBody tr[data-line="${line}"]`);
    expect([trs(1).length, trs(2).length]).toEqual([2, 1]);
    expect(trs(1)[1].nextElementSibling).toBe(trs(2)[0]);
    expect(trs(1)[0].querySelector('.marks')!.getAttribute('rowspan')).toBe('2');
    type(1, 10, '7');
    expect(document.querySelector('[data-line="1"] .tot-v')!.textContent).toBe('57');
    type(1, 10, '');
    type(1, 9, '');
    expect(trs(1)).toHaveLength(1);
    await act(flushSave);
});

it('a note typed in the table is saved and shown on the item', async () => {
    openSheet();
    act(() => set({view: 'report'}));
    fireEvent.change(document.querySelector('[data-line="2"] [data-f=note]')!, {target: {value: 'stands at gate 4'}});
    await act(flushSave);
    expect(puts().at(-1)!.body).toMatchObject({lines: [{lineNo: 2, note: 'stands at gate 4'}]});
    act(() => set({view: 'sheet'}));
    expect(document.querySelector('.item-card[data-line="2"] .ic-note')!.textContent).toContain('stands at gate 4');
});

it('a new name becomes an employee from the list of the field, or later from its chip', async () => {
    const field = document.querySelector('[data-field="FORKLIFT_OPERATORS"]')!, input = field.querySelector('input')!;
    const posts = () => calls.filter(c => c.url.endsWith('/from-report')).map(c => c.body);
    fireEvent.focus(input);
    fireEvent.change(input, {target: {value: 'Igor Levin'}});
    expect(field.querySelector('li.hl')!.className).toContain('free');                     // Enter still means: this report only
    await act(async () => { fireEvent.click(field.querySelector('li.employ')!); });
    expect(posts()).toEqual([{fullName: 'Igor Levin', reportField: 'FORKLIFT_OPERATORS'}]);
    expect(get().form.text.forkliftOperators).toBe('Igor Levin');
    expect(field.querySelector('.chip-add')).toBeNull();
    fireEvent.change(input, {target: {value: 'Dan'}});
    fireEvent.keyDown(input, {key: 'Enter'});
    expect(posts()).toHaveLength(1);
    await act(async () => { fireEvent.click(field.querySelector('.chip-add')!); });
    expect(posts()).toHaveLength(2);
    expect(field.querySelector('.chip-add')).toBeNull();
    expect(document.querySelector('[data-field="WORKERS"] li.employ')).toBeNull();        // no role fills that field
});

it('a double tap on a card opens its line in the report, one tap opens the item', async () => {
    openSheet();
    const card = () => document.querySelector('.item-card[data-line="2"] .ic-main')!;
    vi.useFakeTimers();
    try {
        fireEvent.click(card(), {detail: 1});
        expect(get().dialog).toBeNull();
        act(() => { vi.advanceTimersByTime(300); });
        expect([get().dialog, get().openLine, get().view]).toEqual(['item', 2, 'sheet']);
        act(() => set({dialog: null}));
        fireEvent.click(card(), {detail: 1});
        fireEvent.click(card(), {detail: 2});
        act(() => { vi.advanceTimersByTime(300); });
        expect([get().dialog, get().view]).toEqual([null, 'report']);
        expect(document.querySelector('#linesBody [data-line="2"]')!.classList.contains('found')).toBe(true);
        act(() => { vi.advanceTimersByTime(3000); });
        expect(document.querySelector('.found')).toBeNull();
    } finally { vi.useRealTimers(); }
});

it('a double click on a report line opens its card, but not from a filled field or a button', () => {
    openSheet();
    act(() => set({view: 'report', filter: 'done'}));
    type(1, 0, '3');
    const at = (css: string) => document.querySelector(`#linesBody [data-line="1"] ${css}`)!;
    vi.useFakeTimers();
    try {
        fireEvent.doubleClick(at('[data-c="0"]'));                 // selects the number to correct it
        fireEvent.doubleClick(at('.add-load'));
        fireEvent.doubleClick(document.querySelector('#linesBody [data-line="3"] .no')!);      // no item on this line
        expect(get().view).toBe('report');
        fireEvent.doubleClick(at('[data-c="1"]'));
        act(() => { vi.advanceTimersByTime(10); });
        expect([get().view, get().filter]).toEqual(['sheet', 'all']);
        expect(document.querySelector('.item-card[data-line="1"]')!.classList.contains('found')).toBe(true);
    } finally { vi.useRealTimers(); }
});

it('a photo suggests items; the person chooses and nothing is counted', async () => {
    URL.createObjectURL = () => 'blob:photo';
    URL.revokeObjectURL = () => {};
    openSheet();
    expect(screen.queryByRole('button', {name: 'Try to recognize'})).toBeNull();             // reading is off on this server
    act(() => set({settings: {...get().settings, sheetReading: true}}));
    fireEvent.click(screen.getByRole('button', {name: 'Try to recognize'}));
    const photograph = () => act(async () => { fireEvent.change(document.querySelector('.dialog.recognize input[type=file]')!, {target: {files: [new File(['x'], 'p.jpg', {type: 'image/jpeg'})]}}); });
    await photograph();
    expect(screen.getByRole('alert').textContent).toContain('try again');
    guess = {seen: 'OVEN 3000', matches: [{lineNo: 1, confidence: 'HIGH', reason: 'The name is on the label'}, {lineNo: 9, confidence: 'LOW', reason: ''}]};
    await photograph();
    expect(calls.at(-1)).toMatchObject({url: '/api/v1/sheets/3/recognitions', method: 'POST'});
    expect(document.querySelectorAll('.rc-match')).toHaveLength(1);
    expect(document.querySelector('.rc-match')!.textContent).toContain('The name is on the label');
    fireEvent.click(document.querySelector('.rc-match')!);
    expect([get().dialog, get().openLine]).toEqual(['item', 1]);
    expect(puts()).toHaveLength(0);
});
