import PDFDocument from 'pdfkit';
import sharp from 'sharp';

const roboto =
  require.resolve('@expo-google-fonts/roboto/400Regular/Roboto_400Regular.ttf');
const robotoBold =
  require.resolve('@expo-google-fonts/roboto/700Bold/Roboto_700Bold.ttf');

export async function normalizarLogo(
  logo?: Buffer | null,
): Promise<Buffer | undefined> {
  if (!logo) return undefined;
  if (
    logo.subarray(0, 4).toString('latin1') === 'RIFF' &&
    logo.subarray(8, 12).toString('latin1') === 'WEBP'
  )
    return sharp(logo).png().toBuffer();
  return logo;
}

export interface IdentidadeDocumento {
  nome: string;
  nif?: string | null;
  endereco?: string | null;
  corPrimaria?: string | null;
  cabecalho?: string | null;
  rodape?: string | null;
  logo?: Buffer | null;
}

export interface PdfDados {
  escola: IdentidadeDocumento;
  titulo: string;
  linhas: string[];
  emitente: string;
  tabela?: { colunas: string[]; linhas: (string | number | null)[][] };
}

const corValida = (cor?: string | null) =>
  cor && /^#[\da-f]{6}$/i.test(cor) ? cor : '#244A73';

function textoSobre(cor: string): '#FFFFFF' | '#000000' {
  const rgb = [1, 3, 5].map((indice) => {
    const canal = parseInt(cor.slice(indice, indice + 2), 16) / 255;
    return canal <= 0.04045 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4;
  });
  const luminancia = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  return luminancia <= 0.179 ? '#FFFFFF' : '#000000';
}

