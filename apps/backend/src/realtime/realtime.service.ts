import { Injectable } from '@nestjs/common';
import type { Server } from 'socket.io';

export const rooms = {
  user: (id: string) => `user:${id}`,
  business: (id: string) => `business:${id}`,
  branch: (id: string) => `branch:${id}`,
};

/** Emite eventos a las salas del socket (no falla si no hay servidor). */
@Injectable()
export class RealtimeService {
  private server: Server | null = null;

  attach(server: Server) {
    this.server = server;
  }

  toBranch(branchId: string, event: string, payload: unknown) {
    this.server?.to(rooms.branch(branchId)).emit(event, payload);
  }

  toBusiness(businessId: string, event: string, payload: unknown) {
    this.server?.to(rooms.business(businessId)).emit(event, payload);
  }

  toUsers(userIds: string[], event: string, payload: unknown) {
    if (!this.server || !userIds.length) return;
    this.server.to(userIds.map(rooms.user)).emit(event, payload);
  }

  /**
   * Cierra los sockets del usuario (suspendido o quitado, USR-R5): al
   * reconectar, `subscribe` ya no lo deja entrar al negocio.
   */
  disconnectUser(userId: string) {
    this.server?.in(rooms.user(userId)).disconnectSockets(true);
  }
}
