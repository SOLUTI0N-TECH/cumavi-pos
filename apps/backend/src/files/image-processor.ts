import sharp from 'sharp';

export const MAIN_IMAGE_MAX_PX = 1280;
export const THUMB_IMAGE_MAX_PX = 320;

export interface ProcessedImage {
  buffer: Buffer;
  width: number;
  height: number;
}

async function resize(input: Buffer, maxPx: number): Promise<ProcessedImage> {
  const { data, info } = await sharp(input)
    // Respeta la orientación EXIF de las fotos del celular.
    .rotate()
    .resize({
      width: maxPx,
      height: maxPx,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });
  return { buffer: data, width: info.width, height: info.height };
}

/** Versión de hasta 1280 px y miniatura de 320 px, ambas WebP. */
export async function processImage(
  input: Buffer,
): Promise<{ main: ProcessedImage; thumb: ProcessedImage }> {
  const [main, thumb] = await Promise.all([
    resize(input, MAIN_IMAGE_MAX_PX),
    resize(input, THUMB_IMAGE_MAX_PX),
  ]);
  return { main, thumb };
}