export class PdfBuilder {
  async gerar(dados: PdfDados): Promise<Buffer> {
    return new Promise<Buffer>((resolve, reject) => {
      const ficheiro = new PDFDocument({
        size: 'A4',
        layout:
          dados.tabela && dados.tabela.colunas.length > 7
            ? 'landscape'
            : 'portrait',
        margins: { top: 132, left: 40, right: 40, bottom: 68 },
        bufferPages: true,
        info: { Title: dados.titulo, Author: dados.escola.nome },
      });
      const partes: Buffer[] = [];
      ficheiro.registerFont('Roboto', roboto);
      ficheiro.registerFont('Roboto-Bold', robotoBold);
      ficheiro.on('data', (parte: Buffer) => partes.push(parte));
      ficheiro.on('end', () => resolve(Buffer.concat(partes)));
      ficheiro.on('error', reject);
      const cor = corValida(dados.escola.corPrimaria);
      const largura = ficheiro.page.width - 80;
      const cabecalho = () => {
        ficheiro.save().rect(40, 30, largura, 5).fill(cor).restore();
        let textoX = 40;
        if (dados.escola.logo) {
          try {
            ficheiro.image(dados.escola.logo, 40, 43, {
              fit: [48, 48],
              align: 'center',
              valign: 'center',
            });
            textoX = 100;
          } catch {
            // PDFKit não reconhece todos os formatos de imagem; o cabeçalho textual permanece.
          }
        }
        ficheiro
          .font('Roboto-Bold')
          .fontSize(13)
          .fillColor('#1A1A1A')
          .text(dados.escola.nome, textoX, 44, {
            width: largura - (textoX - 40),
          });
        const dadosEscola = [
          dados.escola.nif && `NIF ${dados.escola.nif}`,
          dados.escola.endereco,
        ]
          .filter(Boolean)
          .join(' · ');
        if (dadosEscola)
          ficheiro
            .font('Roboto')
            .fontSize(8)
            .fillColor('#555555')
            .text(dadosEscola, textoX, 65, { width: largura - (textoX - 40) });
        if (dados.escola.cabecalho)
          ficheiro
            .font('Roboto')
            .fontSize(8)
            .text(dados.escola.cabecalho, 40, 96, {
              width: largura,
              height: 25,
            });
        ficheiro.y = 132;
      };
      ficheiro.on('pageAdded', cabecalho);
      cabecalho();
      ficheiro
        .fillColor(textoSobre(cor) === '#FFFFFF' ? cor : '#000000')
        .font('Roboto-Bold')
        .fontSize(18)
        .text(dados.titulo, { align: 'left' });
      ficheiro.moveDown(0.7);
      ficheiro.fillColor('#202020').font('Roboto').fontSize(10);
      for (const linha of dados.linhas) {
        if (linha.trim()) ficheiro.text(linha, { lineGap: 3, paragraphGap: 7 });
        else ficheiro.moveDown(0.7);
      }
      if (dados.tabela?.colunas.length) {
        const colunas = dados.tabela.colunas;
        const coluna = largura / colunas.length;
        const cabecalhoTabela = () => {
          const y = ficheiro.y + 5;
          ficheiro.save().rect(40, y, largura, 28).fill(cor).restore();
          ficheiro.font('Roboto-Bold').fontSize(8).fillColor(textoSobre(cor));
          colunas.forEach((titulo, indice) =>
            ficheiro.text(titulo, 44 + indice * coluna, y + 6, {
              width: coluna - 8,
              height: 20,
              lineBreak: false,
              ellipsis: true,
            }),
          );
          ficheiro.y = y + 28;
          ficheiro.font('Roboto').fillColor('#202020').fontSize(8);
        };
        if (ficheiro.y > ficheiro.page.height - 120) ficheiro.addPage();
        cabecalhoTabela();
        for (const [indiceLinha, valores] of dados.tabela.linhas.entries()) {
          const alturas = valores.map((valor) =>
            ficheiro.heightOfString(String(valor ?? ''), {
              width: coluna - 8,
              lineGap: 2,
            }),
          );
          const altura = Math.max(
            22,
            ...alturas.map((x) => Math.min(x + 10, 70)),
          );
          if (ficheiro.y + altura > ficheiro.page.height - 75) {
            ficheiro.addPage();
            cabecalhoTabela();
          }
          const y = ficheiro.y;
          if (indiceLinha % 2)
            ficheiro
              .save()
              .rect(40, y, largura, altura)
              .fill('#F5F7FA')
              .restore();
          valores.forEach((valor, indice) =>
            ficheiro.text(String(valor ?? ''), 44 + indice * coluna, y + 5, {
              width: coluna - 8,
              height: altura - 8,
              ellipsis: true,
            }),
          );
          ficheiro.y = y + altura;
        }
      }
      const total = ficheiro.bufferedPageRange().count;
      const emissao = new Intl.DateTimeFormat('pt-AO', {
        dateStyle: 'short',
        timeStyle: 'short',
        timeZone: 'Africa/Luanda',
      }).format(new Date());
      for (let pagina = 0; pagina < total; pagina++) {
        ficheiro.switchToPage(pagina);
        ficheiro
          .save()
          .moveTo(40, ficheiro.page.height - 71)
          .lineTo(ficheiro.page.width - 40, ficheiro.page.height - 71)
          .lineWidth(0.5)
          .strokeColor('#AAAAAA')
          .stroke()
          .restore();
        const rodape = [
          dados.escola.rodape,
          `Emitido em ${emissao} por ${dados.emitente}`,
        ]
          .filter(Boolean)
          .join(' · ');
        ficheiro
          .font('Roboto')
          .fontSize(7)
          .fillColor('#555555')
          .text(rodape.slice(0, 125), 40, ficheiro.page.height - 62, {
            width: ficheiro.page.width - 160,
            height: 16,
            lineBreak: false,
          });
        ficheiro.text(
          `Página ${pagina + 1} de ${total}`,
          ficheiro.page.width - 115,
          ficheiro.page.height - 62,
          {
            width: 75,
            height: 16,
            align: 'right',
            lineBreak: false,
          },
        );
      }
      ficheiro.end();
    });
  }
}

export { corValida, textoSobre };
