import {act, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {beforeEach, expect, it, vi} from 'vitest';
import {App} from './App';
import {checkSession, fillForm, flushSave} from './actions';
import {get, set} from './store';
import type {Report} from './types';

const report: Report = {
    id: 7, status: 'DRAFT', containerNumber: 'CSQU3054383', direction: 'IMPORT',
    sheet: {id: 3, containerNumber: 'CSQU3054383', items: [{lineNo: 1, goods: 'PIZZA OVEN', declared: 4, actual: 0}, {lineNo: 2, goods: 'CHAIRS', declared: 2, actual: 0}]},
    lines: [], remarks: []
};
let calls: {url: string; method: string; body: unknown}[];
let offline: boolean;

beforeEach(async () => {
    calls = [];
    offline = false;
    localStorage.clear();
    vi.stubGlobal('fetch', vi.fn(async (url: string, o: RequestInit = {}) => {
        const method = o.method ?? 'GET', body = typeof o.body === 'string' ? JSON.parse(o.body) : o.body;
        calls.push({url, method, body});
        if (offline) throw new TypeError('network');
        const json = (data: unknown) => new Response(JSON.stringify(data), {status: 200});
        if (url === '/api/auth/me') return json({username: 'anna', fullName: 'Anna', role: 'CLERK'});
        if (url === '/api/v1/settings') return json({packageTypes: [{code: 'CTN', nameEn: 'Carton'}, {code: 'PAL', nameEn: 'Pallet'}], minColumns: 10, maxColumns: 40, sheetReading: false});
        if (url.startsWith('/api/v1/tally-reports?')) return json({content: []});
        if (url.startsWith('/api/v1/sheets/samples/')) return new Response(new Uint8Array([1]), {status: 200});
        if (method === 'PUT') return json({...report, ...(body as object)});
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
    expect(document.querySelector('.item-card[data-line="2"]')!.getAttribute('data-state')).toBe('done');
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

it('the table in the item window adds pallets with cartons and loose packages together', async () => {
    openSheet();
    act(() => set({dialog: 'item', openLine: 1}));
    const type = (code: string, f: string, value: string) => fireEvent.change(document.querySelector(`.pack-table [data-type="${code}"][data-f="${f}"]`)!, {target: {value}});
    const submit = () => document.querySelector('.it-adder [type=submit]') as HTMLButtonElement;
    type('CTN', 'pallets', '3');
    expect(submit().disabled).toBe(true);                         // how many on each is missing
    type('CTN', 'each', '20');
    type('PAL', 'loose', '1');
    expect(document.querySelector('[data-count=outer]')!.getAttribute('aria-pressed')).toBe('true');      // 60 do not fit into 4
    fireEvent.click(submit());
    await act(flushSave);
    expect(puts().at(-1)!.body).toMatchObject({lines: [{lineNo: 1, packageType: 'PAL', pallets: 4, counts: expect.arrayContaining([3, 1])}], remarks: [{quantityRemark: '3 PAL × 20 CTN (60 CTN)'}]});
    expect((document.querySelector('.pack-table [data-type="CTN"][data-f="each"]') as HTMLInputElement).value).toBe('');
    fireEvent.click(document.querySelector('.added-table .danger')!);
    await act(flushSave);
    expect(puts().at(-1)!.body).toMatchObject({lines: [{lineNo: 1, pallets: 1}], remarks: []});
});
