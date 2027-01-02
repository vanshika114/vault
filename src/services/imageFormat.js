// Recognises images by their content. The name and type a browser reports
// for a file come from its extension, so they can be wrong.

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export const SUPPORTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
export const SUPPORTED_NAMES = 'JPEG, PNG, WebP, GIF or AVIF';

const startsWith = (bytes, signature) => signature.every((byte, i) => bytes[i] === byte);
const text = (bytes, start, end) => String.fromCharCode(...bytes.subarray(start, end));
const uint32 = (bytes, at) =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(at);

// AVIF shares its container with HEIC and MP4. The brands tell them apart.
const isAvif = (bytes) => {
  if (bytes.length < 16 || text(bytes, 4, 8) !== 'ftyp') return false;
  const end = Math.min(uint32(bytes, 0), bytes.length, 256);
  for (let at = 8; at + 4 <= end; at += 4) {
    if (['avif', 'avis'].includes(text(bytes, at, at + 4))) return true;
  }
  return false;
};

/** The MIME type of the image, or null if it is not a supported format. */
export const detectImageType = (bytes) => {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(bytes, PNG_SIGNATURE)) return 'image/png';
  if (['GIF87a', 'GIF89a'].includes(text(bytes, 0, 6))) return 'image/gif';
  if (text(bytes, 0, 4) === 'RIFF' && text(bytes, 8, 12) === 'WEBP') return 'image/webp';
  if (isAvif(bytes)) return 'image/avif';
  return null;
};

// An animated PNG has an acTL chunk before its first image data.
const isAnimatedPng = (bytes) => {
  let at = PNG_SIGNATURE.length;
  while (at + 8 <= bytes.length) {
    const chunk = text(bytes, at + 4, at + 8);
    if (chunk === 'acTL') return true;
    if (chunk === 'IDAT') return false;
    at += 12 + uint32(bytes, at);
  }
  return false;
};

const isAnimatedWebp = (bytes) => text(bytes, 12, 16) === 'VP8X' && (bytes[20] & 0x02) !== 0;

/**
 * Whether the image may be redrawn on a canvas. A canvas keeps only the first
 * frame, so animations are left alone. AVIF files are already small.
 */
export const canCompress = (type, bytes) => {
  if (type === 'image/jpeg') return true;
  if (type === 'image/png') return !isAnimatedPng(bytes);
  if (type === 'image/webp') return !isAnimatedWebp(bytes);
  return false;
};
