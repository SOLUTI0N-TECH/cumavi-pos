import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:package_info_plus/package_info_plus.dart';

import '../../../../core/l10n/l10n.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_radius.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/widgets/app_card.dart';
import '../../../../core/widgets/screen_header.dart';
import '../../../auth/domain/entities/business_profile.dart';
import '../../../auth/domain/entities/session_info.dart';
import '../../../auth/domain/entities/user_account.dart';
import '../../../auth/presentation/cubit/session_cubit.dart';
import '../../../auth/presentation/view_data/business_view_data.dart';
import '../../../cash_register/presentation/cubit/cash_register_cubit.dart';
import '../cubit/sign_out_cubit.dart';
import '../widgets/business_logo.dart';

/// "Más": the account, the business and everything outside the three tabs.
/// Opened from the avatar on Inicio.
class MoreScreen extends StatelessWidget {
  const MoreScreen({
    required this.onBack,
    required this.onEditBusiness,
    required this.onOpenCategories,
    required this.onOpenSalesHistory,
    required this.onOpenStockMovements,
    required this.onOpenOrders,
    this.onOpenTransfers,
    this.onOpenPaymentMethods,
    this.onOpenCashRegisters,
    this.onOpenCashSessions,
    this.onOpenBusinessRules,
    this.onOpenTeam,
    this.onOpenActivity,
    this.onOpenCustomers,
    this.onOpenPurchases,
    required this.onOpenOnlineStore,
    required this.onSignedOut,
    this.onSwitchContext,
    this.onSwitchUser,
    this.onLock,
    this.onOpenPin,
    this.autoLockMinutes,
    this.onAutoLockChanged,
    super.key,
  });

  /// "Cambiar usuario": someone else takes this phone with their PIN.
  final VoidCallback? onSwitchUser;

  /// "Bloquear": nobody uses the phone until a PIN is typed.
  final VoidCallback? onLock;

  /// "Mi PIN".
  final VoidCallback? onOpenPin;

  /// "Bloqueo automático" of this phone (0 = never) and its choices.
  final int? autoLockMinutes;
  final ValueChanged<int>? onAutoLockChanged;

  /// The choices of "Bloqueo automático", in minutes (0 = never).
  static const List<int> autoLockChoices = <int>[0, 2, 5, 15];

  /// Opens the business and branch selector (several to choose from).
  final VoidCallback? onSwitchContext;

  final VoidCallback onBack;
  final VoidCallback onEditBusiness;
  final VoidCallback onOpenCategories;
  final VoidCallback onOpenSalesHistory;
  final VoidCallback onOpenStockMovements;

  /// "Transferencias" between branches.
  final VoidCallback? onOpenTransfers;

  /// "Métodos de pago" of the business.
  final VoidCallback? onOpenPaymentMethods;

  /// "Cajas" of the active branch.
  final VoidCallback? onOpenCashRegisters;

  /// "Historial de cierres" of the branch.
  final VoidCallback? onOpenCashSessions;

  /// "Ajustes del negocio".
  final VoidCallback? onOpenBusinessRules;

  /// "Equipo".
  final VoidCallback? onOpenTeam;

  /// "Actividad" (`audit.view`).
  final VoidCallback? onOpenActivity;

  /// "Clientes".
  final VoidCallback? onOpenCustomers;

  /// "Compras" (`purchase.view`).
  final VoidCallback? onOpenPurchases;
  final VoidCallback onOpenOrders;
  final VoidCallback onOpenOnlineStore;

  /// Called once the session is closed, to go back to the sign in.
  final VoidCallback onSignedOut;

