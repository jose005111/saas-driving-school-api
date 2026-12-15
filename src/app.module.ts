import {
  MiddlewareConsumer,
  Module,
  NestModule,
  RequestMethod,
} from '@nestjs/common';
import { ConfigModule, ConfigType } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LoggerModule } from 'nestjs-pino';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { ClsModule } from 'nestjs-cls';
import { AuthModule } from './modules/auth/auth.module';
import { PlataformaModule } from './modules/plataforma/plataforma.module';
import { AcessoModule } from './modules/acesso/acesso.module';
import { EscolasModule } from './modules/escolas/escolas.module';
import { FormacaoModule } from './modules/formacao/formacao.module';
import { PessoalModule } from './modules/pessoal/pessoal.module';
import { FrotaModule } from './modules/frota/frota.module';
import { AnexosModule } from './modules/anexos/anexos.module';
import { EstudantesModule } from './modules/estudantes/estudantes.module';
import { MatriculasModule } from './modules/matriculas/matriculas.module';
import { TurmasModule } from './modules/turmas/turmas.module';
import { AulasModule } from './modules/aulas/aulas.module';
import { ExamesModule } from './modules/exames/exames.module';
import { FinanceiroModule } from './modules/financeiro/financeiro.module';
import { FotosModule } from './modules/media/fotos.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { NotificacoesModule } from './modules/notificacoes/notificacoes.module';
import { DocumentosModule } from './modules/documentos/documentos.module';
import { RelatoriosModule } from './modules/relatorios/relatorios.module';
import { StorageModule } from './infra/storage/storage.module';
import { randomUUID } from 'node:crypto';
import {
  appConfig,
  databaseConfig,
  storageConfig,
  validateEnv,
} from './config';
import { SaudeController } from './saude.controller';
import { TenantContext } from './common/tenant/tenant-context';
import { RequestContextMiddleware } from './common/tenant/request-context.middleware';
@Module({
  imports: [
    ClsModule.forRoot({ global: true }),
    AuthModule,
    PlataformaModule,
    AcessoModule,
    EscolasModule,
    FormacaoModule,
    PessoalModule,
    FrotaModule,
    AnexosModule,
    EstudantesModule,
    MatriculasModule,
    TurmasModule,
    AulasModule,
    ExamesModule,
    FinanceiroModule,
    FotosModule,
    DashboardModule,
    NotificacoesModule,
    DocumentosModule,
    RelatoriosModule,
    StorageModule,
    LoggerModule.forRoot({
      pinoHttp: {
        level: process.env.NODE_ENV === 'test' ? 'silent' : 'info',
        genReqId: (req) => {
          const received = req.headers['x-request-id'];
          const requestId =
            typeof received === 'string' &&
            /^[a-zA-Z0-9_-]{1,64}$/.test(received)
              ? received
              : randomUUID();
          req.headers['x-request-id'] = requestId;
          return requestId;
        },
        customProps: (req) => ({ requestId: req.id }),
        redact: {
          paths: [
            'req.headers.authorization',
            'req.headers.cookie',
            'req.body.senha',
            'res.headers.set-cookie',
          ],
          censor: '[REDACTED]',
        },
      },
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.dev', '.env'],
      load: [appConfig, databaseConfig, storageConfig],
      validate: validateEnv,
      cache: true,
    }),
    TypeOrmModule.forRootAsync({
      inject: [databaseConfig.KEY],
      useFactory: (db: ConfigType<typeof databaseConfig>) => ({
        ...db,
        entities: [
          __dirname + '/modules/**/*.entity.{js,ts}',
          __dirname + '/modules/**/*.view.{js,ts}',
        ],
        autoLoadEntities: false,
      }),
    }),
  ],
  controllers: [SaudeController],
  providers: [
    TenantContext,
    RequestContextMiddleware,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(RequestContextMiddleware)
      .forRoutes({ path: '{*path}', method: RequestMethod.ALL });
  }
}
