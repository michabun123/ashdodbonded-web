import {removeLoad} from '../actions';
import {loadLines, PALLET} from '../lib/packing';
import {num} from '../lib/sheet';
import {useApp, useReadonly, useT} from '../store';
import {typeName} from './LinesTable';
import {Icon, IconButton} from './ui';

/**
 * The loads of an item, one row each, exactly as they stand in the Tally Report: "Pallet 1 · 32 Carton", "Pallet · 1".
 * last = only the newest ones (card); without it all of them, with a delete button (item window).
 */
export function Loads({line, last}: {line: number; last?: number}) {
    const form = useApp(s => s.form), types = useApp(s => s.settings.packageTypes), lang = useApp(s => s.lang);
    const readonly = useReadonly(), t = useT();
    const all = loadLines(form, line), hidden = last && all.length > last ? all.length - last : 0;
    if (!all.length) return null;
    return <span className={`loads ${last ? '' : 'full'}`} role="list">
        {hidden > 0 && <span className="load-more">{t('moreLoads', hidden)}</span>}
        {all.slice(hidden).map(l => {
            const type = types.find(p => p.code === l.type), name = (type && typeName(type, lang)) || l.type;
            const title = l.pallet ? t('palletN', l.pallet) : name || t('loadN', all.indexOf(l) + 1);
            return <span key={l.column} className="load-line" role="listitem" data-type={l.type}>
                <span className="ll-icon"><Icon name={l.pallet || l.type === PALLET ? 'pallet' : type?.icon ?? 'package_2'}/></span>
                <span className="ll-name">{title}</span>
                {l.pallet && <span className="ll-type"><Icon name={type?.icon ?? 'package_2'}/>{name}</span>}
                <b className="ll-qty">{num(l.qty)}</b>
                {!last && !readonly && <IconButton className="small-icon danger" icon="delete" title={`${t('delete')}: ${title}, ${num(l.qty)}`} onClick={() => removeLoad(line, l.column)}/>}
            </span>;
        })}
    </span>;
}
