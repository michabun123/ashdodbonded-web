import {addPhotos, deletePhoto, photoLabel, photoUrl} from '../actions';
import {set, useApp, useReadonly, useT} from '../store';
import type {Photo} from '../types';
import {Icon, Modal, useFilePicker} from './ui';

export function PhotoViewer({photo}: {photo: Photo}) {
    const readonly = useReadonly(), t = useT(), title = [photoLabel(photo), photo.caption].filter(Boolean).join(' · ');
    return <Modal className="viewer" dismissable title={title} onClose={() => set({viewing: null})}>
        <img src={photoUrl(photo)} alt={title}/>
        {!readonly && <div className="dialog-actions"><button type="button" className="btn text danger" onClick={() => deletePhoto(photo)}><Icon name="delete"/> <span>{t('delete')}</span></button></div>}
    </Modal>;
}

/** Photos of one item, or of the container itself (lineNo null): take one with the camera or choose pictures from the device. */
export function PhotoBox({lineNo}: {lineNo: number | null}) {
    const photos = useApp(s => s.photos), readonly = useReadonly(), t = useT();
    const onFiles = (files: File[]) => void addPhotos(files, lineNo);
    const [openCamera, camera] = useFilePicker(onFiles, {accept: 'image/*', capture: 'environment'});
    const [openGallery, gallery] = useFilePicker(onFiles, {accept: 'image/*', multiple: true});
    return <div className="photo-box">
        {!readonly && <div className="photo-acts">
            <button type="button" className="btn tonal" onClick={openCamera}><Icon name="photo_camera"/> <span>{t('takePhoto')}</span></button>
            <button type="button" className="btn outlined" onClick={openGallery}><Icon name="upload"/> <span>{t('fromGallery')}</span></button>{camera}{gallery}
        </div>}
        <div className="it-photos">{photos.filter(p => (p.lineNo ?? null) === lineNo).map(p =>
            <button key={p.id} type="button" onClick={() => set({viewing: p})}><img src={photoUrl(p)} alt={photoLabel(p)}/></button>)}</div>
    </div>;
}
