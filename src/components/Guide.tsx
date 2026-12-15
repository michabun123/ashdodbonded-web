import {closeDialog} from '../actions';
import {textList} from '../i18n';
import {GUIDE_ART} from '../lib/guideArt';
import {useApp, useT} from '../store';
import {Icon, Modal} from './ui';

/** Package types for new employees: a drawing, how to recognise it and how to count it. */
export function GuideDialog() {
    const lang = useApp(s => s.lang);
    const t = useT();
    return <Modal className="guide" dismissable onClose={closeDialog} title={<><Icon name="school"/> <span>{t('guideTitle')}</span></>}>
        <p className="guide-intro">{t('guideIntro')}</p>
        <div className="guide-grid">{Object.entries(GUIDE_ART).map(([code, art]) => {
            const [name, look, count] = textList(lang, `guide${code}`);
            return <article key={code} className="guide-card">
                <div className="guide-art" dangerouslySetInnerHTML={{__html: art /* our own constant drawings */}}/>
                <div className="guide-head"><span className="guide-code" dir="ltr">{code}</span><span className="guide-name">{name}</span></div>
                <p className="guide-look">{look}</p>
                <p className="guide-count"><Icon name="tag"/><span>{count}</span></p>
            </article>;
        })}</div>
        <div className="dialog-actions"><button type="button" className="btn filled" onClick={closeDialog}>{t('gotIt')}</button></div>
    </Modal>;
}
