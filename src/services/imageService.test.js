import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ImageError, formatSize, parseMaxBytes, prepareImage } from './imageService';

const KB = 1024;
const MB = 1024 * KB;
const JPEG = [0xff, 0xd8, 0xff];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const GIF = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61];

const file = (signature, size, type = 'image/jpeg') => {
  const data = new Uint8Array(size);
  data.set(signature);
  return new File([data], 'photo', { type });
};

// Stands in for the browser: "encodes" to a blob of the given size.
const fakeCodec = (encodedSize = 100 * KB) => ({
  open: vi.fn(async (blob) => ({ blob })),
  close: vi.fn(),
  encode: vi.fn(async (_image, { type }) => new Blob([new Uint8Array(encodedSize)], { type })),
  looksTheSame: vi.fn(() => true),
  toDataUrl: vi.fn(async (blob) => `data:${blob.type};size=${blob.size}`),
});

beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

describe('validation', () => {
  it.each([
    ['an empty file', () => file([], 0), 'This file is empty.'],
    ['a file over the limit', () => file(JPEG, 3 * MB), 'This image is too large (3 MB). The limit is 2 MB.'],
    ['a file that only claims to be an image', () => file([1, 2, 3], 50), 'This file type is not supported.'],
  ])('rejects %s', async (_name, makeFile, message) => {
    const codec = fakeCodec();
    const result = prepareImage(makeFile(), { codec, maxBytes: 2 * MB });
    await expect(result).rejects.toThrow(ImageError);
    await expect(result).rejects.toThrow(message);
    expect(codec.open).not.toHaveBeenCalled();
  });

  it('accepts a file of exactly the limit', async () => {
    const result = await prepareImage(file(JPEG, 2 * KB), { codec: fakeCodec(), maxBytes: 2 * KB });
    expect(result.size).toBe(2 * KB);
  });

  it('rejects an image the browser cannot open', async () => {
    const codec = { ...fakeCodec(), open: vi.fn().mockRejectedValue(new Error('decode')) };
    await expect(prepareImage(file(PNG, KB), { codec })).rejects.toThrow('could not be opened');
  });

  it('uses the real type when the browser reports another one', async () => {
    const result = await prepareImage(file(PNG, KB, 'image/jpeg'), { codec: fakeCodec() });
    expect(result.mimeType).toBe('image/png');
    expect(result.dataUrl).toMatch(/^data:image\/png/);
  });
});

describe('compression', () => {
  it('stores the compressed version of a large image', async () => {
    const codec = fakeCodec(300 * KB);
    const onCompress = vi.fn();
    const result = await prepareImage(file(JPEG, 2 * MB), { codec, onCompress });
    expect(result).toMatchObject({ mimeType: 'image/jpeg', originalSize: 2 * MB, size: 300 * KB });
    expect(onCompress).toHaveBeenCalledOnce();
    expect(codec.close).toHaveBeenCalledTimes(codec.open.mock.calls.length);
  });

  it('asks for WebP when the original can be transparent', async () => {
    const result = await prepareImage(file(PNG, 2 * MB), { codec: fakeCodec() });
    expect(result.mimeType).toBe('image/webp');
  });

  it('leaves small images and animations alone', async () => {
    const codec = fakeCodec(1);
    const onCompress = vi.fn();
    await prepareImage(file(JPEG, 500 * KB), { codec, onCompress });
    const gif = await prepareImage(file(GIF, 2 * MB), { codec, onCompress });
    expect(gif).toMatchObject({ mimeType: 'image/gif', size: 2 * MB });
    expect(codec.encode).not.toHaveBeenCalled();
    expect(onCompress).not.toHaveBeenCalled();
  });

  it.each([
    ['the saving is under 20%', fakeCodec(0.81 * MB)],
    ['encoding fails', { ...fakeCodec(), encode: vi.fn().mockRejectedValue(new Error('no memory')) }],
    ['the result looks different', { ...fakeCodec(), looksTheSame: vi.fn(() => false) }],
    [
      'the result cannot be opened',
      {
        ...fakeCodec(),
        open: vi.fn().mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('decode')),
      },
    ],
  ])('keeps the original when %s', async (_name, codec) => {
    const original = file(JPEG, MB);
    const result = await prepareImage(original, { codec });
    expect(result).toMatchObject({ mimeType: 'image/jpeg', size: MB });
    const stored = codec.toDataUrl.mock.calls[0][0];
    const [before, after] = await Promise.all([original.arrayBuffer(), stored.arrayBuffer()]);
    expect(Buffer.from(after).equals(Buffer.from(before))).toBe(true);
  });
});

describe('settings', () => {
  it('reads the limit and falls back to 10 MB', () => {
    expect(parseMaxBytes('25')).toBe(25 * MB);
    expect(parseMaxBytes('0.5')).toBe(MB / 2);
    for (const value of [undefined, '', '0', '-1', 'ten', 'Infinity']) {
      expect(parseMaxBytes(value)).toBe(10 * MB);
    }
  });

  it('formats sizes', () => {
    expect(formatSize(100)).toBe('1 KB');
    expect(formatSize(300 * KB)).toBe('300 KB');
    expect(formatSize(10 * MB)).toBe('10 MB');
    expect(formatSize(1.26 * MB)).toBe('1.3 MB');
  });
});
