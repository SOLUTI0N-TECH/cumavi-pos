import { ApiError } from '@cumavi-pos/api-client';

import { mockDelay } from '@/panel/shared/mock-delay';
import { openedToday } from '@/panel/shared/mock-time';
import {
  type Branch,
  BRANCH_CODE_PATTERN,
  type BranchDetail,
  type BranchesRepository,
  type BranchInput,
  type BranchPatch,
  type CashRegister,
  nextBranchCode,
  type OpeningHoursRange,
  openingHoursProblems,
  sortOpeningHours,
} from '../domain/branch';

// Branch ids match session/data/demo-accounts.ts, so the branch switcher and
// the permissions of each demo role line up with this data.

function splitWeek(): OpeningHoursRange[] {
  const ranges: OpeningHoursRange[] = [];
  for (const weekday of [1, 2, 3, 4, 5]) {
    ranges.push({ weekday, opens: '09:00', closes: '13:00' }, { weekday, opens: '14:30', closes: '20:00' });
  }
  ranges.push({ weekday: 6, opens: '09:00', closes: '14:00' });
  return ranges;
}

function seed(): Record<string, BranchDetail[]> {
  return {
    'business-illimani': [
      {
        id: 'branch-c1',
        name: 'Sopocachi',
        code: 'C1',
        department: 'la_paz',
        city: 'La Paz',
        zone: 'Sopocachi',
        address: 'Av. 20 de Octubre 2150',
        phone: '2412345',
        whatsapp: '76543210',
        isActive: true,
        isDefault: true,
        sellsOnline: true,
        pickupEnabled: true,
        deliveryEnabled: true,
        openingHours: splitWeek(),
        cashRegisters: [
          {
            id: 'register-c1-1',
            branchId: 'branch-c1',
            name: 'Caja 1',
            isActive: true,
            openSession: { openedAt: openedToday(8, 30), openedBy: 'Carla Mamani' },
          },
          { id: 'register-c1-2', branchId: 'branch-c1', name: 'Caja 2', isActive: true, openSession: null },
        ],
      },
      {
        id: 'branch-c2',
        name: 'Miraflores',
        code: 'C2',
        department: 'la_paz',
        city: 'La Paz',
        zone: 'Miraflores',
        address: 'Av. Busch 1420',
        phone: null,
        whatsapp: '76543212',
        isActive: true,
        isDefault: false,
        sellsOnline: true,
        pickupEnabled: true,
        deliveryEnabled: false,
        openingHours: [1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, opens: '10:00', closes: '19:00' })),
        cashRegisters: [
          {
            id: 'register-c2-1',
            branchId: 'branch-c2',
            name: 'Caja 1',
            isActive: true,
            openSession: { openedAt: openedToday(10, 5), openedBy: 'Jorge Choque' },
          },
        ],
      },
    ],
    'business-patitas': [
      {
        id: 'branch-patitas',
        name: 'Equipetrol',
        code: 'C1',
        department: 'santa_cruz',
        city: 'Santa Cruz de la Sierra',
        zone: 'Equipetrol',
        address: null,
        phone: null,
        whatsapp: '76543210',
        isActive: true,
        isDefault: true,
        sellsOnline: false,
        pickupEnabled: false,
        deliveryEnabled: false,
        openingHours: [],
        cashRegisters: [
          { id: 'register-patitas-1', branchId: 'branch-patitas', name: 'Caja 1', isActive: true, openSession: null },
        ],
      },
    ],
  };
}

let store: Record<string, BranchDetail[]> | null = null;
let counter = 0;

/** Demo branches in memory, enforcing the same rules as the API (sucursales.md §4). */
export class MockBranchesRepository implements BranchesRepository {
  constructor(
    private readonly businessId: string,
    private readonly delay: () => Promise<void> = mockDelay,
    data?: Record<string, BranchDetail[]>,
  ) {
    if (data) store = data;
  }

  async list(): Promise<Branch[]> {
    await this.delay();
    return this.branches().map(toBranch);
  }

  async get(id: string): Promise<BranchDetail> {
    await this.delay();
    return structuredClone(this.find(id));
  }

  async create(input: BranchInput): Promise<BranchDetail> {
    await this.delay();
    const branches = this.branches();
    const code = (input.code || nextBranchCode(branches.map((branch) => branch.code))).toUpperCase();
    this.assertUnique(input.name, code);
    const id = `branch-new-${(counter += 1)}`;
    const branch: BranchDetail = {
      id,
      name: input.name,
      code,
      department: input.department,
      city: input.city,
      zone: input.zone ?? null,
      address: input.address ?? null,
      phone: input.phone ?? null,
      whatsapp: input.whatsapp ?? null,
      isActive: true,
      isDefault: false,
      sellsOnline: false,
      pickupEnabled: false,
      deliveryEnabled: false,
      openingHours: [],
      // CJA-R1: every new branch starts with "Caja 1".
      cashRegisters: [{ id: `${id}-register-1`, branchId: id, name: 'Caja 1', isActive: true, openSession: null }],
    };
    branches.push(branch);
    return structuredClone(branch);
  }

