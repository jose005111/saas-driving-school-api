import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { Request, Response } from 'express';
import { MulterError } from 'multer';

const constraints: Record<string, string> = {
  ux_utilizador_email: 'EMAIL_JA_USADO',
  ux_estudante_doc: 'ESTUDANTE_DOC_DUPLICADO',
  ux_estudante_numero: 'ESTUDANTE_NUMERO_DUPLICADO',
  ux_matricula_codigo: 'MATRICULA_CODIGO_DUPLICADO',
  ux_matricula_viva: 'MATRICULA_JA_EXISTE',
  ux_matricula_turma_atual: 'MATRICULA_TURMA_DUPLICADA',
  ux_turma_codigo: 'TURMA_CODIGO_DUPLICADO',
  ux_escola_slug: 'ESCOLA_SLUG_DUPLICADO',
  ux_filial_codigo: 'FILIAL_CODIGO_DUPLICADO',
  ux_filial_principal: 'FILIAL_PRINCIPAL_DUPLICADA',
  ux_instrutor_doc: 'INSTRUTOR_DOC_DUPLICADO',
  ux_funcionario_doc: 'FUNCIONARIO_DOC_DUPLICADO',
  ux_categoria_codigo: 'CATEGORIA_CODIGO_DUPLICADO',
  ux_veiculo_placa: 'VEICULO_PLACA_DUPLICADA',
  ux_servico_cobravel_codigo: 'SERVICO_CODIGO_DUPLICADO',
  uq_modulo_ordem: 'MODULO_ORDEM_DUPLICADA',
  uq_tipo_documento: 'TIPO_DOCUMENTO_DUPLICADO',
  ex_aula_pratica_instrutor: 'CONFLITO_AGENDA_INSTRUTOR',
  ex_aula_pratica_veiculo: 'CONFLITO_AGENDA_VEICULO',
  ex_aula_pratica_matricula: 'CONFLITO_AGENDA_ESTUDANTE',
};
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const request = host.switchToHttp().getRequest<Request>();
    let status: number = HttpStatus.INTERNAL_SERVER_ERROR;
    let codigo = 'ERRO_INTERNO';
    let mensagem = 'Ocorreu um erro inesperado';
    let detalhes: unknown;
    if (exception instanceof QueryFailedError) {
      const driver = exception.driverError as {
        code?: string;
        constraint?: string;
      };
      const code = driver.code;
      if (code === '23505' || code === '23P01') {
        status = 409;
        codigo =
          constraints[driver.constraint ?? ''] ??
          (code === '23505' ? 'REGISTO_DUPLICADO' : 'CONFLITO_AGENDA');
        mensagem = 'Existe um conflito com outro registo';
      } else if (code === '23503') {
        status = request.method === 'DELETE' ? 409 : 422;
        codigo =
          request.method === 'DELETE'
            ? 'REGISTO_EM_USO'
            : 'REFERENCIA_INVALIDA';
        mensagem = 'Referência inválida ou registo em uso';
      } else if (code === '23514') {
        status = 422;
        codigo = 'VALIDACAO';
        mensagem = 'Os dados não cumprem as regras';
        detalhes = { constraint: driver.constraint };
      } else if (code === '22P02') {
        status = 400;
        codigo = 'PARAMETRO_INVALIDO';
        mensagem = 'Parâmetro inválido';
      } else if (code === '40001' || code === '40P01') {
        status = 409;
        codigo = 'CONFLITO_CONCORRENCIA';
        mensagem = 'Conflito concorrente. Repita a operação';
      }
    } else if (exception instanceof MulterError) {
      status = 422;
      codigo = 'FICHEIRO_INVALIDO';
      mensagem =
        exception.code === 'LIMIT_FILE_SIZE'
          ? 'Ficheiro demasiado grande'
          : 'Ficheiro inválido';
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (status === Number(HttpStatus.PAYLOAD_TOO_LARGE)) {
        status = 422;
        codigo = 'FICHEIRO_INVALIDO';
        mensagem = 'Ficheiro demasiado grande';
        detalhes = undefined;
      } else {
        codigo =
          typeof body === 'object' && body && 'codigo' in body
            ? String(body.codigo)
            : status === 404
              ? 'NAO_ENCONTRADO'
              : status === 403
                ? 'SEM_PERMISSAO'
                : 'VALIDACAO';
        if (typeof body === 'object' && body && 'detalhes' in body)
          detalhes = body.detalhes;
        mensagem =
          typeof body === 'string'
            ? body
            : typeof body === 'object' && body && 'message' in body
              ? String(body.message)
              : exception.message;
      }
    }
    response.status(status).json({
      statusCode: status,
      codigo,
      mensagem,
      detalhes,
      caminho: request.url,
      timestamp: new Date().toISOString(),
      requestId: request.headers['x-request-id'] ?? null,
    });
  }
}
