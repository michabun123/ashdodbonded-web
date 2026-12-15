import {useEffect, useState, type ReactNode} from 'react';
import {logout, openAdmin, openDialog, setLanguage} from '../actions';
import {LANGS} from '../i18n';
import {useSlideHeader} from '../lib/slideHeader';
import {toggleTheme, useDark} from '../lib/theme';
import {NARROW, set, useApp, useT} from '../store';
import {Icon, IconButton} from './ui';

interface InstallEvent extends Event { prompt(): Promise<void>; userChoice: Promise<unknown> }

export function TopBar() {
    const lang = useApp(s => s.lang), me = useApp(s => s.me)!, drawer = useApp(s => s.drawer);
    const t = useT(), dark = useDark(), scrolledDown = useSlideHeader();
    const away = scrolledDown && !(drawer && NARROW.matches);
    return <header className={`top-app-bar ${away ? 'away' : ''}`}>
        <IconButton icon="menu" title={t('menu')} onClick={() => set({drawer: !drawer})}/>
        <img src="/icons/icon-192.png" alt="" className="brand-logo"/>
        <div className="title"><span className="headline">{t('appTitle')}</span><span className="sub">TALLY REPORT · IMPORT / EXPORT</span></div>
        <span className="spacer"/>
        <StatusChip/>
        <InstallButton/>
        <Menu title={t('language')} className="flag-btn" button={<img className="flag" src={LANGS.find(l => l.code === lang)!.flag} alt=""/>}>
            {LANGS.map(l => <li key={l.code} role="menuitemradio" tabIndex={0} aria-checked={l.code === lang} onClick={() => setLanguage(l.code)}>
                <img className="flag" src={l.flag} alt=""/><span lang={l.code}>{l.label}</span><Icon name="check" className="check"/></li>)}
        </Menu>
        <IconButton icon={dark ? 'light_mode' : 'dark_mode'} title={t(dark ? 'themeLight' : 'themeDark')} onClick={toggleTheme}/>
        <FullscreenButton/>
        <IconButton icon="calculate" title={t('calculator')} onClick={() => openDialog('calc')}/>
        <IconButton id="btnPrint" icon="print" title={t('print')} onClick={() => window.print()}/>
        <Menu title={me.fullName} listClass="user-menu" button={<Icon name="account_circle"/>}>
            <li className="who" role="presentation"><span className="name">{me.fullName}</span><span className="role">{me.username} · {t('role' + me.role)}</span></li>
            {me.role === 'ADMIN' && <li role="menuitem" tabIndex={0} onClick={() => openAdmin()}><Icon name="admin_panel_settings"/><span>{t('admin')}</span></li>}
            <li role="menuitem" tabIndex={0} onClick={logout}><Icon name="logout"/><span>{t('logout')}</span></li>
        </Menu>
    </header>;
}

function Menu({title, button, className = '', listClass = '', children}: {title: string; button: ReactNode; className?: string; listClass?: string; children: ReactNode}) {
    const [open, setOpen] = useState(false);
    useEffect(() => {
        if (!open) return;
        const close = () => setOpen(false);
        const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
        document.addEventListener('click', close);
        document.addEventListener('keydown', key);
        return () => { document.removeEventListener('click', close); document.removeEventListener('keydown', key); };
    }, [open]);
    return <div className="lang-menu">
        <button type="button" className={`icon-btn ${className}`} title={title} aria-label={title} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>{button}</button>
        {open && <ul className={`menu ${listClass}`} role="menu" onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLElement).click(); }}>{children}</ul>}
    </div>;
}

function StatusChip() {
    const current = useApp(s => s.current), localId = useApp(s => s.localId);
    const t = useT();
    if (localId) return <span className="chip status local">{t('localChip')}{current ? ` #${current.id}` : ''}</span>;
    if (!current) return null;
    const closed = current.status === 'CLOSED';
    return <span className={`chip status ${closed ? 'closed' : 'draft'}`}>{closed ? t('closed') : `${t('draft')} #${current.id}`}</span>;
}

function FullscreenButton() {
    const [on, setOn] = useState(!!document.fullscreenElement);
    const t = useT(), root = document.documentElement;
    useEffect(() => {
        const sync = () => setOn(!!document.fullscreenElement);
        document.addEventListener('fullscreenchange', sync);
        return () => document.removeEventListener('fullscreenchange', sync);
    }, []);
    if (!root.requestFullscreen) return null;        // e.g. iPhone Safari: "Add to Home Screen" instead
    return <IconButton id="btnFullscreen" icon={on ? 'fullscreen_exit' : 'fullscreen'} title={t(on ? 'exitFullscreen' : 'fullscreen')}
                       onClick={() => { (on ? document.exitFullscreen() : root.requestFullscreen()).catch(() => {}); }}/>;
}

function InstallButton() {
    const [event, setEvent] = useState<InstallEvent | null>(null);
    const t = useT();
    useEffect(() => {
        const offer = (e: Event) => { e.preventDefault(); setEvent(e as InstallEvent); };
        const done = () => setEvent(null);
        window.addEventListener('beforeinstallprompt', offer);
        window.addEventListener('appinstalled', done);
        return () => { window.removeEventListener('beforeinstallprompt', offer); window.removeEventListener('appinstalled', done); };
    }, []);
    return event && <button type="button" className="btn tonal small" id="btnInstall" onClick={async () => {
        await event.prompt();
        await event.userChoice;
        setEvent(null);
    }}><Icon name="install_mobile"/> <span>{t('install')}</span></button>;
}
