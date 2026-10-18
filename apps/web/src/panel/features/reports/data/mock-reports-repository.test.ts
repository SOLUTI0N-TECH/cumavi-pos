import { beforeEach, describe, expect, it } from 'vitest';

import { resetMockCatalog } from '@/panel/features/catalog/data/mock-catalog-repository';
import { resetMockInventory } from '@/panel/features/inventory/data/mock-inventory-repository';
import { resetMockPurchases } from '@/panel/features/purchases/data/demo-purchases';
import { mockSalesState } from '@/panel/features/sales/data/demo-sales';
import { summaryOf } from '@/panel/features/sales/domain/sale';
import { boliviaDate, boliviaToday } from '@/panel/shared/dates';
import { rangeOf } from '../domain/report';
import { MockReportsRepository } from './mock-reports-repository';

const BUSINESS = 'business-illimani';
const noDelay = async () => {};
const reports = (financial = true) => new MockReportsRepository(BUSINESS, financial, noDelay);

beforeEach(() => {
  resetMockCatalog(BUSINESS);
  resetMockInventory(BUSINESS);
  resetMockPurchases(BUSINESS);
});

describe('MockReportsRepository', () => {
  it('agrees with the sales history on the same days', async () => {
    const range = rangeOf('7d', boliviaToday());
    const report = await reports().sales(range, 'day');
    const sold = mockSalesState(BUSINESS).filter((sale) => {
      const day = boliviaDate(sale.soldAt);
      return day >= range.from && day <= range.to;
    });
    expect(report.totals.count).toBe(summaryOf(sold).count);
    expect(report.series).toHaveLength(7);
    const seriesNet = report.series.reduce((sum, item) => sum + Math.round(item.net * 100), 0) / 100;
    expect(seriesNet).toBeCloseTo(report.totals.net, 2);
    const methods = report.byMethod.reduce((sum, item) => sum + Math.round(item.amount * 100), 0) / 100;
    expect(methods).toBeCloseTo(report.totals.net, 2);
  });

  it('hides costs from the product report without report.financial (REP-R3)', async () => {
    const range = rangeOf('30d', boliviaToday());
    const [withCost] = await reports(true).products(range, 'net');
    const [without] = await reports(false).products(range, 'net');
    expect(withCost).toHaveProperty('margin');
    expect(without).not.toHaveProperty('margin');
  });

  it('values the stock of every branch and ages the demo payables', async () => {
    const inventory = await reports().inventory();
    expect(inventory.byBranch.map((item) => item.branchId).sort()).toEqual(['branch-c1', 'branch-c2']);
    expect(inventory.totals.units).toBe(inventory.byBranch.reduce((sum, item) => sum + item.units, 0));
    const aging = await reports().payables();
    expect(aging.totals.total).toBeGreaterThan(0);
    expect(aging.totals.days1to30).toBeGreaterThan(0);
  });
});
