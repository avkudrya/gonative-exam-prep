import {supportImageBytes, supportImageCount, supportImageMimes} from './support-media';

const heifMimes = ['image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence'];
const typeByExtension: Record<string, string> = {jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp'};
export const supportPhotoAccept = [...supportImageMimes, ...heifMimes, '.heic', '.heif'].join(',');
const maxDimension = 2400;
const targetBytes = Math.floor(supportImageBytes / supportImageCount);

/** Use the browser's image decoder, including native HEIF decoding in Safari. */
export async function prepareSupportPhoto(file: File): Promise<File> {
  const extension = file.name.split('.').at(-1)?.toLowerCase() ?? '';
  const reportedType = file.type === 'image/jpg' ? 'image/jpeg' : file.type;
  const heif = heifMimes.includes(reportedType) || extension === 'heic' || extension === 'heif';
  const type = heif ? (heifMimes.includes(reportedType) ? reportedType : 'image/heic') : reportedType || typeByExtension[extension];
  if (!file.size || (!heif && !supportImageMimes.includes(type))) throw new Error('Unsupported image');

  const source = file.type === type ? file : new File([file], file.name, {type});
  const url = URL.createObjectURL(source);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
    if (!heif && scale === 1 && file.size <= targetBytes) return source;

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image conversion unavailable');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    if (type === 'image/png' || type === 'image/webp') {
      const screenshot = await encode(canvas, 'image/png', 'png', file.name);
      if (screenshot.size <= targetBytes) return screenshot;
    }
    context.globalCompositeOperation = 'destination-over';
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    return await encode(canvas, 'image/jpeg', 'jpg', file.name);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function encode(canvas: HTMLCanvasElement, type: string, extension: string, name: string) {
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, 0.8));
  if (!blob?.size || blob.type !== type) throw new Error('Image conversion failed');
  return new File([blob], `${name.replace(/\.[^/.]+$/, '')}.${extension}`, {type});
}
