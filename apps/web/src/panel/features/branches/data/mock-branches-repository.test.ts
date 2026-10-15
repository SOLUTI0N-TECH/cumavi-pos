import { describe, expect, it } from 'vitest';

import { demoBranches, MockBranchesRepository } from './mock-branches-repository';

const noDelay = async () => {};
const repository = () => new MockBranchesRepository('business-illimani', noDelay, demoBranches());

describe('MockBranchesRepository', () => {
  it('creates a branch with the next code and "Caja 1" (SUC-R2, CJA-R1)', async () => {
    const branches = repository();
    const created = await branches.create({ name: 'El Alto', department: 'la_paz', city: 'El Alto' });
    expect(created.code).toBe('C3');
    expect(created.cashRegisters.map((register) => register.name)).toEqual(['Caja 1']);
    await expect(branches.create({ name: 'el alto', department: 'la_paz', city: 'El Alto' })).rejects.toMatchObject({
      code: 'branchNameTaken',
    });
  });

  it('keeps one default and at least one active branch (SUC-R1)', async () => {
    const branches = repository();
    await expect(branches.update('branch-c1', { isActive: false })).rejects.toMatchObject({
      code: 'defaultBranchRequired',
    });
    await branches.update('branch-c2', { isDefault: true });
    const [c1, c2] = await branches.list();
    expect([c1!.isDefault, c2!.isDefault]).toEqual([false, true]);
  });

  it('does not deactivate a branch or register with an open cash session (SUC-R3, CJA-R2)', async () => {
    const branches = repository();
    await branches.update('branch-c2', { isDefault: true });
    await expect(branches.update('branch-c1', { isActive: false })).rejects.toMatchObject({
      code: 'cashSessionHasPendingWork',
    });
    await expect(branches.updateCashRegister('branch-c1', 'register-c1-1', { isActive: false })).rejects.toMatchObject({
      code: 'cashSessionHasPendingWork',
    });
    const register = await branches.updateCashRegister('branch-c1', 'register-c1-2', { isActive: false });
    expect(register.isActive).toBe(false);
  });

  it('rejects overlapping hours and duplicate register names', async () => {
    const branches = repository();
    await expect(
      branches.setOpeningHours('branch-c2', [
        { weekday: 1, opens: '09:00', closes: '13:00' },
        { weekday: 1, opens: '12:00', closes: '18:00' },
      ]),
    ).rejects.toMatchObject({ code: 'invalidOpeningHours' });
    await expect(branches.createCashRegister('branch-c1', 'caja 2')).rejects.toMatchObject({
      code: 'cashRegisterNameTaken',
    });
  });
});
