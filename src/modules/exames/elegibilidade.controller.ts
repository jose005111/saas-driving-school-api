import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { RequerPermissao } from '../../common/decorators/requer-permissao.decorator';
import type { AuthRequest } from '../../common/guards/jwt-auth.guard';
import { ElegibilidadeService } from './elegibilidade.service';
import type { TipoExame } from './elegibilidade.service';

class ElegibilidadeQueryDto {
  @IsIn(['TEORICO', 'PRATICO']) tipo!: TipoExame;
}

@ApiTags('Exames')
@ApiBearerAuth()
@Controller('matriculas')
export class ElegibilidadeController {
  constructor(private readonly service: ElegibilidadeService) {}

  @Get(':id/elegibilidade-exame')
  @RequerPermissao('exame:ver')
  verificar(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ElegibilidadeQueryDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.verificar(
      id,
      query.tipo,
      req.user!,
      req.concessoes?.get('exame:ver'),
    );
  }
}
