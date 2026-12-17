/* A damage remark is plain text, in the language of the screen it was chosen on; several common damages in it are separated by commas. */
import type {CommonDamage} from '../types';

const LONGEST = 500;                                              // the field in the report
const same = (a: string, b: string) => a.localeCompare(b, undefined, {sensitivity: 'base'}) === 0;

/** The common damage in the chosen language; without a translation its main text. */
export const damageText = (d: CommonDamage, lang: string) => (lang === 'en' && d.textEn) || (lang === 'ru' && d.textRu) || d.text;
/** Is this text the common damage, in any language? */
export const isDamage = (d: CommonDamage, text: string) => [d.text, d.textEn, d.textRu].some(x => !!x && same(x, text));

export const splitDamages = (value: string) => value.split(',').map(s => s.trim()).filter(Boolean);
/** What stands after the last comma: the part being typed. */
export const lastDamage = (value: string) => value.slice(value.lastIndexOf(',') + 1).trim().replace(/\s+/g, ' ');

/** Is the last part still being typed, so that a choice replaces it? A finished common damage is kept. */
const unfinished = (damages: CommonDamage[], value: string, typing: boolean) =>
    typing && lastDamage(value) !== '' && !damages.some(d => isDamage(d, lastDamage(value)));

/** The common damages to offer: those not in the remark yet; while typing only the ones that contain the typed letters. */
export function damageOptions(damages: CommonDamage[], value: string, typing: boolean, lang: string): string[] {
    const used = splitDamages(value), part = unfinished(damages, value, typing) ? lastDamage(value).toLocaleLowerCase() : '';
    return damages.filter(d => d.active && !used.some(u => isDamage(d, u)) && damageText(d, lang).toLocaleLowerCase().includes(part))
        .map(d => damageText(d, lang)).filter(text => withDamage(value, text, typing).length <= LONGEST);
}

/** The remark with the chosen damage: instead of the letters typed to find it, or after what is already there. */
export function withDamage(value: string, text: string, typing: boolean): string {
    const parts = splitDamages(value), part = lastDamage(value).toLocaleLowerCase();
    if (typing && part && text.toLocaleLowerCase().includes(part)) parts.pop();
    return [...parts, text].join(', ');
}
