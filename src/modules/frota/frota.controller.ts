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
import { PaginacaoQueryDto } from '../../common/dto/paginacao-query.dto';
import { FrotaService } from './frota.service';
import {
  AtualizarVeiculoDto,
  CriarAbastecimentoDto,
  CriarManutencaoDto,
  CriarVeiculoDto,
  EstadoVeiculoDto,
  VeiculosQueryDto,
} from './dto/frota.dto';

@ApiTags('Frota')
@ApiBearerAuth()
@Controller('veiculos')
export class FrotaController {
  constructor(private readonly service: FrotaService) {}

  @Get()
  @RequerPermissao('veiculo:ver')
  veiculos(@Query() q: VeiculosQueryDto, @Req() req: AuthRequest) {
    return this.service.veiculos(
      q,
      req.user!,
      req.concessoes?.get('veiculo:ver'),
    );
  }

  @Post()
  @RequerPermissao('veiculo:criar')
  criarVeiculo(@Body() dto: CriarVeiculoDto, @Req() req: AuthRequest) {
    return this.service.criarVeiculo(
      dto,
      req.user!,
      req.concessoes?.get('veiculo:criar'),
    );
  }

  @Get(':id')
  @RequerPermissao('veiculo:ver')
  veiculo(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.service.veiculo(
      id,
      req.user!,
      req.concessoes?.get('veiculo:ver'),
    );
  }

  @Patch(':id')
  @RequerPermissao('veiculo:editar')
  editarVeiculo(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AtualizarVeiculoDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.editarVeiculo(
      id,
      dto,
      req.user!,
      req.concessoes?.get('veiculo:editar'),
    );
  }

  @Patch(':id/estado')
  @RequerPermissao('veiculo:desativar')
  estadoVeiculo(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EstadoVeiculoDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.estadoVeiculo(
      id,
      dto.estado,
      req.user!,
      req.concessoes?.get('veiculo:desativar'),
    );
  }

  @Get(':id/manutencoes')
  @RequerPermissao('manutencao:ver')
  manutencoes(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: PaginacaoQueryDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.manutencoes(
      id,
      q,
      req.user!,
      req.concessoes?.get('manutencao:ver'),
    );
  }

  @Post(':id/manutencoes')
  @RequerPermissao('manutencao:registar')
  criarManutencao(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CriarManutencaoDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.criarManutencao(
      id,
      dto,
      req.user!,
      req.concessoes?.get('manutencao:registar'),
    );
  }

  @Get(':id/abastecimentos')
  @RequerPermissao('veiculo:ver')
  abastecimentos(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: PaginacaoQueryDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.abastecimentos(
      id,
      q,
      req.user!,
      req.concessoes?.get('veiculo:ver'),
    );
  }

  @Post(':id/abastecimentos')
  @RequerPermissao('abastecimento:registar')
  criarAbastecimento(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CriarAbastecimentoDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.criarAbastecimento(
      id,
      dto,
      req.user!,
      req.concessoes?.get('abastecimento:registar'),
    );
  }
}
