import {useEffect, useLayoutEffect, useRef, useState, type CSSProperties} from 'react';
import {addDamage, openAdmin} from '../actions';
import {damageOptions, lastDamage, splitDamages, withDamage} from '../lib/damages';
import {useApp, useReadonly, useT} from '../store';
import {Icon} from './ui';

const ROOM = 240;                                                 // less space below than this: the list opens upwards

/**
 * A damage remark: free text, with the common ones offered while it has the focus. Several are joined with ", ". A new one can
 * be added to the common list from here, without a visit to Settings.
 */
export function DamageField({value, onChange, onBlur}: {value: string; onChange: (v: string) => void; onBlur?: () => void}) {
    const damages = useApp(s => s.directory.damages), admin = useApp(s => s.me?.role === 'ADMIN'), readonly = useReadonly(), t = useT();
    const [focused, setFocused] = useState(false), [closed, setClosed] = useState(false), [typing, setTyping] = useState(false), [at, setAt] = useState(-1);
    const [place, setPlace] = useState<CSSProperties>({});
    const input = useRef<HTMLInputElement>(null), menu = useRef<HTMLUListElement>(null);

    const last = lastDamage(value), fresh = last !== '' && last.length <= 200 && !damages.some(d => same(d.text, last));
    const choose = (text: string) => { onChange(withDamage(value, text, typing)); setTyping(false); setAt(-1); };
    const options: {icon: string; text: string; sub?: string; cls: string; pick: () => void}[] = [
        ...damageOptions(damages, value, typing).map(text => ({icon: 'report_problem', text, cls: '', pick: () => choose(text)})),
        ...(fresh ? [{icon: 'playlist_add', text: t('damageKeep', last), sub: t('damageKeepHint'), cls: 'employ', pick: () => { setTyping(false); setAt(-1); void addDamage(last); }}] : []),
        ...(admin ? [{icon: 'tune', text: t('damageManage'), cls: 'manage', pick: () => { input.current?.blur(); void openAdmin('damages'); }}] : [])];
    const open = focused && !closed && !readonly && options.length > 0, marked = Math.min(at, options.length - 1);

    // fixed, because the table and the item window scroll and would cut the list off
    useLayoutEffect(() => {
        if (!open) return;
        const move = () => {
            const r = input.current!.getBoundingClientRect(), height = window.visualViewport?.height ?? window.innerHeight;
            const width = Math.min(Math.max(r.width, 260), window.innerWidth - 16), up = height - r.bottom < ROOM && r.top > height - r.bottom;
            const start = document.documentElement.dir === 'rtl' ? r.right - width : r.left;
            setPlace({width, left: Math.max(8, Math.min(start, window.innerWidth - width - 8)), maxHeight: Math.min(300, (up ? r.top : height - r.bottom) - 12),
                ...(up ? {bottom: window.innerHeight - r.top + 4} : {top: r.bottom + 4})});
        };
        move();
        window.addEventListener('scroll', move, true);
        window.addEventListener('resize', move);
        window.visualViewport?.addEventListener('resize', move);
        return () => {
            window.removeEventListener('scroll', move, true);
            window.removeEventListener('resize', move);
            window.visualViewport?.removeEventListener('resize', move);
        };
    }, [open]);
    useEffect(() => { if (open && marked >= 0) menu.current?.children[marked]?.scrollIntoView({block: 'nearest'}); }, [marked, open]);

    return <>
        <input ref={input} maxLength={500} dir="auto" autoComplete="off" aria-label={t('damageRemarks')} placeholder={readonly ? '' : t('damageHint')} disabled={readonly} value={value}
               onFocus={() => { setFocused(true); setClosed(false); setTyping(false); setAt(-1); }}
               onClick={() => setClosed(false)}
               onChange={e => { onChange(e.target.value); setTyping(true); setClosed(false); setAt(-1); }}
               onBlur={() => { setFocused(false); onBlur?.(); }}
               onKeyDown={e => {
                   if (!open) return;
                   if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                       e.preventDefault();
                       e.stopPropagation();
                       setAt(e.key === 'ArrowDown' ? (marked + 1) % options.length : (marked <= 0 ? options.length : marked) - 1);
                   } else if (e.key === 'Enter' && marked >= 0) { e.preventDefault(); options[marked].pick(); }      // nothing marked: plain text stays as typed
                   else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setClosed(true); }
               }}/>
        {open && <ul className="people-menu damage-menu" role="listbox" aria-label={t('commonDamages')} ref={menu} style={place} onPointerDown={e => e.preventDefault()}>
            {options.map((o, i) => <li key={o.cls + o.text} role="option" aria-selected={i === marked} className={`${o.cls} ${i === marked ? 'hl' : ''}`} onClick={o.pick}>
                <Icon name={o.icon}/><span className="pm-text"><span className="pm-name" dir="auto">{o.text}</span>{o.sub && <span className="pm-sub">{o.sub}</span>}</span></li>)}
        </ul>}
    </>;
}
const same = (a: string, b: string) => splitDamages(a).length === 1 && a.localeCompare(b, undefined, {sensitivity: 'base'}) === 0;
