import { detectarImagem, IMAGEM_EXTENSAO } from './imagem';

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const webp = Buffer.concat([
  Buffer.from('RIFF', 'ascii'),
  Buffer.from([0x00, 0x00, 0x00, 0x00]),
  Buffer.from('WEBP', 'ascii'),
]);

describe('detectarImagem', () => {
  it('deteta PNG, JPEG e WEBP pelos magic bytes', () => {
    expect(detectarImagem(png)).toBe('png');
    expect(detectarImagem(jpeg)).toBe('jpeg');
    expect(detectarImagem(webp)).toBe('webp');
  });

  it('devolve null para conteúdo não suportado ou vazio', () => {
    expect(detectarImagem(Buffer.from('GIF89a'))).toBeNull();
    expect(detectarImagem(Buffer.from('RIFFxxxx'))).toBeNull();
    expect(detectarImagem(Buffer.alloc(0))).toBeNull();
    expect(detectarImagem(Buffer.from([0xff, 0xd8]))).toBeNull();
  });

  it('mapeia extensões corretas', () => {
    expect(IMAGEM_EXTENSAO).toEqual({ png: 'png', jpeg: 'jpg', webp: 'webp' });
  });
});