  Future<void> _confirmSignOut(BuildContext context) async {
    final AppLocalizations l10n = context.l10n;
    // The drawer state is only loaded once Ventas is opened: refresh it so
    // the warning is right when coming straight from Inicio.
    final CashRegisterCubit cashRegister = context.read<CashRegisterCubit>();
    await cashRegister.load();
    if (!context.mounted) return;
    final bool cashOpen = cashRegister.state.isOpen;
    final bool? confirmed = await showDialog<bool>(
      context: context,
      builder: (BuildContext dialogContext) => AlertDialog(
        title: Text(l10n.accountSignOutTitle),
        content: Text(
          cashOpen ? l10n.accountSignOutCashOpen : l10n.accountSignOutMessage,
        ),
        actions: <Widget>[
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: Text(l10n.commonCancel),
          ),
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            style: TextButton.styleFrom(foregroundColor: AppColors.errorText),
            child: Text(l10n.accountSignOut),
          ),
        ],
      ),
    );
    if ((confirmed ?? false) && context.mounted) {
      await context.read<SignOutCubit>().signOut();
    }
  }

  void _needsPin(BuildContext context) => ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(
      SnackBar(content: Text(context.l10n.accountAutoLockNeedsPin)),
    );

  Future<void> _chooseAutoLock(BuildContext context) async {
    final AppLocalizations l10n = context.l10n;
    final int? minutes = await showDialog<int>(
      context: context,
      builder: (BuildContext dialogContext) => SimpleDialog(
        title: Text(l10n.accountAutoLockTitle),
        children: <Widget>[
          for (final int choice in autoLockChoices)
            ListTile(
              title: Text(_autoLockLabel(l10n, choice)),
              trailing: choice == autoLockMinutes
                  ? const Icon(Icons.check_rounded, color: AppColors.ink)
                  : null,
              onTap: () => Navigator.of(dialogContext).pop(choice),
            ),
        ],
      ),
    );
    if (minutes != null) onAutoLockChanged?.call(minutes);
  }

  static String _autoLockLabel(AppLocalizations l10n, int minutes) =>
      minutes == 0
      ? l10n.accountAutoLockNever
      : l10n.accountAutoLockAfter(minutes);

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final SessionInfo session = context.watch<SessionCubit>().state;
    final bool hasPin = session.membership?.hasPin ?? false;

    return BlocListener<SignOutCubit, SignOutState>(
      listener: (BuildContext context, SignOutState state) {
        if (state.status == SignOutStatus.signedOut) onSignedOut();
        if (state.status == SignOutStatus.failure && state.failure != null) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text(state.failure!.localizedMessage(l10n))),
          );
        }
      },
      child: Scaffold(
        body: SafeArea(
          child: ListView(
            padding: const EdgeInsets.fromLTRB(
              AppSpacing.pageHorizontal,
              AppSpacing.xl,
              AppSpacing.pageHorizontal,
              AppSpacing.xxl,
            ),
            children: <Widget>[
              PushedScreenHeader(title: l10n.accountMoreTitle, onBack: onBack),
              const SizedBox(height: AppSpacing.xl),
              if (session.user case final UserAccount user)
                _ProfileCard(user: user),
              if (onSwitchUser != null || onLock != null) ...<Widget>[
                const SizedBox(height: AppSpacing.sm),
                Row(
                  children: <Widget>[
                    if (onSwitchUser != null)
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: onSwitchUser,
                          icon: const Icon(Icons.switch_account_outlined),
                          label: Text(l10n.accountSwitchUser),
                        ),
                      ),
                    if (onSwitchUser != null && onLock != null)
                      const SizedBox(width: AppSpacing.sm),
                    if (onLock != null)
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: hasPin ? onLock : () => _needsPin(context),
                          icon: const Icon(Icons.lock_outline_rounded),
                          label: Text(l10n.accountLock),
                        ),
                      ),
                  ],
                ),
              ],
              const SizedBox(height: AppSpacing.xl),
              _SectionTitle(l10n.accountSectionBusiness),
              if (session.business case final BusinessProfile business)
                _BusinessTile(business: business, onTap: onEditBusiness),
              if (session.canSwitchContext && onSwitchContext != null)
                _MenuTile(
                  icon: Icons.place_outlined,
                  title: l10n.moreSwitchContext,
                  subtitle: session.branch == null
                      ? l10n.moreSwitchContextHint
                      : l10n.dashboardBranchLabel(
                          session.branch!.name,
                          session.branch!.code,
                        ),
                  onTap: onSwitchContext!,
                ),
              if (onOpenTeam != null && session.can('member.view'))
                _MenuTile(
                  icon: Icons.groups_outlined,
                  title: l10n.teamTitle,
                  subtitle: l10n.accountTeamHint,
                  onTap: onOpenTeam!,
                ),
              if (onOpenActivity != null && session.can('audit.view'))
                _MenuTile(
                  icon: Icons.history_rounded,
                  title: l10n.activityTitle,
                  subtitle: l10n.accountActivityHint,
                  onTap: onOpenActivity!,
                ),
              if (onOpenBusinessRules != null &&
                  session.can('business.settings'))
                _MenuTile(
                  icon: Icons.tune_rounded,
                  title: l10n.settingsTitle,
                  subtitle: l10n.accountSettingsHint,
                  onTap: onOpenBusinessRules!,
                ),
              if (onOpenPaymentMethods != null &&
                  session.can('payment_method.manage'))
                _MenuTile(
                  icon: Icons.payments_outlined,
                  title: l10n.paymentMethodsTitle,
                  subtitle: l10n.accountPaymentMethodsHint,
                  onTap: onOpenPaymentMethods!,
                ),
              if (onOpenCashRegisters != null &&
                  session.branch != null &&
                  session.can('cash_register.manage'))
                _MenuTile(
                  icon: Icons.point_of_sale_rounded,
                  title: l10n.cashRegistersTitle,
                  subtitle: l10n.accountCashRegistersHint,
                  onTap: onOpenCashRegisters!,
                ),
              if (session.can('store.settings'))
                _MenuTile(
                  icon: Icons.storefront_outlined,
                  title: l10n.onlineStoreTitle,
                  subtitle: l10n.accountOnlineStoreHint,
                  onTap: onOpenOnlineStore,
                ),
              const SizedBox(height: AppSpacing.xl),
              _SectionTitle(l10n.accountSectionOperation),
              if (session.can('order.view'))
                _MenuTile(
                  icon: Icons.shopping_bag_outlined,
                  title: l10n.ordersTitle,
                  subtitle: l10n.accountOrdersHint,
                  onTap: onOpenOrders,
                ),
              if (onOpenCustomers != null && session.can('customer.view'))
                _MenuTile(
                  icon: Icons.people_alt_outlined,
                  title: l10n.customersTitle,
                  subtitle: l10n.accountCustomersHint,
                  onTap: onOpenCustomers!,
                ),
              if (onOpenPurchases != null && session.can('purchase.view'))
                _MenuTile(
                  icon: Icons.inventory_outlined,
                  title: l10n.purchasesTitle,
                  subtitle: l10n.accountPurchasesHint,
                  onTap: onOpenPurchases!,
                ),
              if (session.can('sale.view_own') || session.can('sale.view_all'))
                _MenuTile(
                  icon: Icons.receipt_long_outlined,
                  title: l10n.salesHistoryTitle,
                  subtitle: l10n.accountOperationSalesHistoryHint,
                  onTap: onOpenSalesHistory,
                ),
              if (session.can('stock.movements_view'))
                _MenuTile(
                  icon: Icons.swap_vert_rounded,
                  title: l10n.inventoryMovementsTitle,
                  subtitle: l10n.accountOperationMovementsHint,
                  onTap: onOpenStockMovements,
                ),
              if (onOpenTransfers != null &&
                  (session.can('stock.transfer_send') ||
                      session.can('stock.transfer_receive')))
                _MenuTile(
                  icon: Icons.local_shipping_outlined,
                  title: l10n.transfersTitle,
                  subtitle: l10n.accountTransfersHint,
                  onTap: onOpenTransfers!,
                ),
              if (onOpenCashSessions != null &&
                  session.can('cash.view_all_sessions'))
                _MenuTile(
                  icon: Icons.point_of_sale_rounded,
                  title: l10n.cashSessionsTitle,
                  subtitle: l10n.accountCashSessionsHint,
                  onTap: onOpenCashSessions!,
                ),
              if (session.can('category.manage'))
                _MenuTile(
                  icon: Icons.category_outlined,
                  title: l10n.catalogCategoriesTitle,
                  subtitle: l10n.accountOperationCategoriesHint,
                  onTap: onOpenCategories,
                ),
              if (onOpenPin != null || onAutoLockChanged != null) ...<Widget>[
                const SizedBox(height: AppSpacing.xl),
                _SectionTitle(l10n.accountSectionDevice),
                if (onOpenPin != null)
                  _MenuTile(
                    icon: Icons.pin_outlined,
                    title: l10n.accountPinTitle,
                    subtitle: hasPin
                        ? l10n.accountPinHintSet
                        : l10n.accountPinHintMissing,
                    onTap: onOpenPin!,
                  ),
                if (onAutoLockChanged != null)
                  _MenuTile(
                    icon: Icons.timer_outlined,
                    title: l10n.accountAutoLockTitle,
                    subtitle: _autoLockLabel(l10n, autoLockMinutes ?? 0),
                    onTap: hasPin
                        ? () => _chooseAutoLock(context)
                        : () => _needsPin(context),
                  ),
              ],
              const SizedBox(height: AppSpacing.xxl),
              BlocBuilder<SignOutCubit, SignOutState>(
                builder: (BuildContext context, SignOutState state) {
                  return OutlinedButton.icon(
                    onPressed: state.isBusy
                        ? null
                        : () => _confirmSignOut(context),
                    icon: state.isBusy
                        ? const SizedBox.square(
                            dimension: 18,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Icon(Icons.logout_rounded, size: 20),
                    label: Text(l10n.accountSignOut),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.errorText,
                      minimumSize: const Size.fromHeight(56),
                      side: const BorderSide(color: AppColors.borderSoft),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(AppRadius.lg + 2),
                      ),
                    ),
                  );
                },
              ),
              const SizedBox(height: AppSpacing.xl),
              const _AppVersion(),
            ],
          ),
        ),
      ),
    );
  }
}

