import 'dotenv/config';
import path from 'node:path';

export type EmailProviderType = 'console' | 'smtp' | 'resend';

export interface AppConfig {
  nodeEnv: string;
  port: number;
  appUrl: string;
  apiPublicUrl: string;
  jwtSecret: string;
  databasePath: string;
  workerEnabled: boolean;
  workerCron: string;
  reviewInitialDelayDays: 1 | 2;
  emailProvider: EmailProviderType;
  emailFromName: string;
  emailFromAddress: string;
  smtp: {
    host: string;
    port: number;
    secure: boolean;
    user: string;
    pass: string;
  };
  resendApiKey: string;
}

const DEFAULT_DEV_SECRET = 'relancepro-dev-secret-do-not-use-in-production';

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = env.NODE_ENV || 'development';
  const jwtSecret = env.JWT_SECRET || DEFAULT_DEV_SECRET;

  if (
    nodeEnv === 'production' &&
    (!env.JWT_SECRET ||
      env.JWT_SECRET.length < 24 ||
      env.JWT_SECRET.includes('change-me'))
  ) {
    throw new Error(
      'JWT_SECRET doit être défini (minimum 24 caractères) en environnement de production.'
    );
  }

  const rawProvider = (env.EMAIL_PROVIDER || 'console').toLowerCase();
  const emailProvider: EmailProviderType =
    rawProvider === 'smtp' || rawProvider === 'resend' ? rawProvider : 'console';

  const rawDelay = Number(env.REVIEW_INITIAL_DELAY_DAYS || '1');
  const reviewInitialDelayDays: 1 | 2 = rawDelay === 2 ? 2 : 1;

  const port = Number(env.PORT || '3001');
  const appUrl = (env.APP_URL || 'http://localhost:5173').replace(/\/+$/, '');
  const apiPublicUrl = (
    env.API_PUBLIC_URL || `http://localhost:${port}`
  ).replace(/\/+$/, '');

  const databasePath = env.DATABASE_PATH
    ? path.resolve(env.DATABASE_PATH)
    : path.resolve(process.cwd(), 'data', 'relancepro.sqlite');

  return {
    nodeEnv,
    port,
    appUrl,
    apiPublicUrl,
    jwtSecret,
    databasePath,
    workerEnabled: env.WORKER_ENABLED !== 'false',
    workerCron: env.WORKER_CRON || '*/15 * * * *',
    reviewInitialDelayDays,
    emailProvider,
    emailFromName: env.EMAIL_FROM_NAME || 'RelancePro',
    emailFromAddress: env.EMAIL_FROM_ADDRESS || 'no-reply@relancepro.local',
    smtp: {
      host: env.SMTP_HOST || '',
      port: Number(env.SMTP_PORT || '587'),
      secure: env.SMTP_SECURE === 'true',
      user: env.SMTP_USER || '',
      pass: env.SMTP_PASS || '',
    },
    resendApiKey: env.RESEND_API_KEY || '',
  };
}
