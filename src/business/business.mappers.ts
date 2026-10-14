import { nationalNumber } from '../common/text/text';
import type { Branch } from './entities/branch.entity';
import type { BusinessSettings } from './entities/business-settings.entity';
import type { Business } from './entities/business.entity';
import type { CashRegister } from './entities/cash-register.entity';

export interface BusinessDto {
  id: string;
  slug: string;
  name: string;
  type: Business['type'];
  department: Business['department'];
  city: string | null;
  logoUrl: string | null;
  taxId: string | null;
  status: Business['status'];
  timezone: string;
  currency: string;
  createdAt: string;
}

export interface BusinessSettingsDto {
  costUpdateMode: BusinessSettings['cost_update_mode'];
  returnWindowDays: number;
  lowStockThreshold: number;
  allowSaleWithoutSession: boolean;
}

export interface CashRegisterDto {
  id: string;
  branchId: string;
  name: string;
  isActive: boolean;
  /** Solo en `GET /branches/:id/cash-registers` (selector de caja). */
  openSession?: {
    id: string;
    openedAt: string;
    openedBy: { id: string; name: string };
  } | null;
}

export interface BranchDto {
  id: string;
  name: string;
  code: string;
  department: Branch['department'];
  city: string | null;
  zone: string | null;
  address: string | null;
  location: { lat: number; lng: number } | null;
  phone: string | null;
  /** Número nacional (8 dígitos). */
  whatsapp: string | null;
  isActive: boolean;
  isDefault: boolean;
  sellsOnline: boolean;
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
  openingHours?: Array<{ weekday: number; opens: string; closes: string }>;
  cashRegisters?: CashRegisterDto[];
}

export function toBusinessDto(
  business: Business,
  logoUrl: string | null,
): BusinessDto {
  return {
    id: business.id,
    slug: business.slug,
    name: business.name,
    type: business.type,
    department: business.department,
    city: business.city,
    logoUrl,
    taxId: business.nit,
    status: business.status,
    timezone: business.timezone,
    currency: business.currency,
    createdAt: business.created_at.toISOString(),
  };
}

export function toSettingsDto(settings: BusinessSettings): BusinessSettingsDto {
  return {
    costUpdateMode: settings.cost_update_mode,
    returnWindowDays: settings.return_window_days,
    lowStockThreshold: settings.low_stock_threshold,
    allowSaleWithoutSession: settings.allow_sale_without_session,
  };
}

export function toCashRegisterDto(register: CashRegister): CashRegisterDto {
  return {
    id: register.id,
    branchId: register.branch_id,
    name: register.name,
    isActive: register.is_active,
  };
}

/** "09:00:00" → "09:00" */
const hhmm = (time: string) => time.slice(0, 5);

export function toBranchDto(branch: Branch): BranchDto {
  return {
    id: branch.id,
    name: branch.name,
    code: branch.code,
    department: branch.department,
    city: branch.city,
    zone: branch.zone,
    address: branch.address,
    location:
      branch.lat !== null && branch.lng !== null
        ? { lat: Number(branch.lat), lng: Number(branch.lng) }
        : null,
    phone: branch.phone,
    whatsapp: branch.whatsapp ? nationalNumber(branch.whatsapp) : null,
    isActive: branch.is_active,
    isDefault: branch.is_default,
    sellsOnline: branch.sells_online,
    pickupEnabled: branch.pickup_enabled,
    deliveryEnabled: branch.delivery_enabled,
    ...(branch.opening_hours && {
      openingHours: [...branch.opening_hours]
        .sort((a, b) => a.weekday - b.weekday || a.opens.localeCompare(b.opens))
        .map((hour) => ({
          weekday: hour.weekday,
          opens: hhmm(hour.opens),
          closes: hhmm(hour.closes),
        })),
    }),
    ...(branch.cash_registers && {
      cashRegisters: branch.cash_registers
        .filter((register) => !register.deleted_at)
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(toCashRegisterDto),
    }),
  };
}
