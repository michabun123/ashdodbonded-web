import {describe, expect, it} from 'vitest';
import type {Settings} from '../types';
import {addLoad, lineTotal, loads, palletsOf, patchLine, setCount, toBody, toForm, type Form} from './form';
import {addPacking, addPackings, entriesOf, keepPallets, partsOf, removeOneLoad, removePart, type Packing} from './packing';

const settings = {packageTypes: [{code: 'CASE'}, {code: 'PAL'}, {code: 'CTN'}], minColumns: 10, maxColumns: 12} as unknown as Settings;
const empty = () => toForm(null, settings);
const add = (f: Form, p: Packing) => addPacking(f, 1, p, 'MARKS', settings)!;
const state = (f: Form) => ({type: f.lines[0].packageType, loads: loads(f.lines[0]).map(l => l.qty), pallets: palletsOf(f.lines[0]), parts: partsOf(f, 1).map(p => p.text)});
const cartons = {type: 'CTN', qty: 20};

describe('how an item is packed', () => {
    it('whole pallets: the pallets are counted and are the pallet number', () => {
        expect(state(add(empty(), {type: 'PAL', qty: 4}))).toEqual({type: 'PAL', loads: [4], pallets: '4', parts: []});
    });
    it('pallets with cartons, cartons counted: one load for every pallet', () => {
        const f = add(empty(), {type: 'PAL', qty: 3, inside: cartons, countInside: true});
        expect(state(f)).toEqual({type: 'CTN', loads: [20, 20, 20], pallets: '3', parts: ['3 PAL × 20 CTN = 60 CTN']});
    });
    it('pallets with cartons, pallets counted: the cartons stay in the remark', () => {
        const f = add(empty(), {type: 'PAL', qty: 4, inside: cartons, countInside: false});
        expect(state(f)).toEqual({type: 'PAL', loads: [4], pallets: '4', parts: ['4 PAL × 20 CTN (80 CTN)']});
        expect(toBody(f).remarks).toEqual([{lineNo: 1, damageRemark: null, quantityRemark: '4 PAL × 20 CTN (80 CTN)'}]);
        expect(toBody(f).lines[0]).toMatchObject({packageType: 'PAL', pallets: 4});
    });
    it('another type next to the first one is written down', () => {
        const f = add(add(empty(), {type: 'CASE', qty: 5}), {type: 'PAL', qty: 2});
        expect(state(f)).toEqual({type: 'CASE', loads: [5, 2], pallets: '3', parts: ['2 PAL']});
    });
    it('removing a part removes its loads and nothing else', () => {
        const f = add(add(empty(), {type: 'CASE', qty: 5}), {type: 'PAL', qty: 2, inside: cartons, countInside: true});
        expect(state(removePart(f, 1, '2 PAL × 20 CTN = 40 CTN', settings))).toEqual({type: 'CASE', loads: [5], pallets: '1', parts: []});
    });
    it('removing one load of a part drops the part, which is no longer true', () => {
        const f = add(empty(), {type: 'PAL', qty: 3, inside: cartons, countInside: true});
        expect(state(removeOneLoad(f, 1, 0, settings))).toEqual({type: 'CTN', loads: [20, 20], pallets: '2', parts: []});
    });
    it('keeps what the clerk wrote: the remark and a pallet number typed by hand', () => {
        let f = empty();
        f = {...f, remarks: f.remarks.map((r, i) => i ? r : {...r, quantity: 'one is missing'})};
        f = patchLine(f, 1, {manualPallets: true, pallets: '9'});
        const g = add(f, {type: 'PAL', qty: 4, inside: cartons, countInside: false});
        expect(g.remarks[0].quantity).toBe('one is missing; 4 PAL × 20 CTN (80 CTN)');
        expect(palletsOf(g.lines[0])).toBe('9');
        expect(removePart(g, 1, '4 PAL × 20 CTN (80 CTN)', settings).remarks[0].quantity).toBe('one is missing');
    });
    it('is the same after saving and opening again', () => {
        const f = add(add(empty(), {type: 'PAL', qty: 4, inside: cartons, countInside: false}), {type: 'PAL', qty: 1});
        const again = toForm(toBody(f), settings);
        expect(state(again)).toEqual(state(f));
        expect(lineTotal(removePart(again, 1, '4 PAL × 20 CTN (80 CTN)', settings).lines[0])).toBe(1);
    });
    it('refuses what does not fit into the columns and changes nothing', () => {
        expect(addPacking(empty(), 1, {type: 'PAL', qty: 13, inside: cartons, countInside: true}, 'M', settings)).toBeNull();
    });
    it('adds several types at once, or nothing when one does not fit', () => {
        const f = addPackings(empty(), 1, [{type: 'PAL', qty: 2, inside: cartons, countInside: true}, {type: 'CASE', qty: 3}], 'M', settings)!;
        expect(state(f)).toEqual({type: 'CTN', loads: [20, 20, 3], pallets: '3', parts: ['2 PAL × 20 CTN = 40 CTN', '3 CASE']});
        expect(addPackings(empty(), 1, [{type: 'CASE', qty: 3}, {type: 'PAL', qty: 13, inside: cartons, countInside: true}], 'M', settings)).toBeNull();
    });
    it('lists what was added, one entry for each removal', () => {
        const f = add(add(empty(), {type: 'CTN', qty: 20}), {type: 'PAL', qty: 2, inside: cartons, countInside: true});
        expect(entriesOf(f, 1)).toEqual([{text: '2 PAL × 20 CTN = 40 CTN', qty: 40, part: true, column: -1}, {text: '20 CTN', qty: 20, part: false, column: 0}]);
        expect(entriesOf(removeOneLoad(f, 1, 0, settings), 1)).toHaveLength(1);
    });
    it('a plain load on a pallet line counts as that many pallets', () => {
        const before = patchLine(empty(), 1, {packageType: 'PAL'}), after = addLoad(before, 1, 3, 'M', settings)!.form;
        expect(palletsOf(keepPallets(before, after, 1).lines[0])).toBe('3');
        expect(palletsOf(setCount(after, 1, 0, '', settings).lines[0])).toBe('');
    });
});
