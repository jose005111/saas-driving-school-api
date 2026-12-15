import { Module } from '@nestjs/common';
import { DocumentosController } from './documentos.controller';
import { DocumentosService } from './documentos.service';
import { PdfBuilder } from './pdf.builder';

@Module({
  controllers: [DocumentosController],
  providers: [DocumentosService, PdfBuilder],
})
export class DocumentosModule {}
