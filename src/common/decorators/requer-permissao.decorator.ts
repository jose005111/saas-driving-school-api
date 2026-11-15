import { SetMetadata } from '@nestjs/common';
export const RequerPermissao = (...codigos: string[]) =>
  SetMetadata('permissoes', codigos);
