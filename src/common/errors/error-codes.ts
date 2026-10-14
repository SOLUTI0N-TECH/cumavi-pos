/**
 * Códigos de error de la API. Usan los mismos nombres que el enum
 * `FailureCode` de la app POS (`apps/mobile/lib/core/error/failure_code.dart`)
 * y los nuevos de `docs/arquitectura-backend.md` §5. Agregar aquí cada código
 * nuevo para que el cliente lo pueda traducir.
 */
export const ERROR_CODES = [
  // Genéricos
  'unexpected',
  'validationFailed',
  'notFound',
  'conflict',
  'tooManyRequests',
  'idempotencyKeyReused',
  'requestInProgress',
  // Sesión
  'unauthenticated',
  'refreshTokenInvalid',
  'refreshTokenReused',
  'invalidCredentials',
  'accountLocked',
  'currentPasswordInvalid',
  'userInactive',
  // Tenancy y permisos
  'businessNotFound',
  'notAMember',
  'businessSuspended',
  'branchRequired',
  'branchForbidden',
  'branchNotFound',
  'permissionDenied',
  // Registro y negocio
  'fullNameRequired',
  'invalidMobileNumber',
  'invalidEmail',
  'emailTaken',
  'passwordTooShort',
  'weakPassword',
  'businessNameTooShort',
  'invalidTaxId',
  'salesCategoryRequired',
  'paymentMethodRequired',
  'slugTaken',
  'businessAlreadyRegistered',
  // Sucursales y cajas
  'branchNameTaken',
  'branchCodeTaken',
  'lastActiveBranch',
  'defaultBranchRequired',
  'cashSessionHasPendingWork',
  'invalidOpeningHours',
  'cashRegisterNotFound',
  'cashRegisterNameTaken',
  // Categorías y métodos de pago
  'categoryNameInvalid',
  'categoryNameTaken',
  'categoryNotFound',
  'categoryRequired',
  'paymentMethodNameTaken',
  // Productos
  'productNotFound',
  'variantNotFound',
  'productCodeNotFound',
  'productNameTooShort',
  'invalidSalePrice',
  'negativeCostPrice',
  'incompleteVariantOptions',
  'invalidSku',
  'invalidBarcode',
  'productCodeRepeated',
  'productCodeTaken',
  'productArchived',
  'tooManyImages',
  'imageNotFound',
  // Inventario
  'insufficientStock',
  'invalidStockQuantity',
  'adjustmentReasonRequired',
  'noStockChange',
  'emptyGoodsReceipt',
  'transferNotFound',
  'transferSameBranch',
  'invalidTransferTransition',
  // Archivos
  'fileNotFound',
  'fileTooLarge',
  'unsupportedFileType',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];
