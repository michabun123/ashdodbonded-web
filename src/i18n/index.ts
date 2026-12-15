import he from './he.json';
import en from './en.json';
import ru from './ru.json';

export type Lang = 'he' | 'en' | 'ru';
const TEXTS: Record<Lang, Record<string, string | string[]>> = {he, en, ru};
export const LANGS: {code: Lang; label: string; flag: string}[] = [
    {code: 'he', label: 'עברית', flag: '/flags/he.svg'}, {code: 'en', label: 'English', flag: '/flags/en.svg'},
    {code: 'ru', label: 'Русский', flag: '/flags/ru.svg'}];
export const isLang = (v: unknown): v is Lang => typeof v === 'string' && v in TEXTS;
export const dirOf = (lang: Lang) => TEXTS[lang].dir as 'rtl' | 'ltr';

/** A text in the given language; Hebrew, then the key itself, when it is missing. {0}, {1}... are filled from args. */
export function translate(lang: Lang, key: string, ...args: unknown[]): string {
    const text = String(TEXTS[lang][key] ?? TEXTS.he[key] ?? key);
    return args.length ? text.replace(/\{(\d+)}/g, (m, i) => String(args[Number(i)] ?? m)) : text;
}
export const textList = (lang: Lang, key: string) => (TEXTS[lang][key] ?? TEXTS.he[key] ?? []) as string[];
