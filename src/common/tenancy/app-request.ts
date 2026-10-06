import type { FastifyRequest } from 'fastify';
import type { BufferedFile } from '../interceptors/fastify-multipart.interceptor';
import type { AuthUser, TenantContext } from './tenant-context';

/** Request de Fastify con lo que agregan los guards e interceptores. */
export interface AppRequest extends FastifyRequest {
  user?: AuthUser;
  tenant?: TenantContext;
  incomingFile?: BufferedFile;
}
