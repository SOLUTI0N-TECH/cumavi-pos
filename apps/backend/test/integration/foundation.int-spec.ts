import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { randomUUID } from 'crypto';
import { AppError } from '../../src/common/errors/app-error';
import { IdempotencyService } from '../../src/common/idempotency/idempotency.service';
import {
  DocumentSequenceService,
  formatDocumentNumber,
} from '../../src/common/sequences/document-sequence.service';
import { createTestApp } from '../setup/test-app';

describe('Foundation (B0)', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('health and envelope', () => {
    it('GET /v1/health answers inside the envelope', async () => {
      const res = await app.inject({ method: 'GET', url: '/v1/health' });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({
        ok: true,
        data: { status: 'ok', database: 'ok' },
      });
    });

    it('unknown routes return a coded error', async () => {
      const res = await app.inject({ method: 'GET', url: '/v1/nope' });
      expect(res.statusCode).toBe(404);
      expect(res.json()).toMatchObject({ ok: false, code: 'notFound' });
    });
  });

  describe('DocumentSequenceService', () => {
    it('hands out gap-free, unique numbers under concurrency', async () => {
      const sequences = app.get(DocumentSequenceService);
      const businessId = randomUUID();
      const branchId = randomUUID();

      const values = await Promise.all(
        Array.from({ length: 50 }, () =>
          sequences.next(businessId, 'sale', branchId),
        ),
      );

      expect([...values].sort((a, b) => a - b)).toEqual(
        Array.from({ length: 50 }, (_, i) => i + 1),
      );
    });

    it('starts each scope at its own start value', async () => {
      const sequences = app.get(DocumentSequenceService);
      const businessId = randomUUID();
      expect(await sequences.next(businessId, 'order', businessId, 1001)).toBe(
        1001,
      );
      expect(await sequences.next(businessId, 'order', businessId, 1001)).toBe(
        1002,
      );
      expect(
        await sequences.next(businessId, 'purchase_order', businessId),
      ).toBe(1);
    });

    it('formats display numbers', () => {
      expect(formatDocumentNumber('sale', 19)).toBe('#0019');
      expect(formatDocumentNumber('sale', 19, 'C2')).toBe('C2-0019');
      expect(formatDocumentNumber('sale_return', 1)).toBe('D-0001');
      expect(formatDocumentNumber('purchase_order', 42)).toBe('OC-0042');
    });
  });

  describe('IdempotencyService', () => {
    const request = (key: string | undefined, body: unknown) => ({
      userId: randomUUID(),
      key,
      method: 'POST',
      path: '/v1/test',
      body,
    });

    it('runs the handler once and replays the stored response', async () => {
      const idempotency = app.get(IdempotencyService);
      const req = request(randomUUID(), { amount: 10 });
      const handler = jest.fn(async () => ({ id: randomUUID(), amount: 10 }));

      const first = await idempotency.run(req, handler);
      const second = await idempotency.run(req, handler);

      expect(handler).toHaveBeenCalledTimes(1);
      expect(second).toEqual(first);
    });

    it('rejects the same key with a different body', async () => {
      const idempotency = app.get(IdempotencyService);
      const req = request(randomUUID(), { amount: 10 });
      await idempotency.run(req, async () => ({ ok: true }));

      await expect(
        idempotency.run({ ...req, body: { amount: 11 } }, async () => ({
          ok: true,
        })),
      ).rejects.toMatchObject({ code: 'idempotencyKeyReused' });
    });

    it('does not keep the key when the handler fails', async () => {
      const idempotency = app.get(IdempotencyService);
      const req = request(randomUUID(), { amount: 10 });

      await expect(
        idempotency.run(req, async () => {
          throw new AppError('conflict', 409);
        }),
      ).rejects.toBeInstanceOf(AppError);

      const retried = await idempotency.run(req, async () => ({
        retried: true,
      }));
      expect(retried).toEqual({ retried: true });
    });

    it('runs every time without a key', async () => {
      const idempotency = app.get(IdempotencyService);
      const handler = jest.fn(async () => 1);
      await idempotency.run(request(undefined, {}), handler);
      await idempotency.run(request(undefined, {}), handler);
      expect(handler).toHaveBeenCalledTimes(2);
    });
  });
});