class _SectionTitle extends StatelessWidget {
  const _SectionTitle(this.text);

  final String text;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(
        left: AppSpacing.xs,
        bottom: AppSpacing.sm,
      ),
      child: Text(
        text.toUpperCase(),
        style: AppTextStyles.captionSmallStrong.copyWith(
          color: AppColors.textSecondary,
          letterSpacing: 0.6,
        ),
      ),
    );
  }
}

class _ProfileCard extends StatelessWidget {
  const _ProfileCard({required this.user});

  final UserAccount user;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final String method = switch (user.provider) {
      AuthProvider.google => l10n.accountProviderGoogle,
      AuthProvider.email => l10n.accountProviderEmail,
      AuthProvider.phone => l10n.accountProviderPhone,
    };
    final String? contact =
        user.email ??
        (user.phoneNumber == null ? null : '+591 ${user.phoneNumber}');

    return AppCard(
      padding: const EdgeInsets.all(AppSpacing.lg),
      child: Row(
        children: <Widget>[
          Container(
            height: 56,
            width: 56,
            alignment: Alignment.center,
            decoration: const BoxDecoration(
              color: AppColors.ink,
              shape: BoxShape.circle,
            ),
            child: Text(
              user.initials,
              style: AppTextStyles.bodyLargeStrong.copyWith(
                color: AppColors.white,
              ),
            ),
          ),
          const SizedBox(width: AppSpacing.md),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(user.fullName, style: AppTextStyles.bodyLargeStrong),
                if (contact != null)
                  Text(
                    contact,
                    style: AppTextStyles.bodySmall.copyWith(
                      color: AppColors.textSecondary,
                    ),
                  ),
                const SizedBox(height: AppSpacing.xs),
                Text(
                  l10n.accountSignedInWith(method),
                  style: AppTextStyles.captionSmall,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _BusinessTile extends StatelessWidget {
  const _BusinessTile({required this.business, required this.onTap});

  final BusinessProfile business;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final String? taxId = business.taxId;

    return Material(
      color: AppColors.surface,
      borderRadius: AppRadius.card,
      child: InkWell(
        onTap: onTap,
        borderRadius: AppRadius.card,
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.lg),
          child: Row(
            children: <Widget>[
              BusinessLogo(
                initials: business.initials,
                logoPath: business.logoPath,
              ),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(business.name, style: AppTextStyles.bodyLargeStrong),
                    Text(
                      '${business.type.label(l10n)} · '
                      '${business.department.displayName}',
                      style: AppTextStyles.bodySmall.copyWith(
                        color: AppColors.textSecondary,
                      ),
                    ),
                    Text(
                      taxId == null
                          ? l10n.accountBusinessNoTaxId
                          : l10n.receiptTaxId(taxId),
                      style: AppTextStyles.captionSmall,
                    ),
                  ],
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
              Tooltip(
                message: l10n.accountBusinessEdit,
                child: const Icon(
                  Icons.chevron_right_rounded,
                  color: AppColors.textSecondary,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// One entry of the "Operación" section.
class _MenuTile extends StatelessWidget {
  const _MenuTile({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.surface,
      borderRadius: AppRadius.card,
      child: InkWell(
        onTap: onTap,
        borderRadius: AppRadius.card,
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.lg),
          child: Row(
            children: <Widget>[
              Container(
                height: 44,
                width: 44,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: AppColors.surfaceMuted,
                  borderRadius: BorderRadius.circular(AppRadius.md),
                ),
                child: Icon(icon, size: 22, color: AppColors.ink),
              ),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(title, style: AppTextStyles.bodyStrong),
                    Text(subtitle, style: AppTextStyles.captionSmall),
                  ],
                ),
              ),
              const Icon(
                Icons.chevron_right_rounded,
                color: AppColors.textSecondary,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _AppVersion extends StatelessWidget {
  const _AppVersion();

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    return FutureBuilder<PackageInfo>(
      future: PackageInfo.fromPlatform(),
      builder: (BuildContext context, AsyncSnapshot<PackageInfo> snapshot) {
        final PackageInfo? info = snapshot.data;
        if (info == null) return const SizedBox.shrink();
        return Text(
          l10n.accountVersion(l10n.appTitle, info.version, info.buildNumber),
          textAlign: TextAlign.center,
          style: AppTextStyles.captionSmall,
        );
      },
    );
  }
}
