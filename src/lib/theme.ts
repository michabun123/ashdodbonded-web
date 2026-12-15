import {useSyncExternalStore} from 'react';

const KEY = 'sclad.theme';
const device = window.matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<() => void>();
const chosen = () => { try { const v = localStorage.getItem(KEY); return v === 'dark' || v === 'light' ? v : null; } catch { return null; } };

function apply(theme: string = chosen() ?? (device.matches ? 'dark' : 'light')) {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#10306e' : '#0842a0');
    listeners.forEach(l => l());
}
export function initTheme() {
    device.addEventListener('change', () => apply());
    window.addEventListener('beforeprint', () => apply('light'));       // paper is white
    window.addEventListener('afterprint', () => apply());
    apply();
}
export function toggleTheme() {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(KEY, next); } catch { /* not remembered */ }
    apply(next);
}
export const useDark = () => useSyncExternalStore(l => { listeners.add(l); return () => listeners.delete(l); }, () => document.documentElement.dataset.theme === 'dark');
