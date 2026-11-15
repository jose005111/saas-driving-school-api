export type ImagemFormato = 'png' | 'jpeg' | 'webp';

export const IMAGEM_CONTENT_TYPE: Record<ImagemFormato, string> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

export const IMAGEM_EXTENSAO: Record<ImagemFormato, string> = {
  png: 'png',
  jpeg: 'jpg',
  webp: 'webp',
};

export function detectarImagem(buffer: Buffer): ImagemFormato | null {
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  )
    return 'png';
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  )
    return 'jpeg';
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  )
    return 'webp';
  return null;
}
