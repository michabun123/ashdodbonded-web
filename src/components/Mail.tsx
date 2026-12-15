import {useState} from 'react';
import {closeDialog, fail, fetchExport, shareNative, shareText, snack} from '../actions';
import {api, REPORTS} from '../lib/api';
import {downloadFile} from '../lib/files';
import {get, tr, useApp, useT} from '../store';
import {Field, Icon, Modal, Segmented} from './ui';

export const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

/**
 * Send the report by e-mail. With server mail the server sends the file. Without it, the phone's share sheet opens with
 * the file (addresses are copied); on a computer the file is downloaded and the mail program opens.
 */
export function MailDialog() {
    const contacts = useApp(s => s.contacts).filter(c => c.active), viaServer = useApp(s => !!s.settings.mailEnabled);
    const t = useT();
    const [ticked, setTicked] = useState<string[]>(() => contacts.filter(c => c.defaultSelected).map(c => c.email));
    const [typed, setTyped] = useState(''), [message, setMessage] = useState(''), [format, setFormat] = useState('pdf'), [invalid, setInvalid] = useState(false), [busy, setBusy] = useState(false);

    const send = async () => {
        const own = typed.split(/[,;\s]+/).filter(Boolean), bad = own.find(a => !EMAIL.test(a));
        const to = [...new Set([...ticked, ...own].map(a => a.toLowerCase()))];
        const problem = bad ? tr('badEmail', bad) : !to.length ? tr('chooseRecipient') : to.length > 10 ? tr('badEmail', to.slice(10).join(', ')) : null;
        setInvalid(!!problem);
        if (problem) return snack(problem, true);
        const current = get().current!;
        setBusy(true);
        try {
            if (viaServer) {
                await api(`${REPORTS}/${current.id}/email`, 'POST', {to, message, format});
                closeDialog();
                return snack(tr('emailSent'));
            }
            snack(tr('preparing'));
            const file = await fetchExport(format), subject = `${tr('appTitle')} ${current.containerNumber}`;
            const text = [message.trim(), shareText()].filter(Boolean).join('\n\n');
            closeDialog();
            if (navigator.canShare?.({files: [file]})) {
                await navigator.clipboard?.writeText(to.join(', ')).catch(() => {});
                snack(tr('addressesCopied'));
                if (await shareNative(file, subject, text)) return;
            }
            downloadFile(file);
            location.href = `mailto:${to.map(encodeURIComponent).join(',')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
            snack(tr('attachHint'));
        } catch (e) { fail(e); } finally { setBusy(false); }
    };
    return <Modal className="small mail" onClose={closeDialog} title={<><Icon name="forward_to_inbox"/> <span>{t('sendEmail')}</span></>}>
        <form noValidate onSubmit={e => { e.preventDefault(); void send(); }}>
            <div className="mail-report"><Icon name="description"/><span>{shareText().split('\n').slice(0, 2).join(' · ')}</span></div>
            {contacts.length > 0 && <div className="mail-contacts">{contacts.map(c => <label key={c.id} className="mail-chip">
                <input type="checkbox" checked={ticked.includes(c.email)} onChange={e => setTicked(e.target.checked ? [...ticked, c.email] : ticked.filter(x => x !== c.email))}/><Icon name="person"/>
                <span className="mc-text"><span className="mc-name">{c.note ? `${c.name} · ${c.note}` : c.name}</span><span className="mc-mail" dir="ltr">{c.email}</span></span></label>)}</div>}
            <Field label={t('emailOther')} dir="ltr" autoComplete="email" inputMode="email" invalid={invalid} value={typed} onChange={e => setTyped(e.target.value)}/>
            <div className="field outlined textarea"><textarea placeholder=" " rows={3} maxLength={2000} aria-label={t('emailMessage')} value={message} onChange={e => setMessage(e.target.value)}/><label aria-hidden="true">{t('emailMessage')}</label></div>
            <Segmented className="fmt" name="format" value={format} onChange={setFormat} options={[['pdf', <><Icon name="picture_as_pdf"/> PDF</>], ['docx', <><Icon name="description"/> Word</>]]}/>
            <p className={`mail-mode ${viaServer ? 'server' : 'app'}`}>{t(viaServer ? 'mailViaServer' : 'mailViaApp')}</p>
            <div className="dialog-actions">
                <button type="button" className="btn text" onClick={closeDialog}>{t('cancel')}</button>
                <button type="submit" className="btn filled" disabled={busy}><Icon name="send"/> <span>{t('send')}</span></button>
            </div>
        </form>
    </Modal>;
}
