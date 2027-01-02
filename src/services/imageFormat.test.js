import { describe, expect, it } from 'vitest';
import { canCompress, detectImageType } from './imageFormat';

const ascii = (value) => [...value].map((char) => char.charCodeAt(0));
const size = (value) => [0, 0, value >> 8, value & 0xff];
const bytes = (...parts) => new Uint8Array(parts.flat());

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const chunk = (name, length) => [...size(length), ...ascii(name), ...Array(length + 4).fill(0)];
const webp = (flags) => bytes(ascii('RIFF'), size(100), ascii('WEBPVP8X'), size(10), flags, Array(9).fill(0));
const ftyp = (...brands) =>
  bytes(size(8 + brands.length * 4), ascii('ftyp'), ...brands.map(ascii), Array(20).fill(0));

describe('detectImageType', () => {
  it.each([
    ['image/jpeg', bytes([0xff, 0xd8, 0xff, 0xe0])],
    ['image/png', bytes(PNG)],
    ['image/gif', bytes(ascii('GIF87a'))],
    ['image/gif', bytes(ascii('GIF89a'))],
    ['image/webp', webp(0)],
    ['image/avif', ftyp('avif', '\0\0\0\0', 'mif1')],
    ['image/avif', ftyp('mif1', '\0\0\0\0', 'avif')],
  ])('recognises %s', (type, data) => {
    expect(detectImageType(data)).toBe(type);
  });

  it.each([
    ['an empty file', bytes()],
    ['text', bytes(ascii('not an image at all'))],
    ['SVG', bytes(ascii('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))],
    ['BMP', bytes(ascii('BM'), Array(30).fill(0))],
    ['HEIC', ftyp('heic', '\0\0\0\0', 'mif1')],
    ['MP4', ftyp('isom', '\0\0\0\0', 'mp42')],
    ['a WAV file, which is also RIFF', bytes(ascii('RIFF'), size(40), ascii('WAVEfmt '))],
    ['a cut-off PNG signature', bytes(PNG.slice(0, 5))],
  ])('rejects %s', (_name, data) => {
    expect(detectImageType(data)).toBeNull();
  });
});

describe('canCompress', () => {
  it('allows still images', () => {
    expect(canCompress('image/jpeg', bytes([0xff, 0xd8, 0xff]))).toBe(true);
    expect(canCompress('image/png', bytes(PNG, chunk('IHDR', 13), chunk('IDAT', 20)))).toBe(true);
    expect(canCompress('image/webp', webp(0x10))).toBe(true); // transparent, not animated
  });

  it('leaves animations and AVIF alone', () => {
    const animatedPng = bytes(PNG, chunk('IHDR', 13), chunk('acTL', 8), chunk('IDAT', 20));
    expect(canCompress('image/png', animatedPng)).toBe(false);
    expect(canCompress('image/webp', webp(0x02))).toBe(false);
    expect(canCompress('image/gif', bytes(ascii('GIF89a')))).toBe(false);
    expect(canCompress('image/avif', ftyp('avif'))).toBe(false);
  });

  it('does not run past the end of a cut-off PNG', () => {
    expect(canCompress('image/png', bytes(PNG, chunk('IHDR', 13).slice(0, 10)))).toBe(true);
  });
});
