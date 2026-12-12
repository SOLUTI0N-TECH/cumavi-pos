import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { envs } from '../config/envs.config';
import { canAccessBranch } from '../common/tenancy/tenant-context';
import type { AccessTokenPayload } from '../auth/token.service';
import { TenantContextService } from '../team/tenant-context.service';
import { UsersService } from '../users/users.service';
import { RealtimeService, rooms } from './realtime.service';

interface SocketData {
  userId?: string;
  /**
   * La verificación del token que empieza `handleConnection`. El cliente
   * recibe `connect` antes de que termine, así que `subscribe` la espera.
   */
  authenticated?: Promise<boolean>;
}

/**
 * Socket.IO en `/realtime` (archivos-y-notificaciones.md). El cliente se
 * conecta con `auth: {token}` (access token) y luego pide entrar al negocio y
 * la sucursal activos con `subscribe`; el servidor valida la membresía.
 */
@WebSocketGateway({
  namespace: '/realtime',
  cors: { origin: envs.corsOrigins },
})
export class RealtimeGateway implements OnGatewayConnection {
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server: Server;

  constructor(
    private readonly jwt: JwtService,
    private readonly users: UsersService,
    private readonly tenants: TenantContextService,
    private readonly realtime: RealtimeService,
  ) {}

  afterInit(server: Server) {
    this.realtime.attach(server);
  }

  handleConnection(client: Socket): Promise<boolean> {
    // Se guarda antes del primer `await`: ningún mensaje del cliente llega
    // antes de que corra esta parte síncrona.
    const authenticated = this.authenticate(client);
    (client.data as SocketData).authenticated = authenticated;
    return authenticated;
  }

  private async authenticate(client: Socket): Promise<boolean> {
    const token =
      (client.handshake.auth?.token as string | undefined) ??
      (client.handshake.query?.token as string | undefined);
    try {
      const payload = await this.jwt.verifyAsync<
        AccessTokenPayload & { iat: number }
      >(token ?? '');
      const state = await this.users.authState(payload.sub);
      if (!state?.is_active) throw new Error('inactive');
      (client.data as SocketData).userId = payload.sub;
      await client.join(rooms.user(payload.sub));
      return true;
    } catch {
      client.emit('error', { code: 'unauthenticated' });
      client.disconnect(true);
      return false;
    }
  }

  /** `{businessId, branchId?}` → salas del negocio y de la sucursal. */
  @SubscribeMessage('subscribe')
  async subscribe(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { businessId?: string; branchId?: string },
  ) {
    const data = client.data as SocketData;
    await data.authenticated;
    const { userId } = data;
    if (!userId || !body?.businessId) {
      return { ok: false, code: 'unauthenticated' };
    }
    try {
      const ctx = await this.tenants.resolve(userId, body.businessId);
      // Sale de las salas de otro negocio o sucursal anterior.
      for (const room of client.rooms) {
        if (room.startsWith('business:') || room.startsWith('branch:')) {
          await client.leave(room);
        }
      }
      await client.join(rooms.business(ctx.businessId));
      if (body.branchId && canAccessBranch(ctx, body.branchId)) {
        await client.join(rooms.branch(body.branchId));
      }
      return { ok: true };
    } catch (error) {
      this.logger.debug(`subscribe rejected: ${(error as Error).message}`);
      return { ok: false, code: 'notAMember' };
    }
  }
}
