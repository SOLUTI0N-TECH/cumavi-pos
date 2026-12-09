import { nextCostCents } from './cost.service';

describe('nextCostCents', () => {
  const received = { quantity: 10, unitCostCents: 2000 };

  it('last: the new cost replaces the current one', () => {
    expect(
      nextCostCents('last', { costCents: 1000, stock: 10 }, received),
    ).toBe(2000);
  });

  it('average: 10 at Bs 10 plus 10 at Bs 20 is Bs 15', () => {
    expect(
      nextCostCents('average', { costCents: 1000, stock: 10 }, received),
    ).toBe(1500);
  });

  it('average without stock takes the new cost', () => {
    expect(
      nextCostCents('average', { costCents: 1000, stock: 0 }, received),
    ).toBe(2000);
  });

  it('average rounds to cents', () => {
    expect(
      nextCostCents(
        'average',
        { costCents: 1000, stock: 2 },
        { quantity: 1, unitCostCents: 1001 },
      ),
    ).toBe(1000);
  });

  it('manual keeps the current cost', () => {
    expect(
      nextCostCents('manual', { costCents: 1000, stock: 10 }, received),
    ).toBe(1000);
  });
});
