import {describe, expect, it} from 'vitest';
import en from '../i18n/en.json';
import he from '../i18n/he.json';
import ru from '../i18n/ru.json';
import {translate} from '../i18n';
import {badCell, newRow, pasteInto, toSheet} from '../components/LoadDialog';
import type {Settings} from '../types';
import {barcodePath} from './barcode';
import {calculate} from './calc';
import {addLoad, formula, lineTotal, palletsOf, setCount, setDamage, toBody, toForm, totals} from './form';
import type {Line} from './form';
import {containerCheck, percent, reportState, stateOf} from './sheet';

const settings: Settings = {packageTypes: [{code: 'CTN'}], minColumns: 2, maxColumns: 4};

describe('report form', () => {
    it('counts a load into the next free column, with type, marks and start time', () => {
        const first = addLoad(toForm(null, settings), 3, 15, 'MARKS', settings)!;
        const second = addLoad(first.form, 3, 15, 'MARKS', settings)!;
        const line = second.form.lines[2];
        expect([first.column, second.column]).toEqual([0, 1]);
        expect(line.marks).toBe('MARKS');
        expect(lineTotal(line)).toBe(30);
        expect(formula(line)).toBe('2 × 15 =');
        expect(palletsOf(line)).toBe('2');
        expect(second.form.text.startTime).toMatch(/^\d\d:\d\d$/);
        expect(totals(second.form)).toEqual({packages: 30, loads: 2, pallets: 2, lines: 1});
    });

    it('a full lane opens the next one for this line only, up to the maximum', () => {
        let form = toForm(null, settings);
        const cells = (line: number) => form.lines[line - 1].counts.length;
        form = addLoad(form, 1, 1, 'A', settings)!.form;
        expect(cells(1)).toBe(2);
        form = addLoad(form, 1, 1, 'A', settings)!.form;
        expect([cells(1), cells(2)]).toEqual([4, 2]);
        form = setCount(form, 1, 1, '', settings);
        expect(cells(1)).toBe(2);                                  // the empty lane goes again
        for (let i = 0; i < 3; i++) form = addLoad(form, 1, 1, 'A', settings)!.form;
        expect(cells(1)).toBe(4);
        expect(cells(2)).toBe(2);
        expect(toForm(toBody(form), settings).lines[0].counts).toEqual(['1', '1', '1', '1']);
        expect(addLoad(form, 1, 1, 'A', settings)).toBeNull();
    });

    it('sends what it received, and keeps pallets typed by hand', () => {
        const body = {direction: 'EXPORT' as const, containerNumber: 'MSCU1234566', weighed: false, startTime: '08:15:00',
            lines: [{lineNo: 2, packageType: 'PAL', marks: 'X', counts: [5, null, 7], pallets: 9}], remarks: [{lineNo: 2, damageRemark: 'wet', quantityRemark: null}]};
        const out = toBody(toForm(body, settings));
        expect(out).toMatchObject({direction: 'EXPORT', containerNumber: 'MSCU1234566', weighed: false, sorted: null, startTime: '08:15', remarks: body.remarks});
        expect(out.lines[0]).toMatchObject({lineNo: 2, packageType: 'PAL', pallets: 9});
        expect(out.lines[0].counts.slice(0, 3)).toEqual([5, null, 7]);
    });

    it('keeps a note and an approval; another count needs another approval', () => {
        const note = toForm({lines: [{lineNo: 3, packageType: null, marks: null, counts: [2], pallets: null, note: 'gate 4', approved: true}]}, settings);
        expect(toBody(note).lines[0]).toMatchObject({lineNo: 3, note: 'gate 4', approved: true});
        expect(toBody(setCount(note, 3, 0, '2', settings)).lines[0].approved).toBe(true);
        expect(toBody(setCount(note, 3, 0, '1', settings)).lines[0].approved).toBe(false);
        expect(toBody(setCount(note, 3, 0, '', settings)).lines).toMatchObject([{lineNo: 3, note: 'gate 4'}]);      // a note alone is kept
    });

    it('removing a load and clearing a damage remark leave nothing behind', () => {
        const counted = addLoad(toForm(null, settings), 1, 3, 'A', settings)!.form;
        const empty = setDamage(setDamage(setCount(counted, 1, 0, '', settings), 1, 'broken'), 1, '');
        expect(lineTotal(empty.lines[0])).toBe(0);
        expect(toBody(empty).remarks).toEqual([]);
    });
});

