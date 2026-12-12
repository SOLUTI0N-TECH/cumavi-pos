import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/intl.dart' as intl;

import 'app_localizations_es.dart';

// ignore_for_file: type=lint

/// Callers can lookup localized strings with an instance of AppLocalizations
/// returned by `AppLocalizations.of(context)`.
///
/// Applications need to include `AppLocalizations.delegate()` in their app's
/// `localizationDelegates` list, and the locales they support in the app's
/// `supportedLocales` list. For example:
///
/// ```dart
/// import 'generated/app_localizations.dart';
///
/// return MaterialApp(
///   localizationsDelegates: AppLocalizations.localizationsDelegates,
///   supportedLocales: AppLocalizations.supportedLocales,
///   home: MyApplicationHome(),
/// );
/// ```
///
/// ## Update pubspec.yaml
///
/// Please make sure to update your pubspec.yaml to include the following
/// packages:
///
/// ```yaml
/// dependencies:
///   # Internationalization support.
///   flutter_localizations:
///     sdk: flutter
///   intl: any # Use the pinned version from flutter_localizations
///
///   # Rest of dependencies
/// ```
///
/// ## iOS Applications
///
/// iOS applications define key application metadata, including supported
/// locales, in an Info.plist file that is built into the application bundle.
/// To configure the locales supported by your app, you’ll need to edit this
/// file.
///
/// First, open your project’s ios/Runner.xcworkspace Xcode workspace file.
/// Then, in the Project Navigator, open the Info.plist file under the Runner
/// project’s Runner folder.
///
/// Next, select the Information Property List item, select Add Item from the
/// Editor menu, then select Localizations from the pop-up menu.
///
/// Select and expand the newly-created Localizations item then, for each
/// locale your application supports, add a new item and select the locale
/// you wish to add from the pop-up menu in the Value field. This list should
/// be consistent with the languages listed in the AppLocalizations.supportedLocales
/// property.
abstract class AppLocalizations {
  AppLocalizations(String locale)
    : localeName = intl.Intl.canonicalizedLocale(locale.toString());

  final String localeName;

  static AppLocalizations of(BuildContext context) {
    return Localizations.of<AppLocalizations>(context, AppLocalizations)!;
  }

  static const LocalizationsDelegate<AppLocalizations> delegate =
      _AppLocalizationsDelegate();

  /// A list of this localizations delegate along with the default localizations
  /// delegates.
  ///
  /// Returns a list of localizations delegates containing this delegate along with
  /// GlobalMaterialLocalizations.delegate, GlobalCupertinoLocalizations.delegate,
  /// and GlobalWidgetsLocalizations.delegate.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates =
      <LocalizationsDelegate<dynamic>>[
        delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
      ];

  /// A list of this localizations delegate's supported locales.
  static const List<Locale> supportedLocales = <Locale>[Locale('es')];

  /// No description provided for @appTitle.
  ///
  /// In es, this message translates to:
  /// **'Cumavi POS'**
  String get appTitle;

  /// No description provided for @commonDefaultBusinessName.
  ///
  /// In es, this message translates to:
  /// **'Mi negocio'**
  String get commonDefaultBusinessName;

  /// No description provided for @commonDefaultPrinterName.
  ///
  /// In es, this message translates to:
  /// **'Impresora'**
  String get commonDefaultPrinterName;

  /// No description provided for @commonRetry.
  ///
  /// In es, this message translates to:
  /// **'Reintentar'**
  String get commonRetry;

  /// No description provided for @commonCancel.
  ///
  /// In es, this message translates to:
  /// **'Cancelar'**
  String get commonCancel;

  /// No description provided for @commonContinue.
  ///
  /// In es, this message translates to:
  /// **'Continuar'**
  String get commonContinue;

  /// No description provided for @commonSave.
  ///
  /// In es, this message translates to:
  /// **'Guardar'**
  String get commonSave;

  /// No description provided for @commonBack.
  ///
  /// In es, this message translates to:
  /// **'Volver'**
  String get commonBack;

  /// No description provided for @paymentMethodCash.
  ///
  /// In es, this message translates to:
  /// **'Efectivo'**
  String get paymentMethodCash;

  /// No description provided for @paymentMethodQr.
  ///
  /// In es, this message translates to:
  /// **'QR'**
  String get paymentMethodQr;

  /// No description provided for @paymentMethodCard.
  ///
  /// In es, this message translates to:
  /// **'Tarjeta'**
  String get paymentMethodCard;

  /// No description provided for @paymentMethodBankTransfer.
  ///
  /// In es, this message translates to:
  /// **'Transferencia'**
  String get paymentMethodBankTransfer;

  /// No description provided for @itemCount.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{1 artículo} other{{count} artículos}}'**
  String itemCount(int count);

  /// No description provided for @failureUnexpected.
  ///
  /// In es, this message translates to:
  /// **'Ocurrió un error inesperado. Intenta nuevamente.'**
  String get failureUnexpected;

  /// No description provided for @failureNetworkUnavailable.
  ///
  /// In es, this message translates to:
  /// **'No hay conexión con el servidor. Revisa tu internet e intenta de nuevo.'**
  String get failureNetworkUnavailable;

  /// No description provided for @failureSessionExpired.
  ///
  /// In es, this message translates to:
  /// **'Tu sesión terminó. Vuelve a ingresar.'**
  String get failureSessionExpired;

  /// No description provided for @failureUnauthenticated.
  ///
  /// In es, this message translates to:
  /// **'Tu sesión terminó. Vuelve a ingresar.'**
  String get failureUnauthenticated;

  /// No description provided for @failureRefreshTokenInvalid.
  ///
  /// In es, this message translates to:
  /// **'Tu sesión terminó. Vuelve a ingresar.'**
  String get failureRefreshTokenInvalid;

  /// No description provided for @failureRefreshTokenReused.
  ///
  /// In es, this message translates to:
  /// **'Por seguridad cerramos tu sesión. Vuelve a ingresar.'**
  String get failureRefreshTokenReused;

  /// No description provided for @failureInvalidCredentials.
  ///
  /// In es, this message translates to:
  /// **'El correo o la contraseña no son correctos.'**
  String get failureInvalidCredentials;

  /// No description provided for @failureAccountLocked.
  ///
  /// In es, this message translates to:
  /// **'Demasiados intentos. Espera 15 minutos e intenta de nuevo.'**
  String get failureAccountLocked;

  /// No description provided for @failureCurrentPasswordInvalid.
  ///
  /// In es, this message translates to:
  /// **'La contraseña actual no es correcta.'**
  String get failureCurrentPasswordInvalid;

  /// No description provided for @failureUserInactive.
  ///
  /// In es, this message translates to:
  /// **'Esta cuenta está desactivada.'**
  String get failureUserInactive;

  /// No description provided for @failureEmailTaken.
  ///
  /// In es, this message translates to:
  /// **'Ya existe una cuenta con ese correo.'**
  String get failureEmailTaken;

  /// No description provided for @failureWeakPassword.
  ///
  /// In es, this message translates to:
  /// **'Usa letras y números en la contraseña.'**
  String get failureWeakPassword;

  /// No description provided for @failureValidationFailed.
  ///
  /// In es, this message translates to:
  /// **'Revisa los datos ingresados.'**
  String get failureValidationFailed;

  /// No description provided for @failureNotFound.
  ///
  /// In es, this message translates to:
  /// **'No encontramos lo que buscabas.'**
  String get failureNotFound;

  /// No description provided for @failureConflict.
  ///
  /// In es, this message translates to:
  /// **'No se pudo guardar porque los datos cambiaron. Intenta de nuevo.'**
  String get failureConflict;

  /// No description provided for @failureTooManyRequests.
  ///
  /// In es, this message translates to:
  /// **'Demasiadas solicitudes. Espera un momento.'**
  String get failureTooManyRequests;

  /// No description provided for @failureIdempotencyKeyReused.
  ///
  /// In es, this message translates to:
  /// **'Esta operación ya se envió con otros datos.'**
  String get failureIdempotencyKeyReused;

  /// No description provided for @failureRequestInProgress.
  ///
  /// In es, this message translates to:
  /// **'La operación se está procesando. Espera un momento.'**
  String get failureRequestInProgress;

  /// No description provided for @failureBusinessNotFound.
  ///
  /// In es, this message translates to:
  /// **'No encontramos el negocio.'**
  String get failureBusinessNotFound;

  /// No description provided for @failureNotAMember.
  ///
  /// In es, this message translates to:
  /// **'Ya no eres parte de este negocio.'**
  String get failureNotAMember;

  /// No description provided for @failureBusinessSuspended.
  ///
  /// In es, this message translates to:
  /// **'El negocio está suspendido. Contacta a soporte de Cumavi.'**
  String get failureBusinessSuspended;

  /// No description provided for @failureBranchRequired.
  ///
  /// In es, this message translates to:
  /// **'Elige una sucursal para continuar.'**
  String get failureBranchRequired;

  /// No description provided for @failureBranchForbidden.
  ///
  /// In es, this message translates to:
  /// **'No tienes acceso a esa sucursal.'**
  String get failureBranchForbidden;

  /// No description provided for @failureBranchNotFound.
  ///
  /// In es, this message translates to:
  /// **'No encontramos la sucursal.'**
  String get failureBranchNotFound;

  /// No description provided for @failurePermissionDenied.
  ///
  /// In es, this message translates to:
  /// **'No tienes permiso para hacer esto.'**
  String get failurePermissionDenied;

  /// No description provided for @failureSlugTaken.
  ///
  /// In es, this message translates to:
  /// **'Ese link de tienda ya está en uso.'**
  String get failureSlugTaken;

  /// No description provided for @failureBusinessAlreadyRegistered.
  ///
  /// In es, this message translates to:
  /// **'Esta persona ya es parte del negocio.'**
  String get failureBusinessAlreadyRegistered;

  /// No description provided for @failureBranchNameTaken.
  ///
  /// In es, this message translates to:
  /// **'Ya existe una sucursal con ese nombre.'**
  String get failureBranchNameTaken;

  /// No description provided for @failureBranchCodeTaken.
  ///
  /// In es, this message translates to:
  /// **'Ya existe una sucursal con ese código.'**
  String get failureBranchCodeTaken;

  /// No description provided for @failureLastActiveBranch.
  ///
  /// In es, this message translates to:
  /// **'El negocio necesita al menos una sucursal activa.'**
  String get failureLastActiveBranch;

  /// No description provided for @failureDefaultBranchRequired.
  ///
  /// In es, this message translates to:
  /// **'Elige primero otra sucursal principal.'**
  String get failureDefaultBranchRequired;

  /// No description provided for @failureCashSessionHasPendingWork.
  ///
  /// In es, this message translates to:
  /// **'Cierra antes la caja abierta.'**
  String get failureCashSessionHasPendingWork;

  /// No description provided for @failureCashRegisterNotFound.
  ///
  /// In es, this message translates to:
  /// **'No encontramos la caja.'**
  String get failureCashRegisterNotFound;

  /// No description provided for @failureCashRegisterNameTaken.
  ///
  /// In es, this message translates to:
  /// **'Ya existe una caja con ese nombre en la sucursal.'**
  String get failureCashRegisterNameTaken;

  /// No description provided for @failurePaymentMethodNameTaken.
  ///
  /// In es, this message translates to:
  /// **'Ya existe un método de pago con ese nombre.'**
  String get failurePaymentMethodNameTaken;

  /// No description provided for @failurePaymentMethodNotFound.
  ///
  /// In es, this message translates to:
  /// **'Ese método de pago ya no está disponible.'**
  String get failurePaymentMethodNotFound;

  /// No description provided for @failurePaymentReferenceRequired.
  ///
  /// In es, this message translates to:
  /// **'Ingresa el número de transacción de este pago.'**
  String get failurePaymentReferenceRequired;

  /// No description provided for @failureVariantNotFound.
  ///
  /// In es, this message translates to:
  /// **'Esa variante ya no existe.'**
  String get failureVariantNotFound;

  /// No description provided for @failureProductArchived.
  ///
  /// In es, this message translates to:
  /// **'El producto está archivado y no se puede vender.'**
  String get failureProductArchived;

  /// No description provided for @failureTooManyImages.
  ///
  /// In es, this message translates to:
  /// **'Un producto puede tener hasta 10 fotos.'**
  String get failureTooManyImages;

  /// No description provided for @failureImageNotFound.
  ///
  /// In es, this message translates to:
  /// **'No encontramos la foto.'**
  String get failureImageNotFound;

  /// No description provided for @failureTransferNotFound.
  ///
  /// In es, this message translates to:
  /// **'No encontramos la transferencia.'**
  String get failureTransferNotFound;

  /// No description provided for @failureTransferSameBranch.
  ///
  /// In es, this message translates to:
  /// **'Elige una sucursal de destino distinta.'**
  String get failureTransferSameBranch;

  /// No description provided for @failureInvalidTransferTransition.
  ///
  /// In es, this message translates to:
  /// **'La transferencia ya cambió de estado.'**
  String get failureInvalidTransferTransition;

  /// No description provided for @failureCashSessionNotFound.
  ///
  /// In es, this message translates to:
  /// **'No encontramos la sesión de caja.'**
  String get failureCashSessionNotFound;

  /// No description provided for @failureCashRegisterInactive.
  ///
  /// In es, this message translates to:
  /// **'La caja está desactivada.'**
  String get failureCashRegisterInactive;

  /// No description provided for @failureInsufficientCash.
  ///
  /// In es, this message translates to:
  /// **'No hay suficiente efectivo en la caja.'**
  String get failureInsufficientCash;

  /// No description provided for @failureInvalidCashMovementReason.
  ///
  /// In es, this message translates to:
  /// **'Elige un motivo válido para el movimiento.'**
  String get failureInvalidCashMovementReason;

  /// No description provided for @failurePriceChanged.
  ///
  /// In es, this message translates to:
  /// **'Algunos precios cambiaron. Revisa el carrito y confirma de nuevo.'**
  String get failurePriceChanged;

  /// No description provided for @failurePaymentsMismatch.
  ///
  /// In es, this message translates to:
  /// **'La suma de los pagos debe ser igual al total.'**
  String get failurePaymentsMismatch;

  /// No description provided for @failureChangeOnNonCash.
  ///
  /// In es, this message translates to:
  /// **'Solo el pago en efectivo puede dar cambio.'**
  String get failureChangeOnNonCash;

  /// No description provided for @failureInvalidDiscount.
  ///
  /// In es, this message translates to:
  /// **'El descuento no puede ser mayor al subtotal.'**
  String get failureInvalidDiscount;

  /// No description provided for @failureMemberNotFound.
  ///
  /// In es, this message translates to:
  /// **'No encontramos a esa persona en el equipo.'**
  String get failureMemberNotFound;

  /// No description provided for @failureRoleNotFound.
  ///
  /// In es, this message translates to:
  /// **'No encontramos ese rol.'**
  String get failureRoleNotFound;

  /// No description provided for @failureLastOwnerCannotLeave.
  ///
  /// In es, this message translates to:
  /// **'No se puede cambiar ni quitar al dueño.'**
  String get failureLastOwnerCannotLeave;

  /// No description provided for @failureMemberInOtherBusiness.
  ///
  /// In es, this message translates to:
  /// **'Trabaja también en otro negocio: pide el cambio a soporte de Cumavi.'**
  String get failureMemberInOtherBusiness;

  /// No description provided for @failureCustomerNotFound.
  ///
  /// In es, this message translates to:
  /// **'No encontramos al cliente.'**
  String get failureCustomerNotFound;

  /// No description provided for @failureCustomerPhoneTaken.
  ///
  /// In es, this message translates to:
  /// **'Ya existe un cliente con ese celular.'**
  String get failureCustomerPhoneTaken;

  /// No description provided for @failureRoleInUse.
  ///
  /// In es, this message translates to:
  /// **'El rol tiene miembros: cámbiales el rol antes de borrarlo.'**
  String get failureRoleInUse;

  /// No description provided for @failureRoleNameTaken.
  ///
  /// In es, this message translates to:
  /// **'Ya hay un rol con ese nombre.'**
  String get failureRoleNameTaken;

  /// No description provided for @failureSystemRoleCannotBeDeleted.
  ///
  /// In es, this message translates to:
  /// **'Las plantillas se pueden editar, pero no borrar.'**
  String get failureSystemRoleCannotBeDeleted;

  /// No description provided for @failureUnknownPermission.
  ///
  /// In es, this message translates to:
  /// **'Uno de los permisos ya no existe: actualiza la app.'**
  String get failureUnknownPermission;

  /// No description provided for @failureRoleNameTooShort.
  ///
  /// In es, this message translates to:
  /// **'Escribe el nombre del rol (al menos 2 letras).'**
  String get failureRoleNameTooShort;

  /// No description provided for @failureRoleNeedsPermission.
  ///
  /// In es, this message translates to:
  /// **'Elige al menos un permiso.'**
  String get failureRoleNeedsPermission;

  /// No description provided for @failureWeakPin.
  ///
  /// In es, this message translates to:
  /// **'Usa de 4 a 6 números que no sean fáciles (ni 1111 ni 1234).'**
  String get failureWeakPin;

  /// No description provided for @failureInvalidPin.
  ///
  /// In es, this message translates to:
  /// **'PIN incorrecto.'**
  String get failureInvalidPin;

  /// No description provided for @failurePinLocked.
  ///
  /// In es, this message translates to:
  /// **'Demasiados intentos: el PIN quedó bloqueado por unos minutos.'**
  String get failurePinLocked;

  /// No description provided for @failurePinUserNotFound.
  ///
  /// In es, this message translates to:
  /// **'Esa persona ya no tiene PIN en este negocio.'**
  String get failurePinUserNotFound;

  /// No description provided for @failurePinMismatch.
  ///
  /// In es, this message translates to:
  /// **'Los dos PIN no coinciden.'**
  String get failurePinMismatch;

  /// No description provided for @failureCustomerNameTooShort.
  ///
  /// In es, this message translates to:
  /// **'Escribe el nombre del cliente (al menos 2 letras).'**
  String get failureCustomerNameTooShort;

  /// No description provided for @failureSupplierNotFound.
  ///
  /// In es, this message translates to:
  /// **'No encontramos al proveedor.'**
  String get failureSupplierNotFound;

  /// No description provided for @failureSupplierNameTaken.
  ///
  /// In es, this message translates to:
  /// **'Ya hay un proveedor con ese nombre.'**
  String get failureSupplierNameTaken;

  /// No description provided for @failureSupplierInactive.
  ///
  /// In es, this message translates to:
  /// **'Ese proveedor está desactivado: actívalo o elige otro.'**
  String get failureSupplierInactive;

  /// No description provided for @failureSupplierNameTooShort.
  ///
  /// In es, this message translates to:
  /// **'Escribe el nombre del proveedor (al menos 2 letras).'**
  String get failureSupplierNameTooShort;

  /// No description provided for @failurePurchaseOrderNotFound.
  ///
  /// In es, this message translates to:
  /// **'No encontramos la orden de compra.'**
  String get failurePurchaseOrderNotFound;

  /// No description provided for @failureInvalidPurchaseTransition.
  ///
  /// In es, this message translates to:
  /// **'La orden cambió de estado. Actualiza para ver cómo quedó.'**
  String get failureInvalidPurchaseTransition;

  /// No description provided for @failureReceiveQuantityExceeded.
  ///
  /// In es, this message translates to:
  /// **'Estás recibiendo más unidades de las que faltan en la orden.'**
  String get failureReceiveQuantityExceeded;

  /// No description provided for @failurePaymentExceedsDue.
  ///
  /// In es, this message translates to:
  /// **'Los pagos registrados superan lo que se le debería al proveedor.'**
  String get failurePaymentExceedsDue;

  /// No description provided for @failurePurchaseSupplierRequired.
  ///
  /// In es, this message translates to:
  /// **'Elige el proveedor de la orden.'**
  String get failurePurchaseSupplierRequired;

  /// No description provided for @failureStoreClosed.
  ///
  /// In es, this message translates to:
  /// **'La tienda está cerrada en este momento.'**
  String get failureStoreClosed;

  /// No description provided for @failureNotificationNotFound.
  ///
  /// In es, this message translates to:
  /// **'No encontramos la notificación.'**
  String get failureNotificationNotFound;

  /// No description provided for @failureFileNotFound.
  ///
  /// In es, this message translates to:
  /// **'No encontramos el archivo.'**
  String get failureFileNotFound;

  /// No description provided for @failureFileTooLarge.
  ///
  /// In es, this message translates to:
  /// **'La imagen pesa más de 5 MB.'**
  String get failureFileTooLarge;

  /// No description provided for @failureUnsupportedFileType.
  ///
  /// In es, this message translates to:
  /// **'Usa una imagen JPG, PNG o WebP.'**
  String get failureUnsupportedFileType;

  /// No description provided for @failureFullNameRequired.
  ///
  /// In es, this message translates to:
  /// **'Ingresa tu nombre y apellido.'**
  String get failureFullNameRequired;

  /// No description provided for @failureInvalidMobileNumber.
  ///
  /// In es, this message translates to:
  /// **'Ingresa un celular boliviano de 8 dígitos.'**
  String get failureInvalidMobileNumber;

  /// No description provided for @failureInvalidEmail.
  ///
  /// In es, this message translates to:
  /// **'Ingresa un correo válido.'**
  String get failureInvalidEmail;

  /// No description provided for @failurePasswordTooShort.
  ///
  /// In es, this message translates to:
  /// **'La contraseña debe tener al menos 8 caracteres.'**
  String get failurePasswordTooShort;

  /// No description provided for @failureVerificationCodeIncomplete.
  ///
  /// In es, this message translates to:
  /// **'Ingresa los 6 dígitos del código.'**
  String get failureVerificationCodeIncomplete;

  /// No description provided for @failureVerificationCodeInvalid.
  ///
  /// In es, this message translates to:
  /// **'El código no es correcto. Revisa el SMS.'**
  String get failureVerificationCodeInvalid;

  /// No description provided for @failureBusinessNameTooShort.
  ///
  /// In es, this message translates to:
  /// **'El nombre del negocio debe tener 3 caracteres.'**
  String get failureBusinessNameTooShort;

  /// No description provided for @failureSalesCategoryRequired.
  ///
  /// In es, this message translates to:
  /// **'Elige al menos una categoría.'**
  String get failureSalesCategoryRequired;

  /// No description provided for @failurePaymentMethodRequired.
  ///
  /// In es, this message translates to:
  /// **'Elige al menos un método de pago.'**
  String get failurePaymentMethodRequired;

  /// No description provided for @failureBusinessProfileRequired.
  ///
  /// In es, this message translates to:
  /// **'Primero registra los datos de tu negocio.'**
  String get failureBusinessProfileRequired;

  /// No description provided for @failureInvalidTaxId.
  ///
  /// In es, this message translates to:
  /// **'El NIT debe tener solo números (entre 5 y 15).'**
  String get failureInvalidTaxId;

  /// No description provided for @failureNegativeOpeningAmount.
  ///
  /// In es, this message translates to:
  /// **'El monto inicial no puede ser negativo.'**
  String get failureNegativeOpeningAmount;

  /// No description provided for @failureNegativeCountedCash.
  ///
  /// In es, this message translates to:
  /// **'El efectivo contado no puede ser negativo.'**
  String get failureNegativeCountedCash;

  /// No description provided for @failureCashSessionAlreadyOpen.
  ///
  /// In es, this message translates to:
  /// **'La caja ya está abierta.'**
  String get failureCashSessionAlreadyOpen;

  /// No description provided for @failureCashSessionNotOpen.
  ///
  /// In es, this message translates to:
  /// **'No hay una caja abierta.'**
  String get failureCashSessionNotOpen;

  /// No description provided for @failureProductNotFound.
  ///
  /// In es, this message translates to:
  /// **'No encontramos el producto.'**
  String get failureProductNotFound;

  /// No description provided for @failureProductNameTooShort.
  ///
  /// In es, this message translates to:
  /// **'El nombre del producto debe tener al menos 3 caracteres.'**
  String get failureProductNameTooShort;

  /// No description provided for @failureCategoryRequired.
  ///
  /// In es, this message translates to:
  /// **'Elige una categoría.'**
  String get failureCategoryRequired;

  /// No description provided for @failureCategoryNotFound.
  ///
  /// In es, this message translates to:
  /// **'La categoría seleccionada no existe.'**
  String get failureCategoryNotFound;

  /// No description provided for @failureCategoryNameInvalid.
  ///
  /// In es, this message translates to:
  /// **'El nombre de la categoría debe tener entre 2 y 30 caracteres.'**
  String get failureCategoryNameInvalid;

  /// No description provided for @failureCategoryNameTaken.
  ///
  /// In es, this message translates to:
  /// **'Ya tienes una categoría con ese nombre.'**
  String get failureCategoryNameTaken;

  /// No description provided for @failureInvalidSku.
  ///
  /// In es, this message translates to:
  /// **'El SKU debe tener de 2 a 32 letras sin tilde, números, guiones o puntos.'**
  String get failureInvalidSku;

  /// No description provided for @failureInvalidBarcode.
  ///
  /// In es, this message translates to:
  /// **'El código de barras debe tener de 4 a 32 letras o números.'**
  String get failureInvalidBarcode;

  /// No description provided for @failureProductCodeRepeated.
  ///
  /// In es, this message translates to:
  /// **'El código {code} está repetido en este producto.'**
  String failureProductCodeRepeated(String code);

  /// No description provided for @failureProductCodeTaken.
  ///
  /// In es, this message translates to:
  /// **'Ese código ya lo usa «{productName}».'**
  String failureProductCodeTaken(String productName);

  /// No description provided for @failureProductCodeTakenGeneric.
  ///
  /// In es, this message translates to:
  /// **'Ese código ya lo usa otro producto.'**
  String get failureProductCodeTakenGeneric;

  /// No description provided for @failureProductCodeNotFound.
  ///
  /// In es, this message translates to:
  /// **'Ningún producto tiene el código {code}.'**
  String failureProductCodeNotFound(String code);

  /// No description provided for @failureInvalidSalePrice.
  ///
  /// In es, this message translates to:
  /// **'El precio de venta debe ser mayor a 0.'**
  String get failureInvalidSalePrice;

  /// No description provided for @failureNegativeCostPrice.
  ///
  /// In es, this message translates to:
  /// **'El costo no puede ser negativo.'**
  String get failureNegativeCostPrice;

  /// No description provided for @failureNegativeStock.
  ///
  /// In es, this message translates to:
  /// **'La cantidad no puede ser negativa.'**
  String get failureNegativeStock;

  /// No description provided for @failureIncompleteVariantOptions.
  ///
  /// In es, this message translates to:
  /// **'Revisa las variantes: cada tipo necesita un nombre y al menos un valor, sin repetir.'**
  String get failureIncompleteVariantOptions;

  /// No description provided for @failureInsufficientStock.
  ///
  /// In es, this message translates to:
  /// **'No hay stock suficiente de {productName}.'**
  String failureInsufficientStock(String productName);

  /// No description provided for @failureInsufficientStockGeneric.
  ///
  /// In es, this message translates to:
  /// **'No hay stock suficiente para esta venta.'**
  String get failureInsufficientStockGeneric;

  /// No description provided for @failureCameraPermissionDenied.
  ///
  /// In es, this message translates to:
  /// **'Permite el acceso a la cámara y a las fotos en los ajustes.'**
  String get failureCameraPermissionDenied;

  /// No description provided for @failureCameraUnavailable.
  ///
  /// In es, this message translates to:
  /// **'No pudimos abrir la cámara. Intenta nuevamente.'**
  String get failureCameraUnavailable;

  /// No description provided for @failureBackgroundRemovalFailed.
  ///
  /// In es, this message translates to:
  /// **'No pudimos quitar el fondo. Prueba con otra foto o más luz.'**
  String get failureBackgroundRemovalFailed;

  /// No description provided for @failureSaleNotFound.
  ///
  /// In es, this message translates to:
  /// **'No encontramos la venta.'**
  String get failureSaleNotFound;

  /// No description provided for @failureEmptyCart.
  ///
  /// In es, this message translates to:
  /// **'Agrega al menos un producto para cobrar.'**
  String get failureEmptyCart;

  /// No description provided for @failureInsufficientPayment.
  ///
  /// In es, this message translates to:
  /// **'El monto recibido es menor al total.'**
  String get failureInsufficientPayment;

  /// No description provided for @failureCashSessionRequired.
  ///
  /// In es, this message translates to:
  /// **'Abre la caja antes de registrar una venta.'**
  String get failureCashSessionRequired;

  /// No description provided for @failureInvalidCopies.
  ///
  /// In es, this message translates to:
  /// **'Puedes imprimir entre 1 y {maxCopies} copias.'**
  String failureInvalidCopies(String maxCopies);

  /// No description provided for @failurePrintersUnavailable.
  ///
  /// In es, this message translates to:
  /// **'No pudimos leer las impresoras vinculadas.'**
  String get failurePrintersUnavailable;

  /// No description provided for @failureBluetoothPermissionDenied.
  ///
  /// In es, this message translates to:
  /// **'Permite el acceso a dispositivos cercanos para usar la impresora.'**
  String get failureBluetoothPermissionDenied;

  /// No description provided for @failureBluetoothDisabled.
  ///
  /// In es, this message translates to:
  /// **'Activa el Bluetooth para imprimir.'**
  String get failureBluetoothDisabled;

  /// No description provided for @failurePrinterUnreachable.
  ///
  /// In es, this message translates to:
  /// **'No pudimos conectar con {printerName}. Revisa que esté encendida y cerca.'**
  String failurePrinterUnreachable(String printerName);

  /// No description provided for @failurePrinterNotResponding.
  ///
  /// In es, this message translates to:
  /// **'La impresora no respondió. Intenta nuevamente.'**
  String get failurePrinterNotResponding;

  /// No description provided for @failurePrinterTimeout.
  ///
  /// In es, this message translates to:
  /// **'La impresora tardó demasiado en responder.'**
  String get failurePrinterTimeout;

  /// No description provided for @failurePrintFailed.
  ///
  /// In es, this message translates to:
  /// **'No pudimos imprimir el comprobante.'**
  String get failurePrintFailed;

  /// No description provided for @failureShareFailed.
  ///
  /// In es, this message translates to:
  /// **'No pudimos compartir el comprobante.'**
  String get failureShareFailed;

  /// No description provided for @failureWhatsAppUnavailable.
  ///
  /// In es, this message translates to:
  /// **'No encontramos WhatsApp en este celular.'**
  String get failureWhatsAppUnavailable;

  /// No description provided for @failureEmailAppUnavailable.
  ///
  /// In es, this message translates to:
  /// **'No hay una app de correo configurada.'**
  String get failureEmailAppUnavailable;

  /// No description provided for @failurePhotoLibraryPermissionDenied.
  ///
  /// In es, this message translates to:
  /// **'Permite el acceso a tus fotos para guardar.'**
  String get failurePhotoLibraryPermissionDenied;

  /// Bottom navigation: dashboard tab.
  ///
  /// In es, this message translates to:
  /// **'Inicio'**
  String get shellHome;

  /// Bottom navigation: sales tab.
  ///
  /// In es, this message translates to:
  /// **'Ventas'**
  String get shellSales;

  /// Bottom navigation: inventory tab.
  ///
  /// In es, this message translates to:
  /// **'Inventario'**
  String get shellInventory;

  /// Tooltip of the close (x) button of bottom sheets and full-screen forms.
  ///
  /// In es, this message translates to:
  /// **'Cerrar'**
  String get commonCloseTooltip;

  /// Tooltip of the barcode scanner button inside the search bar.
  ///
  /// In es, this message translates to:
  /// **'Escanear código'**
  String get commonScanBarcodeTooltip;

  /// Quantity stepper: tooltip of the minus button when it deletes the line (quantity 1).
  ///
  /// In es, this message translates to:
  /// **'Quitar'**
  String get commonQuantityRemoveTooltip;

  /// Quantity stepper: tooltip of the minus button.
  ///
  /// In es, this message translates to:
  /// **'Restar uno'**
  String get commonQuantityDecrementTooltip;

  /// Quantity stepper: tooltip of the plus button.
  ///
  /// In es, this message translates to:
  /// **'Sumar uno'**
  String get commonQuantityIncrementTooltip;

  /// Step header of multi-step flows (registration). Rendered bold, followed by commonStepProgressLabel in a lighter style: "Paso 1 de 4 · Tu cuenta".
  ///
  /// In es, this message translates to:
  /// **'Paso {current} de {total}'**
  String commonStepProgress(int current, int total);

  /// Name of the current step, rendered right after commonStepProgress in a lighter style (hence the leading separator).
  ///
  /// In es, this message translates to:
  /// **' · {label}'**
  String commonStepProgressLabel(String label);

