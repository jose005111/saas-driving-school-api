const { PdfBuilder } = require('../dist/modules/documentos/pdf.builder');
const { ExcelBuilder } = require('../dist/modules/documentos/excel.builder');
const ExcelJS = require('exceljs');

async function main() {
  const escola = { nome: 'Escola de teste', corPrimaria: '#244A73' };
  const [pdf, xlsx] = await Promise.all([
    new PdfBuilder().gerar({ escola, titulo: 'Teste', linhas: ['Linha de teste'], tabela: { colunas: ['Nome', 'Valor'], linhas: [['Linha de teste', '12.50']] }, emitente: 'CI' }),
    new ExcelBuilder().gerar({ escola, titulo: 'Teste', colunas: ['Nome'], linhas: [['Linha de teste']], emitente: 'CI' }),
  ]);
  if (pdf.subarray(0, 5).toString() !== '%PDF-' || xlsx.subarray(0, 2).toString() !== 'PK')
    throw new Error('Formato de PDF ou XLSX inválido');
  const fluxo = await new ExcelBuilder().gerarStream({
    escola, titulo: 'Teste de streaming', colunas: ['Nome', 'Valor'], emitente: 'CI',
    linhas: (async function* () { yield ['Linha', '12.50']; })(),
  });
  const livro = new ExcelJS.Workbook();
  await livro.xlsx.load(fluxo);
  if (livro.worksheets[0].getCell('A8').value !== 'Linha' || livro.worksheets[0].getCell('B8').value !== 12.5)
    throw new Error('XLSX de streaming inválido');
  console.log('PDF e XLSX gerados');
}

main().catch((erro) => {
  console.error(erro);
  process.exitCode = 1;
});
