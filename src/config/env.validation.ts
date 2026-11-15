import { z } from 'zod';

const schema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'production', 'test'])
      .default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    API_PREFIX: z.string().default('api/v1'),
    CORS_ORIGINS: z.string().default('http://localhost:5173'),
    DATABASE_URL: z.string().optional(),
    DATABASE_SSL: z.enum(['true', 'false']).default('false'),
    DB_HOST: z.string().optional(),
    DB_PORT: z.coerce.number().optional(),
    DB_USERNAME: z.string().optional(),
    DB_PASSWORD: z.string().optional(),
    DB_NAME: z.string().optional(),
    JWT_ACCESS_SECRET: z.string().min(32),
    JWT_ACCESS_TTL: z.string().default('15m'),
    REFRESH_TTL_DAYS: z.coerce.number().int().positive().default(14),
    COOKIE_SECURE: z.enum(['true', 'false']).default('false'),
    STORAGE_ENDPOINT: z.string().optional(),
    STORAGE_REGION: z.string().default('auto'),
    STORAGE_BUCKET: z.string().default('escola-conducao'),
    STORAGE_ACCESS_KEY: z.string().optional(),
    STORAGE_SECRET_KEY: z.string().optional(),
    STORAGE_FORCE_PATH_STYLE: z.enum(['true', 'false']).default('true'),
    STORAGE_LOCAL_DIR: z.string().optional(),
    ANEXO_MAX_MB: z.coerce.number().positive().default(5),
    PLATAFORMA_ADMIN_EMAIL: z.string().optional(),
    PLATAFORMA_ADMIN_SENHA: z.string().optional(),
    THROTTLE_LOGIN_LIMIT: z.coerce.number().int().positive().default(5),
  })
  .superRefine((value, context) => {
    if (
      !value.DATABASE_URL &&
      !(
        value.DB_HOST &&
        value.DB_USERNAME &&
        value.DB_PASSWORD &&
        value.DB_NAME
      )
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Defina DATABASE_URL ou as variáveis DB_*',
        path: ['DATABASE_URL'],
      });
    }
  });

export function validateEnv(raw: Record<string, unknown>) {
  const result = schema.safeParse(raw);
  if (!result.success)
    throw new Error(
      'Configuração inválida: ' +
        result.error.issues
          .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
          .join('; '),
    );
  return result.data;
}
