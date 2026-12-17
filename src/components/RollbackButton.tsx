import {rollbackItem} from '../actions';
import {canRollBack, lineTotal} from '../lib/form';
import {num} from '../lib/sheet';
import {useApp, useReadonly, useT} from '../store';
import {Icon} from './ui';

/** Takes "All counted" back. Shown only while the item still has the count that "All counted" gave it. */
export function RollbackButton({line}: {line: number}) {
    const rollback = useApp(s => canRollBack(s.form, line, s.rollbacks[line]) ? s.rollbacks[line] : undefined);
    const readonly = useReadonly(), t = useT();
    if (!rollback || readonly) return null;
    return <button type="button" className="btn outlined rollback-btn" onClick={() => rollbackItem(line)}><Icon name="undo"/> <span>{t('rollbackTo', num(lineTotal(rollback.before)))}</span></button>;
}
