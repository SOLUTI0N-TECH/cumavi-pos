import { HttpStatus } from '@nestjs/common';
import type { ErrorCode } from './error-codes';

interface ConstraintError {
  code: ErrorCode;
  status: HttpStatus;
}

const conflict = (code: ErrorCode): ConstraintError => ({
  code,
  status: HttpStatus.CONFLICT,
});

/**
 * Nombre de constraint (definido en la entidad) → código de error.
 * Cuando una violación de unicidad o de check llega de Postgres, el filtro
 * de errores busca aquí el código. Agregar cada constraint nueva que el
 * usuario pueda provocar; las demás responden 409 `conflict`.
 */
export const CONSTRAINT_ERRORS: Record<string, ConstraintError> = {
  UQ_users_email: conflict('emailTaken'),
  UQ_businesses_slug: conflict('slugTaken'),
  UQ_branches_business_name: conflict('branchNameTaken'),
  UQ_branches_business_code: conflict('branchCodeTaken'),
  UQ_cash_registers_branch_name: conflict('cashRegisterNameTaken'),
  UQ_categories_business_name: conflict('categoryNameTaken'),
  UQ_payment_methods_business_name: conflict('paymentMethodNameTaken'),
  UQ_memberships_business_user: conflict('businessAlreadyRegistered'),
  UQ_roles_business_name: conflict('roleNameTaken'),
  UQ_product_codes_business_code: conflict('productCodeTaken'),
  CHK_branch_stock_quantity: conflict('insufficientStock'),
  UQ_cash_sessions_register_open: conflict('cashSessionAlreadyOpen'),
  CHK_sale_lines_returned: conflict('returnQuantityExceeded'),
  UQ_customers_business_phone: conflict('customerPhoneTaken'),
  UQ_suppliers_business_name: conflict('supplierNameTaken'),
};
