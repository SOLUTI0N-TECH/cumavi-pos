import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  Type,
  mixin,
} from '@nestjs/common';
import { FastifyRequest } from 'fastify';

/** Archivo leído del form-data, en memoria. */
export interface BufferedFile {
  filename: string;
  mimetype: string;
  buffer: Buffer;
  truncated: boolean;
}

interface MultipartOptions {
  fileSize?: number;
}

/**
 * Lee un form-data: los campos de texto van a `req.body` y el archivo (el
 * último) a `req.incomingFile` como Buffer. Si supera el límite queda
 * `truncated: true` y el servicio de archivos lo rechaza.
 */
export function FastifyMultipartInterceptor(
  options: MultipartOptions = {},
): Type<NestInterceptor> {
  @Injectable()
  class MixinInterceptor implements NestInterceptor {
    async intercept(context: ExecutionContext, next: CallHandler) {
      const req = context.switchToHttp().getRequest<FastifyRequest>();

      if (req.isMultipart()) {
        const limitBytes = options.fileSize || 5 * 1024 * 1024;
        const body: Record<string, unknown> = {};
        let fileData: BufferedFile | undefined = undefined;

        for await (const part of req.parts({
          limits: { fileSize: limitBytes },
        })) {
          if (part.type === 'file') {
            const buffer = await part.toBuffer();
            fileData = {
              filename: part.filename,
              mimetype: part.mimetype,
              buffer,
              truncated: part.file.truncated,
            };
          } else {
            body[part.fieldname] = part.value;
          }
        }

        req.body = body;
        (req as FastifyRequest & { incomingFile?: BufferedFile }).incomingFile =
          fileData;
      }

      return next.handle();
    }
  }

  return mixin(MixinInterceptor);
}
