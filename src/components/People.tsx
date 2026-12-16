import {useEffect, useRef, useState} from 'react';
import {addEmployee, editForm, openAdmin, snack} from '../actions';
import type {TextField} from '../lib/form';
import {tr, useApp, useReadonly, useT} from '../store';
import type {Directory, Employee} from '../types';
import {Icon} from './ui';

const split = (v: string) => v.split(',').map(s => s.trim()).filter(Boolean);
const same = (a: string, b: string) => a.localeCompare(b, undefined, {sensitivity: 'base'}) === 0;

/** Employees for a report field: those with a matching active role first, then everybody else who is active. */
export function candidates(d: Directory, field: string) {
    const roles = new Set(d.roles.filter(r => r.active && r.reportField === field).map(r => r.id));
    const active = d.employees.filter(e => e.active), matching = active.filter(e => e.roleIds.some(id => roles.has(id)));
    return {matching, others: active.filter(e => !matching.includes(e))};
}
const rolesOf = (d: Directory, e?: Employee) => (e?.roleIds ?? []).flatMap(id => d.roles.find(r => r.id === id) ?? []);
function iconOf(d: Directory, name: string, field: string) {
    const roles = rolesOf(d, d.employees.find(e => same(e.fullName, name)));
    return (roles.find(r => r.reportField === field) ?? roles[0])?.icon || 'person';
}

/**
 * Names as chips. Typing suggests employees of this role, then all others; any free text can be added. Stored as plain
 * text ("Avi, Moshe"), so a report never changes when an employee is renamed later. A name that is not an employee yet can
 * be added to the role of this field from the list, or later from its chip.
 */
export function People({name, role, icon, single}: {name: TextField; role: string; icon: string; single?: boolean}) {
    const value = useApp(s => s.form.text[name]), directory = useApp(s => s.directory), admin = useApp(s => s.me?.role === 'ADMIN');
    const readonly = useReadonly(), t = useT();
    const [typed, setTyped] = useState(''), [focused, setFocused] = useState(false), [closed, setClosed] = useState(false), [at, setAt] = useState(0);
    const input = useRef<HTMLInputElement>(null), menu = useRef<HTMLUListElement>(null);
    const names = split(value), query = typed.trim();
    const fieldRole = directory.roles.find(r => r.active && r.reportField === role)?.name;
    const known = (n: string) => directory.employees.some(e => same(e.fullName, n));
    const employ = (n: string) => { if (fieldRole) void addEmployee(n, role, fieldRole); };

    const store = (list: string[]) => {
        const unique = list.filter((n, i) => list.findIndex(x => same(x, n)) === i);
        const text = (single ? unique.slice(-1) : unique).join(', ');        // one-person field: the new name replaces the old one
        if (text.length > (single ? 200 : 500)) return snack(tr('tooManyNames'), true);
        editForm(f => ({...f, text: {...f.text, [name]: text}}));
    };
    const clean = (raw: string) => raw.replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
    const add = (raw: string) => {
        const person = clean(raw);
        setTyped('');
        setAt(0);
        if (person) store([...names, person]);
    };

    const {matching, others} = candidates(directory, role), lower = query.toLocaleLowerCase();
    const fits = (e: Employee) => !names.some(n => same(n, e.fullName)) && (!lower || e.fullName.toLocaleLowerCase().includes(lower));
    const options: {icon: string; text: string; sub?: string; cls: string; pick: () => void}[] = [
        ...(query && !known(query) ? [{icon: 'edit', text: t('addFree', query), sub: t('addFreeHint'), cls: 'free', pick: () => add(query)}] : []),
        ...(query && !known(query) && fieldRole ? [{icon: 'person_add', text: t('employName', query), sub: t('employHint', fieldRole), cls: 'employ',
            pick: () => { add(query); employ(clean(query)); }}] : []),
        ...[...matching.filter(fits), ...(query ? others.filter(fits) : [])].slice(0, 40).map(e => ({icon: iconOf(directory, e.fullName, role), text: e.fullName,
            sub: rolesOf(directory, e).map(r => r.name).join(' · '), cls: matching.includes(e) ? '' : 'other', pick: () => add(e.fullName)})),
        ...(admin ? [{icon: 'manage_accounts', text: t('manageEmployees'), cls: 'manage', pick: () => { input.current?.blur(); void openAdmin('employees'); }}] : [])];
    const open = focused && !closed && !readonly && options.length > 0;
    const marked = Math.min(at, options.length - 1);
    useEffect(() => { if (open) menu.current?.children[marked]?.scrollIntoView({block: 'nearest'}); }, [marked, open]);

    return <div className={`field outlined people ${names.length ? 'has-people' : ''} ${focused ? 'focused' : ''}`} data-field={role}
                onClick={e => { if (!(e.target as HTMLElement).closest('.people-menu, .chip-x')) input.current?.focus(); }}>
        <Icon name={icon} className="people-ic"/>
        <div className="people-box">
            <div className="people-chips">{names.map(n => <span key={n} className="person-chip"><Icon name={iconOf(directory, n, role)}/><span className="nm">{n}</span>
                {fieldRole && !known(n) && <button type="button" className="chip-x chip-add" title={`${t('employName', n)} · ${t('employHint', fieldRole)}`}
                    aria-label={`${t('employName', n)} · ${t('employHint', fieldRole)}`} onClick={() => employ(n)}><Icon name="person_add"/></button>}
                <button type="button" className="chip-x" title={t('removePerson', n)} aria-label={t('removePerson', n)} onClick={() => { store(names.filter(x => x !== n)); input.current?.focus(); }}><Icon name="close"/></button></span>)}</div>
            <input ref={input} className="people-input" autoComplete="off" enterKeyHint="done" placeholder={t('typeName')} aria-label={t(name)} disabled={readonly} value={typed}
                   onFocus={() => { setFocused(true); setClosed(false); }}
                   onChange={e => { setTyped(e.target.value); setClosed(false); setAt(0); }}
                   onBlur={() => { setFocused(false); if (query) add(query); }}                 // typed but not confirmed: kept as free text
                   onKeyDown={e => {
                       if (e.key === 'Enter' || e.key === ',') {
                           e.preventDefault();
                           if (open && options[marked].cls !== 'manage') options[marked].pick(); else add(typed);
                       } else if (e.key === 'Backspace' && !typed) store(names.slice(0, -1));
                       else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                           e.preventDefault();
                           setAt((marked + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length);
                       } else if (e.key === 'Escape') setClosed(true);
                   }}/>
        </div>
        <label aria-hidden="true">{t(name)}</label>
        {open && <ul className="people-menu" role="listbox" ref={menu} onPointerDown={e => e.preventDefault()}>
            {options.map((o, i) => <li key={o.cls + o.text} role="option" aria-selected={i === marked} className={`${o.cls} ${i === marked ? 'hl' : ''}`} onClick={o.pick}>
                <Icon name={o.icon}/><span className="pm-text"><span className="pm-name">{o.text}</span><span className="pm-sub">{o.sub}</span></span></li>)}
        </ul>}
    </div>;
}
