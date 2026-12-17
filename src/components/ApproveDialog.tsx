import {useEffect, useRef, useState} from 'react';
import {approveItem, finishPartially, leaveApproval} from '../actions';
import {lineTotal} from '../lib/form';
import {labelsOf} from '../lib/packing';
import {goodsIcon, goodsName, num, stateOf} from '../lib/sheet';
import {useApp, useReadonly, useT} from '../store';
import {ContactManager} from './ContactManager';
import {IssueButton} from './IssueDialog';
import {LabelsDialog} from './LabelsDialog';
import {Loads} from './Loads';
import {RollbackButton} from './RollbackButton';
import {Icon, Modal} from './ui';

/**
 * Finishing an item. Green: the count is complete. Yellow: less than declared is all there is, so a note is needed.
 * Both need labels, one per pallet, for the present count before the button works; the yellow one needs the note too.
 */
export function ApproveDialog({line: no}: {line: number}) {
    const item = useApp(s => s.current?.sheet?.items.find(i => i.lineNo === no)), line = useApp(s => s.form.lines[no - 1]);
    const tickets = useApp(s => labelsOf(s.form, no).length);
    const readonly = useReadonly(), t = useT(), head = useRef<HTMLHeadingElement>(null);
    const state = item && !readonly ? stateOf(line, item.declared) : null;
    const [partial] = useState(state === 'started'), [note, setNote] = useState(line.note), [labels, setLabels] = useState(false);
    const open = state === (partial ? 'started' : 'waiting'), actual = lineTotal(line), printed = line.labelsPrinted === actual, text = note.trim();
    const ready = printed && (!partial || text !== '');
    useEffect(() => { if (!open) leaveApproval(no); }, [open, no]);              // changed meanwhile: nothing to approve any more
    useEffect(() => { head.current?.focus(); }, []);               // not on a button: an Enter meant for the number must not approve
    if (!item || !open) return null;
    const finish = () => { if (partial) finishPartially(no, text); else approveItem(no); };
    return <Modal className={`approve ${partial ? 'partial' : ''}`} onClose={() => leaveApproval(no)}>
        <div data-state={partial ? 'partial' : 'done'} className="ap-body">
            <span className="ap-icon"><Icon name={partial ? 'incomplete_circle' : 'task_alt'}/></span>
            <h2 ref={head} tabIndex={-1}>{t(partial ? 'partialTitle' : 'approveTitle')}</h2>
            <p className="ap-item"><Icon name={goodsIcon(item)}/><b dir="auto">{goodsName(item)}</b><span>{t('item')} {no}</span></p>
            <p className="ap-count" dir="ltr"><b>{num(actual)}</b> / {num(item.declared)}</p>
            {partial && <p className="ap-missing">{t('issueLess', num(item.declared - actual))}</p>}
            <div className="ap-loads"><Loads line={no} last={10}/></div>
            {partial ? <div className="ap-why">
                <label htmlFor="apNote">{t('partialNote')}</label>
                <textarea id="apNote" className="note-area" rows={2} maxLength={500} dir="auto" required value={note} onChange={e => setNote(e.target.value)}/>
                <ContactManager/>
            </div> : line.note && <p className="ap-note" dir="auto"><Icon name="sticky_note_2"/>{line.note}</p>}
            <div className="ap-actions">
                <button type="button" className={`btn ${printed ? 'outlined' : 'filled'} ap-print`} onClick={() => setLabels(true)}><Icon name={printed ? 'check' : 'print'}/> <span>{t(printed ? 'labelsAgain' : 'labelsPrint', num(tickets))}</span></button>
                <button type="button" className={`btn approve-btn ${partial ? 'partial-btn' : ''}`} disabled={!ready} onClick={finish}><Icon name={partial ? 'incomplete_circle' : 'check'}/> <span>{t(partial ? 'partialApprove' : 'approveItem')}</span></button>
                {!printed && <small className="ap-first">{t('labelsFirst')}</small>}
                {partial && !text && <small className="ap-first">{t('partialNeedsNote')}</small>}
                <RollbackButton line={no}/>
                <IssueButton line={no} className="btn outlined"/>
                <button type="button" className="btn text" onClick={() => leaveApproval(no)}>{t('notYet')}</button>
            </div>
        </div>
        {labels && <LabelsDialog line={no} onClose={() => setLabels(false)}/>}
    </Modal>;
}
