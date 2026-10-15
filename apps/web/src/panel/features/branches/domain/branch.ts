import { type Department, DEPARTMENTS } from '@cumavi-pos/api-client';
import { z } from 'zod';

import { isValidMobile, normalizePhone } from '@/features/ordering/domain/bolivian-phone';

// `/v1/branches*` and `/v1/cash-registers/{id}` (docs/modulos/sucursales.md §7).

/** One opening range; a day can have several (09:00–13:00 and 14:30–20:00). */
export interface OpeningHoursRange {
  /** ISO weekday: 1 = Monday … 7 = Sunday. */
  weekday: number;
  /** `HH:mm`, 24 h. */
  opens: string;
  closes: string;
}

export interface CashRegister {
  id: string;
  branchId: string;
  name: string;
  isActive: boolean;
  /** Open cash session, if any: such a register cannot be deactivated (CJA-R2). */
  openSession: { openedAt: string; openedBy: string } | null;
}

export interface Branch {
  id: string;
  name: string;
  /** Short code, unique in the business (`C1`), used in sale numbers. */
  code: string;
  department: Department;
  city: string;
  zone: string | null;
  address: string | null;
  phone: string | null;
  whatsapp: string | null;
  isActive: boolean;
  isDefault: boolean;
  sellsOnline: boolean;
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
}

export interface BranchDetail extends Branch {
  openingHours: OpeningHoursRange[];
  cashRegisters: CashRegister[];
}

export interface BranchInput {
  name: string;
  code?: string;
  department: Department;
  city: string;
  zone?: string | null;
  address?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
}

export type BranchPatch = Partial<
  BranchInput & Pick<Branch, 'isActive' | 'isDefault' | 'sellsOnline' | 'pickupEnabled' | 'deliveryEnabled'>
>;

export interface BranchesRepository {
  /** Branches the member may see (all of them with `branch.manage`). */
  list(): Promise<Branch[]>;
  get(id: string): Promise<BranchDetail>;
  /** Creates the branch with "Caja 1" (CJA-R1) and returns it. */
  create(input: BranchInput): Promise<BranchDetail>;
  update(id: string, patch: BranchPatch): Promise<BranchDetail>;
  /** Replaces the whole weekly schedule. */
  setOpeningHours(id: string, ranges: OpeningHoursRange[]): Promise<OpeningHoursRange[]>;
  createCashRegister(branchId: string, name: string): Promise<CashRegister>;
  /** Cash registers are branch-scoped (`cash_register.manage`): the call carries that branch. */
  updateCashRegister(
    branchId: string,
    id: string,
    patch: { name?: string; isActive?: boolean },
  ): Promise<CashRegister>;
}

export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export type HoursProblem = 'invalidTime' | 'closesBeforeOpens' | 'overlap';

/**
 * SUC-R5: every range closes after it opens, and ranges of the same day do
 * not overlap. Returns the problem of each range by index (none = valid).
 */
export function openingHoursProblems(ranges: readonly OpeningHoursRange[]): Map<number, HoursProblem> {
  const problems = new Map<number, HoursProblem>();
  ranges.forEach((range, index) => {
    if (!TIME_PATTERN.test(range.opens) || !TIME_PATTERN.test(range.closes)) problems.set(index, 'invalidTime');
    else if (range.closes <= range.opens) problems.set(index, 'closesBeforeOpens');
  });
  for (const weekday of WEEKDAYS) {
    const sameDay = ranges
      .map((range, index) => ({ range, index }))
      .filter(({ range, index }) => range.weekday === weekday && !problems.has(index))
      .sort((a, b) => a.range.opens.localeCompare(b.range.opens));
    for (let position = 1; position < sameDay.length; position += 1) {
      if (sameDay[position]!.range.opens < sameDay[position - 1]!.range.closes) {
        problems.set(sameDay[position]!.index, 'overlap');
      }
    }
  }
  return problems;
}

/** Schedule sorted by day and time, as the API returns it. */
export function sortOpeningHours(ranges: readonly OpeningHoursRange[]): OpeningHoursRange[] {
  return [...ranges].sort((a, b) => a.weekday - b.weekday || a.opens.localeCompare(b.opens));
}

/** SUC-R2: next free automatic code, `C1`, `C2`… */
export function nextBranchCode(existing: readonly string[]): string {
  const taken = new Set(existing.map((code) => code.toUpperCase()));
  let number = 1;
  while (taken.has(`C${number}`)) number += 1;
  return `C${number}`;
}

/** SUC-R2: 1–6 letters or digits, stored uppercase. */
export const BRANCH_CODE_PATTERN = /^[A-Z0-9]{1,6}$/;

const optionalText = (max: number) => z.string().trim().max(max, { message: 'tooLong' });

const optionalPhone = z
  .string()
  .trim()
  .refine((value) => value === '' || /^\d{7,8}$/.test(normalizePhone(value)), { message: 'invalidPhone' });

const optionalMobile = z
  .string()
  .trim()
  .refine((value) => value === '' || isValidMobile(value), { message: 'invalidMobileNumber' });

export const branchSchema = z.object({
  name: z.string().trim().min(2, { message: 'branchNameTooShort' }).max(40, { message: 'tooLong' }),
  code: z
    .string()
    .trim()
    .transform((value) => value.toUpperCase())
    .refine((value) => value === '' || BRANCH_CODE_PATTERN.test(value), { message: 'invalidBranchCode' }),
  department: z.enum(DEPARTMENTS, { message: 'required' }),
  city: z.string().trim().min(2, { message: 'cityRequired' }).max(60, { message: 'tooLong' }),
  zone: optionalText(60),
  address: optionalText(160),
  phone: optionalPhone,
  whatsapp: optionalMobile,
});

export type BranchForm = z.input<typeof branchSchema>;

export function branchToForm(branch: Branch): BranchForm {
  return {
    name: branch.name,
    code: branch.code,
    department: branch.department,
    city: branch.city,
    zone: branch.zone ?? '',
    address: branch.address ?? '',
    phone: branch.phone ?? '',
    whatsapp: branch.whatsapp ?? '',
  };
}

/** Form → API input: empty optional fields become null, phones only digits. */
export function formToBranchInput(form: z.output<typeof branchSchema>): BranchInput {
  return {
    name: form.name,
    code: form.code || undefined,
    department: form.department,
    city: form.city,
    zone: form.zone || null,
    address: form.address || null,
    phone: form.phone ? normalizePhone(form.phone) : null,
    whatsapp: form.whatsapp ? normalizePhone(form.whatsapp) : null,
  };
}

export const cashRegisterNameSchema = z
  .string()
  .trim()
  .min(2, { message: 'cashRegisterNameTooShort' })
  .max(30, { message: 'tooLong' });
