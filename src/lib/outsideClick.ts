import {useEffect, useRef} from 'react';

/**
 * Closes a popup on a click outside of it or on Escape. The returned ref goes on the element that holds both the button and the popup.
 * Clicks inside are ignored on purpose: with a real click React shows the popup before that same click reaches the
 * document, so a plain "any click closes" would close it at once. element.click() in a script does not show this.
 */
export function useOutsideClick<T extends HTMLElement>(open: boolean, close: () => void) {
    const root = useRef<T>(null), latest = useRef(close);
    useEffect(() => { latest.current = close; });
    useEffect(() => {
        if (!open) return;
        const click = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) latest.current(); };
        const key = (e: KeyboardEvent) => { if (e.key === 'Escape') latest.current(); };
        document.addEventListener('click', click);
        document.addEventListener('keydown', key);
        return () => { document.removeEventListener('click', click); document.removeEventListener('keydown', key); };
    }, [open]);
    return root;
}
