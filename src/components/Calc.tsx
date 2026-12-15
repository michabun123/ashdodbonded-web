import {useEffect, useState} from 'react';
import {closeDialog, isClosed, snack} from '../actions';
import {calculate} from '../lib/calc';
import {tr, useT} from '../store';
import {Icon, Modal} from './ui';

const KEYS = ['C', '⌫', '(', ')', '7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '0', '.', '=', '+'];
const TYPED: Record<string, string> = {'*': '×', '/': '÷', '-': '−', '+': '+', Enter: '=', '=': '=', Backspace: '⌫', Delete: 'C', c: 'C'};
const keyClass = (k: string) => `calc-key ${'÷×−+()'.includes(k) ? 'op' : k === '=' ? 'eq' : 'C⌫'.includes(k) ? 'fn' : ''}`;

let target: HTMLInputElement | null = null;

/** Remembers the last number or text field of the report the clerk touched: the result can go straight into it. */
export function useCalcTarget() {
    useEffect(() => {
        const onFocus = (e: FocusEvent) => {
            const el = e.target as HTMLInputElement;
            if (el.matches('#form input:not([type=radio]):not([type=date]):not([type=time]):not([type=file]):not(.people-input)')) target = el;
        };
        document.addEventListener('focusin', onFocus);
        return () => document.removeEventListener('focusin', onFocus);
    }, []);
}

export function CalcDialog() {
    const [field] = useState(() => target?.isConnected ? target : null);
    const [expr, setExpr] = useState(() => { const v = field?.value.trim(); return v && !Number.isNaN(Number(v)) ? v : ''; });
    const t = useT(), result = calculate(expr);
    const press = (k: string) => setExpr(x => {
        if (k === 'C') return '';
        if (k === '⌫') return x.slice(0, -1);
        if (k !== '=') return x + k;
        const v = calculate(x);
        return Number.isNaN(v) ? x : String(v);
    });
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const k = /^[0-9.()]$/.test(e.key) ? e.key : TYPED[e.key];
            if (!k || e.ctrlKey || e.metaKey) return;
            e.preventDefault();
            press(k);
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, []);
    const insert = () => {
        // the way a person types it: React sees the change and all totals follow
        const value = String(field!.type === 'number' ? Math.round(result) : result);
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, value);
        field!.dispatchEvent(new Event('input', {bubbles: true}));
        closeDialog();
        setTimeout(() => field!.focus());
        snack(tr('inserted'));
    };
    return <Modal className="calc" dismissable onClose={closeDialog} title={<><Icon name="calculate"/> <span>{t('calculator')}</span></>}>
        <div className="calc-screen" dir="ltr"><div className="calc-expr">{expr || ' '}</div><div className="calc-result">{Number.isNaN(result) ? t('calcError') : result.toLocaleString('en-US', {maximumFractionDigits: 6})}</div></div>
        <div className="calc-keys" dir="ltr">{KEYS.map(k => <button key={k} type="button" className={keyClass(k)} onClick={() => press(k)}>{k}</button>)}</div>
        <div className="calc-target">{field ? t('insertInto', nameOf(field, t)) : t('noTarget')}</div>
        <button type="button" className="btn filled wide-btn" disabled={!field || isClosed() || Number.isNaN(result)} onClick={insert}><Icon name="input"/> <span>{t('insertResult')}</span></button>
    </Modal>;
}

/** "Line 3 · #2", "Pallets · line 1", or the field's own label. */
function nameOf(el: HTMLInputElement, t: (k: string) => string): string {
    const line = el.closest<HTMLElement>('tr[data-line]')?.dataset.line;
    if (el.dataset.c !== undefined) return `${t('lineShort')} ${line} · #${Number(el.dataset.c) + 1}`;
    return line ? `${t(el.dataset.f!)} · ${t('lineShort')} ${line}` : el.getAttribute('aria-label') ?? '';
}
