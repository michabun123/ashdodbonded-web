import {describe, expect, it} from 'vitest';
import type {LineData, RemarkData, Settings} from '../types';
import {addLoad, loads, palletsOf, patchLine, setCount, toForm, type Form} from './form';
import {keepLabels, keepPallets, labelsOf, loadLines, partsOf, refreshPallets, removeOneLoad} from './packing';

const settings = {packageTypes: [{code: 'CASE'}, {code: 'PAL'}, {code: 'CTN'}], minColumns: 10, maxColumns: 12} as unknown as Settings;
const line = (packageType: string, counts: number[], pallets: number | null = null, quantityRemark = ''): Form => toForm({direction: 'IMPORT',
    lines: [{lineNo: 1, packageType, marks: 'M', counts, pallets} as LineData], remarks: quantityRemark ? [{lineNo: 1, quantityRemark} as RemarkData] : []}, settings);
const shown = (f: Form) => loadLines(f, 1).map(l => [l.pallet, l.qty, l.type]);

describe('loads of an item on the Sheet Tally', () => {
    it('cartons: every load is a pallet of its own with its count', () => {
        expect(shown(line('CTN', [32, 34]))).toEqual([[1, 32, 'CTN'], [2, 34, 'CTN']]);
    });
    it('whole pallets, cages and cradles stand by themselves', () => {
        expect(shown(line('PAL', [1, 1]))).toEqual([[null, 1, 'PAL'], [null, 1, 'PAL']]);
        expect(shown(line('CAGE', [2]))).toEqual([[null, 2, 'CAGE']]);
    });
    it('a changed number changes its own row, an emptied one disappears', () => {
        const f = line('CTN', [32, 34]);
        expect(shown(setCount(f, 1, 1, '30', settings))).toEqual([[1, 32, 'CTN'], [2, 30, 'CTN']]);
        expect(shown(setCount(f, 1, 0, '', settings))).toEqual([[1, 34, 'CTN']]);
    });
    it('reports of version 24: loads of another type keep it', () => {
        expect(shown(line('CASE', [5, 2], 3, '2 PAL'))).toEqual([[1, 5, 'CASE'], [null, 2, 'PAL']]);
        expect(shown(line('PAL', [4], 4, '4 PAL × 20 CTN (80 CTN)'))).toEqual([[null, 4, 'PAL']]);
        expect(shown(line('CASE', [5, 20, 20], 3, 'one is missing; 2 PAL × 20 CTN = 40 CTN'))).toEqual([[1, 5, 'CASE'], [2, 20, 'CTN'], [3, 20, 'CTN']]);
    });
    it('a part in the remark without its load changes nothing', () => {
        expect(shown(line('CTN', [32], 1, '2 PAL'))).toEqual([[1, 32, 'CTN']]);
    });
});

describe('removing a load', () => {
    it('drops a part that is no longer true and keeps the words of the clerk', () => {
        const f = removeOneLoad(line('CTN', [20, 20, 20], 3, 'one is missing; 3 PAL × 20 CTN = 60 CTN'), 1, 0, settings);
        expect(loads(f.lines[0]).map(l => l.qty)).toEqual([20, 20]);
        expect(palletsOf(f.lines[0])).toBe('2');
        expect(partsOf(f, 1)).toEqual([]);
        expect(f.remarks[0].quantity).toBe('one is missing');
    });
    it('keeps a pallet number typed by hand', () => {
        expect(palletsOf(removeOneLoad(line('CTN', [20, 20], 9), 1, 0, settings).lines[0])).toBe('9');
    });
});

it('labels are per pallet, not per carton', () => {
    const labels = (f: Form) => labelsOf(f, 1).map(l => [l.pallet, l.qty]);
    expect(labels(line('CTN', [15, 15, 5]))).toEqual([[1, 15], [2, 15], [3, 5]]);       // 35 cartons, 3 labels
    expect(labels(line('PAL', [2, 1], 3))).toHaveLength(3);
    expect(labels(line('CAGE', [2], 1))).toHaveLength(2);
    expect(labels(line('CTN', [35], 3))).toEqual([[1, null], [2, null], [3, null]]);    // three pallets typed by hand
});
describe('an item of a Sheet Tally: as many labels as pallets', () => {
    const item = (type: string, counts: number[], pallets: number | null = null): Form => ({...line(type, counts, pallets), sheet: true});
    const counted = (type: string, ...counts: number[]) => counts.reduce((f, q) => keepPallets(f, addLoad(f, 1, q, 'M', settings)!.form, 1), item(type, []));
    const both = (f: Form) => [labelsOf(f, 1).length, Number(palletsOf(f.lines[0]))];
    it('3 at once or one by one are 3 pallets and 3 labels', () => {
        for (const type of ['PAL', 'CASE', 'CAGE', '']) {
            expect(both(counted(type, 3))).toEqual([3, 3]);
            expect(both(counted(type, 1, 1, 1))).toEqual([3, 3]);
            expect(both(removeOneLoad(counted(type, 3, 2), 1, 1, settings))).toEqual([3, 3]);
        }
    });
    it('cartons share a pallet', () => expect(both(counted('CTN', 15, 15, 5))).toEqual([3, 3]));
    it('a number set by hand wins, also after loading the report again', () => {
        const f = patchLine(counted('CASE', 3), 1, {manualPallets: true, pallets: '1'});
        expect(both(f)).toEqual([1, 1]);
        expect(both(refreshPallets(item('CASE', [3], 2)))).toEqual([2, 2]);
    });
    it('lines counted by older versions are corrected, printed ones and reports without a sheet are not', () => {
        expect(both(refreshPallets(item('CASE', [3], 1)))).toEqual([3, 3]);
        expect(both(refreshPallets(patchLine(item('CASE', [3], 1), 1, {labelsPrinted: 3})))).toEqual([1, 1]);
        expect(palletsOf(refreshPallets(line('CASE', [15, 12], 2)).lines[0])).toBe('2');
    });
});
it('another number of pallets takes back the labels and the approval', () => {
    const f = patchLine(line('CTN', [15, 15, 5]), 1, {approved: true, labelsPrinted: 35});
    expect(keepLabels(f, patchLine(f, 1, {pallets: '4', manualPallets: true}), 1).lines[0]).toMatchObject({approved: false, labelsPrinted: 0});
    expect(keepLabels(f, patchLine(f, 1, {note: 'x'}), 1).lines[0]).toMatchObject({approved: true, labelsPrinted: 35});
});
it('a load on a pallet line counts as that many pallets', () => {
    const before = patchLine(toForm(null, settings), 1, {packageType: 'PAL'}), after = addLoad(before, 1, 3, 'M', settings)!.form;
    expect(palletsOf(keepPallets(before, after, 1).lines[0])).toBe('3');
});
