import {addPhotos, editForm, photoLabel, photoUrl} from '../actions';
import {newRemark, type Remark} from '../lib/form';
import {set, useApp, useReadonly, useT} from '../store';
import {DamageField} from './DamageField';
import {CardHead} from './ReportForm';
import {Icon, useFilePicker} from './ui';
import {useRef} from 'react';

/** Damage and quantity remarks, with the damage photos. */
export function Remarks() {
    const remarks = useApp(s => s.form.remarks), photos = useApp(s => s.photos);
    const readonly = useReadonly(), t = useT();
    const photoLine = useRef<number | null>(null);
    const onFiles = (files: File[]) => void addPhotos(files, photoLine.current);
    const [openCamera, camera] = useFilePicker(onFiles, {accept: 'image/*', capture: 'environment'});
    const [openGallery, gallery] = useFilePicker(onFiles, {accept: 'image/*', multiple: true});
    const pick = (open: () => void, line: number | null) => { photoLine.current = line; open(); };

    const change = (key: number, patch: Partial<Remark>) => editForm(f => ({...f, remarks: f.remarks.map(r => r.key === key ? {...r, ...patch} : r)}));
    // phones: the remarks with text plus one empty one (and any opened with "add row")
    const open = remarks.find(r => isEmpty(r) && !r.keep);
    return <section className="card">
        <CardHead icon="rate_review" title={t('remarks')}>
            <button type="button" className="btn text" id="btnAddRemark" disabled={readonly} onClick={() => editForm(f => ({...f, remarks: [...f.remarks, newRemark(f.remarks.length + 1, {}, true)]}))}><Icon name="add"/> <span>{t('addRow')}</span></button>
        </CardHead>
        <div className="table-wrap"><table className="tally remarks">
            <thead><tr><th className="c-no">{t('serial')}</th><th>{t('damageRemarks')}</th><th>{t('quantityRemarks')}</th><th className="c-act"/></tr></thead>
            <tbody id="remarksBody">{remarks.map(r => {
                const shots = photos.filter(p => p.lineNo === Number(r.lineNo)).length;
                return <tr key={r.key} className={`${r.keep ? 'keep' : ''} ${isEmpty(r) && !r.keep && r !== open ? 'spare' : ''}`}>
                    <td className="rm-no" data-label={t('serial')}><input type="number" min="1" inputMode="numeric" aria-label={t('serial')} value={r.lineNo} onChange={e => change(r.key, {lineNo: e.target.value})}/></td>
                    <td className="rm-dmg" data-label={t('damageRemarks')}><DamageField value={r.damage} onChange={damage => change(r.key, {damage})}/></td>
                    <td className="rm-qty" data-label={t('quantityRemarks')}><input maxLength={500} aria-label={t('quantityRemarks')} value={r.quantity} onChange={e => change(r.key, {quantity: e.target.value})}/></td>
                    <td className="row-acts">
                        <button type="button" className="row-cam" title={t('photoForLine', r.lineNo)} aria-label={t('photoForLine', r.lineNo)} disabled={readonly} onClick={() => pick(openCamera, Number(r.lineNo) || null)}>
                            <Icon name="photo_camera"/>{shots > 0 && <span className="cam-badge">{shots}</span>}</button>
                        <button type="button" className="row-cam" title={t('uploadForLine', r.lineNo)} aria-label={t('uploadForLine', r.lineNo)} disabled={readonly} onClick={() => pick(openGallery, Number(r.lineNo) || null)}>
                            <Icon name="upload"/></button>
                        <button type="button" className="row-del" title={t('deleteRow')} aria-label={t('deleteRow')} disabled={readonly} onClick={() => editForm(f => ({...f, remarks: f.remarks.filter(x => x.key !== r.key)}))}><Icon name="close"/></button>
                    </td>
                </tr>;
            })}</tbody>
        </table></div>
        <div className="photos-head">
            <Icon name="photo_library"/><h3>{t('photos')}</h3><span className="chip draft">{photos.length}</span>
            <span className="hint">{t('photosInExport')}</span><span className="spacer"/>
            <button type="button" className="btn tonal small" disabled={readonly} onClick={() => pick(openCamera, null)}><Icon name="photo_camera"/> <span>{t('takePhoto')}</span></button>
            <button type="button" className="btn outlined small" disabled={readonly} onClick={() => pick(openGallery, null)}><Icon name="upload"/> <span>{t('fromGallery')}</span></button>
        </div>
        <div className="photo-strip">
            {photos.map(p => <button key={p.id} type="button" className="photo-tile" onClick={() => set({viewing: p})}>
                <img loading="lazy" src={photoUrl(p)} alt={[photoLabel(p), p.caption].filter(Boolean).join(' · ')}/><span className="photo-tag">{photoLabel(p)}</span></button>)}
            {!photos.length && <div className="photo-empty"><Icon name="add_a_photo"/><span>{t('noPhotos')}</span></div>}
        </div>
        {camera}{gallery}
    </section>;
}

const isEmpty = (r: Remark) => !r.damage.trim() && !r.quantity.trim();
