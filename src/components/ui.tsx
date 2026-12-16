import {useEffect, useRef, useState, type InputHTMLAttributes, type ReactNode} from 'react';
import {barcodePath} from '../lib/barcode';
import {useApp, useT} from '../store';

export const Icon = ({name, className = ''}: {name: string; className?: string}) =>
    <span className={`msr ${className}`} aria-hidden="true">{name}</span>;

export function IconButton({icon, title, onClick, className = '', disabled, id}: {id?: string; icon: string; title: string; onClick: () => void; className?: string; disabled?: boolean}) {
    return <button type="button" id={id} className={`icon-btn ${className}`} title={title} aria-label={title} onClick={onClick} disabled={disabled}><Icon name={icon}/></button>;
}

/** A modal window. Escape, the X and (when dismissable) a tap outside close it. Messages are shown inside it. */
export function Modal({className = '', onClose, dismissable, title, children}: {className?: string; onClose: () => void; dismissable?: boolean; title?: ReactNode; children: ReactNode}) {
    const ref = useRef<HTMLDialogElement>(null);
    const t = useT();
    useEffect(() => {
        const dialog = ref.current!;
        if (!dialog.open) dialog.showModal();
        return () => dialog.close();
    }, []);
    return <dialog ref={ref} className={`dialog ${className}`}
                   onCancel={e => { if (e.target === ref.current) { e.preventDefault(); onClose(); } }}
                   onClick={e => { if (dismissable && e.target === ref.current) onClose(); }}>
        {title && <div className="dialog-head"><h2>{title}</h2><span className="spacer"/><IconButton icon="close" title={t('closeDialog')} onClick={onClose}/></div>}
        {children}
        <Snackbar/>
    </dialog>;
}

export function Snackbar() {
    const snack = useApp(s => s.snack);
    const [last, setLast] = useState(snack);
    useEffect(() => { if (snack) setLast(snack); }, [snack]);      // the text stays while the bar slides away
    const shown = snack ?? last;
    return <div className={`snackbar ${snack ? 'show' : ''} ${shown?.error ? 'error' : shown?.done ? 'done' : ''}`} role="status">
        {shown?.done && <Icon name="check_circle"/>}
        {shown?.text}
        {shown?.action && <button type="button" className="snack-action" tabIndex={snack ? 0 : -1} onClick={shown.action.run}>{shown.action.label}</button>}
    </div>;
}

/** Outlined text field with a floating label. */
export function Field({label, className = '', invalid, ...input}: {label: string; invalid?: boolean} & InputHTMLAttributes<HTMLInputElement>) {
    return <div className={`field outlined ${input.required ? 'required' : ''} ${invalid ? 'invalid' : ''} ${className}`}>
        <input placeholder=" " aria-label={label} aria-invalid={invalid || undefined} {...input}/><label aria-hidden="true">{label}</label>
    </div>;
}

export function PasswordField({label, invalid, ...input}: {label: string; invalid?: boolean} & InputHTMLAttributes<HTMLInputElement>) {
    const [shown, setShown] = useState(false);
    const t = useT(), title = t(shown ? 'hidePassword' : 'showPassword');
    return <div className={`field outlined pw ${invalid ? 'invalid' : ''}`}>
        <input placeholder=" " aria-label={label} dir="ltr" required {...input} type={shown ? 'text' : 'password'}/><label aria-hidden="true">{label}</label>
        <button type="button" className="pw-eye" title={title} aria-label={title} aria-pressed={shown} onClick={() => setShown(!shown)}><Icon name={shown ? 'visibility_off' : 'visibility'}/></button>
    </div>;
}

export function Segmented({name, value, options, onChange, className = '', disabled}: {name: string; value: string; options: [string, ReactNode][]; onChange: (v: string) => void; className?: string; disabled?: boolean}) {
    return <div className={`segmented ${className}`} role="radiogroup">
        {options.flatMap(([v, text]) => [
            <input key={v} type="radio" id={`${name}-${v}`} name={name} checked={value === v} disabled={disabled} onChange={() => onChange(v)}/>,
            <label key={`${v}-label`} htmlFor={`${name}-${v}`}>{text}</label>])}
    </div>;
}

export function Barcode({text}: {text?: string | null}) {
    const code = text ? barcodePath(text) : null;
    return code && <div className="barcode-box" dir="ltr">
        <svg className="barcode" viewBox={`0 0 ${code.width} 40`} preserveAspectRatio="none" aria-hidden="true"><path d={code.path}/></svg><code>{text}</code>
    </div>;
}

/** The element blinks when the value changes (not when it first appears). */
export function useFlash<T extends HTMLElement>(value: unknown) {
    const ref = useRef<T>(null), before = useRef(value);
    useEffect(() => {
        const el = ref.current;
        if (!el || before.current === value) return;
        before.current = value;
        el.classList.remove('flash');
        void el.offsetWidth;                      // restart the animation
        el.classList.add('flash');
    }, [value]);
    return ref;
}

export function Footer({className = ''}: {className?: string}) {
    const t = useT();
    return <footer className={`site-footer ${className}`}><span>{t('madeBy')}</span> <a href="https://bunger.mnjlabs.com/" target="_blank" rel="noopener">bunger.mnjlabs.com</a></footer>;
}

/** Hidden file input and the function that opens it. */
export function useFilePicker(onFiles: (files: File[]) => void, props: InputHTMLAttributes<HTMLInputElement>) {
    const ref = useRef<HTMLInputElement>(null);
    const element = <input ref={ref} type="file" hidden {...props} onChange={e => {
        const files = [...e.target.files ?? []];
        e.target.value = '';                      // the same file can be chosen again
        if (files.length) onFiles(files);
    }}/>;
    return [() => ref.current?.click(), element] as const;
}

/** Seconds since it became active, for waiting messages. */
export function useSeconds(active: boolean): number {
    const [s, setS] = useState(0);
    useEffect(() => {
        setS(0);
        if (!active) return;
        const timer = setInterval(() => setS(x => x + 1), 1000);
        return () => clearInterval(timer);
    }, [active]);
    return s;
}

/** One tap and a double tap on the same element. A single tap waits a moment for the second one; the keyboard never waits. */
export function useTaps(single: () => void, double: () => void, wait = 280) {
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
    useEffect(() => () => clearTimeout(timer.current), []);
    return (e: {detail: number}) => {
        if (!e.detail) return single();                                   // Enter or Space, screen readers
        if (timer.current === undefined) { timer.current = setTimeout(() => { timer.current = undefined; single(); }, wait); return; }
        clearTimeout(timer.current);
        timer.current = undefined;
        double();
    };
}
