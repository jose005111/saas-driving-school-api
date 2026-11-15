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
import { AnexosService } from './anexos.service';
import {
  AtualizarTipoDocumentoDto,
  CriarTipoDocumentoDto,
  TiposDocumentoQueryDto,
} from './dto/anexos.dto';

@ApiTags('Anexos')
@ApiBearerAuth()
@Controller('tipos-documento')
export class AnexosController {
  constructor(private readonly service: AnexosService) {}

  @Get()
  @RequerPermissao('tipo_documento:ver')
  tipos(@Query() q: TiposDocumentoQueryDto, @Req() req: AuthRequest) {
    return this.service.tipos(q, req.user!);
  }

  @Post()
  @RequerPermissao('tipo_documento:gerir')
  criar(@Body() dto: CriarTipoDocumentoDto, @Req() req: AuthRequest) {
    return this.service.criar(dto, req.user!);
  }

  @Get(':id')
  @RequerPermissao('tipo_documento:ver')
  tipo(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.service.tipo(id, req.user!);
  }

  @Patch(':id')
  @RequerPermissao('tipo_documento:gerir')
  editar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AtualizarTipoDocumentoDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.editar(id, dto, req.user!);
  }
}
