import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissoesGuard } from '../../common/guards/permissoes.guard';
import { PermissoesService } from '../acesso/permissoes.service';
import { TenantContext } from '../../common/tenant/tenant-context';

@Module({
  imports: [JwtModule.register({})],
  controllers: [AuthController],
  providers: [
    AuthService,
    PermissoesService,
    TenantContext,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissoesGuard },
  ],
  exports: [AuthService, PermissoesService],
})
export class AuthModule {}