  /// No description provided for @authEmailLabel.
  ///
  /// In es, this message translates to:
  /// **'Correo electrónico'**
  String get authEmailLabel;

  /// Example address shown as the email field placeholder.
  ///
  /// In es, this message translates to:
  /// **'tucorreo@gmail.com'**
  String get authEmailHint;

  /// No description provided for @authPasswordLabel.
  ///
  /// In es, this message translates to:
  /// **'Contraseña'**
  String get authPasswordLabel;

  /// No description provided for @authCreateAccount.
  ///
  /// In es, this message translates to:
  /// **'Crear cuenta'**
  String get authCreateAccount;

  /// No description provided for @authSignIn.
  ///
  /// In es, this message translates to:
  /// **'Iniciar sesión'**
  String get authSignIn;

  /// No description provided for @authSignInTitle.
  ///
  /// In es, this message translates to:
  /// **'Hola de nuevo'**
  String get authSignInTitle;

  /// No description provided for @authSignInSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Ingresa para abrir tu caja y empezar a vender.'**
  String get authSignInSubtitle;

  /// No description provided for @authSignInPasswordHint.
  ///
  /// In es, this message translates to:
  /// **'Mínimo 8 caracteres'**
  String get authSignInPasswordHint;

  /// No description provided for @authSignInShowPassword.
  ///
  /// In es, this message translates to:
  /// **'Mostrar contraseña'**
  String get authSignInShowPassword;

  /// No description provided for @authSignInHidePassword.
  ///
  /// In es, this message translates to:
  /// **'Ocultar contraseña'**
  String get authSignInHidePassword;

  /// No description provided for @authSignInForgotPassword.
  ///
  /// In es, this message translates to:
  /// **'¿Olvidaste tu contraseña?'**
  String get authSignInForgotPassword;

  /// Followed on the same line by the underlined authCreateAccount link.
  ///
  /// In es, this message translates to:
  /// **'¿Aún no tienes cuenta?'**
  String get authSignInNoAccountPrompt;

  /// Name of registration step 1, shown next to "Paso 1 de 4".
  ///
  /// In es, this message translates to:
  /// **'Tu cuenta'**
  String get authRegisterStepLabel;

  /// No description provided for @authRegisterTitle.
  ///
  /// In es, this message translates to:
  /// **'Crea tu cuenta'**
  String get authRegisterTitle;

  /// No description provided for @authRegisterSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Registra tu negocio y vende desde tu celular.'**
  String get authRegisterSubtitle;

  /// No description provided for @authRegisterFullNameLabel.
  ///
  /// In es, this message translates to:
  /// **'Nombre y apellido'**
  String get authRegisterFullNameLabel;

  /// No description provided for @authRegisterFullNameHint.
  ///
  /// In es, this message translates to:
  /// **'Ej. Carla Mamani'**
  String get authRegisterFullNameHint;

  /// No description provided for @authRegisterPhoneHelper.
  ///
  /// In es, this message translates to:
  /// **'Te enviaremos un código por SMS para verificarlo.'**
  String get authRegisterPhoneHelper;

  /// Terms checkbox, span 1 of 4: authRegisterTermsPrefix + authRegisterTermsLink (underlined) + authRegisterTermsConnector + authRegisterPrivacyPolicyLink (underlined) = "Acepto los Términos y la Política de privacidad". Keep the surrounding spaces.
  ///
  /// In es, this message translates to:
  /// **'Acepto los '**
  String get authRegisterTermsPrefix;

  /// Terms checkbox, span 2 of 4 (underlined). See authRegisterTermsPrefix.
  ///
  /// In es, this message translates to:
  /// **'Términos'**
  String get authRegisterTermsLink;

  /// Terms checkbox, span 3 of 4. See authRegisterTermsPrefix. Keep the surrounding spaces.
  ///
  /// In es, this message translates to:
  /// **' y la '**
  String get authRegisterTermsConnector;

  /// Terms checkbox, span 4 of 4 (underlined). See authRegisterTermsPrefix.
  ///
  /// In es, this message translates to:
  /// **'Política de privacidad'**
  String get authRegisterPrivacyPolicyLink;

  /// Followed on the same line by the underlined authSignIn link.
  ///
  /// In es, this message translates to:
  /// **'¿Ya tienes cuenta?'**
  String get authRegisterHaveAccountPrompt;

  /// Name of registration step 3, shown next to "Paso 3 de 4".
  ///
  /// In es, this message translates to:
  /// **'Tu negocio'**
  String get authBusinessProfileStepLabel;

  /// No description provided for @authBusinessProfileTitle.
  ///
  /// In es, this message translates to:
  /// **'Sobre tu negocio'**
  String get authBusinessProfileTitle;

  /// No description provided for @authBusinessProfileSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Lo usamos en tu POS y en tus comprobantes.'**
  String get authBusinessProfileSubtitle;

  /// No description provided for @authBusinessProfileLogoTitle.
  ///
  /// In es, this message translates to:
  /// **'Logo del negocio'**
  String get authBusinessProfileLogoTitle;

  /// No description provided for @authBusinessProfileLogoReady.
  ///
  /// In es, this message translates to:
  /// **'Listo. Toca para cambiarlo.'**
  String get authBusinessProfileLogoReady;

  /// No description provided for @authBusinessProfileLogoOptional.
  ///
  /// In es, this message translates to:
  /// **'Opcional. Aparece en tus comprobantes.'**
  String get authBusinessProfileLogoOptional;

  /// No description provided for @authBusinessProfileLogoSourceSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Aparece en tus comprobantes y en tu catálogo.'**
  String get authBusinessProfileLogoSourceSubtitle;

  /// No description provided for @authBusinessProfileNameLabel.
  ///
  /// In es, this message translates to:
  /// **'Nombre del negocio'**
  String get authBusinessProfileNameLabel;

  /// No description provided for @authBusinessProfileNameHint.
  ///
  /// In es, this message translates to:
  /// **'Ej. Illimani Store'**
  String get authBusinessProfileNameHint;

  /// No description provided for @authBusinessProfileTypeLabel.
  ///
  /// In es, this message translates to:
  /// **'Tipo de negocio'**
  String get authBusinessProfileTypeLabel;

  /// No description provided for @authBusinessProfileDepartmentLabel.
  ///
  /// In es, this message translates to:
  /// **'Departamento'**
  String get authBusinessProfileDepartmentLabel;

  /// No description provided for @authBusinessTypeClothingAndFootwear.
  ///
  /// In es, this message translates to:
  /// **'Ropa y calzado'**
  String get authBusinessTypeClothingAndFootwear;

  /// No description provided for @authBusinessTypeNeighborhoodStore.
  ///
  /// In es, this message translates to:
  /// **'Tienda de barrio'**
  String get authBusinessTypeNeighborhoodStore;

  /// No description provided for @authBusinessTypeFoodAndDrinks.
  ///
  /// In es, this message translates to:
  /// **'Comida y bebidas'**
  String get authBusinessTypeFoodAndDrinks;

  /// No description provided for @authBusinessTypeBeautyAndCare.
  ///
  /// In es, this message translates to:
  /// **'Belleza y cuidado'**
  String get authBusinessTypeBeautyAndCare;

  /// No description provided for @authBusinessTypeTechnology.
  ///
  /// In es, this message translates to:
  /// **'Tecnología'**
  String get authBusinessTypeTechnology;

  /// No description provided for @authBusinessTypeHardware.
  ///
  /// In es, this message translates to:
  /// **'Ferretería'**
  String get authBusinessTypeHardware;

  /// No description provided for @authBusinessTypePets.
  ///
  /// In es, this message translates to:
  /// **'Mascotas'**
  String get authBusinessTypePets;

  /// No description provided for @authBusinessTypeOther.
  ///
  /// In es, this message translates to:
  /// **'Otro'**
  String get authBusinessTypeOther;

  /// Name of registration step 4, shown next to "Paso 4 de 4".
  ///
  /// In es, this message translates to:
  /// **'Cómo vendes'**
  String get authSalesSetupStepLabel;

  /// No description provided for @authSalesSetupTitle.
  ///
  /// In es, this message translates to:
  /// **'Últimos detalles'**
  String get authSalesSetupTitle;

  /// No description provided for @authSalesSetupSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Puedes cambiarlos cuando quieras.'**
  String get authSalesSetupSubtitle;

  /// No description provided for @authSalesSetupCategoriesTitle.
  ///
  /// In es, this message translates to:
  /// **'Categorías de tu inventario'**
  String get authSalesSetupCategoriesTitle;

  /// Followed by the business type name in a stronger style ("Sugeridas para Ropa y calzado"). Keep the trailing space.
  ///
  /// In es, this message translates to:
  /// **'Sugeridas para '**
  String get authSalesSetupSuggestedFor;

  /// No description provided for @authSalesSetupPaymentMethodsTitle.
  ///
  /// In es, this message translates to:
  /// **'¿Cómo te pagan tus clientes?'**
  String get authSalesSetupPaymentMethodsTitle;

  /// No description provided for @authSalesSetupPaymentMethodsSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Aparecerán al momento de cobrar.'**
  String get authSalesSetupPaymentMethodsSubtitle;

  /// Bolivian tax identification number.
  ///
  /// In es, this message translates to:
  /// **'NIT'**
  String get authSalesSetupTaxIdLabel;

  /// No description provided for @authSalesSetupTaxIdOptional.
  ///
  /// In es, this message translates to:
  /// **'(opcional)'**
  String get authSalesSetupTaxIdOptional;

  /// No description provided for @authSalesSetupTaxIdHelper.
  ///
  /// In es, this message translates to:
  /// **'Si lo agregas, se muestra en tus comprobantes.'**
  String get authSalesSetupTaxIdHelper;

  /// No description provided for @authSalesSetupTaxIdHint.
  ///
  /// In es, this message translates to:
  /// **'Número de NIT'**
  String get authSalesSetupTaxIdHint;

  /// No description provided for @authSalesSetupSubmit.
  ///
  /// In es, this message translates to:
  /// **'Terminar registro'**
  String get authSalesSetupSubmit;

  /// Used in the title when the business has no name yet.
  ///
  /// In es, this message translates to:
  /// **'Tu negocio'**
  String get authBusinessReadyDefaultName;

  /// No description provided for @authBusinessReadyTitle.
  ///
  /// In es, this message translates to:
  /// **'¡{businessName} está lista!'**
  String authBusinessReadyTitle(String businessName);

  /// No description provided for @authBusinessReadySubtitle.
  ///
  /// In es, this message translates to:
  /// **'Tu cuenta y tu punto de venta ya están configurados.'**
  String get authBusinessReadySubtitle;

  /// No description provided for @authBusinessReadyFirstStepsTitle.
  ///
  /// In es, this message translates to:
  /// **'Primeros pasos'**
  String get authBusinessReadyFirstStepsTitle;

  /// No description provided for @authBusinessReadyStepAccountTitle.
  ///
  /// In es, this message translates to:
  /// **'Crear tu cuenta'**
  String get authBusinessReadyStepAccountTitle;

  /// No description provided for @authBusinessReadyStepAccountDone.
  ///
  /// In es, this message translates to:
  /// **'Listo'**
  String get authBusinessReadyStepAccountDone;

  /// No description provided for @authBusinessReadyStepProductsTitle.
  ///
  /// In es, this message translates to:
  /// **'Agrega tus productos'**
  String get authBusinessReadyStepProductsTitle;

  /// No description provided for @authBusinessReadyStepProductsSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Con foto, precio y cantidad'**
  String get authBusinessReadyStepProductsSubtitle;

  /// No description provided for @authBusinessReadyStepSellTitle.
  ///
  /// In es, this message translates to:
  /// **'Abre tu caja y vende'**
  String get authBusinessReadyStepSellTitle;

  /// No description provided for @authBusinessReadyStepSellSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Registra tu primera venta'**
  String get authBusinessReadyStepSellSubtitle;

  /// No description provided for @authBusinessReadyAddFirstProduct.
  ///
  /// In es, this message translates to:
  /// **'Agregar mi primer producto'**
  String get authBusinessReadyAddFirstProduct;

  /// No description provided for @authBusinessReadyGoHome.
  ///
  /// In es, this message translates to:
  /// **'Ir al inicio'**
  String get authBusinessReadyGoHome;

  /// No description provided for @dashboardLoadError.
  ///
  /// In es, this message translates to:
  /// **'No pudimos cargar el resumen del día.'**
  String get dashboardLoadError;

  /// No description provided for @dashboardNotificationsTooltip.
  ///
  /// In es, this message translates to:
  /// **'Notificaciones'**
  String get dashboardNotificationsTooltip;

  /// No description provided for @dashboardNoNotifications.
  ///
  /// In es, this message translates to:
  /// **'No tienes notificaciones nuevas.'**
  String get dashboardNoNotifications;

  /// Home greeting when the user's first name is unknown.
  ///
  /// In es, this message translates to:
  /// **'Hola'**
  String get dashboardGreeting;

  /// No description provided for @dashboardGreetingWithName.
  ///
  /// In es, this message translates to:
  /// **'Hola, {firstName}'**
  String dashboardGreetingWithName(String firstName);

  /// No description provided for @dashboardLowStockTitle.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{1 producto con stock bajo} other{{count} productos con stock bajo}}'**
  String dashboardLowStockTitle(int count);

  /// No description provided for @dashboardLowStockSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Revisa tu inventario'**
  String get dashboardLowStockSubtitle;

  /// No description provided for @dashboardCashCardNoShifts.
  ///
  /// In es, this message translates to:
  /// **'Sin turnos'**
  String get dashboardCashCardNoShifts;

  /// No description provided for @dashboardCashCardTodaySales.
  ///
  /// In es, this message translates to:
  /// **'Ventas de hoy'**
  String get dashboardCashCardTodaySales;

  /// Caption under the number of sales made today.
  ///
  /// In es, this message translates to:
  /// **'Ventas'**
  String get dashboardCashCardSalesMetric;

  /// Caption under the average amount per sale ('prom.' = promedio).
  ///
  /// In es, this message translates to:
  /// **'Ticket prom.'**
  String get dashboardCashCardAverageTicketMetric;

  /// Caption under the cash currently in the drawer.
  ///
  /// In es, this message translates to:
  /// **'En caja'**
  String get dashboardCashCardCashInDrawerMetric;

  /// No description provided for @dashboardCashCardNewSale.
  ///
  /// In es, this message translates to:
  /// **'Nueva venta'**
  String get dashboardCashCardNewSale;

  /// No description provided for @dashboardCashCardOpenCashRegister.
  ///
  /// In es, this message translates to:
  /// **'Abrir caja'**
  String get dashboardCashCardOpenCashRegister;

  /// No description provided for @dashboardCashCardOpenSince.
  ///
  /// In es, this message translates to:
  /// **'Caja abierta · desde {time}'**
  String dashboardCashCardOpenSince(String time);

  /// No description provided for @dashboardCashCardClosed.
  ///
  /// In es, this message translates to:
  /// **'Caja cerrada'**
  String get dashboardCashCardClosed;

  /// No description provided for @dashboardPaymentBreakdownTitle.
  ///
  /// In es, this message translates to:
  /// **'Métodos de pago'**
  String get dashboardPaymentBreakdownTitle;

  /// Period the payment method breakdown covers.
  ///
  /// In es, this message translates to:
  /// **'Hoy'**
  String get dashboardPaymentBreakdownPeriod;

  /// No description provided for @dashboardPaymentBreakdownEmpty.
  ///
  /// In es, this message translates to:
  /// **'Aún no registraste ventas hoy.'**
  String get dashboardPaymentBreakdownEmpty;

  /// Header of the sales tab while the cash drawer is open.
  ///
  /// In es, this message translates to:
  /// **'Venta'**
  String get salesSaleTitle;

  /// Sale identifier shown under screen titles.
  ///
  /// In es, this message translates to:
  /// **'Venta {number}'**
  String salesSaleNumber(String number);

  /// Status pill on the sales header; tapping it manages the cash drawer.
  ///
  /// In es, this message translates to:
  /// **'Caja abierta'**
  String get salesCashRegisterOpenStatus;

  /// No description provided for @salesSearchProductHint.
  ///
  /// In es, this message translates to:
  /// **'Buscar producto'**
  String get salesSearchProductHint;

  /// Bold first part of the cart header, followed by salesCartItemCountSuffix in a lighter style.
  ///
  /// In es, this message translates to:
  /// **'Carrito'**
  String get salesCartTitle;

  /// Lighter second part of the cart header, right after salesCartTitle: "Carrito · 3 artículos". Keep the leading space.
  ///
  /// In es, this message translates to:
  /// **' · {items}'**
  String salesCartItemCountSuffix(String items);

  /// No description provided for @salesCartClearButton.
  ///
  /// In es, this message translates to:
  /// **'Vaciar'**
  String get salesCartClearButton;

  /// No description provided for @salesCartEmptyTitle.
  ///
  /// In es, this message translates to:
  /// **'El carrito está vacío'**
  String get salesCartEmptyTitle;

  /// No description provided for @salesCartEmptyMessage.
  ///
  /// In es, this message translates to:
  /// **'Busca o escanea un producto para empezar la venta.'**
  String get salesCartEmptyMessage;

  /// No description provided for @salesCartBrowseByCategory.
  ///
  /// In es, this message translates to:
  /// **'Explorar por categoría'**
  String get salesCartBrowseByCategory;

  /// Snackbar when the cart already holds all the stock of a product.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{Solo queda 1 unidad de {productName}.} other{Solo quedan {count} unidades de {productName}.}}'**
  String salesStockLimitMessage(int count, String productName);

  /// Snackbar when the seller tries to add a product with no stock.
  ///
  /// In es, this message translates to:
  /// **'{productName} está agotado.'**
  String salesProductSoldOutMessage(String productName);

  /// Summary panel while the cart is empty.
  ///
  /// In es, this message translates to:
  /// **'Total · {items}'**
  String salesSummaryTotalItems(String items);

  /// Summary panel; followed by the subtotal amount in bold. Keep the trailing space.
  ///
  /// In es, this message translates to:
  /// **'Subtotal '**
  String get salesSummarySubtotalLabel;

  /// Opens the discount sheet while no discount is applied.
  ///
  /// In es, this message translates to:
  /// **'Descuento'**
  String get salesSummaryDiscountButton;

  /// Main button of the summary panel; the total is shown next to it.
  ///
  /// In es, this message translates to:
  /// **'Cobrar'**
  String get salesSummaryChargeButton;

  /// No description provided for @salesDiscountSheetTitle.
  ///
  /// In es, this message translates to:
  /// **'Aplicar descuento'**
  String get salesDiscountSheetTitle;

  /// No description provided for @salesDiscountSheetSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Se resta del total de la venta.'**
  String get salesDiscountSheetSubtitle;

  /// No description provided for @salesDiscountSheetAmountLabel.
  ///
  /// In es, this message translates to:
  /// **'Monto del descuento'**
  String get salesDiscountSheetAmountLabel;

  /// No description provided for @salesDiscountSheetApplyButton.
  ///
  /// In es, this message translates to:
  /// **'Aplicar'**
  String get salesDiscountSheetApplyButton;

  /// Product count on a category shortcut of the empty cart.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{1 producto} other{{count} productos}}'**
  String salesCategoryProductCount(int count);

  /// No description provided for @salesProductSoldOutBadge.
  ///
  /// In es, this message translates to:
  /// **'Agotado'**
  String get salesProductSoldOutBadge;

  /// No description provided for @salesProductInStock.
  ///
  /// In es, this message translates to:
  /// **'{count} en stock'**
  String salesProductInStock(int count);

  /// No description provided for @salesProductOutOfStock.
  ///
  /// In es, this message translates to:
  /// **'Sin stock'**
  String get salesProductOutOfStock;

  /// No description provided for @salesProductAddTooltip.
  ///
  /// In es, this message translates to:
  /// **'Agregar {productName}'**
  String salesProductAddTooltip(String productName);

  /// Unit price under a cart line ("c/u" = cada uno).
  ///
  /// In es, this message translates to:
  /// **'{price} c/u'**
  String salesCartLineUnitPrice(String price);

  /// No description provided for @salesSearchBackTooltip.
  ///
  /// In es, this message translates to:
  /// **'Volver a la venta'**
  String get salesSearchBackTooltip;

  /// No description provided for @salesSearchHint.
  ///
  /// In es, this message translates to:
  /// **'Nombre o código'**
  String get salesSearchHint;

  /// Category filter chip that shows every product.
  ///
  /// In es, this message translates to:
  /// **'Todos'**
  String get salesSearchAllCategories;

  /// No description provided for @salesSearchNoResultsTitle.
  ///
  /// In es, this message translates to:
  /// **'Sin resultados'**
  String get salesSearchNoResultsTitle;

  /// No description provided for @salesSearchNoResultsMessage.
  ///
  /// In es, this message translates to:
  /// **'Prueba con otro nombre o cambia de categoría.'**
  String get salesSearchNoResultsMessage;

  /// No description provided for @salesSearchViewSaleButton.
  ///
  /// In es, this message translates to:
  /// **'Ver venta'**
  String get salesSearchViewSaleButton;

  /// No description provided for @salesCheckoutTitle.
  ///
  /// In es, this message translates to:
  /// **'Cobrar venta'**
  String get salesCheckoutTitle;

  /// No description provided for @salesCheckoutSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Nueva venta · {items}'**
  String salesCheckoutSubtitle(String items);

  /// No description provided for @salesCheckoutTotalLabel.
  ///
  /// In es, this message translates to:
  /// **'Total a cobrar'**
  String get salesCheckoutTotalLabel;

  /// No description provided for @salesCheckoutSeeDetailButton.
  ///
  /// In es, this message translates to:
  /// **'Ver detalle'**
  String get salesCheckoutSeeDetailButton;

  /// No description provided for @salesCheckoutPaymentMethodLabel.
  ///
  /// In es, this message translates to:
  /// **'Método de pago'**
  String get salesCheckoutPaymentMethodLabel;

  /// No description provided for @salesCheckoutAmountReceivedLabel.
  ///
  /// In es, this message translates to:
  /// **'Monto recibido'**
  String get salesCheckoutAmountReceivedLabel;

  /// Quick amount chip that fills in the exact total.
  ///
  /// In es, this message translates to:
  /// **'Exacto'**
  String get salesCheckoutExactAmount;

  /// No description provided for @salesCheckoutChangeTitle.
  ///
  /// In es, this message translates to:
  /// **'Cambio a devolver'**
  String get salesCheckoutChangeTitle;

  /// No description provided for @salesCheckoutConfirmButton.
  ///
  /// In es, this message translates to:
  /// **'Confirmar cobro'**
  String get salesCheckoutConfirmButton;

  /// No description provided for @salesCompletedTitle.
  ///
  /// In es, this message translates to:
  /// **'Venta registrada'**
  String get salesCompletedTitle;

  /// No description provided for @salesCompletedSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Venta {number} · {date}, {time}'**
  String salesCompletedSubtitle(String number, String date, String time);

  /// No description provided for @salesCompletedDetailTitle.
  ///
  /// In es, this message translates to:
  /// **'Detalle'**
  String get salesCompletedDetailTitle;

  /// No description provided for @salesCompletedTotalLabel.
  ///
  /// In es, this message translates to:
  /// **'Total'**
  String get salesCompletedTotalLabel;

  /// No description provided for @salesCompletedReceivedLabel.
  ///
  /// In es, this message translates to:
  /// **'Recibido'**
  String get salesCompletedReceivedLabel;

  /// No description provided for @salesCompletedChangeLabel.
  ///
  /// In es, this message translates to:
  /// **'Cambio'**
  String get salesCompletedChangeLabel;

  /// No description provided for @salesCompletedNewSaleButton.
  ///
  /// In es, this message translates to:
  /// **'Nueva venta'**
  String get salesCompletedNewSaleButton;

  /// No description provided for @salesCompletedGoHomeButton.
  ///
  /// In es, this message translates to:
  /// **'Volver al inicio'**
  String get salesCompletedGoHomeButton;

  /// Action that opens the receipt of the sale.
  ///
  /// In es, this message translates to:
  /// **'Comprobante'**
  String get salesReceiptActionView;

  /// Action that opens the print sheet of the receipt.
  ///
  /// In es, this message translates to:
  /// **'Imprimir'**
  String get salesReceiptActionPrint;

  /// Action that opens the share sheet of the receipt.
  ///
  /// In es, this message translates to:
  /// **'Compartir'**
  String get salesReceiptActionShare;

  /// No description provided for @salesReceiptScreenTitle.
  ///
  /// In es, this message translates to:
  /// **'Comprobante'**
  String get salesReceiptScreenTitle;

  /// Store location on the on-screen receipt header. {country} is receiptCountry.
  ///
  /// In es, this message translates to:
  /// **'{department}, {country}'**
  String salesReceiptStoreLocation(String department, String country);

  /// On-screen receipt header line when the store has a tax id. {location} is the store location and {taxId} is receiptTaxId.
  ///
  /// In es, this message translates to:
  /// **'{location} · {taxId}'**
  String salesReceiptStoreDetails(String location, String taxId);

  /// No description provided for @salesPrintSheetTitle.
  ///
  /// In es, this message translates to:
  /// **'Imprimir comprobante'**
  String get salesPrintSheetTitle;

  /// No description provided for @salesPrintSheetSubtitle.
  ///
  /// In es, this message translates to:
  /// **'N° {number} · {total}'**
  String salesPrintSheetSubtitle(String number, String total);

  /// No description provided for @salesPrintSheetPrinterLabel.
  ///
  /// In es, this message translates to:
  /// **'Impresora'**
  String get salesPrintSheetPrinterLabel;

  /// No description provided for @salesPrintSheetNoPrinters.
  ///
  /// In es, this message translates to:
  /// **'No hay impresoras vinculadas. Vincula tu impresora térmica desde los ajustes de Bluetooth del celular.'**
  String get salesPrintSheetNoPrinters;

  /// No description provided for @salesPrintSheetSearchPrinters.
  ///
  /// In es, this message translates to:
  /// **'Buscar impresoras vinculadas'**
  String get salesPrintSheetSearchPrinters;

  /// No description provided for @salesPrintSheetPaperLabel.
  ///
  /// In es, this message translates to:
  /// **'Papel'**
  String get salesPrintSheetPaperLabel;

  /// No description provided for @salesPrintSheetCopiesLabel.
  ///
  /// In es, this message translates to:
  /// **'Copias'**
  String get salesPrintSheetCopiesLabel;

  /// No description provided for @salesPrintSheetPrintButton.
  ///
  /// In es, this message translates to:
  /// **'Imprimir'**
  String get salesPrintSheetPrintButton;

  /// No description provided for @salesPrintSheetPrintedMessage.
  ///
  /// In es, this message translates to:
  /// **'Comprobante enviado a la impresora.'**
  String get salesPrintSheetPrintedMessage;

  /// No description provided for @salesShareSheetTitle.
  ///
  /// In es, this message translates to:
  /// **'Compartir comprobante'**
  String get salesShareSheetTitle;

  /// No description provided for @salesShareSheetReceiptSummary.
  ///
  /// In es, this message translates to:
  /// **'{total} · {paymentMethod} · {items}'**
  String salesShareSheetReceiptSummary(
    String total,
    String paymentMethod,
    String items,
  );

  /// No description provided for @salesShareSheetFormatLabel.
  ///
  /// In es, this message translates to:
  /// **'Formato'**
  String get salesShareSheetFormatLabel;

  /// No description provided for @salesShareSheetImageFormat.
  ///
  /// In es, this message translates to:
  /// **'Imagen'**
  String get salesShareSheetImageFormat;

  /// No description provided for @salesShareSheetWhatsAppLabel.
  ///
  /// In es, this message translates to:
  /// **'Enviar al WhatsApp del cliente'**
  String get salesShareSheetWhatsAppLabel;

  /// No description provided for @salesShareSheetPhoneHint.
  ///
  /// In es, this message translates to:
  /// **'Número de celular'**
  String get salesShareSheetPhoneHint;

  /// No description provided for @salesShareSheetWhatsAppTooltip.
  ///
  /// In es, this message translates to:
  /// **'Enviar por WhatsApp'**
  String get salesShareSheetWhatsAppTooltip;

  /// No description provided for @salesShareSheetWhatsAppHint.
  ///
  /// In es, this message translates to:
  /// **'Se envía el detalle de la venta como mensaje.'**
  String get salesShareSheetWhatsAppHint;

  /// Share destination that saves the receipt on the device.
  ///
  /// In es, this message translates to:
  /// **'Guardar'**
  String get salesShareSheetSaveTarget;

  /// No description provided for @salesShareSheetEmailTarget.
  ///
  /// In es, this message translates to:
  /// **'Correo'**
  String get salesShareSheetEmailTarget;

  /// No description provided for @salesShareSheetOtherAppsTarget.
  ///
  /// In es, this message translates to:
  /// **'Otras apps'**
  String get salesShareSheetOtherAppsTarget;

  /// No description provided for @salesShareSheetWhatsAppOpening.
  ///
  /// In es, this message translates to:
  /// **'Abriendo WhatsApp con el comprobante…'**
  String get salesShareSheetWhatsAppOpening;

  /// No description provided for @salesShareSheetEmailOpening.
  ///
  /// In es, this message translates to:
  /// **'Abriendo tu app de correo…'**
  String get salesShareSheetEmailOpening;

  /// No description provided for @salesShareSheetSaved.
  ///
  /// In es, this message translates to:
  /// **'Comprobante guardado.'**
  String get salesShareSheetSaved;

  /// No description provided for @salesShareSheetReady.
  ///
  /// In es, this message translates to:
  /// **'Comprobante listo para compartir.'**
  String get salesShareSheetReady;

  /// No description provided for @receiptNumberLabel.
  ///
  /// In es, this message translates to:
  /// **'Comprobante N°'**
  String get receiptNumberLabel;

  /// No description provided for @receiptNumberTitle.
  ///
  /// In es, this message translates to:
  /// **'Comprobante N° {number}'**
  String receiptNumberTitle(String number);

  /// No description provided for @receiptDocumentTitle.
  ///
  /// In es, this message translates to:
  /// **'Comprobante {number}'**
  String receiptDocumentTitle(String number);

  /// No description provided for @receiptEmailSubject.
  ///
  /// In es, this message translates to:
  /// **'Comprobante N° {number} · {businessName}'**
  String receiptEmailSubject(String number, String businessName);

  /// Name of exported receipt files, without extension.
  ///
  /// In es, this message translates to:
  /// **'comprobante-{number}'**
  String receiptFileName(String number);

  /// No description provided for @receiptDateLabel.
  ///
  /// In es, this message translates to:
  /// **'Fecha'**
  String get receiptDateLabel;

  /// No description provided for @receiptCashierLabel.
  ///
  /// In es, this message translates to:
  /// **'Atendió'**
  String get receiptCashierLabel;

  /// No description provided for @receiptSubtotalLabel.
  ///
  /// In es, this message translates to:
  /// **'Subtotal'**
  String get receiptSubtotalLabel;

  /// No description provided for @receiptDiscountLabel.
  ///
  /// In es, this message translates to:
  /// **'Descuento'**
  String get receiptDiscountLabel;

  /// No description provided for @receiptTotalLabel.
  ///
  /// In es, this message translates to:
  /// **'TOTAL'**
  String get receiptTotalLabel;

  /// No description provided for @receiptChangeLabel.
  ///
  /// In es, this message translates to:
  /// **'Cambio'**
  String get receiptChangeLabel;

  /// No description provided for @receiptTaxId.
  ///
  /// In es, this message translates to:
  /// **'NIT {taxId}'**
  String receiptTaxId(String taxId);

  /// No description provided for @receiptCountry.
  ///
  /// In es, this message translates to:
  /// **'Bolivia'**
  String get receiptCountry;

  /// No description provided for @receiptThanks.
  ///
  /// In es, this message translates to:
  /// **'¡Gracias por tu compra!'**
  String get receiptThanks;

  /// No description provided for @receiptMadeWith.
  ///
  /// In es, this message translates to:
  /// **'Hecho con Cumavi POS'**
  String get receiptMadeWith;

  /// Followed by the Cumavi logo and the product name on the on-screen receipt.
  ///
  /// In es, this message translates to:
  /// **'Hecho con'**
  String get receiptMadeWithPrefix;

  /// Header of the Ventas tab while the cash drawer is closed (same name as the shellSales tab).
  ///
  /// In es, this message translates to:
  /// **'Ventas'**
  String get cashRegisterTitle;

  /// Status pill next to the header while the cash drawer is closed.
  ///
  /// In es, this message translates to:
  /// **'Caja cerrada'**
  String get cashRegisterClosedStatus;

  /// No description provided for @cashRegisterOpenHeadline.
  ///
  /// In es, this message translates to:
  /// **'Abre la caja para empezar a vender'**
  String get cashRegisterOpenHeadline;

