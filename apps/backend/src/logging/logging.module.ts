import { Global, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { IncomingMessage, ServerResponse } from 'http';
import { envs } from '../config/envs.config';
import { CorrelationIdMiddleware } from './middlewares/correlation-id.middleware';

@Global()
@Module({
  imports: [
    LoggerModule.forRootAsync({
      useFactory: () => ({
        pinoHttp: {
          level: envs.isTest ? 'silent' : 'info',
          transport:
            !envs.isProduction && !envs.isTest
              ? { target: 'pino-pretty', options: { messageKey: 'message' } }
              : undefined,
          messageKey: 'message',
          base: { context: 'HTTP_Request', environment: envs.NODE_ENV },
          // Nunca registrar tokens ni el header de idempotencia completo.
          redact: ['req.headers.authorization', 'req.headers.cookie'],
          customProps: (
            req: IncomingMessage & { 'X-Correlation-Id'?: string },
            res: ServerResponse & { customError?: unknown },
          ) => ({
            correlationId: req['X-Correlation-Id'] ?? 'N/A',
            ...(res.customError ? { errorDetails: res.customError } : {}),
          }),
        },
      }),
    }),
  ],
})
export class LoggingModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(CorrelationIdMiddleware).forRoutes('*path');
  }
}
