import {useState} from 'react';
import {labelsPrinted, setPallets} from '../actions';
import {labelsOf, PALLET, type Label} from '../lib/packing';
import {goodsName, num} from '../lib/sheet';
import {useApp, useT} from '../store';
import {typeName} from './LinesTable';
import {Barcode, Icon, IconButton, Modal} from './ui';

const MAX = 999;                                                  // pallets of one item
const SHOWN = 200;                                                // thousands of pieces must not stop a phone

/** Random codes for the simulation: 12 digits, all different. */
function randomCodes(amount: number): string[] {
    const codes = new Set<string>();
    while (codes.size < amount) codes.add([...crypto.getRandomValues(new Uint8Array(12))].map(n => n % 10).join(''));
    return [...codes];
}

/** Labels (madbekot) of an item, as many as pallets; the number can be corrected here. No printer yet: "Print" records it and closes the window. */
export function LabelsDialog({line: no, onClose}: {line: number; onClose: () => void}) {
    const item = useApp(s => s.current!.sheet!.items.find(i => i.lineNo === no)!), container = useApp(s => s.current!.containerNumber);
    const form = useApp(s => s.form), types = useApp(s => s.settings.packageTypes), lang = useApp(s => s.lang), t = useT();
    const labels = labelsOf(form, no), count = labels.length;
    const nameOf = (code: string) => { const type = types.find(p => p.code === code); return (type && typeName(type, lang)) || code; };
    const [codes] = useState(() => randomCodes(SHOWN));
    const [typed, setTyped] = useState<string | null>(null);              // while the number is being typed it may be empty
    const content = (l: Label) => l.qty !== null ? `${l.qty} ${nameOf(l.type)}`.trim() : l.type === PALLET ? '' : nameOf(l.type);
    return <Modal className="labels" dismissable onClose={onClose} title={`${t('labelsTitle')} · ${num(count)}`}>
        <p className="hint">{t('labelsSimulation')}</p>
        <div className="lb-pallets"><Icon name="pallet"/><b>{t('labelsPallets')}</b><span className="spacer"/>
            <IconButton icon="remove" title="−1" onClick={() => setPallets(no, count - 1)} disabled={count <= 1}/>
            <input type="number" min="1" max={MAX} inputMode="numeric" dir="ltr" aria-label={t('labelsPallets')} value={typed ?? count}
                onChange={e => { setTyped(e.target.value); const n = Number(e.target.value); if (Number.isInteger(n) && n > 0 && n <= MAX) setPallets(no, n); }}
                onBlur={() => setTyped(null)}/>
            <IconButton icon="add" title="+1" onClick={() => setPallets(no, count + 1)} disabled={count >= MAX}/></div>
        <div className="label-sheet">{codes.slice(0, count).map((code, i) => <article key={code} className="ticket">
            <header><b dir="auto">{goodsName(item)}</b><span dir="ltr">{i + 1} / {count}</span></header>
            <p>{[t('palletN', labels[i].pallet), content(labels[i])].filter(Boolean).join(' · ')}</p>
            <small dir="ltr">{container} · #{no}</small>
            <Barcode text={code}/>
        </article>)}</div>
        {count > SHOWN && <p className="hint">{t('labelsMore', num(count - SHOWN))}</p>}
        <div className="ap-actions">
            <button type="button" className="btn filled" onClick={() => { labelsPrinted(no); onClose(); }}><Icon name="print"/> <span>{t('labelsPrint', num(count))}</span></button>
            <button type="button" className="btn text" onClick={onClose}>{t('cancel')}</button>
        </div>
    </Modal>;
}
