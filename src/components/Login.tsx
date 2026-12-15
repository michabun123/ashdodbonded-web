import {useState} from 'react';
import {login, setLanguage} from '../actions';
import {LANGS} from '../i18n';
import {toggleTheme, useDark} from '../lib/theme';
import {useApp, useT} from '../store';
import {Field, Footer, Icon, IconButton, PasswordField} from './ui';

export function Login() {
    const loginError = useApp(s => s.loginError), lang = useApp(s => s.lang);
    const [username, setUsername] = useState(''), [password, setPassword] = useState(''), [busy, setBusy] = useState(false);
    const t = useT(), dark = useDark();
    const submit = async () => {
        setBusy(true);
        await login(username.trim(), password);
        setBusy(false);
    };
    return <section className="login-view">
        <form className="login-card" noValidate onSubmit={e => { e.preventDefault(); void submit(); }}>
            <IconButton className="login-theme" icon={dark ? 'light_mode' : 'dark_mode'} title={t(dark ? 'themeLight' : 'themeDark')} onClick={toggleTheme}/>
            <img src="/icons/icon-192.png" alt="" className="login-logo"/>
            <h1>{t('appTitle')}</h1>
            <p className="login-sub">TALLY REPORT · IMPORT / EXPORT</p>
            <Field label={t('username')} name="username" autoComplete="username" dir="ltr" autoFocus value={username} onChange={e => setUsername(e.target.value)}/>
            <PasswordField label={t('password')} name="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)}/>
            <p className="login-error" role="alert">{loginError}</p>
            <button type="submit" className="btn filled wide-btn" disabled={busy}><Icon name="login"/> <span>{t('signIn')}</span></button>
            <div className="flag-row">{LANGS.map(l =>
                <button key={l.code} type="button" className={`flag-choice ${l.code === lang ? 'selected' : ''}`} title={l.label} onClick={() => setLanguage(l.code)}>
                    <img className="flag" src={l.flag} alt=""/><span lang={l.code}>{l.label}</span></button>)}</div>
        </form>
        <Footer className="login"/>
    </section>;
}