  /// No description provided for @cashRegisterOpenDescription.
  ///
  /// In es, this message translates to:
  /// **'Ingresa el efectivo con el que inicias el día. La caja queda abierta hasta que la cierres.'**
  String get cashRegisterOpenDescription;

  /// Label of the opening float input when opening the cash drawer.
  ///
  /// In es, this message translates to:
  /// **'Monto inicial en efectivo'**
  String get cashRegisterOpeningAmountLabel;

  /// No description provided for @cashRegisterCashierLabel.
  ///
  /// In es, this message translates to:
  /// **'Cajero'**
  String get cashRegisterCashierLabel;

  /// Shown as the cashier name while nobody is signed in.
  ///
  /// In es, this message translates to:
  /// **'Sin cajero'**
  String get cashRegisterNoCashier;

  /// Label of the opening date and time of the cash drawer.
  ///
  /// In es, this message translates to:
  /// **'Apertura'**
  String get cashRegisterOpenedAtLabel;

  /// No description provided for @cashRegisterOpenAction.
  ///
  /// In es, this message translates to:
  /// **'Abrir caja'**
  String get cashRegisterOpenAction;

  /// Fallback error when opening the cash drawer fails without a specific reason.
  ///
  /// In es, this message translates to:
  /// **'No pudimos abrir la caja.'**
  String get cashRegisterOpenFailed;

  /// No description provided for @cashRegisterCloseTitle.
  ///
  /// In es, this message translates to:
  /// **'Cerrar caja'**
  String get cashRegisterCloseTitle;

  /// Subtitle of the close-drawer screen. {time} is the opening time, already formatted.
  ///
  /// In es, this message translates to:
  /// **'Abierta hoy desde las {time}'**
  String cashRegisterCloseSubtitle(String time);

  /// Fallback error when the close-drawer report cannot be loaded.
  ///
  /// In es, this message translates to:
  /// **'No pudimos cargar el cierre de caja.'**
  String get cashRegisterCloseLoadFailed;

  /// Close-drawer report row: opening float.
  ///
  /// In es, this message translates to:
  /// **'Monto inicial'**
  String get cashRegisterOpeningAmount;

  /// Close-drawer report row: total sold with one payment method. {method} is the payment method name (paymentMethod* keys), lower-cased in code.
  ///
  /// In es, this message translates to:
  /// **'Ventas con {method}'**
  String cashRegisterSalesByMethod(String method);

  /// Close-drawer report: total of the day. Rendered bold, followed by cashRegisterSaleCount in a lighter style: "Total vendido · 12 ventas".
  ///
  /// In es, this message translates to:
  /// **'Total vendido'**
  String get cashRegisterTotalSold;

  /// Number of sales, rendered right after cashRegisterTotalSold in a lighter style (hence the leading separator).
  ///
  /// In es, this message translates to:
  /// **' · {count, plural, =1{1 venta} other{{count} ventas}}'**
  String cashRegisterSaleCount(int count);

  /// No description provided for @cashRegisterExpectedCash.
  ///
  /// In es, this message translates to:
  /// **'Efectivo esperado'**
  String get cashRegisterExpectedCash;

  /// Explains how the expected cash in the drawer is computed.
  ///
  /// In es, this message translates to:
  /// **'Monto inicial + ventas en efectivo'**
  String get cashRegisterExpectedCashFormula;

  /// Label of the input where the cashier types the cash counted in the drawer.
  ///
  /// In es, this message translates to:
  /// **'Efectivo contado'**
  String get cashRegisterCountedCashLabel;

  /// Banner title when the counted cash is below the expected cash.
  ///
  /// In es, this message translates to:
  /// **'Faltante'**
  String get cashRegisterShortage;

  /// Banner title when the counted cash is above the expected cash.
  ///
  /// In es, this message translates to:
  /// **'Sobrante'**
  String get cashRegisterSurplus;

  /// No description provided for @cashRegisterNoteLabel.
  ///
  /// In es, this message translates to:
  /// **'Observación'**
  String get cashRegisterNoteLabel;

  /// No description provided for @cashRegisterNoteHint.
  ///
  /// In es, this message translates to:
  /// **'Explica la diferencia (opcional)'**
  String get cashRegisterNoteHint;

  /// No description provided for @cashRegisterConfirmClose.
  ///
  /// In es, this message translates to:
  /// **'Confirmar cierre'**
  String get cashRegisterConfirmClose;

  /// No description provided for @catalogInventoryTitle.
  ///
  /// In es, this message translates to:
  /// **'Inventario'**
  String get catalogInventoryTitle;

  /// No description provided for @catalogInventorySearchHint.
  ///
  /// In es, this message translates to:
  /// **'Buscar producto'**
  String get catalogInventorySearchHint;

  /// Category filter chip that shows every product.
  ///
  /// In es, this message translates to:
  /// **'Todos'**
  String get catalogInventoryFilterAll;

  /// Inventory subtitle: how many products the list shows. May be followed by catalogInventoryLowStockSuffix.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{1 producto} other{{count} productos}}'**
  String catalogInventoryProductCount(int count);

  /// Appended right after catalogInventoryProductCount, in warning color, when some products are low on stock. Keep the leading separator.
  ///
  /// In es, this message translates to:
  /// **' · {count} con stock bajo'**
  String catalogInventoryLowStockSuffix(int count);

  /// No description provided for @catalogInventoryCreateProduct.
  ///
  /// In es, this message translates to:
  /// **'Crear producto'**
  String get catalogInventoryCreateProduct;

  /// No description provided for @catalogInventoryEmptyTitle.
  ///
  /// In es, this message translates to:
  /// **'Sin productos'**
  String get catalogInventoryEmptyTitle;

  /// No description provided for @catalogInventoryEmptyMessage.
  ///
  /// In es, this message translates to:
  /// **'Crea tu primer producto para empezar a vender.'**
  String get catalogInventoryEmptyMessage;

  /// Second line of an inventory row: category and cost price.
  ///
  /// In es, this message translates to:
  /// **'{categoryName} · Costo {cost}'**
  String catalogProductTileSubtitle(String categoryName, String cost);

  /// Stock badge of a product with healthy stock; 'u.' abbreviates units.
  ///
  /// In es, this message translates to:
  /// **'{count} u.'**
  String catalogStockBadgeUnits(int count);

  /// Stock badge of a product that is running low.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{Queda 1} other{Quedan {count}}}'**
  String catalogStockBadgeLow(int count);

  /// No description provided for @catalogStockBadgeOutOfStock.
  ///
  /// In es, this message translates to:
  /// **'Agotado'**
  String get catalogStockBadgeOutOfStock;

  /// No description provided for @catalogProductFormTitle.
  ///
  /// In es, this message translates to:
  /// **'Nuevo producto'**
  String get catalogProductFormTitle;

  /// No description provided for @catalogProductFormNameLabel.
  ///
  /// In es, this message translates to:
  /// **'Nombre'**
  String get catalogProductFormNameLabel;

  /// No description provided for @catalogProductFormNameHint.
  ///
  /// In es, this message translates to:
  /// **'Ej. Zapatillas urbanas café'**
  String get catalogProductFormNameHint;

  /// No description provided for @catalogProductFormCategoryLabel.
  ///
  /// In es, this message translates to:
  /// **'Categoría'**
  String get catalogProductFormCategoryLabel;

  /// No description provided for @catalogProductFormQuantityLabel.
  ///
  /// In es, this message translates to:
  /// **'Cantidad'**
  String get catalogProductFormQuantityLabel;

  /// No description provided for @catalogProductFormQuantityCaption.
  ///
  /// In es, this message translates to:
  /// **'Unidades en stock'**
  String get catalogProductFormQuantityCaption;

  /// No description provided for @catalogProductFormSalePriceLabel.
  ///
  /// In es, this message translates to:
  /// **'Precio de venta'**
  String get catalogProductFormSalePriceLabel;

  /// No description provided for @catalogProductFormCostLabel.
  ///
  /// In es, this message translates to:
  /// **'Costo'**
  String get catalogProductFormCostLabel;

  /// Profit per unit ('c/u' = cada uno).
  ///
  /// In es, this message translates to:
  /// **'Ganancia c/u'**
  String get catalogProductFormProfitTitle;

  /// Profit per unit and margin shown next to catalogProductFormProfitTitle.
  ///
  /// In es, this message translates to:
  /// **'{amount} · {margin}'**
  String catalogProductFormProfitValue(String amount, String margin);

  /// No description provided for @catalogProductFormSave.
  ///
  /// In es, this message translates to:
  /// **'Guardar producto'**
  String get catalogProductFormSave;

  /// Label of the switch that removes the photo background in the product form.
  ///
  /// In es, this message translates to:
  /// **'Quitar fondo'**
  String get catalogPhotoFieldRemoveBackgroundLabel;

  /// No description provided for @catalogPhotoFieldRemoveBackgroundDescription.
  ///
  /// In es, this message translates to:
  /// **'El producto queda sobre fondo blanco'**
  String get catalogPhotoFieldRemoveBackgroundDescription;

  /// No description provided for @catalogPhotoFieldProcessing.
  ///
  /// In es, this message translates to:
  /// **'Procesando la foto…'**
  String get catalogPhotoFieldProcessing;

  /// No description provided for @catalogPhotoFieldEmptyTitle.
  ///
  /// In es, this message translates to:
  /// **'Tomar foto del producto'**
  String get catalogPhotoFieldEmptyTitle;

  /// No description provided for @catalogPhotoFieldEmptySubtitle.
  ///
  /// In es, this message translates to:
  /// **'Le quitamos el fondo por ti'**
  String get catalogPhotoFieldEmptySubtitle;

  /// No description provided for @catalogPhotoFieldBackgroundRemovedBadge.
  ///
  /// In es, this message translates to:
  /// **'Fondo quitado'**
  String get catalogPhotoFieldBackgroundRemovedBadge;

  /// Opens the background removal editor.
  ///
  /// In es, this message translates to:
  /// **'Ajustar'**
  String get catalogPhotoFieldAdjust;

  /// No description provided for @catalogPhotoFieldChangePhotoTooltip.
  ///
  /// In es, this message translates to:
  /// **'Cambiar foto'**
  String get catalogPhotoFieldChangePhotoTooltip;

  /// No description provided for @catalogPhotoSourceTitle.
  ///
  /// In es, this message translates to:
  /// **'Foto del producto'**
  String get catalogPhotoSourceTitle;

  /// No description provided for @catalogPhotoSourceSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Le quitamos el fondo automáticamente.'**
  String get catalogPhotoSourceSubtitle;

  /// No description provided for @catalogPhotoSourceCamera.
  ///
  /// In es, this message translates to:
  /// **'Tomar foto'**
  String get catalogPhotoSourceCamera;

  /// No description provided for @catalogPhotoSourceCameraDescription.
  ///
  /// In es, this message translates to:
  /// **'Usa la cámara del celular'**
  String get catalogPhotoSourceCameraDescription;

  /// No description provided for @catalogPhotoSourceGallery.
  ///
  /// In es, this message translates to:
  /// **'Elegir de la galería'**
  String get catalogPhotoSourceGallery;

  /// No description provided for @catalogPhotoSourceGalleryDescription.
  ///
  /// In es, this message translates to:
  /// **'Una foto que ya tengas guardada'**
  String get catalogPhotoSourceGalleryDescription;

  /// No description provided for @catalogBackgroundRemovalNoPhoto.
  ///
  /// In es, this message translates to:
  /// **'Toma una foto del producto para editarla.'**
  String get catalogBackgroundRemovalNoPhoto;

  /// No description provided for @catalogBackgroundRemovalTitle.
  ///
  /// In es, this message translates to:
  /// **'Quitar fondo'**
  String get catalogBackgroundRemovalTitle;

  /// Shown under the editor title while the product has no name yet.
  ///
  /// In es, this message translates to:
  /// **'Foto del producto'**
  String get catalogBackgroundRemovalDefaultSubtitle;

  /// No description provided for @catalogBackgroundRemovalDone.
  ///
  /// In es, this message translates to:
  /// **'Fondo quitado'**
  String get catalogBackgroundRemovalDone;

  /// No description provided for @catalogBackgroundRemovalCompareHint.
  ///
  /// In es, this message translates to:
  /// **'Desliza para comparar'**
  String get catalogBackgroundRemovalCompareHint;

  /// No description provided for @catalogBackgroundRemovalRetake.
  ///
  /// In es, this message translates to:
  /// **'Repetir foto'**
  String get catalogBackgroundRemovalRetake;

  /// No description provided for @catalogBackgroundRemovalUsePhoto.
  ///
  /// In es, this message translates to:
  /// **'Usar foto'**
  String get catalogBackgroundRemovalUsePhoto;

  /// No description provided for @catalogBackgroundOptionWhite.
  ///
  /// In es, this message translates to:
  /// **'Blanco'**
  String get catalogBackgroundOptionWhite;

  /// No description provided for @catalogBackgroundOptionTransparent.
  ///
  /// In es, this message translates to:
  /// **'Transparente'**
  String get catalogBackgroundOptionTransparent;

  /// Background option that keeps the photo as taken.
  ///
  /// In es, this message translates to:
  /// **'Original'**
  String get catalogBackgroundOptionOriginal;

  /// Tag on the unprocessed side of the before/after photo comparison.
  ///
  /// In es, this message translates to:
  /// **'Original'**
  String get catalogBeforeAfterBeforeLabel;

  /// Tag on the processed side of the before/after photo comparison.
  ///
  /// In es, this message translates to:
  /// **'Sin fondo'**
  String get catalogBeforeAfterAfterLabel;

  /// Inventory row, third line of a product with variants: how many variants and the ways it varies.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{1 variante · {options}} other{{count} variantes · {options}}}'**
  String catalogProductTileVariantSummary(int count, String options);

  /// Header of the product detail screen, opened from the inventory.
  ///
  /// In es, this message translates to:
  /// **'Producto'**
  String get catalogDetailTitle;

  /// Bottom button and pencil tooltip of the product detail; opens the edit form.
  ///
  /// In es, this message translates to:
  /// **'Editar producto'**
  String get catalogDetailEdit;

  /// Title of the product detail when the product could not be loaded; the failure message goes below.
  ///
  /// In es, this message translates to:
  /// **'No pudimos cargar el producto'**
  String get catalogDetailLoadErrorTitle;

  /// Accessibility label of a gallery thumbnail.
  ///
  /// In es, this message translates to:
  /// **'Foto {current} de {total}'**
  String catalogDetailPhotoLabel(int current, int total);

  /// Section with the sale price, cost, profit per unit and margin.
  ///
  /// In es, this message translates to:
  /// **'Precios'**
  String get catalogDetailPricesTitle;

  /// Section with the units in stock and, for products with variants, how many are sold out.
  ///
  /// In es, this message translates to:
  /// **'Stock'**
  String get catalogDetailStockTitle;

  /// Label next to the big units number of the stock section.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{unidad en stock} other{unidades en stock}}'**
  String catalogDetailStockUnits(int count);

  /// Stock section of a product with variants: how many variants have no units left.
  ///
  /// In es, this message translates to:
  /// **'Variantes agotadas'**
  String get catalogDetailStockSoldOutLabel;

  /// Section with the product description.
  ///
  /// In es, this message translates to:
  /// **'Descripción'**
  String get catalogDetailDescriptionTitle;

  /// Section listing the variants (color, size...) with their stock.
  ///
  /// In es, this message translates to:
  /// **'Variantes'**
  String get catalogDetailVariantsTitle;

  /// Next to catalogDetailVariantsTitle: how many variants the product has.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{1 variante} other{{count} variantes}}'**
  String catalogDetailVariantCount(int count);

  /// Under a variant group (e.g. color Rojo): how many of its variants are sold out.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =0{Todas con stock} =1{1 agotada} other{{count} agotadas}}'**
  String catalogDetailGroupSoldOut(int count);

  /// Bottom of the product detail: when the product was added to the inventory.
  ///
  /// In es, this message translates to:
  /// **'Agregado el {date}'**
  String catalogDetailCreatedAt(DateTime date);

  /// Tooltip of a variant photo; tapping it shows the photo larger.
  ///
  /// In es, this message translates to:
  /// **'Ver foto'**
  String get catalogDetailViewPhotoTooltip;

  /// Header of the product form when editing an existing product (catalogProductFormTitle is the create one).
  ///
  /// In es, this message translates to:
  /// **'Editar producto'**
  String get catalogProductFormEditTitle;

  /// Save button of the product form in edit mode (catalogProductFormSave is the create one).
  ///
  /// In es, this message translates to:
  /// **'Guardar cambios'**
  String get catalogProductFormSaveChanges;

  /// Title shown when the product to edit could not be read; the failure message follows.
  ///
  /// In es, this message translates to:
  /// **'No pudimos abrir el producto'**
  String get catalogProductFormLoadErrorTitle;

  /// No description provided for @catalogProductFormDataSection.
  ///
  /// In es, this message translates to:
  /// **'Datos del producto'**
  String get catalogProductFormDataSection;

  /// No description provided for @catalogProductFormPriceSection.
  ///
  /// In es, this message translates to:
  /// **'Precio'**
  String get catalogProductFormPriceSection;

  /// Title of the card with the product stock and its variants (sizes, colors...).
  ///
  /// In es, this message translates to:
  /// **'Stock y variantes'**
  String get catalogProductFormStockSection;

  /// Shown right after a field label that can be left empty.
  ///
  /// In es, this message translates to:
  /// **'(opcional)'**
  String get catalogProductFormOptional;

  /// No description provided for @catalogProductFormDescriptionLabel.
  ///
  /// In es, this message translates to:
  /// **'Descripción'**
  String get catalogProductFormDescriptionLabel;

  /// No description provided for @catalogProductFormDescriptionHint.
  ///
  /// In es, this message translates to:
  /// **'Material, cuidados o detalles que ayuden a vender'**
  String get catalogProductFormDescriptionHint;

  /// Title of the strip of extra product photos below the main one.
  ///
  /// In es, this message translates to:
  /// **'Más fotos'**
  String get catalogProductFormGalleryTitle;

  /// No description provided for @catalogProductFormGalleryCaption.
  ///
  /// In es, this message translates to:
  /// **'Otros colores o ángulos. Cada variante puede usar una de estas fotos.'**
  String get catalogProductFormGalleryCaption;

  /// Label of the tile that adds one more photo to the product gallery.
  ///
  /// In es, this message translates to:
  /// **'Agregar'**
  String get catalogProductFormGalleryAdd;

  /// No description provided for @catalogProductFormGalleryRemoveTooltip.
  ///
  /// In es, this message translates to:
  /// **'Quitar foto'**
  String get catalogProductFormGalleryRemoveTooltip;

  /// Title of the camera/gallery sheet when adding an extra photo.
  ///
  /// In es, this message translates to:
  /// **'Agregar foto'**
  String get catalogProductFormGallerySourceTitle;

  /// Extra photos keep their background; only the main photo gets it removed.
  ///
  /// In es, this message translates to:
  /// **'Se guarda tal cual, sin quitar el fondo.'**
  String get catalogProductFormGallerySourceSubtitle;

  /// Action that turns a simple product into one with variants.
  ///
  /// In es, this message translates to:
  /// **'Agregar variantes (talla, color…)'**
  String get catalogProductFormAddVariants;

  /// No description provided for @catalogProductFormAddVariantsCaption.
  ///
  /// In es, this message translates to:
  /// **'Vende por talla o color, con stock para cada una.'**
  String get catalogProductFormAddVariantsCaption;

  /// Total stock of a product with variants, next to the stock card title.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{1 unidad} other{{count} unidades}}'**
  String catalogProductFormTotalStock(int count);

  /// Sheet to add a way the product varies (color, size...).
  ///
  /// In es, this message translates to:
  /// **'Tipo de variante'**
  String get catalogVariantTypeSheetTitle;

  /// No description provided for @catalogVariantTypeSheetSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Elige uno o escribe otro, como Material.'**
  String get catalogVariantTypeSheetSubtitle;

  /// Name of the color variant type. Also used to offer common colors as suggestions.
  ///
  /// In es, this message translates to:
  /// **'Color'**
  String get catalogVariantTypeColor;

  /// No description provided for @catalogVariantTypeColorDescription.
  ///
  /// In es, this message translates to:
  /// **'Negro, blanco, rojo…'**
  String get catalogVariantTypeColorDescription;

  /// Name of the size variant type. Also used to offer common sizes as suggestions.
  ///
  /// In es, this message translates to:
  /// **'Talla'**
  String get catalogVariantTypeSize;

  /// No description provided for @catalogVariantTypeSizeDescription.
  ///
  /// In es, this message translates to:
  /// **'S, M, L o números como 38 y 40'**
  String get catalogVariantTypeSizeDescription;

  /// No description provided for @catalogVariantTypeCustomLabel.
  ///
  /// In es, this message translates to:
  /// **'Otro tipo'**
  String get catalogVariantTypeCustomLabel;

  /// No description provided for @catalogVariantTypeCustomHint.
  ///
  /// In es, this message translates to:
  /// **'Ej. Material'**
  String get catalogVariantTypeCustomHint;

  /// Button that adds the variant type typed by the seller.
  ///
  /// In es, this message translates to:
  /// **'Agregar'**
  String get catalogVariantTypeAdd;

  /// Sheet to rename a variant type.
  ///
  /// In es, this message translates to:
  /// **'Cambiar nombre'**
  String get catalogVariantTypeRenameTitle;

  /// No description provided for @catalogVariantTypeNameLabel.
  ///
  /// In es, this message translates to:
  /// **'Nombre del tipo'**
  String get catalogVariantTypeNameLabel;

  /// Comma-separated quick values offered for the size type. No spaces around commas.
  ///
  /// In es, this message translates to:
  /// **'S,M,L,XL'**
  String get catalogVariantSizeSuggestions;

  /// Comma-separated quick values offered for the color type. No spaces around commas.
  ///
  /// In es, this message translates to:
  /// **'Negro,Blanco,Rojo,Azul,Gris'**
  String get catalogVariantColorSuggestions;

  /// Hint of the input that adds a value to a variant type.
  ///
  /// In es, this message translates to:
  /// **'Nuevo valor de {option}'**
  String catalogVariantValueHint(String option);

  /// No description provided for @catalogVariantValueAddTooltip.
  ///
  /// In es, this message translates to:
  /// **'Agregar valor'**
  String get catalogVariantValueAddTooltip;

  /// No description provided for @catalogVariantValueRemoveTooltip.
  ///
  /// In es, this message translates to:
  /// **'Quitar {value}'**
  String catalogVariantValueRemoveTooltip(String value);

  /// No description provided for @catalogVariantOptionEmptyHint.
  ///
  /// In es, this message translates to:
  /// **'Agrega al menos un valor para crear las variantes.'**
  String get catalogVariantOptionEmptyHint;

  /// No description provided for @catalogVariantOptionRenameTooltip.
  ///
  /// In es, this message translates to:
  /// **'Cambiar nombre'**
  String get catalogVariantOptionRenameTooltip;

  /// No description provided for @catalogVariantOptionRemoveTooltip.
  ///
  /// In es, this message translates to:
  /// **'Quitar tipo'**
  String get catalogVariantOptionRemoveTooltip;

  /// No description provided for @catalogVariantAddAnotherType.
  ///
  /// In es, this message translates to:
  /// **'Agregar otro tipo'**
  String get catalogVariantAddAnotherType;

  /// No description provided for @catalogVariantRemoveTypeTitle.
  ///
  /// In es, this message translates to:
  /// **'¿Quitar {option}?'**
  String catalogVariantRemoveTypeTitle(String option);

  /// No description provided for @catalogVariantRemoveTypeMessage.
  ///
  /// In es, this message translates to:
  /// **'Se borran sus valores y el stock cargado en esas variantes.'**
  String get catalogVariantRemoveTypeMessage;

  /// No description provided for @catalogVariantRemoveTypeConfirm.
  ///
  /// In es, this message translates to:
  /// **'Quitar'**
  String get catalogVariantRemoveTypeConfirm;

  /// Heading of the list of variants, one per combination of values.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{1 variante} other{{count} variantes}}'**
  String catalogVariantListTitle(int count);

  /// No description provided for @catalogVariantListCaption.
  ///
  /// In es, this message translates to:
  /// **'Toca la foto para cambiarla o el nombre para sus códigos.'**
  String get catalogVariantListCaption;

  /// No description provided for @catalogVariantPhotoTooltip.
  ///
  /// In es, this message translates to:
  /// **'Foto de {variant}'**
  String catalogVariantPhotoTooltip(String variant);

  /// No description provided for @catalogVariantImageSheetTitle.
  ///
  /// In es, this message translates to:
  /// **'Foto de la variante'**
  String get catalogVariantImageSheetTitle;

  /// Caption of the main product photo among the photos a variant can use.
  ///
  /// In es, this message translates to:
  /// **'Principal'**
  String get catalogVariantImageMain;

  /// No description provided for @catalogVariantImageAdd.
  ///
  /// In es, this message translates to:
  /// **'Nueva foto'**
  String get catalogVariantImageAdd;

  /// Switch: the chosen photo also goes to every variant sharing this value (e.g. all the red ones).
  ///
  /// In es, this message translates to:
  /// **'Usar en todas las variantes {value}'**
  String catalogVariantImageApplyToGroup(String value);

  /// No description provided for @catalogVariantImageGalleryHint.
  ///
  /// In es, this message translates to:
  /// **'Sube más fotos para que cada color muestre la suya.'**
  String get catalogVariantImageGalleryHint;

  /// Title of the sheet that asks which variant (color, size...) of a product to add to the sale.
  ///
  /// In es, this message translates to:
  /// **'Elige la variante'**
  String get salesVariantSheetTitle;

  /// Variant picker, while the selection is incomplete. option is the name of the first option left, e.g. Talla.
  ///
  /// In es, this message translates to:
  /// **'Falta elegir {option}'**
  String salesVariantMissingOption(String option);

  /// Variant picker: the chosen variant has stock, but all of it is already in the cart.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{La única unidad ya está en la venta} other{Las {count} unidades ya están en la venta}}'**
  String salesVariantAllInCart(int count);

  /// Variant picker badge: units of the chosen variant already in the cart.
  ///
  /// In es, this message translates to:
  /// **'{count} en la venta'**
  String salesVariantInCart(int count);

  /// Variant picker, label of the quantity stepper.
  ///
  /// In es, this message translates to:
  /// **'Cantidad'**
  String get salesVariantQuantityLabel;

  /// Variant picker main button. total is the price of the chosen units, e.g. Bs 900,00.
  ///
  /// In es, this message translates to:
  /// **'Agregar · {total}'**
  String salesVariantAddButton(String total);

  /// A product together with its variant, used in messages and in the text receipt: Zapatillas urbanas (Azul · 40).
  ///
  /// In es, this message translates to:
  /// **'{productName} ({variantLabel})'**
  String salesVariantProductName(String productName, String variantLabel);

  /// Snackbar after adding units of a variant from the variant picker.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{Se agregó a la venta: {productName}} other{Se agregaron {count} a la venta: {productName}}}'**
  String salesVariantAddedMessage(int count, String productName);

  /// Badge on the sale catalog card of a product that is sold in variants.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{1 variante} other{{count} variantes}}'**
  String salesVariantCount(int count);

  /// Tooltip of the add button of a product with variants: it opens the variant picker.
  ///
  /// In es, this message translates to:
  /// **'Elegir variante de {productName}'**
  String salesVariantChooseTooltip(String productName);

  /// Screen reader label of a variant value that cannot be added with the current choices.
  ///
  /// In es, this message translates to:
  /// **'{value}, sin stock'**
  String salesVariantValueUnavailable(String value);

  /// No description provided for @accountMoreTitle.
  ///
  /// In es, this message translates to:
  /// **'Más'**
  String get accountMoreTitle;

  /// No description provided for @accountOpenMenuTooltip.
  ///
  /// In es, this message translates to:
  /// **'Tu cuenta y tu negocio'**
  String get accountOpenMenuTooltip;

  /// No description provided for @accountSectionBusiness.
  ///
  /// In es, this message translates to:
  /// **'Negocio'**
  String get accountSectionBusiness;

  /// No description provided for @accountProviderGoogle.
  ///
  /// In es, this message translates to:
  /// **'Google'**
  String get accountProviderGoogle;

  /// No description provided for @accountProviderEmail.
  ///
  /// In es, this message translates to:
  /// **'correo'**
  String get accountProviderEmail;

  /// No description provided for @accountProviderPhone.
  ///
  /// In es, this message translates to:
  /// **'teléfono'**
  String get accountProviderPhone;

  /// No description provided for @accountSignedInWith.
  ///
  /// In es, this message translates to:
  /// **'Ingresaste con {method}'**
  String accountSignedInWith(String method);

  /// No description provided for @accountBusinessEdit.
  ///
  /// In es, this message translates to:
  /// **'Editar datos del negocio'**
  String get accountBusinessEdit;

  /// No description provided for @accountBusinessNoTaxId.
  ///
  /// In es, this message translates to:
  /// **'Sin NIT'**
  String get accountBusinessNoTaxId;

  /// No description provided for @accountSignOut.
  ///
  /// In es, this message translates to:
  /// **'Cerrar sesión'**
  String get accountSignOut;

  /// No description provided for @accountSignOutTitle.
  ///
  /// In es, this message translates to:
  /// **'¿Cerrar sesión?'**
  String get accountSignOutTitle;

  /// No description provided for @accountSignOutMessage.
  ///
  /// In es, this message translates to:
  /// **'Tendrás que ingresar de nuevo para vender.'**
  String get accountSignOutMessage;

  /// No description provided for @accountSignOutCashOpen.
  ///
  /// In es, this message translates to:
  /// **'La caja queda abierta. Podrás cerrarla cuando vuelvas a ingresar.'**
  String get accountSignOutCashOpen;

  /// No description provided for @accountVersion.
  ///
  /// In es, this message translates to:
  /// **'{app} · versión {version} ({build})'**
  String accountVersion(String app, String version, String build);

  /// No description provided for @accountBusinessTitle.
  ///
  /// In es, this message translates to:
  /// **'Datos del negocio'**
  String get accountBusinessTitle;

  /// No description provided for @accountBusinessSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Así aparece tu tienda en los comprobantes y en tu catálogo.'**
  String get accountBusinessSubtitle;

  /// No description provided for @accountBusinessLogoChange.
  ///
  /// In es, this message translates to:
  /// **'Cambiar logo'**
  String get accountBusinessLogoChange;

  /// No description provided for @accountBusinessTaxIdLabel.
  ///
  /// In es, this message translates to:
  /// **'NIT'**
  String get accountBusinessTaxIdLabel;

  /// No description provided for @accountBusinessOptional.
  ///
  /// In es, this message translates to:
  /// **'(opcional)'**
  String get accountBusinessOptional;

  /// No description provided for @accountBusinessTaxIdHint.
  ///
  /// In es, this message translates to:
  /// **'Ej.: 1020304050'**
  String get accountBusinessTaxIdHint;

  /// No description provided for @accountBusinessTaxIdHelper.
  ///
  /// In es, this message translates to:
  /// **'Se imprime en tus comprobantes.'**
  String get accountBusinessTaxIdHelper;

  /// No description provided for @accountBusinessSave.
  ///
  /// In es, this message translates to:
  /// **'Guardar cambios'**
  String get accountBusinessSave;

  /// No description provided for @accountBusinessSaved.
  ///
  /// In es, this message translates to:
  /// **'Datos del negocio guardados'**
  String get accountBusinessSaved;

  /// No description provided for @accountSectionOperation.
  ///
  /// In es, this message translates to:
  /// **'Operación'**
  String get accountSectionOperation;

  /// No description provided for @accountOperationCategoriesHint.
  ///
  /// In es, this message translates to:
  /// **'Crea, ordena y archiva tus categorías'**
  String get accountOperationCategoriesHint;

  /// No description provided for @catalogCategoriesTitle.
  ///
  /// In es, this message translates to:
  /// **'Categorías'**
  String get catalogCategoriesTitle;

  /// No description provided for @catalogCategoriesSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Arrastra para ordenarlas como las ves al vender.'**
  String get catalogCategoriesSubtitle;

  /// No description provided for @catalogCategoriesNew.
  ///
  /// In es, this message translates to:
  /// **'Nueva categoría'**
  String get catalogCategoriesNew;

  /// No description provided for @catalogCategoriesCreate.
  ///
  /// In es, this message translates to:
  /// **'Crear categoría'**
  String get catalogCategoriesCreate;

  /// No description provided for @catalogCategoriesCreated.
  ///
  /// In es, this message translates to:
  /// **'Categoría creada'**
  String get catalogCategoriesCreated;

