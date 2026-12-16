import {useState} from 'react';
import {labelsPrinted} from '../actions';
import {labelsOf} from '../lib/packing';
import {goodsName, num} from '../lib/sheet';
import {useApp, useT} from '../store';
import {typeName} from './LinesTable';
import {Barcode, Icon, Modal} from './ui';

const SHOWN = 200;                                                // thousands of pieces must not stop a phone

/** Random codes for the simulation: 12 digits, all different. */
function randomCodes(amount: number): string[] {
    const codes = new Set<string>();
    while (codes.size < amount) codes.add([...crypto.getRandomValues(new Uint8Array(12))].map(n => n % 10).join(''));
    return [...codes];
}

/** Labels (madbekot) of an item, one for every pallet with what stands on it. No printer yet: "Print" records it and closes the window. */
export function LabelsDialog({line: no, onClose}: {line: number; onClose: () => void}) {
    const item = useApp(s => s.current!.sheet!.items.find(i => i.lineNo === no)!), container = useApp(s => s.current!.containerNumber);
    const form = useApp(s => s.form), types = useApp(s => s.settings.packageTypes), lang = useApp(s => s.lang), t = useT();
    const labels = labelsOf(form, no), count = labels.length;
    const nameOf = (code: string) => { const type = types.find(p => p.code === code); return (type && typeName(type, lang)) || code; };
    const [codes] = useState(() => randomCodes(Math.min(count, SHOWN)));
    return <Modal className="labels" dismissable onClose={onClose} title={`${t('labelsTitle')} · ${num(count)}`}>
        <p className="hint">{t('labelsSimulation')}</p>
        <div className="label-sheet">{codes.map((code, i) => <article key={code} className="ticket">
            <header><b dir="auto">{goodsName(item)}</b><span dir="ltr">{i + 1} / {count}</span></header>
            <p>{[labels[i].pallet && t('palletN', labels[i].pallet), [labels[i].qty, nameOf(labels[i].type)].filter(Boolean).join(' ')].filter(Boolean).join(' · ')}</p>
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
