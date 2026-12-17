import {expect, it} from 'vitest';
import {damageOptions, damageText, lastDamage, withDamage} from './damages';

const damages = ['Torn box', 'Wet box', 'Broken pallet'].map((text, i) => ({id: i, text, active: true}));
const all = [...damages, {id: 9, text: 'Old box', active: false}];

it('offers what is active and not chosen yet; typing narrows the list', () => {
    expect(damageOptions(all, '', false, 'he')).toEqual(['Torn box', 'Wet box', 'Broken pallet']);
    expect(damageOptions(all, 'wet BOX', false, 'he')).toEqual(['Torn box', 'Broken pallet']);
    expect(damageOptions(all, 'box', true, 'he')).toEqual(['Torn box', 'Wet box']);
    expect(damageOptions(all, 'Torn box, pal', true, 'he')).toEqual(['Broken pallet']);
    expect(damageOptions(all, 'Torn box', true, 'he')).toEqual(['Wet box', 'Broken pallet']);      // typed to the end: go on with the next one
    expect(damageOptions(all, 'left side', false, 'he')).toHaveLength(3);                       // an old remark, nothing typed now
    expect(damageOptions(all, 'x'.repeat(495), false, 'he')).toEqual([]);                       // no room
});
it('a choice replaces the typed letters, and never anything else', () => {
    expect(withDamage('', 'Wet box', false)).toBe('Wet box');
    expect(withDamage('we', 'Wet box', true)).toBe('Wet box');
    expect(withDamage('Torn box, we', 'Wet box', true)).toBe('Torn box, Wet box');
    expect(withDamage('Torn box', 'Wet box', true)).toBe('Torn box, Wet box');
    expect(withDamage('left side', 'Wet box', false)).toBe('left side, Wet box');
    expect(lastDamage('Torn box,  left   side ')).toBe('left side');
});

it('damages are offered in the chosen language, and are recognised in every language', () => {
    const torn = {id: 1, text: 'קרטון קרוע', textEn: 'Torn carton', textRu: 'Коробка порвана', active: true}, own = {id: 2, text: 'שריטה', active: true};
    expect(['he', 'en', 'ru'].map(lang => damageText(torn, lang))).toEqual(['קרטון קרוע', 'Torn carton', 'Коробка порвана']);
    expect(damageOptions([torn, own], '', false, 'en')).toEqual(['Torn carton', 'שריטה']);          // not translated: the original text
    expect(damageOptions([torn, own], 'короб', true, 'ru')).toEqual(['Коробка порвана']);
    expect(damageOptions([torn, own], 'קרטון קרוע', false, 'ru')).toEqual(['שריטה']);               // written in Hebrew: not offered again
});
