import type { ApiClient } from '@cumavi-pos/api-client';

import type {
  Branch,
  BranchDetail,
  BranchesRepository,
  BranchInput,
  BranchPatch,
  CashRegister,
  OpeningHoursRange,
} from '../domain/branch';

/** `/v1/branches*` and `/v1/cash-registers/{id}` (B1, done). */
export class HttpBranchesRepository implements BranchesRepository {
  /** `api` already sends the business (`withContext`). */
  constructor(private readonly api: ApiClient) {}

  list(): Promise<Branch[]> {
    return this.api.get<Branch[]>('/branches');
  }

  get(id: string): Promise<BranchDetail> {
    return this.api.get<BranchDetail>(`/branches/${encodeURIComponent(id)}`);
  }

  create(input: BranchInput): Promise<BranchDetail> {
    return this.api.post<BranchDetail>('/branches', input);
  }

  update(id: string, patch: BranchPatch): Promise<BranchDetail> {
    return this.api.patch<BranchDetail>(`/branches/${encodeURIComponent(id)}`, patch);
  }

  setOpeningHours(id: string, ranges: OpeningHoursRange[]): Promise<OpeningHoursRange[]> {
    return this.api.put<OpeningHoursRange[]>(`/branches/${encodeURIComponent(id)}/opening-hours`, {
      openingHours: ranges,
    });
  }

  createCashRegister(branchId: string, name: string): Promise<CashRegister> {
    return this.api.post<CashRegister>(
      `/branches/${encodeURIComponent(branchId)}/cash-registers`,
      { name },
      { context: { branchId } },
    );
  }

  updateCashRegister(
    branchId: string,
    id: string,
    patch: { name?: string; isActive?: boolean },
  ): Promise<CashRegister> {
    return this.api.patch<CashRegister>(`/cash-registers/${encodeURIComponent(id)}`, patch, {
      context: { branchId },
    });
  }
}
