import {rollbackApproval, rollbackItem, rollbackLoad} from '../actions';
import {canRollBack, lineTotal, loads} from '../lib/form';
import {num, stateOf} from '../lib/sheet';
import {useApp, useReadonly, useT} from '../store';
import {Icon} from './ui';

/**
 * One step back, by what the item is now:
 * approved or closed with a condition -> open again, the count stays;
 * complete, waiting for the approval  -> the state before it became complete, e.g. 7 / 9 closed with a condition;
 * the same, completed on another device -> the count without its last load.
 */
export function RollbackButton({line: no}: {line: number}) {
    const line = useApp(s => s.form.lines[no - 1]), rollback = useApp(s => canRollBack(s.form, no, s.rollbacks[no]) ? s.rollbacks[no] : undefined);
    const declared = useApp(s => s.current?.sheet?.items.find(i => i.lineNo === no)?.declared);
    const readonly = useReadonly(), t = useT();
    if (readonly || declared === undefined) return null;
    const button = (text: string, back: () => void) => <button type="button" className="btn outlined rollback-btn" onClick={back}><Icon name="undo"/> <span>{text}</span></button>;
    if (line.approved) return button(t('rollbackApproval'), () => rollbackApproval(no));
    if (line.partial) return button(t('rollbackClosing'), () => rollbackApproval(no));
    if (rollback) return button(t('rollbackTo', num(lineTotal(rollback.before))), () => rollbackItem(no));
    const last = loads(line).at(-1);
    return last && stateOf(line, declared) === 'waiting' ? button(t('rollbackTo', num(lineTotal(line) - last.qty)), () => rollbackLoad(no)) : null;
}
