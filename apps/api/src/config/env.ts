import { z } from 'zod';

const secret = z
  .string()
  .min(32, 'must be at least 32 characters')
  .refine((v) => !v.startsWith('replace-with'), 'is still the placeholder. Run `pnpm env:create`');

const optional = z
  .string()
  .optional()
  .transform((v) => v || undefined);

const envSchema = z
  .object({
    // Deliberately no default: a server that forgot to set it must not fall back to development.
    NODE_ENV: z.enum(['development', 'test', 'production']),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    REDIS_URL: z.url({ protocol: /^rediss?$/ }),
    CORS_ORIGINS: z
      .string()
      .default('')
      .transform((v) =>
        v
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      )
      .pipe(z.array(z.url())),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
    JWT_ACCESS_SECRET: secret,
    CODE_PEPPER: secret,
    EMAIL_PROVIDER: z.enum(['console', 'smtp']),
    EMAIL_FROM: z.string().min(3),
    SMTP_URL: optional,
    SMS_PROVIDER: z.enum(['console', 'twilio', 'none']),
    TWILIO_ACCOUNT_SID: optional,
    TWILIO_AUTH_TOKEN: optional,
    TWILIO_FROM: optional,
  })
  .superRefine((env, ctx) => {
    const fail = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });

    if (env.NODE_ENV === 'production') {
      for (const key of ['EMAIL_PROVIDER', 'SMS_PROVIDER'] as const) {
        if (env[key] === 'console') fail(key, 'console is for development only');
      }
      if (env.CORS_ORIGINS.some((origin) => !origin.startsWith('https://'))) {
        fail('CORS_ORIGINS', 'must all use https in production');
      }
    }
    if (env.JWT_ACCESS_SECRET === env.CODE_PEPPER) {
      fail('CODE_PEPPER', 'must differ from JWT_ACCESS_SECRET');
    }
    if (env.EMAIL_PROVIDER === 'smtp' && !env.SMTP_URL) fail('SMTP_URL', 'is required for smtp');
    if (env.SMS_PROVIDER === 'twilio') {
      for (const key of ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM'] as const) {
        if (!env[key]) fail(key, 'is required for twilio');
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

export const ENV = Symbol('ENV');

export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    // Names and reasons only. The values may be secrets.
    const problems = result.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid environment:\n${problems.join('\n')}`);
  }
  return result.data;
}
