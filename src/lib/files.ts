import {tr} from '../store';

/** Shrinks a photo on the device and turns it upright. Drawing to a canvas also drops EXIF (GPS) data. */
export async function shrinkImage(file: Blob, max = 1600, quality = 0.82): Promise<Blob> {
    let source: ImageBitmap | HTMLImageElement;
    try {
        source = await createImageBitmap(file, {imageOrientation: 'from-image'});
    } catch {
        const url = URL.createObjectURL(file);
        source = await new Promise<HTMLImageElement>((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error(tr('photoUnreadable')));
            img.src = url;
        });
    }
    const w = 'naturalWidth' in source ? source.naturalWidth : source.width, h = 'naturalHeight' in source ? source.naturalHeight : source.height;
    const scale = Math.min(1, max / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    if ('close' in source) source.close();
    return new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error(tr('photoUnreadable'))), 'image/jpeg', quality));
}

export function downloadFile(file: File) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
}

export const toDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error ?? new Error('read'));
    r.readAsDataURL(blob);
});

export async function sha256(file: Blob): Promise<string> {
    const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export const isPhoto = (f: File) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif|gif|bmp|avif)$/i.test(f.name);
/** Photos: upright JPEG, small enough to send, sharp enough for the small print. Other files go as they are. */
export async function sheetPage(f: File): Promise<File> {
    return isPhoto(f) ? new File([await shrinkImage(f, 2400, 0.85)], `${f.name.replace(/\.\w+$/, '')}.jpg`, {type: 'image/jpeg'}) : f;
}
