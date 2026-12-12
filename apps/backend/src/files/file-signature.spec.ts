import { detectImage } from './file-signature';

describe('detectImage', () => {
  it('detects JPG, PNG and WebP by their bytes', () => {
    expect(detectImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))?.extension).toBe(
      'jpg',
    );
    expect(
      detectImage(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]),
      )?.extension,
    ).toBe('png');
    expect(
      detectImage(Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'ascii'))?.extension,
    ).toBe('webp');
  });

  it('rejects anything else, whatever the file name says', () => {
    expect(detectImage(Buffer.from('MZ executable'))).toBeNull();
    expect(detectImage(Buffer.from('<svg></svg>'))).toBeNull();
    expect(detectImage(Buffer.alloc(0))).toBeNull();
  });
});
