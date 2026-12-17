import {useEffect, useRef, useState} from 'react';
import {closeDialog, recognizeItem} from '../actions';
import {messageOf} from '../lib/api';
import {lineTotal} from '../lib/form';
import {goodsIcon, goodsName, ITEM_STATES, num, stateOf} from '../lib/sheet';
import {set, useApp, useT} from '../store';
import type {ItemRecognition} from '../types';
import {Icon, Modal, useFilePicker, useSeconds} from './ui';

const CONFIDENCE = {HIGH: ['sureHigh', 'verified'], MEDIUM: ['sureMedium', 'help'], LOW: ['sureLow', 'question_mark']} as const;

/** "Which item is this?": a photo of the goods or their label, and up to three suggestions. The person decides; nothing is counted here. */
export function RecognizeDialog() {
    const items = useApp(s => s.current?.sheet?.items ?? NONE), lines = useApp(s => s.form.lines), t = useT();
    const [preview, setPreview] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
    const [guess, setGuess] = useState<ItemRecognition | null>(null);
    const run = useRef(0), seconds = useSeconds(busy);
    useEffect(() => () => { run.current++; }, []);                         // closing the window forgets a late answer
    useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

    const onFiles = async ([photo]: File[]) => {
        const id = ++run.current;
        setPreview(URL.createObjectURL(photo));
        setGuess(null);
        setError('');
        setBusy(true);
        try {
            const answer = await recognizeItem(photo);
            if (run.current === id) setGuess(answer);
        } catch (e) {
            if (run.current === id) setError(messageOf(e));
        } finally { if (run.current === id) setBusy(false); }
    };
    const [openCamera, camera] = useFilePicker(onFiles, {accept: 'image/*', capture: 'environment'});
    const [openGallery, gallery] = useFilePicker(onFiles, {accept: 'image/*'});
    const found = (guess?.matches ?? []).flatMap(m => { const item = items.find(i => i.lineNo === m.lineNo); return item ? [{...m, item}] : []; });

    return <Modal className="recognize" onClose={closeDialog} title={t('recognizeTitle')}>
        {!preview && <p className="rc-hint">{t('recognizeHint')}</p>}
        {preview && <img className="rc-photo" src={preview} alt={t('recognizePhoto')}/>}
        <div role="status">
            {busy && <p className="rc-busy"><Icon name="progress_activity" className="spin"/> {t('recognizing', seconds)}</p>}
            {guess?.seen && <p className="rc-seen"><b>{t('recognizeSeen')}</b> <span dir="auto">{guess.seen}</span></p>}
            {guess && !found.length && <p className="al-missing"><Icon name="search_off"/> {t('recognizeNone')}</p>}
        </div>
        {error && <p className="al-missing" role="alert"><Icon name="error"/> {error}</p>}
        {found.length > 0 && <><h3>{t('recognizeChoose')}</h3>
            <div className="rc-list">{found.map(({item, confidence, reason}) => {
                const line = lines[item.lineNo - 1], state = stateOf(line, item.declared), [sure, icon] = CONFIDENCE[confidence] ?? CONFIDENCE.LOW;
                return <button key={item.lineNo} type="button" className="rc-match" data-line={item.lineNo} data-sure={confidence} onClick={() => set({dialog: 'item', openLine: item.lineNo})}>
                    <span className="ic-icon"><Icon name={goodsIcon(item)}/></span>
                    <span className="rc-text"><b dir="auto">{item.lineNo}. {goodsName(item)}</b><small dir="auto">{item.consignee ?? item.marks}</small>
                        <small dir="auto">{reason}</small><small><span dir="ltr">{num(lineTotal(line))} / {num(item.declared)}</span> · {t(ITEM_STATES[state][0])}</small></span>
                    <span className="rc-sure"><Icon name={icon}/>{t(sure)}</span></button>;
            })}</div></>}
        {!busy && <div className="ap-actions">
            <button type="button" className={`btn ${found.length ? 'tonal' : 'filled'}`} onClick={openCamera}><Icon name="photo_camera"/> <span>{t(preview ? 'takeAnother' : 'takePhoto')}</span></button>
            <button type="button" className="btn outlined" onClick={openGallery}><Icon name="upload"/> <span>{t('fromGallery')}</span></button>
        </div>}{camera}{gallery}
        <small className="rc-note">{t('recognizeNote')}</small>
    </Modal>;
}
const NONE: never[] = [];
