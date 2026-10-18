import { describe, expect, it } from 'vitest';

import { mockCashSessions } from './mock-cash-repository';

describe('demo cash sessions', () => {
  it('never withdraw more cash than the register had', () => {
    const sessions = mockCashSessions('business-illimani');
    expect(sessions.length).toBeGreaterThan(0);
    for (const session of sessions) expect(session.expectedAmount ?? 0).toBeGreaterThanOrEqual(0);
  });
});