  /// No description provided for @catalogCategoriesRename.
  ///
  /// In es, this message translates to:
  /// **'Renombrar'**
  String get catalogCategoriesRename;

  /// No description provided for @catalogCategoriesRenameTitle.
  ///
  /// In es, this message translates to:
  /// **'Renombrar categoría'**
  String get catalogCategoriesRenameTitle;

  /// No description provided for @catalogCategoriesRenamed.
  ///
  /// In es, this message translates to:
  /// **'Categoría renombrada'**
  String get catalogCategoriesRenamed;

  /// No description provided for @catalogCategoriesArchive.
  ///
  /// In es, this message translates to:
  /// **'Archivar'**
  String get catalogCategoriesArchive;

  /// No description provided for @catalogCategoriesArchiveTitle.
  ///
  /// In es, this message translates to:
  /// **'¿Archivar {name}?'**
  String catalogCategoriesArchiveTitle(String name);

  /// No description provided for @catalogCategoriesArchiveMessage.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{Su producto sigue} other{Sus {count} productos siguen}} en tu inventario. La categoría ya no aparecerá al crear productos ni en los filtros.'**
  String catalogCategoriesArchiveMessage(int count);

  /// No description provided for @catalogCategoriesArchived.
  ///
  /// In es, this message translates to:
  /// **'Categoría archivada'**
  String get catalogCategoriesArchived;

  /// No description provided for @catalogCategoriesUndo.
  ///
  /// In es, this message translates to:
  /// **'Deshacer'**
  String get catalogCategoriesUndo;

  /// No description provided for @catalogCategoriesArchivedSection.
  ///
  /// In es, this message translates to:
  /// **'Archivadas'**
  String get catalogCategoriesArchivedSection;

  /// No description provided for @catalogCategoriesRestore.
  ///
  /// In es, this message translates to:
  /// **'Restaurar'**
  String get catalogCategoriesRestore;

  /// No description provided for @catalogCategoriesRestored.
  ///
  /// In es, this message translates to:
  /// **'Categoría restaurada'**
  String get catalogCategoriesRestored;

  /// No description provided for @catalogCategoriesProductCount.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =0{Sin productos} =1{1 producto} other{{count} productos}}'**
  String catalogCategoriesProductCount(int count);

  /// No description provided for @catalogCategoriesEmptyTitle.
  ///
  /// In es, this message translates to:
  /// **'Todavía no tienes categorías'**
  String get catalogCategoriesEmptyTitle;

  /// No description provided for @catalogCategoriesEmptyMessage.
  ///
  /// In es, this message translates to:
  /// **'Crea la primera para ordenar tu inventario.'**
  String get catalogCategoriesEmptyMessage;

  /// No description provided for @catalogCategoriesMenu.
  ///
  /// In es, this message translates to:
  /// **'Opciones de {name}'**
  String catalogCategoriesMenu(String name);

  /// No description provided for @catalogCategoriesDragHandle.
  ///
  /// In es, this message translates to:
  /// **'Arrastrar para ordenar'**
  String get catalogCategoriesDragHandle;

  /// No description provided for @catalogCategoriesManage.
  ///
  /// In es, this message translates to:
  /// **'Gestionar'**
  String get catalogCategoriesManage;

  /// No description provided for @catalogCategoryNameHint.
  ///
  /// In es, this message translates to:
  /// **'Ej.: Ropa de niños'**
  String get catalogCategoryNameHint;

  /// No description provided for @catalogProductFormArchivedCategory.
  ///
  /// In es, this message translates to:
  /// **'{name} (archivada)'**
  String catalogProductFormArchivedCategory(String name);

  /// No description provided for @scannerSellTitle.
  ///
  /// In es, this message translates to:
  /// **'Escanear producto'**
  String get scannerSellTitle;

  /// No description provided for @scannerSellSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Apunta al código de barras y se agrega a la venta.'**
  String get scannerSellSubtitle;

  /// No description provided for @scannerFindTitle.
  ///
  /// In es, this message translates to:
  /// **'Buscar por código'**
  String get scannerFindTitle;

  /// No description provided for @scannerFindSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Apunta al código de barras para abrir el producto.'**
  String get scannerFindSubtitle;

  /// No description provided for @scannerAssignTitle.
  ///
  /// In es, this message translates to:
  /// **'Escanear código'**
  String get scannerAssignTitle;

  /// No description provided for @scannerAssignSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Apunta al código de barras de la etiqueta.'**
  String get scannerAssignSubtitle;

  /// No description provided for @scannerTorchTooltip.
  ///
  /// In es, this message translates to:
  /// **'Linterna'**
  String get scannerTorchTooltip;

  /// No description provided for @scannerDemoCamera.
  ///
  /// In es, this message translates to:
  /// **'La cámara no está disponible en este dispositivo. Escribe el código o usa uno de prueba.'**
  String get scannerDemoCamera;

  /// No description provided for @scannerTypeTitle.
  ///
  /// In es, this message translates to:
  /// **'¿No lo lee? Escríbelo'**
  String get scannerTypeTitle;

  /// No description provided for @scannerTypeHint.
  ///
  /// In es, this message translates to:
  /// **'Ej.: 7770000008001'**
  String get scannerTypeHint;

  /// No description provided for @scannerTypeSubmit.
  ///
  /// In es, this message translates to:
  /// **'Usar código'**
  String get scannerTypeSubmit;

  /// No description provided for @scannerDemoCodesTitle.
  ///
  /// In es, this message translates to:
  /// **'Códigos de prueba'**
  String get scannerDemoCodesTitle;

  /// No description provided for @scannerDemoCodesCaption.
  ///
  /// In es, this message translates to:
  /// **'Toca uno para probar sin etiquetas impresas.'**
  String get scannerDemoCodesCaption;

  /// No description provided for @catalogProductFormCodesSection.
  ///
  /// In es, this message translates to:
  /// **'Códigos'**
  String get catalogProductFormCodesSection;

  /// No description provided for @catalogProductFormSkuLabel.
  ///
  /// In es, this message translates to:
  /// **'SKU'**
  String get catalogProductFormSkuLabel;

  /// No description provided for @catalogProductFormSkuHint.
  ///
  /// In es, this message translates to:
  /// **'Ej.: CAL-001'**
  String get catalogProductFormSkuHint;

  /// No description provided for @catalogProductFormGenerateSku.
  ///
  /// In es, this message translates to:
  /// **'Generar'**
  String get catalogProductFormGenerateSku;

  /// No description provided for @catalogProductFormBarcodeLabel.
  ///
  /// In es, this message translates to:
  /// **'Código de barras'**
  String get catalogProductFormBarcodeLabel;

  /// No description provided for @catalogProductFormBarcodeHint.
  ///
  /// In es, this message translates to:
  /// **'Escanéalo o escríbelo'**
  String get catalogProductFormBarcodeHint;

  /// No description provided for @catalogProductFormCodesCaption.
  ///
  /// In es, this message translates to:
  /// **'Con el código de barras, escanear la etiqueta agrega el producto a la venta.'**
  String get catalogProductFormCodesCaption;

  /// No description provided for @catalogProductFormCodesVariantsCaption.
  ///
  /// In es, this message translates to:
  /// **'Cada variante puede tener su propio SKU y código de barras: tócala en la lista de stock.'**
  String get catalogProductFormCodesVariantsCaption;

  /// No description provided for @catalogVariantCodesTitle.
  ///
  /// In es, this message translates to:
  /// **'Códigos · {variant}'**
  String catalogVariantCodesTitle(String variant);

  /// No description provided for @catalogVariantAddCodes.
  ///
  /// In es, this message translates to:
  /// **'Agregar SKU o código'**
  String get catalogVariantAddCodes;

  /// No description provided for @catalogScanUnknownTitle.
  ///
  /// In es, this message translates to:
  /// **'Código sin producto'**
  String get catalogScanUnknownTitle;

  /// No description provided for @catalogScanUnknownMessage.
  ///
  /// In es, this message translates to:
  /// **'Ningún producto tiene el código {code}. ¿Quieres crear uno con este código?'**
  String catalogScanUnknownMessage(String code);

  /// No description provided for @catalogScanUnknownCreate.
  ///
  /// In es, this message translates to:
  /// **'Crear producto con este código'**
  String get catalogScanUnknownCreate;

  /// No description provided for @salesHistoryTitle.
  ///
  /// In es, this message translates to:
  /// **'Historial de ventas'**
  String get salesHistoryTitle;

  /// No description provided for @salesHistorySummary.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =0{Sin ventas} =1{1 venta · {total}} other{{count} ventas · {total}}}'**
  String salesHistorySummary(int count, String total);

  /// No description provided for @salesHistorySearchHint.
  ///
  /// In es, this message translates to:
  /// **'Buscar por número de venta'**
  String get salesHistorySearchHint;

  /// No description provided for @salesHistorySearchingAllDates.
  ///
  /// In es, this message translates to:
  /// **'Buscando en todas las fechas.'**
  String get salesHistorySearchingAllDates;

  /// No description provided for @salesHistoryPeriodToday.
  ///
  /// In es, this message translates to:
  /// **'Hoy'**
  String get salesHistoryPeriodToday;

  /// No description provided for @salesHistoryPeriodYesterday.
  ///
  /// In es, this message translates to:
  /// **'Ayer'**
  String get salesHistoryPeriodYesterday;

  /// No description provided for @salesHistoryPeriodLast7Days.
  ///
  /// In es, this message translates to:
  /// **'Últimos 7 días'**
  String get salesHistoryPeriodLast7Days;

  /// No description provided for @salesHistoryPeriodCustom.
  ///
  /// In es, this message translates to:
  /// **'Elegir fechas'**
  String get salesHistoryPeriodCustom;

  /// No description provided for @salesHistoryRange.
  ///
  /// In es, this message translates to:
  /// **'{from} – {to}'**
  String salesHistoryRange(String from, String to);

  /// No description provided for @salesHistoryAllMethods.
  ///
  /// In es, this message translates to:
  /// **'Todos los pagos'**
  String get salesHistoryAllMethods;

  /// No description provided for @salesHistoryDayTotal.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{1 venta · {total}} other{{count} ventas · {total}}}'**
  String salesHistoryDayTotal(int count, String total);

  /// No description provided for @salesHistoryMoreProducts.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{{first} y 1 producto más} other{{first} y {count} productos más}}'**
  String salesHistoryMoreProducts(int count, String first);

  /// No description provided for @salesHistoryEmptyTitle.
  ///
  /// In es, this message translates to:
  /// **'No hay ventas en estas fechas'**
  String get salesHistoryEmptyTitle;

  /// No description provided for @salesHistoryEmptyMessage.
  ///
  /// In es, this message translates to:
  /// **'Prueba con otro período o método de pago.'**
  String get salesHistoryEmptyMessage;

  /// No description provided for @salesHistoryNumberNotFoundTitle.
  ///
  /// In es, this message translates to:
  /// **'No encontramos esa venta'**
  String get salesHistoryNumberNotFoundTitle;

  /// No description provided for @salesHistoryNumberNotFoundMessage.
  ///
  /// In es, this message translates to:
  /// **'Ninguna venta tiene el número {number}.'**
  String salesHistoryNumberNotFoundMessage(String number);

  /// No description provided for @saleDetailTitle.
  ///
  /// In es, this message translates to:
  /// **'Venta {number}'**
  String saleDetailTitle(String number);

  /// No description provided for @saleDetailTitleLoading.
  ///
  /// In es, this message translates to:
  /// **'Venta'**
  String get saleDetailTitleLoading;

  /// No description provided for @saleDetailLoadError.
  ///
  /// In es, this message translates to:
  /// **'No pudimos abrir esta venta'**
  String get saleDetailLoadError;

  /// No description provided for @saleDetailProducts.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{1 producto} other{{count} productos}}'**
  String saleDetailProducts(int count);

  /// No description provided for @saleDetailUnitPrice.
  ///
  /// In es, this message translates to:
  /// **'{quantity} × {price}'**
  String saleDetailUnitPrice(int quantity, String price);

  /// No description provided for @saleDetailSubtotal.
  ///
  /// In es, this message translates to:
  /// **'Subtotal'**
  String get saleDetailSubtotal;

  /// No description provided for @saleDetailDiscount.
  ///
  /// In es, this message translates to:
  /// **'Descuento'**
  String get saleDetailDiscount;

  /// No description provided for @saleDetailTotal.
  ///
  /// In es, this message translates to:
  /// **'Total'**
  String get saleDetailTotal;

  /// No description provided for @saleDetailPayment.
  ///
  /// In es, this message translates to:
  /// **'Pago'**
  String get saleDetailPayment;

  /// No description provided for @saleDetailMethod.
  ///
  /// In es, this message translates to:
  /// **'Método'**
  String get saleDetailMethod;

  /// No description provided for @saleDetailReceived.
  ///
  /// In es, this message translates to:
  /// **'Recibido'**
  String get saleDetailReceived;

  /// No description provided for @saleDetailChange.
  ///
  /// In es, this message translates to:
  /// **'Cambio'**
  String get saleDetailChange;

  /// No description provided for @saleDetailCashier.
  ///
  /// In es, this message translates to:
  /// **'Atendió'**
  String get saleDetailCashier;

  /// No description provided for @saleDetailViewReceipt.
  ///
  /// In es, this message translates to:
  /// **'Ver comprobante'**
  String get saleDetailViewReceipt;

  /// No description provided for @accountOperationSalesHistoryHint.
  ///
  /// In es, this message translates to:
  /// **'Busca una venta y vuelve a imprimir o compartir su comprobante'**
  String get accountOperationSalesHistoryHint;

  /// No description provided for @dashboardCashCardHistory.
  ///
  /// In es, this message translates to:
  /// **'Ver historial'**
  String get dashboardCashCardHistory;

  /// No description provided for @cashRegisterViewSales.
  ///
  /// In es, this message translates to:
  /// **'Ver las ventas del día'**
  String get cashRegisterViewSales;

  /// No description provided for @failureInvalidStockQuantity.
  ///
  /// In es, this message translates to:
  /// **'La cantidad debe ser mayor a 0.'**
  String get failureInvalidStockQuantity;

  /// No description provided for @failureAdjustmentReasonRequired.
  ///
  /// In es, this message translates to:
  /// **'Elige el motivo del ajuste.'**
  String get failureAdjustmentReasonRequired;

  /// No description provided for @failureNoStockChange.
  ///
  /// In es, this message translates to:
  /// **'El conteo es igual al stock actual: no hay nada que ajustar.'**
  String get failureNoStockChange;

  /// No description provided for @failureEmptyGoodsReceipt.
  ///
  /// In es, this message translates to:
  /// **'Agrega al menos un producto al ingreso.'**
  String get failureEmptyGoodsReceipt;

  /// No description provided for @catalogProductFormStockLockedTitle.
  ///
  /// In es, this message translates to:
  /// **'El stock no se edita aquí'**
  String get catalogProductFormStockLockedTitle;

  /// No description provided for @catalogProductFormStockLockedCaption.
  ///
  /// In es, this message translates to:
  /// **'Cámbialo con «Ingreso» o «Ajustar» en el detalle del producto, así queda registrado.'**
  String get catalogProductFormStockLockedCaption;

  /// No description provided for @accountOperationMovementsHint.
  ///
  /// In es, this message translates to:
  /// **'Ingresos, ajustes y ventas de cada producto'**
  String get accountOperationMovementsHint;

  /// No description provided for @inventoryMovementsTitle.
  ///
  /// In es, this message translates to:
  /// **'Movimientos de stock'**
  String get inventoryMovementsTitle;

  /// No description provided for @inventorySeeAll.
  ///
  /// In es, this message translates to:
  /// **'Ver todos'**
  String get inventorySeeAll;

  /// No description provided for @inventoryNoMovements.
  ///
  /// In es, this message translates to:
  /// **'Sin movimientos todavía'**
  String get inventoryNoMovements;

  /// No description provided for @inventoryNoMovementsMessage.
  ///
  /// In es, this message translates to:
  /// **'Prueba con otro tipo o período.'**
  String get inventoryNoMovementsMessage;

  /// No description provided for @inventoryAddStock.
  ///
  /// In es, this message translates to:
  /// **'Ingreso'**
  String get inventoryAddStock;

  /// No description provided for @inventoryAdjust.
  ///
  /// In es, this message translates to:
  /// **'Ajustar'**
  String get inventoryAdjust;

  /// No description provided for @inventoryTypeInitial.
  ///
  /// In es, this message translates to:
  /// **'Inventario inicial'**
  String get inventoryTypeInitial;

  /// No description provided for @inventoryTypePurchase.
  ///
  /// In es, this message translates to:
  /// **'Ingreso'**
  String get inventoryTypePurchase;

  /// No description provided for @inventoryTypeAdjustment.
  ///
  /// In es, this message translates to:
  /// **'Ajuste'**
  String get inventoryTypeAdjustment;

  /// No description provided for @inventoryTypeSale.
  ///
  /// In es, this message translates to:
  /// **'Venta'**
  String get inventoryTypeSale;

  /// No description provided for @inventoryTypeCancellation.
  ///
  /// In es, this message translates to:
  /// **'Venta anulada'**
  String get inventoryTypeCancellation;

  /// No description provided for @inventoryTypeReturn.
  ///
  /// In es, this message translates to:
  /// **'Devolución'**
  String get inventoryTypeReturn;

  /// No description provided for @inventoryReasonCount.
  ///
  /// In es, this message translates to:
  /// **'Conteo'**
  String get inventoryReasonCount;

  /// No description provided for @inventoryReasonDamage.
  ///
  /// In es, this message translates to:
  /// **'Dañado'**
  String get inventoryReasonDamage;

  /// No description provided for @inventoryReasonLoss.
  ///
  /// In es, this message translates to:
  /// **'Pérdida'**
  String get inventoryReasonLoss;

  /// No description provided for @inventoryReasonOther.
  ///
  /// In es, this message translates to:
  /// **'Otro'**
  String get inventoryReasonOther;

  /// No description provided for @inventoryMovementWhen.
  ///
  /// In es, this message translates to:
  /// **'{date} · {user}'**
  String inventoryMovementWhen(String date, String user);

  /// No description provided for @inventoryStockAfter.
  ///
  /// In es, this message translates to:
  /// **'Stock {count}'**
  String inventoryStockAfter(int count);

  /// No description provided for @inventoryFilterAll.
  ///
  /// In es, this message translates to:
  /// **'Todos'**
  String get inventoryFilterAll;

  /// No description provided for @inventoryFilterPurchases.
  ///
  /// In es, this message translates to:
  /// **'Ingresos'**
  String get inventoryFilterPurchases;

  /// No description provided for @inventoryFilterAdjustments.
  ///
  /// In es, this message translates to:
  /// **'Ajustes'**
  String get inventoryFilterAdjustments;

  /// No description provided for @inventoryFilterSales.
  ///
  /// In es, this message translates to:
  /// **'Ventas'**
  String get inventoryFilterSales;

  /// No description provided for @inventoryPeriodLast30Days.
  ///
  /// In es, this message translates to:
  /// **'Últimos 30 días'**
  String get inventoryPeriodLast30Days;

  /// No description provided for @inventoryPeriodAll.
  ///
  /// In es, this message translates to:
  /// **'Todo'**
  String get inventoryPeriodAll;

  /// No description provided for @inventoryAdjustTitle.
  ///
  /// In es, this message translates to:
  /// **'Ajustar stock'**
  String get inventoryAdjustTitle;

  /// No description provided for @inventoryAdjustSave.
  ///
  /// In es, this message translates to:
  /// **'Guardar ajuste'**
  String get inventoryAdjustSave;

  /// No description provided for @inventoryAdjustSaved.
  ///
  /// In es, this message translates to:
  /// **'Stock ajustado'**
  String get inventoryAdjustSaved;

  /// No description provided for @inventoryVariantLabel.
  ///
  /// In es, this message translates to:
  /// **'Variante'**
  String get inventoryVariantLabel;

  /// No description provided for @inventoryVariantWithStock.
  ///
  /// In es, this message translates to:
  /// **'{variant} · {count} u.'**
  String inventoryVariantWithStock(String variant, int count);

  /// No description provided for @inventoryModeCount.
  ///
  /// In es, this message translates to:
  /// **'Contar'**
  String get inventoryModeCount;

  /// No description provided for @inventoryModeAdd.
  ///
  /// In es, this message translates to:
  /// **'Agregar'**
  String get inventoryModeAdd;

  /// No description provided for @inventoryModeRemove.
  ///
  /// In es, this message translates to:
  /// **'Quitar'**
  String get inventoryModeRemove;

  /// No description provided for @inventoryQuantityCounted.
  ///
  /// In es, this message translates to:
  /// **'Unidades contadas'**
  String get inventoryQuantityCounted;

  /// No description provided for @inventoryQuantityToAdd.
  ///
  /// In es, this message translates to:
  /// **'Unidades a agregar'**
  String get inventoryQuantityToAdd;

  /// No description provided for @inventoryQuantityToRemove.
  ///
  /// In es, this message translates to:
  /// **'Unidades a quitar'**
  String get inventoryQuantityToRemove;

  /// No description provided for @inventoryQuantityHint.
  ///
  /// In es, this message translates to:
  /// **'0'**
  String get inventoryQuantityHint;

  /// No description provided for @inventoryCurrentStock.
  ///
  /// In es, this message translates to:
  /// **'Stock actual'**
  String get inventoryCurrentStock;

  /// No description provided for @inventoryNewStock.
  ///
  /// In es, this message translates to:
  /// **'Nuevo stock'**
  String get inventoryNewStock;

  /// No description provided for @inventoryNotEnoughStock.
  ///
  /// In es, this message translates to:
  /// **'No alcanza'**
  String get inventoryNotEnoughStock;

  /// No description provided for @inventoryReasonTitle.
  ///
  /// In es, this message translates to:
  /// **'Motivo'**
  String get inventoryReasonTitle;

  /// No description provided for @inventoryNoteLabel.
  ///
  /// In es, this message translates to:
  /// **'Nota'**
  String get inventoryNoteLabel;

  /// No description provided for @inventoryAdjustNoteHint.
  ///
  /// In es, this message translates to:
  /// **'Ej.: se encontró en el depósito'**
  String get inventoryAdjustNoteHint;

  /// No description provided for @inventoryReceiveTitle.
  ///
  /// In es, this message translates to:
  /// **'Ingreso de mercadería'**
  String get inventoryReceiveTitle;

  /// No description provided for @inventoryReceiveSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Registra lo que llegó a tu tienda'**
  String get inventoryReceiveSubtitle;

  /// No description provided for @inventoryReceiveEmptyTitle.
  ///
  /// In es, this message translates to:
  /// **'¿Qué llegó hoy?'**
  String get inventoryReceiveEmptyTitle;

  /// No description provided for @inventoryReceiveEmptyMessage.
  ///
  /// In es, this message translates to:
  /// **'Agrega los productos que recibiste, o escanéalos.'**
  String get inventoryReceiveEmptyMessage;

  /// No description provided for @inventoryReceiveAddProduct.
  ///
  /// In es, this message translates to:
  /// **'Agregar producto'**
  String get inventoryReceiveAddProduct;

  /// No description provided for @inventoryReceiveSave.
  ///
  /// In es, this message translates to:
  /// **'Registrar ingreso'**
  String get inventoryReceiveSave;

  /// No description provided for @inventoryReceiveSaveUnits.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{Registrar ingreso · 1 unidad} other{Registrar ingreso · {count} unidades}}'**
  String inventoryReceiveSaveUnits(int count);

  /// No description provided for @inventoryReceiveSaved.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{Se agregó 1 unidad al stock} other{Se agregaron {count} unidades al stock}}'**
  String inventoryReceiveSaved(int count);

  /// No description provided for @inventorySupplierLabel.
  ///
  /// In es, this message translates to:
  /// **'Proveedor o nota'**
  String get inventorySupplierLabel;

  /// No description provided for @inventorySupplierHint.
  ///
  /// In es, this message translates to:
  /// **'Ej.: Importadora Andina'**
  String get inventorySupplierHint;

  /// No description provided for @inventorySupplierPickLabel.
  ///
  /// In es, this message translates to:
  /// **'Proveedor'**
  String get inventorySupplierPickLabel;

  /// No description provided for @inventorySupplierPick.
  ///
  /// In es, this message translates to:
  /// **'Elegir proveedor'**
  String get inventorySupplierPick;

  /// No description provided for @inventorySupplierRemove.
  ///
  /// In es, this message translates to:
  /// **'Quitar proveedor'**
  String get inventorySupplierRemove;

  /// No description provided for @inventoryStockNow.
  ///
  /// In es, this message translates to:
  /// **'Stock actual: {count}'**
  String inventoryStockNow(int count);

  /// No description provided for @inventoryRemoveLine.
  ///
  /// In es, this message translates to:
  /// **'Quitar del ingreso'**
  String get inventoryRemoveLine;

  /// No description provided for @inventoryUnitCostLabel.
  ///
  /// In es, this message translates to:
  /// **'Costo c/u'**
  String get inventoryUnitCostLabel;

  /// No description provided for @inventoryPickProductTitle.
  ///
  /// In es, this message translates to:
  /// **'Agregar producto'**
  String get inventoryPickProductTitle;

  /// No description provided for @inventoryPickProductHint.
  ///
  /// In es, this message translates to:
  /// **'Buscar por nombre o código'**
  String get inventoryPickProductHint;

  /// No description provided for @inventoryPickVariantSubtitle.
  ///
  /// In es, this message translates to:
  /// **'¿Qué variante llegó?'**
  String get inventoryPickVariantSubtitle;

  /// No description provided for @failureSaleAlreadyCancelled.
  ///
  /// In es, this message translates to:
  /// **'Esta venta ya fue anulada.'**
  String get failureSaleAlreadyCancelled;

  /// No description provided for @failureSaleHasReturns.
  ///
  /// In es, this message translates to:
  /// **'Esta venta ya tiene devoluciones: registra otra devolución en lugar de anularla.'**
  String get failureSaleHasReturns;

  /// No description provided for @failureSaleCancelWindowClosed.
  ///
  /// In es, this message translates to:
  /// **'Solo puedes anular ventas de la caja abierta. Para ventas anteriores registra una devolución.'**
  String get failureSaleCancelWindowClosed;

  /// No description provided for @failureReturnWindowClosed.
  ///
  /// In es, this message translates to:
  /// **'Ya pasó el plazo para devolver esta venta.'**
  String get failureReturnWindowClosed;

  /// No description provided for @failureReturnQuantityExceeded.
  ///
  /// In es, this message translates to:
  /// **'No puedes devolver más unidades de las que quedan en la venta.'**
  String get failureReturnQuantityExceeded;

  /// No description provided for @failureInvalidRefundMethod.
  ///
  /// In es, this message translates to:
  /// **'El reembolso se hace con el mismo método de la venta o en efectivo.'**
  String get failureInvalidRefundMethod;

  /// No description provided for @failureEmptyReturn.
  ///
  /// In es, this message translates to:
  /// **'Elige al menos una unidad para devolver.'**
  String get failureEmptyReturn;

  /// No description provided for @failureReasonRequired.
  ///
  /// In es, this message translates to:
  /// **'Escribe el motivo.'**
  String get failureReasonRequired;

  /// No description provided for @receiptMarkCancelled.
  ///
  /// In es, this message translates to:
  /// **'ANULADA'**
  String get receiptMarkCancelled;

  /// No description provided for @receiptMarkPartiallyReturned.
  ///
  /// In es, this message translates to:
  /// **'CON DEVOLUCIÓN PARCIAL'**
  String get receiptMarkPartiallyReturned;

  /// No description provided for @receiptMarkReturned.
  ///
  /// In es, this message translates to:
  /// **'DEVUELTA'**
  String get receiptMarkReturned;

  /// No description provided for @receiptMarkRefund.
  ///
  /// In es, this message translates to:
  /// **'DEVOLUCIÓN'**
  String get receiptMarkRefund;

  /// No description provided for @receiptRefundOf.
  ///
  /// In es, this message translates to:
  /// **'De la venta {number}'**
  String receiptRefundOf(String number);

  /// No description provided for @salesRefundReceiptTitle.
  ///
  /// In es, this message translates to:
  /// **'Comprobante de devolución'**
  String get salesRefundReceiptTitle;

  /// No description provided for @saleStatusCancelled.
  ///
  /// In es, this message translates to:
  /// **'Anulada'**
  String get saleStatusCancelled;

  /// No description provided for @saleStatusPartiallyReturned.
  ///
  /// In es, this message translates to:
  /// **'Devolución parcial'**
  String get saleStatusPartiallyReturned;

  /// No description provided for @saleStatusReturned.
  ///
  /// In es, this message translates to:
  /// **'Devuelta'**
  String get saleStatusReturned;

  /// No description provided for @saleDetailCancel.
  ///
  /// In es, this message translates to:
  /// **'Anular'**
  String get saleDetailCancel;

  /// No description provided for @saleDetailReturn.
  ///
  /// In es, this message translates to:
  /// **'Devolver'**
  String get saleDetailReturn;

  /// No description provided for @saleDetailCancelled.
  ///
  /// In es, this message translates to:
  /// **'Venta anulada: sus productos volvieron al stock'**
  String get saleDetailCancelled;

  /// No description provided for @saleDetailCancelledTitle.
  ///
  /// In es, this message translates to:
  /// **'Venta anulada'**
  String get saleDetailCancelledTitle;

  /// No description provided for @saleDetailCancelTitle.
  ///
  /// In es, this message translates to:
  /// **'¿Anular la venta {number}?'**
  String saleDetailCancelTitle(String number);

  /// No description provided for @saleDetailCancelMessage.
  ///
  /// In es, this message translates to:
  /// **'Sus {total} salen de las ventas y de la caja, y sus productos vuelven al stock.'**
  String saleDetailCancelMessage(String total);

  /// No description provided for @saleDetailReasonHint.
  ///
  /// In es, this message translates to:
  /// **'Motivo, ej.: se cobró dos veces'**
  String get saleDetailReasonHint;

  /// No description provided for @saleDetailRefunded.
  ///
  /// In es, this message translates to:
  /// **'Devuelto'**
  String get saleDetailRefunded;

  /// No description provided for @saleDetailReturnsTitle.
  ///
  /// In es, this message translates to:
  /// **'Devoluciones'**
  String get saleDetailReturnsTitle;

  /// No description provided for @saleDetailReturnSummary.
  ///
  /// In es, this message translates to:
  /// **'{number} · {units, plural, =1{1 unidad} other{{units} unidades}}'**
  String saleDetailReturnSummary(String number, int units);

  /// No description provided for @saleDetailReturnedUnits.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{1 devuelta} other{{count} devueltas}}'**
  String saleDetailReturnedUnits(int count);

  /// No description provided for @returnTitle.
  ///
  /// In es, this message translates to:
  /// **'Devolución'**
  String get returnTitle;

  /// No description provided for @returnWhatTitle.
  ///
  /// In es, this message translates to:
  /// **'¿Qué devuelve el cliente?'**
  String get returnWhatTitle;

  /// No description provided for @returnDiscountNote.
  ///
  /// In es, this message translates to:
  /// **'El descuento de {discount} se reparte entre los productos.'**
  String returnDiscountNote(String discount);

  /// No description provided for @returnReturnable.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{Puede devolver 1} other{Puede devolver {count}}}'**
  String returnReturnable(int count);

  /// No description provided for @returnLineRefund.
  ///
  /// In es, this message translates to:
  /// **'Se devuelve {amount}'**
  String returnLineRefund(String amount);

  /// No description provided for @returnRestock.
  ///
  /// In es, this message translates to:
  /// **'Vuelve al stock'**
  String get returnRestock;

  /// No description provided for @returnNoRestock.
  ///
  /// In es, this message translates to:
  /// **'No se podrá vender (por ejemplo, está dañado).'**
  String get returnNoRestock;

  /// No description provided for @returnRefundTitle.
  ///
  /// In es, this message translates to:
  /// **'Reembolso'**
  String get returnRefundTitle;

  /// No description provided for @returnReasonHint.
  ///
  /// In es, this message translates to:
  /// **'Otro motivo'**
  String get returnReasonHint;

  /// No description provided for @returnSave.
  ///
  /// In es, this message translates to:
  /// **'Registrar devolución'**
  String get returnSave;

  /// No description provided for @returnSaveAmount.
  ///
  /// In es, this message translates to:
  /// **'Devolver {amount}'**
  String returnSaveAmount(String amount);

  /// No description provided for @returnSaved.
  ///
  /// In es, this message translates to:
  /// **'Devolución {number} registrada: {amount}'**
  String returnSaved(String number, String amount);

  /// No description provided for @cashRegisterRefunds.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{Devoluciones (1)} other{Devoluciones ({count})}}'**
  String cashRegisterRefunds(int count);

