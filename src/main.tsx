import {createRoot} from 'react-dom/client';
import {App} from './App';
import {applyLanguage, checkSession, loadList, snack, syncOutbox} from './actions';
import {initTheme} from './lib/theme';
import {get, NARROW, set, tr} from './store';
import './styles/material.css';
import './styles/sheet.css';
import './styles/app.css';

initTheme();
applyLanguage();
createRoot(document.getElementById('root')!).render(<App/>);
void checkSession();

window.addEventListener('online', () => {
    set({online: true});
    if (get().me) { void syncOutbox(); loadList().catch(() => {}); }
});
window.addEventListener('offline', () => set({online: false}));
// crossing the breakpoint (turning a tablet, resizing a window): a computer shows the list, a phone hides it
NARROW.addEventListener('change', () => set({drawer: !NARROW.matches}));

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').then(reg => reg.addEventListener('updatefound', () => {
            const worker = reg.installing;
            worker?.addEventListener('statechange', () => {
                if (worker.state === 'installed' && navigator.serviceWorker.controller) {
                    snack(tr('updateReady'), false, {label: tr('reload'), run: () => location.reload()});
                }
            });
        })).catch(e => console.warn('Service worker registration failed', e));
    });
}
