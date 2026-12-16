import {useEffect, useRef} from 'react';
import {approveItem, leaveApproval} from '../actions';
import {lineTotal} from '../lib/form';
import {goodsIcon, goodsName, num, stateOf} from '../lib/sheet';
import {useApp, useReadonly, useT} from '../store';
import {IssueButton} from './IssueDialog';
import {Loads} from './Loads';
import {Icon, Modal} from './ui';

/** The count of an item reached the declared quantity: the employee checks the loads and approves it, or goes on working. */
export function ApproveDialog({line: no}: {line: number}) {
    const item = useApp(s => s.current?.sheet?.items.find(i => i.lineNo === no)), line = useApp(s => s.form.lines[no - 1]);
    const readonly = useReadonly(), t = useT(), head = useRef<HTMLHeadingElement>(null);
    const actual = lineTotal(line), waiting = !!item && !readonly && stateOf(actual, item.declared, line.approved, line.issue) === 'waiting';
    useEffect(() => { if (!waiting) leaveApproval(no); }, [waiting, no]);      // changed meanwhile: nothing to approve any more
    useEffect(() => { head.current?.focus(); }, []);               // not on a button: an Enter meant for the number must not approve
    if (!item || !waiting) return null;
    return <Modal className="approve" onClose={() => leaveApproval(no)}>
        <div data-state="done" className="ap-body">
            <span className="ap-icon"><Icon name="task_alt"/></span>
            <h2 ref={head} tabIndex={-1}>{t('approveTitle')}</h2>
            <p className="ap-item"><Icon name={goodsIcon(item)}/><b dir="auto">{goodsName(item)}</b><span>{t('item')} {no}</span></p>
            <p className="ap-count" dir="ltr"><b>{num(actual)}</b> / {num(item.declared)}</p>
            <div className="ap-loads"><Loads line={no} last={10}/></div>
            {line.note && <p className="ap-note" dir="auto"><Icon name="sticky_note_2"/>{line.note}</p>}
            <div className="ap-actions">
                <button type="button" className="btn approve-btn" onClick={() => approveItem(no)}><Icon name="check"/> <span>{t('approveItem')}</span></button>
                <IssueButton line={no} className="btn outlined"/>
                <button type="button" className="btn text" onClick={() => leaveApproval(no)}>{t('notYet')}</button>
            </div>
        </div>
    </Modal>;
}