  /// No description provided for @receiptRefundTotalLabel.
  ///
  /// In es, this message translates to:
  /// **'TOTAL DEVUELTO'**
  String get receiptRefundTotalLabel;

  /// No description provided for @receiptRefundClosing.
  ///
  /// In es, this message translates to:
  /// **'¡Gracias por tu visita!'**
  String get receiptRefundClosing;

  /// No description provided for @accountOnlineStoreHint.
  ///
  /// In es, this message translates to:
  /// **'Tu link, el póster QR, horarios y cómo recibes pedidos'**
  String get accountOnlineStoreHint;

  /// No description provided for @accountOrdersHint.
  ///
  /// In es, this message translates to:
  /// **'Pedidos de tu catálogo en línea'**
  String get accountOrdersHint;

  /// No description provided for @catalogProductFormShowOnline.
  ///
  /// In es, this message translates to:
  /// **'Mostrar en la tienda en línea'**
  String get catalogProductFormShowOnline;

  /// No description provided for @catalogProductFormShowOnlineCaption.
  ///
  /// In es, this message translates to:
  /// **'Los clientes lo ven en tu catálogo y pueden pedirlo.'**
  String get catalogProductFormShowOnlineCaption;

  /// No description provided for @failureOrderNotFound.
  ///
  /// In es, this message translates to:
  /// **'No encontramos ese pedido.'**
  String get failureOrderNotFound;

  /// No description provided for @failureInvalidOrderTransition.
  ///
  /// In es, this message translates to:
  /// **'El pedido ya no está en un estado que permita esto. Actualiza la pantalla.'**
  String get failureInvalidOrderTransition;

  /// No description provided for @failureOrderNotEditable.
  ///
  /// In es, this message translates to:
  /// **'Solo puedes editar pedidos nuevos o confirmados.'**
  String get failureOrderNotEditable;

  /// No description provided for @failureOrderEmpty.
  ///
  /// In es, this message translates to:
  /// **'El pedido debe tener al menos un producto.'**
  String get failureOrderEmpty;

  /// No description provided for @failureInvalidDeliveryFee.
  ///
  /// In es, this message translates to:
  /// **'El costo de envío no puede ser negativo.'**
  String get failureInvalidDeliveryFee;

  /// No description provided for @failureInvalidOrderLink.
  ///
  /// In es, this message translates to:
  /// **'No encontramos un pedido en ese texto. Pega el mensaje o el link completo.'**
  String get failureInvalidOrderLink;

  /// No description provided for @failureOrderFromAnotherStore.
  ///
  /// In es, this message translates to:
  /// **'Ese pedido es de otra tienda.'**
  String get failureOrderFromAnotherStore;

  /// No description provided for @failureStoreDisabled.
  ///
  /// In es, this message translates to:
  /// **'Tu tienda en línea está desactivada. Actívala en Más → Tienda en línea.'**
  String get failureStoreDisabled;

  /// No description provided for @failureInvalidOpeningHours.
  ///
  /// In es, this message translates to:
  /// **'Revisa el horario: cada tramo debe cerrar después de abrir y no pueden superponerse.'**
  String get failureInvalidOpeningHours;

  /// No description provided for @failureOnlineFulfillmentRequired.
  ///
  /// In es, this message translates to:
  /// **'Activa al menos el recojo en tienda o el envío.'**
  String get failureOnlineFulfillmentRequired;

  /// No description provided for @failureOnlinePaymentMethodRequired.
  ///
  /// In es, this message translates to:
  /// **'Elige al menos un método de pago para los pedidos en línea.'**
  String get failureOnlinePaymentMethodRequired;

  /// No description provided for @failurePhoneAppUnavailable.
  ///
  /// In es, this message translates to:
  /// **'No pudimos abrir la app de llamadas.'**
  String get failurePhoneAppUnavailable;

  /// No description provided for @failureLinkUnavailable.
  ///
  /// In es, this message translates to:
  /// **'No pudimos abrir el link.'**
  String get failureLinkUnavailable;

  /// No description provided for @onlineStoreTitle.
  ///
  /// In es, this message translates to:
  /// **'Tienda en línea'**
  String get onlineStoreTitle;

  /// No description provided for @onlineStoreSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Tu catálogo para recibir pedidos'**
  String get onlineStoreSubtitle;

  /// No description provided for @onlineStoreEnabled.
  ///
  /// In es, this message translates to:
  /// **'Tienda activa'**
  String get onlineStoreEnabled;

  /// No description provided for @onlineStoreEnabledOn.
  ///
  /// In es, this message translates to:
  /// **'Tus clientes ven tu catálogo y pueden pedir.'**
  String get onlineStoreEnabledOn;

  /// No description provided for @onlineStoreEnabledOff.
  ///
  /// In es, this message translates to:
  /// **'Tu link muestra que la tienda no recibe pedidos.'**
  String get onlineStoreEnabledOff;

  /// No description provided for @onlineStoreOpenNow.
  ///
  /// In es, this message translates to:
  /// **'Abierta ahora'**
  String get onlineStoreOpenNow;

  /// No description provided for @onlineStoreClosedNow.
  ///
  /// In es, this message translates to:
  /// **'Cerrada ahora'**
  String get onlineStoreClosedNow;

  /// No description provided for @onlineStoreCopyLink.
  ///
  /// In es, this message translates to:
  /// **'Copiar'**
  String get onlineStoreCopyLink;

  /// No description provided for @onlineStoreShareLink.
  ///
  /// In es, this message translates to:
  /// **'Compartir'**
  String get onlineStoreShareLink;

  /// No description provided for @onlineStoreOpenLink.
  ///
  /// In es, this message translates to:
  /// **'Abrir'**
  String get onlineStoreOpenLink;

  /// No description provided for @onlineStoreLinkCopied.
  ///
  /// In es, this message translates to:
  /// **'Link copiado'**
  String get onlineStoreLinkCopied;

  /// No description provided for @onlineStoreShareMessage.
  ///
  /// In es, this message translates to:
  /// **'Haz tu pedido en {business}: {url}'**
  String onlineStoreShareMessage(String business, String url);

  /// No description provided for @onlineStorePosterAction.
  ///
  /// In es, this message translates to:
  /// **'Póster QR'**
  String get onlineStorePosterAction;

  /// No description provided for @onlineStorePosterScreenSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Imprímelo y pégalo en tu mostrador o puerta'**
  String get onlineStorePosterScreenSubtitle;

  /// No description provided for @onlineStorePosterTitle.
  ///
  /// In es, this message translates to:
  /// **'Escanea y pide'**
  String get onlineStorePosterTitle;

  /// No description provided for @onlineStorePosterSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Mira nuestros productos y haz tu pedido desde el celular.'**
  String get onlineStorePosterSubtitle;

  /// No description provided for @onlineStorePosterFileName.
  ///
  /// In es, this message translates to:
  /// **'poster-tienda'**
  String get onlineStorePosterFileName;

  /// No description provided for @onlineStorePublicTitle.
  ///
  /// In es, this message translates to:
  /// **'Datos públicos'**
  String get onlineStorePublicTitle;

  /// No description provided for @onlineStoreTaglineLabel.
  ///
  /// In es, this message translates to:
  /// **'Frase de tu tienda'**
  String get onlineStoreTaglineLabel;

  /// No description provided for @onlineStoreTaglineHint.
  ///
  /// In es, this message translates to:
  /// **'Ej.: Ropa, calzado y accesorios'**
  String get onlineStoreTaglineHint;

  /// No description provided for @onlineStoreWhatsAppLabel.
  ///
  /// In es, this message translates to:
  /// **'WhatsApp para pedidos'**
  String get onlineStoreWhatsAppLabel;

  /// No description provided for @onlineStoreFulfillmentTitle.
  ///
  /// In es, this message translates to:
  /// **'Entrega'**
  String get onlineStoreFulfillmentTitle;

  /// No description provided for @onlineStorePickupCaption.
  ///
  /// In es, this message translates to:
  /// **'El cliente recoge en tu tienda.'**
  String get onlineStorePickupCaption;

  /// No description provided for @onlineStoreDeliveryCaption.
  ///
  /// In es, this message translates to:
  /// **'Lo llevas a su dirección; el costo lo pones al confirmar.'**
  String get onlineStoreDeliveryCaption;

  /// No description provided for @onlineStoreDeliveryNoteLabel.
  ///
  /// In es, this message translates to:
  /// **'Nota de envío'**
  String get onlineStoreDeliveryNoteLabel;

  /// No description provided for @onlineStoreDeliveryNoteHint.
  ///
  /// In es, this message translates to:
  /// **'Ej.: Envíos en el día dentro de la ciudad'**
  String get onlineStoreDeliveryNoteHint;

  /// No description provided for @onlineStoreHoursTitle.
  ///
  /// In es, this message translates to:
  /// **'Horario'**
  String get onlineStoreHoursTitle;

  /// No description provided for @onlineStoreHoursSheetSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Puedes poner varios tramos, como mañana y tarde.'**
  String get onlineStoreHoursSheetSubtitle;

  /// No description provided for @onlineStoreClosedDay.
  ///
  /// In es, this message translates to:
  /// **'Cerrado'**
  String get onlineStoreClosedDay;

  /// No description provided for @onlineStoreAddRange.
  ///
  /// In es, this message translates to:
  /// **'Agregar horario'**
  String get onlineStoreAddRange;

  /// No description provided for @onlineStoreRemoveRange.
  ///
  /// In es, this message translates to:
  /// **'Quitar horario'**
  String get onlineStoreRemoveRange;

  /// No description provided for @onlineStoreOutsideHours.
  ///
  /// In es, this message translates to:
  /// **'Recibir pedidos fuera de horario'**
  String get onlineStoreOutsideHours;

  /// No description provided for @onlineStoreOutsideHoursCaption.
  ///
  /// In es, this message translates to:
  /// **'La web avisa al cliente cuándo abres.'**
  String get onlineStoreOutsideHoursCaption;

  /// No description provided for @onlineStoreCatalogTitle.
  ///
  /// In es, this message translates to:
  /// **'Catálogo'**
  String get onlineStoreCatalogTitle;

  /// No description provided for @onlineStoreProductsOnline.
  ///
  /// In es, this message translates to:
  /// **'{online} de {total} productos se muestran en línea'**
  String onlineStoreProductsOnline(int online, int total);

  /// No description provided for @onlineStoreProductsOnlineCaption.
  ///
  /// In es, this message translates to:
  /// **'Elige cuáles al crear o editar cada producto.'**
  String get onlineStoreProductsOnlineCaption;

  /// No description provided for @onlineStoreShowOutOfStock.
  ///
  /// In es, this message translates to:
  /// **'Mostrar productos agotados'**
  String get onlineStoreShowOutOfStock;

  /// No description provided for @onlineStoreShowOutOfStockCaption.
  ///
  /// In es, this message translates to:
  /// **'Se ven como agotados y no se pueden pedir.'**
  String get onlineStoreShowOutOfStockCaption;

  /// No description provided for @onlineStorePaymentsTitle.
  ///
  /// In es, this message translates to:
  /// **'Pagos en línea'**
  String get onlineStorePaymentsTitle;

  /// No description provided for @onlineStoreSaved.
  ///
  /// In es, this message translates to:
  /// **'Tienda en línea guardada'**
  String get onlineStoreSaved;

  /// No description provided for @ordersTitle.
  ///
  /// In es, this message translates to:
  /// **'Pedidos en línea'**
  String get ordersTitle;

  /// No description provided for @ordersSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Los pedidos de tu catálogo web'**
  String get ordersSubtitle;

  /// No description provided for @ordersImportTooltip.
  ///
  /// In es, this message translates to:
  /// **'Importar pedido de WhatsApp'**
  String get ordersImportTooltip;

  /// No description provided for @ordersFilterNew.
  ///
  /// In es, this message translates to:
  /// **'Nuevos'**
  String get ordersFilterNew;

  /// No description provided for @ordersFilterInProgress.
  ///
  /// In es, this message translates to:
  /// **'En curso'**
  String get ordersFilterInProgress;

  /// No description provided for @ordersFilterDelivered.
  ///
  /// In es, this message translates to:
  /// **'Entregados'**
  String get ordersFilterDelivered;

  /// No description provided for @ordersFilterCancelled.
  ///
  /// In es, this message translates to:
  /// **'Cancelados'**
  String get ordersFilterCancelled;

  /// No description provided for @ordersDemoTitle.
  ///
  /// In es, this message translates to:
  /// **'Modo demo'**
  String get ordersDemoTitle;

  /// No description provided for @ordersDemoMessage.
  ///
  /// In es, this message translates to:
  /// **'Los pedidos de la web llegarán aquí al conectar el servidor.'**
  String get ordersDemoMessage;

  /// No description provided for @ordersDemoSimulate.
  ///
  /// In es, this message translates to:
  /// **'Simular pedido'**
  String get ordersDemoSimulate;

  /// No description provided for @ordersEmptyNewTitle.
  ///
  /// In es, this message translates to:
  /// **'No hay pedidos nuevos'**
  String get ordersEmptyNewTitle;

  /// No description provided for @ordersEmptyNewMessage.
  ///
  /// In es, this message translates to:
  /// **'Cuando un cliente pida desde tu catálogo, aparecerá aquí.'**
  String get ordersEmptyNewMessage;

  /// No description provided for @ordersEmptyTitle.
  ///
  /// In es, this message translates to:
  /// **'No hay pedidos aquí'**
  String get ordersEmptyTitle;

  /// No description provided for @ordersEmptyMessage.
  ///
  /// In es, this message translates to:
  /// **'Prueba con otra pestaña.'**
  String get ordersEmptyMessage;

  /// No description provided for @ordersCardNew.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{1 nuevo} other{{count} nuevos}}'**
  String ordersCardNew(int count);

  /// No description provided for @ordersCardInProgress.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{1 en curso} other{{count} en curso}}'**
  String ordersCardInProgress(int count);

  /// No description provided for @ordersCardEmpty.
  ///
  /// In es, this message translates to:
  /// **'Sin pedidos pendientes'**
  String get ordersCardEmpty;

  /// No description provided for @orderStatusNew.
  ///
  /// In es, this message translates to:
  /// **'Nuevo'**
  String get orderStatusNew;

  /// No description provided for @orderStatusConfirmed.
  ///
  /// In es, this message translates to:
  /// **'Confirmado'**
  String get orderStatusConfirmed;

  /// No description provided for @orderStatusReady.
  ///
  /// In es, this message translates to:
  /// **'Listo'**
  String get orderStatusReady;

  /// No description provided for @orderStatusDelivered.
  ///
  /// In es, this message translates to:
  /// **'Entregado'**
  String get orderStatusDelivered;

  /// No description provided for @orderStatusCancelled.
  ///
  /// In es, this message translates to:
  /// **'Cancelado'**
  String get orderStatusCancelled;

  /// No description provided for @orderFulfillmentPickup.
  ///
  /// In es, this message translates to:
  /// **'Recojo en tienda'**
  String get orderFulfillmentPickup;

  /// No description provided for @orderFulfillmentDelivery.
  ///
  /// In es, this message translates to:
  /// **'Envío a domicilio'**
  String get orderFulfillmentDelivery;

  /// No description provided for @orderPlacedMinutesAgo.
  ///
  /// In es, this message translates to:
  /// **'{minutes, plural, =0{Ahora} =1{Hace 1 min} other{Hace {minutes} min}}'**
  String orderPlacedMinutesAgo(int minutes);

  /// No description provided for @orderPlacedToday.
  ///
  /// In es, this message translates to:
  /// **'Hoy · {time}'**
  String orderPlacedToday(String time);

  /// No description provided for @orderPlacedYesterday.
  ///
  /// In es, this message translates to:
  /// **'Ayer · {time}'**
  String orderPlacedYesterday(String time);

  /// No description provided for @orderDetailTitle.
  ///
  /// In es, this message translates to:
  /// **'Pedido {number}'**
  String orderDetailTitle(String number);

  /// No description provided for @orderDetailTitleLoading.
  ///
  /// In es, this message translates to:
  /// **'Pedido'**
  String get orderDetailTitleLoading;

  /// No description provided for @orderDetailLoadError.
  ///
  /// In es, this message translates to:
  /// **'No pudimos abrir este pedido'**
  String get orderDetailLoadError;

  /// No description provided for @orderImportedNote.
  ///
  /// In es, this message translates to:
  /// **'Llegó por el link de WhatsApp.'**
  String get orderImportedNote;

  /// No description provided for @orderCancelReason.
  ///
  /// In es, this message translates to:
  /// **'Cancelado: {reason}'**
  String orderCancelReason(String reason);

  /// No description provided for @orderCustomerTitle.
  ///
  /// In es, this message translates to:
  /// **'Cliente'**
  String get orderCustomerTitle;

  /// No description provided for @orderCall.
  ///
  /// In es, this message translates to:
  /// **'Llamar'**
  String get orderCall;

  /// No description provided for @orderWhatsApp.
  ///
  /// In es, this message translates to:
  /// **'WhatsApp'**
  String get orderWhatsApp;

  /// No description provided for @orderDeliveryFeePending.
  ///
  /// In es, this message translates to:
  /// **'Por definir'**
  String get orderDeliveryFeePending;

  /// No description provided for @orderPaymentMethod.
  ///
  /// In es, this message translates to:
  /// **'Pagará con'**
  String get orderPaymentMethod;

  /// No description provided for @orderHistoryTitle.
  ///
  /// In es, this message translates to:
  /// **'Historial'**
  String get orderHistoryTitle;

  /// No description provided for @orderHistoryPlaced.
  ///
  /// In es, this message translates to:
  /// **'Pedido recibido'**
  String get orderHistoryPlaced;

  /// No description provided for @orderHistoryEdited.
  ///
  /// In es, this message translates to:
  /// **'Pedido editado'**
  String get orderHistoryEdited;

  /// No description provided for @orderActionConfirm.
  ///
  /// In es, this message translates to:
  /// **'Confirmar pedido'**
  String get orderActionConfirm;

  /// No description provided for @orderActionReady.
  ///
  /// In es, this message translates to:
  /// **'Marcar como listo'**
  String get orderActionReady;

  /// No description provided for @orderActionCheckout.
  ///
  /// In es, this message translates to:
  /// **'Cobrar pedido'**
  String get orderActionCheckout;

  /// No description provided for @orderActionViewSale.
  ///
  /// In es, this message translates to:
  /// **'Ver venta'**
  String get orderActionViewSale;

  /// No description provided for @orderActionEdit.
  ///
  /// In es, this message translates to:
  /// **'Editar'**
  String get orderActionEdit;

  /// No description provided for @orderActionCancel.
  ///
  /// In es, this message translates to:
  /// **'Cancelar pedido'**
  String get orderActionCancel;

  /// No description provided for @orderNotifyAction.
  ///
  /// In es, this message translates to:
  /// **'Avisar'**
  String get orderNotifyAction;

  /// No description provided for @orderConfirmedToast.
  ///
  /// In es, this message translates to:
  /// **'Pedido confirmado'**
  String get orderConfirmedToast;

  /// No description provided for @orderReadyToast.
  ///
  /// In es, this message translates to:
  /// **'Pedido listo'**
  String get orderReadyToast;

  /// No description provided for @orderCancelledToast.
  ///
  /// In es, this message translates to:
  /// **'Pedido cancelado'**
  String get orderCancelledToast;

  /// No description provided for @orderEditedToast.
  ///
  /// In es, this message translates to:
  /// **'Pedido actualizado'**
  String get orderEditedToast;

  /// No description provided for @orderDeliveryFeeTitle.
  ///
  /// In es, this message translates to:
  /// **'Costo de envío'**
  String get orderDeliveryFeeTitle;

  /// No description provided for @orderDeliveryFeeSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Se suma al total del pedido. Déjalo vacío si el envío es gratis.'**
  String get orderDeliveryFeeSubtitle;

  /// No description provided for @orderCancelTitle.
  ///
  /// In es, this message translates to:
  /// **'¿Cancelar el pedido {number}?'**
  String orderCancelTitle(String number);

  /// No description provided for @orderCancelMessage.
  ///
  /// In es, this message translates to:
  /// **'El cliente verá que fue cancelado. Elige o escribe el motivo.'**
  String get orderCancelMessage;

  /// No description provided for @orderCancelReasonNoStock.
  ///
  /// In es, this message translates to:
  /// **'Sin stock'**
  String get orderCancelReasonNoStock;

  /// No description provided for @orderCancelReasonNoAnswer.
  ///
  /// In es, this message translates to:
  /// **'El cliente no respondió'**
  String get orderCancelReasonNoAnswer;

  /// No description provided for @orderCancelReasonCustomer.
  ///
  /// In es, this message translates to:
  /// **'El cliente canceló'**
  String get orderCancelReasonCustomer;

  /// No description provided for @orderEditTitle.
  ///
  /// In es, this message translates to:
  /// **'Editar pedido {number}'**
  String orderEditTitle(String number);

  /// No description provided for @orderEditSave.
  ///
  /// In es, this message translates to:
  /// **'Guardar · {total}'**
  String orderEditSave(String total);

  /// No description provided for @orderCompletedBackToOrder.
  ///
  /// In es, this message translates to:
  /// **'Volver al pedido'**
  String get orderCompletedBackToOrder;

  /// No description provided for @orderArrivedToast.
  ///
  /// In es, this message translates to:
  /// **'Nuevo pedido {number} · {total}'**
  String orderArrivedToast(String number, String total);

  /// No description provided for @orderArrivedView.
  ///
  /// In es, this message translates to:
  /// **'Ver'**
  String get orderArrivedView;

  /// No description provided for @orderImportTitle.
  ///
  /// In es, this message translates to:
  /// **'Importar pedido'**
  String get orderImportTitle;

  /// No description provided for @orderImportSubtitle.
  ///
  /// In es, this message translates to:
  /// **'De un mensaje de WhatsApp de tu catálogo'**
  String get orderImportSubtitle;

  /// No description provided for @orderImportFieldLabel.
  ///
  /// In es, this message translates to:
  /// **'Mensaje o link del pedido'**
  String get orderImportFieldLabel;

  /// No description provided for @orderImportFieldHint.
  ///
  /// In es, this message translates to:
  /// **'Pega aquí el mensaje que te llegó por WhatsApp'**
  String get orderImportFieldHint;

  /// No description provided for @orderImportPaste.
  ///
  /// In es, this message translates to:
  /// **'Pegar'**
  String get orderImportPaste;

  /// No description provided for @orderImportAction.
  ///
  /// In es, this message translates to:
  /// **'Importar pedido'**
  String get orderImportAction;

  /// No description provided for @orderImportHowTitle.
  ///
  /// In es, this message translates to:
  /// **'¿Cómo funciona?'**
  String get orderImportHowTitle;

  /// No description provided for @orderImportHowMessage.
  ///
  /// In es, this message translates to:
  /// **'Cada pedido de tu catálogo web llega por WhatsApp con un link. Tócalo en este celular para abrirlo aquí, o copia el mensaje y pégalo arriba.'**
  String get orderImportHowMessage;

  /// No description provided for @orderImportedToast.
  ///
  /// In es, this message translates to:
  /// **'Pedido {number} en tu bandeja'**
  String orderImportedToast(String number);

  /// No description provided for @orderMessageNew.
  ///
  /// In es, this message translates to:
  /// **'Hola {name}, te escribimos de {store} por tu pedido {number}.'**
  String orderMessageNew(String name, String number, String store);

  /// No description provided for @orderMessageConfirmed.
  ///
  /// In es, this message translates to:
  /// **'Hola {name}, confirmamos tu pedido {number}. Total: {total}. ¡Ya lo estamos preparando!'**
  String orderMessageConfirmed(String name, String number, String total);

  /// No description provided for @orderMessageConfirmedDelivery.
  ///
  /// In es, this message translates to:
  /// **'Hola {name}, confirmamos tu pedido {number}. Envío: {fee}. Total: {total}. ¡Ya lo estamos preparando!'**
  String orderMessageConfirmedDelivery(
    String name,
    String number,
    String fee,
    String total,
  );

  /// No description provided for @orderMessageReadyPickup.
  ///
  /// In es, this message translates to:
  /// **'Hola {name}, tu pedido {number} está listo. Puedes recogerlo en {store}.'**
  String orderMessageReadyPickup(String name, String number, String store);

  /// No description provided for @orderMessageReadyDelivery.
  ///
  /// In es, this message translates to:
  /// **'Hola {name}, tu pedido {number} está listo y va en camino.'**
  String orderMessageReadyDelivery(String name, String number);

  /// No description provided for @orderMessageDelivered.
  ///
  /// In es, this message translates to:
  /// **'Hola {name}, ¡gracias por tu compra! Tu pedido {number} fue entregado.'**
  String orderMessageDelivered(String name, String number);

  /// No description provided for @orderMessageCancelled.
  ///
  /// In es, this message translates to:
  /// **'Hola {name}, lamentamos avisarte que tu pedido {number} fue cancelado: {reason}.'**
  String orderMessageCancelled(String name, String number, String reason);

  /// No description provided for @receiptDeliveryLabel.
  ///
  /// In es, this message translates to:
  /// **'Envío'**
  String get receiptDeliveryLabel;

  /// No description provided for @saleDetailChannel.
  ///
  /// In es, this message translates to:
  /// **'Origen'**
  String get saleDetailChannel;

  /// No description provided for @saleDetailOnlineOrder.
  ///
  /// In es, this message translates to:
  /// **'Pedido en línea {number}'**
  String saleDetailOnlineOrder(String number);

  /// No description provided for @authSignInPasswordResetHelp.
  ///
  /// In es, this message translates to:
  /// **'Pídele al dueño del negocio que te genere una contraseña temporal desde Equipo.'**
  String get authSignInPasswordResetHelp;

  /// No description provided for @authAccountPhoneOptional.
  ///
  /// In es, this message translates to:
  /// **'Celular (opcional)'**
  String get authAccountPhoneOptional;

  /// No description provided for @authChangePasswordTitle.
  ///
  /// In es, this message translates to:
  /// **'Crea tu contraseña'**
  String get authChangePasswordTitle;

  /// No description provided for @authChangePasswordSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Entraste con una contraseña temporal. Elige una nueva para continuar.'**
  String get authChangePasswordSubtitle;

  /// No description provided for @authCurrentPasswordLabel.
  ///
  /// In es, this message translates to:
  /// **'Contraseña temporal o actual'**
  String get authCurrentPasswordLabel;

  /// No description provided for @authNewPasswordLabel.
  ///
  /// In es, this message translates to:
  /// **'Nueva contraseña'**
  String get authNewPasswordLabel;

  /// No description provided for @authNewPasswordHelper.
  ///
  /// In es, this message translates to:
  /// **'Al menos 8 caracteres, con letras y números.'**
  String get authNewPasswordHelper;

  /// No description provided for @authChangePasswordSubmit.
  ///
  /// In es, this message translates to:
  /// **'Guardar contraseña'**
  String get authChangePasswordSubmit;

  /// No description provided for @contextSelectorTitle.
  ///
  /// In es, this message translates to:
  /// **'¿Dónde trabajas hoy?'**
  String get contextSelectorTitle;

  /// No description provided for @contextSelectorBusiness.
  ///
  /// In es, this message translates to:
  /// **'Negocio'**
  String get contextSelectorBusiness;

  /// No description provided for @contextSelectorBranch.
  ///
  /// In es, this message translates to:
  /// **'Sucursal'**
  String get contextSelectorBranch;

  /// No description provided for @contextSelectorNoBranches.
  ///
  /// In es, this message translates to:
  /// **'No tienes sucursales asignadas. Pide al dueño que te dé acceso.'**
  String get contextSelectorNoBranches;

  /// No description provided for @contextSelectorConfirm.
  ///
  /// In es, this message translates to:
  /// **'Continuar'**
  String get contextSelectorConfirm;

  /// No description provided for @dashboardBranchLabel.
  ///
  /// In es, this message translates to:
  /// **'{branch} · {code}'**
  String dashboardBranchLabel(String branch, String code);

  /// No description provided for @moreSwitchContext.
  ///
  /// In es, this message translates to:
  /// **'Cambiar de sucursal'**
  String get moreSwitchContext;

  /// No description provided for @moreSwitchContextHint.
  ///
  /// In es, this message translates to:
  /// **'Ventas, stock y caja son de cada sucursal'**
  String get moreSwitchContextHint;

  /// No description provided for @catalogVariantPriceLabel.
  ///
  /// In es, this message translates to:
  /// **'Precio propio'**
  String get catalogVariantPriceLabel;

  /// No description provided for @catalogVariantPriceHelper.
  ///
  /// In es, this message translates to:
  /// **'Vacío: se vende al precio del producto.'**
  String get catalogVariantPriceHelper;

  /// No description provided for @catalogDetailMoreActions.
  ///
  /// In es, this message translates to:
  /// **'Más opciones'**
  String get catalogDetailMoreActions;

  /// No description provided for @catalogArchiveProduct.
  ///
  /// In es, this message translates to:
  /// **'Archivar producto'**
  String get catalogArchiveProduct;

  /// No description provided for @catalogRestoreProduct.
  ///
  /// In es, this message translates to:
  /// **'Restaurar producto'**
  String get catalogRestoreProduct;

  /// No description provided for @catalogArchivedBanner.
  ///
  /// In es, this message translates to:
  /// **'Producto archivado: no aparece en las listas ni se puede vender.'**
  String get catalogArchivedBanner;

  /// No description provided for @catalogBranchPriceAction.
  ///
  /// In es, this message translates to:
  /// **'Precio en esta sucursal'**
  String get catalogBranchPriceAction;

  /// No description provided for @catalogBranchPriceTitle.
  ///
  /// In es, this message translates to:
  /// **'Precio en {branch}'**
  String catalogBranchPriceTitle(String branch);

  /// No description provided for @catalogBranchPriceHelper.
  ///
  /// In es, this message translates to:
  /// **'Precio general: {price}'**
  String catalogBranchPriceHelper(String price);

  /// No description provided for @catalogBranchPriceRemove.
  ///
  /// In es, this message translates to:
  /// **'Usar el precio general'**
  String get catalogBranchPriceRemove;

  /// No description provided for @catalogOtherBranchesTitle.
  ///
  /// In es, this message translates to:
  /// **'Stock en otras sucursales'**
  String get catalogOtherBranchesTitle;

  /// No description provided for @catalogOtherBranchesUnits.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{1 unidad} other{{count} unidades}}'**
  String catalogOtherBranchesUnits(int count);

  /// No description provided for @inventoryTypeTransferOut.
  ///
  /// In es, this message translates to:
  /// **'Transferencia enviada'**
  String get inventoryTypeTransferOut;

  /// No description provided for @inventoryTypeTransferIn.
  ///
  /// In es, this message translates to:
  /// **'Transferencia recibida'**
  String get inventoryTypeTransferIn;

  /// No description provided for @inventoryFilterTransfers.
  ///
  /// In es, this message translates to:
  /// **'Transferencias'**
  String get inventoryFilterTransfers;

  /// No description provided for @failureTransferDestinationRequired.
  ///
  /// In es, this message translates to:
  /// **'Elige la sucursal de destino.'**
  String get failureTransferDestinationRequired;

  /// No description provided for @failureEmptyTransfer.
  ///
  /// In es, this message translates to:
  /// **'Agrega al menos un producto a la transferencia.'**
  String get failureEmptyTransfer;

  /// No description provided for @transfersTitle.
  ///
  /// In es, this message translates to:
  /// **'Transferencias'**
  String get transfersTitle;

  /// No description provided for @transfersSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Stock entre tus sucursales'**
  String get transfersSubtitle;

  /// No description provided for @transfersIncoming.
  ///
  /// In es, this message translates to:
  /// **'Por recibir'**
  String get transfersIncoming;

  /// No description provided for @transfersOutgoing.
  ///
  /// In es, this message translates to:
  /// **'Enviadas'**
  String get transfersOutgoing;

  /// No description provided for @transfersNew.
  ///
  /// In es, this message translates to:
  /// **'Nueva transferencia'**
  String get transfersNew;

  /// No description provided for @transfersLoadFailed.
  ///
  /// In es, this message translates to:
  /// **'No pudimos cargar las transferencias'**
  String get transfersLoadFailed;

  /// No description provided for @transfersEmptyIncomingTitle.
  ///
  /// In es, this message translates to:
  /// **'Nada por recibir'**
  String get transfersEmptyIncomingTitle;

  /// No description provided for @transfersEmptyIncomingMessage.
  ///
  /// In es, this message translates to:
  /// **'Cuando otra sucursal te envíe productos, aparecerán aquí.'**
  String get transfersEmptyIncomingMessage;

  /// No description provided for @transfersEmptyOutgoingTitle.
  ///
  /// In es, this message translates to:
  /// **'Sin transferencias enviadas'**
  String get transfersEmptyOutgoingTitle;

