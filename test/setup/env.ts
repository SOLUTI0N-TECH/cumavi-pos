// Antes de cargar `envs.config.ts`: las variables del proceso ganan a `.env`.
process.env.NODE_ENV = 'test';
process.env.TZ = 'UTC';
process.env.DB_NAME = process.env.TEST_DB_NAME ?? 'cumavi_shop_test';
process.env.DEV_AUTH_ENABLED = 'true';
process.env.UPLOADS_DIR = 'test/.uploads';
