import {useState} from 'react';
import {closeDialog, finishTally} from '../actions';
import {goodsName, num, stateOf} from '../lib/sheet';
import {useApp, useReadonly, useT} from '../store';
import {ContactManager} from './ContactManager';
import {Icon, Modal} from './ui';

/** Every item is finished: a note, then the tally is closed and sent to the office. */
export function FinishDialog() {
    const sheet = useApp(s => s.current?.sheet), lines = useApp(s => s.form.lines), office = useApp(s => s.settings.officeEmail), admin = useApp(s => s.me?.role === 'ADMIN');
    const t = useT(), [note, setNote] = useState(''), [busy, setBusy] = useState(false);
    const closed = useReadonly() && !busy;                        // closed, and the window is still here: the e-mail failed
    if (!sheet) return null;
    const partial = sheet.items.filter(i => stateOf(lines[i.lineNo - 1], i.declared) === 'partial');
    const finish = async (send: boolean) => { setBusy(true); await finishTally(note.trim(), send); setBusy(false); };
    return <Modal className="approve finish" onClose={closeDialog}>
        <form data-state="done" className="ap-body" onSubmit={e => { e.preventDefault(); void finish(true); }}>
            <span className="ap-icon"><Icon name="assignment_turned_in"/></span>
            <h2 role={closed ? 'alert' : undefined}>{t(closed ? 'closedNotSent' : 'finishTitle')}</h2>
            <p className="ap-item"><b dir="ltr">{sheet.containerNumber}</b><span>{t('itemsDone', num(sheet.items.length), num(sheet.items.length))}</span></p>
            {partial.length > 0 && <ul className="fin-partial" data-state="partial">{partial.map(i => <li key={i.lineNo}><Icon name="incomplete_circle"/>
                <span><b dir="auto">{i.lineNo}. {goodsName(i)}</b> <small dir="auto">{lines[i.lineNo - 1].note}</small></span></li>)}<li><ContactManager/></li></ul>}
            {!closed && <div className="ap-why">
                <label htmlFor="finNote">{t('finishNote')}</label>
                <textarea id="finNote" className="note-area" rows={3} maxLength={1000} dir="auto" value={note} onChange={e => setNote(e.target.value)}/>
            </div>}
            <p className="fin-office"><Icon name="mail"/>{office ? <b dir="ltr">{office}</b> : t(admin ? 'officeMissingAdmin' : 'officeMissing')}</p>
            <div className="ap-actions">
                <button type="submit" className="btn approve-btn" disabled={busy || !office}><Icon name="send"/> <span>{t(closed ? 'sendAgain' : 'finishSend')}</span></button>
                {!closed && <button type="button" className="btn outlined" disabled={busy} onClick={() => void finish(false)}><Icon name="lock"/> <span>{t('finishOnly')}</span></button>}
                <button type="button" className="btn text" disabled={busy} onClick={closeDialog}>{t(closed ? 'closeDialog' : 'notYet')}</button>
            </div>
        </form>
    </Modal>;
}
