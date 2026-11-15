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
import { RequerPermissao } from '../../common/decorators/requer-permissao.decorator';
import { PessoalService } from './pessoal.service';
import {
  AtualizarFuncionarioDto,
  AtualizarInstrutorDto,
  CriarFuncionarioDto,
  CriarInstrutorDto,
  EstadoAtivoDto,
  FuncionariosQueryDto,
  InstrutoresQueryDto,
  SubstituirCategoriasDto,
} from './dto/pessoal.dto';

@ApiTags('Pessoal')
@ApiBearerAuth()
@Controller()
export class PessoalController {
  constructor(private readonly service: PessoalService) {}

  @Get('instrutores')
  @RequerPermissao('instrutor:ver')
  instrutores(@Query() q: InstrutoresQueryDto, @Req() req: AuthRequest) {
    return this.service.instrutores(
      q,
      req.user!,
      req.concessoes?.get('instrutor:ver'),
    );
  }

  @Post('instrutores')
  @RequerPermissao('instrutor:criar')
  criarInstrutor(@Body() dto: CriarInstrutorDto, @Req() req: AuthRequest) {
    return this.service.criarInstrutor(
      dto,
      req.user!,
      req.concessoes?.get('instrutor:criar'),
    );
  }

  @Get('instrutores/:id')
  @RequerPermissao('instrutor:ver')
  instrutor(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.service.instrutor(
      id,
      req.user!,
      req.concessoes?.get('instrutor:ver'),
    );
  }

  @Patch('instrutores/:id')
  @RequerPermissao('instrutor:editar')
  editarInstrutor(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AtualizarInstrutorDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.editarInstrutor(
      id,
      dto,
      req.user!,
      req.concessoes?.get('instrutor:editar'),
    );
  }

  @Patch('instrutores/:id/estado')
  @RequerPermissao('instrutor:desativar')
  estadoInstrutor(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EstadoAtivoDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.estadoInstrutor(
      id,
      dto.ativo,
      req.user!,
      req.concessoes?.get('instrutor:desativar'),
    );
  }

  @Put('instrutores/:id/categorias')
  @RequerPermissao('instrutor:editar')
  substituirCategorias(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubstituirCategoriasDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.substituirCategorias(
      id,
      dto.categoriaIds,
      req.user!,
      req.concessoes?.get('instrutor:editar'),
    );
  }

  @Get('funcionarios')
  @RequerPermissao('funcionario:ver')
  funcionarios(@Query() q: FuncionariosQueryDto, @Req() req: AuthRequest) {
    return this.service.funcionarios(
      q,
      req.user!,
      req.concessoes?.get('funcionario:ver'),
    );
  }

  @Post('funcionarios')
  @RequerPermissao('funcionario:criar')
  criarFuncionario(@Body() dto: CriarFuncionarioDto, @Req() req: AuthRequest) {
    return this.service.criarFuncionario(
      dto,
      req.user!,
      req.concessoes?.get('funcionario:criar'),
    );
  }

  @Get('funcionarios/:id')
  @RequerPermissao('funcionario:ver')
  funcionario(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.service.funcionario(
      id,
      req.user!,
      req.concessoes?.get('funcionario:ver'),
    );
  }

  @Patch('funcionarios/:id')
  @RequerPermissao('funcionario:editar')
  editarFuncionario(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AtualizarFuncionarioDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.editarFuncionario(
      id,
      dto,
      req.user!,
      req.concessoes?.get('funcionario:editar'),
    );
  }

  @Patch('funcionarios/:id/estado')
  @RequerPermissao('funcionario:desativar')
  estadoFuncionario(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EstadoAtivoDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.estadoFuncionario(
      id,
      dto.ativo,
      req.user!,
      req.concessoes?.get('funcionario:desativar'),
    );
  }
}
