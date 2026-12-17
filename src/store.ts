import {create} from 'zustand';
import {isLang, translate, type Lang} from './i18n';
import {toForm, type Form, type Rollback} from './lib/form';
import type {ItemState} from './lib/sheet';
import {readJson} from './lib/storage';
import type {Directory, MailContact, OutboxItem, Photo, Report, ReportSummary, Settings, User} from './types';

export type Dialog = 'item' | 'addLoad' | 'issue' | 'finish' | 'recognize' | 'load' | 'admin' | 'mail' | 'calc' | 'guide';
export type AdminTab = 'employees' | 'roles' | 'types' | 'damages' | 'contacts' | 'users';
export type SaveState = 'savingNow' | 'savedNow' | 'savedHere';
export interface Snack { id: number; text: string; error: boolean; done?: boolean; action?: {label: string; run: () => void} }

export interface State {
    ready: boolean; me: User | null; loginError: string; lang: Lang; online: boolean;
    settings: Settings; directory: Directory; contacts: MailContact[];
    form: Form; current: Report | null; localId: string | null; invalid: string[]; photos: Photo[];
    reports: ReportSummary[]; query: string; outbox: OutboxItem[];
    view: 'sheet' | 'report'; filter: 'all' | ItemState; saveState: SaveState | null;
    dialog: Dialog | null; adminTab: AdminTab; openLine: number; viewing: Photo | null;
    drawer: boolean; snack: Snack | null;
    approving: number[];                                          // complete items the popup asks about, one after the other
    rollbacks: Record<number, Rollback>;                          // line -> its state before it became complete
}

/** Saved settings of older versions had plain type codes. */
export const normaliseSettings = (s: Settings): Settings =>
    ({...s, packageTypes: (s.packageTypes ?? []).map(p => typeof p === 'string' ? {code: p} : p)});

const settings = normaliseSettings(readJson<Settings>('sclad.settings', {packageTypes: [], minColumns: 10, maxColumns: 40}));
const savedLang = (() => { try { return localStorage.getItem('sclad.lang'); } catch { return null; } })();
export const NARROW = window.matchMedia('(max-width: 1099px)');

export const PHONE = window.matchMedia('(max-width: 640px)');          // the lines of the report are cards

export const useApp = create<State>(() => ({
    ready: false, me: null, loginError: '', lang: isLang(savedLang) ? savedLang : 'he', online: navigator.onLine,
    settings, directory: {roles: [], employees: [], damages: [], ...readJson<Partial<Directory>>('sclad.directory', {})}, contacts: readJson('sclad.mailContacts', []),
    form: toForm(null, settings), current: null, localId: null, invalid: [], photos: [],
    reports: [], query: '', outbox: [], view: 'report', filter: 'all', saveState: null,
    dialog: null, adminTab: 'employees', openLine: 1, viewing: null, drawer: !NARROW.matches, snack: null, approving: [], rollbacks: {}
}));

export const get = useApp.getState;
export const set = useApp.setState;

/** Text in the screen language, for code outside components. */
export const tr = (key: string, ...args: unknown[]) => translate(get().lang, key, ...args);
/** The same for components: they are drawn again when the language changes. */
export function useT() {
    const lang = useApp(s => s.lang);
    return (key: string, ...args: unknown[]) => translate(lang, key, ...args);
}
export const useReadonly = () => useApp(s => s.current?.status === 'CLOSED');
