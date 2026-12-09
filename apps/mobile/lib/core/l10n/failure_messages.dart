import '../../l10n/generated/app_localizations.dart';
import '../error/failure.dart';

/// Words a [Failure] for the user. The switch is exhaustive, so a new
/// [FailureCode] does not compile until it has a translation.
extension FailureMessages on Failure {
  String localizedMessage(AppLocalizations l10n) {
    final String? detail = this.detail;

    return switch (code) {
      FailureCode.unexpected => l10n.failureUnexpected,
      FailureCode.networkUnavailable => l10n.failureNetworkUnavailable,
      FailureCode.sessionExpired => l10n.failureSessionExpired,
      FailureCode.unauthenticated => l10n.failureUnauthenticated,
      FailureCode.refreshTokenInvalid => l10n.failureRefreshTokenInvalid,
      FailureCode.refreshTokenReused => l10n.failureRefreshTokenReused,
      FailureCode.invalidCredentials => l10n.failureInvalidCredentials,
      FailureCode.accountLocked => l10n.failureAccountLocked,
      FailureCode.currentPasswordInvalid => l10n.failureCurrentPasswordInvalid,
      FailureCode.userInactive => l10n.failureUserInactive,
      FailureCode.emailTaken => l10n.failureEmailTaken,
      FailureCode.weakPassword => l10n.failureWeakPassword,
      FailureCode.validationFailed => l10n.failureValidationFailed,
      FailureCode.notFound => l10n.failureNotFound,
      FailureCode.conflict => l10n.failureConflict,
      FailureCode.tooManyRequests => l10n.failureTooManyRequests,
      FailureCode.idempotencyKeyReused => l10n.failureIdempotencyKeyReused,
      FailureCode.requestInProgress => l10n.failureRequestInProgress,
      FailureCode.businessNotFound => l10n.failureBusinessNotFound,
      FailureCode.notAMember => l10n.failureNotAMember,
      FailureCode.businessSuspended => l10n.failureBusinessSuspended,
      FailureCode.branchRequired => l10n.failureBranchRequired,
      FailureCode.branchForbidden => l10n.failureBranchForbidden,
      FailureCode.branchNotFound => l10n.failureBranchNotFound,
      FailureCode.permissionDenied => l10n.failurePermissionDenied,
      FailureCode.slugTaken => l10n.failureSlugTaken,
      FailureCode.businessAlreadyRegistered =>
        l10n.failureBusinessAlreadyRegistered,
      FailureCode.branchNameTaken => l10n.failureBranchNameTaken,
      FailureCode.branchCodeTaken => l10n.failureBranchCodeTaken,
      FailureCode.lastActiveBranch => l10n.failureLastActiveBranch,
      FailureCode.defaultBranchRequired => l10n.failureDefaultBranchRequired,
      FailureCode.cashSessionHasPendingWork =>
        l10n.failureCashSessionHasPendingWork,
      FailureCode.cashRegisterNotFound => l10n.failureCashRegisterNotFound,
      FailureCode.cashRegisterNameTaken => l10n.failureCashRegisterNameTaken,
      FailureCode.paymentMethodNameTaken => l10n.failurePaymentMethodNameTaken,
      FailureCode.paymentMethodNotFound => l10n.failurePaymentMethodNotFound,
      FailureCode.paymentReferenceRequired =>
        l10n.failurePaymentReferenceRequired,
      FailureCode.variantNotFound => l10n.failureVariantNotFound,
      FailureCode.productArchived => l10n.failureProductArchived,
      FailureCode.tooManyImages => l10n.failureTooManyImages,
      FailureCode.imageNotFound => l10n.failureImageNotFound,
      FailureCode.transferNotFound => l10n.failureTransferNotFound,
      FailureCode.transferSameBranch => l10n.failureTransferSameBranch,
      FailureCode.invalidTransferTransition =>
        l10n.failureInvalidTransferTransition,
      FailureCode.cashSessionNotFound => l10n.failureCashSessionNotFound,
      FailureCode.cashRegisterInactive => l10n.failureCashRegisterInactive,
      FailureCode.insufficientCash => l10n.failureInsufficientCash,
      FailureCode.invalidCashMovementReason =>
        l10n.failureInvalidCashMovementReason,
      FailureCode.priceChanged => l10n.failurePriceChanged,
      FailureCode.paymentsMismatch => l10n.failurePaymentsMismatch,
      FailureCode.changeOnNonCash => l10n.failureChangeOnNonCash,
      FailureCode.invalidDiscount => l10n.failureInvalidDiscount,
      FailureCode.memberNotFound => l10n.failureMemberNotFound,
      FailureCode.roleNotFound => l10n.failureRoleNotFound,
      FailureCode.lastOwnerCannotLeave => l10n.failureLastOwnerCannotLeave,
      FailureCode.memberInOtherBusiness => l10n.failureMemberInOtherBusiness,
      FailureCode.roleInUse => l10n.failureRoleInUse,
      FailureCode.roleNameTaken => l10n.failureRoleNameTaken,
      FailureCode.systemRoleCannotBeDeleted =>
        l10n.failureSystemRoleCannotBeDeleted,
      FailureCode.unknownPermission => l10n.failureUnknownPermission,
      FailureCode.roleNameTooShort => l10n.failureRoleNameTooShort,
      FailureCode.roleNeedsPermission => l10n.failureRoleNeedsPermission,
      FailureCode.weakPin => l10n.failureWeakPin,
      FailureCode.invalidPin => l10n.failureInvalidPin,
      FailureCode.pinLocked => l10n.failurePinLocked,
      FailureCode.pinUserNotFound => l10n.failurePinUserNotFound,
      FailureCode.pinMismatch => l10n.failurePinMismatch,
      FailureCode.customerNotFound => l10n.failureCustomerNotFound,
      FailureCode.customerPhoneTaken => l10n.failureCustomerPhoneTaken,
      FailureCode.customerNameTooShort => l10n.failureCustomerNameTooShort,
      FailureCode.supplierNotFound => l10n.failureSupplierNotFound,
      FailureCode.supplierNameTaken => l10n.failureSupplierNameTaken,
      FailureCode.supplierInactive => l10n.failureSupplierInactive,
      FailureCode.supplierNameTooShort => l10n.failureSupplierNameTooShort,
      FailureCode.purchaseOrderNotFound => l10n.failurePurchaseOrderNotFound,
      FailureCode.invalidPurchaseTransition =>
        l10n.failureInvalidPurchaseTransition,
      FailureCode.receiveQuantityExceeded =>
        l10n.failureReceiveQuantityExceeded,
      FailureCode.paymentExceedsDue => l10n.failurePaymentExceedsDue,
      FailureCode.purchaseSupplierRequired =>
        l10n.failurePurchaseSupplierRequired,
      FailureCode.storeClosed => l10n.failureStoreClosed,
      FailureCode.notificationNotFound => l10n.failureNotificationNotFound,
      FailureCode.fileNotFound => l10n.failureFileNotFound,
      FailureCode.fileTooLarge => l10n.failureFileTooLarge,
      FailureCode.unsupportedFileType => l10n.failureUnsupportedFileType,
      FailureCode.fullNameRequired => l10n.failureFullNameRequired,
      FailureCode.invalidMobileNumber => l10n.failureInvalidMobileNumber,
      FailureCode.invalidEmail => l10n.failureInvalidEmail,
      FailureCode.passwordTooShort => l10n.failurePasswordTooShort,
      FailureCode.verificationCodeIncomplete =>
        l10n.failureVerificationCodeIncomplete,
      FailureCode.verificationCodeInvalid =>
        l10n.failureVerificationCodeInvalid,
      FailureCode.businessNameTooShort => l10n.failureBusinessNameTooShort,
      FailureCode.salesCategoryRequired => l10n.failureSalesCategoryRequired,
      FailureCode.paymentMethodRequired => l10n.failurePaymentMethodRequired,
      FailureCode.invalidCashMovementAmount =>
        l10n.failureInvalidCashMovementAmount,
      FailureCode.invalidSettingValue => l10n.failureInvalidSettingValue,
      FailureCode.cashRegisterNameInvalid =>
        l10n.failureCashRegisterNameInvalid,
      FailureCode.paymentMethodNameInvalid =>
        l10n.failurePaymentMethodNameInvalid,
      FailureCode.businessProfileRequired =>
        l10n.failureBusinessProfileRequired,
      FailureCode.invalidTaxId => l10n.failureInvalidTaxId,
      FailureCode.negativeOpeningAmount => l10n.failureNegativeOpeningAmount,
      FailureCode.negativeCountedCash => l10n.failureNegativeCountedCash,
      FailureCode.cashSessionAlreadyOpen => l10n.failureCashSessionAlreadyOpen,
      FailureCode.cashSessionNotOpen => l10n.failureCashSessionNotOpen,
      FailureCode.productNotFound => l10n.failureProductNotFound,
      FailureCode.productNameTooShort => l10n.failureProductNameTooShort,
      FailureCode.categoryRequired => l10n.failureCategoryRequired,
      FailureCode.categoryNotFound => l10n.failureCategoryNotFound,
      FailureCode.categoryNameInvalid => l10n.failureCategoryNameInvalid,
      FailureCode.categoryNameTaken => l10n.failureCategoryNameTaken,
      FailureCode.invalidSalePrice => l10n.failureInvalidSalePrice,
      FailureCode.negativeCostPrice => l10n.failureNegativeCostPrice,
      FailureCode.negativeStock => l10n.failureNegativeStock,
      FailureCode.incompleteVariantOptions =>
        l10n.failureIncompleteVariantOptions,
      FailureCode.invalidSku => l10n.failureInvalidSku,
      FailureCode.invalidBarcode => l10n.failureInvalidBarcode,
      FailureCode.productCodeRepeated => l10n.failureProductCodeRepeated(
        detail ?? '',
      ),
      FailureCode.productCodeTaken =>
        detail == null
            ? l10n.failureProductCodeTakenGeneric
            : l10n.failureProductCodeTaken(detail),
      FailureCode.productCodeNotFound => l10n.failureProductCodeNotFound(
        detail ?? '',
      ),
      FailureCode.insufficientStock =>
        detail == null
            ? l10n.failureInsufficientStockGeneric
            : l10n.failureInsufficientStock(detail),
      FailureCode.invalidStockQuantity => l10n.failureInvalidStockQuantity,
      FailureCode.adjustmentReasonRequired =>
        l10n.failureAdjustmentReasonRequired,
      FailureCode.noStockChange => l10n.failureNoStockChange,
      FailureCode.emptyGoodsReceipt => l10n.failureEmptyGoodsReceipt,
      FailureCode.transferDestinationRequired =>
        l10n.failureTransferDestinationRequired,
      FailureCode.emptyTransfer => l10n.failureEmptyTransfer,
      FailureCode.cameraPermissionDenied => l10n.failureCameraPermissionDenied,
      FailureCode.cameraUnavailable => l10n.failureCameraUnavailable,
      FailureCode.backgroundRemovalFailed =>
        l10n.failureBackgroundRemovalFailed,
      FailureCode.saleNotFound => l10n.failureSaleNotFound,
      FailureCode.saleAlreadyCancelled => l10n.failureSaleAlreadyCancelled,
      FailureCode.saleHasReturns => l10n.failureSaleHasReturns,
      FailureCode.saleCancelWindowClosed => l10n.failureSaleCancelWindowClosed,
      FailureCode.returnWindowClosed => l10n.failureReturnWindowClosed,
      FailureCode.returnQuantityExceeded => l10n.failureReturnQuantityExceeded,
      FailureCode.invalidRefundMethod => l10n.failureInvalidRefundMethod,
      FailureCode.emptyReturn => l10n.failureEmptyReturn,
      FailureCode.reasonRequired => l10n.failureReasonRequired,
      FailureCode.emptyCart => l10n.failureEmptyCart,
      FailureCode.insufficientPayment => l10n.failureInsufficientPayment,
      FailureCode.cashSessionRequired => l10n.failureCashSessionRequired,
      FailureCode.orderCheckoutNeedsDrawer => l10n.orderCheckoutNeedsDrawer,
      FailureCode.invalidCopies => l10n.failureInvalidCopies(detail ?? ''),
      FailureCode.printersUnavailable => l10n.failurePrintersUnavailable,
      FailureCode.bluetoothPermissionDenied =>
        l10n.failureBluetoothPermissionDenied,
      FailureCode.bluetoothDisabled => l10n.failureBluetoothDisabled,
      FailureCode.printerUnreachable => l10n.failurePrinterUnreachable(
        detail == null || detail.isEmpty
            ? l10n.commonDefaultPrinterName
            : detail,
      ),
      FailureCode.printerNotResponding => l10n.failurePrinterNotResponding,
      FailureCode.printerTimeout => l10n.failurePrinterTimeout,
      FailureCode.printFailed => l10n.failurePrintFailed,
      FailureCode.shareFailed => l10n.failureShareFailed,
      FailureCode.whatsAppUnavailable => l10n.failureWhatsAppUnavailable,
      FailureCode.orderNotFound => l10n.failureOrderNotFound,
      FailureCode.invalidOrderTransition => l10n.failureInvalidOrderTransition,
      FailureCode.orderNotEditable => l10n.failureOrderNotEditable,
      FailureCode.orderEmpty => l10n.failureOrderEmpty,
      FailureCode.invalidDeliveryFee => l10n.failureInvalidDeliveryFee,
      FailureCode.invalidOrderLink => l10n.failureInvalidOrderLink,
      FailureCode.orderFromAnotherStore => l10n.failureOrderFromAnotherStore,
      FailureCode.storeDisabled => l10n.failureStoreDisabled,
      FailureCode.invalidOpeningHours => l10n.failureInvalidOpeningHours,
      FailureCode.onlineFulfillmentRequired =>
        l10n.failureOnlineFulfillmentRequired,
      FailureCode.onlinePaymentMethodRequired =>
        l10n.failureOnlinePaymentMethodRequired,
      FailureCode.phoneAppUnavailable => l10n.failurePhoneAppUnavailable,
      FailureCode.linkUnavailable => l10n.failureLinkUnavailable,
      FailureCode.emailAppUnavailable => l10n.failureEmailAppUnavailable,
      FailureCode.photoLibraryPermissionDenied =>
        l10n.failurePhotoLibraryPermissionDenied,
    };
  }
}
