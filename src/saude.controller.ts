import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { Publico } from './common/decorators/publico.decorator';

@ApiTags('Saúde')
@Controller('saude')
export class SaudeController {
  constructor(private readonly dataSource: DataSource) {}

  @Get()
  @Publico()
  @ApiOperation({
    summary: 'Verificar disponibilidade da API e da base de dados',
  })
  async saude(): Promise<{ estado: string; baseDados: string }> {
    try {
      await this.dataSource.query('SELECT 1');
      return { estado: 'ok', baseDados: 'ok' };
    } catch {
      throw new ServiceUnavailableException({
        codigo: 'BASE_DADOS_INDISPONIVEL',
        message: 'Base de dados indisponível',
      });
    }
  }
}