  async update(id: string, patch: BranchPatch): Promise<BranchDetail> {
    await this.delay();
    const branch = this.find(id);
    const code = patch.code?.toUpperCase();
    if (code !== undefined && !BRANCH_CODE_PATTERN.test(code)) throw unprocessable('invalidBranchCode');
    this.assertUnique(patch.name, code, id);

    if (patch.isDefault === false && branch.isDefault) throw conflict('defaultBranchRequired');
    if (patch.isActive === false && branch.isActive) {
      if (branch.isDefault) throw conflict('defaultBranchRequired');
      if (this.branches().filter((other) => other.isActive).length === 1) throw conflict('lastActiveBranch');
      // SUC-R3: no open cash session (pending orders are checked from B7 on).
      if (branch.cashRegisters.some((register) => register.openSession)) throw conflict('cashSessionHasPendingWork');
    }
    if (patch.isDefault === true) {
      if (!branch.isActive && patch.isActive !== true) throw conflict('defaultBranchRequired');
      for (const other of this.branches()) other.isDefault = other.id === id;
    }
    Object.assign(branch, { ...patch, ...(code !== undefined ? { code } : {}) });
    return structuredClone(branch);
  }

  async setOpeningHours(id: string, ranges: OpeningHoursRange[]): Promise<OpeningHoursRange[]> {
    await this.delay();
    if (openingHoursProblems(ranges).size > 0) throw unprocessable('invalidOpeningHours');
    const branch = this.find(id);
    branch.openingHours = sortOpeningHours(ranges);
    return structuredClone(branch.openingHours);
  }

  async createCashRegister(branchId: string, name: string): Promise<CashRegister> {
    await this.delay();
    const branch = this.find(branchId);
    this.assertRegisterNameFree(branch, name);
    const register: CashRegister = {
      id: `${branchId}-register-${(counter += 1)}`,
      branchId,
      name: name.trim(),
      isActive: true,
      openSession: null,
    };
    branch.cashRegisters.push(register);
    return { ...register };
  }

  async updateCashRegister(
    branchId: string,
    id: string,
    patch: { name?: string; isActive?: boolean },
  ): Promise<CashRegister> {
    await this.delay();
    const branch = this.find(branchId);
    const register = branch.cashRegisters.find((candidate) => candidate.id === id);
    if (!register) throw new ApiError({ status: 404, code: 'cashRegisterNotFound', message: 'Cash register not found' });
    if (patch.name !== undefined) this.assertRegisterNameFree(branch, patch.name, id);
    // CJA-R2: a register with an open session stays active.
    if (patch.isActive === false && register.openSession) throw conflict('cashSessionHasPendingWork');
    Object.assign(register, patch.name !== undefined ? { ...patch, name: patch.name.trim() } : patch);
    return { ...register };
  }

  private branches(): BranchDetail[] {
    store ??= seed();
    store[this.businessId] ??= [];
    return store[this.businessId]!;
  }

  private find(id: string): BranchDetail {
    const branch = this.branches().find((candidate) => candidate.id === id);
    if (!branch) throw new ApiError({ status: 404, code: 'branchNotFound', message: 'Branch not found' });
    return branch;
  }

  private assertUnique(name: string | undefined, code: string | undefined, exceptId?: string): void {
    const others = this.branches().filter((branch) => branch.id !== exceptId);
    if (name !== undefined && others.some((branch) => branch.name.toLowerCase() === name.trim().toLowerCase())) {
      throw conflict('branchNameTaken');
    }
    if (code !== undefined && others.some((branch) => branch.code === code)) throw conflict('branchCodeTaken');
  }

  private assertRegisterNameFree(branch: BranchDetail, name: string, exceptId?: string): void {
    const taken = branch.cashRegisters.some(
      (register) => register.id !== exceptId && register.name.toLowerCase() === name.trim().toLowerCase(),
    );
    if (taken) throw conflict('cashRegisterNameTaken');
  }
}

/** List rows carry no schedule nor cash registers, like the API's list. */
function toBranch(detail: BranchDetail): Branch {
  return {
    id: detail.id,
    name: detail.name,
    code: detail.code,
    department: detail.department,
    city: detail.city,
    zone: detail.zone,
    address: detail.address,
    phone: detail.phone,
    whatsapp: detail.whatsapp,
    isActive: detail.isActive,
    isDefault: detail.isDefault,
    sellsOnline: detail.sellsOnline,
    pickupEnabled: detail.pickupEnabled,
    deliveryEnabled: detail.deliveryEnabled,
  };
}

function conflict(code: string): ApiError {
  return new ApiError({ status: 409, code, message: code });
}

function unprocessable(code: string): ApiError {
  return new ApiError({ status: 422, code, message: code });
}

/** Fresh demo data, for tests. */
export function demoBranches(): Record<string, BranchDetail[]> {
  return seed();
}
