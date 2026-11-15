import { detectarAnexo } from './anexo';

const pdf = Buffer.from('%PDF-1.7\n');
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const webp = Buffer.concat([
  Buffer.from('RIFF', 'ascii'),
  Buffer.from([0x00, 0x00, 0x00, 0x00]),
  Buffer.from('WEBP', 'ascii'),
]);

describe('detectarAnexo', () => {
  it('deteta PDF, JPEG, PNG e WEBP pelos magic bytes', () => {
    expect(detectarAnexo(pdf)).toEqual({
      mimeType: 'application/pdf',
      extensao: 'pdf',
    });
    expect(detectarAnexo(jpeg)).toEqual({
      mimeType: 'image/jpeg',
      extensao: 'jpg',
    });
    expect(detectarAnexo(png)).toEqual({
      mimeType: 'image/png',
      extensao: 'png',
    });
    expect(detectarAnexo(webp)).toEqual({
      mimeType: 'image/webp',
      extensao: 'webp',
    });
  });

  it('devolve null para conteúdo não suportado ou vazio', () => {
    expect(detectarAnexo(Buffer.from('GIF89a'))).toBeNull();
    expect(detectarAnexo(Buffer.from('%PD'))).toBeNull();
    expect(detectarAnexo(Buffer.alloc(0))).toBeNull();
  });
});
