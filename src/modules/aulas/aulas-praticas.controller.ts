import {
  Body,
  Controller,
  Get,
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
import { AulasPraticasService } from './aulas-praticas.service';
import {
  AgendarAulaPraticaDto,
  AulasPraticasQueryDto,
  CancelarAulaPraticaDto,
  ConcluirAulaPraticaDto,
  DisponibilidadeQueryDto,
  RemarcarAulaPraticaDto,
} from './dto/aulas-praticas.dto';

@ApiTags('Aulas práticas')
@ApiBearerAuth()
@Controller('aulas-praticas')
export class AulasPraticasController {
  constructor(private readonly service: AulasPraticasService) {}

  @Get() @RequerPermissao('aula_pratica:ver') listar(
    @Query() q: AulasPraticasQueryDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.listar(
      q,
      r.user!,
      r.concessoes?.get('aula_pratica:ver'),
    );
  }
  @Get('disponibilidade')
  @RequerPermissao('aula_pratica:agendar')
  disponibilidade(@Query() q: DisponibilidadeQueryDto, @Req() r: AuthRequest) {
    return this.service.disponibilidade(
      q,
      r.user!,
      r.concessoes?.get('aula_pratica:agendar'),
    );
  }
  @Post() @RequerPermissao('aula_pratica:agendar') agendar(
    @Body() dto: AgendarAulaPraticaDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.agendar(
      dto,
      r.user!,
      r.concessoes?.get('aula_pratica:agendar'),
    );
  }
  @Get(':id') @RequerPermissao('aula_pratica:ver') detalhe(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() r: AuthRequest,
  ) {
    return this.service.detalhe(
      id,
      r.user!,
      r.concessoes?.get('aula_pratica:ver'),
    );
  }
  @Patch(':id/remarcar') @RequerPermissao('aula_pratica:remarcar') remarcar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RemarcarAulaPraticaDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.remarcar(
      id,
      dto,
      r.user!,
      r.concessoes?.get('aula_pratica:remarcar'),
    );
  }
  @Post(':id/cancelar') @RequerPermissao('aula_pratica:cancelar') cancelar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelarAulaPraticaDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.cancelar(
      id,
      dto?.motivo,
      r.user!,
      r.concessoes?.get('aula_pratica:cancelar'),
    );
  }
  @Post(':id/concluir') @RequerPermissao('aula_pratica:registar') concluir(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConcluirAulaPraticaDto,
    @Req() r: AuthRequest,
  ) {
    return this.service.finalizar(
      id,
      'REALIZADA',
      dto,
      r.user!,
      r.concessoes?.get('aula_pratica:registar'),
    );
  }
  @Post(':id/falta') @RequerPermissao('aula_pratica:registar') falta(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() r: AuthRequest,
  ) {
    return this.service.finalizar(
      id,
      'FALTOU',
      undefined,
      r.user!,
      r.concessoes?.get('aula_pratica:registar'),
    );
  }
}
