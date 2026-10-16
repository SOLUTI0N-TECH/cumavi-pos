import type { ApiClient } from '@cumavi-pos/api-client';

import type {
  CashMovement,
  CashRepository,
  CashSession,
  CashSessionPage,
  CashSessionQuery,
  CashSummary,
} from '../domain/cash';

/** `/v1/cash-sessions*` (B4), with the branch the client carries. */
export class HttpCashRepository implements CashRepository {
  constructor(private readonly api: ApiClient) {}

  listSessions({ status, registerId, from, to, withDifference, cursor, limit }: CashSessionQuery): Promise<CashSessionPage> {
    return this.api.get<CashSessionPage>('/cash-sessions', {
      query: { status, registerId, from, to, withDifference, cursor, limit },
    });
  }

  async listOpen(): Promise<CashSession[]> {
    const { items } = await this.listSessions({ status: 'open', limit: 50 });
    // An open session's totals live in /summary (CAJ-R4), one per register.
    return Promise.all(
      items.map(async (session) => {
        const summary = await this.api.get<CashSummary>(`/cash-sessions/${encodeURIComponent(session.id)}/summary`);
        return { ...session, summary, expectedAmount: summary.expectedAmount ?? null };
      }),
    );
  }

  getSession(id: string): Promise<CashSession> {
    return this.api.get<CashSession>(`/cash-sessions/${encodeURIComponent(id)}`);
  }

  listMovements(sessionId: string): Promise<CashMovement[]> {
    return this.api.get<CashMovement[]>(`/cash-sessions/${encodeURIComponent(sessionId)}/movements`);
  }
}
