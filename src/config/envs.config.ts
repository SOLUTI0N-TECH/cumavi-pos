import * as dotenv from 'dotenv';
import * as joi from 'joi';

// Las variables ya definidas en el proceso (tests, docker) tienen prioridad.
const envFile =
  process.env.NODE_ENV === 'production' ? '.env.production' : '.env';
dotenv.config({ path: envFile, quiet: true });

interface EnvVars {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
  PUBLIC_BASE_URL: string;
  CORS_ORIGINS: string;
  DEFAULT_TIMEZONE: string;

  DB_HOST: string;
  DB_PORT: number;
  DB_NAME: string;
  DB_USERNAME: string;
  DB_PASSWORD: string;

  REDIS_HOST: string;
  REDIS_PORT: number;

  JWT_ACCESS_SECRET: string;
  JWT_ACCESS_TTL: number;
  JWT_REFRESH_TTL_DAYS: number;

  FIREBASE_PROJECT_ID?: string;
  FIREBASE_CREDENTIALS_PATH?: string;

  STORAGE_DRIVER: 'local';
  UPLOADS_DIR: string;

  DEV_AUTH_ENABLED: boolean;
  SUPERADMIN_PHONE?: string;
}

const envsSchema = joi
  .object({
    NODE_ENV: joi
      .string()
      .valid('development', 'test', 'production')
      .default('development'),
    PORT: joi.number().default(3000),
    PUBLIC_BASE_URL: joi.string().uri().required(),
    CORS_ORIGINS: joi.string().default('*'),
    DEFAULT_TIMEZONE: joi.string().default('America/La_Paz'),

    DB_HOST: joi.string().required(),
    DB_PORT: joi.number().required(),
    DB_NAME: joi.string().required(),
    DB_USERNAME: joi.string().required(),
    DB_PASSWORD: joi.string().allow('').default(''),

    REDIS_HOST: joi.string().required(),
    REDIS_PORT: joi.number().required(),

    JWT_ACCESS_SECRET: joi.string().min(32).required(),
    JWT_ACCESS_TTL: joi.number().integer().min(60).default(900),
    JWT_REFRESH_TTL_DAYS: joi.number().integer().min(1).default(60),

    FIREBASE_PROJECT_ID: joi.string().allow('').optional(),
    FIREBASE_CREDENTIALS_PATH: joi.string().allow('').optional(),

    STORAGE_DRIVER: joi.string().valid('local').default('local'),
    UPLOADS_DIR: joi.string().default('public/uploads'),

    DEV_AUTH_ENABLED: joi.boolean().default(false),
    SUPERADMIN_PHONE: joi.string().allow('').optional(),
  })
  .unknown(true);

const { error, value } = envsSchema.validate(process.env) as {
  error?: joi.ValidationError;
  value: EnvVars;
};

if (error) {
  throw new Error(`Config validation error: ${error.message}`);
}

const envVars = value;

export const envs = {
  ...envVars,
  isProduction: envVars.NODE_ENV === 'production',
  isTest: envVars.NODE_ENV === 'test',
  // El login de desarrollo nunca se habilita en producción.
  devAuthEnabled: envVars.DEV_AUTH_ENABLED && envVars.NODE_ENV !== 'production',
  corsOrigins:
    envVars.CORS_ORIGINS.trim() === '*'
      ? true
      : envVars.CORS_ORIGINS.split(',').map((origin) => origin.trim()),
};