  /// No description provided for @transfersEmptyOutgoingMessage.
  ///
  /// In es, this message translates to:
  /// **'Envía productos a otra sucursal con «Nueva transferencia».'**
  String get transfersEmptyOutgoingMessage;

  /// No description provided for @transfersFrom.
  ///
  /// In es, this message translates to:
  /// **'Desde {branch}'**
  String transfersFrom(String branch);

  /// No description provided for @transfersTo.
  ///
  /// In es, this message translates to:
  /// **'Hacia {branch}'**
  String transfersTo(String branch);

  /// No description provided for @transfersUnits.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{1 unidad} other{{count} unidades}}'**
  String transfersUnits(int count);

  /// No description provided for @transferStatusDraft.
  ///
  /// In es, this message translates to:
  /// **'Borrador'**
  String get transferStatusDraft;

  /// No description provided for @transferStatusSent.
  ///
  /// In es, this message translates to:
  /// **'En camino'**
  String get transferStatusSent;

  /// No description provided for @transferStatusReceived.
  ///
  /// In es, this message translates to:
  /// **'Recibida'**
  String get transferStatusReceived;

  /// No description provided for @transferStatusCancelled.
  ///
  /// In es, this message translates to:
  /// **'Cancelada'**
  String get transferStatusCancelled;

  /// No description provided for @transferFormTitle.
  ///
  /// In es, this message translates to:
  /// **'Nueva transferencia'**
  String get transferFormTitle;

  /// No description provided for @transferFormDestination.
  ///
  /// In es, this message translates to:
  /// **'Sucursal de destino'**
  String get transferFormDestination;

  /// No description provided for @transferFormNoDestinations.
  ///
  /// In es, this message translates to:
  /// **'No hay otra sucursal activa a la que enviar.'**
  String get transferFormNoDestinations;

  /// No description provided for @transferFormAddProduct.
  ///
  /// In es, this message translates to:
  /// **'Agregar producto'**
  String get transferFormAddProduct;

  /// No description provided for @transferFormEmptyTitle.
  ///
  /// In es, this message translates to:
  /// **'Agrega productos'**
  String get transferFormEmptyTitle;

  /// No description provided for @transferFormEmptyMessage.
  ///
  /// In es, this message translates to:
  /// **'Elige los productos y las unidades que vas a enviar.'**
  String get transferFormEmptyMessage;

  /// No description provided for @transferFormAvailable.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{1 disponible} other{{count} disponibles}}'**
  String transferFormAvailable(int count);

  /// No description provided for @transferFormSend.
  ///
  /// In es, this message translates to:
  /// **'Crear y enviar'**
  String get transferFormSend;

  /// No description provided for @transferFormSendUnits.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{Enviar 1 unidad} other{Enviar {count} unidades}}'**
  String transferFormSendUnits(int count);

  /// No description provided for @transferFormSaveDraft.
  ///
  /// In es, this message translates to:
  /// **'Guardar como borrador'**
  String get transferFormSaveDraft;

  /// No description provided for @transferFormSent.
  ///
  /// In es, this message translates to:
  /// **'Transferencia {number} enviada'**
  String transferFormSent(String number);

  /// No description provided for @transferFormDrafted.
  ///
  /// In es, this message translates to:
  /// **'Transferencia {number} guardada como borrador'**
  String transferFormDrafted(String number);

  /// No description provided for @transferDetailRoute.
  ///
  /// In es, this message translates to:
  /// **'{from} → {to}'**
  String transferDetailRoute(String from, String to);

  /// No description provided for @transferDetailCreated.
  ///
  /// In es, this message translates to:
  /// **'Creada'**
  String get transferDetailCreated;

  /// No description provided for @transferDetailSentAt.
  ///
  /// In es, this message translates to:
  /// **'Enviada'**
  String get transferDetailSentAt;

  /// No description provided for @transferDetailReceivedAt.
  ///
  /// In es, this message translates to:
  /// **'Recibida'**
  String get transferDetailReceivedAt;

  /// No description provided for @transferDetailLinesTitle.
  ///
  /// In es, this message translates to:
  /// **'Productos'**
  String get transferDetailLinesTitle;

  /// No description provided for @transferDetailSentUnits.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{1 enviada} other{{count} enviadas}}'**
  String transferDetailSentUnits(int count);

  /// No description provided for @transferDetailReceivedUnits.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{1 recibida} other{{count} recibidas}}'**
  String transferDetailReceivedUnits(int count);

  /// No description provided for @transferDetailShortage.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{falta 1} other{faltan {count}}}'**
  String transferDetailShortage(int count);

  /// No description provided for @transferDetailShortageTotal.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{Faltó 1 unidad en el camino} other{Faltaron {count} unidades en el camino}}'**
  String transferDetailShortageTotal(int count);

  /// No description provided for @transferDetailReceiveHint.
  ///
  /// In es, this message translates to:
  /// **'Cuenta lo que llegó y ajusta cada producto; lo que falte queda registrado como faltante.'**
  String get transferDetailReceiveHint;

  /// No description provided for @transferDetailReceive.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{Recibir 1 unidad} other{Recibir {count} unidades}}'**
  String transferDetailReceive(int count);

  /// No description provided for @transferDetailReceivedDone.
  ///
  /// In es, this message translates to:
  /// **'Transferencia recibida: el stock ya está en esta sucursal'**
  String get transferDetailReceivedDone;

  /// No description provided for @transferDetailSend.
  ///
  /// In es, this message translates to:
  /// **'Enviar ahora'**
  String get transferDetailSend;

  /// No description provided for @transferDetailCancel.
  ///
  /// In es, this message translates to:
  /// **'Cancelar transferencia'**
  String get transferDetailCancel;

  /// No description provided for @transferDetailCancelConfirm.
  ///
  /// In es, this message translates to:
  /// **'¿Cancelar la transferencia {number}? No se moverá stock.'**
  String transferDetailCancelConfirm(String number);

  /// No description provided for @transferDetailCancelled.
  ///
  /// In es, this message translates to:
  /// **'Transferencia cancelada'**
  String get transferDetailCancelled;

  /// No description provided for @accountTransfersHint.
  ///
  /// In es, this message translates to:
  /// **'Envía y recibe stock entre sucursales'**
  String get accountTransfersHint;

  /// No description provided for @paymentMethodOther.
  ///
  /// In es, this message translates to:
  /// **'Otro'**
  String get paymentMethodOther;

  /// No description provided for @failurePaymentMethodNameInvalid.
  ///
  /// In es, this message translates to:
  /// **'El nombre del método debe tener entre 2 y 40 caracteres.'**
  String get failurePaymentMethodNameInvalid;

  /// No description provided for @paymentMethodsTitle.
  ///
  /// In es, this message translates to:
  /// **'Métodos de pago'**
  String get paymentMethodsTitle;

  /// No description provided for @paymentMethodsSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Arrastra para elegir el orden en el cobro'**
  String get paymentMethodsSubtitle;

  /// No description provided for @paymentMethodsAddTitle.
  ///
  /// In es, this message translates to:
  /// **'Agregar método'**
  String get paymentMethodsAddTitle;

  /// No description provided for @paymentMethodsEditTitle.
  ///
  /// In es, this message translates to:
  /// **'Editar método'**
  String get paymentMethodsEditTitle;

  /// No description provided for @paymentMethodsLoadFailed.
  ///
  /// In es, this message translates to:
  /// **'No pudimos cargar los métodos de pago'**
  String get paymentMethodsLoadFailed;

  /// No description provided for @paymentMethodsInactiveTitle.
  ///
  /// In es, this message translates to:
  /// **'Desactivados'**
  String get paymentMethodsInactiveTitle;

  /// No description provided for @paymentMethodsOnlineTag.
  ///
  /// In es, this message translates to:
  /// **'en la tienda'**
  String get paymentMethodsOnlineTag;

  /// No description provided for @paymentMethodsReferenceTag.
  ///
  /// In es, this message translates to:
  /// **'pide referencia'**
  String get paymentMethodsReferenceTag;

  /// No description provided for @paymentMethodsTypeLabel.
  ///
  /// In es, this message translates to:
  /// **'Tipo'**
  String get paymentMethodsTypeLabel;

  /// No description provided for @paymentMethodsNameLabel.
  ///
  /// In es, this message translates to:
  /// **'Nombre'**
  String get paymentMethodsNameLabel;

  /// No description provided for @paymentMethodsNameHint.
  ///
  /// In es, this message translates to:
  /// **'Ej.: QR Banco Unión'**
  String get paymentMethodsNameHint;

  /// No description provided for @paymentMethodsDetailsLabel.
  ///
  /// In es, this message translates to:
  /// **'Datos para el cliente'**
  String get paymentMethodsDetailsLabel;

  /// No description provided for @paymentMethodsDetailsHint.
  ///
  /// In es, this message translates to:
  /// **'Cuenta, titular o lo que necesite para pagar'**
  String get paymentMethodsDetailsHint;

  /// No description provided for @paymentMethodsShowOnline.
  ///
  /// In es, this message translates to:
  /// **'Mostrar en la tienda en línea'**
  String get paymentMethodsShowOnline;

  /// No description provided for @paymentMethodsRequiresReference.
  ///
  /// In es, this message translates to:
  /// **'Pide referencia'**
  String get paymentMethodsRequiresReference;

  /// No description provided for @paymentMethodsRequiresReferenceHint.
  ///
  /// In es, this message translates to:
  /// **'Al cobrar hay que anotar el número de la transferencia o del voucher.'**
  String get paymentMethodsRequiresReferenceHint;

  /// No description provided for @paymentMethodsSaved.
  ///
  /// In es, this message translates to:
  /// **'Método de pago guardado'**
  String get paymentMethodsSaved;

  /// No description provided for @paymentMethodsQrTitle.
  ///
  /// In es, this message translates to:
  /// **'Imagen del QR'**
  String get paymentMethodsQrTitle;

  /// No description provided for @paymentMethodsQrSubtitle.
  ///
  /// In es, this message translates to:
  /// **'La foto del QR que escanean tus clientes'**
  String get paymentMethodsQrSubtitle;

  /// No description provided for @paymentMethodsQrSaved.
  ///
  /// In es, this message translates to:
  /// **'QR guardado'**
  String get paymentMethodsQrSaved;

  /// No description provided for @accountPaymentMethodsHint.
  ///
  /// In es, this message translates to:
  /// **'Efectivo, QR, tarjeta y el orden del cobro'**
  String get accountPaymentMethodsHint;

  /// No description provided for @failureCashRegisterNameInvalid.
  ///
  /// In es, this message translates to:
  /// **'El nombre de la caja debe tener entre 2 y 40 caracteres.'**
  String get failureCashRegisterNameInvalid;

  /// No description provided for @cashRegisterClosedToast.
  ///
  /// In es, this message translates to:
  /// **'Caja cerrada'**
  String get cashRegisterClosedToast;

  /// No description provided for @cashRegisterBlindTitle.
  ///
  /// In es, this message translates to:
  /// **'Cuenta el efectivo'**
  String get cashRegisterBlindTitle;

  /// No description provided for @cashRegisterBlindMessage.
  ///
  /// In es, this message translates to:
  /// **'Cuenta todo el efectivo de la caja e ingrésalo abajo. El encargado revisa si cuadra.'**
  String get cashRegisterBlindMessage;

  /// No description provided for @cashRegisterCashInLabel.
  ///
  /// In es, this message translates to:
  /// **'Entradas de efectivo'**
  String get cashRegisterCashInLabel;

  /// No description provided for @cashRegisterCashOutLabel.
  ///
  /// In es, this message translates to:
  /// **'Salidas de efectivo'**
  String get cashRegisterCashOutLabel;

  /// No description provided for @cashRegisterPickerTitle.
  ///
  /// In es, this message translates to:
  /// **'Elige la caja'**
  String get cashRegisterPickerTitle;

  /// No description provided for @cashRegisterPickerClosed.
  ///
  /// In es, this message translates to:
  /// **'Cerrada'**
  String get cashRegisterPickerClosed;

  /// No description provided for @cashRegisterPickerOpenBy.
  ///
  /// In es, this message translates to:
  /// **'Abierta por {name} · desde {time}'**
  String cashRegisterPickerOpenBy(String name, String time);

  /// No description provided for @cashRegisterPickerNoRegisters.
  ///
  /// In es, this message translates to:
  /// **'Esta sucursal no tiene cajas activas. Pide al encargado que agregue una.'**
  String get cashRegisterPickerNoRegisters;

  /// No description provided for @cashRegisterPickRegisterFirst.
  ///
  /// In es, this message translates to:
  /// **'Elige una caja para abrirla'**
  String get cashRegisterPickRegisterFirst;

  /// No description provided for @cashRegisterActionsTitle.
  ///
  /// In es, this message translates to:
  /// **'Caja'**
  String get cashRegisterActionsTitle;

  /// No description provided for @cashRegisterActionClose.
  ///
  /// In es, this message translates to:
  /// **'Cerrar caja'**
  String get cashRegisterActionClose;

  /// No description provided for @cashRegisterActionSwitch.
  ///
  /// In es, this message translates to:
  /// **'Cambiar de caja'**
  String get cashRegisterActionSwitch;

  /// No description provided for @cashRegisterActionSwitchHint.
  ///
  /// In es, this message translates to:
  /// **'Sigue abierta; vuelves a elegir con cuál trabajar'**
  String get cashRegisterActionSwitchHint;

  /// No description provided for @salesCashRegisterNamedOpenStatus.
  ///
  /// In es, this message translates to:
  /// **'{name} abierta'**
  String salesCashRegisterNamedOpenStatus(String name);

  /// No description provided for @cashRegisterRegisterLabel.
  ///
  /// In es, this message translates to:
  /// **'Caja'**
  String get cashRegisterRegisterLabel;

  /// No description provided for @cashRegistersTitle.
  ///
  /// In es, this message translates to:
  /// **'Cajas'**
  String get cashRegistersTitle;

  /// No description provided for @cashRegistersAddTitle.
  ///
  /// In es, this message translates to:
  /// **'Agregar caja'**
  String get cashRegistersAddTitle;

  /// No description provided for @cashRegistersRenameTitle.
  ///
  /// In es, this message translates to:
  /// **'Renombrar caja'**
  String get cashRegistersRenameTitle;

  /// No description provided for @cashRegistersNameHint.
  ///
  /// In es, this message translates to:
  /// **'Ej.: Caja 2'**
  String get cashRegistersNameHint;

  /// No description provided for @cashRegistersSaved.
  ///
  /// In es, this message translates to:
  /// **'Caja guardada'**
  String get cashRegistersSaved;

  /// No description provided for @cashRegistersLoadFailed.
  ///
  /// In es, this message translates to:
  /// **'No pudimos cargar las cajas'**
  String get cashRegistersLoadFailed;

  /// No description provided for @cashRegistersInactive.
  ///
  /// In es, this message translates to:
  /// **'Desactivada'**
  String get cashRegistersInactive;

  /// No description provided for @accountCashRegistersHint.
  ///
  /// In es, this message translates to:
  /// **'Las cajas de esta sucursal'**
  String get accountCashRegistersHint;

  /// No description provided for @failureInvalidCashMovementAmount.
  ///
  /// In es, this message translates to:
  /// **'Ingresa un monto mayor a cero.'**
  String get failureInvalidCashMovementAmount;

  /// No description provided for @cashMovementReasonChangeFund.
  ///
  /// In es, this message translates to:
  /// **'Fondo de cambio'**
  String get cashMovementReasonChangeFund;

  /// No description provided for @cashMovementReasonExpense.
  ///
  /// In es, this message translates to:
  /// **'Gasto'**
  String get cashMovementReasonExpense;

  /// No description provided for @cashMovementReasonWithdrawal.
  ///
  /// In es, this message translates to:
  /// **'Retiro'**
  String get cashMovementReasonWithdrawal;

  /// No description provided for @cashMovementReasonSupplierPayment.
  ///
  /// In es, this message translates to:
  /// **'Pago a proveedor'**
  String get cashMovementReasonSupplierPayment;

  /// No description provided for @cashMovementReasonOther.
  ///
  /// In es, this message translates to:
  /// **'Otro'**
  String get cashMovementReasonOther;

  /// No description provided for @cashMovementsTitle.
  ///
  /// In es, this message translates to:
  /// **'Entradas y salidas'**
  String get cashMovementsTitle;

  /// No description provided for @cashMovementsRecordTitle.
  ///
  /// In es, this message translates to:
  /// **'Registrar entrada o salida'**
  String get cashMovementsRecordTitle;

  /// No description provided for @cashMovementsIn.
  ///
  /// In es, this message translates to:
  /// **'Entrada'**
  String get cashMovementsIn;

  /// No description provided for @cashMovementsOut.
  ///
  /// In es, this message translates to:
  /// **'Salida'**
  String get cashMovementsOut;

  /// No description provided for @cashMovementsReasonLabel.
  ///
  /// In es, this message translates to:
  /// **'Motivo'**
  String get cashMovementsReasonLabel;

  /// No description provided for @cashMovementsAmountLabel.
  ///
  /// In es, this message translates to:
  /// **'Monto'**
  String get cashMovementsAmountLabel;

  /// No description provided for @cashMovementsDescriptionLabel.
  ///
  /// In es, this message translates to:
  /// **'Detalle'**
  String get cashMovementsDescriptionLabel;

  /// No description provided for @cashMovementsDescriptionHint.
  ///
  /// In es, this message translates to:
  /// **'Ej.: bolsas, almuerzo, depósito al banco'**
  String get cashMovementsDescriptionHint;

  /// No description provided for @cashMovementsAddPhoto.
  ///
  /// In es, this message translates to:
  /// **'Foto del comprobante'**
  String get cashMovementsAddPhoto;

  /// No description provided for @cashMovementsChangePhoto.
  ///
  /// In es, this message translates to:
  /// **'Cambiar foto'**
  String get cashMovementsChangePhoto;

  /// No description provided for @cashMovementsPhotoTitle.
  ///
  /// In es, this message translates to:
  /// **'Foto del comprobante'**
  String get cashMovementsPhotoTitle;

  /// No description provided for @cashMovementsPhotoSubtitle.
  ///
  /// In es, this message translates to:
  /// **'La factura o el recibo de la entrada o salida'**
  String get cashMovementsPhotoSubtitle;

  /// No description provided for @cashMovementsInSaved.
  ///
  /// In es, this message translates to:
  /// **'Entrada de {amount} registrada'**
  String cashMovementsInSaved(String amount);

  /// No description provided for @cashMovementsOutSaved.
  ///
  /// In es, this message translates to:
  /// **'Salida de {amount} registrada'**
  String cashMovementsOutSaved(String amount);

  /// No description provided for @cashMovementsEmptyTitle.
  ///
  /// In es, this message translates to:
  /// **'Sin entradas ni salidas'**
  String get cashMovementsEmptyTitle;

  /// No description provided for @cashMovementsEmptyMessage.
  ///
  /// In es, this message translates to:
  /// **'Registra aquí el dinero que pones o sacas de la caja fuera de una venta.'**
  String get cashMovementsEmptyMessage;

  /// No description provided for @cashMovementsLoadFailed.
  ///
  /// In es, this message translates to:
  /// **'No pudimos cargar los movimientos de caja'**
  String get cashMovementsLoadFailed;

  /// No description provided for @cashRegisterActionMovements.
  ///
  /// In es, this message translates to:
  /// **'Entradas y salidas'**
  String get cashRegisterActionMovements;

  /// No description provided for @cashSessionsTitle.
  ///
  /// In es, this message translates to:
  /// **'Historial de cierres'**
  String get cashSessionsTitle;

  /// No description provided for @cashSessionsLoadFailed.
  ///
  /// In es, this message translates to:
  /// **'No pudimos cargar los cierres'**
  String get cashSessionsLoadFailed;

  /// No description provided for @cashSessionsEmptyTitle.
  ///
  /// In es, this message translates to:
  /// **'Todavía no hay cierres'**
  String get cashSessionsEmptyTitle;

  /// No description provided for @cashSessionsEmptyMessage.
  ///
  /// In es, this message translates to:
  /// **'Cada caja cerrada aparecerá aquí con su diferencia.'**
  String get cashSessionsEmptyMessage;

  /// No description provided for @cashSessionsOpenedBy.
  ///
  /// In es, this message translates to:
  /// **'Abierta por {name}'**
  String cashSessionsOpenedBy(String name);

  /// No description provided for @cashSessionsClosedBy.
  ///
  /// In es, this message translates to:
  /// **'Cerrada por {name}'**
  String cashSessionsClosedBy(String name);

  /// No description provided for @cashSessionsOpen.
  ///
  /// In es, this message translates to:
  /// **'Abierta'**
  String get cashSessionsOpen;

  /// No description provided for @cashSessionsBalanced.
  ///
  /// In es, this message translates to:
  /// **'Cuadró'**
  String get cashSessionsBalanced;

  /// No description provided for @cashSessionsOpenedLabel.
  ///
  /// In es, this message translates to:
  /// **'Apertura'**
  String get cashSessionsOpenedLabel;

  /// No description provided for @cashSessionsClosedLabel.
  ///
  /// In es, this message translates to:
  /// **'Cierre'**
  String get cashSessionsClosedLabel;

  /// No description provided for @accountCashSessionsHint.
  ///
  /// In es, this message translates to:
  /// **'Cierres de caja y sus diferencias'**
  String get accountCashSessionsHint;

  /// No description provided for @salesNewSale.
  ///
  /// In es, this message translates to:
  /// **'Nueva venta'**
  String get salesNewSale;

  /// No description provided for @salesCheckoutAddPayment.
  ///
  /// In es, this message translates to:
  /// **'Agregar otro pago'**
  String get salesCheckoutAddPayment;

  /// No description provided for @salesCheckoutPaymentsTitle.
  ///
  /// In es, this message translates to:
  /// **'Pagos'**
  String get salesCheckoutPaymentsTitle;

  /// No description provided for @salesCheckoutPaymentAmount.
  ///
  /// In es, this message translates to:
  /// **'Monto'**
  String get salesCheckoutPaymentAmount;

  /// No description provided for @salesCheckoutReceivedShort.
  ///
  /// In es, this message translates to:
  /// **'Recibido'**
  String get salesCheckoutReceivedShort;

  /// No description provided for @salesCheckoutReference.
  ///
  /// In es, this message translates to:
  /// **'Referencia'**
  String get salesCheckoutReference;

  /// No description provided for @salesCheckoutReferenceHint.
  ///
  /// In es, this message translates to:
  /// **'N.º de transferencia o voucher'**
  String get salesCheckoutReferenceHint;

  /// No description provided for @salesCheckoutRemovePayment.
  ///
  /// In es, this message translates to:
  /// **'Quitar este pago'**
  String get salesCheckoutRemovePayment;

  /// No description provided for @salesCheckoutPaymentsBalanced.
  ///
  /// In es, this message translates to:
  /// **'Los pagos cubren el total'**
  String get salesCheckoutPaymentsBalanced;

  /// No description provided for @salesCheckoutPaymentsMissing.
  ///
  /// In es, this message translates to:
  /// **'Falta {amount}'**
  String salesCheckoutPaymentsMissing(String amount);

  /// No description provided for @salesCheckoutPaymentsOver.
  ///
  /// In es, this message translates to:
  /// **'Sobra {amount}'**
  String salesCheckoutPaymentsOver(String amount);

  /// No description provided for @salesCheckoutChangeShort.
  ///
  /// In es, this message translates to:
  /// **'Cambio {amount}'**
  String salesCheckoutChangeShort(String amount);

  /// No description provided for @salesCheckoutPricesUpdated.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{Actualizamos el precio de 1 producto} other{Actualizamos el precio de {count} productos}}'**
  String salesCheckoutPricesUpdated(int count);

  /// No description provided for @receiptReferenceLabel.
  ///
  /// In es, this message translates to:
  /// **'Ref. {reference}'**
  String receiptReferenceLabel(String reference);

  /// No description provided for @salesSplitPayment.
  ///
  /// In es, this message translates to:
  /// **'Pago dividido'**
  String get salesSplitPayment;

  /// No description provided for @receiptBranchLabel.
  ///
  /// In es, this message translates to:
  /// **'Sucursal {name}'**
  String receiptBranchLabel(String name);

  /// No description provided for @receiptPhone.
  ///
  /// In es, this message translates to:
  /// **'Tel. {phone}'**
  String receiptPhone(String phone);

  /// No description provided for @failureInvalidSettingValue.
  ///
  /// In es, this message translates to:
  /// **'Revisa los valores: los días van de 0 a 365 y el stock de 0 a 100.000.'**
  String get failureInvalidSettingValue;

  /// No description provided for @settingsTitle.
  ///
  /// In es, this message translates to:
  /// **'Ajustes del negocio'**
  String get settingsTitle;

  /// No description provided for @settingsSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Reglas que siguen todas las sucursales'**
  String get settingsSubtitle;

  /// No description provided for @settingsSaved.
  ///
  /// In es, this message translates to:
  /// **'Ajustes guardados'**
  String get settingsSaved;

  /// No description provided for @settingsReturnDaysTitle.
  ///
  /// In es, this message translates to:
  /// **'Días para devolver'**
  String get settingsReturnDaysTitle;

  /// No description provided for @settingsReturnDaysCaption.
  ///
  /// In es, this message translates to:
  /// **'Hasta cuántos días después de la venta se aceptan devoluciones. 0 = solo el mismo día.'**
  String get settingsReturnDaysCaption;

  /// No description provided for @settingsDaysSuffix.
  ///
  /// In es, this message translates to:
  /// **'días'**
  String get settingsDaysSuffix;

  /// No description provided for @settingsLowStockTitle.
  ///
  /// In es, this message translates to:
  /// **'Mínimo por defecto'**
  String get settingsLowStockTitle;

  /// No description provided for @settingsLowStockCaption.
  ///
  /// In es, this message translates to:
  /// **'Con estas unidades o menos el producto aparece como \"Stock bajo\" y en \"Reponer stock\", salvo que tenga un mínimo propio.'**
  String get settingsLowStockCaption;

  /// No description provided for @settingsUnitsSuffix.
  ///
  /// In es, this message translates to:
  /// **'unidades'**
  String get settingsUnitsSuffix;

  /// No description provided for @settingsSaleWithoutDrawerTitle.
  ///
  /// In es, this message translates to:
  /// **'Vender sin caja abierta'**
  String get settingsSaleWithoutDrawerTitle;

  /// No description provided for @settingsSaleWithoutDrawerCaption.
  ///
  /// In es, this message translates to:
  /// **'Permite cobrar sin abrir caja. Esas ventas no suman a ninguna caja y solo se anulan el mismo día.'**
  String get settingsSaleWithoutDrawerCaption;

  /// No description provided for @settingsCostModeTitle.
  ///
  /// In es, this message translates to:
  /// **'Costo al ingresar mercadería'**
  String get settingsCostModeTitle;

  /// No description provided for @settingsCostModeLast.
  ///
  /// In es, this message translates to:
  /// **'Último'**
  String get settingsCostModeLast;

  /// No description provided for @settingsCostModeAverage.
  ///
  /// In es, this message translates to:
  /// **'Promedio'**
  String get settingsCostModeAverage;

  /// No description provided for @settingsCostModeManual.
  ///
  /// In es, this message translates to:
  /// **'Manual'**
  String get settingsCostModeManual;

  /// No description provided for @settingsCostModeLastCaption.
  ///
  /// In es, this message translates to:
  /// **'El costo del producto pasa a ser el último que pagaste.'**
  String get settingsCostModeLastCaption;

  /// No description provided for @settingsCostModeAverageCaption.
  ///
  /// In es, this message translates to:
  /// **'El costo se promedia con el stock de todas las sucursales.'**
  String get settingsCostModeAverageCaption;

  /// No description provided for @settingsCostModeManualCaption.
  ///
  /// In es, this message translates to:
  /// **'Los ingresos no cambian el costo: lo editas tú en el producto.'**
  String get settingsCostModeManualCaption;

  /// No description provided for @accountSettingsHint.
  ///
  /// In es, this message translates to:
  /// **'Devoluciones, stock bajo, venta sin caja y costo'**
  String get accountSettingsHint;

  /// No description provided for @salesWithoutDrawerStatus.
  ///
  /// In es, this message translates to:
  /// **'Sin caja'**
  String get salesWithoutDrawerStatus;

  /// No description provided for @salesWithoutDrawerBanner.
  ///
  /// In es, this message translates to:
  /// **'Vendiendo sin caja: estas ventas no suman a ninguna caja.'**
  String get salesWithoutDrawerBanner;

  /// No description provided for @cashRegisterActionOpen.
  ///
  /// In es, this message translates to:
  /// **'Abrir caja'**
  String get cashRegisterActionOpen;

  /// No description provided for @commonDone.
  ///
  /// In es, this message translates to:
  /// **'Listo'**
  String get commonDone;

  /// No description provided for @teamTitle.
  ///
  /// In es, this message translates to:
  /// **'Equipo'**
  String get teamTitle;

  /// No description provided for @teamSubtitle.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{1 persona} other{{count} personas}}'**
  String teamSubtitle(int count);

  /// No description provided for @teamLoadFailed.
  ///
  /// In es, this message translates to:
  /// **'No pudimos cargar el equipo'**
  String get teamLoadFailed;

  /// No description provided for @teamAddTitle.
  ///
  /// In es, this message translates to:
  /// **'Agregar miembro'**
  String get teamAddTitle;

  /// No description provided for @teamAddAction.
  ///
  /// In es, this message translates to:
  /// **'Agregar al equipo'**
  String get teamAddAction;

  /// No description provided for @teamNameLabel.
  ///
  /// In es, this message translates to:
  /// **'Nombre y apellido'**
  String get teamNameLabel;

  /// No description provided for @teamNameHint.
  ///
  /// In es, this message translates to:
  /// **'Ej.: Lucía Condori'**
  String get teamNameHint;

  /// No description provided for @teamEmailLabel.
  ///
  /// In es, this message translates to:
  /// **'Correo'**
  String get teamEmailLabel;

  /// No description provided for @teamPhoneLabel.
  ///
  /// In es, this message translates to:
  /// **'Celular'**
  String get teamPhoneLabel;

  /// No description provided for @teamPasswordLabel.
  ///
  /// In es, this message translates to:
  /// **'Contraseña inicial'**
  String get teamPasswordLabel;

  /// No description provided for @teamPasswordHelper.
  ///
  /// In es, this message translates to:
  /// **'Mínimo 8 caracteres, con letras y números. Se le pedirá cambiarla al entrar.'**
  String get teamPasswordHelper;

  /// No description provided for @teamShowPassword.
  ///
  /// In es, this message translates to:
  /// **'Mostrar contraseña'**
  String get teamShowPassword;

  /// No description provided for @teamGeneratePassword.
  ///
  /// In es, this message translates to:
  /// **'Generar'**
  String get teamGeneratePassword;

  /// No description provided for @teamRoleLabel.
  ///
  /// In es, this message translates to:
  /// **'Rol'**
  String get teamRoleLabel;

  /// No description provided for @teamRolePermissionCount.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{1 permiso} other{{count} permisos}}'**
  String teamRolePermissionCount(int count);

  /// No description provided for @teamSeePermissions.
  ///
  /// In es, this message translates to:
  /// **'Ver permisos'**
  String get teamSeePermissions;

  /// No description provided for @teamBranchesLabel.
  ///
  /// In es, this message translates to:
  /// **'Sucursales'**
  String get teamBranchesLabel;

  /// No description provided for @teamAllBranches.
  ///
  /// In es, this message translates to:
  /// **'Todas las sucursales'**
  String get teamAllBranches;

  /// No description provided for @teamAllBranchesShort.
  ///
  /// In es, this message translates to:
  /// **'Todas'**
  String get teamAllBranchesShort;

  /// No description provided for @teamOwner.
  ///
  /// In es, this message translates to:
  /// **'Dueño'**
  String get teamOwner;

  /// No description provided for @teamSuspended.
  ///
  /// In es, this message translates to:
  /// **'Suspendido'**
  String get teamSuspended;

  /// No description provided for @teamLastLogin.
  ///
  /// In es, this message translates to:
  /// **'Último ingreso: {date}'**
  String teamLastLogin(String date);

  /// No description provided for @teamAddedTitle.
  ///
  /// In es, this message translates to:
  /// **'Listo: comparte estos datos'**
  String get teamAddedTitle;

  /// No description provided for @teamCredentialsOnce.
  ///
  /// In es, this message translates to:
  /// **'Esta contraseña se muestra solo ahora.'**
  String get teamCredentialsOnce;

  /// No description provided for @teamShareCredentials.
  ///
  /// In es, this message translates to:
  /// **'Compartir los datos'**
  String get teamShareCredentials;

