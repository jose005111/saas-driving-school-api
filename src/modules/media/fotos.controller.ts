import {
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { RequerPermissao } from '../../common/decorators/requer-permissao.decorator';
import type { AuthRequest } from '../../common/guards/jwt-auth.guard';
import { FotosService, type DonoFoto } from './fotos.service';

@ApiTags('Fotos de registos')
@ApiBearerAuth()
@Controller()
export class FotosController {
  constructor(private readonly service: FotosService) {}

  private enviar(
    dono: DonoFoto,
    id: string,
    ficheiro: Express.Multer.File | undefined,
    req: AuthRequest,
    permissao: string,
  ) {
    return this.service.enviar(
      dono,
      id,
      ficheiro,
      req.user!,
      req.concessoes?.get(permissao),
    );
  }

  private async ler(
    dono: DonoFoto,
    id: string,
    req: AuthRequest,
    permissao: string,
  ) {
    const imagem = await this.service.ler(
      dono,
      id,
      req.user!,
      req.concessoes?.get(permissao),
    );
    return new StreamableFile(imagem.buffer, { type: imagem.contentType });
  }

  @Get('estudantes/:id/foto/ficheiro')
  @RequerPermissao('estudante:ver')
  @Header('Cache-Control', 'private, max-age=300')
  imagemEstudante(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthRequest,
  ) {
    return this.ler('estudantes', id, req, 'estudante:ver');
  }

  @Get('instrutores/:id/foto/ficheiro')
  @RequerPermissao('instrutor:ver')
  @Header('Cache-Control', 'private, max-age=300')
  imagemInstrutor(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthRequest,
  ) {
    return this.ler('instrutores', id, req, 'instrutor:ver');
  }

  @Get('funcionarios/:id/foto/ficheiro')
  @RequerPermissao('funcionario:ver')
  @Header('Cache-Control', 'private, max-age=300')
  imagemFuncionario(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthRequest,
  ) {
    return this.ler('funcionarios', id, req, 'funcionario:ver');
  }

  @Get('veiculos/:id/foto/ficheiro')
  @RequerPermissao('veiculo:ver')
  @Header('Cache-Control', 'private, max-age=300')
  imagemVeiculo(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthRequest,
  ) {
    return this.ler('veiculos', id, req, 'veiculo:ver');
  }

  @Get('utilizadores/:id/foto/ficheiro')
  @RequerPermissao('utilizador:ver')
  @Header('Cache-Control', 'private, max-age=300')
  imagemUtilizador(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthRequest,
  ) {
    return this.ler('utilizadores', id, req, 'utilizador:ver');
  }

  @Post('instrutores/:id/foto')
  @RequerPermissao('instrutor:editar')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('ficheiro', {
      storage: memoryStorage(),
      limits: { fileSize: 2 * 1024 * 1024 },
    }),
  )
  instrutor(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() ficheiro: Express.Multer.File | undefined,
    @Req() req: AuthRequest,
  ) {
    return this.enviar('instrutores', id, ficheiro, req, 'instrutor:editar');
  }

  @Post('funcionarios/:id/foto')
  @RequerPermissao('funcionario:editar')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('ficheiro', {
      storage: memoryStorage(),
      limits: { fileSize: 2 * 1024 * 1024 },
    }),
  )
  funcionario(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() ficheiro: Express.Multer.File | undefined,
    @Req() req: AuthRequest,
  ) {
    return this.enviar('funcionarios', id, ficheiro, req, 'funcionario:editar');
  }

  @Post('veiculos/:id/foto')
  @RequerPermissao('veiculo:editar')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('ficheiro', {
      storage: memoryStorage(),
      limits: { fileSize: 2 * 1024 * 1024 },
    }),
  )
  veiculo(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() ficheiro: Express.Multer.File | undefined,
    @Req() req: AuthRequest,
  ) {
    return this.enviar('veiculos', id, ficheiro, req, 'veiculo:editar');
  }

  @Post('utilizadores/:id/foto')
  @RequerPermissao('utilizador:editar')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('ficheiro', {
      storage: memoryStorage(),
      limits: { fileSize: 2 * 1024 * 1024 },
    }),
  )
  utilizador(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() ficheiro: Express.Multer.File | undefined,
    @Req() req: AuthRequest,
  ) {
    return this.enviar('utilizadores', id, ficheiro, req, 'utilizador:editar');
  }
}
