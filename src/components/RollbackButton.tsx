import {rollbackApproval, rollbackItem} from '../actions';
import {canRollBack, lineTotal} from '../lib/form';
import {num} from '../lib/sheet';
import {useApp, useReadonly, useT} from '../store';
import {Icon} from './ui';

/**
 * One step back. An approved item, or one closed with a condition, is opened again; the count stays.
 * An item that is not approved goes back to the count before "All counted", while that count is unchanged.
 */
export function RollbackButton({line: no}: {line: number}) {
    const line = useApp(s => s.form.lines[no - 1]), rollback = useApp(s => canRollBack(s.form, no, s.rollbacks[no]) ? s.rollbacks[no] : undefined);
    const readonly = useReadonly(), t = useT(), finished = line.approved || line.partial;
    if (readonly || !finished && !rollback) return null;
    return <button type="button" className="btn outlined rollback-btn" onClick={() => finished ? rollbackApproval(no) : rollbackItem(no)}>
        <Icon name="undo"/> <span>{finished ? t(line.approved ? 'rollbackApproval' : 'rollbackClosing') : t('rollbackTo', num(lineTotal(rollback!.before)))}</span></button>;
}