  /// No description provided for @teamCopy.
  ///
  /// In es, this message translates to:
  /// **'Copiar'**
  String get teamCopy;

  /// No description provided for @teamCopied.
  ///
  /// In es, this message translates to:
  /// **'Copiado'**
  String get teamCopied;

  /// No description provided for @teamCredentialsMessage.
  ///
  /// In es, this message translates to:
  /// **'Hola {name}, ya tienes acceso a {business} en Cumavi. Entra con tu correo {email} y la contraseña {password}. Te pedirá cambiarla al entrar.'**
  String teamCredentialsMessage(
    String name,
    String business,
    String email,
    String password,
  );

  /// No description provided for @teamHadAccount.
  ///
  /// In es, this message translates to:
  /// **'{name} ya tenía cuenta en Cumavi: entra con su contraseña de siempre.'**
  String teamHadAccount(String name);

  /// No description provided for @teamMemberSaved.
  ///
  /// In es, this message translates to:
  /// **'Cambios guardados'**
  String get teamMemberSaved;

  /// No description provided for @teamOwnerNote.
  ///
  /// In es, this message translates to:
  /// **'El dueño tiene todos los permisos y no se cambia desde aquí.'**
  String get teamOwnerNote;

  /// No description provided for @teamSuspendedNote.
  ///
  /// In es, this message translates to:
  /// **'Acceso suspendido: no puede entrar a este negocio.'**
  String get teamSuspendedNote;

  /// No description provided for @teamSuspend.
  ///
  /// In es, this message translates to:
  /// **'Suspender acceso'**
  String get teamSuspend;

  /// No description provided for @teamReactivate.
  ///
  /// In es, this message translates to:
  /// **'Reactivar acceso'**
  String get teamReactivate;

  /// No description provided for @teamSuspendedDone.
  ///
  /// In es, this message translates to:
  /// **'Suspendiste el acceso de {name}'**
  String teamSuspendedDone(String name);

  /// No description provided for @teamReactivated.
  ///
  /// In es, this message translates to:
  /// **'{name} puede volver a entrar'**
  String teamReactivated(String name);

  /// No description provided for @teamResetPassword.
  ///
  /// In es, this message translates to:
  /// **'Resetear contraseña'**
  String get teamResetPassword;

  /// No description provided for @teamResetPasswordConfirm.
  ///
  /// In es, this message translates to:
  /// **'Se cerrarán las sesiones de {name} y recibirá una contraseña temporal.'**
  String teamResetPasswordConfirm(String name);

  /// No description provided for @teamResetDoneTitle.
  ///
  /// In es, this message translates to:
  /// **'Nueva contraseña temporal'**
  String get teamResetDoneTitle;

  /// No description provided for @teamRemove.
  ///
  /// In es, this message translates to:
  /// **'Quitar del equipo'**
  String get teamRemove;

  /// No description provided for @teamRemoveConfirm.
  ///
  /// In es, this message translates to:
  /// **'{name} ya no podrá entrar a este negocio. Sus ventas y movimientos se conservan.'**
  String teamRemoveConfirm(String name);

  /// No description provided for @teamRemoved.
  ///
  /// In es, this message translates to:
  /// **'Quitaste a {name} del equipo'**
  String teamRemoved(String name);

  /// No description provided for @accountTeamHint.
  ///
  /// In es, this message translates to:
  /// **'Miembros, roles y sucursales'**
  String get accountTeamHint;

  /// No description provided for @teamModuleBusiness.
  ///
  /// In es, this message translates to:
  /// **'Negocio'**
  String get teamModuleBusiness;

  /// No description provided for @teamModuleBranches.
  ///
  /// In es, this message translates to:
  /// **'Sucursales y cajas'**
  String get teamModuleBranches;

  /// No description provided for @teamModuleTeam.
  ///
  /// In es, this message translates to:
  /// **'Equipo'**
  String get teamModuleTeam;

  /// No description provided for @teamModuleCatalog.
  ///
  /// In es, this message translates to:
  /// **'Productos'**
  String get teamModuleCatalog;

  /// No description provided for @teamModuleInventory.
  ///
  /// In es, this message translates to:
  /// **'Inventario'**
  String get teamModuleInventory;

  /// No description provided for @teamModulePayments.
  ///
  /// In es, this message translates to:
  /// **'Métodos de pago'**
  String get teamModulePayments;

  /// No description provided for @teamModuleCash.
  ///
  /// In es, this message translates to:
  /// **'Caja'**
  String get teamModuleCash;

  /// No description provided for @teamModuleSales.
  ///
  /// In es, this message translates to:
  /// **'Ventas'**
  String get teamModuleSales;

  /// No description provided for @teamModuleCustomers.
  ///
  /// In es, this message translates to:
  /// **'Clientes'**
  String get teamModuleCustomers;

  /// No description provided for @teamModulePurchases.
  ///
  /// In es, this message translates to:
  /// **'Compras'**
  String get teamModulePurchases;

  /// No description provided for @teamModuleEcommerce.
  ///
  /// In es, this message translates to:
  /// **'Tienda en línea'**
  String get teamModuleEcommerce;

  /// No description provided for @teamModuleReports.
  ///
  /// In es, this message translates to:
  /// **'Reportes'**
  String get teamModuleReports;

  /// No description provided for @quickSwitchTitle.
  ///
  /// In es, this message translates to:
  /// **'¿Quién usa el celular?'**
  String get quickSwitchTitle;

  /// No description provided for @quickSwitchSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Elige tu nombre y escribe tu PIN'**
  String get quickSwitchSubtitle;

  /// No description provided for @quickSwitchLoadFailed.
  ///
  /// In es, this message translates to:
  /// **'No pudimos cargar al equipo'**
  String get quickSwitchLoadFailed;

  /// No description provided for @quickSwitchEmpty.
  ///
  /// In es, this message translates to:
  /// **'Nadie tiene PIN en esta sucursal todavía. Cada persona lo crea en Más → Mi PIN.'**
  String get quickSwitchEmpty;

  /// No description provided for @quickSwitchYou.
  ///
  /// In es, this message translates to:
  /// **'Tú'**
  String get quickSwitchYou;

  /// No description provided for @quickSwitchEnterPin.
  ///
  /// In es, this message translates to:
  /// **'PIN de {name}'**
  String quickSwitchEnterPin(String name);

  /// No description provided for @quickSwitchAttemptsLeft.
  ///
  /// In es, this message translates to:
  /// **'PIN incorrecto. {count, plural, =1{Te queda 1 intento.} other{Te quedan {count} intentos.}}'**
  String quickSwitchAttemptsLeft(int count);

  /// No description provided for @quickSwitchLockedFor.
  ///
  /// In es, this message translates to:
  /// **'Demasiados intentos. Prueba de nuevo en {minutes} min.'**
  String quickSwitchLockedFor(int minutes);

  /// No description provided for @quickSwitchSignInWithEmail.
  ///
  /// In es, this message translates to:
  /// **'Entrar con correo y contraseña'**
  String get quickSwitchSignInWithEmail;

  /// No description provided for @quickSwitchErase.
  ///
  /// In es, this message translates to:
  /// **'Borrar'**
  String get quickSwitchErase;

  /// No description provided for @quickSwitchConfirm.
  ///
  /// In es, this message translates to:
  /// **'Entrar'**
  String get quickSwitchConfirm;

  /// No description provided for @quickSwitchBack.
  ///
  /// In es, this message translates to:
  /// **'Elegir a otra persona'**
  String get quickSwitchBack;

  /// No description provided for @quickSwitchWelcome.
  ///
  /// In es, this message translates to:
  /// **'Hola, {name}'**
  String quickSwitchWelcome(String name);

  /// No description provided for @lockTitle.
  ///
  /// In es, this message translates to:
  /// **'Celular bloqueado'**
  String get lockTitle;

  /// No description provided for @lockSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Elige tu nombre y escribe tu PIN para seguir'**
  String get lockSubtitle;

  /// No description provided for @accountSwitchUser.
  ///
  /// In es, this message translates to:
  /// **'Cambiar usuario'**
  String get accountSwitchUser;

  /// No description provided for @accountLock.
  ///
  /// In es, this message translates to:
  /// **'Bloquear'**
  String get accountLock;

  /// No description provided for @accountSectionDevice.
  ///
  /// In es, this message translates to:
  /// **'Este celular'**
  String get accountSectionDevice;

  /// No description provided for @accountPinTitle.
  ///
  /// In es, this message translates to:
  /// **'Mi PIN'**
  String get accountPinTitle;

  /// No description provided for @accountPinHintSet.
  ///
  /// In es, this message translates to:
  /// **'Para cambiar de usuario sin escribir tu correo'**
  String get accountPinHintSet;

  /// No description provided for @accountPinHintMissing.
  ///
  /// In es, this message translates to:
  /// **'Créalo para cambiar rápido de usuario'**
  String get accountPinHintMissing;

  /// No description provided for @accountAutoLockTitle.
  ///
  /// In es, this message translates to:
  /// **'Bloqueo automático'**
  String get accountAutoLockTitle;

  /// No description provided for @accountAutoLockNever.
  ///
  /// In es, this message translates to:
  /// **'Nunca'**
  String get accountAutoLockNever;

  /// No description provided for @accountAutoLockAfter.
  ///
  /// In es, this message translates to:
  /// **'Tras {minutes} min sin usarlo'**
  String accountAutoLockAfter(int minutes);

  /// No description provided for @accountAutoLockNeedsPin.
  ///
  /// In es, this message translates to:
  /// **'Crea tu PIN primero: sin él no podrías volver a entrar.'**
  String get accountAutoLockNeedsPin;

  /// No description provided for @pinFormTitle.
  ///
  /// In es, this message translates to:
  /// **'Mi PIN'**
  String get pinFormTitle;

  /// No description provided for @pinFormSubtitleNew.
  ///
  /// In es, this message translates to:
  /// **'Crea tu PIN'**
  String get pinFormSubtitleNew;

  /// No description provided for @pinFormSubtitleChange.
  ///
  /// In es, this message translates to:
  /// **'Cambia tu PIN'**
  String get pinFormSubtitleChange;

  /// No description provided for @pinFormIntro.
  ///
  /// In es, this message translates to:
  /// **'Con tu PIN cambias de usuario en un celular compartido sin escribir tu correo, y desbloqueas el celular. Vale solo para este negocio.'**
  String get pinFormIntro;

  /// No description provided for @pinFormPinLabel.
  ///
  /// In es, this message translates to:
  /// **'PIN nuevo (4 a 6 números)'**
  String get pinFormPinLabel;

  /// No description provided for @pinFormConfirmLabel.
  ///
  /// In es, this message translates to:
  /// **'Repite el PIN'**
  String get pinFormConfirmLabel;

  /// No description provided for @pinFormPasswordLabel.
  ///
  /// In es, this message translates to:
  /// **'Tu contraseña actual'**
  String get pinFormPasswordLabel;

  /// No description provided for @pinFormSave.
  ///
  /// In es, this message translates to:
  /// **'Guardar PIN'**
  String get pinFormSave;

  /// No description provided for @pinFormSaved.
  ///
  /// In es, this message translates to:
  /// **'PIN guardado'**
  String get pinFormSaved;

  /// No description provided for @teamClearPin.
  ///
  /// In es, this message translates to:
  /// **'Borrar PIN'**
  String get teamClearPin;

  /// No description provided for @teamClearPinConfirm.
  ///
  /// In es, this message translates to:
  /// **'{name} tendrá que crear un PIN nuevo para cambiar de usuario en el celular.'**
  String teamClearPinConfirm(String name);

  /// No description provided for @teamPinCleared.
  ///
  /// In es, this message translates to:
  /// **'PIN de {name} borrado'**
  String teamPinCleared(String name);

  /// No description provided for @teamHasPin.
  ///
  /// In es, this message translates to:
  /// **'Tiene PIN para cambiar de usuario'**
  String get teamHasPin;

  /// No description provided for @teamTabMembers.
  ///
  /// In es, this message translates to:
  /// **'Miembros'**
  String get teamTabMembers;

  /// No description provided for @teamTabRoles.
  ///
  /// In es, this message translates to:
  /// **'Roles'**
  String get teamTabRoles;

  /// No description provided for @teamRoleAddTitle.
  ///
  /// In es, this message translates to:
  /// **'Nuevo rol'**
  String get teamRoleAddTitle;

  /// No description provided for @teamRoleEditTitle.
  ///
  /// In es, this message translates to:
  /// **'Editar rol'**
  String get teamRoleEditTitle;

  /// No description provided for @teamRoleNameLabel.
  ///
  /// In es, this message translates to:
  /// **'Nombre del rol'**
  String get teamRoleNameLabel;

  /// No description provided for @teamRoleNameHint.
  ///
  /// In es, this message translates to:
  /// **'Ej.: Vendedor senior'**
  String get teamRoleNameHint;

  /// No description provided for @teamRoleDescriptionLabel.
  ///
  /// In es, this message translates to:
  /// **'Descripción'**
  String get teamRoleDescriptionLabel;

  /// No description provided for @teamRoleDescriptionHint.
  ///
  /// In es, this message translates to:
  /// **'Qué hace quien tiene este rol'**
  String get teamRoleDescriptionHint;

  /// No description provided for @teamRoleCopyFrom.
  ///
  /// In es, this message translates to:
  /// **'Copiar permisos de'**
  String get teamRoleCopyFrom;

  /// No description provided for @teamRolePermissionsLabel.
  ///
  /// In es, this message translates to:
  /// **'Permisos'**
  String get teamRolePermissionsLabel;

  /// No description provided for @teamRoleSensitiveHint.
  ///
  /// In es, this message translates to:
  /// **'Sensible: queda en la actividad'**
  String get teamRoleSensitiveHint;

  /// No description provided for @teamRoleTemplate.
  ///
  /// In es, this message translates to:
  /// **'Plantilla'**
  String get teamRoleTemplate;

  /// No description provided for @teamRoleTemplateNote.
  ///
  /// In es, this message translates to:
  /// **'Es una plantilla: puedes editarla, pero no borrarla.'**
  String get teamRoleTemplateNote;

  /// No description provided for @teamRoleMemberCount.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =0{Sin miembros} =1{1 miembro} other{{count} miembros}}'**
  String teamRoleMemberCount(int count);

  /// No description provided for @teamRoleMembersTitle.
  ///
  /// In es, this message translates to:
  /// **'Miembros con este rol'**
  String get teamRoleMembersTitle;

  /// No description provided for @teamRoleNoMembers.
  ///
  /// In es, this message translates to:
  /// **'Nadie tiene este rol todavía.'**
  String get teamRoleNoMembers;

  /// No description provided for @teamRoleEdit.
  ///
  /// In es, this message translates to:
  /// **'Editar rol'**
  String get teamRoleEdit;

  /// No description provided for @teamRoleSaved.
  ///
  /// In es, this message translates to:
  /// **'Rol guardado'**
  String get teamRoleSaved;

  /// No description provided for @teamRoleDelete.
  ///
  /// In es, this message translates to:
  /// **'Borrar rol'**
  String get teamRoleDelete;

  /// No description provided for @teamRoleDeleteConfirm.
  ///
  /// In es, this message translates to:
  /// **'El rol {name} se borrará. No se puede deshacer.'**
  String teamRoleDeleteConfirm(String name);

  /// No description provided for @teamRoleDeleted.
  ///
  /// In es, this message translates to:
  /// **'Rol {name} borrado'**
  String teamRoleDeleted(String name);

  /// No description provided for @teamRoleOwnerNote.
  ///
  /// In es, this message translates to:
  /// **'El dueño tiene todos los permisos, sin importar su rol.'**
  String get teamRoleOwnerNote;

  /// No description provided for @onlineStoreBranchesTitle.
  ///
  /// In es, this message translates to:
  /// **'Sucursales'**
  String get onlineStoreBranchesTitle;

  /// No description provided for @onlineStoreBranchesCaption.
  ///
  /// In es, this message translates to:
  /// **'Cada sucursal decide si vende en línea, cómo entrega y en qué horario.'**
  String get onlineStoreBranchesCaption;

  /// No description provided for @onlineStoreBranchesReadOnly.
  ///
  /// In es, this message translates to:
  /// **'Solo quien administra las sucursales puede cambiar esto.'**
  String get onlineStoreBranchesReadOnly;

  /// No description provided for @onlineStoreSellsOnline.
  ///
  /// In es, this message translates to:
  /// **'Vende en línea'**
  String get onlineStoreSellsOnline;

  /// No description provided for @onlineStoreSellsOnlineCaption.
  ///
  /// In es, this message translates to:
  /// **'Su stock y su horario aparecen en la web.'**
  String get onlineStoreSellsOnlineCaption;

  /// No description provided for @onlineStoreDeliveryFrom.
  ///
  /// In es, this message translates to:
  /// **'Los envíos salen de'**
  String get onlineStoreDeliveryFrom;

  /// No description provided for @onlineStoreDeliveryNone.
  ///
  /// In es, this message translates to:
  /// **'Activa el delivery en una sucursal que venda en línea para hacer envíos.'**
  String get onlineStoreDeliveryNone;

  /// No description provided for @orderCheckoutNeedsDrawer.
  ///
  /// In es, this message translates to:
  /// **'Abre la caja para cobrar el pedido.'**
  String get orderCheckoutNeedsDrawer;

  /// No description provided for @notificationsTitle.
  ///
  /// In es, this message translates to:
  /// **'Notificaciones'**
  String get notificationsTitle;

  /// No description provided for @notificationsUnread.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{1 sin leer} other{{count} sin leer}}'**
  String notificationsUnread(int count);

  /// No description provided for @notificationsMarkAllRead.
  ///
  /// In es, this message translates to:
  /// **'Marcar todo como leído'**
  String get notificationsMarkAllRead;

  /// No description provided for @notificationsLoadFailed.
  ///
  /// In es, this message translates to:
  /// **'No pudimos cargar las notificaciones'**
  String get notificationsLoadFailed;

  /// No description provided for @notificationsEmpty.
  ///
  /// In es, this message translates to:
  /// **'No tienes notificaciones'**
  String get notificationsEmpty;

  /// No description provided for @notificationsEmptyHint.
  ///
  /// In es, this message translates to:
  /// **'Aquí verás los pedidos nuevos, los cierres con diferencia y las transferencias que te envían.'**
  String get notificationsEmptyHint;

  /// No description provided for @notificationsLoadMore.
  ///
  /// In es, this message translates to:
  /// **'Ver más'**
  String get notificationsLoadMore;

  /// No description provided for @orderOtherBranch.
  ///
  /// In es, this message translates to:
  /// **'Puede ser de otra sucursal: cámbiala desde Inicio para verlo.'**
  String get orderOtherBranch;

  /// No description provided for @customersTitle.
  ///
  /// In es, this message translates to:
  /// **'Clientes'**
  String get customersTitle;

  /// No description provided for @customersSubtitle.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =0{Ningún cliente} =1{1 cliente} other{{count} clientes}}'**
  String customersSubtitle(int count);

  /// No description provided for @customersSearchHint.
  ///
  /// In es, this message translates to:
  /// **'Nombre, celular o CI/NIT'**
  String get customersSearchHint;

  /// No description provided for @customersAdd.
  ///
  /// In es, this message translates to:
  /// **'Nuevo cliente'**
  String get customersAdd;

  /// No description provided for @customersLoadFailed.
  ///
  /// In es, this message translates to:
  /// **'No pudimos cargar los clientes'**
  String get customersLoadFailed;

  /// No description provided for @customersEmptyTitle.
  ///
  /// In es, this message translates to:
  /// **'Todavía no tienes clientes'**
  String get customersEmptyTitle;

  /// No description provided for @customersEmptyMessage.
  ///
  /// In es, this message translates to:
  /// **'Agrégalos al cobrar o desde aquí. Los pedidos en línea los crean solos.'**
  String get customersEmptyMessage;

  /// No description provided for @customersNoResultsTitle.
  ///
  /// In es, this message translates to:
  /// **'Sin resultados'**
  String get customersNoResultsTitle;

  /// No description provided for @customersNoResultsMessage.
  ///
  /// In es, this message translates to:
  /// **'No hay clientes que coincidan con «{query}».'**
  String customersNoResultsMessage(String query);

  /// No description provided for @customersPurchases.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =0{Sin compras} =1{1 compra} other{{count} compras}}'**
  String customersPurchases(int count);

  /// No description provided for @customersSourceOnline.
  ///
  /// In es, this message translates to:
  /// **'En línea'**
  String get customersSourceOnline;

  /// No description provided for @customerPickerTitle.
  ///
  /// In es, this message translates to:
  /// **'Cliente de la venta'**
  String get customerPickerTitle;

  /// No description provided for @customerFormEditTitle.
  ///
  /// In es, this message translates to:
  /// **'Editar cliente'**
  String get customerFormEditTitle;

  /// No description provided for @customerFormNameLabel.
  ///
  /// In es, this message translates to:
  /// **'Nombre'**
  String get customerFormNameLabel;

  /// No description provided for @customerFormNameHint.
  ///
  /// In es, this message translates to:
  /// **'Ej. María Flores'**
  String get customerFormNameHint;

  /// No description provided for @customerFormPhoneLabel.
  ///
  /// In es, this message translates to:
  /// **'Celular'**
  String get customerFormPhoneLabel;

  /// No description provided for @customerFormPhoneHint.
  ///
  /// In es, this message translates to:
  /// **'Ej. 71234567'**
  String get customerFormPhoneHint;

  /// No description provided for @customerFormDocLabel.
  ///
  /// In es, this message translates to:
  /// **'Documento'**
  String get customerFormDocLabel;

  /// No description provided for @customerFormDocNumberHint.
  ///
  /// In es, this message translates to:
  /// **'Número'**
  String get customerFormDocNumberHint;

  /// No description provided for @customerFormInvoiceNameLabel.
  ///
  /// In es, this message translates to:
  /// **'Razón social'**
  String get customerFormInvoiceNameLabel;

  /// No description provided for @customerFormInvoiceNameHint.
  ///
  /// In es, this message translates to:
  /// **'Para el comprobante'**
  String get customerFormInvoiceNameHint;

  /// No description provided for @customerFormEmailLabel.
  ///
  /// In es, this message translates to:
  /// **'Correo'**
  String get customerFormEmailLabel;

  /// No description provided for @customerFormAddressLabel.
  ///
  /// In es, this message translates to:
  /// **'Dirección'**
  String get customerFormAddressLabel;

  /// No description provided for @customerFormNoteLabel.
  ///
  /// In es, this message translates to:
  /// **'Nota'**
  String get customerFormNoteLabel;

  /// No description provided for @customerFormSave.
  ///
  /// In es, this message translates to:
  /// **'Guardar cliente'**
  String get customerFormSave;

  /// No description provided for @customerSaved.
  ///
  /// In es, this message translates to:
  /// **'Cliente guardado'**
  String get customerSaved;

  /// No description provided for @customerCreated.
  ///
  /// In es, this message translates to:
  /// **'Agregaste a {name}'**
  String customerCreated(String name);

  /// No description provided for @customerDetailSince.
  ///
  /// In es, this message translates to:
  /// **'Cliente desde el {date}'**
  String customerDetailSince(String date);

  /// No description provided for @customerDetailSpent.
  ///
  /// In es, this message translates to:
  /// **'Total comprado'**
  String get customerDetailSpent;

  /// No description provided for @customerDetailPurchases.
  ///
  /// In es, this message translates to:
  /// **'Compras'**
  String get customerDetailPurchases;

  /// No description provided for @customerDetailLastPurchase.
  ///
  /// In es, this message translates to:
  /// **'Última compra'**
  String get customerDetailLastPurchase;

  /// No description provided for @customerDetailWhatsApp.
  ///
  /// In es, this message translates to:
  /// **'WhatsApp'**
  String get customerDetailWhatsApp;

  /// No description provided for @customerDetailCall.
  ///
  /// In es, this message translates to:
  /// **'Llamar'**
  String get customerDetailCall;

  /// No description provided for @customerDetailWhatsAppMessage.
  ///
  /// In es, this message translates to:
  /// **'Hola {name}, te escribimos de {business}.'**
  String customerDetailWhatsAppMessage(String name, String business);

  /// No description provided for @customerDetailHistory.
  ///
  /// In es, this message translates to:
  /// **'Historial de compras'**
  String get customerDetailHistory;

  /// No description provided for @customerDetailHistoryEmpty.
  ///
  /// In es, this message translates to:
  /// **'Todavía no tiene compras.'**
  String get customerDetailHistoryEmpty;

  /// No description provided for @customerDetailHistoryFailed.
  ///
  /// In es, this message translates to:
  /// **'No pudimos cargar sus compras.'**
  String get customerDetailHistoryFailed;

  /// No description provided for @customerDelete.
  ///
  /// In es, this message translates to:
  /// **'Borrar cliente'**
  String get customerDelete;

  /// No description provided for @customerDeleteConfirm.
  ///
  /// In es, this message translates to:
  /// **'¿Borrar a {name}? Sus ventas lo seguirán mostrando.'**
  String customerDeleteConfirm(String name);

  /// No description provided for @customerDeleted.
  ///
  /// In es, this message translates to:
  /// **'Borraste a {name}'**
  String customerDeleted(String name);

  /// No description provided for @accountCustomersHint.
  ///
  /// In es, this message translates to:
  /// **'Datos, compras y WhatsApp'**
  String get accountCustomersHint;

  /// No description provided for @salesCheckoutCustomerLabel.
  ///
  /// In es, this message translates to:
  /// **'Cliente'**
  String get salesCheckoutCustomerLabel;

  /// No description provided for @salesCheckoutCustomerAdd.
  ///
  /// In es, this message translates to:
  /// **'Agregar cliente (opcional)'**
  String get salesCheckoutCustomerAdd;

  /// No description provided for @salesCheckoutCustomerRemove.
  ///
  /// In es, this message translates to:
  /// **'Quitar cliente'**
  String get salesCheckoutCustomerRemove;

  /// No description provided for @receiptCustomerLabel.
  ///
  /// In es, this message translates to:
  /// **'Cliente'**
  String get receiptCustomerLabel;

  /// No description provided for @receiptCiLabel.
  ///
  /// In es, this message translates to:
  /// **'CI'**
  String get receiptCiLabel;

  /// No description provided for @receiptNitLabel.
  ///
  /// In es, this message translates to:
  /// **'NIT'**
  String get receiptNitLabel;

  /// No description provided for @saleDetailCustomer.
  ///
  /// In es, this message translates to:
  /// **'Cliente'**
  String get saleDetailCustomer;

  /// No description provided for @activityTitle.
  ///
  /// In es, this message translates to:
  /// **'Actividad'**
  String get activityTitle;

  /// No description provided for @accountActivityHint.
  ///
  /// In es, this message translates to:
  /// **'Anulaciones, ajustes, cambios del equipo y accesos'**
  String get accountActivityHint;

  /// No description provided for @activityFilterAll.
  ///
  /// In es, this message translates to:
  /// **'Todo'**
  String get activityFilterAll;

  /// No description provided for @activityFilterSales.
  ///
  /// In es, this message translates to:
  /// **'Ventas'**
  String get activityFilterSales;

  /// No description provided for @activityFilterCash.
  ///
  /// In es, this message translates to:
  /// **'Caja'**
  String get activityFilterCash;

  /// No description provided for @activityFilterInventory.
  ///
  /// In es, this message translates to:
  /// **'Inventario'**
  String get activityFilterInventory;

  /// No description provided for @activityFilterPurchases.
  ///
  /// In es, this message translates to:
  /// **'Compras'**
  String get activityFilterPurchases;

  /// No description provided for @activityFilterTeam.
  ///
  /// In es, this message translates to:
  /// **'Equipo'**
  String get activityFilterTeam;

  /// No description provided for @activityFilterAccess.
  ///
  /// In es, this message translates to:
  /// **'Acceso'**
  String get activityFilterAccess;

  /// No description provided for @activityLoadFailed.
  ///
  /// In es, this message translates to:
  /// **'No pudimos cargar la actividad'**
  String get activityLoadFailed;

  /// No description provided for @activityEmptyTitle.
  ///
  /// In es, this message translates to:
  /// **'Nada por aquí todavía'**
  String get activityEmptyTitle;

  /// No description provided for @activityEmptyMessage.
  ///
  /// In es, this message translates to:
  /// **'Aquí verás las anulaciones, los ajustes de stock, las compras, los cambios del equipo y los accesos.'**
  String get activityEmptyMessage;

  /// No description provided for @activityToday.
  ///
  /// In es, this message translates to:
  /// **'Hoy'**
  String get activityToday;

  /// No description provided for @activityYesterday.
  ///
  /// In es, this message translates to:
  /// **'Ayer'**
  String get activityYesterday;

  /// No description provided for @activitySomeone.
  ///
  /// In es, this message translates to:
  /// **'Alguien'**
  String get activitySomeone;

  /// No description provided for @activityDetailWho.
  ///
  /// In es, this message translates to:
  /// **'Quién'**
  String get activityDetailWho;

  /// No description provided for @activityDetailWhen.
  ///
  /// In es, this message translates to:
  /// **'Cuándo'**
  String get activityDetailWhen;

  /// No description provided for @activityDetailAction.
  ///
  /// In es, this message translates to:
  /// **'Acción'**
  String get activityDetailAction;

  /// No description provided for @activityActionSaleCancelled.
  ///
  /// In es, this message translates to:
  /// **'{name} anuló una venta'**
  String activityActionSaleCancelled(String name);

  /// No description provided for @activityActionSaleReturned.
  ///
  /// In es, this message translates to:
  /// **'{name} registró una devolución'**
  String activityActionSaleReturned(String name);

  /// No description provided for @activityActionCashWithdrawn.
  ///
  /// In es, this message translates to:
  /// **'{name} sacó efectivo de la caja'**
  String activityActionCashWithdrawn(String name);

  /// No description provided for @activityActionCashClosedWithDifference.
  ///
  /// In es, this message translates to:
  /// **'{name} cerró la caja con diferencia'**
  String activityActionCashClosedWithDifference(String name);

  /// No description provided for @activityActionStockAdjusted.
  ///
  /// In es, this message translates to:
  /// **'{name} ajustó el stock'**
  String activityActionStockAdjusted(String name);

  /// No description provided for @activityActionProductArchived.
  ///
  /// In es, this message translates to:
  /// **'{name} archivó un producto'**
  String activityActionProductArchived(String name);

  /// No description provided for @activityActionProductRestored.
  ///
  /// In es, this message translates to:
  /// **'{name} reactivó un producto'**
  String activityActionProductRestored(String name);

  /// No description provided for @activityActionProductPriceChanged.
  ///
  /// In es, this message translates to:
  /// **'{name} cambió un precio'**
  String activityActionProductPriceChanged(String name);

  /// No description provided for @activityActionProductCostChanged.
  ///
  /// In es, this message translates to:
  /// **'{name} cambió un costo'**
  String activityActionProductCostChanged(String name);

  /// No description provided for @activityActionMemberCreated.
  ///
  /// In es, this message translates to:
  /// **'{name} agregó a un miembro'**
  String activityActionMemberCreated(String name);

  /// No description provided for @activityActionMemberUpdated.
  ///
  /// In es, this message translates to:
  /// **'{name} cambió el acceso de un miembro'**
  String activityActionMemberUpdated(String name);

  /// No description provided for @activityActionMemberRoleChanged.
  ///
  /// In es, this message translates to:
  /// **'{name} cambió el rol de un miembro'**
  String activityActionMemberRoleChanged(String name);

  /// No description provided for @activityActionMemberSuspended.
  ///
  /// In es, this message translates to:
  /// **'{name} suspendió a un miembro'**
  String activityActionMemberSuspended(String name);

  /// No description provided for @activityActionMemberRemoved.
  ///
  /// In es, this message translates to:
  /// **'{name} quitó a un miembro'**
  String activityActionMemberRemoved(String name);

  /// No description provided for @activityActionRoleCreated.
  ///
  /// In es, this message translates to:
  /// **'{name} creó un rol'**
  String activityActionRoleCreated(String name);

  /// No description provided for @activityActionRoleUpdated.
  ///
  /// In es, this message translates to:
  /// **'{name} cambió los permisos de un rol'**
  String activityActionRoleUpdated(String name);

  /// No description provided for @activityActionRoleDeleted.
  ///
  /// In es, this message translates to:
  /// **'{name} borró un rol'**
  String activityActionRoleDeleted(String name);

  /// No description provided for @activityActionPasswordChanged.
  ///
  /// In es, this message translates to:
  /// **'{name} cambió su contraseña'**
  String activityActionPasswordChanged(String name);

  /// No description provided for @activityActionPasswordReset.
  ///
  /// In es, this message translates to:
  /// **'{name} reseteó una contraseña'**
  String activityActionPasswordReset(String name);

