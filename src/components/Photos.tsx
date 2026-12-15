import {deletePhoto, photoLabel, photoUrl} from '../actions';
import {set, useReadonly, useT} from '../store';
import type {Photo} from '../types';
import {Icon, Modal} from './ui';

export function PhotoViewer({photo}: {photo: Photo}) {
    const readonly = useReadonly(), t = useT(), title = [photoLabel(photo), photo.caption].filter(Boolean).join(' · ');
    return <Modal className="viewer" dismissable title={title} onClose={() => set({viewing: null})}>
        <img src={photoUrl(photo)} alt={title}/>
        {!readonly && <div className="dialog-actions"><button type="button" className="btn text danger" onClick={() => deletePhoto(photo)}><Icon name="delete"/> <span>{t('delete')}</span></button></div>}
    </Modal>;
}
