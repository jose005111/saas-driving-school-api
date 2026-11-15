import { Injectable, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { NextFunction, Request, Response } from 'express';
import { TenantContext } from './tenant-context';

@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  constructor(private readonly tenant: TenantContext) {}

  use(request: Request, response: Response, next: NextFunction): void {
    const received = request.header('x-request-id');
    const requestId =
      received && /^[a-zA-Z0-9_-]{1,64}$/.test(received)
        ? received
        : randomUUID();
    response.setHeader('x-request-id', requestId);
    request.headers['x-request-id'] = requestId;
    this.tenant.run({ escolaId: null, utilizadorId: '', requestId }, next);
  }
}
