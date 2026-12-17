/* A damage remark is plain text; several common damages in it are separated by commas. */
import type {CommonDamage} from '../types';

const LONGEST = 500;                                              // the field in the report
const same = (a: string, b: string) => a.localeCompare(b, undefined, {sensitivity: 'base'}) === 0;

export const splitDamages = (value: string) => value.split(',').map(s => s.trim()).filter(Boolean);
/** What stands after the last comma: the part being typed. */
export const lastDamage = (value: string) => value.slice(value.lastIndexOf(',') + 1).trim().replace(/\s+/g, ' ');

/** Is the last part still being typed, so that a choice replaces it? A finished common damage is kept. */
const unfinished = (damages: CommonDamage[], value: string, typing: boolean) =>
    typing && lastDamage(value) !== '' && !damages.some(d => same(d.text, lastDamage(value)));

/** The common damages to offer: those not in the remark yet; while typing only the ones that contain the typed letters. */
export function damageOptions(damages: CommonDamage[], value: string, typing: boolean): string[] {
    const used = splitDamages(value), part = unfinished(damages, value, typing) ? lastDamage(value).toLocaleLowerCase() : '';
    return damages.filter(d => d.active && !used.some(u => same(u, d.text)) && d.text.toLocaleLowerCase().includes(part))
        .map(d => d.text).filter(text => withDamage(value, text, typing).length <= LONGEST);
}

/** The remark with the chosen damage: instead of the letters typed to find it, or after what is already there. */
export function withDamage(value: string, text: string, typing: boolean): string {
    const parts = splitDamages(value), part = lastDamage(value).toLocaleLowerCase();
    if (typing && part && text.toLocaleLowerCase().includes(part)) parts.pop();
    return [...parts, text].join(', ');
}
