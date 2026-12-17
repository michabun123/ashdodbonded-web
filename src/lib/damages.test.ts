import {expect, it} from 'vitest';
import {damageOptions, lastDamage, withDamage} from './damages';

const damages = ['Torn box', 'Wet box', 'Broken pallet'].map((text, i) => ({id: i, text, active: true}));
const all = [...damages, {id: 9, text: 'Old box', active: false}];

it('offers what is active and not chosen yet; typing narrows the list', () => {
    expect(damageOptions(all, '', false)).toEqual(['Torn box', 'Wet box', 'Broken pallet']);
    expect(damageOptions(all, 'wet BOX', false)).toEqual(['Torn box', 'Broken pallet']);
    expect(damageOptions(all, 'box', true)).toEqual(['Torn box', 'Wet box']);
    expect(damageOptions(all, 'Torn box, pal', true)).toEqual(['Broken pallet']);
    expect(damageOptions(all, 'Torn box', true)).toEqual(['Wet box', 'Broken pallet']);      // typed to the end: go on with the next one
    expect(damageOptions(all, 'left side', false)).toHaveLength(3);                       // an old remark, nothing typed now
    expect(damageOptions(all, 'x'.repeat(495), false)).toEqual([]);                       // no room
});
it('a choice replaces the typed letters, and never anything else', () => {
    expect(withDamage('', 'Wet box', false)).toBe('Wet box');
    expect(withDamage('we', 'Wet box', true)).toBe('Wet box');
    expect(withDamage('Torn box, we', 'Wet box', true)).toBe('Torn box, Wet box');
    expect(withDamage('Torn box', 'Wet box', true)).toBe('Torn box, Wet box');
    expect(withDamage('left side', 'Wet box', false)).toBe('left side, Wet box');
    expect(lastDamage('Torn box,  left   side ')).toBe('left side');
});
