import { ValidationPipe } from '@nestjs/common';
import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { IoAdapter } from '@nestjs/platform-socket.io';
import multipart from '@fastify/multipart';
import * as path from 'path';
import { envs } from './config/envs.config';
import { validationExceptionFactory } from './common/errors/validation-exception.factory';
import {
  BRANCH_HEADER,
  BUSINESS_HEADER,
  IDEMPOTENCY_HEADER,
} from './common/tenancy/tenant-context';

export const API_PREFIX = 'v1';

/**
 * Configuración común de la app (la usan `main.ts` y las pruebas de
 * integración, así ambas se comportan igual).
 */
export async function configureApp(app: NestFastifyApplication) {
  await app.register(multipart, {
    limits: { fileSize: 5 * 1024 * 1024 },
  });

  app.setGlobalPrefix(API_PREFIX);
  // Socket.IO (`/realtime`) sobre el mismo servidor HTTP.
  app.useWebSocketAdapter(new IoAdapter(app));

  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      exceptionFactory: validationExceptionFactory,
    }),
  );

  app.enableCors({
    origin: envs.corsOrigins,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    allowedHeaders: [
      'Authorization',
      'Content-Type',
      BUSINESS_HEADER,
      BRANCH_HEADER,
      IDEMPOTENCY_HEADER,
    ],
    exposedHeaders: ['X-Correlation-Id'],
  });

  // @fastify/static (y Swagger, que lo usa) dependen de paquetes solo ESM que
  // Jest no carga; en pruebas no hacen falta.
  if (!envs.isTest) {
    await serveUploads(app);
    if (!envs.isProduction) {
      await setupSwagger(app);
    }
  }
}

async function serveUploads(app: NestFastifyApplication) {
  const { default: fastifyStatic } = await import('@fastify/static');
  await app.register(fastifyStatic, {
    root: path.resolve(process.cwd(), envs.UPLOADS_DIR),
    prefix: '/uploads/',
    decorateReply: false,
    // Imágenes públicas: la web y el POS las usan desde otros orígenes.
    setHeaders: (reply) => {
      reply.header('Access-Control-Allow-Origin', '*');
    },
  });
}

async function setupSwagger(app: NestFastifyApplication) {
  const { DocumentBuilder, SwaggerModule } = await import('@nestjs/swagger');
  const config = new DocumentBuilder()
    .setTitle('Cumavi Shop API')
    .setDescription(
      'API del POS y el catálogo en línea. Errores: `{ok:false, code, message, details}`; ' +
        'contexto de negocio en `x-business-id` y de sucursal en `x-branch-id`.',
    )
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document);
}
