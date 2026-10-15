import { describe, expect, it } from 'vitest';

import { branchSchema, formToBranchInput, nextBranchCode, openingHoursProblems, sortOpeningHours } from './branch';

describe('openingHoursProblems (SUC-R5)', () => {
  it('accepts split days and rejects ranges that close before opening', () => {
    const problems = openingHoursProblems([
      { weekday: 1, opens: '09:00', closes: '13:00' },
      { weekday: 1, opens: '14:30', closes: '20:00' },
      { weekday: 2, opens: '18:00', closes: '09:00' },
    ]);
    expect([...problems]).toEqual([[2, 'closesBeforeOpens']]);
  });

  it('finds overlapping ranges of the same day and bad times', () => {
    const problems = openingHoursProblems([
      { weekday: 3, opens: '14:00', closes: '18:00' },
      { weekday: 3, opens: '09:00', closes: '14:30' },
      { weekday: 4, opens: '25:00', closes: '26:00' },
    ]);
    expect(problems.get(0)).toBe('overlap');
    expect(problems.get(2)).toBe('invalidTime');
    expect(problems.has(1)).toBe(false);
  });

  it('sorts the schedule by day and time', () => {
    expect(
      sortOpeningHours([
        { weekday: 2, opens: '09:00', closes: '12:00' },
        { weekday: 1, opens: '15:00', closes: '19:00' },
        { weekday: 1, opens: '08:00', closes: '12:00' },
      ]).map((range) => `${range.weekday} ${range.opens}`),
    ).toEqual(['1 08:00', '1 15:00', '2 09:00']);
  });
});

describe('nextBranchCode (SUC-R2)', () => {
  it('takes the first free C number', () => {
    expect(nextBranchCode([])).toBe('C1');
    expect(nextBranchCode(['C1', 'c2', 'NORTE'])).toBe('C3');
    expect(nextBranchCode(['C2'])).toBe('C1');
  });
});

describe('branchSchema', () => {
  const valid = {
    name: 'Miraflores',
    code: 'c2',
    department: 'la_paz',
    city: 'La Paz',
    zone: '',
    address: '',
    phone: '',
    whatsapp: '7654 3210',
  };

  it('normalizes the code and the phones for the API', () => {
    const parsed = branchSchema.parse(valid);
    expect(formToBranchInput(parsed)).toMatchObject({ code: 'C2', zone: null, whatsapp: '76543210' });
  });

  it('reports invalid fields with the backend-style codes', () => {
    const result = branchSchema.safeParse({ ...valid, name: 'M', code: 'TOO-LONG', whatsapp: '2222222' });
    expect(result.success).toBe(false);
    const messages = result.error!.issues.map((issue) => issue.message);
    expect(messages).toEqual(['branchNameTooShort', 'invalidBranchCode', 'invalidMobileNumber']);
  });
});