describe('sheet', () => {
    it('checks a container number', () => {
        expect(containerCheck('CSQU 305438-3')).toBe(true);
        expect(containerCheck('CSQU3054384')).toBe(false);
        expect(containerCheck('CSQU')).toBeNull();
    });
    it('knows the state of an item', () => {
        const at = (n: number, more: Partial<Line> = {}) => stateOf({...setCount(toForm(null, settings), 1, 0, String(n), settings).lines[0], ...more}, 5);
        expect([at(0), at(2), at(5), at(5, {approved: true}), at(6, {approved: true}), at(5, {approved: true, issue: true}), at(2, {partial: true}), at(2, {partial: true, note: 'lost'})]).toEqual(['none', 'started', 'waiting', 'done', 'over', 'issue', 'started', 'partial']);
        expect(percent(9, 5)).toBe(100);
    });
    it('draws a barcode only for text it can encode', () => {
        expect(barcodePath('ABC-123')?.path).toMatch(/^M/);
        expect(barcodePath('שלום')).toBeNull();
    });
});

describe('loading a sheet', () => {
    it('pastes Excel rows from the clicked cell, up to 15 items', () => {
        const rows = pasteInto([newRow()], 0, 'marks', 'A\t5\t1,250.5\r\nB\t2\n');
        expect(rows).toHaveLength(2);
        expect(rows[0].values).toMatchObject({itemRef: '', marks: 'A', declared: '5', weightKg: '1,250.5'});
        expect(pasteInto([], 0, 'marks', Array(20).fill('x\t1').join('\n'))).toHaveLength(15);
    });
    it('keeps values that have no column, and the corrections made by hand', () => {
        const row = newRow({goods: 'OVEN', declared: 3, cages: 2});
        row.values.declared = '4';
        expect(toSheet({printedAt: '2026-01-01T10:00:00'}, {containerNumber: ' MSCU1 '}, [row, newRow()]))
            .toMatchObject({printedAt: '2026-01-01T10:00:00', containerNumber: 'MSCU1', manifest: null, items: [{goods: 'OVEN', declared: 4, cages: 2, marks: null}]});
    });
    it('finds wrong numbers', () => {
        expect([badCell('declared', '0'), badCell('declared', '1.5'), badCell('declared', '7'), badCell('weightKg', ''), badCell('weightKg', 'abc')]).toEqual([true, true, false, false, true]);
    });
});

describe('texts and calculator', () => {
    it('has every text in three languages', () => {
        expect(Object.keys(en).sort()).toEqual(Object.keys(he).sort());
        expect(Object.keys(ru).sort()).toEqual(Object.keys(he).sort());
        expect(translate('en', 'countedN', 3, 12)).toContain('12');
    });
    it('calculates with precedence and refuses nonsense', () => {
        expect(calculate('2+3×(4−1)')).toBe(11);
        expect(calculate('2+')).toBeNaN();
    });
});

it('a container is not started, in progress, ready to close or closed', () => {
    const sheet = (actual: number, completedItems: number) => ({items: 2, completedItems, declared: 6, actual});
    expect(reportState({status: 'DRAFT', sheet: sheet(0, 0)})).toBe('none');
    expect(reportState({status: 'DRAFT', sheet: sheet(3, 1)})).toBe('started');
    expect(reportState({status: 'DRAFT', sheet: sheet(6, 2)})).toBe('ready');
    expect(reportState({status: 'DRAFT', sheet: null})).toBe('started');
    expect(reportState({status: 'CLOSED', sheet: sheet(3, 1)})).toBe('done');
    expect(reportState({status: 'CLOSED', sheet: null})).toBe('ready');
});
