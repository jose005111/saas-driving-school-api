import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequerPermissao } from '../../common/decorators/requer-permissao.decorator';
import type { AuthRequest } from '../../common/guards/jwt-auth.guard';
import {
  AnularDto,
  CobrancasQueryDto,
  CriarCobrancaDto,
  CriarDespesaDto,
  DespesasQueryDto,
  EditarDespesaDto,
  EditarServicoDto,
  PagamentosQueryDto,
  RegistarPagamentoDto,
  RelatorioAnualQueryDto,
  ResumoQueryDto,
  CriarServicoDto,
  ServicosQueryDto,
} from './dto/financeiro.dto';
import { FinanceiroService } from './financeiro.service';

@ApiTags('Cobranças')
@ApiBearerAuth()
@Controller('cobrancas')
export class CobrancasController {
  constructor(private readonly service: FinanceiroService) {}
  @Get() @RequerPermissao('cobranca:ver') listar(
    @Query() q: CobrancasQueryDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.listarCobrancas(
      q,
      r.user!,
      r.concessoes?.get('cobranca:ver'),
    );
  }
  @Post() @RequerPermissao('cobranca:criar') criar(
    @Body() dto: CriarCobrancaDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.criarCobranca(
      dto,
      r.user!,
      r.concessoes?.get('cobranca:criar'),
    );
  }
  @Get('preparar/:matriculaId') @RequerPermissao('cobranca:criar') preparar(
    @Param('matriculaId', ParseUUIDPipe) matriculaId: string,
    @Req() r: AuthRequest,
  ) {
    return this.service.prepararCobranca(
      matriculaId,
      r.user!,
      r.concessoes?.get('cobranca:criar'),
    );
  }
  @Get(':id') @RequerPermissao('cobranca:ver') detalhe(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() r: AuthRequest,
  ) {
    return this.service.detalheCobranca(
      id,
      r.user!,
      r.concessoes?.get('cobranca:ver'),
    );
  }
  @Post(':id/anular') @RequerPermissao('cobranca:anular') anular(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AnularDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.anularCobranca(
      id,
      dto,
      r.user!,
      r.concessoes?.get('cobranca:anular'),
    );
  }
}
@ApiTags('Serviços cobrados')
@ApiBearerAuth()
@Controller('servicos-cobraveis')
export class ServicosCobraveisController {
  constructor(private readonly service: FinanceiroService) {}
  @Get() @RequerPermissao('servico:ver') listar(
    @Query() q: ServicosQueryDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.listarServicos(q, r.user!);
  }
  @Get(':id') @RequerPermissao('servico:ver') detalhe(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() r: AuthRequest,
  ) {
    return this.service.detalheServico(id, r.user!);
  }
  @Post() @RequerPermissao('servico:gerir') criar(
    @Body() dto: CriarServicoDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.criarServico(
      dto,
      r.user!,
      r.concessoes?.get('servico:gerir'),
    );
  }
  @Patch(':id') @RequerPermissao('servico:gerir') editar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EditarServicoDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.editarServico(
      id,
      dto,
      r.user!,
      r.concessoes?.get('servico:gerir'),
    );
  }
}
@ApiTags('Pagamentos')
@ApiBearerAuth()
@Controller('pagamentos')
export class PagamentosController {
  constructor(private readonly service: FinanceiroService) {}
  @Get() @RequerPermissao('pagamento:ver') listar(
    @Query() q: PagamentosQueryDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.listarPagamentos(
      q,
      r.user!,
      r.concessoes?.get('pagamento:ver'),
    );
  }
  @Post() @RequerPermissao('pagamento:registar') criar(
    @Body() dto: RegistarPagamentoDto,
    @Headers('idempotency-key') key: string | undefined,
    @Req() r: AuthRequest,
  ) {
    return this.service.registarPagamento(
      dto,
      key,
      r.user!,
      r.concessoes?.get('pagamento:registar'),
    );
  }
  @Get(':id') @RequerPermissao('pagamento:ver') detalhe(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() r: AuthRequest,
  ) {
    return this.service.detalhePagamento(
      id,
      r.user!,
      r.concessoes?.get('pagamento:ver'),
    );
  }
  @Post(':id/anular') @RequerPermissao('pagamento:anular') anular(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AnularDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.anularPagamento(
      id,
      dto,
      r.user!,
      r.concessoes?.get('pagamento:anular'),
    );
  }
}
@ApiTags('Despesas')
@ApiBearerAuth()
@Controller('despesas')
export class DespesasController {
  constructor(private readonly service: FinanceiroService) {}
  @Get() @RequerPermissao('despesa:ver') listar(
    @Query() q: DespesasQueryDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.listarDespesas(
      q,
      r.user!,
      r.concessoes?.get('despesa:ver'),
    );
  }
  @Post() @RequerPermissao('despesa:registar') criar(
    @Body() dto: CriarDespesaDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.criarDespesa(
      dto,
      r.user!,
      r.concessoes?.get('despesa:registar'),
    );
  }
  @Patch(':id') @RequerPermissao('despesa:registar') editar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EditarDespesaDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.editarDespesa(
      id,
      dto,
      r.user!,
      r.concessoes?.get('despesa:registar'),
    );
  }
  @Delete(':id') @RequerPermissao('despesa:eliminar') eliminar(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() r: AuthRequest,
  ) {
    return this.service.eliminarDespesa(
      id,
      r.user!,
      r.concessoes?.get('despesa:eliminar'),
    );
  }
}
@ApiTags('Financeiro')
@ApiBearerAuth()
@Controller('financeiro')
export class ResumoFinanceiroController {
  constructor(private readonly service: FinanceiroService) {}
  @Get('resumo') @RequerPermissao('financeiro_relatorio:ver') resumo(
    @Query() q: ResumoQueryDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.resumo(
      q,
      r.user!,
      r.concessoes?.get('financeiro_relatorio:ver'),
    );
  }
  @Get('relatorio-anual')
  @RequerPermissao('financeiro_relatorio:ver')
  relatorioAnual(@Query() q: RelatorioAnualQueryDto, @Req() r: AuthRequest) {
    return this.service.relatorioAnual(
      q,
      r.user!,
      r.concessoes?.get('financeiro_relatorio:ver'),
    );
  }
}
