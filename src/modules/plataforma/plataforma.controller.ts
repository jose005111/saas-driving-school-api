import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthRequest } from '../../common/guards/jwt-auth.guard';
import { Plataforma } from '../../common/decorators/plataforma.decorator';
import {
  AtualizarPlanoDto,
  DefinirSubscricaoDto,
  EstadoEscolaDto,
  PlanoDto,
  ProvisionarEscolaDto,
  EscolasQueryDto,
  PlanosQueryDto,
} from './dto/plataforma.dto';
import { PlataformaService } from './plataforma.service';

@ApiTags('Plataforma')
@ApiBearerAuth()
@Plataforma()
@Controller('plataforma')
export class PlataformaController {
  constructor(private readonly service: PlataformaService) {}
  @Get('escolas') escolas(@Query() q: EscolasQueryDto) {
    return this.service.escolas(q);
  }
  @Post('escolas') provisionar(
    @Body() dto: ProvisionarEscolaDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.provisionar(dto, req.user!.id);
  }
  @Get('escolas/:id') escola(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.escola(id);
  }
  @Patch('escolas/:id/estado') estado(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EstadoEscolaDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.estado(id, dto.estado, req.user!.id);
  }
  @Get('planos') planos(@Query() q: PlanosQueryDto) {
    return this.service.planos(q);
  }
  @Post('planos') criarPlano(@Body() dto: PlanoDto, @Req() req: AuthRequest) {
    return this.service.criarPlano(dto, req.user!.id);
  }
  @Patch('planos/:id') editarPlano(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AtualizarPlanoDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.editarPlano(id, dto, req.user!.id);
  }
  @Put('escolas/:id/subscricao') subscricao(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DefinirSubscricaoDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.subscricao(id, dto, req.user!.id);
  }
}
