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
import {
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { PaginacaoQueryDto } from '../../common/dto/paginacao-query.dto';
import { RequerPermissao } from '../../common/decorators/requer-permissao.decorator';
import type { AuthRequest } from '../../common/guards/jwt-auth.guard';
import { NotificacoesService } from './notificacoes.service';

export class NotificacoesQueryDto extends PaginacaoQueryDto {
  @IsOptional() @IsIn(['true', 'false']) naoLidas?: 'true' | 'false';
}

export class EnviarNotificacaoDto {
  @IsOptional() @IsUUID() utilizadorId?: string;
  @IsOptional() @IsUUID() estudanteId?: string;
  @IsIn(['INTERNA']) canal!: 'INTERNA';
  @IsOptional() @IsString() @MaxLength(200) assunto?: string;
  @IsString() @MaxLength(5000) mensagem!: string;
  @IsOptional() @IsISO8601() agendadaPara?: string;
}

@ApiTags('Notificações')
@ApiBearerAuth()
@Controller('notificacoes')
export class NotificacoesController {
  constructor(private readonly service: NotificacoesService) {}

  @Get()
  @RequerPermissao('notificacao:ver')
  listar(@Query() q: NotificacoesQueryDto, @Req() req: AuthRequest) {
    return this.service.listar(q, req.user!);
  }

  @Patch(':id/lida')
  @RequerPermissao('notificacao:ver')
  marcarLida(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.service.marcarLida(id, req.user!);
  }

  @Post('marcar-todas-lidas')
  @RequerPermissao('notificacao:ver')
  marcarTodasLidas(@Req() req: AuthRequest) {
    return this.service.marcarTodasLidas(req.user!);
  }

  @Post()
  @RequerPermissao('notificacao:enviar')
  enviar(@Body() dto: EnviarNotificacaoDto, @Req() req: AuthRequest) {
    return this.service.enviar(
      dto,
      req.user!,
      req.concessoes?.get('notificacao:enviar'),
    );
  }
}