  /// No description provided for @activityActionAccountLocked.
  ///
  /// In es, this message translates to:
  /// **'La cuenta de {name} se bloqueó por intentos fallidos'**
  String activityActionAccountLocked(String name);

  /// No description provided for @activityActionPinSet.
  ///
  /// In es, this message translates to:
  /// **'{name} definió su PIN'**
  String activityActionPinSet(String name);

  /// No description provided for @activityActionPinCleared.
  ///
  /// In es, this message translates to:
  /// **'{name} borró el PIN de un miembro'**
  String activityActionPinCleared(String name);

  /// No description provided for @activityActionPinFailed.
  ///
  /// In es, this message translates to:
  /// **'PIN incorrecto en el celular de {name}'**
  String activityActionPinFailed(String name);

  /// No description provided for @activityActionPinLocked.
  ///
  /// In es, this message translates to:
  /// **'PIN bloqueado por intentos en el celular de {name}'**
  String activityActionPinLocked(String name);

  /// No description provided for @activityActionPinSwitch.
  ///
  /// In es, this message translates to:
  /// **'{name} tomó el celular con su PIN'**
  String activityActionPinSwitch(String name);

  /// No description provided for @activityActionBusinessCreated.
  ///
  /// In es, this message translates to:
  /// **'{name} registró el negocio'**
  String activityActionBusinessCreated(String name);

  /// No description provided for @activityActionBusinessUpdated.
  ///
  /// In es, this message translates to:
  /// **'{name} editó los datos del negocio'**
  String activityActionBusinessUpdated(String name);

  /// No description provided for @activityActionBusinessSuspended.
  ///
  /// In es, this message translates to:
  /// **'{name} suspendió el negocio'**
  String activityActionBusinessSuspended(String name);

  /// No description provided for @activityActionBusinessReactivated.
  ///
  /// In es, this message translates to:
  /// **'{name} reactivó el negocio'**
  String activityActionBusinessReactivated(String name);

  /// No description provided for @activityActionBranchDeactivated.
  ///
  /// In es, this message translates to:
  /// **'{name} desactivó una sucursal'**
  String activityActionBranchDeactivated(String name);

  /// No description provided for @activityActionBranchDefaultChanged.
  ///
  /// In es, this message translates to:
  /// **'{name} cambió la sucursal principal'**
  String activityActionBranchDefaultChanged(String name);

  /// No description provided for @activityActionCustomerDeleted.
  ///
  /// In es, this message translates to:
  /// **'{name} borró un cliente'**
  String activityActionCustomerDeleted(String name);

  /// No description provided for @activityActionPaymentMethodUpdated.
  ///
  /// In es, this message translates to:
  /// **'{name} cambió un método de pago'**
  String activityActionPaymentMethodUpdated(String name);

  /// No description provided for @activityActionStoreUpdated.
  ///
  /// In es, this message translates to:
  /// **'{name} cambió la tienda en línea'**
  String activityActionStoreUpdated(String name);

  /// No description provided for @activityActionPurchaseConfirmed.
  ///
  /// In es, this message translates to:
  /// **'{name} confirmó una orden de compra'**
  String activityActionPurchaseConfirmed(String name);

  /// No description provided for @activityActionPurchaseReceived.
  ///
  /// In es, this message translates to:
  /// **'{name} recibió mercadería de una compra'**
  String activityActionPurchaseReceived(String name);

  /// No description provided for @activityActionPurchaseCancelled.
  ///
  /// In es, this message translates to:
  /// **'{name} canceló una orden de compra'**
  String activityActionPurchaseCancelled(String name);

  /// No description provided for @activityActionPurchaseClosed.
  ///
  /// In es, this message translates to:
  /// **'{name} cerró una compra con pendientes'**
  String activityActionPurchaseClosed(String name);

  /// No description provided for @activityActionPurchasePaid.
  ///
  /// In es, this message translates to:
  /// **'{name} registró un pago a un proveedor'**
  String activityActionPurchasePaid(String name);

  /// No description provided for @activityActionSupplierCreated.
  ///
  /// In es, this message translates to:
  /// **'{name} agregó un proveedor'**
  String activityActionSupplierCreated(String name);

  /// No description provided for @activityActionSupplierUpdated.
  ///
  /// In es, this message translates to:
  /// **'{name} editó un proveedor'**
  String activityActionSupplierUpdated(String name);

  /// No description provided for @activityActionSupplierDeactivated.
  ///
  /// In es, this message translates to:
  /// **'{name} desactivó un proveedor'**
  String activityActionSupplierDeactivated(String name);

  /// No description provided for @activityActionUnknown.
  ///
  /// In es, this message translates to:
  /// **'{name}: {action}'**
  String activityActionUnknown(String name, String action);

  /// No description provided for @purchasesTitle.
  ///
  /// In es, this message translates to:
  /// **'Compras'**
  String get purchasesTitle;

  /// No description provided for @accountPurchasesHint.
  ///
  /// In es, this message translates to:
  /// **'Órdenes de compra y proveedores'**
  String get accountPurchasesHint;

  /// No description provided for @purchasesTabOrders.
  ///
  /// In es, this message translates to:
  /// **'Órdenes'**
  String get purchasesTabOrders;

  /// No description provided for @purchasesTabPayables.
  ///
  /// In es, this message translates to:
  /// **'Por pagar'**
  String get purchasesTabPayables;

  /// No description provided for @purchasesTabSuppliers.
  ///
  /// In es, this message translates to:
  /// **'Proveedores'**
  String get purchasesTabSuppliers;

  /// No description provided for @purchasesNewOrder.
  ///
  /// In es, this message translates to:
  /// **'Nueva orden'**
  String get purchasesNewOrder;

  /// No description provided for @purchasesLoadFailed.
  ///
  /// In es, this message translates to:
  /// **'No pudimos cargar las compras'**
  String get purchasesLoadFailed;

  /// No description provided for @purchasesEmptyTitle.
  ///
  /// In es, this message translates to:
  /// **'Sin órdenes de compra'**
  String get purchasesEmptyTitle;

  /// No description provided for @purchasesEmptyMessage.
  ///
  /// In es, this message translates to:
  /// **'Crea una orden para pedirle mercadería a un proveedor.'**
  String get purchasesEmptyMessage;

  /// No description provided for @purchaseStatusDraft.
  ///
  /// In es, this message translates to:
  /// **'Borrador'**
  String get purchaseStatusDraft;

  /// No description provided for @purchaseStatusConfirmed.
  ///
  /// In es, this message translates to:
  /// **'Confirmada'**
  String get purchaseStatusConfirmed;

  /// No description provided for @purchaseStatusPartiallyReceived.
  ///
  /// In es, this message translates to:
  /// **'Recibida en parte'**
  String get purchaseStatusPartiallyReceived;

  /// No description provided for @purchaseStatusReceived.
  ///
  /// In es, this message translates to:
  /// **'Recibida'**
  String get purchaseStatusReceived;

  /// No description provided for @purchaseStatusCancelled.
  ///
  /// In es, this message translates to:
  /// **'Cancelada'**
  String get purchaseStatusCancelled;

  /// No description provided for @purchaseStatusClosed.
  ///
  /// In es, this message translates to:
  /// **'Cerrada con pendientes'**
  String get purchaseStatusClosed;

  /// No description provided for @purchaseFilterAll.
  ///
  /// In es, this message translates to:
  /// **'Todas'**
  String get purchaseFilterAll;

  /// No description provided for @purchaseFilterDrafts.
  ///
  /// In es, this message translates to:
  /// **'Borradores'**
  String get purchaseFilterDrafts;

  /// No description provided for @purchaseFilterPending.
  ///
  /// In es, this message translates to:
  /// **'Por recibir'**
  String get purchaseFilterPending;

  /// No description provided for @purchaseFilterReceived.
  ///
  /// In es, this message translates to:
  /// **'Recibidas'**
  String get purchaseFilterReceived;

  /// No description provided for @purchaseFilterCancelled.
  ///
  /// In es, this message translates to:
  /// **'Canceladas'**
  String get purchaseFilterCancelled;

  /// No description provided for @purchaseCardUnitsOrdered.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{1 unidad} other{{count} unidades}}'**
  String purchaseCardUnitsOrdered(int count);

  /// No description provided for @purchaseCardUnits.
  ///
  /// In es, this message translates to:
  /// **'{received} de {ordered} u recibidas'**
  String purchaseCardUnits(int received, int ordered);

  /// No description provided for @purchaseCardExpected.
  ///
  /// In es, this message translates to:
  /// **'Llega {date}'**
  String purchaseCardExpected(String date);

  /// No description provided for @purchaseFormNewTitle.
  ///
  /// In es, this message translates to:
  /// **'Nueva orden de compra'**
  String get purchaseFormNewTitle;

  /// No description provided for @purchaseFormEditTitle.
  ///
  /// In es, this message translates to:
  /// **'Editar {number}'**
  String purchaseFormEditTitle(String number);

  /// No description provided for @purchaseFormSubtitle.
  ///
  /// In es, this message translates to:
  /// **'Qué le pides al proveedor y a qué costo'**
  String get purchaseFormSubtitle;

  /// No description provided for @purchaseFormSupplierLabel.
  ///
  /// In es, this message translates to:
  /// **'Proveedor'**
  String get purchaseFormSupplierLabel;

  /// No description provided for @purchaseFormProductsTitle.
  ///
  /// In es, this message translates to:
  /// **'Productos'**
  String get purchaseFormProductsTitle;

  /// No description provided for @purchaseFormEmptyTitle.
  ///
  /// In es, this message translates to:
  /// **'Sin productos'**
  String get purchaseFormEmptyTitle;

  /// No description provided for @purchaseFormEmptyMessage.
  ///
  /// In es, this message translates to:
  /// **'Agrega lo que le vas a pedir al proveedor.'**
  String get purchaseFormEmptyMessage;

  /// No description provided for @purchaseFormLineDiscountLabel.
  ///
  /// In es, this message translates to:
  /// **'Descuento de la línea'**
  String get purchaseFormLineDiscountLabel;

  /// No description provided for @purchaseFormDiscountLabel.
  ///
  /// In es, this message translates to:
  /// **'Descuento'**
  String get purchaseFormDiscountLabel;

  /// No description provided for @purchaseFormTaxLabel.
  ///
  /// In es, this message translates to:
  /// **'Impuesto'**
  String get purchaseFormTaxLabel;

  /// No description provided for @purchaseFormExpectedDate.
  ///
  /// In es, this message translates to:
  /// **'Entrega esperada'**
  String get purchaseFormExpectedDate;

  /// No description provided for @purchaseFormDueDate.
  ///
  /// In es, this message translates to:
  /// **'Pagar hasta'**
  String get purchaseFormDueDate;

  /// No description provided for @purchaseFormPickDate.
  ///
  /// In es, this message translates to:
  /// **'Elegir fecha'**
  String get purchaseFormPickDate;

  /// No description provided for @purchaseFormClearDate.
  ///
  /// In es, this message translates to:
  /// **'Quitar fecha'**
  String get purchaseFormClearDate;

  /// No description provided for @purchaseFormSaveDraft.
  ///
  /// In es, this message translates to:
  /// **'Guardar borrador'**
  String get purchaseFormSaveDraft;

  /// No description provided for @purchaseFormSaveConfirm.
  ///
  /// In es, this message translates to:
  /// **'Guardar y confirmar'**
  String get purchaseFormSaveConfirm;

  /// No description provided for @purchaseFormSaved.
  ///
  /// In es, this message translates to:
  /// **'Guardaste {number} como borrador'**
  String purchaseFormSaved(String number);

  /// No description provided for @purchaseConfirmedDone.
  ///
  /// In es, this message translates to:
  /// **'{number} confirmada'**
  String purchaseConfirmedDone(String number);

  /// No description provided for @purchaseTotalsSubtotal.
  ///
  /// In es, this message translates to:
  /// **'Subtotal'**
  String get purchaseTotalsSubtotal;

  /// No description provided for @purchaseTotalsDiscount.
  ///
  /// In es, this message translates to:
  /// **'Descuento'**
  String get purchaseTotalsDiscount;

  /// No description provided for @purchaseTotalsTax.
  ///
  /// In es, this message translates to:
  /// **'Impuesto'**
  String get purchaseTotalsTax;

  /// No description provided for @purchaseTotalsTotal.
  ///
  /// In es, this message translates to:
  /// **'Total'**
  String get purchaseTotalsTotal;

  /// No description provided for @purchaseTotalsReceived.
  ///
  /// In es, this message translates to:
  /// **'Recibido'**
  String get purchaseTotalsReceived;

  /// No description provided for @purchaseTotalsBalance.
  ///
  /// In es, this message translates to:
  /// **'Saldo por pagar'**
  String get purchaseTotalsBalance;

  /// No description provided for @purchaseDetailBranch.
  ///
  /// In es, this message translates to:
  /// **'Destino'**
  String get purchaseDetailBranch;

  /// No description provided for @purchaseDetailCreated.
  ///
  /// In es, this message translates to:
  /// **'Creada'**
  String get purchaseDetailCreated;

  /// No description provided for @purchaseDetailCreatedBy.
  ///
  /// In es, this message translates to:
  /// **'Creada por'**
  String get purchaseDetailCreatedBy;

  /// No description provided for @purchaseDetailLineUnits.
  ///
  /// In es, this message translates to:
  /// **'{received} de {ordered} recibidas'**
  String purchaseDetailLineUnits(int received, int ordered);

  /// No description provided for @purchaseDetailUnitCost.
  ///
  /// In es, this message translates to:
  /// **'{cost} c/u'**
  String purchaseDetailUnitCost(String cost);

  /// No description provided for @purchaseDetailEffectiveCost.
  ///
  /// In es, this message translates to:
  /// **'Costo final {cost} c/u'**
  String purchaseDetailEffectiveCost(String cost);

  /// No description provided for @purchaseDetailReceiptsTitle.
  ///
  /// In es, this message translates to:
  /// **'Recepciones'**
  String get purchaseDetailReceiptsTitle;

  /// No description provided for @purchaseDetailEdit.
  ///
  /// In es, this message translates to:
  /// **'Editar'**
  String get purchaseDetailEdit;

  /// No description provided for @purchaseDetailConfirm.
  ///
  /// In es, this message translates to:
  /// **'Confirmar orden'**
  String get purchaseDetailConfirm;

  /// No description provided for @purchaseDetailReceive.
  ///
  /// In es, this message translates to:
  /// **'Recibir mercadería'**
  String get purchaseDetailReceive;

  /// No description provided for @purchaseDetailCancel.
  ///
  /// In es, this message translates to:
  /// **'Cancelar orden'**
  String get purchaseDetailCancel;

  /// No description provided for @purchaseDetailClose.
  ///
  /// In es, this message translates to:
  /// **'Cerrar con pendientes'**
  String get purchaseDetailClose;

  /// No description provided for @purchasePaymentTitle.
  ///
  /// In es, this message translates to:
  /// **'Registrar pago'**
  String get purchasePaymentTitle;

  /// No description provided for @purchasePaymentSubtitle.
  ///
  /// In es, this message translates to:
  /// **'{number} · saldo {balance}'**
  String purchasePaymentSubtitle(String number, String balance);

  /// No description provided for @purchasePaymentMethod.
  ///
  /// In es, this message translates to:
  /// **'Método de pago'**
  String get purchasePaymentMethod;

  /// No description provided for @purchasePaymentAmount.
  ///
  /// In es, this message translates to:
  /// **'Monto'**
  String get purchasePaymentAmount;

  /// No description provided for @purchasePaymentReference.
  ///
  /// In es, this message translates to:
  /// **'Referencia'**
  String get purchasePaymentReference;

  /// No description provided for @purchasePaymentReferenceOptional.
  ///
  /// In es, this message translates to:
  /// **'Referencia (opcional)'**
  String get purchasePaymentReferenceOptional;

  /// No description provided for @purchasePaymentFromCash.
  ///
  /// In es, this message translates to:
  /// **'Pagar desde caja'**
  String get purchasePaymentFromCash;

  /// No description provided for @purchasePaymentFromCashHint.
  ///
  /// In es, this message translates to:
  /// **'El efectivo sale de la caja abierta y baja lo esperado al cierre.'**
  String get purchasePaymentFromCashHint;

  /// No description provided for @purchasePaymentSave.
  ///
  /// In es, this message translates to:
  /// **'Registrar pago'**
  String get purchasePaymentSave;

  /// No description provided for @purchasePaymentNoMethods.
  ///
  /// In es, this message translates to:
  /// **'No hay métodos de pago activos'**
  String get purchasePaymentNoMethods;

  /// No description provided for @purchasePaidDone.
  ///
  /// In es, this message translates to:
  /// **'Pago de {amount} registrado'**
  String purchasePaidDone(String amount);

  /// No description provided for @purchasePaymentUnpaid.
  ///
  /// In es, this message translates to:
  /// **'Sin pagar'**
  String get purchasePaymentUnpaid;

  /// No description provided for @purchasePaymentPartial.
  ///
  /// In es, this message translates to:
  /// **'Pago parcial'**
  String get purchasePaymentPartial;

  /// No description provided for @purchasePaymentPaid.
  ///
  /// In es, this message translates to:
  /// **'Pagada'**
  String get purchasePaymentPaid;

  /// No description provided for @purchasePaymentFromCashTag.
  ///
  /// In es, this message translates to:
  /// **'desde caja'**
  String get purchasePaymentFromCashTag;

  /// No description provided for @purchasePaymentReferenceValue.
  ///
  /// In es, this message translates to:
  /// **'Ref. {reference}'**
  String purchasePaymentReferenceValue(String reference);

  /// No description provided for @purchaseTotalsPaid.
  ///
  /// In es, this message translates to:
  /// **'Pagado'**
  String get purchaseTotalsPaid;

  /// No description provided for @purchaseDetailPaymentsTitle.
  ///
  /// In es, this message translates to:
  /// **'Pagos'**
  String get purchaseDetailPaymentsTitle;

  /// No description provided for @purchaseDetailPay.
  ///
  /// In es, this message translates to:
  /// **'Registrar pago'**
  String get purchaseDetailPay;

  /// No description provided for @payablesEmptyTitle.
  ///
  /// In es, this message translates to:
  /// **'Nada por pagar'**
  String get payablesEmptyTitle;

  /// No description provided for @payablesEmptyMessage.
  ///
  /// In es, this message translates to:
  /// **'Las órdenes confirmadas con saldo pendiente aparecen aquí.'**
  String get payablesEmptyMessage;

  /// No description provided for @payablesTotal.
  ///
  /// In es, this message translates to:
  /// **'Total por pagar'**
  String get payablesTotal;

  /// No description provided for @payablesOverdue.
  ///
  /// In es, this message translates to:
  /// **'{amount} vencido'**
  String payablesOverdue(String amount);

  /// No description provided for @payablesBySupplier.
  ///
  /// In es, this message translates to:
  /// **'Por proveedor'**
  String get payablesBySupplier;

  /// No description provided for @payablesOrders.
  ///
  /// In es, this message translates to:
  /// **'Órdenes con saldo'**
  String get payablesOrders;

  /// No description provided for @payablesOrderCount.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{1 orden} other{{count} órdenes}}'**
  String payablesOrderCount(int count);

  /// No description provided for @payablesDue.
  ///
  /// In es, this message translates to:
  /// **'Vence el {date}'**
  String payablesDue(String date);

  /// No description provided for @payablesOverdueSince.
  ///
  /// In es, this message translates to:
  /// **'Venció el {date}'**
  String payablesOverdueSince(String date);

  /// No description provided for @payablesNoDueDate.
  ///
  /// In es, this message translates to:
  /// **'Sin fecha de pago'**
  String get payablesNoDueDate;

  /// No description provided for @purchaseDetailShare.
  ///
  /// In es, this message translates to:
  /// **'Enviar al proveedor'**
  String get purchaseDetailShare;

  /// No description provided for @purchaseDetailCancelConfirm.
  ///
  /// In es, this message translates to:
  /// **'¿Cancelar {number}? Ya no se podrá recibir mercadería con ella.'**
  String purchaseDetailCancelConfirm(String number);

  /// No description provided for @purchaseDetailCloseConfirm.
  ///
  /// In es, this message translates to:
  /// **'{number} quedará cerrada con lo recibido hasta ahora; lo que falta ya no llegará.'**
  String purchaseDetailCloseConfirm(String number);

  /// No description provided for @purchaseDetailReasonLabel.
  ///
  /// In es, this message translates to:
  /// **'Motivo (opcional)'**
  String get purchaseDetailReasonLabel;

  /// No description provided for @purchaseDetailCancelledDone.
  ///
  /// In es, this message translates to:
  /// **'Orden cancelada'**
  String get purchaseDetailCancelledDone;

  /// No description provided for @purchaseDetailClosedDone.
  ///
  /// In es, this message translates to:
  /// **'Orden cerrada con pendientes'**
  String get purchaseDetailClosedDone;

  /// No description provided for @purchaseDetailClosedBanner.
  ///
  /// In es, this message translates to:
  /// **'Cerrada con pendientes: lo que faltaba ya no llegará.'**
  String get purchaseDetailClosedBanner;

  /// No description provided for @purchaseDetailCancelledBanner.
  ///
  /// In es, this message translates to:
  /// **'Orden cancelada'**
  String get purchaseDetailCancelledBanner;

  /// No description provided for @purchaseReceiveTitle.
  ///
  /// In es, this message translates to:
  /// **'Recibir mercadería'**
  String get purchaseReceiveTitle;

  /// No description provided for @purchaseReceiveHint.
  ///
  /// In es, this message translates to:
  /// **'Indica cuántas unidades llegaron de cada producto. Entran al stock de {branch}.'**
  String purchaseReceiveHint(String branch);

  /// No description provided for @purchaseReceivePending.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{Falta 1 unidad} other{Faltan {count} unidades}}'**
  String purchaseReceivePending(int count);

  /// No description provided for @purchaseReceiveSave.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =0{Recibir} =1{Recibir 1 unidad} other{Recibir {count} unidades}}'**
  String purchaseReceiveSave(int count);

  /// No description provided for @purchaseReceiveSaved.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{Ingresó 1 unidad al stock} other{Ingresaron {count} unidades al stock}}'**
  String purchaseReceiveSaved(int count);

  /// No description provided for @purchaseShareTitle.
  ///
  /// In es, this message translates to:
  /// **'Orden de compra {number}'**
  String purchaseShareTitle(String number);

  /// No description provided for @purchaseShareSupplier.
  ///
  /// In es, this message translates to:
  /// **'Proveedor: {name}'**
  String purchaseShareSupplier(String name);

  /// No description provided for @purchaseShareBranch.
  ///
  /// In es, this message translates to:
  /// **'Entregar en: {branch}'**
  String purchaseShareBranch(String branch);

  /// No description provided for @purchaseShareExpected.
  ///
  /// In es, this message translates to:
  /// **'Para el {date}'**
  String purchaseShareExpected(String date);

  /// No description provided for @purchaseShareLine.
  ///
  /// In es, this message translates to:
  /// **'{quantity} × {name} — {cost} c/u'**
  String purchaseShareLine(int quantity, String name, String cost);

  /// No description provided for @suppliersTitle.
  ///
  /// In es, this message translates to:
  /// **'Proveedores'**
  String get suppliersTitle;

  /// No description provided for @suppliersSubtitle.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =0{Ningún proveedor} =1{1 proveedor} other{{count} proveedores}}'**
  String suppliersSubtitle(int count);

  /// No description provided for @suppliersSearchHint.
  ///
  /// In es, this message translates to:
  /// **'Buscar por nombre o NIT'**
  String get suppliersSearchHint;

  /// No description provided for @suppliersAdd.
  ///
  /// In es, this message translates to:
  /// **'Nuevo proveedor'**
  String get suppliersAdd;

  /// No description provided for @suppliersLoadFailed.
  ///
  /// In es, this message translates to:
  /// **'No pudimos cargar los proveedores'**
  String get suppliersLoadFailed;

  /// No description provided for @suppliersEmptyTitle.
  ///
  /// In es, this message translates to:
  /// **'Todavía no hay proveedores'**
  String get suppliersEmptyTitle;

  /// No description provided for @suppliersEmptyMessage.
  ///
  /// In es, this message translates to:
  /// **'Agrega a quienes te venden mercadería para usarlos en tus compras e ingresos.'**
  String get suppliersEmptyMessage;

  /// No description provided for @suppliersNoResultsTitle.
  ///
  /// In es, this message translates to:
  /// **'Sin resultados'**
  String get suppliersNoResultsTitle;

  /// No description provided for @suppliersNoResultsMessage.
  ///
  /// In es, this message translates to:
  /// **'No hay proveedores que coincidan con «{query}».'**
  String suppliersNoResultsMessage(String query);

  /// No description provided for @suppliersInactive.
  ///
  /// In es, this message translates to:
  /// **'Inactivo'**
  String get suppliersInactive;

  /// No description provided for @supplierPickerTitle.
  ///
  /// In es, this message translates to:
  /// **'Proveedor'**
  String get supplierPickerTitle;

  /// No description provided for @supplierFormEditTitle.
  ///
  /// In es, this message translates to:
  /// **'Editar proveedor'**
  String get supplierFormEditTitle;

  /// No description provided for @supplierFormNameLabel.
  ///
  /// In es, this message translates to:
  /// **'Nombre'**
  String get supplierFormNameLabel;

  /// No description provided for @supplierFormNameHint.
  ///
  /// In es, this message translates to:
  /// **'Ej.: Distribuidora Andina'**
  String get supplierFormNameHint;

  /// No description provided for @supplierFormContactLabel.
  ///
  /// In es, this message translates to:
  /// **'Contacto'**
  String get supplierFormContactLabel;

  /// No description provided for @supplierFormPhoneLabel.
  ///
  /// In es, this message translates to:
  /// **'Celular (WhatsApp)'**
  String get supplierFormPhoneLabel;

  /// No description provided for @supplierFormNoteHint.
  ///
  /// In es, this message translates to:
  /// **'Ej.: entrega martes y viernes'**
  String get supplierFormNoteHint;

  /// No description provided for @supplierFormActiveLabel.
  ///
  /// In es, this message translates to:
  /// **'Activo'**
  String get supplierFormActiveLabel;

  /// No description provided for @supplierFormActiveHint.
  ///
  /// In es, this message translates to:
  /// **'Un proveedor inactivo no aparece al elegir proveedor.'**
  String get supplierFormActiveHint;

  /// No description provided for @supplierFormSave.
  ///
  /// In es, this message translates to:
  /// **'Guardar proveedor'**
  String get supplierFormSave;

  /// No description provided for @supplierCreated.
  ///
  /// In es, this message translates to:
  /// **'Agregaste a {name}'**
  String supplierCreated(String name);

  /// No description provided for @supplierSaved.
  ///
  /// In es, this message translates to:
  /// **'Guardaste los cambios de {name}'**
  String supplierSaved(String name);

  /// No description provided for @reorderTitle.
  ///
  /// In es, this message translates to:
  /// **'Reponer stock'**
  String get reorderTitle;

  /// No description provided for @reorderSubtitle.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{1 producto en su mínimo o por debajo} other{{count} productos en su mínimo o por debajo}}'**
  String reorderSubtitle(int count);

  /// No description provided for @reorderNoSupplier.
  ///
  /// In es, this message translates to:
  /// **'Sin compras anteriores'**
  String get reorderNoSupplier;

  /// No description provided for @reorderItemStock.
  ///
  /// In es, this message translates to:
  /// **'Quedan {quantity} · mínimo {min}'**
  String reorderItemStock(int quantity, int min);

  /// No description provided for @reorderItemStockDefault.
  ///
  /// In es, this message translates to:
  /// **'Quedan {quantity} · mínimo por defecto {min}'**
  String reorderItemStockDefault(int quantity, int min);

  /// No description provided for @reorderItemIncoming.
  ///
  /// In es, this message translates to:
  /// **'Llegan {count}'**
  String reorderItemIncoming(int count);

  /// No description provided for @reorderItemLastCost.
  ///
  /// In es, this message translates to:
  /// **'Último costo {cost}'**
  String reorderItemLastCost(String cost);

  /// No description provided for @reorderSelectedCount.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =0{Nada elegido} =1{1 producto elegido} other{{count} productos elegidos}}'**
  String reorderSelectedCount(int count);

  /// No description provided for @reorderCreateOrder.
  ///
  /// In es, this message translates to:
  /// **'Crear orden'**
  String get reorderCreateOrder;

  /// No description provided for @reorderShareTooltip.
  ///
  /// In es, this message translates to:
  /// **'Enviar al proveedor'**
  String get reorderShareTooltip;

  /// No description provided for @reorderEmptyTitle.
  ///
  /// In es, this message translates to:
  /// **'Todo en orden'**
  String get reorderEmptyTitle;

  /// No description provided for @reorderEmptyMessage.
  ///
  /// In es, this message translates to:
  /// **'Ningún producto está en su mínimo ni por debajo.'**
  String get reorderEmptyMessage;

  /// No description provided for @reorderLoadFailed.
  ///
  /// In es, this message translates to:
  /// **'No se pudo cargar lo que hay que reponer'**
  String get reorderLoadFailed;

  /// No description provided for @reorderMessageGreeting.
  ///
  /// In es, this message translates to:
  /// **'Hola {supplier}, quisiera pedir:'**
  String reorderMessageGreeting(String supplier);

  /// No description provided for @reorderMessageGreetingNoSupplier.
  ///
  /// In es, this message translates to:
  /// **'Quisiera pedir:'**
  String get reorderMessageGreetingNoSupplier;

  /// No description provided for @reorderMessageLine.
  ///
  /// In es, this message translates to:
  /// **'• {quantity} × {name}'**
  String reorderMessageLine(int quantity, String name);

  /// No description provided for @reorderMessageThanks.
  ///
  /// In es, this message translates to:
  /// **'¡Gracias!'**
  String get reorderMessageThanks;

  /// No description provided for @catalogDetailMinStockLabel.
  ///
  /// In es, this message translates to:
  /// **'Mínimo'**
  String get catalogDetailMinStockLabel;

  /// No description provided for @catalogDetailMinStockUnits.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =1{1 unidad} other{{count} unidades}}'**
  String catalogDetailMinStockUnits(int count);

  /// No description provided for @catalogDetailMinStockDefault.
  ///
  /// In es, this message translates to:
  /// **'Por defecto ({count})'**
  String catalogDetailMinStockDefault(int count);

  /// No description provided for @catalogDetailMinStockVariants.
  ///
  /// In es, this message translates to:
  /// **'{count, plural, =0{Por defecto ({min})} =1{1 variante con mínimo propio} other{{count} variantes con mínimo propio}}'**
  String catalogDetailMinStockVariants(int count, int min);

  /// No description provided for @catalogDetailMinStockEdit.
  ///
  /// In es, this message translates to:
  /// **'Editar mínimo'**
  String get catalogDetailMinStockEdit;

  /// No description provided for @minStockSheetTitle.
  ///
  /// In es, this message translates to:
  /// **'Stock mínimo'**
  String get minStockSheetTitle;

  /// No description provided for @minStockSheetCaption.
  ///
  /// In es, this message translates to:
  /// **'Con estas unidades o menos te avisamos y el producto aparece en \"Reponer stock\". Vacío usa el mínimo por defecto ({count}).'**
  String minStockSheetCaption(int count);

  /// No description provided for @minStockSheetFieldLabel.
  ///
  /// In es, this message translates to:
  /// **'Unidades'**
  String get minStockSheetFieldLabel;

  /// No description provided for @minStockSheetSave.
  ///
  /// In es, this message translates to:
  /// **'Guardar mínimo'**
  String get minStockSheetSave;

  /// No description provided for @minStockSaved.
  ///
  /// In es, this message translates to:
  /// **'Guardaste el mínimo'**
  String get minStockSaved;

  /// No description provided for @dashboardLowStockReorder.
  ///
  /// In es, this message translates to:
  /// **'Ver qué reponer'**
  String get dashboardLowStockReorder;
}

class _AppLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  Future<AppLocalizations> load(Locale locale) {
    return SynchronousFuture<AppLocalizations>(lookupAppLocalizations(locale));
  }

  @override
  bool isSupported(Locale locale) =>
      <String>['es'].contains(locale.languageCode);

  @override
  bool shouldReload(_AppLocalizationsDelegate old) => false;
}

AppLocalizations lookupAppLocalizations(Locale locale) {
  // Lookup logic when only language code is specified.
  switch (locale.languageCode) {
    case 'es':
      return AppLocalizationsEs();
  }

  throw FlutterError(
    'AppLocalizations.delegate failed to load unsupported locale "$locale". This is likely '
    'an issue with the localizations generation tool. Please file an issue '
    'on GitHub with a reproducible sample app and the gen-l10n configuration '
    'that was used.',
  );
}
