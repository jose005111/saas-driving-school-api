import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { createHash } from 'node:crypto';
import type { Request, Response } from 'express';
import { Publico } from '../../common/decorators/publico.decorator';
import type { AuthRequest } from '../../common/guards/jwt-auth.guard';
import { AlterarSenhaDto, LoginDto } from './dto/auth.dto';
import { AuthService } from './auth.service';

@ApiTags('Autenticação')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}
  private cookie(req: Request): string | undefined {
    const item = req.headers.cookie
      ?.split(';')
      .map((x) => x.trim())
      .find((x) => x.startsWith('rt='));
    return item?.slice(3);
  }
  private cookieOptions() {
    return {
      httpOnly: true,
      secure:
        process.env.NODE_ENV === 'production' ||
        process.env.COOKIE_SECURE === 'true',
      sameSite: 'lax' as const,
      path: `/${process.env.API_PREFIX ?? 'api/v1'}/auth`,
      maxAge: 14 * 24 * 60 * 60 * 1000,
    };
  }
  @Post('login')
  @Publico()
  @HttpCode(200)
  @Throttle({
    default: {
      limit: 5,
      ttl: 60_000,
      getTracker: (req: Record<string, unknown>) => {
        const body = req.body as { email?: unknown } | undefined;
        const email =
          typeof body?.email === 'string'
            ? body.email.trim().toLowerCase()
            : '';
        const digest = createHash('sha256').update(email).digest('hex');
        return `${typeof req.ip === 'string' ? req.ip : 'unknown'}:${digest}`;
      },
    },
  })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.login(
      dto.email,
      dto.senha,
      req.ip ?? null,
      req.get('user-agent') ?? null,
    );
    res.cookie('rt', result.refreshToken, this.cookieOptions());
    return { accessToken: result.accessToken };
  }
  @Post('refresh')
  @Publico()
  @HttpCode(200)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.refresh(
      this.cookie(req),
      req.ip ?? null,
      req.get('user-agent') ?? null,
    );
    res.cookie('rt', result.refreshToken, this.cookieOptions());
    return { accessToken: result.accessToken };
  }
  @Post('logout')
  @ApiBearerAuth()
  @HttpCode(200)
  async logout(
    @Req() req: AuthRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.auth.logout(this.cookie(req), req.user!);
    res.clearCookie('rt', this.cookieOptions());
    return { estado: 'ok' };
  }
  @Get('me')
  @ApiBearerAuth()
  me(@Req() req: AuthRequest) {
    return this.auth.me(req.user!);
  }
  @Post('alterar-senha')
  @ApiBearerAuth()
  @HttpCode(200)
  async alterarSenha(@Req() req: AuthRequest, @Body() dto: AlterarSenhaDto) {
    await this.auth.alterarSenha(req.user!, dto.senhaAtual, dto.novaSenha);
    return { estado: 'ok' };
  }
}
