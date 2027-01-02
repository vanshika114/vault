// The parts of image handling that need a browser.

const SAMPLE_SIZE = 16;
const MAX_SAMPLE_DIFFERENCE = 12; // average per colour channel, out of 255

const draw = (image, width, height) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, width, height);
  return { canvas, context };
};

/** Resolves with an <img> if the browser can show the file, rejects otherwise. */
const open = (blob) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('The browser cannot open this image'));
    image.src = url;
  });

const close = (image) => URL.revokeObjectURL(image.src);

/**
 * Redraw the image so that its longest side is at most maxDimension.
 * The result has the type the browser produced, which is PNG when it cannot
 * write the requested one (Safari and WebP).
 */
const encode = async (image, { type, quality, maxDimension }) => {
  await image.decode(); // in Chrome and Safari this also rejects files that are cut off
  const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const { canvas } = draw(image, width, height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, quality));
  if (!blob) throw new Error('The browser could not encode the image');
  return blob;
};

/**
 * Compare small versions of two images. Some privacy settings make a canvas
 * return random pixels without any error, and that must never be saved.
 */
const looksTheSame = (a, b) => {
  const [first, second] = [a, b].map(
    (image) =>
      draw(image, SAMPLE_SIZE, SAMPLE_SIZE).context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data
  );
  const difference = first.reduce((sum, value, i) => sum + Math.abs(value - second[i]), 0);
  return difference / first.length <= MAX_SAMPLE_DIFFERENCE;
};

const toDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('Unable to read image file'));
    reader.readAsDataURL(blob);
  });

export const imageCodec = { open, close, encode, looksTheSame, toDataUrl };
