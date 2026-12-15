import ExcelJS from 'exceljs';
import { randomUUID } from 'node:crypto';
import { readFile, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { corValida, type IdentidadeDocumento } from './pdf.builder';

export interface ExcelDados {
  escola: IdentidadeDocumento;
  titulo: string;
  colunas: string[];
  linhas: (string | number | Date | null)[][];
  filtros?: string;
  emitente: string;
}

function corTexto(cor: string): string {
  const rgb = [1, 3, 5].map((indice) => {
    const canal = parseInt(cor.slice(indice, indice + 2), 16) / 255;
    return canal <= 0.04045 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4;
  });
  const luminancia = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  return luminancia <= 0.179 ? 'FFFFFF' : '000000';
}

const colunaDinheiro = (titulo: string) =>
  /valor|preço|receita|despesa|saldo|total|custo|pago|montante/i.test(titulo);

export class ExcelBuilder {
  async gerarStream(
    dados: Omit<ExcelDados, 'linhas'> & {
      linhas: AsyncIterable<(string | number | Date | null)[]>;
    },
  ): Promise<Buffer> {
    const caminho = join(tmpdir(), `relatorio-${randomUUID()}.xlsx`);
    try {
      const livro = new ExcelJS.stream.xlsx.WorkbookWriter({
        filename: caminho,
        useStyles: true,
      });
      livro.creator = dados.emitente;
      const folha = livro.addWorksheet('Relatório', {
        views: [{ state: 'frozen', ySplit: 7 }],
      });
      const largura = Math.max(1, dados.colunas.length);
      const cor = corValida(dados.escola.corPrimaria).slice(1).toUpperCase();
      const primeira = folha.addRow([dados.escola.nome]);
      if (largura > 1) folha.mergeCells(1, 1, 1, largura);
      primeira.getCell(1).font = {
        bold: true,
        size: 16,
        color: { argb: `FF${cor}` },
      };
      primeira.commit();
      folha
        .addRow([
          dados.escola.nif ? `NIF ${dados.escola.nif}` : '',
          dados.escola.endereco ?? '',
        ])
        .commit();
      const titulo = folha.addRow([dados.titulo]);
      titulo.getCell(1).font = { bold: true, size: 14 };
      titulo.commit();
      folha.addRow([dados.filtros ?? '']).commit();
      folha
        .addRow([
          `Emitido por ${dados.emitente} em ${new Intl.DateTimeFormat('pt-AO', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Africa/Luanda' }).format(new Date())}`,
        ])
        .commit();
      folha.addRow([]).commit();
      const cabecalho = folha.addRow(
        dados.colunas.map((titulo) =>
          colunaDinheiro(titulo) ? `${titulo} (AOA)` : titulo,
        ),
      );
      dados.colunas.forEach((titulo, indice) => {
        const celula = cabecalho.getCell(indice + 1);
        celula.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: `FF${cor}` },
        };
        celula.font = {
          bold: true,
          color: { argb: `FF${corTexto('#' + cor)}` },
        };
        folha.getColumn(indice + 1).width = Math.max(
          16,
          Math.min(40, titulo.length + 5),
        );
      });
      cabecalho.commit();
      folha.autoFilter = {
        from: { row: 7, column: 1 },
        to: { row: 7, column: largura },
      };
      let total = 0;
      for await (const valores of dados.linhas) {
        total++;
        if (total > 50_000) throw new Error('EXPORTACAO_DEMASIADO_GRANDE');
        const linha = folha.addRow(valores);
        dados.colunas.forEach((titulo, indice) => {
          const celula = linha.getCell(indice + 1);
          const valor = valores[indice];
          if (valor instanceof Date) {
            celula.numFmt =
              valor.getUTCHours() || valor.getUTCMinutes()
                ? 'dd/mm/yyyy hh:mm'
                : 'dd/mm/yyyy';
          } else if (
            typeof valor === 'string' &&
            /^\d{4}-\d{2}-\d{2}$/.test(valor)
          ) {
            celula.value = new Date(`${valor}T12:00:00Z`);
            celula.numFmt = 'dd/mm/yyyy';
          } else if (
            colunaDinheiro(titulo) &&
            valor !== null &&
            /^-?\d+(?:\.\d{1,2})?$/.test(String(valor))
          ) {
            celula.value = Number(valor);
            celula.numFmt = '#,##0.00';
          }
        });
        linha.commit();
      }
      folha.commit();
      await livro.commit();
      return await readFile(caminho);
    } finally {
      await unlink(caminho).catch(() => undefined);
    }
  }

  async gerar(dados: ExcelDados): Promise<Buffer> {
    const livro = new ExcelJS.Workbook();
    livro.creator = dados.emitente;
    livro.created = new Date();
    const folha = livro.addWorksheet('Relatório', {
      pageSetup: {
        paperSize: 9,
        orientation: dados.colunas.length > 7 ? 'landscape' : 'portrait',
        fitToPage: true,
      },
    });
    const largura = Math.max(1, dados.colunas.length);
    const juntar = (linha: number) => {
      if (largura > 1) folha.mergeCells(linha, 1, linha, largura);
    };
    const cor = corValida(dados.escola.corPrimaria).slice(1).toUpperCase();
    juntar(1);
    folha.getCell(1, 1).value = dados.escola.nome;
    folha.getCell(1, 1).font = {
      bold: true,
      size: 16,
      color: { argb: 'FF' + cor },
    };
    juntar(2);
    folha.getCell(2, 1).value = [
      dados.escola.nif && `NIF ${dados.escola.nif}`,
      dados.escola.endereco,
    ]
      .filter(Boolean)
      .join(' · ');
    juntar(3);
    folha.getCell(3, 1).value = dados.titulo;
    folha.getCell(3, 1).font = { bold: true, size: 14 };
    juntar(4);
    folha.getCell(4, 1).value = dados.filtros ?? '';
    juntar(5);
    folha.getCell(5, 1).value = `Emitido em ${new Intl.DateTimeFormat('pt-AO', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'Africa/Luanda',
    }).format(new Date())} por ${dados.emitente}`;
    if (dados.escola.logo) {
      const assinatura = dados.escola.logo.subarray(0, 8).toString('hex');
      const extensao = assinatura.startsWith('89504e47')
        ? 'png'
        : assinatura.startsWith('ffd8ff')
          ? 'jpeg'
          : null;
      if (extensao) {
        const imagemId = livro.addImage({
          buffer: dados.escola.logo as unknown as NonNullable<
            Parameters<typeof livro.addImage>[0]['buffer']
          >,
          extension: extensao,
        });
        folha.addImage(imagemId, {
          tl: { col: Math.max(0, largura - 1), row: 0 },
          ext: { width: 60, height: 48 },
        });
      }
    }
    const cabecalho = folha.getRow(7);
    dados.colunas.forEach((coluna, indice) => {
      const celula = cabecalho.getCell(indice + 1);
      celula.value = colunaDinheiro(coluna) ? `${coluna} (AOA)` : coluna;
      celula.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF' + cor },
      };
      celula.font = { bold: true, color: { argb: 'FF' + corTexto('#' + cor) } };
      celula.alignment = { vertical: 'middle', wrapText: true };
    });
    cabecalho.height = 28;
    dados.linhas.forEach((valores, indice) => {
      const linha = folha.getRow(indice + 8);
      dados.colunas.forEach((titulo, coluna) => {
        const celula = linha.getCell(coluna + 1);
        const valor = valores[coluna] ?? null;
        if (valor instanceof Date) {
          celula.numFmt =
            valor.getUTCHours() || valor.getUTCMinutes()
              ? 'dd/mm/yyyy hh:mm'
              : 'dd/mm/yyyy';
        } else if (
          typeof valor === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(valor)
        ) {
          celula.value = new Date(valor + 'T12:00:00Z');
          celula.numFmt = 'dd/mm/yyyy';
        } else if (
          colunaDinheiro(titulo) &&
          valor !== null &&
          /^-?\d+(?:\.\d{1,2})?$/.test(String(valor))
        ) {
          celula.value = Number(valor);
          celula.numFmt = '#,##0.00';
        } else celula.value = valor;
      });
    });
    folha.views = [{ state: 'frozen', ySplit: 7 }];
    folha.autoFilter = {
      from: { row: 7, column: 1 },
      to: { row: Math.max(7, dados.linhas.length + 7), column: largura },
    };
    dados.colunas.forEach((titulo, indice) => {
      const amostra = dados.linhas.reduce(
        (maior, linha) => Math.max(maior, String(linha[indice] ?? '').length),
        titulo.length,
      );
      folha.getColumn(indice + 1).width = Math.min(
        50,
        Math.max(14, amostra + 3),
      );
    });
    const saida = await livro.xlsx.writeBuffer();
    return Buffer.from(saida);
  }
}
