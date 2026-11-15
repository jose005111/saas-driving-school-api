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
import type { AuthRequest } from '../../common/guards/jwt-auth.guard';
import { RequerPermissao } from '../../common/decorators/requer-permissao.decorator';
import { FiliaisService } from './filiais.service';
import {
  AtualizarFilialDto,
  CriarFilialDto,
  EstadoFilialDto,
  FiliaisQueryDto,
} from './dto/escolas.dto';

@ApiTags('Filiais')
@ApiBearerAuth()
@Controller('filiais')
export class FiliaisController {
  constructor(private readonly service: FiliaisService) {}

  @Get()
  @RequerPermissao('filial:ver')
  listar(@Query() q: FiliaisQueryDto, @Req() req: AuthRequest) {
    return this.service.listar(
      q,
      req.user!,
      req.concessoes?.get('filial:ver'),
      q.ativa === undefined ? undefined : q.ativa === 'true',
      q.principal === undefined ? undefined : q.principal === 'true',
      q.provincia,
      q.municipio,
    );
  }

  @Post()
  @RequerPermissao('filial:criar')
  criar(@Body() dto: CriarFilialDto, @Req() req: AuthRequest) {
    return this.service.criar(dto, req.user!);
  }

  @Get(':id')
  @RequerPermissao('filial:ver')
  obter(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.service.obter(id, req.user!, req.concessoes?.get('filial:ver'));
  }

  @Patch(':id')
  @RequerPermissao('filial:editar')
  atualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AtualizarFilialDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.atualizar(
      id,
      dto,
      req.user!,
      req.concessoes?.get('filial:editar'),
    );
  }

  @Patch(':id/estado')
  @RequerPermissao('filial:desativar')
  estado(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EstadoFilialDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.estado(
      id,
      dto.ativa,
      req.user!,
      req.concessoes?.get('filial:desativar'),
    );
  }
}
