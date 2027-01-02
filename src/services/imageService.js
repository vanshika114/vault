import { imageCodec } from './imageCodec';
import { SUPPORTED_NAMES, canCompress, detectImageType } from './imageFormat';

const MB = 1024 * 1024;
const DEFAULT_MAX_MB = 10;

const COMPRESS_ABOVE_BYTES = 500 * 1024;
const MAX_DIMENSION = 2560;
const QUALITY = 0.85;
// Every lossy save costs some quality, so a small gain is not worth it.
const MIN_SAVING = 0.2;

/** An image the user has to replace. The message is shown as it is. */
export class ImageError extends Error {}

/** The upload limit in bytes, from a VITE_MAX_IMAGE_MB value. */
export const parseMaxBytes = (value) => {
  const megabytes = Number(value);
  return (Number.isFinite(megabytes) && megabytes > 0 ? megabytes : DEFAULT_MAX_MB) * MB;
};

export const MAX_IMAGE_BYTES = parseMaxBytes(import.meta.env.VITE_MAX_IMAGE_MB);

export const formatSize = (bytes) =>
  bytes < MB ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${Number((bytes / MB).toFixed(1))} MB`;

/** A smaller version of the image, or null if the original should be kept. */
const compress = async (codec, image, original) => {
  let smallerImage;
  try {
    const smaller = await codec.encode(image, {
      // WebP keeps transparency, which JPEG cannot.
      type: original.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp',
      quality: QUALITY,
      maxDimension: MAX_DIMENSION,
    });
    if (smaller.size > original.size * (1 - MIN_SAVING)) return null;
    smallerImage = await codec.open(smaller);
    return codec.looksTheSame(image, smallerImage) ? smaller : null;
  } catch (error) {
    console.warn('Image compression failed, keeping the original:', error);
    return null;
  } finally {
    if (smallerImage) codec.close(smallerImage);
  }
};

/**
 * Check an image file and get it ready to store, compressed when that helps.
 * Throws an ImageError if the file cannot be accepted.
 */
export const prepareImage = async (
  file,
  { maxBytes = MAX_IMAGE_BYTES, onCompress = () => {}, codec = imageCodec } = {}
) => {
  if (file.size === 0) throw new ImageError('This file is empty.');
  if (file.size > maxBytes) {
    throw new ImageError(
      `This image is too large (${formatSize(file.size)}). The limit is ${formatSize(maxBytes)}.`
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = detectImageType(bytes);
  if (!type) throw new ImageError(`This file type is not supported. Use ${SUPPORTED_NAMES}.`);

  const original = new Blob([bytes], { type });
  let image;
  try {
    image = await codec.open(original);
  } catch {
    throw new ImageError(
      'This image could not be opened. It may be damaged, or your browser may not support it.'
    );
  }

  try {
    let stored = original;
    if (original.size > COMPRESS_ABOVE_BYTES && canCompress(type, bytes)) {
      onCompress();
      stored = (await compress(codec, image, original)) ?? original;
    }
    return {
      dataUrl: await codec.toDataUrl(stored),
      mimeType: stored.type,
      originalSize: original.size,
      size: stored.size,
    };
  } finally {
    codec.close(image);
  }
};
