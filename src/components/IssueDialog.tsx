import {useState} from 'react';
import {closeDialog, openIssue, saveIssue, solveIssue} from '../actions';
import {lineTotal} from '../lib/form';
import {goodsIcon, goodsName, num} from '../lib/sheet';
import {useApp, useReadonly, useT} from '../store';
import {PhotoBox} from './Photos';
import {Icon, Modal} from './ui';

/** The one way to this window, from the table, the card, the item window and the approval popup. */
export function IssueButton({line, className, open = openIssue}: {line: number; className: string; open?: (line: number) => void}) {
    const t = useT(), recorded = useApp(s => s.form.lines[line - 1].issue), text = t(recorded ? 'issueShow' : 'issueReport');
    return <button type="button" className={className} title={text} aria-label={`${text} ${line}`} onClick={() => open(line)}><Icon name="report_problem"/><span>{text}</span></button>;
}

/** A problem with an item. The difference comes from the count; a person says in the note what happened and adds photos. */
export function IssueDialog() {
    const no = useApp(s => s.openLine), line = useApp(s => s.form.lines[no - 1]), item = useApp(s => s.current?.sheet?.items.find(i => i.lineNo === no));
    const readonly = useReadonly(), t = useT();
    const [note, setNote] = useState(line.note), [asked, setAsked] = useState(false);
    const actual = lineTotal(line), diff = item ? actual - item.declared : 0, text = note.trim();
    return <Modal className="issue" dismissable onClose={closeDialog} title={t('issueTitle')}>
        <form data-state="issue" noValidate onSubmit={e => { e.preventDefault(); if (text) saveIssue(no, text); else setAsked(true); }}>
            <p className="al-line"><b>{no}</b>{item && <Icon name={goodsIcon(item)}/>}<span dir="auto">{item ? goodsName(item) : line.marks}</span></p>
            {item && <p className="is-diff"><span dir="ltr"><b>{num(actual)}</b> / {num(item.declared)}</span>
                <strong>{diff < 0 ? t('issueLess', num(-diff)) : diff > 0 ? t('issueMore', num(diff)) : t('issueEqual')}</strong></p>}
            <h3><label htmlFor="isNote">{t('issueNote')}</label></h3>
            <textarea id="isNote" className="note-area" rows={3} maxLength={500} dir="auto" disabled={readonly} placeholder={t('issueHint')} value={note} onChange={e => setNote(e.target.value)}/>
            {asked && !text && <p className="al-missing" role="alert"><Icon name="error"/> {t('issueNeedsNote')}</p>}
            <h3>{t('itemPhotos')}</h3>
            <PhotoBox lineNo={no}/>
            {!readonly && <div className="ap-actions">
                <button type="submit" className="btn issue-btn"><Icon name="report_problem"/> <span>{t('issueSave')}</span></button>
                {line.issue && <button type="button" className="btn outlined" onClick={() => solveIssue(no, text)}><Icon name="check"/> <span>{t('issueSolve')}</span></button>}
                <button type="button" className="btn text" onClick={closeDialog}>{t('cancel')}</button>
            </div>}
        </form>
    </Modal>;
}
